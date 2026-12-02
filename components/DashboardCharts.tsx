"use client";

import { Box, Circle, Flex, Stack, Text } from "@chakra-ui/react";
import type { LucideIcon } from "lucide-react";
import { useEffect, useId, useState, useSyncExternalStore } from "react";
import { RESULT_COLORS } from "@/components/OverviewCharts";

// Single-series marks of the dashboard: the brand navy for the one that matters, a light step of
// the same hue for the rest. Text never wears these colors (it stays in the text inks).
const ACCENT = "#23305F";
const ACCENT_SOFT = "#CDD3EA";
const ACCENT_MID = "#6B7BB8";
const GOLD = "#FBB75E"; // gold.300: the accent on a navy card
const TRACK = "#F1F2F6"; // the empty part of a bar: one step off the white surface

// Categorical slots for the pies, in fixed order (blue, orange, aqua: colorblind-safe as a set of
// three), and a neutral grey for "Other". Never more than three colored parts in one pie.
export const SERIES = ["#257DE0", "#F47230", "#00B894"] as const;
export const OTHER = "#A1A1AA";
// Review states: approved green, waiting orange, rejected neutral grey (out), labels always beside.
export const REVIEW_COLORS = { APPROVED: "#15803D", PENDING: "#F47230", REJECTED: OTHER } as const;

// ——— Motion ———
// Charts draw themselves in once (rings sweep round, columns and bars grow), then the rings keep
// cycling through their parts. Readers who ask their device for less motion get still charts.
const REDUCED = "(prefers-reduced-motion: reduce)";
export function useReducedMotion() {
  return useSyncExternalStore(
    (onChange) => {
      const mq = window.matchMedia(REDUCED);
      mq.addEventListener("change", onChange);
      return () => mq.removeEventListener("change", onChange);
    },
    () => window.matchMedia(REDUCED).matches,
    () => false,
  );
}

// False on the first paint, true just after it: a mark drawn at its full size from there
// transitions from zero. Always true with reduced motion.
export function useDrawIn() {
  const reduced = useReducedMotion();
  const [drawn, setDrawn] = useState(false);
  useEffect(() => {
    let inner = 0;
    const outer = requestAnimationFrame(() => {
      inner = requestAnimationFrame(() => setDrawn(true));
    });
    return () => {
      cancelAnimationFrame(outer);
      cancelAnimationFrame(inner);
    };
  }, []);
  return reduced || drawn;
}

const EASE = "cubic-bezier(0.22, 1, 0.36, 1)";

export interface Column {
  key: string;
  label: string; // under the column ("Mon", "12")
  tip: string; // first line of the tooltip ("Monday 30 November")
  value: number;
  accent?: boolean; // the one the chart is about: dark (gold on a dark card), its value printed on the cap
  current?: boolean; // today: its label stands out
}

