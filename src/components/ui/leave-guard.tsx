"use client";

import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { Button } from "./button";

const GUARD_KEY = "__novLeaveGuard";

/**
 * Asks before unsaved work is lost. While `when` is true:
 * - clicking an in-app link or pressing the browser's Back button opens a dialog
 *   (save and leave / leave without saving / stay);
 * - closing or reloading the tab shows the browser's own warning.
 * Render the returned node somewhere in the component.
 */
export function useLeaveGuard({ when, onSave }: { when: boolean; onSave?: () => Promise<boolean> }): ReactNode {
  const router = useRouter();
  const whenRef = useRef(when);
  const bypassRef = useRef(false);
  const [leave, setLeave] = useState<(() => void) | null>(null);
  useEffect(() => {
    whenRef.current = when;
  }, [when]);

  // Tab close / reload / typed URL.
  useEffect(() => {
    if (!when) return;
    const handler = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", handler);
    return () => window.removeEventListener("beforeunload", handler);
  }, [when]);

  // Back button: keep a duplicate history entry on top, so "Back" lands on the
  // same page and can be intercepted before the router sees it.
  useEffect(() => {
    if (!when) return;
    if (!history.state?.[GUARD_KEY]) history.pushState({ ...history.state, [GUARD_KEY]: true }, "", location.href);
    const onPop = (e: PopStateEvent) => {
      if (bypassRef.current || !whenRef.current) return;
      e.stopImmediatePropagation();
      history.pushState({ ...history.state, [GUARD_KEY]: true }, "", location.href);
      setLeave(() => () => {
        bypassRef.current = true;
        history.go(-2);
      });
    };
    window.addEventListener("popstate", onPop, { capture: true });
    return () => window.removeEventListener("popstate", onPop, { capture: true });
  }, [when]);

  // In-app links (runs before Next's <Link> handler).
  useEffect(() => {
    if (!when) return;
    const onClick = (e: MouseEvent) => {
      if (!whenRef.current || e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const a = (e.target as Element | null)?.closest?.("a[href]") as HTMLAnchorElement | null;
      if (!a || (a.target && a.target !== "_self") || a.hasAttribute("download")) return;
      const url = new URL(a.href, location.href);
      if (url.origin !== location.origin) return;
      if (url.pathname === location.pathname && url.search === location.search) return;
      e.preventDefault();
      e.stopPropagation();
      setLeave(() => () => router.push(url.pathname + url.search + url.hash));
    };
    document.addEventListener("click", onClick, { capture: true });
    return () => document.removeEventListener("click", onClick, { capture: true });
  }, [when, router]);

  const t = useTranslations("leaveGuard");
  const [saving, setSaving] = useState(false);
  const [failed, setFailed] = useState(false);
  const close = useCallback(() => {
    setLeave(null);
    setFailed(false);
  }, []);
  useEffect(() => {
    if (!leave) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && close();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [leave, close]);

  if (!leave) return null;
  const go = () => {
    whenRef.current = false;
    const fn = leave;
    setLeave(null);
    fn();
  };
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 print:hidden" onClick={close}>
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="leave-guard-title"
        className="bg-background border-border w-full max-w-md rounded-lg border p-5 shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <h2 id="leave-guard-title" className="text-base font-semibold">
          {t("title")}
        </h2>
        <p className="text-muted-foreground mt-2 text-sm">{t("body")}</p>
        {failed ? <p className="text-danger mt-2 text-sm">{t("saveFailed")}</p> : null}
        <div className="mt-5 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button variant="ghost" onClick={close} autoFocus>
            {t("stay")}
          </Button>
          <Button variant="secondary" onClick={go}>
            {t("discard")}
          </Button>
          {onSave ? (
            <Button
              disabled={saving}
              onClick={async () => {
                setSaving(true);
                const ok = await onSave().catch(() => false);
                setSaving(false);
                if (ok) go();
                else setFailed(true);
              }}
            >
              {saving ? t("saving") : t("saveAndLeave")}
            </Button>
          ) : null}
        </div>
      </div>
    </div>
  );
}
