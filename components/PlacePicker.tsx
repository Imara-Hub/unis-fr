"use client";

import { Input, SimpleGrid } from "@chakra-ui/react";
import { House, Landmark, Map as MapIcon, MapPinned } from "lucide-react";
import { useEffect, useState, type ReactNode } from "react";
import { Dropdown } from "@/components/Dropdown";
import { FormField } from "@/components/FormField";
import type { Places } from "@/lib/burundiPlaces";

export interface Place {
  province: string;
  commune: string;
  zone: string;
  quartier: string; // colline or quartier
}

const LEVELS = ["province", "commune", "zone", "quartier"] as const;
type Level = (typeof LEVELS)[number];

// The gold icon of each box and of its open list.
const ICONS: Record<Level, ReactNode> = {
  province: <MapIcon size={16} />,
  commune: <Landmark size={16} />,
  zone: <MapPinned size={16} />,
  quartier: <House size={16} />,
};

export interface PlaceLabels extends Record<Level, string> {
  choose: string; // "Choose…"
  loading: string; // while the lists load
  // Shown in a box that waits for the one above it: "Choose the province first".
  first: Record<Exclude<Level, "quartier">, string>;
}

// The choices at each level, from what is chosen above it.
function optionsOf(places: Places | null, v: Place): Record<Level, string[]> {
  const communes = places?.find(([p]) => p === v.province)?.[1] ?? [];
  const zones = communes.find(([c]) => c === v.commune)?.[1] ?? [];
  return {
    province: places?.map(([p]) => p) ?? [],
    commune: communes.map(([c]) => c),
    zone: zones.map(([z]) => z),
    quartier: zones.find(([z]) => z === v.zone)?.[1] ?? [],
  };
}

// Province → commune → zone → colline / quartier, each list showing only what lies in the one above.
// The app's own dropdown (as the date of birth's month and year), at most 20 names a list.
// Choosing a place empties the ones below it and fills in a box with only one choice. A box waiting for the one above says which to choose first. The list (~12 KB) loads after
// the page, so the form shows at once on a slow phone; the service worker keeps it for offline use.
// If it cannot load (offline before it was ever kept), the four boxes are typed instead.
export function PlacePicker({
  value,
  onChange,
  errors,
  labels,
}: {
  value: Place;
  onChange: (change: Partial<Place>) => void;
  errors: Partial<Record<Level, string>>;
  labels: PlaceLabels;
}) {
  const [places, setPlaces] = useState<Places | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let live = true;
    import("@/lib/burundiPlaces")
      .then((m) => live && setPlaces(m.BURUNDI_PLACES))
      .catch(() => live && setFailed(true));
    return () => {
      live = false;
    };
  }, []);

  const options = optionsOf(places, value);

  // A place that is not in its list (e.g. kept from before the lists) would be sent while the box
  // shows it empty: once the lists are here, empty it and the boxes below.
  const stale = places ? LEVELS.find((l) => value[l] && !options[l].includes(value[l])) : undefined;
  useEffect(() => {
    if (!stale) return;
    onChange(Object.fromEntries(LEVELS.slice(LEVELS.indexOf(stale)).map((l) => [l, ""])));
  }, [stale, onChange]);

  function choose(level: Level, chosen: string) {
    // Picking the same place again keeps the boxes below as they are.
    if (chosen === value[level]) return;
    const next: Place = { ...value, [level]: chosen };
    // Empty the boxes below; one with a single choice is filled in at once (and so on down).
    for (const below of LEVELS.slice(LEVELS.indexOf(level) + 1)) {
      const choices = optionsOf(places, next)[below];
      next[below] = choices.length === 1 ? choices[0]! : "";
    }
    onChange(next);
  }

  // What an empty box says: still loading, waiting for the box above, or "Choose…".
  function placeholder(level: Level): string {
    if (!places) return labels.loading;
    const i = LEVELS.indexOf(level);
    const above = i > 0 ? LEVELS[i - 1]! : null;
    if (above && above !== "quartier" && !value[above]) return labels.first[above];
    return labels.choose;
  }

  return (
    <SimpleGrid columns={{ base: 1, sm: 2 }} gap="4">
      {LEVELS.map((level) => {
        const chosen = options[level].includes(value[level]) ? value[level] : "";
        return (
          <FormField key={level} label={labels[level]} error={errors[level]}>
            {failed ? (
              <Input value={value[level]} onChange={(e) => onChange({ [level]: e.target.value })} />
            ) : (
              <Dropdown
                label={labels[level]}
                icon={ICONS[level]}
                value={chosen}
                onChange={(v) => choose(level, v)}
                options={options[level].map((name) => ({ value: name, label: name }))}
                placeholder={placeholder(level)}
                disabled={options[level].length === 0}
                // Red edge like the text boxes when the form says it is missing.
                {...(errors[level] ? { borderColor: "red.400" } : {})}
              />
            )}
          </FormField>
        );
      })}
    </SimpleGrid>
  );
}
