"use client";

import { useQuery } from "@apollo/client/react";
import {
  Box,
  Button,
  Card,
  Circle,
  Flex,
  Grid,
  Heading,
  IconButton,
  Skeleton,
  Stack,
  Text,
  Wrap,
} from "@chakra-ui/react";
import {
  ArrowDownRight,
  ArrowUpRight,
  CircleX,
  Hourglass,
  ChevronLeft,
  ChevronRight,
  ClipboardList,
  ChartColumn,
  FileText,
  Landmark,
  Scale,
  Users,
  CircleCheck,
  Flag,
  Medal,
  Star,
  Trophy,
  type LucideIcon,
} from "lucide-react";
import NextLink from "next/link";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { StarLattice } from "@/components/brand/Octagram";
import {
  BarList,
  ColumnChart,
  DonutChart,
  REVIEW_COLORS,
  SERIES,
  type Column,
  type Slice,
} from "@/components/DashboardCharts";
import { ErrorAlert } from "@/components/ErrorAlert";
import { ExportResultsButton } from "@/components/ExportResultsButton";
import { RESULT_COLORS, ScoreHistogram } from "@/components/OverviewCharts";
import { JudgingDesk } from "@/components/JudgingDesk";
import { readApiError } from "@/lib/errors";
import { GREETING } from "@/lib/greeting";
import { ME, type User } from "@/lib/graphql/auth";
import { ageOf } from "@/lib/dates";
import {
  PARTICIPANT_COUNTS,
  PARTICIPANTS,
  type Counts,
  type ParticipantRow,
  type RegisteredBy,
  type Settings,
} from "@/lib/graphql/participants";
import { REGISTRATION_LINK } from "@/lib/graphql/registration";
import { useI18n } from "@/lib/i18n";

// The dashboard (admin and staff; judges get their judging desk here instead). Cards in a grid:
// registrations week by week and the tasfia's outcome, the results and who competes (rings), the
// spread of the scores and of the ages, where they come from and who registered them. Every card
// reads the same live lists, so they always agree and update together.
export default function DashboardPage() {
  const { data } = useQuery(ME);
  const user = data?.me;
  const isAdmin = user?.role === "ADMIN";
  // Judges have their own home and may not read the counts: no request for them.
  const staffOrAdmin = Boolean(user) && user?.role !== "JUDGE";
  const counts = useQuery(PARTICIPANT_COUNTS, { skip: !staffOrAdmin });
  // The admin sees every registration (new ones waiting for review count too); staff the approved
  // ones. The same cached list as "Latest registrations" below.
  const list = useQuery(PARTICIPANTS, {
    variables: { status: null, search: null, review: isAdmin ? null : "APPROVED" },
    skip: !staffOrAdmin,
  });
  const { tx } = useI18n();
  if (!user) return null;
  // Judges get their own home: the judging desk, not the dashboard.
  if (user.role === "JUDGE") return <JudgingDesk />;

  const c = counts.data?.participantCounts;
  const settings = counts.data?.settings;
  const all = list.data?.participants ?? list.previousData?.participants;
  // Who competes: the approved (the staff's list holds only them anyway).
  const approved = all?.filter((p) => p.review === "APPROVED");
  const gap = { base: "5", md: "6" };

  return (
    <Stack gap={gap}>
      <Welcome user={user} />
      {(counts.error || list.error) && (
        <Flex align="center" gap="3" wrap="wrap">
          <Box flex="1" minW="48">
            <ErrorAlert message={readApiError((counts.error ?? list.error)!).message} />
          </Box>
          <Button
            size="sm"
            variant="outline"
            colorPalette="brand"
            onClick={() => {
              void counts.refetch();
              void list.refetch();
            }}
          >
            {tx("Try again")}
          </Button>
        </Flex>
      )}
      <Grid templateColumns={{ base: "1fr", lg: "repeat(2, minmax(0, 1fr))" }} gap={gap} alignItems="stretch">
        <RegistrationsCard participants={all} isAdmin={isAdmin} />
        <PassedSummary participants={approved} counts={c} settings={settings} />
      </Grid>
      <Grid
        templateColumns={{ base: "1fr", md: "repeat(2, minmax(0, 1fr))", xl: isAdmin ? "repeat(3, minmax(0, 1fr))" : undefined }}
        gap={gap}
        alignItems="stretch"
      >
        <ResultsCard counts={c} failed={Boolean(counts.error)} />
        <GenderCard participants={approved} />
        {isAdmin && <ReviewCard participants={all} />}
      </Grid>
      <Grid templateColumns={{ base: "1fr", lg: "repeat(2, minmax(0, 1fr))" }} gap={gap} alignItems="stretch">
        <ScoreDistribution settings={settings} />
        <AgesCard participants={approved} />
      </Grid>
      <Grid templateColumns={{ base: "1fr", lg: "repeat(2, minmax(0, 1fr))" }} gap={gap} alignItems="stretch">
        <ProvincesCard participants={approved} />
        <RegisteredByCard participants={approved} side />
      </Grid>
    </Stack>
  );
}

