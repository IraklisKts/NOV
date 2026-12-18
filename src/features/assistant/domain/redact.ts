/**
 * Removes athlete names from text before it leaves the server (Phase A: the
 * assistant has no athlete data, so names typed by the coach are replaced by a
 * neutral placeholder). Matching ignores case, Greek accents and final sigma.
 */

const fold = (s: string) =>
  s
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase()
    .replace(/ς/g, "σ");

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

export type RosterName = { first: string; last: string };

/**
 * Replaces first names (≥ 3 letters) and "first last" pairs with `placeholder`.
 * Works on a folded copy and maps positions back, so the rest of the text is unchanged.
 */
export function redactNames(text: string, roster: RosterName[], placeholder: string): { text: string; count: number } {
  const folded = fold(text);
  if (folded.length !== text.length) return redactFoldedOnly(text, roster, placeholder);
  const terms = new Set<string>();
  for (const r of roster) {
    const first = fold(r.first.trim());
    const last = fold(r.last.trim().replace(/\.$/, ""));
    if (first.length >= 3) terms.add(first);
    if (first && last) terms.add(`${first} ${last}`);
  }
  if (terms.size === 0) return { text, count: 0 };
  const sorted = [...terms].sort((a, b) => b.length - a.length).map(escape);
  const re = new RegExp(`(?<![\\p{L}\\p{N}])(?:${sorted.join("|")})\\.?(?![\\p{L}\\p{N}])`, "gu");
  let out = "";
  let last = 0;
  let count = 0;
  for (const m of folded.matchAll(re)) {
    out += text.slice(last, m.index) + placeholder;
    last = m.index! + m[0].length;
    count++;
  }
  return { text: out + text.slice(last), count };
}

/** Fallback when folding changes the length (rare composed characters): redact on the folded text. */
function redactFoldedOnly(text: string, roster: RosterName[], placeholder: string) {
  const r = redactNames(fold(text), roster, placeholder);
  return r.count ? r : { text, count: 0 };
}
