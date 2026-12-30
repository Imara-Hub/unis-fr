"use client";

import { useQuery } from "@apollo/client/react";
import {
  Box,
  Button,
  chakra,
  Checkbox,
  Circle,
  Flex,
  Heading,
  Image,
  Input,
  List,
  Separator,
  SimpleGrid,
  Spinner,
  Stack,
  Text,
  type BoxProps,
} from "@chakra-ui/react";
import { Camera, Check, CircleCheck, CloudOff, IdCard, MapPin, RefreshCw, UserPlus } from "lucide-react";
import { useParams } from "next/navigation";
import { Suspense, useCallback, useEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from "react";
import { AuthCard, FullPageSpinner } from "@/components/AuthCard";
import { BirthDatePicker } from "@/components/BirthDatePicker";
import { ErrorAlert } from "@/components/ErrorAlert";
import { CompetitionBand } from "@/components/brand/CompetitionTitle";
import { FormField } from "@/components/FormField";
import { OfflineBanner } from "@/components/OfflineBanner";
import { PlacePicker, type Place, type PlaceLabels } from "@/components/PlacePicker";
import { API_ORIGIN } from "@/lib/api";
import { ageOf } from "@/lib/dates";
import { readApiError, type ApiError } from "@/lib/errors";
import { useI18n } from "@/lib/i18n";
import {
  GUARDIAN_RELATIONS,
  REGISTRAR_INSTITUTION_TYPES,
  REGISTRATION_LINK_STATUS,
  type Gender,
  type GuardianRelation,
  type RegisteredBy,
  type RegistrarInstitutionType,
} from "@/lib/graphql/participants";
import {
  ID_DOCUMENT_AGE,
  MAX_AGE,
  PASSPORT_RATIO,
  PhotoTooSmallError,
  preparePhoto,
  registerParticipant,
  type RegistrationInput,
} from "@/lib/register";
import {
  queuedRegistrations,
  queueRegistration,
  isWaiting,
  removeQueued,
  resendWithTerms,
  sendQueued,
  type QueuedRegistration,
} from "@/lib/registrationOutbox";

// The registrar's details are flat fields here, sent as `contact` (see toInput).
// One "full name" box: split into first name and last name when sent (see splitName).
type FormState = Omit<RegistrationInput, "firstName" | "middleName" | "lastName" | "gender" | "registeredBy" | "contact"> & {
  fullName: string;
  zone: string;
  quartier: string;
  // Where the halaqa is, picked from the same lists.
  institutionProvince: string;
  institutionCommune: string;
  institutionZone: string;
  institutionQuartier: string;
  gender: Gender | "";
  registeredBy: RegisteredBy | "";
  contactName: string;
  contactPhone: string;
  contactRelation: GuardianRelation | "";
  contactInstitutionType: RegistrarInstitutionType | "";
  contactInstitutionName: string;
};

// ID card size (ISO ID-1, 85.6 x 54 mm): the shape of the ID document drop zone.
const ID_CARD_RATIO = 85.6 / 54;

const EMPTY: FormState = {
  fullName: "",
  phone: "",
  dateOfBirth: "",
  gender: "",
  province: "",
  commune: "",
  zone: "",
  quartier: "",
  institution: "",
  institutionProvince: "",
  institutionCommune: "",
  institutionZone: "",
  institutionQuartier: "",
  registeredBy: "",
  contactName: "",
  contactPhone: "",
  contactRelation: "",
  contactInstitutionType: "",
  contactInstitutionName: "",
};

const HALAQA_PLACE = ["institutionProvince", "institutionCommune", "institutionZone", "institutionQuartier"] as const;

// The halaqa's place, in the shape of the place picker, and back.
const halaqaPlace = (f: FormState): Place => ({
  province: f.institutionProvince,
  commune: f.institutionCommune,
  zone: f.institutionZone,
  quartier: f.institutionQuartier,
});
const asHalaqaPlace = (p: Partial<Place>): Partial<FormState> =>
  Object.fromEntries(
    Object.entries(p).map(([k, v]) => [`institution${k[0]!.toUpperCase()}${k.slice(1)}`, v]),
  ) as Partial<FormState>;

// Fields filled in by picking (cards or lists): "Choose one." when empty, not "Fill this in."
const CHOICE_FIELDS = new Set<keyof FormState>([
  "registeredBy",
  "contactRelation",
  "contactInstitutionType",
  "gender",
  "province",
  "commune",
  "zone",
  "quartier",
  ...HALAQA_PLACE,
]);

// What must be filled in depends on who fills in the form.
function requiredFields(f: FormState): (keyof FormState)[] {
  const always: (keyof FormState)[] = ["registeredBy", "fullName", "dateOfBirth", "gender", "province", "commune", "zone", "quartier", "institution", ...HALAQA_PLACE];
  if (f.registeredBy === "SELF") return [...always, "phone"];
  if (f.registeredBy === "GUARDIAN") return [...always, "contactName", "contactPhone", "contactRelation"];
  if (f.registeredBy === "INSTITUTION") {
    return [...always, "contactInstitutionType", "contactInstitutionName", "contactName", "contactPhone"];
  }
  return always;
}

// "Jean Claude Ndayishimiye" → first name "Jean", last name "Claude Ndayishimiye".
// Null when there are not at least two words.
function splitName(fullName: string): { firstName: string; lastName: string } | null {
  const words = fullName.trim().split(/\s+/).filter(Boolean);
  if (words.length < 2) return null;
  return { firstName: words[0], lastName: words.slice(1).join(" ") };
}

function toInput(f: FormState): RegistrationInput {
  const { fullName, contactName, contactPhone, contactRelation, contactInstitutionType, contactInstitutionName, ...rest } = f;
  const registeredBy = f.registeredBy || "SELF";
  const name = splitName(fullName) ?? { firstName: fullName.trim(), lastName: "" };
  return {
    ...rest,
    ...name,
    phone: registeredBy === "SELF" ? f.phone : "",
    gender: f.gender as Gender,
    registeredBy,
    contact:
      registeredBy === "SELF"
        ? null
        : {
            name: contactName,
            phone: contactPhone,
            relation: registeredBy === "GUARDIAN" ? contactRelation || null : null,
            institutionType: registeredBy === "INSTITUTION" ? contactInstitutionType || null : null,
            institutionName: registeredBy === "INSTITUTION" ? contactInstitutionName.trim() || null : null,
          },
  };
}

// The server's field names for the registrar ("contact.name") → this form's fields.
const CONTACT_FIELDS: Record<string, keyof FormState> = {
  firstName: "fullName",
  middleName: "fullName",
  lastName: "fullName",
  "contact.name": "contactName",
  "contact.phone": "contactPhone",
  "contact.relation": "contactRelation",
  "contact.institutionType": "contactInstitutionType",
  "contact.institutionName": "contactInstitutionName",
};

// After a guardian or an institution registers one participant, the next form starts with their
// details (and the address and halaqa, usually the same), so only the new participant is typed.
function keptForNext(f: FormState): Partial<FormState> {
  if (f.registeredBy === "SELF" || !f.registeredBy) return {};
  const { registeredBy, contactName, contactPhone, contactRelation, contactInstitutionType, contactInstitutionName, province, commune, zone, quartier, institution } = f;
  return {
    registeredBy,
    contactName,
    contactPhone,
    contactRelation,
    contactInstitutionType,
    contactInstitutionName,
    province,
    commune,
    zone,
    quartier,
    institution,
    ...asHalaqaPlace(halaqaPlace(f)),
  };
}

// Error codes that belong to one field, so the message shows under that field.
// (ALREADY_REGISTERED is about the person, name and date of birth: shown above the form.)
const FIELD_OF_CODE: Record<string, keyof FormState | "photo" | "idDocument" | "acceptTerms"> = {
  TERMS_CHANGED: "acceptTerms",
  INVALID_PHOTO: "photo",
  INVALID_ID_DOCUMENT: "idDocument",
  ID_DOCUMENT_REQUIRED: "idDocument",
};

// The server's refusal as messages under this form's fields (empty when it is about the whole
// registration, e.g. ALREADY_REGISTERED: then it shows above the form).
function fieldErrorsOf(failure: ApiError): Record<string, string> {
  const field = failure.code ? FIELD_OF_CODE[failure.code] : undefined;
  if (field) return { [field]: failure.message };
  return Object.fromEntries(Object.entries(failure.fields).map(([k, v]) => [CONTACT_FIELDS[k] ?? k, v]));
}

// A registration saved on the phone, back in the form's shape ("Fix it"): the reverse of toInput.
function fromInput(input: RegistrationInput): Partial<FormState> {
  const c = input.contact;
  return {
    fullName: [input.firstName, input.middleName, input.lastName].filter(Boolean).join(" "),
    phone: input.phone ?? "",
    dateOfBirth: input.dateOfBirth,
    gender: input.gender,
    province: input.province,
    commune: input.commune,
    zone: input.zone ?? "",
    quartier: input.quartier ?? "",
    institution: input.institution,
    institutionProvince: input.institutionProvince ?? "",
    institutionCommune: input.institutionCommune ?? "",
    institutionZone: input.institutionZone ?? "",
    institutionQuartier: input.institutionQuartier ?? "",
    registeredBy: input.registeredBy,
    contactName: c?.name ?? "",
    contactPhone: c?.phone ?? "",
    contactRelation: c?.relation ?? "",
    contactInstitutionType: c?.institutionType ?? "",
    contactInstitutionName: c?.institutionName ?? "",
  };
}

// A picture on the phone, as an address an <img> can show; freed a moment after the picture
// changes or the form closes. Not at once: in development React mounts the form twice, and the
// second mount would show an address already freed (it cancels the pending free instead).
const pendingFree = new Map<string, ReturnType<typeof setTimeout>>();
function useObjectUrl(blob: Blob | null): string | null {
  const url = useMemo(() => (blob ? URL.createObjectURL(blob) : null), [blob]);
  useEffect(() => {
    if (!url) return;
    clearTimeout(pendingFree.get(url));
    pendingFree.delete(url);
    return () => {
      pendingFree.set(
        url,
        setTimeout(() => {
          URL.revokeObjectURL(url);
          pendingFree.delete(url);
        }, 1000),
      );
    };
  }, [url]);
  return url;
}

// What "Fix it" hands to the form besides the typed details: the photos, the server's answer and
// the terms version the person accepted.
interface Restore {
  photo: Blob;
  idDocument: Blob | null;
  failure: { code?: string; message: string; fields: Record<string, string> };
  termsVersion: number;
}

// The competition banner above the form.
const banner = <CompetitionBand />;

export default function RegisterPage() {
  return (
    <Suspense fallback={<FullPageSpinner />}>
      <Register />
    </Suspense>
  );
}

// The API rests after 15 minutes without requests (free hosting) and takes up to a minute to wake;
// one request gives up after 15 s. So on this public page, the first one people open: a plain call
// to /health wakes it at once (no time limit), and a failed load is asked again every 5 s, up to
// 2 minutes. Only "cannot reach" and "server busy" are retried; a real answer (e.g. a bad link)
// shows at once.
const RETRY_EVERY_MS = 5_000;
const MAX_TRIES = 24;

function useWakeServer(error: unknown, refetch: () => Promise<unknown>) {
  const [tries, setTries] = useState(0);
  const code = error ? readApiError(error).code : null;
  const reachable = error ? code !== undefined && code !== "SERVER_UNAVAILABLE" : true;
  const retrying = Boolean(error) && !reachable && tries < MAX_TRIES;

  useEffect(() => {
    fetch(`${API_ORIGIN}/health`, { cache: "no-store" }).catch(() => {});
  }, []);

  useEffect(() => {
    if (!retrying) return;
    const timer = setTimeout(() => {
      setTries((n) => n + 1);
      void refetch().catch(() => {});
    }, RETRY_EVERY_MS);
    return () => clearTimeout(timer);
  }, [retrying, tries, refetch]);

  const again = () => {
    setTries(0);
    fetch(`${API_ORIGIN}/health`, { cache: "no-store" }).catch(() => {});
    void refetch().catch(() => {});
  };
  return { tries, retrying, again };
}

function Register() {
  const { token } = useParams<{ token: string }>();
  const { t, apiError, tx } = useI18n();
  const tr = t.register;
  const status = useQuery(REGISTRATION_LINK_STATUS, { variables: { token }, fetchPolicy: "network-only" });
  const waking = useWakeServer(status.error && !status.data ? status.error : null, status.refetch);
  // `queued`: no connection, the registration waits on this phone and is sent by itself.
  const [done, setDone] = useState<{ fullName: string; keep: Partial<FormState>; queued?: boolean } | null>(null);
  const queue = useRegistrationQueue(token);
  // Details carried over to the next form ("Register another participant"), and a fresh form each time.
  const [prefill, setPrefill] = useState<Partial<FormState>>({});
  const [round, setRound] = useState(0);
  const [closed, setClosed] = useState(false);
  // A refused registration from this phone, back in the form to correct ("Fix it"). Once it is
  // sent (or saved again), the refused copy is removed.
  const [fixing, setFixing] = useState<QueuedRegistration | null>(null);
  function fix(item: QueuedRegistration) {
    setPrefill(fromInput(item.input));
    setFixing(item);
    setRound((r) => r + 1);
    setDone(null);
    window.scrollTo({ top: 0 });
  }
  async function fixed() {
    if (!fixing) return;
    await queue.remove(fixing);
    setFixing(null);
  }

  // Only the first load: a refetch (new terms after TERMS_CHANGED) keeps the form and what was typed.
  if (status.loading && !status.data && !waking.tries) return <FullPageSpinner />;
  const notice = <QueueNotice queue={queue} terms={status.data?.registrationLinkStatus.terms ?? null} fixingId={fixing?.id ?? null} onFix={fix} />;
  // The server is asleep (it rests after a quiet time) or the connection dropped: it is woken and
  // asked again by itself for up to ~2 minutes, before showing the error with "Try again".
  if (!status.data && (waking.retrying || (status.loading && waking.tries > 0))) {
    return (
      <AuthCard title={tr.errorTitle} top={banner}>
        <Stack gap="4" align="center" textAlign="center" py="4">
          <Spinner size="lg" color="brand.600" />
          <Text fontWeight="semibold" color="brand.900">
            {tx("Connecting to the server…")}
          </Text>
          <Text fontSize="sm" color="fg.muted">
            {tx("The first visit after a quiet time can take up to a minute. Please keep this page open.")}
          </Text>
        </Stack>
      </AuthCard>
    );
  }
  if (status.error && !status.data) {
    return (
      <AuthCard title={tr.errorTitle} top={banner}>
        <Stack gap="4">
          {notice}
          <ErrorAlert message={apiError(readApiError(status.error)).message} />
          <Button colorPalette="brand" onClick={waking.again}>
            <RefreshCw size={16} aria-hidden />
            {tx("Try again")}
          </Button>
        </Stack>
      </AuthCard>
    );
  }

  const link = status.data?.registrationLinkStatus;
  if (!link?.valid) {
    return (
      <AuthCard title={tr.linkInvalidTitle} subtitle={tr.linkInvalidSubtitle} top={banner}>
        <Text color="fg.muted">{tr.linkInvalidHelp}</Text>
      </AuthCard>
    );
  }
  if (!link.open || closed) {
    return (
      <AuthCard title={tr.closedTitle} subtitle={tr.closedSubtitle} top={banner}>
        <Text color="fg.muted">{tr.closedHelp}</Text>
      </AuthCard>
    );
  }
  if (done) {
    const forSomeone = Boolean(done.keep.registeredBy);
    return (
      <AuthCard
        title={done.queued ? tr.queuedTitle : tr.doneTitle}
        subtitle={done.queued ? tr.queuedSubtitle(done.fullName) : forSomeone ? tr.doneOther(done.fullName) : tr.doneThanks(done.fullName)}
        top={banner}
      >
        <Stack gap="4">
          {notice}
          <Text>{done.queued ? tr.queuedText : forSomeone ? tr.doneTextOther : tr.doneText}</Text>
          {forSomeone ? (
            <Stack gap="2" align="flex-start">
              <Button
                colorPalette="brand"
                size="lg"
                onClick={() => {
                  setPrefill(done.keep);
                  setFixing(null);
                  setRound((r) => r + 1);
                  setDone(null);
                  window.scrollTo({ top: 0 });
                }}
              >
                <UserPlus size={18} aria-hidden />
                {tr.registerAnother}
              </Button>
              <Text fontSize="sm" color="fg.muted">
                {tr.registerAnotherHelp}
              </Text>
            </Stack>
          ) : done.queued ? null : (
            <Text color="fg.muted">{tr.doneClose}</Text>
          )}
        </Stack>
      </AuthCard>
    );
  }
  // The organisers have not written the terms yet: nobody can register until they do.
  if (!link.terms) {
    return (
      <AuthCard title={tr.notReadyTitle} subtitle={tr.notReadySubtitle} top={banner}>
        <Text color="fg.muted">{tr.notReadyHelp}</Text>
      </AuthCard>
    );
  }

  return (
    <AuthCard
      wide
      top={banner}
      eyebrow={tr.eyebrow}
      title={tr.title}
      subtitle={tr.subtitle(MAX_AGE)}
    >
      <OfflineBanner kind="form" />
      <Box mb={queue.items.length || queue.sent.length ? "6" : undefined}>{notice}</Box>
      <RegistrationForm
        key={round}
        token={token}
        terms={link.terms}
        initial={prefill}
        restore={
          fixing && fixing.refused
            ? {
                photo: fixing.photo,
                idDocument: fixing.idDocument,
                failure: { ...fixing.refused, fields: fixing.refused.fields ?? {} },
                termsVersion: fixing.terms.termsVersion,
              }
            : null
        }
        onDone={(fullName, keep) => {
          setDone({ fullName, keep });
          void fixed();
        }}
        onQueued={(fullName, keep) => {
          setDone({ fullName, keep, queued: true });
          void fixed().then(queue.refresh);
        }}
        onClosed={() => setClosed(true)}
        onTermsChanged={() => void status.refetch()}
      />
    </AuthCard>
  );
}

// Registrations saved on this phone while there was no connection: sent by themselves when the page
// opens, when the connection returns and every 20 seconds while it stays open.
function useRegistrationQueue(token: string) {
  const [items, setItems] = useState<QueuedRegistration[]>([]);
  const [sent, setSent] = useState<string[]>([]);
  const busy = useRef(false);

  const refresh = useCallback(async () => setItems(await queuedRegistrations(token)), [token]);
  const flush = useCallback(async () => {
    if (busy.current) return;
    busy.current = true;
    try {
      for (const item of await queuedRegistrations(token)) {
        if (!isWaiting(item)) continue; // refused: waits for the person (see QueueNotice)
        const { outcome } = await sendQueued(item);
        if (outcome === "sent") setSent((s) => [...s, item.fullName]);
        if (outcome === "waiting") break; // no connection or too busy: the next ones would fail too
      }
    } finally {
      busy.current = false;
      await refresh();
    }
  }, [token, refresh]);

  useEffect(() => {
    void flush();
    const timer = setInterval(() => void flush(), 20_000);
    const onOnline = () => void flush();
    window.addEventListener("online", onOnline);
    return () => {
      clearInterval(timer);
      window.removeEventListener("online", onOnline);
    };
  }, [flush]);

  async function resend(item: QueuedRegistration, terms: { version: number }) {
    const { outcome } = await resendWithTerms(item, { acceptTerms: true, termsVersion: terms.version });
    if (outcome === "sent") setSent((s) => [...s, item.fullName]);
    await refresh();
  }
  async function remove(item: QueuedRegistration) {
    await removeQueued(item.id!);
    await refresh();
  }

  return { items, sent, refresh, resend, remove };
}

function QueueNotice({
  queue,
  terms,
  fixingId,
  onFix,
}: {
  queue: ReturnType<typeof useRegistrationQueue>;
  terms: { text: string; version: number } | null;
  // The one open in the form below ("Fix it"): not listed again.
  fixingId: number | null;
  onFix: (item: QueuedRegistration) => void;
}) {
  const { t, apiError } = useI18n();
  const tr = t.register;
  const [sending, setSending] = useState<number | null>(null);
  const waiting = queue.items.filter(isWaiting);
  const refused = queue.items.filter((i) => !isWaiting(i) && i.id !== fixingId);
  if (!waiting.length && !refused.length && !queue.sent.length) return null;

  return (
    <Stack gap="3">
      {queue.sent.length > 0 && (
        <Flex align="center" gap="3" px="4" py="3" rounded="xl" bg="green.50" borderWidth="1px" borderColor="green.200" color="green.900" role="status">
          <CircleCheck size={18} aria-hidden style={{ flexShrink: 0 }} />
          <Text fontSize="sm" fontWeight="medium">
            {tr.queueSent(queue.sent.join(", "))}
          </Text>
        </Flex>
      )}
      {waiting.length > 0 && (
        <Flex align="center" gap="3" px="4" py="3" rounded="xl" bg="orange.50" borderWidth="1px" borderColor="orange.200" color="orange.900" role="status">
          <CloudOff size={18} aria-hidden style={{ flexShrink: 0 }} />
          <Text fontSize="sm" fontWeight="medium">
            {tr.queueWaiting(waiting.map((i) => i.fullName).join(", "))}
          </Text>
        </Flex>
      )}
      {refused.map((item) => {
        const newTerms = item.refused?.code === "TERMS_CHANGED" ? terms : null;
        return (
          <Stack key={item.id} gap="3" px="4" py="3" rounded="xl" bg="red.50" borderWidth="1px" borderColor="red.200" color="red.900">
            <Text fontSize="sm" fontWeight="medium">
              {tr.queueRefused(item.fullName, apiError({ code: item.refused?.code, message: item.refused?.message ?? "", fields: {} }).message)}
            </Text>
            {newTerms ? (
              <>
                <Text fontSize="sm">{tr.queueTermsChanged}</Text>
                <Box maxH="48" overflowY="auto" p="3" rounded="md" bg="white" borderWidth="1px" fontSize="sm" color="fg" whiteSpace="pre-wrap">
                  {newTerms.text}
                </Box>
              </>
            ) : (
              <Text fontSize="sm">{tr.queueRefusedHelp}</Text>
            )}
            <Flex gap="2" wrap="wrap">
              {newTerms && (
                <Button
                  size="sm"
                  colorPalette="brand"
                  loading={sending === item.id}
                  onClick={async () => {
                    setSending(item.id!);
                    await queue.resend(item, newTerms);
                    setSending(null);
                  }}
                >
                  {tr.queueAcceptSend}
                </Button>
              )}
              {!newTerms && (
                <Button size="sm" colorPalette="brand" onClick={() => onFix(item)}>
                  {tr.queueFix}
                </Button>
              )}
              <Button size="sm" variant="outline" colorPalette="red" disabled={sending === item.id} onClick={() => void queue.remove(item)}>
                {tr.queueRemove}
              </Button>
            </Flex>
          </Stack>
        );
      })}
    </Stack>
  );
}

function RegistrationForm({
  token,
  terms,
  initial,
  restore,
  onDone,
  onQueued,
  onClosed,
  onTermsChanged,
}: {
  token: string;
  terms: { text: string; version: number };
  initial: Partial<FormState>;
  restore: Restore | null;
  onDone: (fullName: string, keep: Partial<FormState>) => void;
  onQueued: (fullName: string, keep: Partial<FormState>) => void;
  onClosed: () => void;
  onTermsChanged: () => void;
}) {
  const { t, apiError, locale } = useI18n();
  const tr = t.register;
  const [form, setForm] = useState<FormState>({ ...EMPTY, ...initial });
  // The terms version the person ticked "I accept" for. New terms (after TERMS_CHANGED) untick it.
  const [acceptedVersion, setAcceptedVersion] = useState<number | null>(restore?.termsVersion === terms.version ? terms.version : null);
  const accepted = acceptedVersion === terms.version;
  const [photo, setPhoto] = useState<Blob | null>(restore?.photo ?? null);

  const [preparing, setPreparing] = useState(false);
  const [idDocument, setIdDocument] = useState<Blob | null>(restore?.idDocument ?? null);

  const [preparingId, setPreparingId] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  // "Fix it": the server's answer, under the fields it names (or above the form).
  const restored = restore ? apiError(restore.failure) : null;
  const restoredFields = restored ? fieldErrorsOf(restored) : {};
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>(restoredFields);
  // Counts refused submits: each one moves the page to the first field marked wrong (at once
  // for a registration opened with "Fix it").
  const [jump, setJump] = useState(restore ? 1 : 0);
  const formRef = useRef<HTMLFormElement>(null);
  // The ID card or passport is required from 18 years old (age today), optional below.
  const idRequired = form.dateOfBirth ? ageOf(form.dateOfBirth) >= ID_DOCUMENT_AGE : null;
  const [error, setError] = useState<string | null>(
    restored && Object.keys(restoredFields).length === 0 && restored.code !== "VALIDATION_FAILED" ? restored.message : null,
  );

  // Free the preview image memory when it changes or the page closes.
  const preview = useObjectUrl(photo);
  const idPreview = useObjectUrl(idDocument);

  const choose = <K extends keyof FormState>(key: K, value: FormState[K]) => {
    setForm((f) => ({ ...f, [key]: value }));
    setFieldErrors(({ [key]: _, ...rest }) => rest);
  };
  const set = (key: keyof FormState) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) =>
    choose(key, e.target.value);
  // The halaqa is usually the school / masjid / markaz itself: filled in along, until changed.
  const setInstitutionName = (e: React.ChangeEvent<HTMLInputElement>) => {
    const value = e.target.value;
    setFieldErrors(({ contactInstitutionName: _, ...rest }) => rest);
    setForm((f) => ({
      ...f,
      contactInstitutionName: value,
      institution: f.institution === f.contactInstitutionName ? value : f.institution,
    }));
  };
  // A place change clears the message only of the boxes it fills in: a box emptied (its list
  // changed, or the saved place is not in it) keeps saying what is wrong.
  const placeChanged = (change: Partial<FormState>) =>
    setFieldErrors((errors) =>
      Object.fromEntries(Object.entries(errors).filter(([k]) => !change[k as keyof FormState])),
    );
  const by = form.registeredBy;
  // The same lists for the participant's address and the halaqa's place.
  const placeLabels: PlaceLabels = {
    province: tr.province,
    commune: tr.commune,
    zone: tr.zone,
    quartier: tr.quartier,
    choose: tr.choosePlace,
    loading: tr.placesLoading,
    first: { province: tr.chooseProvinceFirst, commune: tr.chooseCommuneFirst, zone: tr.chooseZoneFirst },
  };

  async function onPhotoChosen(file: File) {
    setFieldErrors(({ photo: _, ...rest }) => rest);
    if (!["image/jpeg", "image/png"].includes(file.type)) {
      setFieldErrors((f) => ({ ...f, photo: tr.errJpgPng }));
      return;
    }
    setPreparing(true);
    try {
      const prepared = await preparePhoto(file, { passport: true });
      setPhoto(prepared);
    } catch (err) {
      setFieldErrors((f) => ({
        ...f,
        photo:
          err instanceof PhotoTooSmallError
            ? tr.errPhotoSmall
            : tr.errPhotoUnusable,
      }));
    } finally {
      setPreparing(false);
    }
  }

  async function onIdDocumentChosen(file: File) {
    setFieldErrors(({ idDocument: _, ...rest }) => rest);
    if (!["image/jpeg", "image/png"].includes(file.type)) {
      setFieldErrors((f) => ({ ...f, idDocument: tr.errJpgPng }));
      return;
    }
    setPreparingId(true);
    try {
      const prepared = await preparePhoto(file, { maxSide: 1400 }); // the text must stay readable, and light enough for 2G
      setIdDocument(prepared);
    } catch {
      setFieldErrors((f) => ({ ...f, idDocument: tr.errPhotoUnusable }));
    } finally {
      setPreparingId(false);
    }
  }

  // Everything still missing or wrong, each with its message (empty when the form is complete).
  function formProblems(): Record<string, string> {
    const problems: Record<string, string> = {};
    for (const k of requiredFields(form)) {
      if (!form[k]) problems[k] = CHOICE_FIELDS.has(k) ? tr.errChooseOne : tr.errRequired;
    }
    if (form.fullName && !splitName(form.fullName)) problems.fullName = tr.errFullName;
    if (!photo) problems.photo = tr.errAddPhoto;
    if (!idDocument && idRequired) problems.idDocument = tr.errAddId;
    if (!accepted) problems.acceptTerms = tr.errAcceptTerms;
    return problems;
  }

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    const problems = formProblems();
    setFieldErrors(problems);
    if (Object.keys(problems).length > 0) {
      setJump((n) => n + 1);
      return;
    }
    if (!photo) return; // checked above; says so to TypeScript

    setSubmitting(true);
    const input = toInput(form);
    const acceptance = { acceptTerms: accepted, termsVersion: terms.version };
    const result = await registerParticipant(token, input, acceptance, photo, idDocument);

    if ("fullName" in result) {
      setSubmitting(false);
      onDone(result.fullName, keptForNext(form));
      return;
    }
    // No connection (no answer, so no error code): keep it on the phone, it is sent by itself.
    if (!result.code) {
      const fullName = `${input.firstName} ${input.lastName}`;
      const kept = await queueRegistration({ token, fullName, input, terms: acceptance, photo, idDocument });
      setSubmitting(false);
      if (kept) {
        onQueued(fullName, keptForNext(form));
        return;
      }
    }
    setSubmitting(false);
    const failure = apiError(result);
    if (result.code === "LINK_INVALID" || result.code === "REGISTRATION_CLOSED" || result.code === "TERMS_NOT_SET") {
      onClosed();
      return;
    }
    if (result.code === "TERMS_CHANGED") {
      // Load the new text; the box is unticked because the version changed. The form keeps its data.
      onTermsChanged();
      setFieldErrors({ acceptTerms: failure.message });
      return;
    }
    const field = result.code ? FIELD_OF_CODE[result.code] : undefined;
    setFieldErrors(fieldErrorsOf(failure));
    setError(field ? null : failure.message);
    if (field) setJump((n) => n + 1);
    else window.scrollTo({ top: 0, behavior: "smooth" });
  }

  // After a refused submit: bring the first field marked wrong into view, and put the cursor in it.
  useEffect(() => {
    if (!jump) return;
    const marked = formRef.current?.querySelector<HTMLElement>('[data-invalid], [role="alert"]');
    if (!marked) return;
    const box = marked.getAttribute("role") === "alert" ? (marked.parentElement ?? marked) : marked;
    box.scrollIntoView({ behavior: "smooth", block: "center" });
    const target =
      box.querySelector<HTMLElement>('input:not([type="hidden"]):not([type="file"]):not(:disabled), textarea') ??
      box.querySelector<HTMLElement>("button:not(:disabled), [tabindex='0']");
    target?.focus({ preventScroll: true });
  }, [jump]);

  return (
    <form ref={formRef} onSubmit={onSubmit} noValidate>
      <Stack gap="7">
        <ErrorAlert message={error} />

        {/* 1. Who fills in the form: the participant, a parent / guardian, or a school / masjid / markaz. */}
        <Section number={1} title={tr.sectionWho}>
          <FormField label={tr.whoLabel} error={fieldErrors.registeredBy}>
            <ChoicePicker
              label={tr.whoLabel}
              options={[
                { value: "SELF" as RegisteredBy, label: tr.whoSelf },
                { value: "GUARDIAN" as RegisteredBy, label: tr.whoGuardian },
                { value: "INSTITUTION" as RegisteredBy, label: tr.whoInstitution },
              ]}
              columns={{ base: 1, md: 3 }}
              value={by}
              invalid={Boolean(fieldErrors.registeredBy)}
              onChange={(value) => choose("registeredBy", value)}
            />
          </FormField>

          {by === "GUARDIAN" && (
            <Stack gap="4" animation="fade-in 0.25s ease-out" _motionReduce={{ animation: "none" }}>
              <SimpleGrid columns={{ base: 1, sm: 2 }} gap="4">
                <FormField label={tr.guardianName} error={fieldErrors.contactName}>
                  <Input autoComplete="name" value={form.contactName} onChange={set("contactName")} />
                </FormField>
                <FormField label={tr.guardianPhone} error={fieldErrors.contactPhone} helper={tr.guardianPhoneHelp}>
                  <Input type="tel" autoComplete="tel" placeholder="79 123 456" value={form.contactPhone} onChange={set("contactPhone")} />
                </FormField>
              </SimpleGrid>
              <FormField label={tr.relation} error={fieldErrors.contactRelation}>
                <ChoicePicker
                  label={tr.relation}
                  options={GUARDIAN_RELATIONS.map((r) => ({ value: r, label: tr.relations[r] }))}
                  columns={{ base: 2, md: 4 }}
                  value={form.contactRelation}
                  invalid={Boolean(fieldErrors.contactRelation)}
                  onChange={(value) => choose("contactRelation", value)}
                />
              </FormField>
            </Stack>
          )}

          {by === "INSTITUTION" && (
            <Stack gap="4" animation="fade-in 0.25s ease-out" _motionReduce={{ animation: "none" }}>
              <FormField label={tr.institutionType} error={fieldErrors.contactInstitutionType}>
                <ChoicePicker
                  label={tr.institutionType}
                  options={REGISTRAR_INSTITUTION_TYPES.map((t) => ({ value: t, label: tr.institutionTypes[t] }))}
                  columns={3}
                  value={form.contactInstitutionType}
                  invalid={Boolean(fieldErrors.contactInstitutionType)}
                  onChange={(value) => choose("contactInstitutionType", value)}
                />
              </FormField>
              <FormField label={tr.institutionName} error={fieldErrors.contactInstitutionName}>
                <Input autoComplete="organization" value={form.contactInstitutionName} onChange={setInstitutionName} />
              </FormField>
              <SimpleGrid columns={{ base: 1, sm: 2 }} gap="4">
                <FormField label={tr.contactName} error={fieldErrors.contactName}>
                  <Input autoComplete="name" value={form.contactName} onChange={set("contactName")} />
                </FormField>
                <FormField label={tr.contactPhone} error={fieldErrors.contactPhone} helper={tr.contactPhoneHelp}>
                  <Input type="tel" autoComplete="tel" placeholder="79 123 456" value={form.contactPhone} onChange={set("contactPhone")} />
                </FormField>
              </SimpleGrid>
            </Stack>
          )}
        </Section>

        <Section number={2} title={by && by !== "SELF" ? tr.sectionAboutParticipant : tr.sectionAbout}>
          <FormField label={tr.fullName} error={fieldErrors.fullName} helper={tr.fullNameHelp}>
            <Input
              autoComplete="name"
              value={form.fullName}
              onChange={set("fullName")}
            />
          </FormField>
          {/* Without the phone, the date of birth takes the whole width. */}
          <SimpleGrid columns={{ base: 1, sm: !by || by === "SELF" ? 2 : 1 }} gap="4">
            {/* One number per registration: a parent or school gives only theirs, above. */}
            {(!by || by === "SELF") && (
              <FormField label={tr.phone} error={fieldErrors.phone} helper={tr.phoneHelp}>
                <Input type="tel" autoComplete="tel" placeholder="79 123 456" value={form.phone} onChange={set("phone")} />
              </FormField>
            )}
            <FormField
              label={tr.dateOfBirth}
              error={fieldErrors.dateOfBirth}
              helper={tr.dateOfBirthHelp(MAX_AGE)}
            >
              <BirthDatePicker
                value={form.dateOfBirth}
                onChange={(dateOfBirth) => choose("dateOfBirth", dateOfBirth)}
                min={oldestBirthIso()}
                max={todayIso()}
                locale={locale[0]}
                placeholder={tr.dateOfBirthPlaceholder}
                labels={{ openCalendar: tr.openCalendar, month: tr.month, year: tr.year }}
              />
            </FormField>
          </SimpleGrid>
          <FormField label={tr.gender} error={fieldErrors.gender}>
            <ChoicePicker
              label={tr.gender}
              options={[
                { value: "MALE" as Gender, label: tr.male },
                { value: "FEMALE" as Gender, label: tr.female },
              ]}
              columns={2}
              value={form.gender}
              invalid={Boolean(fieldErrors.gender)}
              onChange={(gender) => {
                setForm((f) => ({ ...f, gender }));
                setFieldErrors(({ gender: _, ...rest }) => rest);
              }}
            />
          </FormField>
        </Section>

        <Section number={3} title={tr.sectionAddressParticipant}>
          <PlacePicker
            value={form}
            onChange={(change) => {
              setForm((f) => ({ ...f, ...change }));
              placeChanged(change);
            }}
            errors={fieldErrors}
            labels={placeLabels}
          />
        </Section>

        {/* The halaqa: its name typed (any name), its place picked from the same lists. */}
        <Section number={4} title={tr.halaqa}>
          <FormField label={tr.halaqaName} error={fieldErrors.institution} helper={tr.halaqaHelp}>
            <Input value={form.institution} onChange={set("institution")} />
          </FormField>
          <Flex align="baseline" justify="space-between" gap="3" wrap="wrap">
            <Box>
              <Text fontWeight="semibold" color="brand.900">
                {tr.halaqaLocation}
              </Text>
              <Text fontSize="sm" color="fg.muted">
                {tr.halaqaLocationHelp}
              </Text>
            </Box>
            {form.quartier && (
              <Button
                size="xs"
                variant="ghost"
                colorPalette="brand"
                onClick={() => {
                  const same = asHalaqaPlace({ province: form.province, commune: form.commune, zone: form.zone, quartier: form.quartier });
                  setForm((f) => ({ ...f, ...same }));
                  placeChanged(same);
                }}
              >
                <MapPin /> {tr.sameAddress}
              </Button>
            )}
          </Flex>
          <PlacePicker
            value={halaqaPlace(form)}
            onChange={(change) => {
              const halaqa = asHalaqaPlace(change);
              setForm((f) => ({ ...f, ...halaqa }));
              placeChanged(halaqa);
            }}
            errors={{
              province: fieldErrors.institutionProvince,
              commune: fieldErrors.institutionCommune,
              zone: fieldErrors.institutionZone,
              quartier: fieldErrors.institutionQuartier,
            }}
            labels={placeLabels}
          />
        </Section>

        {/* 5 and 6. The two pictures together, at the end: the passport photo, then the ID document. */}
        <Section number={5} title={tr.sectionPhoto}>
          <PhotoPicker preview={preview} preparing={preparing} error={fieldErrors.photo} onFile={onPhotoChosen} />
        </Section>

        <Section number={6} title={tr.sectionId}>
          <IdDocumentPicker
            preview={idPreview}
            preparing={preparingId}
            error={fieldErrors.idDocument}
            required={idRequired}
            onFile={onIdDocumentChosen}
          />
        </Section>

        <Section number={7} title={tr.sectionTerms}>
          <TermsBox
            text={terms.text}
            accepted={accepted}
            error={fieldErrors.acceptTerms}
            onChange={(checked) => {
              setAcceptedVersion(checked ? terms.version : null);
              setFieldErrors(({ acceptTerms: _, ...rest }) => rest);
            }}
          />
        </Section>

        <Button
          type="submit"
          colorPalette="brand"
          size="lg"
          loading={submitting}
          disabled={preparing || preparingId}
        >
          {tr.submit}
        </Button>
      </Stack>
    </form>
  );
}