// ——— Building blocks ———

// Card title row: an icon, the title (and a line under it), and an optional action on the right.
function CardTitle({
  icon: Icon,
  title,
  subtitle,
  action,
}: {
  icon: LucideIcon;
  title: string;
  subtitle?: ReactNode;
  action?: ReactNode;
}) {
  return (
    <Flex align="flex-start" gap="3" justify="space-between">
      <Flex align="flex-start" gap="3" minW="0">
        <Box color="brand.700" mt="0.5" flexShrink={0}>
          <Icon size={24} strokeWidth={1.75} aria-hidden />
        </Box>
        <Box minW="0">
          <Heading size="md" color="brand.900">
            {title}
          </Heading>
          {subtitle && (
            <Text fontSize="sm" color="fg.muted">
              {subtitle}
            </Text>
          )}
        </Box>
      </Flex>
      {action}
    </Flex>
  );
}

// Empty state inside a card: a round icon, a short title, one line of help, maybe a button.
function EmptyState({ icon: Icon, title, text, action }: { icon: LucideIcon; title: string; text: string; action?: ReactNode }) {
  return (
    <Stack
      flex="1"
      align="center"
      justify="center"
      textAlign="center"
      gap="1.5"
      px="5"
      py="8"
      rounded="xl"
      bg="bg.subtle"
      borderWidth="1px"
      borderStyle="dashed"
      borderColor="blackAlpha.200"
    >
      <Circle size="12" bg="brand.50" color="brand.600" mb="1.5">
        <Icon size={22} strokeWidth={1.75} aria-hidden />
      </Circle>
      <Text fontWeight="semibold" color="brand.900">
        {title}
      </Text>
      <Text fontSize="sm" color="fg.muted" maxW="sm">
        {text}
      </Text>
      {action && <Box mt="3">{action}</Box>}
    </Stack>
  );
}

// ——— Sections ———

// Blue banner with the gold lattice: today, the greeting, main actions.
function Welcome({ user }: { user: User }) {
  const { tx, locale } = useI18n();
  const today = new Date().toLocaleDateString(locale, { weekday: "long", day: "numeric", month: "long", year: "numeric" });

  return (
    <Box
      position="relative"
      overflow="hidden"
      rounded="2xl"
      bg="linear-gradient(120deg, #1A234E 0%, #1E2956 60%, #23305F 100%)"
      color="white"
      px={{ base: "6", md: "9" }}
      py={{ base: "6", md: "7" }}
      boxShadow="0 12px 30px -14px rgba(16,22,58,0.55)"
    >
      {/* Lattice across the band, fading behind the text */}
      <Box position="absolute" inset="0" aria-hidden>
        <StarLattice color="#F9971D" opacity={0.3} />
        <Box
          position="absolute"
          inset="0"
          bg="linear-gradient(to right, rgba(26,35,78,0.97) 0%, rgba(26,35,78,0.8) 40%, rgba(26,35,78,0.2) 100%)"
        />
      </Box>

      <Flex
        position="relative"
        direction={{ base: "column", md: "row" }}
        justify="space-between"
        align={{ md: "flex-end" }}
        gap="6"
      >
        <Stack gap="1" maxW="xl">
          <Text fontSize="xs" fontWeight="semibold" letterSpacing="0.18em" textTransform="uppercase" color="gold.300">
            {today}
          </Text>
          <Heading as="h1" fontFamily="display" fontSize={{ base: "xl", md: "2xl" }} lineHeight="1.2">
            {GREETING}
          </Heading>
          <Text color="whiteAlpha.800" mt="1">
            {user.role === "ADMIN"
              ? tx("Manage registrations and competition results.")
              : tx("Follow the registrations and the results as they come in.")}
          </Text>
        </Stack>

        <Flex gap="3" wrap="wrap" flexShrink={0}>
          <Button asChild size="lg" bg="gold.400" color="brand.950" _hover={{ bg: "gold.300" }}>
            <NextLink href="/participants">
              <Users size={18} aria-hidden />
              {tx("View participants")}
            </NextLink>
          </Button>
          <ExportResultsButton
            size="lg"
            variant="outline"
            color="white"
            bg="whiteAlpha.50"
            borderColor="whiteAlpha.500"
            _hover={{ bg: "whiteAlpha.200" }}
          >
            <FileText size={18} aria-hidden />
            {tx("Export results")}
          </ExportResultsButton>
          <Button
            asChild
            size="lg"
            variant="outline"
            color="white"
            bg="whiteAlpha.50"
            borderColor="whiteAlpha.500"
            _hover={{ bg: "whiteAlpha.200" }}
          >
            <NextLink href="/print/summary">
              <ClipboardList size={18} aria-hidden />
              {tx("Export summary")}
            </NextLink>
          </Button>
        </Flex>
      </Flex>
    </Box>
  );
}