// Columns ≤ 24px with a 4px rounded cap, square on the baseline. The accented column prints its
// value; any other shows it on hover or keyboard focus, with a tooltip. Each column's hit area is
// its whole slot.
export function ColumnChart({
  items,
  ariaLabel,
  unit,
  height = 150,
  pillLabels = false,
  tone = "light",
}: {
  items: Column[];
  ariaLabel: string;
  unit: (n: number) => string; // "3 registration(s)"
  height?: number;
  pillLabels?: boolean; // labels in pills (days of the week), else plain text
  tone?: "light" | "dark"; // on a navy card: white columns, the accent in gold
}) {
  const [active, setActive] = useState<string | null>(null);
  const drawn = useDrawIn();
  const dark = tone === "dark";
  const accent = dark ? GOLD : ACCENT;
  const soft = dark ? "rgba(255, 255, 255, 0.26)" : ACCENT_SOFT;
  const max = Math.max(1, ...items.map((d) => d.value));

  return (
    <Stack gap="2">
      <Flex h={`${height + 28}px`} align="flex-end" gap="1" borderBottomWidth="1px" borderColor={dark ? "whiteAlpha.300" : "#E4E4E7"} role="list" aria-label={ariaLabel}>
        {items.map((d, i) => {
          const on = active === d.key;
          const h = d.value === 0 ? 0 : Math.max(4, Math.round((d.value / max) * height));
          return (
            <Flex
              key={d.key}
              role="listitem"
              tabIndex={0}
              aria-label={`${d.tip}: ${unit(d.value)}`}
              flex="1"
              minW="0"
              h="full"
              direction="column"
              justify="flex-end"
              align="center"
              position="relative"
              outline="none"
              onMouseEnter={() => setActive(d.key)}
              onMouseLeave={() => setActive(null)}
              onFocus={() => setActive(d.key)}
              onBlur={() => setActive(null)}
              _focusVisible={{ "& > .bar": { boxShadow: "0 0 0 2px white, 0 0 0 4px #4A5A9C" } }}
            >
              {(d.accent || on) && d.value > 0 && (
                <Text
                  fontSize="xs"
                  fontWeight="semibold"
                  color={d.accent ? (dark ? "brand.950" : "white") : "brand.900"}
                  bg={d.accent ? accent : "white"}
                  borderWidth={d.accent ? 0 : "1px"}
                  px="1.5"
                  rounded="md"
                  mb="1.5"
                  lineHeight="1.6"
                  whiteSpace="nowrap"
                >
                  {d.value}
                </Text>
              )}
              <Box
                className="bar"
                w="full"
                maxW="24px"
                h={`${drawn ? h : 0}px`}
                borderTopRadius="full"
                bg={d.accent ? accent : soft}
                filter={on && !d.accent ? (dark ? "brightness(1.6)" : "brightness(0.92)") : undefined}
                transition={`height 0.7s ${EASE} ${i * 0.05}s, filter 0.15s`}
              />
              {on && (
                <Box
                  position="absolute"
                  bottom="100%"
                  mb="1"
                  bg="white"
                  borderWidth="1px"
                  rounded="md"
                  shadow="md"
                  px="2.5"
                  py="1.5"
                  fontSize="xs"
                  whiteSpace="nowrap"
                  zIndex="1"
                  pointerEvents="none"
                >
                  <Text fontWeight="semibold" color="fg">
                    {unit(d.value)}
                  </Text>
                  <Text color="fg.muted">{d.tip}</Text>
                </Box>
              )}
            </Flex>
          );
        })}
      </Flex>
      <Flex gap="1">
        {items.map((d) =>
          pillLabels ? (
            <Text
              key={d.key}
              flex="1"
              minW="0"
              textAlign="center"
              fontSize="xs"
              color={dark ? (d.current ? "brand.950" : "whiteAlpha.800") : d.current ? "brand.900" : "fg.muted"}
              fontWeight={d.current ? "semibold" : "normal"}
              borderWidth="1px"
              borderColor={dark ? (d.current ? "transparent" : "whiteAlpha.300") : d.current ? "brand.200" : "blackAlpha.100"}
              bg={d.current ? (dark ? "white" : "brand.50") : "transparent"}
              rounded="full"
              py="0.5"
              truncate
            >
              {d.label}
            </Text>
          ) : (
            <Text key={d.key} flex="1" minW="0" textAlign="center" fontSize="xs" color={dark ? "whiteAlpha.700" : "fg.muted"} fontVariantNumeric="tabular-nums" truncate>
              {d.label}
            </Text>
          ),
        )}
      </Flex>
    </Stack>
  );
}

export interface Slice {
  key: string;
  label: string;
  value: number;
  color: string;
  icon?: LucideIcon; // in a round badge of the part's color, instead of a plain dot
}