// The organisers' terms, to read before ticking "I accept". The organisers check every
// registration against them before the person may compete.
function TermsBox({
  text,
  accepted,
  error,
  onChange,
}: {
  text: string;
  accepted: boolean;
  error?: string;
  onChange: (checked: boolean) => void;
}) {
  const { t } = useI18n();
  return (
    <Stack gap="3">
      <Box
        tabIndex={0}
        aria-label={t.register.termsAria}
        maxH="64"
        overflowY="auto"
        p="4"
        rounded="lg"
        borderWidth="1px"
        borderColor={error ? "red.400" : "border"}
        bg="#F3F4F8"
        fontSize="sm"
        whiteSpace="pre-wrap"
        _focusVisible={{ outline: "2px solid", outlineColor: "brand.500" }}
      >
        {text}
      </Box>
      <Checkbox.Root
        checked={accepted}
        onCheckedChange={(e) => onChange(e.checked === true)}
        colorPalette="brand"
        invalid={Boolean(error)}
        alignItems="flex-start"
      >
        <Checkbox.HiddenInput />
        <Checkbox.Control mt="0.5" />
        <Checkbox.Label fontWeight="medium">
          {t.register.acceptTerms}
        </Checkbox.Label>
      </Checkbox.Root>
      {error && (
        <Text fontSize="sm" color="fg.error" role="alert">
          {error}
        </Text>
      )}
    </Stack>
  );
}