// A dashboard card: the title (and a line under it), a round link to the page it summarizes.
function Panel({
  title,
  subtitle,
  href,
  linkLabel,
  tone = "light",
  children,
}: {
  title: string;
  subtitle?: ReactNode;
  href?: string;
  linkLabel?: string;
  tone?: "light" | "dark"; // dark: navy with gold, like the banner
  children: ReactNode;
}) {
  const dark = tone === "dark";
  return (
    <Card.Root
      h="full"
      rounded="3xl"
      overflow="hidden"
      {...(dark && {
        bg: "linear-gradient(150deg, #1A234E 0%, #23305F 55%, #2C3A73 100%)",
        borderColor: "transparent",
        color: "white",
        shadow: "lg",
      })}
    >
      <Card.Body p="5" gap="3">
        <Flex align="flex-start" justify="space-between" gap="3">
          <Box minW="0">
            <Heading size="md" color={dark ? "white" : "brand.900"}>
              {title}
            </Heading>
            {subtitle && (
              <Text fontSize="sm" color={dark ? "whiteAlpha.700" : "fg.muted"}>
                {subtitle}
              </Text>
            )}
          </Box>
          {href && (
            <IconButton
              asChild
              size="sm"
              variant="outline"
              rounded="full"
              flexShrink={0}
              aria-label={linkLabel ?? title}
              {...(dark && { color: "white", borderColor: "whiteAlpha.400", _hover: { bg: "whiteAlpha.200" } })}
            >
              <NextLink href={href}>
                <ArrowUpRight size={16} />
              </NextLink>
            </IconButton>
          )}
        </Flex>
        {children}
      </Card.Body>
    </Card.Root>
  );
}

// yyyy-mm-dd of a day on this device's calendar.
const dayKey = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const DAY = 86_400_000;
// Monday 00:00 of the week holding `d` (weeks run Monday to Sunday).
function mondayOf(d: Date) {
  const m = new Date(d);
  m.setHours(0, 0, 0, 0);
  m.setDate(m.getDate() - ((m.getDay() + 6) % 7));
  return m;
}
const addDays = (d: Date, n: number) => {
  const x = new Date(d);
  x.setDate(x.getDate() + n);
  return x;
};

