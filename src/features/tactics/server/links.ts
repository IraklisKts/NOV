import "server-only";
import { createClient } from "@/lib/supabase/server";
import { frameDataSchema, type FrameData } from "../domain/frame";

export type LinkTarget = { kind: "plan"; id: string } | { kind: "session"; id: string };

export type LinkedPlay = {
  linkId: string;
  tacticId: string;
  name: string;
  situation: string;
  length: number;
  frames: { duration_ms: number; data: FrameData }[];
};

const empty: FrameData = { tokens: [], arrows: [], texts: [], zones: [] };

/** Plays attached to a match plan version or a training session (RLS-filtered). */
export async function getLinkedPlays(target: LinkTarget): Promise<LinkedPlay[]> {
  const supabase = await createClient();
  const column = target.kind === "plan" ? "match_plan_id" : "training_session_id";
  const { data, error } = await supabase
    .from("tactic_links")
    .select(
      "id, tactic:tactics(id, name, situation, pool_length_m, archived_at, frames:tactic_frames(position, duration_ms, data))",
    )
    .eq(column, target.id)
    .order("created_at");
  if (error) throw error;
  return (data ?? [])
    .filter((l) => l.tactic && !l.tactic.archived_at)
    .map((l) => ({
      linkId: l.id,
      tacticId: l.tactic!.id,
      name: l.tactic!.name,
      situation: l.tactic!.situation,
      length: Number(l.tactic!.pool_length_m) === 30 ? 30 : 25,
      frames: [...(l.tactic!.frames ?? [])]
        .sort((a, b) => a.position - b.position)
        .map((f) => {
          const d = frameDataSchema.safeParse(f.data);
          return { duration_ms: f.duration_ms, data: d.success ? d.data : empty };
        }),
    }));
}

/** Plays the user can attach (visible, not archived). */
export async function getPlayOptions(organizationId: string) {
  const supabase = await createClient();
  const { data } = await supabase
    .from("tactics")
    .select("id, name")
    .eq("organization_id", organizationId)
    .is("archived_at", null)
    .order("name")
    .limit(300);
  return data ?? [];
}
