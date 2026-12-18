import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import { CONTEXT_EFFORT, type AssistantEvent } from "../domain/contexts";
import { SYSTEM_PROMPT } from "../prompts";
import { decide, toApiTool, type ToolCtx, type ToolDef } from "../tools/registry";

import type * as B from "@anthropic-ai/sdk/resources/beta/messages/messages";
export type StreamParams = Parameters<Anthropic["beta"]["messages"]["stream"]>[0];

/** The model behind an interface, so the loop can be tested without network or cost. */
export type ModelPort = {
  run(params: StreamParams, onText: (text: string) => void): Promise<B.BetaMessage>;
};

export const MODEL = "claude-opus-5-5";
export const MAX_TOOL_CALLS_PER_TURN = 12;

export function anthropicPort(client = new Anthropic()): ModelPort {
  return {
    async run(params, onText) {
      const stream = client.beta.messages.stream(params);
      stream.on("text", onText);
      return stream.finalMessage();
    },
  };
}

export type NewMessage = { role: "user" | "assistant" | "system"; content: unknown[]; model?: string; usage?: unknown };

export type TurnArgs = {
  port: ModelPort;
  tools: readonly ToolDef[];
  toolCtx: ToolCtx;
  /** earlier messages of the conversation, as stored */
  history: B.BetaMessageParam[];
  /** this turn's user message (+ a context system message when needed) */
  incoming: B.BetaMessageParam[];
  emit: (e: AssistantEvent) => void;
  /** removes athlete names from text that goes to the model */
  redact: (text: string) => string;
  /** append-only audit of every tool call */
  logToolCall: (row: {
    tool: string;
    input: unknown;
    allowed: boolean;
    denial_reason: string | null;
    result_summary: unknown;
    duration_ms: number | null;
  }) => Promise<void>;
};

export type TurnResult = {
  /** messages to persist, in order (incoming first) */
  messages: NewMessage[];
  /** all answer text of this turn (for the citation gate) */
  text: string;
  outcome: "ok" | "refusal" | "truncated" | "tool_limit";
};

const asText = (data: unknown) => JSON.stringify(data);

/**
 * One user turn: the manual tool loop (docs/ai/AI_ARCHITECTURE.md §2.1).
 * Every tool call is checked against the context policy, validated with zod,
 * run with the user's own Supabase session, redacted and logged.
 */
export async function runTurn(a: TurnArgs): Promise<TurnResult> {
  const apiTools = a.tools.map(toApiTool);
  const messages: B.BetaMessageParam[] = [...a.history, ...a.incoming];
  const out: NewMessage[] = a.incoming.map((m) => ({
    role: m.role,
    content: typeof m.content === "string" ? [{ type: "text", text: m.content }] : (m.content as unknown[]),
  }));
  let text = "";
  let toolCalls = 0;
  let retries = 0;
  let iterations = 0;
  let outcome: TurnResult["outcome"] = "ok";

  for (;;) {
    const params: StreamParams = {
      model: MODEL,
      max_tokens: 32_000,
      system: [{ type: "text", text: SYSTEM_PROMPT, cache_control: { type: "ephemeral" } }],
      tools: apiTools,
      messages,
      thinking: { type: "adaptive" },
      output_config: { effort: CONTEXT_EFFORT[a.toolCtx.context] },
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
    };
    let msg: B.BetaMessage;
    try {
      msg = await a.port.run(params, (t) => {
        text += t;
        a.emit({ type: "text", text: t });
      });
      retries = 0;
    } catch (err) {
      // API errors go to the caller; an unparseable tool input or a dropped stream is retried twice
      if (err instanceof Anthropic.APIError || retries++ >= 2) throw err;
      continue;
    }

    messages.push({ role: "assistant", content: msg.content as B.BetaContentBlockParam[] });
    out.push({ role: "assistant", content: msg.content, model: msg.model, usage: msg.usage });

    if (msg.stop_reason === "refusal") {
      outcome = "refusal";
      break;
    }
    if (msg.stop_reason === "pause_turn") continue;

    const uses = msg.content.filter((b): b is B.BetaToolUseBlock => b.type === "tool_use");
    if (uses.length === 0) {
      if (msg.stop_reason === "max_tokens") outcome = "truncated";
      break;
    }

    const results: B.BetaToolResultBlockParam[] = await Promise.all(
      uses.map(async (u): Promise<B.BetaToolResultBlockParam> => {
        const fail = async (error: string, reason: string | null, allowed: boolean) => {
          await a.logToolCall({
            tool: u.name,
            input: u.input,
            allowed,
            denial_reason: reason,
            result_summary: { error },
            duration_ms: null,
          });
          a.emit({ type: "tool", name: u.name, status: allowed ? "error" : "denied" });
          return { type: "tool_result" as const, tool_use_id: u.id, is_error: true, content: asText({ error }) };
        };
        // A tool input cut off at max_tokens may parse as a valid partial object: never run it
        if (msg.stop_reason === "max_tokens") return fail("input_truncated", null, true);
        const decision = decide(a.tools, u.name, a.toolCtx);
        if (!decision.allowed) return fail(`not_allowed:${decision.reason}`, decision.reason, false);
        if (++toolCalls > MAX_TOOL_CALLS_PER_TURN) {
          outcome = "tool_limit";
          return fail("tool_call_limit_reached", "tool_call_limit", false);
        }
        const tool = a.tools.find((t) => t.name === u.name)!;
        const parsed = tool.input.safeParse(u.input);
        if (!parsed.success) return fail("invalid_input", null, true);

        a.emit({ type: "tool", name: u.name, status: "running" });
        const started = Date.now();
        try {
          const r = await tool.handler(parsed.data, a.toolCtx);
          await a.logToolCall({
            tool: u.name,
            input: parsed.data,
            allowed: true,
            denial_reason: null,
            result_summary: r.summary,
            duration_ms: Date.now() - started,
          });
          a.emit({ type: "tool", name: u.name, status: "done" });
          return { type: "tool_result", tool_use_id: u.id, content: a.redact(asText(r.data)) };
        } catch {
          return fail("tool_failed", null, true);
        }
      }),
    );
    messages.push({ role: "user", content: results });
    out.push({ role: "user", content: results });
    if (msg.stop_reason === "max_tokens") {
      outcome = "truncated";
      break;
    }
    // tool calls beyond the limit return errors, so the model answers with what it has;
    // the iteration cap stops a model that keeps calling anyway
    if (++iterations >= MAX_TOOL_CALLS_PER_TURN + 3) {
      outcome = "tool_limit";
      break;
    }
  }
  return { messages: out, text, outcome };
}