// Registrations week by week (Monday to Sunday). While registration is open it shows the week
// going on now, and moves to the new week by itself each Monday; once the admin closes it, the
// card stays on the week of the last registration. The arrows go back through earlier weeks.
// The one dark card of the page: navy like the banner, with gold.
function RegistrationsCard({ participants, isAdmin }: { participants?: ParticipantRow[]; isAdmin: boolean }) {
  const { tx, locale } = useI18n();
  // Only the admin may read the link; for staff the registration counts as still open.
  const link = useQuery(REGISTRATION_LINK, { skip: !isAdmin });
  const closed = isAdmin && link.data ? !link.data.registrationLink?.isOpen : false;
  const [back, setBack] = useState(0); // weeks before the last one
  // The date changes while the page stays open (a tablet left on): checked each minute, so the
  // chart moves to the new week on Monday without a reload.
  const [today, setToday] = useState(() => dayKey(new Date()));
  useEffect(() => {
    const t = setInterval(() => setToday(dayKey(new Date())), 60_000);
    return () => clearInterval(t);
  }, []);

  const data = useMemo(() => {
    const byDay = new Map<string, number>();
    let first: Date | null = null;
    let last: Date | null = null;
    for (const p of participants ?? []) {
      const at = new Date(p.registeredAt);
      const k = dayKey(at);
      byDay.set(k, (byDay.get(k) ?? 0) + 1);
      if (!first || at < first) first = at;
      if (!last || at > last) last = at;
    }
    const now = new Date(`${today}T12:00:00`);
    // The last week to show: this week while open, the week of the last registration once closed.
    const end = mondayOf(closed && last ? last : now);
    const weeks = first ? Math.max(1, Math.round((end.getTime() - mondayOf(first).getTime()) / (7 * DAY)) + 1) : 1;
    return { byDay, end, weeks, todayKey: today };
  }, [participants, closed, today]);

  const step = Math.min(back, data.weeks - 1);
  const monday = addDays(data.end, -7 * step);
  const count = (from: Date) => Array.from({ length: 7 }, (_, i) => data.byDay.get(dayKey(addDays(from, i))) ?? 0);
  const values = count(monday);
  const before = count(addDays(monday, -7)).reduce((a, b) => a + b, 0);
  const total = values.reduce((a, b) => a + b, 0);
  const busiest = Math.max(0, ...values);
  const days: Column[] = values.map((value, i) => {
    const d = addDays(monday, i);
    return {
      key: dayKey(d),
      label: d.toLocaleDateString(locale, { weekday: "short" }),
      tip: d.toLocaleDateString(locale, { weekday: "long", day: "numeric", month: "long" }),
      value,
      accent: busiest > 0 && value === busiest,
      current: dayKey(d) === data.todayKey,
    };
  });
  // Days of this week so far (the week going on now is not over yet).
  const isNow = monday.getTime() === mondayOf(new Date(`${data.todayKey}T12:00:00`)).getTime();
  const daysSoFar = isNow ? ((new Date(`${data.todayKey}T12:00:00`).getDay() + 6) % 7) + 1 : 7;
  const average = Math.round((total / daysSoFar) * 10) / 10;
  const busiestDay = busiest > 0 ? addDays(monday, values.indexOf(busiest)).toLocaleDateString(locale, { weekday: "long" }) : "—";
  const range = `${monday.toLocaleDateString(locale, { day: "numeric", month: "short" })} – ${addDays(monday, 6).toLocaleDateString(locale, { day: "numeric", month: "short" })}`;

  const change = before > 0 ? Math.round(((total - before) / before) * 100) : null;
  const up = change === null ? total > 0 : change > 0;
  const down = change !== null && change < 0;

  return (
    <Panel
      tone="dark"
      title={tx("Registrations")}
      subtitle={
        <Flex as="span" align="center" gap="1.5">
          {isAdmin && link.data && (
            <Box as="span" w="2" h="2" rounded="full" bg={closed ? "red.300" : "green.300"} flexShrink={0} />
          )}
          {isAdmin && link.data ? (closed ? tx("Registration closed") : tx("Registration open")) : tx("Approved to compete")}
        </Flex>
      }
      href={isAdmin ? "/registrations" : "/participants"}
      linkLabel={tx("See all")}
    >
      <Flex align="flex-end" justify="space-between" gap="3" wrap="wrap">
        <Box>
          <Skeleton loading={!participants} w="fit-content">
            <Text fontSize="5xl" fontWeight="semibold" lineHeight="1" color="white" letterSpacing="-0.02em">
              {participants?.length ?? 0}
            </Text>
          </Skeleton>
          <Flex align="center" gap="2" mt="2" wrap="wrap">
            <Flex
              align="center"
              gap="1"
              px="2"
              py="0.5"
              rounded="md"
              fontSize="sm"
              fontWeight="semibold"
              bg={up ? "rgba(74, 222, 128, 0.16)" : down ? "rgba(248, 113, 113, 0.18)" : "whiteAlpha.200"}
              color={up ? "green.200" : down ? "red.200" : "whiteAlpha.800"}
            >
              {up && <ArrowUpRight size={14} aria-hidden />}
              {down && <ArrowDownRight size={14} aria-hidden />}
              {change === null ? `+${total}` : `${change > 0 ? "+" : ""}${change}%`}
            </Flex>
            <Text fontSize="sm" color="whiteAlpha.700">
              {change === null ? tx("this week") : tx("vs the week before ({n} → {m})", { n: before, m: total })}
            </Text>
          </Flex>
        </Box>

        {/* The week shown, and the way back through earlier weeks. */}
        <Flex align="center" gap="1" bg="whiteAlpha.100" borderWidth="1px" borderColor="whiteAlpha.200" rounded="full" p="1">
          <IconButton
            size="xs"
            variant="ghost"
            rounded="full"
            color="white"
            _hover={{ bg: "whiteAlpha.200" }}
            aria-label={tx("Previous week")}
            disabled={step >= data.weeks - 1}
            onClick={() => setBack(step + 1)}
          >
            <ChevronLeft size={16} />
          </IconButton>
          <Text fontSize="sm" fontWeight="semibold" color="white" px="1" whiteSpace="nowrap" aria-live="polite">
            {step === 0 && !closed ? tx("This week") : range}
          </Text>
          <IconButton
            size="xs"
            variant="ghost"
            rounded="full"
            color="white"
            _hover={{ bg: "whiteAlpha.200" }}
            aria-label={tx("Next week")}
            disabled={step === 0}
            onClick={() => setBack(step - 1)}
          >
            <ChevronRight size={16} />
          </IconButton>
        </Flex>
      </Flex>

      <Grid templateColumns="repeat(3, minmax(0, 1fr))" gap="2">
        <DarkStat label={step === 0 && !closed ? tx("This week") : range} value={String(total)} />
        <DarkStat label={tx("Per day")} value={String(average)} />
        <DarkStat label={tx("Busiest day")} value={busiestDay} gold />
      </Grid>

      <ColumnChart
        tone="dark"
        height={96}
        items={days}
        pillLabels
        ariaLabel={tx("Registrations, {range}", { range })}
        unit={(n) => tx("{n} registration(s)", { n })}
      />
    </Panel>
  );
}

