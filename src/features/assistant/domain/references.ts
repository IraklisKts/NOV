/**
 * Deterministic reference strings (the model never writes references itself).
 * APA 7 and Vancouver for journal articles; good enough for working lists — the
 * thesis bibliography should still be exported to a reference manager.
 */
import type { Author } from "./literature";

export type ReferenceInput = {
  title: string;
  authors: Author[];
  year: number | null;
  journal: string | null;
  volume: string | null;
  issue: string | null;
  pages: string | null;
  doi: string | null;
};

const initials = (given: string | null, withDots: boolean) =>
  (given ?? "")
    .split(/[\s-]+/)
    .filter(Boolean)
    .map((p) => p[0]!.toUpperCase() + (withDots ? "." : ""))
    .join(withDots ? " " : "");

const sentence = (s: string) => (/[.?!]$/.test(s) ? s : `${s}.`);

function apaAuthors(authors: Author[]): string {
  const names = authors.map((a) => (a.given ? `${a.family}, ${initials(a.given, true)}` : a.family));
  if (names.length === 0) return "";
  if (names.length === 1) return names[0]!;
  if (names.length <= 20) return `${names.slice(0, -1).join(", ")}, & ${names.at(-1)}`;
  return `${names.slice(0, 19).join(", ")}, … ${names.at(-1)}`;
}

export function formatApa(r: ReferenceInput): string {
  const who = apaAuthors(r.authors);
  const parts = [
    who ? `${sentence(who)}` : "",
    `(${r.year ?? "n.d."}).`,
    sentence(r.title),
    r.journal
      ? `${r.journal}${r.volume ? `, ${r.volume}` : ""}${r.issue ? `(${r.issue})` : ""}${r.pages ? `, ${r.pages}` : ""}.`
      : "",
    r.doi ? `https://doi.org/${r.doi}` : "",
  ];
  return parts.filter(Boolean).join(" ");
}

export function formatVancouver(r: ReferenceInput): string {
  const names = r.authors.map((a) => `${a.family} ${initials(a.given, false)}`.trim());
  const who = names.length > 6 ? `${names.slice(0, 6).join(", ")}, et al.` : names.join(", ");
  const src = r.journal
    ? `${r.journal}. ${r.year ?? ""}${r.volume ? `;${r.volume}` : ""}${r.issue ? `(${r.issue})` : ""}${r.pages ? `:${r.pages}` : ""}.`
    : `${r.year ?? ""}.`;
  return [who ? sentence(who) : "", sentence(r.title), src, r.doi ? `doi:${r.doi}` : ""].filter(Boolean).join(" ");
}

/** "Smith et al., 2024" for inline chips. */
export function shortCite(r: Pick<ReferenceInput, "authors" | "year">): string {
  const first = r.authors[0]?.family ?? "—";
  const who = r.authors.length > 2 ? `${first} et al.` : r.authors.map((a) => a.family).join(" & ") || first;
  return `${who}, ${r.year ?? "n.d."}`;
}
