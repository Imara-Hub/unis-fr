"use client";

import { useApolloClient, useMutation, useQuery } from "@apollo/client/react";
import {
  Alert,
  Badge,
  Box,
  Button,
  Card,
  Flex,
  Grid,
  Heading,
  Input,
  Stack,
  Text,
} from "@chakra-ui/react";
import NextLink from "next/link";
import { useRef, useState, useSyncExternalStore, type FormEvent, type ReactNode } from "react";
import { confirmDialog } from "@/components/ConfirmDialog";
import { ErrorAlert } from "@/components/ErrorAlert";
import { FormField } from "@/components/FormField";
import { MIN_PASSWORD_LENGTH, PasswordStrength } from "@/components/PasswordInput";
import { PageBanner } from "@/components/PageBanner";
import { PublishReviews } from "@/components/PublishReviews";
import { CompetitionYears } from "@/components/Seasons";
import { YearLook } from "@/components/YearLook";
import { ShareLink } from "@/components/ShareLink";
import { TeamMembers } from "@/components/TeamMembers";
import { toaster } from "@/components/Toaster";
import { UserAvatar } from "@/components/UserAvatar";
import { uploadAvatar } from "@/lib/account";
import { GREETING } from "@/lib/greeting";
import { readApiError } from "@/lib/errors";
import { CHANGE_PASSWORD, ME, REMOVE_AVATAR, UPDATE_PROFILE, type User } from "@/lib/graphql/auth";
import { SCORING_RULES, sautiShares, STAGE, type ScoringRules } from "@/lib/graphql/judging";
import { SET_RESULTS_PUBLISHED, SETTINGS, UPDATE_SETTINGS, type Settings } from "@/lib/graphql/participants";
import { preparePhoto } from "@/lib/register";
import { ORG_ACCESS_KEY, REGENERATE_ACCESS_KEY, ROLE_LABELS } from "@/lib/graphql/staff";
import type { AppKey } from "@/lib/i18n";
import { CalendarDays, Camera, Check, KeyRound, Lock, SearchCheck, Trophy, UserRound, Users } from "lucide-react";
import { useI18n } from "@/lib/i18n";
import { MARK_TYPES } from "@/lib/marks";

type Section = "profile" | "password" | "competition" | "years" | "check" | "team" | "access";

const SECTIONS: { key: Section; label: AppKey; hint: AppKey; adminOnly: boolean; icon: ReactNode }[] = [
  { key: "profile", label: "My profile", hint: "Picture and name", adminOnly: false, icon: <UserIcon /> },
  // Judges and staff get their password from the admin, who can always read it (Team, Login details).
  { key: "password", label: "Password", hint: "Change your password", adminOnly: true, icon: <LockIcon /> },
  { key: "competition", label: "Competition", hint: "Judges and pass mark", adminOnly: true, icon: <TrophyIcon /> },
  { key: "years", label: "Competition years", hint: "Past years, start a new one", adminOnly: true, icon: <CalendarDays size={18} aria-hidden /> },
  { key: "check", label: "Registration check", hint: "Accepted or rejected, public", adminOnly: true, icon: <SearchCheck size={18} aria-hidden /> },
  { key: "team", label: "Team members", hint: "Roles, names, access", adminOnly: true, icon: <TeamIcon /> },
  { key: "access", label: "Access to the app", hint: "Entry link for owners", adminOnly: true, icon: <KeyIcon /> },
];

function subscribeHash(listener: () => void) {
  window.addEventListener("hashchange", listener);
  return () => window.removeEventListener("hashchange", listener);
}