function DarkStat({ label, value, gold = false }: { label: string; value: string; gold?: boolean }) {
  return (
    <Box px="3" py="1.5" rounded="xl" bg="whiteAlpha.100" borderWidth="1px" borderColor="whiteAlpha.200" minW="0">
      <Text fontSize="xs" color="whiteAlpha.700" truncate>
        {label}
      </Text>
      <Text fontWeight="semibold" color={gold ? "gold.300" : "white"} truncate textTransform="capitalize">
        {value}
      </Text>
    </Box>
  );
}

// The tasfia's outcome for those who passed: how many, the share of those judged, and four
// figures: going to the final, the best score, the average of those who passed, the final's
// cut-off (the lowest score among the finalists). Tasfia scores only.
function PassedSummary({
  participants,
  counts,
  settings,
}: {
  participants?: ParticipantRow[];
  counts?: Counts;
  settings?: Settings;
}) {
  const { tx } = useI18n();
  const stats = useMemo(() => {
    if (!participants || !settings) return null;
    const passed = participants.filter((p) => p.score !== null && p.score >= settings.passMark);
    const best = passed.reduce<ParticipantRow | null>((b, p) => (!b || p.score! > b.score! ? p : b), null);
    const finalists = participants.filter((p) => p.finalist && p.score !== null);
    const average = passed.length ? Math.round((passed.reduce((sum, p) => sum + p.score!, 0) / passed.length) * 100) / 100 : null;
    const cutoff = finalists.length ? Math.min(...finalists.map((p) => p.score!)) : null;
    return { best, average, cutoff, finalists: finalists.length };
  }, [participants, settings]);

  const passed = counts?.passed ?? 0;
  const failed = counts?.failed ?? 0;
  const pending = counts?.pending ?? 0;
  const judged = passed + failed;
  const rate = judged ? Math.round((passed / judged) * 100) : 0;
  const total = passed + failed + pending;

  return (
    <Panel
      title={tx("Passed the tasfia")}
      subtitle={settings ? tx("{n} points or more out of {max}", { n: settings.passMark, max: settings.maxScore }) : undefined}
      href="/ranking"
      linkLabel={tx("Ranking")}
    >
      {!counts || !stats || !settings ? (
        <Skeleton h="72" rounded="xl" />
      ) : judged === 0 ? (
        <EmptyState icon={Medal} title={tx("Nobody judged yet")} text={tx("The scores appear here once the judges submit them.")} />
      ) : (
        <>
          <Box>
            <Flex align="baseline" gap="3" wrap="wrap">
              <Text fontSize="5xl" fontWeight="semibold" lineHeight="1" color="green.800" letterSpacing="-0.02em">
                {passed}
              </Text>
              <Text color="fg.muted">{tx("of {n} judged", { n: judged })}</Text>
              <Flex align="center" gap="1" px="2" py="0.5" rounded="md" fontSize="sm" fontWeight="semibold" bg="green.50" color="green.800">
                <CircleCheck size={14} aria-hidden />
                {tx("{n}% pass rate", { n: rate })}
              </Flex>
            </Flex>

            {/* One whole: passed, failed, not judged yet. */}
            <Flex gap="2px" h="2" mt="3" rounded="full" overflow="hidden" aria-hidden>
              {passed > 0 && <Box flex={passed} bg={RESULT_COLORS.passed} rounded="full" />}
              {failed > 0 && <Box flex={failed} bg={RESULT_COLORS.failed} rounded="full" />}
              {pending > 0 && <Box flex={pending} bg={RESULT_COLORS.pending} rounded="full" />}
            </Flex>
            <Wrap gap="4" mt="2" fontSize="xs" color="fg.muted">
              <LegendKey color={RESULT_COLORS.passed} label={`${tx("Passed")} ${passed}`} />
              <LegendKey color={RESULT_COLORS.failed} label={`${tx("Failed")} ${failed}`} />
              {pending > 0 && <LegendKey color={RESULT_COLORS.pending} label={`${tx("Not judged yet")} ${pending}`} />}
              <Text ms="auto">{tx("{n} participants", { n: total })}</Text>
            </Wrap>
          </Box>

          <Grid templateColumns={{ base: "1fr", sm: "repeat(2, minmax(0, 1fr))" }} gap="2">
            <Figure
              icon={Trophy}
              tint="gold"
              label={tx("Going to the final")}
              value={`${stats.finalists}`}
              unit={`/${settings.finalistCount}`}
              note={tx("The best {n} of those who passed", { n: settings.finalistCount })}
            />
            <Figure
              icon={Star}
              tint="blue"
              label={tx("Best score")}
              value={stats.best ? String(stats.best.score) : "—"}
              unit={`/${settings.maxScore}`}
              note={stats.best?.fullName ?? ""}
            />
            <Figure
              icon={ChartColumn}
              tint="green"
              label={tx("Average of those who passed")}
              value={stats.average !== null ? String(stats.average) : "—"}
              unit={`/${settings.maxScore}`}
              note={tx("Pass mark ({n})", { n: settings.passMark })}
            />
            <Figure
              icon={Flag}
              tint="purple"
              label={tx("Final cut-off")}
              value={stats.cutoff !== null ? String(stats.cutoff) : "—"}
              unit={`/${settings.maxScore}`}
              note={tx("The lowest score in the final")}
            />
          </Grid>
        </>
      )}
    </Panel>
  );
}