// Big cards to tap instead of a dropdown: quicker on a phone, and every choice visible.
// Arrow keys move between them, like radio buttons.
function ChoicePicker<T extends string>({
  label,
  options,
  columns,
  value,
  invalid,
  onChange,
}: {
  label: string;
  options: { value: T; label: string }[];
  columns: number | Record<string, number>;
  value: T | "";
  invalid: boolean;
  onChange: (value: T) => void;
}) {
  return (
    <SimpleGrid columns={columns} gap="3" w="full" role="radiogroup" aria-label={label}>
      {options.map((o, i) => {
        const selected = value === o.value;
        return (
          <chakra.button
            key={o.value}
            type="button"
            role="radio"
            aria-checked={selected}
            tabIndex={selected || (!value && i === 0) ? 0 : -1}
            onClick={() => onChange(o.value)}
            onKeyDown={(e) => {
              const step = ({ ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 } as Record<string, number>)[e.key];
              if (step) {
                e.preventDefault();
                const j = (i + step + options.length) % options.length;
                onChange(options[j]!.value);
                (e.currentTarget.parentElement?.children[j] as HTMLElement | undefined)?.focus();
              }
            }}
            display="flex"
            alignItems="center"
            gap="3"
            // Long names (Kirundi "Sekuru canke nyogokuru") wrap onto a second line: the box grows,
            // the text stays left-aligned next to the dot.
            minH="12"
            py="2"
            px="4"
            textAlign="start"
            lineHeight="short"
            rounded="lg"
            borderWidth={selected ? "2px" : "1px"}
            borderColor={selected ? "brand.600" : invalid ? "red.400" : "#E6E8F0"}
            bg={selected ? "brand.50" : "#F3F4F8"}
            color="brand.900"
            fontWeight={selected ? "semibold" : "medium"}
            cursor="pointer"
            transition="border-color 0.15s, background 0.15s"
            _hover={{ borderColor: selected ? "brand.600" : "brand.300", bg: selected ? "brand.50" : "white" }}
            _focusVisible={{ outline: "2px solid", outlineColor: "brand.500", outlineOffset: "2px" }}
          >
            {/* Radio dot */}
            <Box
              w="4.5"
              h="4.5"
              rounded="full"
              flexShrink={0}
              borderWidth={selected ? "5px" : "2px"}
              borderColor={selected ? "brand.600" : "gray.400"}
              bg="white"
              transition="border-width 0.15s"
            />
            <chakra.span flex="1" minW="0">
              {o.label}
            </chakra.span>
          </chakra.button>
        );
      })}
    </SimpleGrid>
  );
}