// A ring: parts of one whole, a small white gap between them, the total in the middle. Hovering a
// part, or its row, shows that part in the middle. Under the ring, one row per part (icon or color
// key, name, count, share) across the card's width: the chart's table, so color is never the
// only clue and nothing has to squeeze beside the ring.
export function DonutChart({
  slices,
  ariaLabel,
  centerLabel,
  side = false,
}: {
  slices: Slice[];
  ariaLabel: string;
  centerLabel: string; // under the total: "participants"
  side?: boolean; // in a wide card: the rows beside the ring (from the sm breakpoint)
}) {
  const [hover, setHover] = useState<string | null>(null);
  const [tick, setTick] = useState(0);
  const reduced = useReducedMotion();
  const drawn = useDrawIn();
  const id = useId();
  const total = slices.reduce((sum, x) => sum + x.value, 0);
  const pct = (n: number) => (total ? Math.round((n / total) * 100) : 0);
  const size = 136;
  const stroke = 18;
  const r = (size - stroke) / 2 - 3; // room for the part that grows on hover
  const circ = 2 * Math.PI * r;
  const visible = slices.filter((x) => x.value > 0);
  // Round ends: each cap reaches stroke/2 past its part's end, so a part is drawn that much shorter
  // at both ends (and starts that much later), leaving a clear gap between neighbours.
  const multi = visible.length > 1;
  const gap = multi ? 4 : 0;
  const arcs: (Slice & { dash: number; offset: number })[] = [];
  let offset = 0;
  for (const x of visible) {
    const len = (x.value / total) * circ;
    arcs.push({ ...x, dash: multi ? Math.max(0.01, len - gap - stroke) : len, offset: offset + (multi ? stroke / 2 : 0) });
    offset += len;
  }
  // Every few seconds the next part steps forward (its count in the middle, its row lit). Pointing
  // at a part, or focusing its row, takes over until the pointer leaves.
  const cycles = !reduced && visible.length > 1;
  useEffect(() => {
    if (!cycles) return;
    const t = setInterval(() => setTick((n) => n + 1), 2800);
    return () => clearInterval(t);
  }, [cycles]);
  const cycled = cycles && drawn && tick > 0 ? visible[(tick - 1) % visible.length]!.key : null;
  const active = hover ?? cycled;
  const setActive = setHover;
  const shown = active ? slices.find((x) => x.key === active) : undefined;

  return (
    <Stack direction={side ? { base: "column", sm: "row" } : "column"} gap={side ? { base: "3", sm: "6" } : "3"} align="center" w="full">
      <Box position="relative" w={`${size}px`} h={`${size}px`} flexShrink={0}>
        <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} role="img" aria-labelledby={id}>
          <title id={id}>{`${ariaLabel}: ${slices.map((x) => `${x.label} ${x.value} (${pct(x.value)}%)`).join(", ")}`}</title>
          <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={TRACK} strokeWidth={stroke} />
          <g transform={`rotate(-90 ${size / 2} ${size / 2})`}>
            {arcs.map((a) => (
              <circle
                key={a.key}
                cx={size / 2}
                cy={size / 2}
                r={r}
                fill="none"
                stroke={a.color}
                strokeWidth={active === a.key ? stroke + 5 : stroke}
                strokeLinecap="round"
                strokeDasharray={drawn ? `${a.dash} ${circ - a.dash}` : `0 ${circ}`}
                strokeDashoffset={drawn ? -a.offset : 0}
                opacity={hover && hover !== a.key ? 0.35 : 1}
                style={{
                  transition: `stroke-dasharray 1.1s ${EASE}, stroke-dashoffset 1.1s ${EASE}, opacity 0.2s, stroke-width 0.35s ${EASE}`,
                  cursor: "pointer",
                }}
                onMouseEnter={() => setActive(a.key)}
                onMouseLeave={() => setActive(null)}
              />
            ))}
          </g>
        </svg>
        <Stack position="absolute" inset="0" align="center" justify="center" gap="0" pointerEvents="none" textAlign="center">
          <Text key={shown?.key ?? "all"} fontSize="3xl" fontWeight="semibold" lineHeight="1" color="brand.900" animation={reduced ? undefined : "fade-in 0.35s ease-out"}>
            {shown ? shown.value : total}
          </Text>
          <Text fontSize="2xs" color="fg.muted" mt="0.5" maxW="20" lineClamp={2}>
            {shown ? `${shown.label} · ${pct(shown.value)}%` : centerLabel}
          </Text>
        </Stack>
      </Box>

      <Stack as="ul" gap="0.5" w="full" listStyleType="none">
        {slices.map((x) => {
          const Icon = x.icon;
          return (
            <Flex
              as="li"
              key={x.key}
              align="center"
              gap="2.5"
              px="2.5"
              py="1"
              rounded="lg"
              bg={active === x.key ? "bg.subtle" : "transparent"}
              transition="background 0.3s"
              tabIndex={0}
              onMouseEnter={() => setActive(x.key)}
              onMouseLeave={() => setActive(null)}
              onFocus={() => setActive(x.key)}
              onBlur={() => setActive(null)}
              _focusVisible={{ outline: "2px solid", outlineColor: "brand.500" }}
            >
              {Icon ? (
                <Circle size="6" flexShrink={0} bg={x.color} color={x.color === RESULT_COLORS.pending ? "fg.muted" : "white"}>
                  <Icon size={13} aria-hidden />
                </Circle>
              ) : (
                <Box w="3" h="3" mx="1.5" rounded="full" flexShrink={0} bg={x.color} />
              )}
              <Text flex="1" minW="0" fontSize="sm" color="fg" truncate>
                {x.label}
              </Text>
              <Text fontSize="sm" fontWeight="semibold" color="brand.900" fontVariantNumeric="tabular-nums">
                {x.value}
              </Text>
              <Text fontSize="xs" color="fg.muted" w="10" textAlign="end" fontVariantNumeric="tabular-nums">
                {pct(x.value)}%
              </Text>
            </Flex>
          );
        })}
      </Stack>
    </Stack>
  );
}

// A ranked list with a bar per row on a common scale (the longest row fills the width): name,
// count and share, then the bar.
export function BarList({ rows, total }: { rows: { key: string; label: string; value: number }[]; total: number }) {
  const drawn = useDrawIn();
  const max = Math.max(1, ...rows.map((r) => r.value));
  return (
    <Stack as="ul" gap="3" listStyleType="none">
      {rows.map((r, i) => (
        <Box as="li" key={r.key}>
          <Flex align="baseline" gap="2" mb="1.5" fontSize="sm">
            <Text color="fg" fontWeight={i === 0 ? "semibold" : "normal"} truncate flex="1">
              {r.label}
            </Text>
            <Text fontWeight="semibold" color="brand.900" fontVariantNumeric="tabular-nums">
              {r.value}
            </Text>
            <Text color="fg.muted" fontSize="xs" w="9" textAlign="end" fontVariantNumeric="tabular-nums">
              {total ? Math.round((r.value / total) * 100) : 0}%
            </Text>
          </Flex>
          <Box h="2" rounded="full" bg={TRACK}>
            <Box h="full" rounded="full" bg={i === 0 ? ACCENT : ACCENT_MID} w={drawn ? `${(r.value / max) * 100}%` : "0%"} transition={`width 0.9s ${EASE} ${i * 0.07}s`} />
          </Box>
        </Box>
      ))}
    </Stack>
  );
}
