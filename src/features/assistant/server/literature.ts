import "server-only";
import {
  normalizeDoi,
  parseCrossrefWork,
  parseEuropePmc,
  verify,
  type LiteratureRecord,
  type VerifiedRecord,
} from "../domain/literature";

/**
 * Public bibliographic registries. Only search terms are sent — never athlete or
 * user data. Crossref asks API clients to identify themselves; we send a generic
 * client name plus an optional contact address configured by the operator.
 */
const TIMEOUT_MS = 12_000;
const userAgent = () => {
  const mailto = process.env.CROSSREF_MAILTO;
  return `NOV-Assistant/0.1${mailto ? ` (mailto:${mailto})` : ""}`;
};

async function getJson(url: string): Promise<{ ok: true; json: unknown } | { ok: false; status: number }> {
  try {
    const res = await fetch(url, {
      headers: { Accept: "application/json", "User-Agent": userAgent() },
      signal: AbortSignal.timeout(TIMEOUT_MS),
      cache: "no-store",
    });
    if (!res.ok) return { ok: false, status: res.status };
    return { ok: true, json: await res.json() };
  } catch {
    return { ok: false, status: 0 };
  }
}

/** Europe PMC (includes PubMed/MEDLINE) search with abstracts. */
export async function searchEuropePmc(query: string, opts: { max: number; fromYear?: number | null }) {
  const q = opts.fromYear ? `(${query}) AND PUB_YEAR:[${opts.fromYear} TO 3000]` : query;
  const url =
    "https://www.ebi.ac.uk/europepmc/webservices/rest/search?" +
    new URLSearchParams({ query: q, format: "json", resultType: "core", pageSize: String(opts.max), sort: "RELEVANCE" });
  const r = await getJson(url);
  if (!r.ok) return { ok: false as const, records: [] as LiteratureRecord[] };
  return { ok: true as const, records: parseEuropePmc(r.json) };
}

/** Crossref record for a DOI: null = not registered, "unavailable" = registry did not answer. */
export async function crossrefByDoi(doi: string): Promise<LiteratureRecord | null | "unavailable"> {
  const d = normalizeDoi(doi);
  if (!d) return null;
  const r = await getJson(`https://api.crossref.org/works/${encodeURIComponent(d)}`);
  if (!r.ok) return r.status === 404 ? null : "unavailable";
  return parseCrossrefWork((r.json as { message?: unknown })?.message);
}

/** Europe PMC lookup by DOI, to enrich a Crossref record with abstract and PubMed ids. */
export async function europePmcByDoi(doi: string): Promise<LiteratureRecord | null> {
  const r = await searchEuropePmc(`DOI:"${doi}"`, { max: 1 });
  return r.records.find((x) => x.doi === doi) ?? null;
}

/** Search, then verify every DOI at Crossref (in parallel, bounded). */
export async function searchAndVerify(query: string, opts: { max: number; fromYear?: number | null }) {
  const found = await searchEuropePmc(query, opts);
  if (!found.ok) return { ok: false as const, records: [] as VerifiedRecord[] };
  const records = await Promise.all(found.records.map(async (hit) => verify(hit, hit.doi ? await crossrefByDoi(hit.doi) : null)));
  return { ok: true as const, records };
}

/** Resolves a DOI for the library: registry metadata, enriched with abstract when available. */
export async function resolveDoi(doi: string): Promise<VerifiedRecord | null | "unavailable"> {
  const d = normalizeDoi(doi);
  if (!d) return null;
  const [registry, epmc] = await Promise.all([crossrefByDoi(d), europePmcByDoi(d)]);
  if (registry === "unavailable" || registry === null) return registry;
  return verify(epmc ?? registry, registry);
}
