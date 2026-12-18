/**
 * Bibliographic records from public registries (Europe PMC, Crossref), normalised.
 * Pure parsing and matching only: network calls live in ../server/literature.ts.
 *
 * A record is "verified" only when its DOI resolved at Crossref in this request and
 * the registry title matches; the registry's metadata is then the truth (docs/ai/AI_KNOWLEDGE_BASE.md §5).
 */

export type Author = { family: string; given: string | null };

export type LiteratureRecord = {
  title: string;
  authors: Author[];
  year: number | null;
  journal: string | null;
  volume: string | null;
  issue: string | null;
  pages: string | null;
  doi: string | null;
  pmid: string | null;
  pmcid: string | null;
  abstract: string | null;
  isOpenAccess: boolean | null;
  url: string | null;
  kind: "article" | "review" | "book_chapter" | "thesis" | "other";
};

export type VerifiedRecord = LiteratureRecord & {
  verified: boolean;
  verifiedBy: "crossref" | null;
  /** why a record could not be verified */
  issue_?: "no_doi" | "doi_not_found" | "title_mismatch" | "registry_unavailable";
};

const str = (v: unknown): string | null => (typeof v === "string" && v.trim() !== "" ? v.trim() : null);

/** Normalises a DOI: lower case, no resolver prefix. Returns null when it is not a DOI. */
export function normalizeDoi(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const d = raw
    .trim()
    .replace(/^https?:\/\/(dx\.)?doi\.org\//i, "")
    .replace(/^doi:\s*/i, "")
    .toLowerCase();
  return /^10\.\d{4,9}\/\S+$/.test(d) ? d : null;
}

/** Removes markup that registries put in titles and abstracts (<i>, <h4>, JATS tags). */
export function stripTags(s: string | null): string | null {
  if (s == null) return null;
  const out = s
    .replace(/<[^>]+>/g, " ")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/\s+/g, " ")
    .trim();
  return out || null;
}

const kindOf = (t: string | null): LiteratureRecord["kind"] => {
  const x = (t ?? "").toLowerCase();
  if (x.includes("review")) return "review";
  if (x.includes("chapter")) return "book_chapter";
  if (x.includes("dissertation") || x.includes("thesis")) return "thesis";
  if (x.includes("article") || x === "" || x.includes("journal")) return "article";
  return "other";
};

/* eslint-disable @typescript-eslint/no-explicit-any -- registry JSON is untyped; every field is checked */

/** Europe PMC `search?resultType=core&format=json` → records. */
export function parseEuropePmc(json: any): LiteratureRecord[] {
  const list: any[] = json?.resultList?.result ?? [];
  return list.flatMap((r) => {
    const title = stripTags(str(r?.title));
    if (!title) return [];
    const authors: Author[] = (r?.authorList?.author ?? [])
      .map((a: any) => ({ family: str(a?.lastName) ?? str(a?.fullName) ?? "", given: str(a?.firstName) ?? str(a?.initials) }))
      .filter((a: Author) => a.family);
    const pubTypes: string[] = r?.pubTypeList?.pubType ?? [];
    const year = Number(r?.journalInfo?.yearOfPublication ?? r?.pubYear);
    return [
      {
        title: title.replace(/\.$/, ""),
        authors,
        year: Number.isFinite(year) && year > 0 ? year : null,
        journal: str(r?.journalInfo?.journal?.title) ?? str(r?.bookOrReportDetails?.publisher),
        volume: str(r?.journalInfo?.volume),
        issue: str(r?.journalInfo?.issue),
        pages: str(r?.pageInfo),
        doi: normalizeDoi(str(r?.doi)),
        pmid: str(r?.pmid),
        pmcid: str(r?.pmcid),
        abstract: stripTags(str(r?.abstractText)),
        isOpenAccess: r?.isOpenAccess === "Y" ? true : r?.isOpenAccess === "N" ? false : null,
        url: r?.pmid ? `https://europepmc.org/article/MED/${r.pmid}` : null,
        kind: kindOf(pubTypes.find((p) => /review/i.test(p)) ?? pubTypes[0] ?? null),
      },
    ];
  });
}

/** Crossref `works/{doi}` message → record (registry truth). */
export function parseCrossrefWork(message: any): LiteratureRecord | null {
  const title = stripTags(str(message?.title?.[0]));
  const doi = normalizeDoi(str(message?.DOI));
  if (!title || !doi) return null;
  const parts: number[] | undefined =
    message?.issued?.["date-parts"]?.[0] ?? message?.published?.["date-parts"]?.[0] ?? undefined;
  return {
    title,
    authors: (message?.author ?? [])
      .map((a: any) => ({ family: str(a?.family) ?? str(a?.name) ?? "", given: str(a?.given) }))
      .filter((a: Author) => a.family),
    year: parts?.[0] && Number.isFinite(parts[0]) ? parts[0] : null,
    journal: stripTags(str(message?.["container-title"]?.[0])),
    volume: str(message?.volume),
    issue: str(message?.issue),
    pages: str(message?.page),
    doi,
    pmid: null,
    pmcid: null,
    abstract: stripTags(str(message?.abstract)),
    isOpenAccess: null,
    url: `https://doi.org/${doi}`,
    kind: kindOf(str(message?.type)),
  };
}
/* eslint-enable @typescript-eslint/no-explicit-any */

const words = (s: string) =>
  s
    .toLowerCase()
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .split(" ")
    .filter((w) => w.length > 2);

/** Jaccard similarity of title words (0–1). */
export function titleSimilarity(a: string, b: string): number {
  const x = new Set(words(a));
  const y = new Set(words(b));
  if (!x.size || !y.size) return 0;
  let common = 0;
  for (const w of x) if (y.has(w)) common++;
  return common / (x.size + y.size - common);
}

export const TITLE_MATCH = 0.6;

/**
 * Merges a search hit with the Crossref record of its DOI. Registry metadata wins;
 * the search hit keeps what Crossref rarely has (abstract, PubMed ids, open access).
 */
export function verify(hit: LiteratureRecord, registry: LiteratureRecord | null | "unavailable"): VerifiedRecord {
  if (!hit.doi) return { ...hit, verified: false, verifiedBy: null, issue_: "no_doi" };
  if (registry === "unavailable") return { ...hit, verified: false, verifiedBy: null, issue_: "registry_unavailable" };
  if (!registry) return { ...hit, verified: false, verifiedBy: null, issue_: "doi_not_found" };
  if (titleSimilarity(hit.title, registry.title) < TITLE_MATCH)
    return { ...hit, verified: false, verifiedBy: null, issue_: "title_mismatch" };
  return {
    ...registry,
    abstract: hit.abstract ?? registry.abstract,
    pmid: hit.pmid,
    pmcid: hit.pmcid,
    isOpenAccess: hit.isOpenAccess,
    kind: hit.kind === "review" ? "review" : registry.kind,
    verified: true,
    verifiedBy: "crossref",
  };
}