// One figure: a tinted round icon, the label, the value (and its unit), a line under it.
function Figure({
  icon: Icon,
  tint,
  label,
  value,
  unit,
  note,
}: {
  icon: LucideIcon;
  tint: "gold" | "blue" | "green" | "purple";
  label: string;
  value: string;
  unit?: string;
  note: string;
}) {
  return (
    <Flex gap="2.5" px="3" py="2" rounded="xl" bg={`${tint}.50`} borderWidth="1px" borderColor={`${tint}.100`} align="flex-start" minW="0">
      <Circle size="7" flexShrink={0} bg={`${tint}.500`} color="white" mt="0.5">
        <Icon size={14} aria-hidden />
      </Circle>
      <Box minW="0">
        <Text fontSize="xs" color="fg.muted" truncate>
          {label}
        </Text>
        <Text color="brand.900" lineHeight="1.2">
          <Text as="span" fontSize="lg" fontWeight="semibold">
            {value}
          </Text>
          {unit && value !== "—" && (
            <Text as="span" fontSize="xs" color="fg.muted">
              {unit}
            </Text>
          )}
        </Text>
        <Text fontSize="xs" color="fg.muted" truncate>
          {note}
        </Text>
      </Box>
    </Flex>
  );
}

// Passed / failed / not judged yet, as a donut with the numbers beside it.
function ResultsCard({ counts, failed }: { counts?: Counts; failed: boolean }) {
  const { tx } = useI18n();
  const judged = (counts?.passed ?? 0) + (counts?.failed ?? 0);
  return (
    <Panel
      title={tx("Results")}
      subtitle={counts ? tx("{n} of {total} judged", { n: judged, total: counts.total }) : undefined}
      href="/ranking"
      linkLabel={tx("Ranking")}
    >
      {!counts && failed ? (
        <EmptyState icon={Scale} title={tx("Progress not available")} text={tx("The numbers could not be loaded. Try again above.")} />
      ) : !counts ? (
        <Skeleton h="56" rounded="xl" />
      ) : counts.total === 0 ? (
        <EmptyState icon={Users} title={tx("Ready when your participants are")} text={tx("Progress appears after judging begins.")} />
      ) : (
        <DonutChart
          ariaLabel={tx("Results")}
          centerLabel={tx("participants")}
          slices={[
            { key: "passed", label: tx("Passed"), value: counts.passed, color: RESULT_COLORS.passed, icon: CircleCheck },
            { key: "failed", label: tx("Failed"), value: counts.failed, color: RESULT_COLORS.failed, icon: CircleX },
            { key: "pending", label: tx("Not judged yet"), value: counts.pending, color: RESULT_COLORS.pending, icon: Hourglass },
          ]}
        />
      )}
    </Panel>
  );
}

