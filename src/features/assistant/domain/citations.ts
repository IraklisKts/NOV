/**
 * Citation markers the agent writes in its answers and the server-side citation gate.
 *
 *   [doi:10.1234/abc]   a published source (must be verified in this conversation or in the library)
 *   [kb:<uuid>]         a library source
 *   [note:<uuid>]       a coaching note
 *
 * Anything else that looks like a reference is not trusted.
 */
import { normalizeDoi } from "./literature";

export type CitationMarker =
  | { kind: "doi"; key: string; raw: string }
  | { kind: "kb"; key: string; raw: string }
  | { kind: "note"; key: string; raw: string };

const UUID = "[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}";
const MARKER = new RegExp(`\\[(doi):(10\\.\\d{4,9}/[^\\s\\]]+)\\]|\\[(kb|note):(${UUID})\\]`, "gi");

export function extractCitations(text: string): CitationMarker[] {
  const seen = new Set<string>();
  const out: CitationMarker[] = [];
  for (const m of text.matchAll(MARKER)) {
    const kind = (m[1] ?? m[3])!.toLowerCase() as CitationMarker["kind"];
    const key = kind === "doi" ? normalizeDoi(m[2]!) : m[4]!.toLowerCase();
    if (!key || seen.has(`${kind}:${key}`)) continue;
    seen.add(`${kind}:${key}`);
    out.push({ kind, key, raw: m[0] } as CitationMarker);
  }
  return out;
}

/** Splits text into plain parts and citation markers, for rendering. */
export function splitCitations(text: string): ({ text: string } | { cite: CitationMarker })[] {
  const parts: ({ text: string } | { cite: CitationMarker })[] = [];
  let last = 0;
  for (const m of text.matchAll(MARKER)) {
    const kind = (m[1] ?? m[3])!.toLowerCase() as CitationMarker["kind"];
    const key = kind === "doi" ? normalizeDoi(m[2]!) : m[4]!.toLowerCase();
    if (!key) continue;
    if (m.index! > last) parts.push({ text: text.slice(last, m.index) });
    parts.push({ cite: { kind, key, raw: m[0] } as CitationMarker });
    last = m.index! + m[0].length;
  }
  if (last < text.length) parts.push({ text: text.slice(last) });
  return parts;
}
