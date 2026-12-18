"use client";

import { Fragment, type ReactNode } from "react";
import { useTranslations } from "next-intl";
import { cn } from "@/lib/utils";
import { splitCitations, type CitationMarker } from "../domain/citations";
import type { ResolvedCitation } from "../domain/contexts";

/**
 * Renders the assistant's text: a small, safe subset of Markdown (headings, lists,
 * bold, italics; no HTML, no links from the model) with citation markers turned
 * into numbered chips that point to the verified references below the answer.
 */
export function MessageText({
  text,
  citations,
  pending,
}: {
  text: string;
  citations: ResolvedCitation[];
  /** citations not resolved yet (answer still streaming) */
  pending: boolean;
}) {
  const t = useTranslations("assistant");
  const numbered = citations.filter((c) => c.status === "verified");
  const numberOf = (m: CitationMarker) => numbered.findIndex((c) => c.kind === m.kind && c.key === m.key) + 1;

  const inline = (s: string, key: string): ReactNode[] =>
    splitCitations(s).map((part, i) => {
      if ("text" in part) return <Fragment key={`${key}-${i}`}>{emphasis(part.text)}</Fragment>;
      const c = citations.find((x) => x.kind === part.cite.kind && x.key === part.cite.key);
      if (!c) {
        return (
          <span
            key={`${key}-${i}`}
            className="text-muted-foreground text-xs"
            title={pending ? t("citationPending") : t("citationRemoved")}
          >
            {pending ? " […]" : ` [${t("citationRemoved")}]`}
          </span>
        );
      }
      if (c.status === "unverified")
        return (
          <span key={`${key}-${i}`} className="text-danger text-xs" title={part.cite.raw}>
            {` [${t("citationRemoved")}]`}
          </span>
        );
      const n = numberOf(part.cite);
      return (
        <a
          key={`${key}-${i}`}
          href={`#ref-${c.kind}-${c.key}`}
          title={c.title}
          className="bg-primary/10 text-primary hover:bg-primary/20 mx-0.5 inline-block rounded px-1 align-baseline text-[11px] font-medium no-underline"
        >
          {n || "•"}
        </a>
      );
    });

  const blocks: ReactNode[] = [];
  let list: { ordered: boolean; items: ReactNode[] } | null = null;
  const flush = () => {
    if (!list) return;
    const L = list.ordered ? "ol" : "ul";
    blocks.push(
      <L key={`l${blocks.length}`} className={cn("my-1.5 ml-5 flex flex-col gap-1", list.ordered ? "list-decimal" : "list-disc")}>
        {list.items.map((it, i) => (
          <li key={i}>{it}</li>
        ))}
      </L>,
    );
    list = null;
  };

  text.split("\n").forEach((raw, i) => {
    const line = raw.trimEnd();
    const bullet = /^\s*(?:[-*•])\s+(.*)$/.exec(line);
    const ordered = /^\s*\d+[.)]\s+(.*)$/.exec(line);
    const heading = /^(#{1,4})\s+(.*)$/.exec(line);
    if (bullet || ordered) {
      const isOrdered = Boolean(ordered);
      if (list && list.ordered !== isOrdered) flush();
      list ??= { ordered: isOrdered, items: [] };
      list.items.push(inline((bullet ?? ordered)![1]!, `i${i}`));
      return;
    }
    flush();
    if (heading) {
      blocks.push(
        <p key={`h${i}`} className={cn("mt-3 mb-1 font-semibold", heading[1]!.length <= 2 ? "text-base" : "text-sm")}>
          {inline(heading[2]!, `h${i}`)}
        </p>,
      );
    } else if (/^\s*(-{3,}|_{3,})\s*$/.test(line)) {
      blocks.push(<hr key={`r${i}`} className="border-border my-3" />);
    } else if (line.trim()) {
      blocks.push(
        <p key={`p${i}`} className="my-1.5">
          {inline(line, `p${i}`)}
        </p>,
      );
    }
  });
  flush();
  return <div className="text-sm leading-relaxed">{blocks}</div>;
}

/** **bold** and *italic* only. */
function emphasis(s: string): ReactNode[] {
  const out: ReactNode[] = [];
  const re = /\*\*(.+?)\*\*|\*(\S(?:.*?\S)?)\*/g;
  let last = 0;
  for (const m of s.matchAll(re)) {
    if (m.index! > last) out.push(s.slice(last, m.index));
    out.push(m[1] ? <strong key={m.index}>{m[1]}</strong> : <em key={m.index}>{m[2]}</em>);
    last = m.index! + m[0].length;
  }
  if (last < s.length) out.push(s.slice(last));
  return out;
}
