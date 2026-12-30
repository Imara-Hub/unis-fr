// Typed names (halaqa, commune) are written many ways: "Markaz Nour", "MARKAZ  NOUR", "Markaz-Nour.".
// sameName reduces one to what tells it apart, so they count and filter as one.

// No case, accents, spaces or punctuation: "Markaz-Nour." → "markaz nour".
export const sameName = (name: string) =>
  name
    .normalize("NFKD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .split(/[^\p{L}\p{N}]+/u)
    .filter(Boolean)
    .join(" ");

// One entry per name, however it was typed: the spelling most people used (the first, on a tie),
// in alphabetical order. Empty names are left out.
export function uniqueNames(values: string[]): string[] {
  const spellings = new Map<string, Map<string, number>>();
  for (const value of values) {
    const key = sameName(value);
    if (!key) continue;
    const seen = spellings.get(key) ?? new Map<string, number>();
    seen.set(value.trim(), (seen.get(value.trim()) ?? 0) + 1);
    spellings.set(key, seen);
  }
  return [...spellings.values()]
    .map((seen) => [...seen].reduce((best, s) => (s[1] > best[1] ? s : best))[0])
    .sort((a, b) => a.localeCompare(b));
}
