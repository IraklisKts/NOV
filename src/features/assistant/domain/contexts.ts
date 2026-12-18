/** Working contexts of the one assistant (docs/ai/AI_PRODUCT_REQUIREMENTS.md §1). */
export const ASSISTANT_CONTEXTS = ["coach", "athlete", "planner", "sleep", "match", "research", "phd"] as const;
export type AssistantContext = (typeof ASSISTANT_CONTEXTS)[number];

/**
 * Contexts available in the current phase. Phase A: no athlete data, so only the
 * knowledge-based contexts are on (docs/ai/AI_IMPLEMENTATION_ROADMAP.md).
 */
export const ENABLED_CONTEXTS: readonly AssistantContext[] = ["coach", "research"];

export const isEnabledContext = (c: string): c is AssistantContext => (ENABLED_CONTEXTS as readonly string[]).includes(c);

/** Effort per context (docs/ai/AI_ARCHITECTURE.md §2). */
export const CONTEXT_EFFORT: Record<AssistantContext, "low" | "medium" | "high"> = {
  coach: "medium",
  match: "medium",
  athlete: "high",
  planner: "high",
  sleep: "high",
  research: "high",
  phd: "high",
};

/** Events streamed from /api/assistant to the browser (newline-delimited JSON). */
export type AssistantEvent =
  | { type: "conversation"; id: string }
  | { type: "notice"; key: "namesRedacted"; count: number }
  | { type: "text"; text: string }
  | { type: "tool"; name: string; status: "running" | "done" | "denied" | "error" }
  | { type: "citations"; items: ResolvedCitation[] }
  | { type: "done" }
  | { type: "error"; key: string };

export type ResolvedCitation = {
  kind: "doi" | "kb" | "note";
  key: string;
  status: "verified" | "unverified";
  title?: string;
  short?: string;
  apa?: string;
  url?: string | null;
  sourceId?: string;
};
