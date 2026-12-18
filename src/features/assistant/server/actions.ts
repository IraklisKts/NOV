"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getUserContext } from "@/lib/auth/context";
import { createClient } from "@/lib/supabase/server";
import { dbErrorKey, fail, ok, type ActionResult } from "@/lib/action-result";
import { normalizeDoi } from "../domain/literature";
import { resolveDoi } from "./literature";

const uuid = z.uuid();
const tagList = z.array(z.string().trim().min(1).max(40)).max(8);

async function orgId() {
  const ctx = await getUserContext();
  return ctx.activeTeamSeason?.organizationId ?? ctx.organizations[0]?.id ?? null;
}

const parseTags = (raw: string) =>
  tagList.safeParse(
    raw
      .split(",")
      .map((t) => t.trim())
      .filter(Boolean),
  );

/** Adds a published source to the library by DOI; metadata comes from Crossref, never from the user. */
export async function addSourceByDoi(input: { doi: string; note: string; tags: string }): Promise<ActionResult<{ id: string }>> {
  const doi = normalizeDoi(input.doi);
  if (!doi) return fail("validation", { doi: ["invalidDoi"] });
  const note = z.string().trim().max(5000).safeParse(input.note);
  const tags = parseTags(input.tags);
  if (!note.success || !tags.success) return fail("validation");
  const organizationId = await orgId();
  if (!organizationId) return fail("forbidden");
  const rec = await resolveDoi(doi);
  if (rec === "unavailable") return fail("registryUnavailable");
  if (!rec || !rec.verified) return fail("validation", { doi: ["doiNotFound"] });
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("kb_sources")
    .insert({
      organization_id: organizationId,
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
      note: note.data || null,
      tags: tags.data,
    })
    .select("id")
    .single();
  if (error) return fail(dbErrorKey(error));
  revalidatePath("/assistant/library");
  return ok({ id: data.id });
}

export async function deleteSource(id: string): Promise<ActionResult<null>> {
  if (!uuid.safeParse(id).success) return fail("notFound");
  const supabase = await createClient();
  const { data, error } = await supabase.from("kb_sources").delete().eq("id", id).select("id");
  if (error) return fail(dbErrorKey(error));
  if (!data?.length) return fail("forbidden");
  revalidatePath("/assistant/library");
  return ok(null);
}

const noteSchema = z.object({
  title: z.string().trim().min(1).max(200),
  body: z.string().trim().min(1).max(20000),
  tags: z.string().max(400),
  visibility: z.enum(["organization", "private"]),
});

/** A coaching note: the head coach's own knowledge, used by the assistant as "coaching experience". */
export async function addNote(input: z.input<typeof noteSchema>): Promise<ActionResult<{ id: string }>> {
  const parsed = noteSchema.safeParse(input);
  if (!parsed.success) return fail("validation", z.flattenError(parsed.error).fieldErrors as Record<string, string[]>);
  const tags = parseTags(parsed.data.tags);
  if (!tags.success) return fail("validation", { tags: ["tooMany"] });
  const organizationId = await orgId();
  if (!organizationId) return fail("forbidden");
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("kb_notes")
    .insert({
      organization_id: organizationId,
      title: parsed.data.title,
      body: parsed.data.body,
      tags: tags.data,
      visibility: parsed.data.visibility,
    })
    .select("id")
    .single();
  if (error) return fail(dbErrorKey(error));
  revalidatePath("/assistant/library");
  return ok({ id: data.id });
}

export async function deleteNote(id: string): Promise<ActionResult<null>> {
  if (!uuid.safeParse(id).success) return fail("notFound");
  const supabase = await createClient();
  const { data, error } = await supabase.from("kb_notes").delete().eq("id", id).select("id");
  if (error) return fail(dbErrorKey(error));
  if (!data?.length) return fail("forbidden");
  revalidatePath("/assistant/library");
  return ok(null);
}

/** Deletes one of the user's own conversations (the tool-call log is kept for accountability). */
export async function deleteConversation(id: string): Promise<ActionResult<null>> {
  if (!uuid.safeParse(id).success) return fail("notFound");
  const supabase = await createClient();
  const { data, error } = await supabase.from("ai_conversations").delete().eq("id", id).select("id");
  if (error) return fail(dbErrorKey(error));
  if (!data?.length) return fail("forbidden");
  revalidatePath("/assistant");
  return ok(null);
}
