"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useFormatter, useTranslations } from "next-intl";
import { BookOpen, Loader2, MessageSquarePlus, Send, Trash2 } from "lucide-react";
import { Button, ButtonLink } from "@/components/ui/button";
import { Alert } from "@/components/ui/display";
import { Textarea } from "@/components/ui/form-controls";
import { cn } from "@/lib/utils";
import { ASSISTANT_CONTEXTS, isEnabledContext, type AssistantContext, type AssistantEvent } from "../domain/contexts";
import type { ChatItem } from "../domain/stored";
import { deleteConversation } from "../server/actions";
import { MessageText } from "./message-text";

type ConversationRow = { id: string; title: string | null; context: string; updated_at: string };
type Assistant = Extract<ChatItem, { kind: "assistant" }> & { streaming?: boolean; error?: string; notice?: number };

const EXAMPLES: Partial<Record<AssistantContext, number>> = { coach: 3, research: 3 };

export function AssistantChat({
  conversationId: initialId,
  initialItems,
  initialContext,
  conversations,
}: {
  conversationId: string | null;
  initialItems: ChatItem[];
  initialContext: AssistantContext;
  conversations: ConversationRow[];
}) {
  const t = useTranslations("assistant");
  const tErr = useTranslations("errors");
  const format = useFormatter();
  const router = useRouter();
  const [conversationId, setConversationId] = useState(initialId);
  const [items, setItems] = useState<(ChatItem | Assistant)[]>(initialItems);
  const [context, setContext] = useState<AssistantContext>(initialContext);
  const [sentContext, setSentContext] = useState<AssistantContext | null>(initialItems.length ? initialContext : null);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [running, setRunning] = useState<string | null>(null);
  const [, startDelete] = useTransition();
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    endRef.current?.scrollIntoView({ block: "end" });
  }, [items.length]);

  const updateLast = (fn: (a: Assistant) => Assistant) =>
    setItems((xs) => {
      const i = xs.length - 1;
      const last = xs[i];
      if (!last || last.kind !== "assistant") return xs;
      return [...xs.slice(0, i), fn(last as Assistant)];
    });

  async function send(text: string) {
    const message = text.trim();
    if (!message || busy) return;
    setBusy(true);
    setInput("");
    const switched = sentContext !== null && sentContext !== context;
    setItems((xs) => [
      ...xs,
      ...(switched ? [{ kind: "context" as const, context }] : []),
      { kind: "user" as const, text: message },
      { kind: "assistant" as const, text: "", citations: [], tools: [], streaming: true },
    ]);
    setSentContext(context);
    try {
      const res = await fetch("/api/assistant", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ conversationId, context, message }),
      });
      if (!res.ok || !res.body) {
        const key = ((await res.json().catch(() => ({}))) as { error?: string }).error ?? "unexpected";
        updateLast((a) => ({ ...a, streaming: false, error: key }));
        return;
      }
      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";
      for (;;) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split("\n");
        buffer = lines.pop() ?? "";
        for (const line of lines) {
          if (!line.trim()) continue;
          const e = JSON.parse(line) as AssistantEvent;
          if (e.type === "conversation" && e.id !== conversationId) {
            setConversationId(e.id);
            window.history.replaceState(null, "", `/assistant?c=${e.id}`);
          } else if (e.type === "text") updateLast((a) => ({ ...a, text: a.text + e.text }));
          else if (e.type === "tool") {
            setRunning(e.status === "running" ? e.name : null);
            if (e.status === "done") updateLast((a) => (a.tools.includes(e.name) ? a : { ...a, tools: [...a.tools, e.name] }));
          } else if (e.type === "citations") updateLast((a) => ({ ...a, citations: e.items }));
          else if (e.type === "notice") updateLast((a) => ({ ...a, notice: e.count }));
          else if (e.type === "error") updateLast((a) => ({ ...a, error: e.key }));
        }
      }
    } catch {
      updateLast((a) => ({ ...a, error: "unexpected" }));
    } finally {
      updateLast((a) => ({ ...a, streaming: false }));
      setRunning(null);
      setBusy(false);
      router.refresh();
    }
  }

  const errorText = (key: string) => (t.has(`error.${key}`) ? t(`error.${key}` as "error.unexpected") : tErr("unexpected"));

  return (
    <div className="grid gap-4 lg:grid-cols-[16rem_1fr]">
      {/* Conversations */}
      <aside className="hidden flex-col gap-2 lg:flex">
        <ButtonLink href="/assistant" variant="secondary" size="sm" className="justify-start">
          <MessageSquarePlus aria-hidden /> {t("newConversation")}
        </ButtonLink>
        <ButtonLink href="/assistant/library" variant="ghost" size="sm" className="justify-start">
          <BookOpen aria-hidden /> {t("library.title")}
        </ButtonLink>
        <p className="text-muted-foreground mt-2 text-xs font-medium">{t("history")}</p>
        <ul className="flex flex-col gap-0.5">
          {conversations.map((c) => (
            <li key={c.id} className="group flex items-center gap-1">
              <Link
                href={`/assistant?c=${c.id}`}
                className={cn(
                  "hover:bg-surface min-w-0 flex-1 truncate rounded px-2 py-1.5 text-sm",
                  c.id === conversationId && "bg-surface font-medium",
                )}
                title={c.title ?? ""}
              >
                {c.title || t("untitled")}
                <span className="text-muted-foreground block text-[11px]">
                  {t(`context.${c.context}` as "context.coach")} ·{" "}
                  {format.dateTime(new Date(c.updated_at), { day: "numeric", month: "short" })}
                </span>
              </Link>
              <button
                type="button"
                aria-label={t("deleteConversation")}
                className="text-muted-foreground hover:text-danger invisible rounded p-1 group-hover:visible focus:visible"
                onClick={() => {
                  if (!window.confirm(t("deleteConfirm"))) return;
                  startDelete(async () => {
                    await deleteConversation(c.id);
                    if (c.id === conversationId) router.push("/assistant");
                    else router.refresh();
                  });
                }}
              >
                <Trash2 className="size-3.5" />
              </button>
            </li>
          ))}
        </ul>
      </aside>

      {/* Conversation */}
      <section className="flex min-w-0 flex-col gap-3">
        <div
          role="radiogroup"
          aria-label={t("contextLabel")}
          className="border-border flex [scrollbar-width:none] gap-1 overflow-x-auto rounded-md border p-1"
        >
          {ASSISTANT_CONTEXTS.map((c) => {
            const enabled = isEnabledContext(c);
            return (
              <button
                key={c}
                type="button"
                role="radio"
                aria-checked={context === c}
                disabled={!enabled || busy}
                title={enabled ? t(`contextHint.${c}` as "contextHint.coach") : t("contextLater")}
                onClick={() => setContext(c)}
                className={cn(
                  "rounded px-3 py-1.5 text-xs whitespace-nowrap disabled:cursor-not-allowed",
                  context === c ? "bg-primary text-primary-foreground font-medium" : "hover:bg-surface",
                  !enabled && "text-muted-foreground opacity-60",
                )}
              >
                {t(`context.${c}` as "context.coach")}
              </button>
            );
          })}
        </div>
        <p className="text-muted-foreground -mt-1 text-xs">{t(`contextHint.${context}` as "contextHint.coach")}</p>

        <div className="flex min-h-[40vh] flex-col gap-4">
          {items.length === 0 ? (
            <div className="flex flex-col gap-2 py-6">
              <p className="text-sm font-medium">{t("examplesTitle")}</p>
              {Array.from({ length: EXAMPLES[context] ?? 0 }, (_, i) => {
                const q = t(`examples.${context}.${i}` as "examples.coach.0");
                return (
                  <button
                    key={i}
                    type="button"
                    className="border-border hover:bg-surface rounded-md border px-3 py-2 text-left text-sm"
                    onClick={() => void send(q)}
                  >
                    {q}
                  </button>
                );
              })}
            </div>
          ) : null}
          {items.map((it, i) =>
            it.kind === "context" ? (
              <p key={i} className="text-muted-foreground text-center text-xs">
                — {t("switchedTo", { context: t(`context.${it.context}` as "context.coach") })} —
              </p>
            ) : it.kind === "user" ? (
              <div key={i} className="bg-primary/10 ml-auto max-w-[85%] rounded-lg px-3 py-2 text-sm whitespace-pre-wrap">
                {it.text}
              </div>
            ) : (
              <AssistantMessage
                key={i}
                item={it as Assistant}
                running={i === items.length - 1 ? running : null}
                errorText={errorText}
              />
            ),
          )}
          <div ref={endRef} />
        </div>

        <form
          className="bg-background sticky bottom-20 flex flex-col gap-2 lg:bottom-2"
          onSubmit={(e) => {
            e.preventDefault();
            void send(input);
          }}
        >
          <div className="flex items-end gap-2">
            <Textarea
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault();
                  void send(input);
                }
              }}
              rows={2}
              maxLength={8000}
              placeholder={t("placeholder")}
              aria-label={t("placeholder")}
              className="min-h-12 flex-1"
            />
            <Button type="submit" disabled={busy || !input.trim()} aria-label={t("send")}>
              {busy ? <Loader2 className="animate-spin" aria-hidden /> : <Send aria-hidden />}
            </Button>
          </div>
          <p className="text-muted-foreground text-[11px]">{t("disclaimer")}</p>
        </form>
      </section>
    </div>
  );
}

