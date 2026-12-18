import { describe, expect, it, vi } from "vitest";
import { z } from "zod";

vi.mock("server-only", () => ({}));

const { runTurn, MAX_TOOL_CALLS_PER_TURN } = await import("./orchestrator");
const { defineTool } = await import("../tools/registry");

type Msg = Awaited<ReturnType<Parameters<typeof runTurn>[0]["port"]["run"]>>;

/** A fake model that replays scripted responses and records what it was sent. */
function scripted(responses: Partial<Msg>[]) {
  const calls: unknown[] = [];
  let i = 0;
  return {
    calls,
    port: {
      async run(params: unknown, onText: (t: string) => void) {
        calls.push(structuredClone(params));
        const r = responses[Math.min(i++, responses.length - 1)]!;
        for (const b of r.content ?? []) if (b.type === "text") onText(b.text);
        return { model: "claude-opus-5-5", usage: { input_tokens: 1, output_tokens: 1 }, ...r } as Msg;
      },
    },
  };
}
const toolUse = (id: string, name: string, input: unknown) => ({ type: "tool_use" as const, id, name, input });
const text = (t: string) => ({ type: "text" as const, text: t, citations: null });

const echo = defineTool({
  name: "echo_team",
  description: "test",
  input: z.object({ q: z.string() }).strict(),
  contexts: ["coach"],
  handler: async (input) => ({ data: { said: `${input.q} Ελένη` }, summary: { ok: true } }),
});
const researchOnly = defineTool({
  name: "research_only",
  description: "test",
  input: z.object({}).strict(),
  contexts: ["research"],
  handler: async () => ({ data: {}, summary: {} }),
});

function args(port: ReturnType<typeof scripted>["port"], context: "coach" | "research" = "coach") {
  const log: unknown[] = [];
  const events: unknown[] = [];
  return {
    log,
    events,
    a: {
      port,
      tools: [echo, researchOnly],
      toolCtx: { supabase: {} as never, organizationId: "o", userId: "u", teamSeasonId: "t", context },
      history: [],
      incoming: [{ role: "user" as const, content: [{ type: "text" as const, text: "hi" }] }],
      emit: (e: unknown) => events.push(e),
      redact: (s: string) => s.replaceAll("Ελένη", "[αθλήτρια]"),
      logToolCall: async (row: unknown) => {
        log.push(row);
      },
    },
  };
}

describe("runTurn", () => {
  it("runs allowed tools, redacts their output, logs them and returns the final answer", async () => {
    const m = scripted([
      { stop_reason: "tool_use", content: [toolUse("t1", "echo_team", { q: "x" })] },
      { stop_reason: "end_turn", content: [text("Done [doi:10.1000/x]")] },
    ]);
    const { a, log, events } = args(m.port);
    const r = await runTurn(a);
    expect(r.outcome).toBe("ok");
    expect(r.text).toBe("Done [doi:10.1000/x]");
    expect(r.messages.map((x) => x.role)).toEqual(["user", "assistant", "user", "assistant"]);
    const toolResult = (r.messages[2]!.content[0] as { content: string }).content;
    expect(toolResult).toContain("[αθλήτρια]");
    expect(toolResult).not.toContain("Ελένη");
    expect(log).toEqual([expect.objectContaining({ tool: "echo_team", allowed: true })]);
    expect(events).toContainEqual({ type: "tool", name: "echo_team", status: "done" });
    // the system prompt is the cached prefix and tools are strict
    const first = m.calls[0] as { system: { cache_control: unknown }[]; tools: { strict: boolean }[] };
    expect(first.system[0]!.cache_control).toEqual({ type: "ephemeral" });
    expect(first.tools.every((t) => t.strict)).toBe(true);
  });

  it("refuses tools that the context does not allow, unknown tools and invalid input", async () => {
    const m = scripted([
      {
        stop_reason: "tool_use",
        content: [toolUse("a", "research_only", {}), toolUse("b", "nope", {}), toolUse("c", "echo_team", { q: 5 })],
      },
      { stop_reason: "end_turn", content: [text("ok")] },
    ]);
    const { a, log } = args(m.port, "coach");
    const r = await runTurn(a);
    const results = r.messages[2]!.content as { is_error?: boolean; content: string }[];
    expect(results.every((x) => x.is_error)).toBe(true);
    expect(results[0]!.content).toContain("not_allowed:context");
    expect(results[1]!.content).toContain("not_allowed:unknown_tool");
    expect(results[2]!.content).toContain("invalid_input");
    expect(log).toEqual([
      expect.objectContaining({ tool: "research_only", allowed: false, denial_reason: "context" }),
      expect.objectContaining({ tool: "nope", allowed: false }),
      expect.objectContaining({ tool: "echo_team", allowed: true, result_summary: { error: "invalid_input" } }),
    ]);
  });

  it("stops on a refusal without running tools", async () => {
    const m = scripted([{ stop_reason: "refusal", content: [toolUse("t1", "echo_team", { q: "x" })] }]);
    const { a, log } = args(m.port);
    const r = await runTurn(a);
    expect(r.outcome).toBe("refusal");
    expect(log).toHaveLength(0);
  });

  it("never runs a tool whose input was cut off at max_tokens", async () => {
    const m = scripted([{ stop_reason: "max_tokens", content: [toolUse("t1", "echo_team", { q: "x" })] }]);
    const { a } = args(m.port);
    const r = await runTurn(a);
    expect(r.outcome).toBe("truncated");
    expect((r.messages.at(-1)!.content[0] as { content: string }).content).toContain("input_truncated");
  });

  it("caps tool calls per turn and ends a model that keeps calling", async () => {
    const m = scripted([{ stop_reason: "tool_use", content: [toolUse("t", "echo_team", { q: "x" })] }]);
    const { a, log } = args(m.port);
    const r = await runTurn(a);
    expect(r.outcome).toBe("tool_limit");
    expect(log.filter((x) => (x as { allowed: boolean }).allowed)).toHaveLength(MAX_TOOL_CALLS_PER_TURN);
  });
});