export default function SettingsPage() {
  const { data } = useQuery(ME);
  const user = data?.me;
  // Open the section in the address (#password, #team…), so a link can point to it.
  // The hash is read only in the browser, so the server and the first browser render agree.
  const hash = useSyncExternalStore(subscribeHash, () => window.location.hash.slice(1), () => "");
  const [picked, setPicked] = useState<Section | null>(null);
  const { tx } = useI18n();
  const section: Section = picked ?? (SECTIONS.some((s) => s.key === hash) ? (hash as Section) : "profile");
  if (!user) return null;

  const isAdmin = user.role === "ADMIN";
  const sections = SECTIONS.filter((s) => isAdmin || !s.adminOnly);
  const current = sections.some((s) => s.key === section) ? section : "profile";

  function open(key: Section) {
    setPicked(key);
    history.replaceState(null, "", `#${key}`);
  }

  return (
    <>
      <PageBanner
        eyebrow={tx("Account")}
        title={tx("Settings")}
        description={
          isAdmin
            ? tx("Your profile and password, the competition rules, and the people on your team.")
            : tx("Your profile picture, your name and your password.")
        }
      />

      <Grid templateColumns={{ base: "1fr", lg: "240px 1fr" }} gap={{ base: "5", lg: "8" }} alignItems="start">
        {/* Section menu: a column on computers, a row of tabs on phones */}
        <Card.Root position={{ lg: "sticky" }} top={{ lg: "24" }}>
          <Card.Body p="2">
            <Flex as="nav" aria-label={tx("Settings sections")} direction={{ base: "row", lg: "column" }} gap="1" wrap={{ base: "wrap", lg: "nowrap" }}>
              {sections.map((s) => {
                const active = current === s.key;
                return (
                  <Flex
                    as="button"
                    key={s.key}
                    onClick={() => open(s.key)}
                    aria-current={active ? "page" : undefined}
                    align="center"
                    gap="3"
                    px="3"
                    py="2.5"
                    rounded="md"
                    textAlign="start"
                    flexShrink={0}
                    position="relative"
                    bg={active ? "brand.50" : "transparent"}
                    color={active ? "brand.900" : "fg.muted"}
                    cursor="pointer"
                    _hover={{ bg: active ? "brand.50" : "bg.subtle", color: "brand.900" }}
                    _focusVisible={{ outline: "2px solid", outlineColor: "brand.500" }}
                  >
                    {active && (
                      <Box
                        position="absolute"
                        left="0"
                        top="2"
                        bottom="2"
                        w="0.5"
                        rounded="full"
                        bg="gold.400"
                        display={{ base: "none", lg: "block" }}
                      />
                    )}
                    <Box color={active ? "gold.600" : "currentColor"}>{s.icon}</Box>
                    <Box>
                      <Text fontSize="sm" fontWeight={active ? "semibold" : "medium"} whiteSpace="nowrap">
                        {tx(s.label)}
                      </Text>
                      <Text fontSize="xs" color="fg.muted" display={{ base: "none", lg: "block" }}>
                        {tx(s.hint)}
                      </Text>
                    </Box>
                  </Flex>
                );
              })}
            </Flex>
          </Card.Body>
        </Card.Root>

        <Box minW="0">
          {current === "profile" && <ProfileSection user={user} />}
          {current === "password" && <PasswordSection />}
          {current === "competition" && <CompetitionSection />}
          {current === "years" && (
            <SectionCard title={tx("Competition years")} description={tx("Look back at a past year, or start the next one.")}>
              <CompetitionYears />
            </SectionCard>
          )}
          {current === "years" && (
            <Box mt="6">
              <SectionCard title={tx("The year's look")} description={tx("Edition line and banner of this year's forms and public pages.")}>
                <YearLook />
              </SectionCard>
            </Box>
          )}
          {current === "check" && (
            <SectionCard
              title={tx("Registration check")}
              description={tx("The public page where people type their name to see if their registration was accepted, or why it was rejected.")}
            >
              <PublishReviews framed={false} />
            </SectionCard>
          )}
          {current === "team" && <TeamSection />}
          {current === "access" && <AccessSection />}
        </Box>
      </Grid>
    </>
  );
}

// Card with a title line, used by every section.
function SectionCard({ title, description, children }: { title: string; description: string; children: ReactNode }) {
  return (
    <Card.Root overflow="hidden" borderTopWidth="3px" borderTopColor="gold.400">
      <Box px={{ base: "5", md: "7" }} pt="6" pb="4" borderBottomWidth="1px">
        <Heading size="lg" color="brand.900">
          {title}
        </Heading>
        <Text fontSize="sm" color="fg.muted">
          {description}
        </Text>
      </Box>
      <Card.Body px={{ base: "5", md: "7" }} py="6">
        {children}
      </Card.Body>
    </Card.Root>
  );
}

function Saved({ children }: { children?: string }) {
  const { tx } = useI18n();
  return (
    <Flex align="center" gap="1.5" color="green.700" fontSize="sm">
      <CheckIcon />
      {children ?? tx("Saved.")}
    </Flex>
  );
}

// ——— My profile ———