// A picture drop zone with its explanation beside it: click, or drop a file on it. The passport
// photo and the ID document share it; each says its shape, icon and texts.
function ImagePicker({
  preview,
  preparing,
  error,
  onFile,
  icon: Icon,
  box,
  fit,
  labels,
  guide,
  intro,
  rules,
}: {
  preview: string | null;
  preparing: boolean;
  error?: string;
  onFile: (file: File) => void;
  icon: typeof Camera;
  box: { w: BoxProps["w"]; maxW?: string; aspectRatio: number };
  fit: "cover" | "contain";
  labels: { changeAria: string; uploadAria: string; alt: string; upload: string };
  // Drawn inside the empty zone, behind the icon (the face guide of the passport photo).
  guide?: ReactNode;
  intro: ReactNode;
  rules: string[];
}) {
  const fileInput = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);
  const tr = useI18n().t.register;

  return (
    <Stack gap="2">
      <Flex gap={{ base: "5", md: "7" }} direction={{ base: "column", sm: "row" }} align={{ base: "center", sm: "flex-start" }}>
        <chakra.button
          type="button"
          onClick={() => fileInput.current?.click()}
          onDragOver={(e) => {
            e.preventDefault();
            setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDragging(false);
            const file = e.dataTransfer.files?.[0];
            if (file) onFile(file);
          }}
          aria-label={preview ? labels.changeAria : labels.uploadAria}
          position="relative"
          w={box.w}
          maxW={box.maxW}
          aspectRatio={box.aspectRatio}
          flexShrink={0}
          rounded="xl"
          overflow="hidden"
          cursor="pointer"
          borderWidth="2px"
          borderStyle={preview ? "solid" : "dashed"}
          borderColor={error ? "red.400" : dragging ? "brand.500" : preview ? "gold.400" : "brand.200"}
          bg={dragging ? "brand.50" : "#F3F4F8"}
          transition="border-color 0.15s, background 0.15s"
          _hover={{ borderColor: "brand.400" }}
          _focusVisible={{ outline: "2px solid", outlineColor: "brand.500", outlineOffset: "2px" }}
        >
          {preview ? (
            <>
              <Image src={preview} alt={labels.alt} w="full" h="full" objectFit={fit} bg="#F3F4F8" />
              <Flex
                position="absolute"
                insetX="0"
                bottom="0"
                justify="center"
                align="center"
                gap="1.5"
                py="2"
                bg="rgba(16,22,58,0.7)"
                color="white"
                fontSize="xs"
                fontWeight="semibold"
              >
                <RefreshCw size={13} aria-hidden />
                {tr.changePhoto}
              </Flex>
            </>
          ) : (
            <Stack align="center" justify="center" h="full" gap="2" px="3" textAlign="center" color="brand.700">
              {guide}
              <Circle size="12" bg="white" color="brand.600" shadow="sm" position="relative" mt={guide ? "10" : undefined}>
                <Icon size={22} strokeWidth={1.75} aria-hidden />
              </Circle>
              <Text fontSize="sm" fontWeight="semibold" position="relative">
                {preparing ? tr.preparing : labels.upload}
              </Text>
              <Text fontSize="xs" color="fg.muted" position="relative">
                {tr.tapToChoose}
              </Text>
            </Stack>
          )}
        </chakra.button>

        <Stack gap="3" flex="1" minW="0">
          {intro}
          <List.Root gap="1.5" variant="plain">
            {rules.map((rule) => (
              <List.Item key={rule} fontSize="sm" color="fg">
                <List.Indicator asChild color={preview ? "green.600" : "gold.500"}>
                  {preview ? <CircleCheck size={16} /> : <Check size={16} />}
                </List.Indicator>
                {rule}
              </List.Item>
            ))}
          </List.Root>
          <Box>
            <Button size="sm" variant="outline" colorPalette="brand" loading={preparing} onClick={() => fileInput.current?.click()}>
              <Icon size={16} aria-hidden />
              {preview ? tr.changePhoto : tr.choosePhoto}
            </Button>
          </Box>
        </Stack>
      </Flex>

      {error && (
        <Text fontSize="sm" color="fg.error" role="alert">
          {error}
        </Text>
      )}
      <input
        ref={fileInput}
        type="file"
        accept="image/jpeg,image/png"
        hidden
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = ""; // allow choosing the same file again
          if (file) onFile(file);
        }}
      />
    </Stack>
  );
}

