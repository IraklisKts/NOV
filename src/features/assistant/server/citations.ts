import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/types/database.types";
import type { ResolvedCitation } from "../domain/contexts";
import type { CitationMarker } from "../domain/citations";
import type { Author } from "../domain/literature";
import { formatApa, shortCite } from "../domain/references";
import { crossrefByDoi } from "./literature";

const MAX_CITATIONS = 25;

/**
 * Citation gate (docs/ai/AI_KNOWLEDGE_BASE.md §6): every marker in an answer must
 * resolve to a library item the user can see or to a DOI registered at Crossref.
 * Anything else is returned as "unverified" and the UI shows it as removed.
 */
export async function resolveCitations(
  supabase: SupabaseClient<Database>,
  organizationId: string,
  markers: CitationMarker[],
): Promise<ResolvedCitation[]> {
  const list = markers.slice(0, MAX_CITATIONS);
  const dois = list.filter((m) => m.kind === "doi").map((m) => m.key);
  const kbIds = list.filter((m) => m.kind === "kb").map((m) => m.key);
  const noteIds = list.filter((m) => m.kind === "note").map((m) => m.key);

  const [byDoi, byId, notes] = await Promise.all([
    dois.length
      ? supabase
          .from("kb_sources")
          .select("id, title, authors, year, journal, volume, issue, pages, doi, url")
          .eq("organization_id", organizationId)
          .in("doi", dois)
      : Promise.resolve({ data: [] as never[], error: null }),
    kbIds.length
      ? supabase.from("kb_sources").select("id, title, authors, year, journal, volume, issue, pages, doi, url").in("id", kbIds)
      : Promise.resolve({ data: [] as never[], error: null }),
    noteIds.length
      ? supabase.from("kb_notes").select("id, title").in("id", noteIds)
      : Promise.resolve({ data: [] as never[], error: null }),
  ]);

  type Row = {
    id: string;
    title: string;
    authors: unknown;
    year: number | null;
    journal: string | null;
    volume: string | null;
    issue: string | null;
    pages: string | null;
    doi: string | null;
    url: string | null;
  };
  const fromRow = (m: CitationMarker, r: Row): ResolvedCitation => {
    const ref = { ...r, authors: (Array.isArray(r.authors) ? r.authors : []) as Author[] };
    return {
      kind: m.kind,
      key: m.key,
      status: "verified",
      title: r.title,
      short: shortCite(ref),
      apa: formatApa(ref),
      url: r.doi ? `https://doi.org/${r.doi}` : r.url,
      sourceId: r.id,
    };
  };

  return Promise.all(
    list.map(async (m): Promise<ResolvedCitation> => {
      if (m.kind === "note") {
        const n = (notes.data ?? []).find((x) => x.id === m.key);
        return n
          ? { kind: "note", key: m.key, status: "verified", title: n.title, short: n.title, url: null, sourceId: n.id }
          : { kind: "note", key: m.key, status: "unverified" };
      }
      if (m.kind === "kb") {
        const r = ((byId.data ?? []) as Row[]).find((x) => x.id === m.key);
        return r ? fromRow(m, r) : { kind: "kb", key: m.key, status: "unverified" };
      }
      const r = ((byDoi.data ?? []) as Row[]).find((x) => x.doi === m.key);
      if (r) return fromRow(m, r);
      const reg = await crossrefByDoi(m.key);
      if (!reg || reg === "unavailable") return { kind: "doi", key: m.key, status: "unverified" };
      return {
        kind: "doi",
        key: m.key,
        status: "verified",
        title: reg.title,
        short: shortCite(reg),
        apa: formatApa(reg),
        url: `https://doi.org/${m.key}`,
      };
    }),
  );
}
