/**
 * Conversation messages as stored in `ai_messages` and as shown in the UI.
 * Stored content is the API's content blocks; the UI shows only text from user
 * and assistant messages (thinking, tool calls and tool results stay hidden).
 */
import type { ResolvedCitation } from "./contexts";

export type MessageParam = { role: "user" | "assistant" | "system"; content: unknown[] };

export type ChatItem =
  | { kind: "user"; text: string }
  | { kind: "assistant"; text: string; citations: ResolvedCitation[]; tools: string[] }
  | { kind: "context"; context: string };

type Block = { type?: string; text?: string; name?: string; content?: unknown };

/** Rebuilds what the user saw from stored messages. */
export function toChatItems(rows: { role: string; content: unknown[]; meta?: unknown }[]): ChatItem[] {
  const items: ChatItem[] = [];
  let current: Extract<ChatItem, { kind: "assistant" }> | null = null;
  for (const r of rows) {
    const blocks = (Array.isArray(r.content) ? r.content : []) as Block[];
    if (r.role === "system") {
      const ctx = (r.meta as { context?: string } | null)?.context;
      if (ctx) items.push({ kind: "context", context: ctx });
      continue;
    }
    if (r.role === "user") {
      const texts = blocks.filter((b) => b.type === "text").map((b) => b.text ?? "");
      if (texts.length) {
        current = null;
        items.push({ kind: "user", text: texts.join("\n") });
      }
      continue;
    }
    if (!current) {
      current = { kind: "assistant", text: "", citations: [], tools: [] };
      items.push(current);
    }
    for (const b of blocks) {
      if (b.type === "text") current.text += b.text ?? "";
      if (b.type === "tool_use" && b.name && !current.tools.includes(b.name)) current.tools.push(b.name);
    }
    const cites = (r.meta as { citations?: ResolvedCitation[] } | null)?.citations;
    if (cites) current.citations = cites;
  }
  return items;
}

/** Stored rows → API messages (system messages keep their text content). */
export function toApiMessages(rows: { role: string; content: unknown[] }[]): MessageParam[] {
  return rows.map((r) => ({ role: r.role as MessageParam["role"], content: r.content }));
}