function ProfileSection({ user }: { user: User }) {
  const client = useApolloClient();
  const fileInput = useRef<HTMLInputElement>(null);
  const [name, setName] = useState(user.name);
  // Renamed elsewhere (another tab, a refetch): the field follows the saved name.
  const [savedName, setSavedName] = useState(user.name);
  if (savedName !== user.name) {
    setSavedName(user.name);
    setName(user.name);
  }
  const [nameError, setNameError] = useState<string>();
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [updateProfile, { loading: saving }] = useMutation(UPDATE_PROFILE);
  const [removeAvatar, { loading: removing }] = useMutation(REMOVE_AVATAR);
  const { tx } = useI18n();

  async function onPickPhoto(file: File | undefined) {
    if (!file) return;
    setError(null);
    setUploading(true);
    try {
      const photo = await preparePhoto(file).catch(() => null);
      if (!photo) {
        setError(tx("This file is not a picture we can use. Choose a JPG or PNG photo."));
        return;
      }
      const result = await uploadAvatar(photo);
      if ("message" in result) setError(result.message);
      else await client.refetchQueries({ include: [ME] }); // navbar and this page show the new picture
    } finally {
      setUploading(false);
      if (fileInput.current) fileInput.current.value = "";
    }
  }

  async function onRemovePhoto() {
    setError(null);
    try {
      await removeAvatar();
    } catch (err) {
      setError(readApiError(err).message);
    }
  }

  async function onSave(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setNameError(undefined);
    setSaved(false);
    try {
      await updateProfile({ variables: { input: { name } } });
      setSaved(true);
    } catch (err) {
      const apiError = readApiError(err);
      setError(apiError.message);
      setNameError(apiError.fields.name);
    }
  }

  return (
    <SectionCard title={tx("My profile")} description={tx("How you appear to the rest of the team.")}>
      <Stack gap="7">
        <ErrorAlert message={error} />

        {/* Picture */}
        <Flex gap="5" align="center" direction={{ base: "column", sm: "row" }} textAlign={{ base: "center", sm: "start" }}>
          <Box p="1" rounded="full" borderWidth="2px" borderColor="gold.400">
            <UserAvatar name={user.name} avatarUrl={user.avatarUrl} size="2xl" />
          </Box>
          <Stack gap="2">
            <Box>
              <Text fontWeight="semibold">{tx("Profile picture")}</Text>
              <Text fontSize="sm" color="fg.muted">
                {tx("A clear photo of your face. JPG or PNG.")}
              </Text>
            </Box>
            <Flex gap="2" justify={{ base: "center", sm: "flex-start" }} wrap="wrap">
              <input
                ref={fileInput}
                type="file"
                accept="image/jpeg,image/png"
                hidden
                onChange={(e) => onPickPhoto(e.target.files?.[0])}
              />
              <Button size="sm" colorPalette="brand" loading={uploading} onClick={() => fileInput.current?.click()}>
                <CameraIcon />
                {user.avatarUrl ? tx("Change picture") : tx("Upload picture")}
              </Button>
              {user.avatarUrl && (
                <Button size="sm" variant="ghost" colorPalette="red" loading={removing} onClick={onRemovePhoto}>
                  {tx("Remove")}
                </Button>
              )}
            </Flex>
          </Stack>
        </Flex>

        {/* Name and account */}
        <form onSubmit={onSave} noValidate>
          <Stack gap="5" pt="6" borderTopWidth="1px">
            <Grid templateColumns={{ base: "1fr", md: "1fr 1fr" }} gap="5">
              <FormField label={tx("Full name")} error={nameError}>
                <Input
                  value={name}
                  onChange={(e) => {
                    setName(e.target.value);
                    setSaved(false);
                  }}
                />
              </FormField>
              <FormField label={tx("Email")} required={false} helper={tx("Used to log in. Ask the admin to change it.")}>
                <Input value={user.email ?? ""} readOnly bg="bg.subtle" color="fg.muted" />
              </FormField>
            </Grid>
            <Flex align="center" gap="2" fontSize="sm" color="fg.muted">
              {tx("Role:")}
              <Badge colorPalette={user.role === "ADMIN" ? "gold" : "brand"} variant="subtle">
                {tx(ROLE_LABELS[user.role])}
              </Badge>
            </Flex>
            <Flex gap="3" align="center">
              <Button type="submit" colorPalette="brand" loading={saving} disabled={name.trim() === user.name || name.trim().length < 2}>
                {tx("Save changes")}
              </Button>
              {saved && name.trim() === user.name && <Saved />}
            </Flex>
          </Stack>
        </form>
      </Stack>
    </SectionCard>
  );
}

// ——— Password ———

function PasswordSection() {
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [confirm, setConfirm] = useState("");
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const [changePassword, { loading }] = useMutation(CHANGE_PASSWORD);
  const { tx } = useI18n();

  const mismatch = confirm.length > 0 && confirm !== next;

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setFieldErrors({});
    setDone(false);
    if (next !== confirm) return;
    try {
      await changePassword({ variables: { input: { currentPassword: current, newPassword: next } } });
      setDone(true);
      setCurrent("");
      setNext("");
      setConfirm("");
    } catch (err) {
      const apiError = readApiError(err);
      setError(apiError.message);
      setFieldErrors(apiError.fields);
    }
  }

  return (
    <SectionCard title={tx("Password")} description={tx("Use at least 10 characters. A short sentence is easy to remember.")}>
      <form onSubmit={onSubmit} noValidate>
        <Stack gap="5" maxW="md">
          <ErrorAlert message={error} />
          {done && (
            <Alert.Root status="success">
              <Alert.Indicator />
              <Alert.Content>
                <Alert.Title>{tx("Password changed")}</Alert.Title>
                <Alert.Description>{tx("You stay logged in here. Your other devices were logged out.")}</Alert.Description>
              </Alert.Content>
            </Alert.Root>
          )}
          <FormField label={tx("Current password")} error={fieldErrors.currentPassword}>
            <Input type="password" autoComplete="current-password" value={current} onChange={(e) => setCurrent(e.target.value)} />
          </FormField>
          <FormField label={tx("New password")} error={fieldErrors.newPassword}>
            <Input type="password" autoComplete="new-password" value={next} onChange={(e) => setNext(e.target.value)} />
            {!fieldErrors.newPassword && <PasswordStrength value={next} />}
          </FormField>
          <FormField label={tx("Repeat the new password")} error={mismatch ? tx("The two passwords are not the same") : undefined}>
            <Input type="password" autoComplete="new-password" value={confirm} onChange={(e) => setConfirm(e.target.value)} />
          </FormField>
          <Flex>
            <Button type="submit" colorPalette="brand" loading={loading} disabled={!current || next.length < MIN_PASSWORD_LENGTH || next !== confirm}>
              {tx("Change password")}
            </Button>
          </Flex>
        </Stack>
      </form>
    </SectionCard>
  );
}