// A pie in a card, with its loading and empty states.
function PieCard({
  title,
  subtitle,
  href,
  slices,
  loading,
  side = false,
}: {
  title: string;
  subtitle: string;
  href?: string;
  slices: Slice[];
  loading: boolean;
  side?: boolean; // a wide card: the ring beside its rows
}) {
  const { tx } = useI18n();
  const total = slices.reduce((sum, s) => sum + s.value, 0);
  return (
    <Panel title={title} subtitle={subtitle} href={href}>
      {loading ? (
        <Skeleton h="44" rounded="xl" />
      ) : total === 0 ? (
        <EmptyState icon={Users} title={tx("No participants yet")} text={tx("Approved registrations appear here.")} />
      ) : (
        <DonutChart slices={slices} ariaLabel={title} centerLabel={tx("participants")} side={side} />
      )}
    </Panel>
  );
}

function GenderCard({ participants }: { participants?: ParticipantRow[] }) {
  const { tx } = useI18n();
  const boys = participants?.filter((p) => p.gender === "MALE").length ?? 0;
  const girls = (participants?.length ?? 0) - boys;
  return (
    <PieCard
      title={tx("Boys and girls")}
      subtitle={tx("Approved to compete")}
      href="/participants"
      loading={!participants}
      slices={[
        { key: "MALE", label: tx("Boys"), value: boys, color: SERIES[0] },
        { key: "FEMALE", label: tx("Girls"), value: girls, color: SERIES[1] },
      ]}
    />
  );
}

function RegisteredByCard({ participants, side = false }: { participants?: ParticipantRow[]; side?: boolean }) {
  const { tx } = useI18n();
  const n = (by: RegisteredBy) => participants?.filter((p) => p.registeredBy === by).length ?? 0;
  return (
    <PieCard
      title={tx("Who registered them")}
      subtitle={tx("The form was filled by")}
      loading={!participants}
      side={side}
      slices={[
        { key: "SELF", label: tx("Themselves"), value: n("SELF"), color: SERIES[0] },
        { key: "GUARDIAN", label: tx("A guardian"), value: n("GUARDIAN"), color: SERIES[1] },
        { key: "INSTITUTION", label: tx("Their institution"), value: n("INSTITUTION"), color: SERIES[2] },
      ]}
    />
  );
}

// The admin's review of every registration.
function ReviewCard({ participants }: { participants?: ParticipantRow[] }) {
  const { tx } = useI18n();
  const n = (r: ParticipantRow["review"]) => participants?.filter((p) => p.review === r).length ?? 0;
  return (
    <PieCard
      title={tx("Review of registrations")}
      subtitle={tx("Every registration")}
      href="/registrations"
      loading={!participants}
      slices={[
        { key: "APPROVED", label: tx("Approved"), value: n("APPROVED"), color: REVIEW_COLORS.APPROVED },
        { key: "PENDING", label: tx("Awaiting review"), value: n("PENDING_REVIEW"), color: REVIEW_COLORS.PENDING },
        { key: "REJECTED", label: tx("Rejected"), value: n("REJECTED"), color: REVIEW_COLORS.REJECTED },
      ]}
    />
  );
}

// How many of each age, from the youngest to the oldest; the most common age in the accent.
function AgesCard({ participants }: { participants?: ParticipantRow[] }) {
  const { tx } = useI18n();
  const data = useMemo(() => {
    const byAge = new Map<number, number>();
    for (const p of participants ?? []) {
      const age = ageOf(p.dateOfBirth);
      byAge.set(age, (byAge.get(age) ?? 0) + 1);
    }
    if (byAge.size === 0) return null;
    const ages = [...byAge.keys()];
    const lo = Math.min(...ages);
    const hi = Math.max(...ages);
    const top = Math.max(...byAge.values());
    let sum = 0;
    for (const [age, n] of byAge) sum += age * n;
    const items: Column[] = [];
    for (let a = lo; a <= hi; a++) {
      const value = byAge.get(a) ?? 0;
      items.push({ key: String(a), label: String(a), tip: tx("{n} years", { n: a }), value, accent: value === top });
    }
    return { items, average: Math.round((sum / (participants?.length || 1)) * 10) / 10 };
  }, [participants, tx]);

  return (
    <Panel title={tx("Ages")} subtitle={data ? tx("Average age {n} years", { n: data.average }) : tx("Participants approved to compete")}>
      {!participants ? (
        <Skeleton h="56" rounded="xl" />
      ) : !data ? (
        <EmptyState icon={Users} title={tx("No participants yet")} text={tx("Approved registrations appear here.")} />
      ) : (
        <Box mt="auto">
          <ColumnChart items={data.items} ariaLabel={tx("Ages")} unit={(n) => tx("{n} participants", { n })} />
        </Box>
      )}
    </Panel>
  );
}