interface PickerProps {
  preview: string | null;
  preparing: boolean;
  error?: string;
  onFile: (file: File) => void;
}

// The passport-shaped drop zone (35:45), with a guide for where the face sits.
function PhotoPicker(props: PickerProps) {
  const tr = useI18n().t.register;
  return (
    <ImagePicker
      {...props}
      icon={Camera}
      box={{ w: { base: "44", md: "48" }, aspectRatio: PASSPORT_RATIO }}
      fit="cover"
      labels={{ changeAria: tr.photoChangeAria, uploadAria: tr.photoUploadAria, alt: tr.photoAlt, upload: tr.uploadPhoto }}
      guide={
        <Box
          position="absolute"
          top="14%"
          left="50%"
          transform="translateX(-50%)"
          w="52%"
          h="50%"
          rounded="full"
          borderWidth="1.5px"
          borderStyle="dashed"
          borderColor="brand.200"
          pointerEvents="none"
          aria-hidden
        />
      }
      intro={
        <Text fontSize="sm" color="fg.muted">
          {tr.photoIntro}
        </Text>
      }
      rules={tr.photoRules}
    />
  );
}

// The ID card (Karangamuntu) or passport: a card-shaped drop zone, the whole document visible,
// with whether this participant must give it (from 18) or not.
function IdDocumentPicker({ required, ...props }: PickerProps & { required: boolean | null /* null: no date of birth yet */ }) {
  const tr = useI18n().t.register;
  return (
    <ImagePicker
      {...props}
      icon={IdCard}
      box={{ w: { base: "full", sm: "64" }, maxW: "72", aspectRatio: ID_CARD_RATIO }}
      fit="contain"
      labels={{ changeAria: tr.idChangeAria, uploadAria: tr.idUploadAria, alt: tr.idAlt, upload: tr.uploadId }}
      intro={
        <>
          <Text fontSize="sm" color="fg.muted">
            {tr.idIntro}
          </Text>
          <Text
            fontSize="sm"
            fontWeight="medium"
            px="3"
            py="2"
            rounded="lg"
            bg={required === false ? "green.50" : "gold.50"}
            color={required === false ? "green.800" : "brand.900"}
          >
            {required === null
              ? tr.idRequiredFrom(ID_DOCUMENT_AGE)
              : required
                ? tr.idRequiredAdult(ID_DOCUMENT_AGE)
                : tr.idOptionalMinor(ID_DOCUMENT_AGE)}
          </Text>
        </>
      }
      rules={tr.idRules}
    />
  );
}

function Section({ number, title, children }: { number: number; title: string; children: ReactNode }) {
  return (
    <Stack gap="4">
      <Stack gap="2">
        <Flex align="center" gap="3">
          <Circle size="7" bg="brand.900" color="gold.300" fontSize="sm" fontWeight="semibold">
            {number}
          </Circle>
          <Heading as="h2" fontFamily="display" fontSize="lg" color="brand.900">
            {title}
          </Heading>
        </Flex>
        <Separator borderColor="gold.200" />
      </Stack>
      {children}
    </Stack>
  );
}

// Today in the phone's own time zone (toISOString would give the UTC date, a day off at night).
const todayIso = () => {
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};
// The earliest birthday that is still MAX_AGE or younger today.
const oldestBirthIso = () => {
  const d = new Date();
  d.setUTCFullYear(d.getUTCFullYear() - MAX_AGE - 1);
  d.setUTCDate(d.getUTCDate() + 1);
  return d.toISOString().slice(0, 10);
};