// ——— Competition (admin) ———

function CompetitionSection() {
  const { data, loading, error } = useQuery(SETTINGS);
  const rules = useQuery(SCORING_RULES);
  const failed = error ?? rules.error;
  const { tx } = useI18n();
  return (
    <SectionCard title={tx("Competition")} description={tx("How the judges’ sheets turn into a final score, and Passed or Failed.")}>
      {loading || rules.loading ? (
        <Text color="fg.muted">{tx("Loading…")}</Text>
      ) : failed || !data || !rules.data ? (
        <ErrorAlert message={readApiError(failed).message} />
      ) : (
        <Stack gap="8">
          <ScoringOverview rules={rules.data.tasfia} />
          <ScoringOverview rules={rules.data.final} />
          <CompetitionForm settings={data.settings} rules={rules.data.tasfia} />
          <PublishResults settings={data.settings} />
        </Stack>
      )}
    </SectionCard>
  );
}

const noSubscribe = () => () => {};

// The public results page (/results): hidden until the admin publishes, then anyone can type a name.
function PublishResults({ settings }: { settings: Settings }) {
  const { tx } = useI18n();
  const [setPublished, { loading, error }] = useMutation(SET_RESULTS_PUBLISHED, { refetchQueries: [SETTINGS] });
  const published = Boolean(settings.resultsPublished);
  // The page's own origin: empty on the server and the first client render (so they agree),
  // then the real one.
  const origin = useSyncExternalStore(noSubscribe, () => window.location.origin, () => "");
  const url = `${origin}/results`;

  async function toggle() {
    const ok = await confirmDialog({
      title: published ? tx("Hide the results?") : tx("Publish the results?"),
      message: published
        ? tx("The results page will show nothing again until you publish.")
        : tx("Anyone with the results link can then type a participant's name and see if they passed. Publish only when all judging is done."),
      confirmLabel: published ? tx("Hide the results") : tx("Publish the results"),
      destructive: published,
    });
    if (!ok) return;
    const res = await setPublished({ variables: { published: !published } }).catch(() => null);
    if (res?.data) {
      toaster.create({ type: "success", title: published ? tx("Results hidden") : tx("Results published") });
    }
  }

  return (
    <Stack gap="4" borderTopWidth="1px" pt="6">
      <Flex justify="space-between" align={{ base: "flex-start", md: "center" }} gap="4" direction={{ base: "column", md: "row" }}>
        <Box>
          <Flex align="center" gap="2">
            <Heading size="md" color="brand.900">
              {tx("Results page")}
            </Heading>
            <Badge colorPalette={published ? "green" : "gray"}>{published ? tx("Published") : tx("Not published")}</Badge>
          </Flex>
          <Text fontSize="sm" color="fg.muted">
            {tx("Participants, parents and schools type the participant's name to see if they passed. Nothing shows until you publish.")}
          </Text>
        </Box>
        <Button colorPalette={published ? "red" : "brand"} variant={published ? "outline" : "solid"} loading={loading} onClick={toggle} flexShrink={0}>
          {published ? tx("Hide the results") : tx("Publish the results")}
        </Button>
      </Flex>
      {error && <ErrorAlert message={readApiError(error).message} />}
      <ShareLink url={url} message={`${GREETING}! ${tx("See the Quran competition (Musabaqa) results with this link:")}`} qr />
    </Stack>
  );
}

