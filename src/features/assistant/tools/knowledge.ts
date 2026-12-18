import "server-only";
import { z } from "zod";
import { ASSISTANT_CONTEXTS } from "../domain/contexts";
import { normalizeDoi } from "../domain/literature";
import { resolveDoi, searchAndVerify } from "../server/literature";
import { defineTool } from "./registry";

const truncate = (s: string | null, n: number) => (s && s.length > n ? `${s.slice(0, n)}…` : s);

export const searchKnowledgeBase = defineTool({
  name: "search_knowledge_base",
  description:
    "Searches the club's knowledge library: saved scientific references (verified metadata, abstract, the coach's note) and the head coach's coaching notes. " +
    "Greek or English keywords; accents are ignored. Returns at most 10 items with a citation marker to use in the answer: " +
    "[kb:<id>] for a library source (or [doi:<doi>] when it has a DOI) and [note:<id>] for a coaching note. " +
    "Coaching notes are coaching experience, not scientific evidence. Contains no athlete data.",
  input: z
    .object({
      query: z.string().min(2).max(200).describe("keywords, e.g. 'ύπνος έφηβες' or 'repeated sprint water polo'"),
      limit: z.number().int().min(1).max(10).describe("how many items, usually 5"),
    })
    .strict(),
  contexts: ASSISTANT_CONTEXTS,
  handler: async (input, ctx) => {
    const { data, error } = await ctx.supabase.rpc("search_knowledge", {
      p_org: ctx.organizationId,
      p_query: input.query,
      p_limit: input.limit,
    });
    if (error) throw error;
    const items = (data ?? []).map((r) => ({
      type: r.kind === "note" ? "coaching_note" : "library_source",
      cite: r.kind === "note" ? `[note:${r.id}]` : r.doi ? `[doi:${r.doi}]` : `[kb:${r.id}]`,
      title: r.title,
      year: r.year,
      excerpt: r.snippet,
    }));
    return { data: { items, note: items.length ? null : "No matching items in the library." }, summary: { hits: items.length } };
  },
});

export const searchScientificLiterature = defineTool({
  name: "search_scientific_literature",
  description:
    "Searches the biomedical and sports-science literature (Europe PMC, which includes PubMed/MEDLINE) and checks every DOI at Crossref. " +
    "Write the query in English; Europe PMC syntax is allowed (AND, OR, quotes, TITLE:, ABSTRACT:). " +
    "Each result has `verified` (true only when the DOI resolved and the registry title matches) and, when verified, a citation marker [doi:<doi>]. " +
    "Cite ONLY verified results, and only for what their title or abstract actually states. Abstracts may be truncated. " +
    "Population matters: note whether a study is on adolescents or adults, female or male, water polo or another sport. Max 10 results per call.",
  input: z
    .object({
      query: z.string().min(3).max(300),
      max_results: z.number().int().min(1).max(10),
      from_year: z.number().int().min(1950).max(2100).nullable().describe("only papers from this year on, or null"),
    })
    .strict(),
  contexts: ASSISTANT_CONTEXTS,
  handler: async (input) => {
    const r = await searchAndVerify(input.query, { max: input.max_results, fromYear: input.from_year });
    if (!r.ok) return { data: { error: "literature_search_unavailable" }, summary: { ok: false } };
    const results = r.records.map((x) => ({
      verified: x.verified,
      cite: x.verified && x.doi ? `[doi:${x.doi}]` : null,
      not_verified_because: x.verified ? null : (x.issue_ ?? null),
      title: x.title,
      authors: x.authors.slice(0, 6).map((a) => `${a.family}${a.given ? ` ${a.given}` : ""}`),
      more_authors: Math.max(0, x.authors.length - 6),
      year: x.year,
      journal: x.journal,
      type: x.kind,
      open_access: x.isOpenAccess,
      abstract: truncate(x.abstract, 2500),
    }));
    return {
      data: { results, count: results.length },
      summary: { results: results.length, verified: results.filter((x) => x.verified).length },
    };
  },
});

export const saveReferenceToLibrary = defineTool({
  name: "save_reference_to_library",
  description:
    "Saves a published source to the club's knowledge library after resolving its DOI at Crossref (registry metadata is stored, not your wording). " +
    "Use ONLY when the user asks to save or keep a reference. Returns the library id and its citation marker. Fails for DOIs that do not resolve.",
  input: z
    .object({
      doi: z.string().min(7).max(200),
      note: z.string().max(1000).nullable().describe("short note from the user about why it matters, or null"),
      tags: z.array(z.string().min(1).max(40)).max(8),
    })
    .strict(),
  contexts: ASSISTANT_CONTEXTS,
  handler: async (input, ctx) => {
    const doi = normalizeDoi(input.doi);
    if (!doi) return { data: { error: "invalid_doi" }, summary: { saved: false } };
    const { data: existing } = await ctx.supabase
      .from("kb_sources")
      .select("id")
      .eq("organization_id", ctx.organizationId)
      .eq("doi", doi)
      .maybeSingle();
    if (existing) return { data: { id: existing.id, cite: `[doi:${doi}]`, already_saved: true }, summary: { saved: false } };
    const rec = await resolveDoi(doi);
    if (rec === "unavailable") return { data: { error: "registry_unavailable" }, summary: { saved: false } };
    if (!rec || !rec.verified) return { data: { error: "doi_not_found" }, summary: { saved: false } };
    const { data, error } = await ctx.supabase
      .from("kb_sources")
      .insert({
        organization_id: ctx.organizationId,
        kind: rec.kind,
        title: rec.title,
        authors: rec.authors,
        year: rec.year,
        journal: rec.journal,
        volume: rec.volume,
        issue: rec.issue,
        pages: rec.pages,
        doi,
        pmid: rec.pmid,
        pmcid: rec.pmcid,
        url: rec.url,
        abstract: rec.abstract,
        is_open_access: rec.isOpenAccess,
        verified_by: "crossref",
        verified_at: new Date().toISOString(),
        note: input.note,
        tags: input.tags,
      })
      .select("id")
      .single();
    if (error) throw error;
    return { data: { id: data.id, cite: `[doi:${doi}]`, title: rec.title }, summary: { saved: true } };
  },
});