function AssistantMessage({
  item,
  running,
  errorText,
}: {
  item: Assistant;
  running: string | null;
  errorText: (k: string) => string;
}) {
  const t = useTranslations("assistant");
  const verified = item.citations.filter((c) => c.status === "verified");
  return (
    <article className="flex flex-col gap-2">
      {item.notice ? <p className="text-muted-foreground text-xs">{t("namesRedacted", { count: item.notice })}</p> : null}
      {item.tools.length || running ? (
        <p className="text-muted-foreground flex flex-wrap items-center gap-1.5 text-[11px]">
          {t("dataUsed")}:
          {item.tools.map((n) => (
            <span key={n} className="border-border rounded-full border px-2 py-0.5">
              {t.has(`tool.${n}`) ? t(`tool.${n}` as "tool.search_knowledge_base") : n}
            </span>
          ))}
          {running ? (
            <span className="text-primary inline-flex items-center gap-1">
              <Loader2 className="size-3 animate-spin" aria-hidden />
              {t.has(`tool.${running}`) ? t(`tool.${running}` as "tool.search_knowledge_base") : running}
            </span>
          ) : null}
        </p>
      ) : null}
      {item.text ? (
        <MessageText text={item.text} citations={item.citations} pending={Boolean(item.streaming)} />
      ) : item.streaming && !running ? (
        <p className="text-muted-foreground flex items-center gap-2 text-sm">
          <Loader2 className="size-4 animate-spin" aria-hidden /> {t("thinking")}
        </p>
      ) : null}
      {verified.length ? (
        <ol className="border-border mt-1 flex flex-col gap-1.5 border-t pt-2 text-xs">
          {verified.map((c, i) => (
            <li key={`${c.kind}-${c.key}`} id={`ref-${c.kind}-${c.key}`} className="flex gap-2">
              <span className="text-primary font-medium">{i + 1}.</span>
              <span>
                {c.kind === "note" ? (
                  <>
                    <span className="bg-warning/15 text-warning mr-1 rounded px-1">{t("coachingNote")}</span>
                    {c.title}
                  </>
                ) : (
                  (c.apa ?? c.title)
                )}
                {c.url ? (
                  <a href={c.url} target="_blank" rel="noopener noreferrer" className="text-primary ml-1 hover:underline">
                    ↗
                  </a>
                ) : null}
              </span>
            </li>
          ))}
        </ol>
      ) : null}
      {item.error ? <Alert tone={item.error === "refusal" ? "warning" : "danger"}>{errorText(item.error)}</Alert> : null}
    </article>
  );
}