// Where the participants come from: the six provinces with the most, then the rest together.
function ProvincesCard({ participants }: { participants?: ParticipantRow[] }) {
  const { tx } = useI18n();
  const rows = useMemo(() => {
    const byName = new Map<string, number>();
    for (const p of participants ?? []) {
      const name = p.province.trim() || "—";
      byName.set(name, (byName.get(name) ?? 0) + 1);
    }
    const sorted = [...byName.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
    const shown = sorted.slice(0, 6).map(([label, value]) => ({ key: label, label, value }));
    const rest = sorted.slice(6).reduce((sum, [, n]) => sum + n, 0);
    if (rest > 0) shown.push({ key: "~other", label: tx("Other provinces ({n})", { n: sorted.length - 6 }), value: rest });
    return shown;
  }, [participants, tx]);

  return (
    <Panel title={tx("Provinces")} subtitle={tx("Where the participants come from")} href="/participants">
      {!participants ? (
        <Skeleton h="56" rounded="xl" />
      ) : rows.length === 0 ? (
        <EmptyState icon={Landmark} title={tx("No participants yet")} text={tx("Approved registrations appear here.")} />
      ) : (
        <BarList rows={rows} total={participants.length} />
      )}
    </Panel>
  );
}

// How the points are spread, against the pass mark.
function ScoreDistribution({ settings }: { settings?: Settings }) {
  // The same cached list as the participants page's default view (approved participants).
  const { data } = useQuery(PARTICIPANTS, { variables: { status: null, search: null, review: "APPROVED" } });
  const scores = (data?.participants ?? []).flatMap((p) => (p.score === null ? [] : [p.score]));
  const average = scores.length ? Math.round((scores.reduce((a, b) => a + b, 0) / scores.length) * 10) / 10 : null;
  const { tx } = useI18n();

  return (
    <Card.Root h="full" rounded="3xl">
      <Card.Body gap="5">
        <CardTitle
          icon={ChartColumn}
          title={tx("Score distribution")}
          subtitle={settings ? tx("Participant scores out of {n}", { n: settings.maxScore }) : tx("Participant scores")}
          action={
            average !== null && (
              <Box textAlign="end" flexShrink={0}>
                <Text fontSize="xs" letterSpacing="0.12em" textTransform="uppercase" color="fg.muted">
                  {tx("Average")}
                </Text>
                <Text fontFamily="display" fontSize="2xl" lineHeight="1.1" color="brand.900">
                  {average}
                </Text>
              </Box>
            )
          }
        />
        {!settings || !data ? (
          <Skeleton h="56" rounded="xl" />
        ) : scores.length === 0 ? (
          <EmptyState icon={ChartColumn} title={tx("Scores will appear here")} text={tx("Available once judges submit results.")} />
        ) : (
          <>
            <ScoreHistogram scores={scores} passMark={settings.passMark} maxScore={settings.maxScore} />
            <Wrap gap="5" fontSize="sm">
              <LegendKey color={RESULT_COLORS.passed} label={tx("Passed")} />
              <LegendKey color={RESULT_COLORS.failed} label={tx("Failed")} />
              <Flex align="center" gap="2">
                <Box w="4" borderTopWidth="2px" borderTopStyle="dashed" borderTopColor="gold.500" />
                <Text color="fg.muted">{tx("Pass mark ({n})", { n: settings.passMark })}</Text>
              </Flex>
            </Wrap>
          </>
        )}
      </Card.Body>
    </Card.Root>
  );
}

function LegendKey({ color, label }: { color: string; label: string }) {
  return (
    <Flex align="center" gap="2">
      <Box w="3" h="3" rounded="sm" bg={color} />
      <Text color="fg.muted">{label}</Text>
    </Flex>
  );
}
