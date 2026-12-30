"use client";

import { skipToken, useQuery } from "@apollo/client/react";
import { Box, Flex, Grid, Text } from "@chakra-ui/react";
import { useMemo, useState, type ReactNode } from "react";
import { OTHER, REVIEW_COLORS, SERIES } from "@/components/DashboardCharts";
import { RESULT_COLORS } from "@/components/OverviewCharts";
import { GOLD, INK, LetterheadPage, LetterheadTop, NAVY, paginate, PrintShell, scoreText, today, upper, usePrintAccess } from "@/components/print/Letterhead";
import { ageOf } from "@/lib/dates";
import { readApiError } from "@/lib/errors";
import { PARTICIPANT_COUNTS, PARTICIPANTS, type ParticipantRow } from "@/lib/graphql/participants";
import { useI18n } from "@/lib/i18n";

const MUTED = "#4A4F66";
const LINE = "#C9CCD8";

interface Part {
  label: string;
  value: number;
  color: string;
}

// A typed name reduced to what tells it apart: no case, accents, spaces or punctuation.
const sameName = (name: string) =>
  name
    .normalize("NFKD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .split(/[^\p{L}\p{N}]+/u)
    .filter(Boolean)
    .join(" ");

// The whole competition on the association's letterhead, from the same live lists as the
// dashboard: the key figures and who competes (page 1), how the scores, provinces and ages are
// spread (page 2), and the finalists (or the final's ranking once it is scored) on the last pages.
export default function SummaryPrintPage() {
  const access = usePrintAccess(["ADMIN", "STAFF"]);
  const { tx } = useI18n();
  const isAdmin = access.role === "ADMIN";
  const list = useQuery(PARTICIPANTS, access.allowed ? { variables: { status: null, search: null, review: isAdmin ? null : "APPROVED" } } : skipToken);
  const counts = useQuery(PARTICIPANT_COUNTS, access.allowed ? {} : skipToken);
  const [place, setPlace] = useState("");
  const [title, setTitle] = useState("");

  const settings = counts.data?.settings;
  const c = counts.data?.participantCounts;
  const all = useMemo(() => list.data?.participants ?? [], [list.data]);
  const approved = useMemo(() => all.filter((p) => p.review === "APPROVED"), [all]);

  const s = useMemo(() => {
    const scored = approved.filter((p) => p.score !== null);
    const passMark = settings?.passMark ?? 0;
    const maxScore = settings?.maxScore ?? 100;
    const passed = scored.filter((p) => p.score! >= passMark);
    const avg = (xs: ParticipantRow[], score: (p: ParticipantRow) => number) =>
      xs.length ? Math.round((xs.reduce((sum, p) => sum + score(p), 0) / xs.length) * 100) / 100 : null;

    // Scores in ten equal ranges.
    const bins = Array.from({ length: 10 }, (_, i) => ({ from: (i * maxScore) / 10, to: ((i + 1) * maxScore) / 10, passed: 0, failed: 0 }));
    for (const p of scored) {
      const i = Math.min(9, Math.floor((p.score! / maxScore) * 10));
      if (p.score! >= passMark) bins[i]!.passed++;
      else bins[i]!.failed++;
    }

    const count = <K extends string>(key: (p: ParticipantRow) => K) => {
      const m = new Map<K, { n: number; passed: number }>();
      for (const p of approved) {
        const k = key(p);
        const row = m.get(k) ?? { n: 0, passed: 0 };
        row.n++;
        if (p.status === "PASSED") row.passed++;
        m.set(k, row);
      }
      return m;
    };
    const provinces = [...count((p) => p.province.trim() || "—").entries()].sort((a, b) => b[1].n - a[1].n || a[0].localeCompare(b[0]));
    const ages = [...count((p) => String(ageOf(p.dateOfBirth))).entries()].sort((a, b) => Number(a[0]) - Number(b[0]));
    // The halaqa name is typed: "Markaz Nour", "MARKAZ  NOUR" and "Markaz Nour." are one halaqa.
    const institutions = count((p) => sameName(p.institution) || "—").size;

    // The final's ranking once scored; before that, the finalists by tasfia score.
    const finalOn = approved.some((p) => p.finalScore !== null);
    const finalists = approved
      .filter((p) => (finalOn ? p.inFinal : p.finalist))
      .sort((a, b) =>
        finalOn
          ? (b.finalScore ?? -1) - (a.finalScore ?? -1) || a.fullName.localeCompare(b.fullName)
          : b.score! - a.score! || a.fullName.localeCompare(b.fullName),
      );

    return {
      scored: scored.length,
      passed: passed.length,
      average: avg(scored, (p) => p.score!),
      averagePassed: avg(passed, (p) => p.score!),
      best: scored.reduce<ParticipantRow | null>((b, p) => (!b || p.score! > b.score! ? p : b), null),
      bins,
      provinces,
      ages,
      institutions,
      finalOn,
      finalists,
      boys: approved.filter((p) => p.gender === "MALE").length,
      by: (k: ParticipantRow["registeredBy"]) => approved.filter((p) => p.registeredBy === k).length,
      review: (k: ParticipantRow["review"]) => all.filter((p) => p.review === k).length,
    };
  }, [approved, all, settings]);

  const year = new Date().getFullYear();
  const heading = title || tx("COMPETITION SUMMARY {year}", { year });
  const judged = (c?.passed ?? 0) + (c?.failed ?? 0);
  const rate = judged ? Math.round(((c?.passed ?? 0) / judged) * 100) : 0;

  // The finalists' table runs on over as many pages as needed (page 3 onwards).
  const finalPages = s.finalists.length ? paginate(s.finalists, { only: 30, first: 30, other: 36, last: 36 }) : [];
  const total = 2 + finalPages.length;
  const starts = finalPages.map((_, i) => finalPages.slice(0, i).reduce((n, pg) => n + pg.length, 0));

  return (
    <PrintShell
      name={tx("Competition summary")}
      pdfName={heading}
      back="/dashboard"
      access={access}
      loading={(list.loading && !list.data) || (counts.loading && !counts.data)}
      problem={list.error ? readApiError(list.error).message : counts.error ? readApiError(counts.error).message : null}
      empty={approved.length === 0 ? tx("Nobody to list yet.") : null}
      editableHint
    >
      {/* Page 1: the key figures and who competes */}
      <LetterheadPage number={1} total={total}>
        <LetterheadTop
          place={place || `Bujumbura, ${today()}`}
          onPlace={(v) => setPlace(v.trim())}
          title={heading}
          onTitle={(v) => setTitle(v.trim())}
          subtitle={tx("The competition as it stands on {date}", { date: today() })}
        />

        <Section title={tx("Key figures")}>
          <Grid templateColumns="repeat(4, 1fr)" gap="3mm">
            {isAdmin && <Figure label={tx("Registrations")} value={all.length} />}
            <Figure label={tx("Approved to compete")} value={approved.length} />
            <Figure label={tx("Institutions")} value={s.institutions} />
            <Figure label={tx("Provinces")} value={s.provinces.length} />
            <Figure label={tx("Judged")} value={`${judged}/${approved.length}`} />
            <Figure label={tx("Passed")} value={c?.passed ?? s.passed} accent />
            <Figure label={tx("Pass rate")} value={`${rate}%`} />
            <Figure label={tx("Going to the final")} value={`${s.finalists.length}/${settings?.finalistCount ?? "—"}`} accent />
            {!isAdmin && <Figure label={tx("Average score")} value={s.average === null ? "—" : scoreText(s.average)} />}
          </Grid>
          <Text mt="2mm" fontSize="9.5pt" color={MUTED}>
            {tx("Pass mark: {n} points out of {max}.", { n: settings?.passMark ?? "—", max: settings?.maxScore ?? 100 })}{" "}
            {s.averagePassed !== null && tx("Average of those who passed: {n}.", { n: scoreText(s.averagePassed) })}{" "}
            {s.best && tx("Best tasfia score: {n} ({name}).", { n: scoreText(s.best.score!), name: s.best.fullName })}
          </Text>
        </Section>

        <Grid templateColumns="repeat(3, 1fr)" gap="5mm" mt="6mm">
          <RingBlock
            title={tx("Results of the tasfia")}
            parts={[
              { label: tx("Passed"), value: c?.passed ?? 0, color: RESULT_COLORS.passed },
              { label: tx("Failed"), value: c?.failed ?? 0, color: RESULT_COLORS.failed },
              { label: tx("Not judged yet"), value: c?.pending ?? 0, color: "#C4C4CC" },
            ]}
          />
          <RingBlock
            title={tx("Boys and girls")}
            parts={[
              { label: tx("Boys"), value: s.boys, color: SERIES[0] },
              { label: tx("Girls"), value: approved.length - s.boys, color: SERIES[1] },
            ]}
          />
          <RingBlock
            title={tx("Who registered them")}
            parts={[
              { label: tx("Themselves"), value: s.by("SELF"), color: SERIES[0] },
              { label: tx("A guardian"), value: s.by("GUARDIAN"), color: SERIES[1] },
              { label: tx("Their institution"), value: s.by("INSTITUTION"), color: SERIES[2] },
            ]}
          />
        </Grid>

        {isAdmin && (
          <Box mt="6mm" w="62mm">
            <RingBlock
              title={tx("Review of registrations")}
              parts={[
                { label: tx("Approved"), value: s.review("APPROVED"), color: REVIEW_COLORS.APPROVED },
                { label: tx("Awaiting review"), value: s.review("PENDING_REVIEW"), color: REVIEW_COLORS.PENDING },
                { label: tx("Rejected"), value: s.review("REJECTED"), color: OTHER },
              ]}
            />
          </Box>
        )}
      </LetterheadPage>

      {/* Page 2: how the scores, provinces and ages are spread */}
      <LetterheadPage number={2} total={total}>
        <Box h="8mm" />
        <Section title={tx("Score distribution")}>
          <Table
            head={[tx("Points"), tx("Passed"), tx("Failed"), tx("Participants"), ""]}
            widths="26mm 20mm 20mm 26mm 1fr"
            rows={s.bins.map((b) => {
              const n = b.passed + b.failed;
              return [
                `${scoreText(b.from)}–${scoreText(b.to)}`,
                b.passed || "",
                b.failed || "",
                <b key="n">{n || ""}</b>,
                <Bar key="bar" parts={[{ value: b.passed, color: RESULT_COLORS.passed }, { value: b.failed, color: RESULT_COLORS.failed }]} max={Math.max(1, ...s.bins.map((x) => x.passed + x.failed))} />,
              ];
            })}
          />
          <Text mt="1.5mm" fontSize="9pt" color={MUTED}>
            {tx("{n} participants judged. Average score: {avg}.", { n: s.scored, avg: s.average === null ? "—" : scoreText(s.average) })}
          </Text>
        </Section>

        <Grid templateColumns="1.35fr 1fr" gap="6mm" mt="6mm">
          <Section title={tx("Provinces")}>
            <Table
              head={[tx("Province"), tx("Participants"), tx("Passed")]}
              widths="1fr 24mm 18mm"
              rows={s.provinces.slice(0, 18).map(([name, r]) => [upper(name), <b key="n">{r.n}</b>, r.passed])}
            />
          </Section>
          <Section title={tx("Ages")}>
            <Table
              head={[tx("Age"), tx("Participants"), ""]}
              widths="14mm 24mm 1fr"
              rows={s.ages.slice(0, 18).map(([age, r]) => [
                age,
                <b key="n">{r.n}</b>,
                <Bar key="bar" parts={[{ value: r.n, color: NAVY }]} max={Math.max(1, ...s.ages.map(([, x]) => x.n))} />,
              ])}
            />
          </Section>
        </Grid>
      </LetterheadPage>

      {/* Page 3 onwards: the finalists, or the final's ranking */}
      {finalPages.map((rows, i) => (
        <LetterheadPage key={i} number={3 + i} total={total}>
          <Box h="8mm" />
          <Section title={i === 0 ? (s.finalOn ? tx("Ranking of the final") : tx("Going to the final")) : ""}>
            <Table
              head={["#", tx("Full name").toLocaleUpperCase(), tx("Madrassa / Markaz").toLocaleUpperCase(), tx("Province"), s.finalOn ? tx("Final") : tx("Tasfia")]}
              widths="10mm 1.4fr 1.2fr 0.8fr 20mm"
              rows={rows.map((p, r) => [
                starts[i]! + r + 1,
                <b key="n">{upper(p.fullName)}</b>,
                upper(p.institution),
                upper(p.province),
                <b key="s">{(s.finalOn ? p.finalScore : p.score) === null ? "—" : scoreText((s.finalOn ? p.finalScore : p.score)!)}</b>,
              ])}
            />
          </Section>
        </LetterheadPage>
      ))}
    </PrintShell>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <Box>
      {title && (
        <Text fontSize="12.5pt" fontWeight="bold" color={NAVY} mb="2.5mm" pb="1mm" borderBottomWidth="1.5px" borderColor={GOLD}>
          {title}
        </Text>
      )}
      {children}
    </Box>
  );
}

function Figure({ label, value, accent = false }: { label: string; value: ReactNode; accent?: boolean }) {
  return (
    <Box borderWidth="1.2px" borderColor={accent ? GOLD : LINE} bg={accent ? "#FFF6EB" : "white"} rounded="2mm" px="3mm" py="2mm">
      <Text fontSize="8.5pt" color={MUTED} lineClamp={1}>
        {label}
      </Text>
      <Text fontSize="17pt" fontWeight="bold" color={NAVY} lineHeight="1.15">
        {value}
      </Text>
    </Box>
  );
}

// A ring with the numbers beside it (count and share): readable in black and white too.
function RingBlock({ title, parts }: { title: string; parts: Part[] }) {
  const total = parts.reduce((sum, p) => sum + p.value, 0);
  const size = 100;
  const stroke = 16;
  const r = (size - stroke) / 2;
  const circ = 2 * Math.PI * r;
  const visible = parts.filter((p) => p.value > 0);
  const multi = visible.length > 1;
  const gap = multi ? 3 : 0; // round ends: see the dashboard ring
  // Where each part starts on the ring.
  const starts = visible.map((_, i) => visible.slice(0, i).reduce((sum, p) => sum + (p.value / total) * circ, 0));
  return (
    <Section title={title}>
      <Flex direction="column" align="center" gap="3mm">
        <Box position="relative" w="30mm" h="30mm">
          <svg viewBox={`0 0 ${size} ${size}`} width="100%" height="100%" aria-hidden>
            <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="#EEF0F4" strokeWidth={stroke} />
            <g transform={`rotate(-90 ${size / 2} ${size / 2})`}>
              {visible.map((p, i) => {
                const len = (p.value / total) * circ;
                const dash = multi ? Math.max(0.01, len - gap - stroke) : len;
                return (
                  <circle key={p.label} cx={size / 2} cy={size / 2} r={r} fill="none" stroke={p.color} strokeWidth={stroke} strokeLinecap="round" strokeDasharray={`${dash} ${circ - dash}`} strokeDashoffset={-(starts[i]! + (multi ? stroke / 2 : 0))} />
                );
              })}
            </g>
          </svg>
          <Flex position="absolute" inset="0" align="center" justify="center" fontSize="15pt" fontWeight="bold" color={NAVY}>
            {total}
          </Flex>
        </Box>
        <Box w="full" fontSize="9.5pt">
          {parts.map((p) => (
            <Flex key={p.label} align="center" gap="2mm" py="0.6mm" borderBottomWidth="0.8px" borderColor="#E4E6EE">
              <Box w="2.6mm" h="2.6mm" rounded="full" bg={p.color} flexShrink={0} />
              <Text flex="1" minW="0" lineClamp={1}>
                {p.label}
              </Text>
              <Text fontWeight="bold" fontVariantNumeric="tabular-nums">
                {p.value}
              </Text>
              <Text w="10mm" textAlign="end" color={MUTED} fontVariantNumeric="tabular-nums">
                {total ? Math.round((p.value / total) * 100) : 0}%
              </Text>
            </Flex>
          ))}
        </Box>
      </Flex>
    </Section>
  );
}

function Table({ head, widths, rows }: { head: ReactNode[]; widths: string; rows: ReactNode[][] }) {
  return (
    <Box borderWidth="1.2px" borderColor={INK} fontSize="9.5pt">
      <Grid templateColumns={widths} bg="#EEF0F8" fontWeight="bold" borderBottomWidth="1.2px" borderColor={INK}>
        {head.map((h, k) => (
          <Box key={k} px="2mm" py="1.3mm" borderStartWidth={k ? "1px" : 0} borderColor={LINE}>
            {h}
          </Box>
        ))}
      </Grid>
      {rows.map((row, r) => (
        <Grid key={r} templateColumns={widths} borderTopWidth={r ? "0.8px" : 0} borderColor={LINE} fontVariantNumeric="tabular-nums">
          {row.map((cell, k) => (
            <Flex key={k} align="center" px="2mm" py="1mm" minH="6mm" minW="0" borderStartWidth={k ? "1px" : 0} borderColor={LINE}>
              <Text as="span" truncate>
                {cell}
              </Text>
            </Flex>
          ))}
        </Grid>
      ))}
    </Box>
  );
}

// A thin horizontal bar, its parts side by side, on a common scale.
function Bar({ parts, max }: { parts: { value: number; color: string }[]; max: number }) {
  const sum = parts.reduce((a, p) => a + p.value, 0);
  return (
    <Flex w="full" h="2.6mm" gap="0.4mm">
      <Flex w={`${(sum / max) * 100}%`} h="full" gap="0.4mm">
        {parts.map((p, k) => p.value > 0 && <Box key={k} flex={p.value} h="full" rounded="0.6mm" bg={p.color} />)}
      </Flex>
    </Flex>
  );
}