// The paper sheet (fixed): how one judge's 100 points are made, and the penalties.
function ScoringOverview({ rules: r }: { rules: ScoringRules }) {
  const raw = r.points.reduce((a, b) => a + b, 0);
  const shares = sautiShares(r);
  const { tx } = useI18n();
  const parts = [
    ...r.points.map((points, i) => ({
      key: `q${i + 1}`,
      text: `${tx("Q{n}", { n: i + 1 })} · ${points}`,
      share: points,
      color: ["#23305F", "#34437F", "#4A5A9C"][i % 3],
    })),
    ...(r.presencePoints > 0 ? [{ key: "presence", text: String(r.presencePoints), share: r.presencePoints, color: "#F9971D" }] : []),
  ];
  // Fath, Tanbih, Tajweed, Kusita: the order the judges mark them in.
  const penalties = MARK_TYPES.map((t) => ({ sign: t.sign, name: `${t.name} · ${tx(t.rule)}`, points: t.penalty(r) }));

  return (
    <Stack gap="4">
      <Box>
        <Text fontWeight="semibold" color="brand.900">
          {r.round === "FINAL" ? tx("Final: one judge’s sheet = 100 points") : tx("Tasfia: one judge’s sheet = 100 points")}
        </Text>
        <Text fontSize="sm" color="fg.muted">
          {r.presencePoints > 0
            ? tx("{n} questions of {points} points ({raw} in all) plus {presence} for being present. The voice (sauti, out of {sauti}) is inside the questions: {share} in each, lost with a deleted question. These rules are the same for every judge.", {
                n: r.questions,
                points: r.questionPoints,
                raw,
                presence: r.presencePoints,
                sauti: r.sautiMax,
                share: shares[0]!,
              })
            : tx("Questions of {list} points, no point for being present. The voice (sauti, out of {sauti}) is inside the questions in proportion to their points: {shares}, lost with a deleted question. These rules are the same for every judge.", {
                list: r.points.join(" + "),
                sauti: r.sautiMax,
                shares: shares.join(" / "),
              })}
        </Text>
      </Box>

      {/* The 100 points as one bar */}
      <Box>
        <Flex h="9" rounded="lg" overflow="hidden" gap="2px" bg="white">
          {parts.map((p) => (
            <Flex key={p.key} w={`${p.share}%`} bg={p.color} color="white" align="center" justify="center" fontSize="xs" fontWeight="semibold" minW="4">
              <Text truncate px="1">
                {p.text}
              </Text>
            </Flex>
          ))}
        </Flex>
        <Flex justify="space-between" mt="1.5" fontSize="xs" color="fg.muted">
          <Text>{tx("Questions: {n} points, sauti {sauti} inside", { n: raw, sauti: r.sautiMax })}</Text>
          {r.presencePoints > 0 && <Text>{tx("Presence: {n}", { n: r.presencePoints })}</Text>}
        </Flex>
      </Box>

      <Grid templateColumns={{ base: "1fr", md: "repeat(3, 1fr)" }} gap="3">
        {penalties.map((p) => (
          <Flex key={p.sign} gap="3" align="center" p="3" rounded="lg" borderWidth="1px" bg="bg.subtle">
            <Flex w="9" h="9" rounded="md" bg="white" borderWidth="1px" align="center" justify="center" fontWeight="bold" fontSize="lg" color="brand.900" flexShrink={0}>
              {p.sign}
            </Flex>
            <Box minW="0">
              <Text fontWeight="bold" color="red.600" fontSize="sm">
                −{p.points}
              </Text>
              <Text fontSize="xs" color="fg.muted">
                {p.name}
              </Text>
            </Box>
          </Flex>
        ))}
      </Grid>
      <Text fontSize="sm" color="fg.muted">
        {tx("Reminder number {n} (●) deletes the question (it gets 0). The final score is the average of the judges’ sheets.", { n: r.fathLimit })}
      </Text>
    </Stack>
  );
}

