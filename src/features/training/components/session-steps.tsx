"use client";

import { useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { useSearchParams } from "next/navigation";
import { useTranslations } from "next-intl";
import { cn } from "@/lib/utils";
import { isSessionStep, type SessionStep } from "../domain/session-flow";

/** Opens another step of the session page without reloading it. */
export function goToStep(step: SessionStep) {
  const url = new URL(window.location.href);
  url.searchParams.set("step", step);
  url.hash = "";
  window.history.replaceState(null, "", url);
}

type Step = {
  id: SessionStep;
  label: string;
  /** one short fact under the name: "105′", "18/24", "680 μ." */
  status?: string;
  tone?: "done" | "todo";
  panel: ReactNode;
};

/**
 * The session page in steps, in the order they happen: plan, attendance,
 * swimming, finish. Every step stays mounted, so switching is instant and
 * unsaved changes in one step survive a look at another.
 */
export function SessionSteps({ steps, initial }: { steps: Step[]; initial: SessionStep }) {
  const t = useTranslations("training.steps");
  const asked = useSearchParams().get("step");
  // Kept from the first render: the page must not change step by itself when the session ends
  const [first] = useState(initial);
  const wanted = isSessionStep(asked) ? asked : first;
  const active = steps.some((s) => s.id === wanted) ? wanted : steps[0].id;
  const top = useRef<HTMLDivElement>(null);
  const tabs = useRef<Partial<Record<SessionStep, HTMLButtonElement | null>>>({});

  const open = (step: SessionStep) => {
    goToStep(step);
    // From far down one step, start the next one from its beginning
    if (top.current && top.current.getBoundingClientRect().top < 0) top.current.scrollIntoView({ block: "start" });
  };
  const onKeyDown = (e: KeyboardEvent) => {
    const move = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
    if (!move) return;
    e.preventDefault();
    const next = steps[(steps.findIndex((s) => s.id === active) + move + steps.length) % steps.length].id;
    open(next);
    tabs.current[next]?.focus();
  };

  return (
    <>
      <div ref={top} className="scroll-mt-14 lg:scroll-mt-0" />
      <div className="bg-background sticky top-14 z-20 -mx-4 mb-4 px-4 py-2 sm:-mx-6 sm:px-6 lg:top-0 print:hidden">
        <div
          role="tablist"
          aria-label={t("label")}
          onKeyDown={onKeyDown}
          className="border-border bg-surface grid auto-cols-fr grid-flow-col gap-1 rounded-lg border p-1"
        >
          {steps.map((s) => {
            const on = s.id === active;
            return (
              <button
                key={s.id}
                ref={(el) => {
                  tabs.current[s.id] = el;
                }}
                type="button"
                role="tab"
                id={`step-${s.id}`}
                aria-selected={on}
                aria-controls={`panel-${s.id}`}
                tabIndex={on ? 0 : -1}
                onClick={() => open(s.id)}
                className={cn(
                  "flex min-h-12 min-w-0 flex-col items-center justify-center rounded-md px-0.5 text-[13px] leading-tight sm:text-sm",
                  on ? "bg-primary text-primary-foreground font-medium" : "hover:bg-background",
                )}
              >
                <span>{s.label}</span>
                {s.status ? (
                  <span
                    className={cn(
                      "tabular text-[11px] font-normal",
                      on
                        ? "opacity-80"
                        : s.tone === "todo"
                          ? "text-warning"
                          : s.tone === "done"
                            ? "text-success"
                            : "text-muted-foreground",
                    )}
                  >
                    {s.status}
                  </span>
                ) : null}
              </button>
            );
          })}
        </div>
      </div>
      {steps.map((s) => (
        <div key={s.id} role="tabpanel" id={`panel-${s.id}`} aria-labelledby={`step-${s.id}`} hidden={s.id !== active}>
          {s.panel}
        </div>
      ))}
    </>
  );
}
