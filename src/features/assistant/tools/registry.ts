import "server-only";
import { z } from "zod";
import type { BetaTool } from "@anthropic-ai/sdk/resources/beta/messages/messages";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/types/database.types";
import type { AssistantContext } from "../domain/contexts";

/** What every tool handler receives. `supabase` is the signed-in user's client (RLS). */
export type ToolCtx = {
  supabase: SupabaseClient<Database>;
  organizationId: string;
  userId: string;
  teamSeasonId: string | null;
  context: AssistantContext;
};

export type ToolResult = {
  /** sent to the model (after name redaction) */
  data: unknown;
  /** small summary for the audit log (no free text) */
  summary: Record<string, string | number | boolean | null | undefined>;
};

export type ToolDef<S extends z.ZodObject = z.ZodObject> = {
  name: string;
  /** says what it returns, its limits, and what it never returns */
  description: string;
  input: S;
  contexts: readonly AssistantContext[];
  /** the tool needs an active team season the user can view */
  needsTeamSeason?: boolean;
  handler: (input: z.infer<S>, ctx: ToolCtx) => Promise<ToolResult>;
};

export const defineTool = <S extends z.ZodObject>(t: ToolDef<S>) => t as unknown as ToolDef;

/** JSON Schema for the API (strict: every property required, no extras). */
export function toApiTool(t: ToolDef): BetaTool {
  const schema = z.toJSONSchema(t.input, { io: "input" }) as Record<string, unknown>;
  delete schema.$schema;
  return {
    name: t.name,
    description: t.description,
    input_schema: { ...schema, type: "object", additionalProperties: false } as BetaTool.InputSchema,
    strict: true,
    eager_input_streaming: true,
  };
}

export type PolicyDecision = { allowed: true } | { allowed: false; reason: "unknown_tool" | "context" | "no_team_season" };

/** Context policy, checked on every call (RLS still applies underneath). */
export function decide(tools: readonly ToolDef[], name: string, ctx: Pick<ToolCtx, "context" | "teamSeasonId">): PolicyDecision {
  const t = tools.find((x) => x.name === name);
  if (!t) return { allowed: false, reason: "unknown_tool" };
  if (!t.contexts.includes(ctx.context)) return { allowed: false, reason: "context" };
  if (t.needsTeamSeason && !ctx.teamSeasonId) return { allowed: false, reason: "no_team_season" };
  return { allowed: true };
}