// What the admin decides: how many judges sit on the panel and the pass mark (out of 100).
function CompetitionForm({ settings, rules }: { settings: Settings; rules: ScoringRules }) {
  const total = rules.total;
  const [passMark, setPassMark] = useState(String(settings.passMark));
  const [judgeCount, setJudgeCount] = useState(settings.judgeCount);
  const [finalistCount, setFinalistCount] = useState(String(settings.finalistCount));
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [update, { loading }] = useMutation(UPDATE_SETTINGS);
  const { tx } = useI18n();
  // Once the final started, the tasfia's rules are fixed (the finalists were chosen with them): the
  // API refuses any change, so the form only shows them.
  const stage = useQuery(STAGE, { fetchPolicy: "cache-and-network" });
  const locked = stage.data?.stage.round === "FINAL";

  const mark = Number(passMark);
  const validMark = passMark.trim() !== "" && Number.isFinite(mark) && mark >= 0 && mark <= total;
  const finalists = Number(finalistCount);
  const validFinalists = finalistCount.trim() !== "" && Number.isInteger(finalists) && finalists >= 0 && finalists <= 1000;
  const changed =
    mark !== settings.passMark ||
    judgeCount !== settings.judgeCount ||
    finalists !== settings.finalistCount ||
    settings.maxScore !== total;
  const pct = validMark ? (mark / total) * 100 : 0;

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setFieldErrors({});
    setSaved(false);
    try {
      // The sheet always totals 100, so the maximum follows the rules.
      await update({ variables: { input: { passMark: mark, maxScore: total, judgeCount, finalistCount: finalists } } });
      setSaved(true);
    } catch (err) {
      const apiError = readApiError(err);
      setError(apiError.message);
      setFieldErrors(apiError.fields);
    }
  }

  return (
    <form onSubmit={onSubmit} noValidate>
      <Stack gap="6" pt="6" borderTopWidth="1px">
        <ErrorAlert message={error} />

        {locked && (
          <Flex gap="3" align="flex-start" p="4" rounded="lg" bg="gold.50" borderWidth="1px" borderColor="gold.200" color="brand.900">
            <Box flexShrink={0} mt="0.5" color="gold.600">
              <Lock size={18} aria-hidden />
            </Box>
            <Stack gap="1">
              <Text fontWeight="semibold">{tx("The final has started: these rules are fixed")}</Text>
              <Text fontSize="sm" color="fg.muted">
                {tx("The finalists were chosen with this pass mark, this number of places and this panel, so they can no longer change. The judges of the final are set on the Team page.")}
              </Text>
              <Box>
                <Button asChild size="sm" variant="outline" colorPalette="brand" mt="1">
                  <NextLink href="/team">{tx("Open the Team page")}</NextLink>
                </Button>
              </Box>
            </Stack>
          </Flex>
        )}

        {/* Panel size */}
        <Box>
          <Text fontWeight="semibold" color="brand.900">
            {tx("Judges on the panel")}
          </Text>
          <Text fontSize="sm" color="fg.muted" mb="3">
            {tx("Every judge marks every participant. The final score appears once all of them have submitted.")}
          </Text>
          <Flex align="center" gap="3" wrap="wrap">
            <Flex align="center" borderWidth="1px" rounded="lg" overflow="hidden">
              <Button type="button" variant="ghost" rounded="none" onClick={() => setJudgeCount((n) => Math.max(1, n - 1))} disabled={locked || judgeCount <= 1} aria-label={tx("One judge less")}>
                −
              </Button>
              <Text w="12" textAlign="center" fontSize="xl" fontWeight="bold" color="brand.900" fontVariantNumeric="tabular-nums">
                {judgeCount}
              </Text>
              <Button type="button" variant="ghost" rounded="none" onClick={() => setJudgeCount((n) => Math.min(20, n + 1))} disabled={locked || judgeCount >= 20} aria-label={tx("One judge more")}>
                +
              </Button>
            </Flex>
            <Text fontSize="sm" color="fg.muted">
              {tx("Final score = (sheet 1 + … + sheet {n}) ÷ {n}", { n: judgeCount })}
            </Text>
          </Flex>
          {fieldErrors.judgeCount && (
            <Text color="fg.error" fontSize="sm" mt="1">
              {fieldErrors.judgeCount}
            </Text>
          )}
        </Box>

        {/* Pass mark */}
        <Box>
          <Text fontWeight="semibold" color="brand.900">
            {tx("Pass mark")}
          </Text>
          <Text fontSize="sm" color="fg.muted" mb="3">
            {tx("A final score of this or more is Passed; below is Failed.")}
          </Text>
          <Flex align="center" gap="3" wrap="wrap">
            <Flex align="baseline" gap="1.5">
              <Input type="number" min={0} max={total} step="0.5" w="24" fontSize="xl" fontWeight="bold" value={passMark} onChange={(e) => setPassMark(e.target.value)} disabled={locked} aria-label={tx("Pass mark")} />
              <Text color="fg.muted">/ {total}</Text>
            </Flex>
            <Flex gap="1.5" wrap="wrap">
              {[50, 60, 70, 80].map((v) => (
                <Button key={v} type="button" size="sm" variant={mark === v ? "solid" : "outline"} colorPalette={mark === v ? "brand" : "gray"} disabled={locked} onClick={() => setPassMark(String(v))}>
                  {v}
                </Button>
              ))}
            </Flex>
          </Flex>
          {(fieldErrors.passMark || !validMark) && (
            <Text color="fg.error" fontSize="sm" mt="1">
              {fieldErrors.passMark ?? tx("Give a number between 0 and {n}.", { n: total })}
            </Text>
          )}

          <Box mt="4" p="4" rounded="md" bg="bg.subtle" borderWidth="1px">
            {/* Two bars side by side, each as long as its share of the total: Failed, then Passed. The green one
                never vanishes (a pass mark of 100: only a full score passes), so its label stays. */}
            <Flex gap="2" align="flex-start">
              {pct > 0 && (
                <Box flex={pct} minW="0">
                  <Box h="3" rounded="full" bg="#dc2626" />
                  <Text mt="2" fontSize="xs" fontWeight="semibold" color="#b91c1c" truncate>
                    0 · {tx("Failed")}
                  </Text>
                </Box>
              )}
              {(
                <Box flex={Math.max(100 - pct, 12)} minW="0">
                  <Box h="3" rounded="full" bg="#16a34a" />
                  <Flex justify="space-between" gap="2" mt="2" fontSize="xs" fontWeight="semibold" color="#15803d">
                    <Text truncate>{validMark ? tx("{n} and more = Passed", { n: mark }) : "?"}</Text>
                    <Text flexShrink={0} fontVariantNumeric="tabular-nums">
                      {total}
                    </Text>
                  </Flex>
                </Box>
              )}
            </Flex>
          </Box>
        </Box>

        {/* The final */}
        <Box>
          <Text fontWeight="semibold" color="brand.900">
            {tx("Places in the final")}
          </Text>
          <Text fontSize="sm" color="fg.muted" mb="3">
            {tx("The best of those who passed go to the final: highest score first. At the same score, by name A–Z. 0 = no final.")}
          </Text>
          <Flex align="center" gap="3" wrap="wrap">
            <Input type="number" min={0} max={1000} step="1" w="24" fontSize="xl" fontWeight="bold" value={finalistCount} onChange={(e) => setFinalistCount(e.target.value)} disabled={locked} aria-label={tx("Places in the final")} />
            <Flex gap="1.5" wrap="wrap">
              {[10, 20, 30].map((v) => (
                <Button key={v} type="button" size="sm" variant={finalists === v ? "solid" : "outline"} colorPalette={finalists === v ? "brand" : "gray"} disabled={locked} onClick={() => setFinalistCount(String(v))}>
                  {v}
                </Button>
              ))}
            </Flex>
          </Flex>
          {(fieldErrors.finalistCount || !validFinalists) && (
            <Text color="fg.error" fontSize="sm" mt="1">
              {fieldErrors.finalistCount ?? tx("Give a whole number between 0 and {n}.", { n: 1000 })}
            </Text>
          )}
        </Box>

        {!locked && (
          <>
            <Text fontSize="sm" color="fg.muted">
              {tx("Saving updates every participant’s result immediately.")}
            </Text>
            <Flex gap="3" align="center">
              <Button type="submit" colorPalette="brand" loading={loading} disabled={!changed || !validMark || !validFinalists}>
                {tx("Save")}
              </Button>
              {saved && !changed && <Saved />}
            </Flex>
          </>
        )}
      </Stack>
    </form>
  );
}

