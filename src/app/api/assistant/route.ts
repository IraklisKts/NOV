import Anthropic from "@anthropic-ai/sdk";
import { z } from "zod";
import { getUserContext } from "@/lib/auth/context";
import { createClient } from "@/lib/supabase/server";
import { ASSISTANT_CONTEXTS, isEnabledContext, type AssistantEvent } from "@/features/assistant/domain/contexts";
import { extractCitations } from "@/features/assistant/domain/citations";
import { redactNames } from "@/features/assistant/domain/redact";
import { toApiMessages } from "@/features/assistant/domain/stored";
import { contextInstruction, SYSTEM_PROMPT_VERSION } from "@/features/assistant/prompts";
import { resolveCitations } from "@/features/assistant/server/citations";
import { anthropicPort, runTurn, type NewMessage } from "@/features/assistant/server/orchestrator";
import { getConversation, isAssistantEnabled, monthlyBudget, monthlyTokens } from "@/features/assistant/server/queries";
import { TOOLS } from "@/features/assistant/tools";
import type { Json } from "@/types/database.types";

const body = z
  .object({
    conversationId: z.uuid().nullable(),
    context: z.enum(ASSISTANT_CONTEXTS),
    message: z.string().trim().min(1).max(8000),
  })
  .strict();

const fail = (status: number, key: string) => Response.json({ error: key }, { status });

/**
 * POST /api/assistant — one user turn, streamed as newline-delimited JSON events.
 * Runs entirely with the signed-in user's Supabase session (RLS); the model key
 * stays on the server (docs/ai/AI_ARCHITECTURE.md §2).
 */
export async function POST(req: Request) {
  const supabase = await createClient();
  const { data: claims } = await supabase.auth.getClaims();
  if (!claims?.claims?.sub) return fail(401, "unauthenticated");

  const parsed = body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return fail(400, "validation");
  const { context, message } = parsed.data;
  if (!isEnabledContext(context)) return fail(400, "contextUnavailable");
  if (!(await isAssistantEnabled())) return fail(403, "disabled");

  const ctx = await getUserContext();
  const ts = ctx.activeTeamSeason;
  const organizationId = ts?.organizationId ?? ctx.organizations[0]?.id;
  if (!organizationId) return fail(403, "forbidden");
  if ((await monthlyTokens()) >= monthlyBudget()) return fail(429, "budget");

  // Athlete names never leave the server (Phase A has no athlete data at all)
  const { data: roster } = await supabase
    .from("athletes")
    .select("first_name, last_name")
    .eq("organization_id", organizationId)
    .limit(1000);
  const names = (roster ?? []).map((r) => ({ first: r.first_name, last: r.last_name }));
  const placeholder = ctx.locale === "en" ? "[athlete]" : ts?.teamGender === "female" ? "[αθλήτρια]" : "[αθλητής/αθλήτρια]";
  const redact = (s: string) => redactNames(s, names, placeholder).text;
  const userText = redactNames(message, names, placeholder);

  // Conversation: existing (owner only, via RLS) or new
  let conversationId = parsed.data.conversationId;
  let history: ReturnType<typeof toApiMessages> = [];
  let switched = false;
  if (conversationId) {
    const conv = await getConversation(conversationId);
    if (!conv) return fail(404, "notFound");
    history = toApiMessages(conv.messages);
    switched = conv.context !== context;
    if (switched) await supabase.from("ai_conversations").update({ context }).eq("id", conversationId);
  } else {
    const { data, error } = await supabase
      .from("ai_conversations")
      .insert({ organization_id: organizationId, context, team_season_id: ts?.id ?? null, title: userText.text.slice(0, 80) })
      .select("id")
      .single();
    if (error || !data) return fail(403, "forbidden");
    conversationId = data.id;
  }
  const convId = conversationId;

  const incoming: NewMessage[] = [{ role: "user", content: [{ type: "text", text: userText.text }] }];
  const needsContext = history.length === 0 || switched;
  if (needsContext)
    incoming.push({ role: "system", content: [{ type: "text", text: contextInstruction(context, ctx.locale, switched) }] });

  const persist = async (rows: NewMessage[], lastMeta: Record<string, unknown> | null) => {
    const lastAssistant = rows.map((r) => r.role).lastIndexOf("assistant");
    const insert = rows.map((r, i) => ({
      conversation_id: convId,
      role: r.role,
      content: r.content as Json[],
      model: r.model ?? null,
      usage: (r.usage ?? null) as Json,
      meta: (r.role === "system" ? { context, prompt: SYSTEM_PROMPT_VERSION } : i === lastAssistant ? lastMeta : null) as Json,
    }));
    if (insert.length) await supabase.from("ai_messages").insert(insert);
    await supabase.from("ai_conversations").update({ updated_at: new Date().toISOString() }).eq("id", convId);
  };

  const encoder = new TextEncoder();
  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      const emit = (e: AssistantEvent) => controller.enqueue(encoder.encode(`${JSON.stringify(e)}\n`));
      emit({ type: "conversation", id: convId });
      if (userText.count) emit({ type: "notice", key: "namesRedacted", count: userText.count });
      try {
        const result = await runTurn({
          port: anthropicPort(),
          tools: TOOLS,
          toolCtx: { supabase, organizationId, userId: ctx.userId, teamSeasonId: ts?.id ?? null, context },
          history: history as Parameters<typeof runTurn>[0]["history"],
          incoming: incoming as Parameters<typeof runTurn>[0]["incoming"],
          emit,
          redact,
          logToolCall: async (row) => {
            await supabase.from("ai_tool_calls").insert({
              organization_id: organizationId,
              conversation_id: convId,
              context,
              tool: row.tool,
              input: row.input as Json,
              allowed: row.allowed,
              denial_reason: row.denial_reason,
              result_summary: row.result_summary as Json,
              duration_ms: row.duration_ms,
            });
          },
        });
        const citations = await resolveCitations(supabase, organizationId, extractCitations(result.text));
        if (citations.length) emit({ type: "citations", items: citations });
        await persist(result.messages, { citations, outcome: result.outcome });
        if (result.outcome !== "ok") emit({ type: "error", key: result.outcome });
        emit({ type: "done" });
      } catch (err) {
        await persist(incoming, null).catch(() => undefined);
        const key =
          err instanceof Anthropic.AuthenticationError || err instanceof Anthropic.PermissionDeniedError
            ? "notConfigured"
            : err instanceof Anthropic.RateLimitError
              ? "rateLimited"
              : err instanceof Anthropic.APIError
                ? "apiError"
                : err instanceof Anthropic.AnthropicError
                  ? "notConfigured"
                  : "unexpected";
        emit({ type: "error", key });
      } finally {
        controller.close();
      }
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "application/x-ndjson; charset=utf-8",
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