// ——— Team members (admin) ———

function TeamSection() {
  const { tx } = useI18n();
  return (
    <SectionCard title={tx("Team members")} description={tx("Change a role, fix a name, pause or remove someone’s access.")}>
      <Stack gap="4">
        <TeamMembers
          empty={
            <Stack align="center" textAlign="center" gap="2" py="8">
              <Text color="gold.400" fontSize="3xl" lineHeight="1" aria-hidden>
                ۞
              </Text>
              <Text fontWeight="semibold" color="brand.900">
                {tx("No judges or staff yet")}
              </Text>
              <Button asChild size="sm" colorPalette="brand" mt="1">
                <NextLink href="/team">{tx("Invite someone")}</NextLink>
              </Button>
            </Stack>
          }
        />
        <Text fontSize="sm" color="fg.muted" pt="2" borderTopWidth="1px">
          {tx("To add someone, send them an invite link from the Team page.")}{" "}
          <Box asChild color="brand.600" fontWeight="semibold" _hover={{ textDecoration: "underline" }}>
            <NextLink href="/team">{tx("Open the Team page")}</NextLink>
          </Box>
        </Text>
      </Stack>
    </SectionCard>
  );
}

// ——— Access to the app (admin) ———

// Who can open the team's pages, and the entry link that unlocks a new device for an owner.
// The key lives in the API (admin only to read). "New key": the API makes one, every device is
// locked out, and this browser opens the new link at once (a fetch of /enter/<key>) so the admin
// is not thrown out of the page they are reading.
function AccessSection() {
  const { data, loading, error } = useQuery(ORG_ACCESS_KEY);
  const [regenerate, { loading: making }] = useMutation(REGENERATE_ACCESS_KEY);
  const [madeError, setMadeError] = useState<string | null>(null);
  const key = data?.orgAccessKey ?? null;
  const origin = useSyncExternalStore(noSubscribe, () => window.location.origin, () => "");
  const { tx } = useI18n();
  const url = key ? `${origin}/enter/${encodeURIComponent(key)}` : "";

  async function makeNewKey() {
    const ok = await confirmDialog({
      title: key ? tx("Make a new entry link?") : tx("Close the app to the public?"),
      message: key
        ? tx("The current link stops working and every phone and computer, yours included, is locked out. This browser opens the new link by itself; send it to the other owners. Judges and staff need a new invite link, or the new entry link.")
        : tx("From now on only browsers that opened an invite link or the entry link can reach the app. This browser opens the new link by itself."),
      confirmLabel: key ? tx("Make a new link") : tx("Close the app to the public"),
      destructive: Boolean(key),
    });
    if (!ok) return;
    setMadeError(null);
    try {
      const res = await regenerate({ refetchQueries: [ORG_ACCESS_KEY] });
      const fresh = res.data?.regenerateAccessKey;
      if (!fresh) return;
      // Unlock this browser with the new key before the next page load.
      const entered = await fetch(`/enter/${encodeURIComponent(fresh)}`, { headers: { accept: "application/json" }, cache: "no-store" }).catch(() => null);
      if (!entered?.ok) {
        setMadeError(tx("The new key is made, but this browser could not open the new link by itself. Open the link below on this device too."));
        return;
      }
      toaster.create({ type: "success", title: tx("New entry link made") });
    } catch (err) {
      setMadeError(readApiError(err).message);
    }
  }

  return (
    <SectionCard title={tx("Access to the app")} description={tx("Who can open the app, and how to unlock a new phone or computer.")}>
      <Stack gap="7">
        {/* How each group gets in */}
        <Stack gap="2" fontSize="sm">
          <AccessRow title={tx("Owners")} text={tx("The entry link below, once per device, then log in.")} />
          <AccessRow title={tx("Judges and staff")} text={tx("The invite link sent from the Team page unlocks their device by itself.")} />
          <AccessRow title={tx("Participants and the public")} text={tx("The registration link and the results page are open to everyone. Nothing else is.")} />
        </Stack>

        <Stack gap="4" borderTopWidth="1px" pt="6">
          <Box>
            <Heading size="md" color="brand.900">
              {tx("Entry link")}
            </Heading>
            <Text fontSize="sm" color="fg.muted">
              {tx("Open it once on a new phone or computer: the app is unlocked there, then log in. Give it only to the owners: anyone who has it reaches the login page.")}
            </Text>
          </Box>

          <ErrorAlert message={madeError} />
          {loading ? (
            <Text color="fg.muted">{tx("Loading…")}</Text>
          ) : error ? (
            <ErrorAlert message={readApiError(error).message} />
          ) : !key ? (
            <AccessWarning title={tx("The app is open to everyone")} text={tx("There is no entry key yet: anyone who types the address sees the login page. Make one to keep the app for the organisation.")} />
          ) : (
            <ShareLink url={url} message={`${GREETING}! ${tx("Here is the entry link to the Musabaqa app. Open it once on your phone or computer, then log in:")}`} qr />
          )}

          {key && (
            <Text fontSize="sm" color="fg.muted">
              {tx("After opening the link, install the app: on Android, the browser menu then “Install app”; on iPhone, Share then “Add to Home Screen”.")}
            </Text>
          )}

          {!loading && !error && (
            <Flex gap="4" align={{ base: "flex-start", md: "center" }} direction={{ base: "column", md: "row" }} pt="4" borderTopWidth="1px">
              <Box flex="1">
                <Text fontWeight="semibold" color="brand.900">
                  {key ? tx("New entry link") : tx("Entry key")}
                </Text>
                <Text fontSize="sm" color="fg.muted">
                  {key
                    ? tx("A phone is lost, or someone leaves? Make a new link: every device then needs a link again.")
                    : tx("Made here, in one tap. You then send the link to the other owners.")}
                </Text>
              </Box>
              <Button colorPalette={key ? "red" : "brand"} variant={key ? "outline" : "solid"} loading={making} onClick={makeNewKey} flexShrink={0}>
                {key ? tx("Make a new link") : tx("Close the app to the public")}
              </Button>
            </Flex>
          )}
        </Stack>
      </Stack>
    </SectionCard>
  );
}

function AccessRow({ title, text }: { title: string; text: string }) {
  return (
    <Flex gap="3" align="flex-start">
      <Box color="gold.600" mt="0.5" flexShrink={0}>
        <Check size={16} aria-hidden />
      </Box>
      <Text>
        <Text as="span" fontWeight="semibold" color="brand.900">
          {title}
        </Text>{" "}
        <Text as="span" color="fg.muted">
          {text}
        </Text>
      </Text>
    </Flex>
  );
}

function AccessWarning({ title, text }: { title: string; text: string }) {
  return (
    <Alert.Root status="warning">
      <Alert.Indicator />
      <Alert.Content>
        <Alert.Title>{title}</Alert.Title>
        <Alert.Description>{text}</Alert.Description>
      </Alert.Content>
    </Alert.Root>
  );
}

// Icons (lucide)
function UserIcon() {
  return <UserRound size={18} aria-hidden />;
}
function KeyIcon() {
  return <KeyRound size={18} aria-hidden />;
}
function LockIcon() {
  return <Lock size={18} aria-hidden />;
}
function TrophyIcon() {
  return <Trophy size={18} aria-hidden />;
}
function TeamIcon() {
  return <Users size={18} aria-hidden />;
}
function CameraIcon() {
  return <Camera size={16} aria-hidden />;
}
function CheckIcon() {
  return <Check size={16} aria-hidden />;
}
