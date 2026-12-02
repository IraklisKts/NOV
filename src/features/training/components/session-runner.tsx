"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { ChevronLeft, ChevronRight, Maximize2, Minimize2, Pause, Play, Plus, RotateCcw, Volume2, VolumeX, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export type RunBlock = {
  title: string;
  minutes: number;
  notes: string | null;
  drill: { name: string; objective: string | null; instructions: string[] } | null;
};

const mmss = (sec: number) => {
  const s = Math.max(0, Math.round(sec));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
};

/**
 * Poolside session mode: one block at a time with a big countdown, the next
 * block preview and an overall progress bar. Beeps 10 s before and at the end
 * of each block, keeps the screen awake (Wake Lock) and works full screen.
 * Purely client-side: nothing is saved.
 */
export function SessionRunner({ blocks, title, backHref }: { blocks: RunBlock[]; title: string; backHref: string }) {
  const t = useTranslations("run");
  const [index, setIndex] = useState(0);
  const [extra, setExtra] = useState<number[]>(() => blocks.map(() => 0)); // added seconds per block
  const [elapsed, setElapsed] = useState(0); // seconds into the current block
  const [running, setRunning] = useState(false);
  const [sound, setSound] = useState(true);
  const [fullscreen, setFullscreen] = useState(false);
  const wrapRef = useRef<HTMLDivElement>(null);
  const audioRef = useRef<AudioContext | null>(null);
  const warnedRef = useRef(-1);
  const endedRef = useRef(-1);

  const block = blocks[index];
  const duration = block ? block.minutes * 60 + extra[index] : 0;
  const remaining = duration - elapsed;
  const totalPlanned = blocks.reduce((a, b, i) => a + b.minutes * 60 + extra[i], 0);
  const done = blocks.slice(0, index).reduce((a, b, i) => a + b.minutes * 60 + extra[i], 0) + Math.min(elapsed, duration);

  const beep = useCallback(
    (freq: number, ms: number, times = 1) => {
      if (!sound) return;
      try {
        const ctx = (audioRef.current ??= new AudioContext());
        for (let k = 0; k < times; k++) {
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          osc.frequency.value = freq;
          osc.connect(gain);
          gain.connect(ctx.destination);
          const at = ctx.currentTime + k * (ms / 1000 + 0.12);
          gain.gain.setValueAtTime(0.25, at);
          gain.gain.exponentialRampToValueAtTime(0.001, at + ms / 1000);
          osc.start(at);
          osc.stop(at + ms / 1000);
        }
      } catch {
        // audio is a convenience; ignore failures (e.g. blocked autoplay)
      }
    },
    [sound],
  );

  // Clock
  useEffect(() => {
    if (!running) return;
    const id = window.setInterval(() => setElapsed((e) => e + 1), 1000);
    return () => window.clearInterval(id);
  }, [running]);

  // Signals (scheduled, not set synchronously in the effect body)
  useEffect(() => {
    if (!running || !block) return;
    if (remaining === 10 && warnedRef.current !== index) {
      warnedRef.current = index;
      beep(660, 180);
    }
    if (remaining <= 0 && endedRef.current !== index) {
      endedRef.current = index;
      beep(880, 300, 3);
      if (navigator.vibrate) navigator.vibrate([200, 100, 200]);
    }
  }, [remaining, running, index, block, beep]);

  // Keep the screen awake while running
  useEffect(() => {
    if (!running || !("wakeLock" in navigator)) return;
    let lock: WakeLockSentinel | null = null;
    navigator.wakeLock
      .request("screen")
      .then((l) => (lock = l))
      .catch(() => undefined);
    return () => void lock?.release().catch(() => undefined);
  }, [running]);

  useEffect(() => {
    const onChange = () => setFullscreen(document.fullscreenElement === wrapRef.current);
    document.addEventListener("fullscreenchange", onChange);
    return () => document.removeEventListener("fullscreenchange", onChange);
  }, []);

  const go = useCallback(
    (i: number) => {
      if (i < 0 || i >= blocks.length) return;
      setIndex(i);
      setElapsed(0);
      warnedRef.current = -1;
      endedRef.current = -1;
    },
    [blocks.length],
  );

  // Keyboard: space start/pause, arrows previous/next
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === " ") {
        e.preventDefault();
        setRunning((r) => !r);
      } else if (e.key === "ArrowRight") go(index + 1);
      else if (e.key === "ArrowLeft") go(index - 1);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [go, index]);

  if (!block) {
    return (
      <div className="flex flex-col items-start gap-4">
        <p className="text-muted-foreground">{t("noBlocks")}</p>
        <Link href={backHref} className="text-primary text-sm hover:underline">
          {t("back")}
        </Link>
      </div>
    );
  }

  const over = remaining < 0;
  const next = blocks[index + 1];
  const pct = duration ? Math.min(1, elapsed / duration) : 0;

  return (
    <div
      ref={wrapRef}
      className={cn("bg-background flex flex-col gap-4", fullscreen && "h-full overflow-auto p-6")}
      aria-live="off"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="text-muted-foreground text-xs">{title}</p>
          <p className="text-sm font-medium">
            {t("blockOf", { n: index + 1, total: blocks.length })} ·{" "}
            {t("elapsedTotal", { done: mmss(done), total: mmss(totalPlanned) })}
          </p>
        </div>
        <div className="flex gap-1">
          <Button
            variant="ghost"
            size="icon"
            aria-label={sound ? t("soundOff") : t("soundOn")}
            title={sound ? t("soundOff") : t("soundOn")}
            onClick={() => setSound(!sound)}
          >
            {sound ? <Volume2 /> : <VolumeX />}
          </Button>
          <Button
            variant="ghost"
            size="icon"
            aria-label={fullscreen ? t("exitFullscreen") : t("fullscreen")}
            title={fullscreen ? t("exitFullscreen") : t("fullscreen")}
            onClick={() =>
              document.fullscreenElement ? void document.exitFullscreen() : void wrapRef.current?.requestFullscreen?.()
            }
          >
            {fullscreen ? <Minimize2 /> : <Maximize2 />}
          </Button>
          <Link
            href={backHref}
            aria-label={t("close")}
            title={t("close")}
            className="hover:bg-surface flex size-10 items-center justify-center rounded-md"
          >
            <X className="size-4" />
          </Link>
        </div>
      </div>

      {/* overall progress */}
      <div className="bg-surface flex h-2 overflow-hidden rounded-full" aria-hidden>
        {blocks.map((b, i) => (
          <div
            key={i}
            className={cn(
              "border-background h-full border-r-2",
              i < index ? "bg-success" : i === index ? "bg-primary" : "bg-border",
            )}
            style={{ width: `${((b.minutes * 60 + extra[i]) / totalPlanned) * 100}%` }}
          />
        ))}
      </div>

      <section className="border-border flex flex-col items-center gap-3 rounded-xl border p-6 text-center">
        <h2 className="text-2xl font-bold sm:text-3xl">{block.title}</h2>
        {block.drill ? <p className="text-muted-foreground text-sm">{block.drill.name}</p> : null}
        <p
          role="timer"
          aria-label={t("remaining")}
          className={cn("tabular text-7xl font-bold sm:text-9xl", over ? "text-danger" : remaining <= 10 ? "text-warning" : "")}
        >
          {over ? `+${mmss(-remaining)}` : mmss(remaining)}
        </p>
        <div className="bg-surface h-3 w-full max-w-xl overflow-hidden rounded-full">
          <div className={cn("h-full transition-all", over ? "bg-danger" : "bg-primary")} style={{ width: `${pct * 100}%` }} />
        </div>
        <div className="flex flex-wrap items-center justify-center gap-2">
          <Button variant="outline" size="lg" aria-label={t("previous")} disabled={index === 0} onClick={() => go(index - 1)}>
            <ChevronLeft />
          </Button>
          <Button size="lg" className="min-w-40" onClick={() => setRunning(!running)} variant={running ? "secondary" : "default"}>
            {running ? <Pause aria-hidden /> : <Play aria-hidden />} {running ? t("pause") : elapsed ? t("resume") : t("start")}
          </Button>
          <Button
            variant="outline"
            size="lg"
            aria-label={t("next")}
            disabled={index === blocks.length - 1}
            onClick={() => go(index + 1)}
          >
            <ChevronRight />
          </Button>
        </div>
        <div className="flex flex-wrap justify-center gap-2">
          <Button variant="ghost" size="sm" onClick={() => setExtra((x) => x.map((v, i) => (i === index ? v + 60 : v)))}>
            <Plus aria-hidden /> {t("addMinute")}
          </Button>
          <Button variant="ghost" size="sm" onClick={() => setElapsed(0)}>
            <RotateCcw aria-hidden /> {t("restartBlock")}
          </Button>
        </div>
      </section>

      <div className="grid gap-4 md:grid-cols-2">
        {block.notes || block.drill ? (
          <section className="border-border rounded-xl border p-4">
            <h3 className="mb-2 text-sm font-semibold">{t("coachingPoints")}</h3>
            {block.drill?.objective ? <p className="mb-2 text-sm">{block.drill.objective}</p> : null}
            {block.drill?.instructions.length ? (
              <ol className="mb-2 list-decimal pl-5 text-sm">
                {block.drill.instructions.map((s, i) => (
                  <li key={i}>{s}</li>
                ))}
              </ol>
            ) : null}
            {block.notes ? <p className="text-sm whitespace-pre-line">{block.notes}</p> : null}
          </section>
        ) : null}
        <section className="border-border rounded-xl border p-4">
          <h3 className="mb-2 text-sm font-semibold">{t("upNext")}</h3>
          {next ? (
            <p className="text-lg font-medium">
              {next.title} <span className="text-muted-foreground tabular text-sm">· {next.minutes}′</span>
            </p>
          ) : (
            <p className="text-muted-foreground text-sm">{t("lastBlock")}</p>
          )}
          <ol className="mt-3 flex flex-col gap-1 text-sm">
            {blocks.map((b, i) => (
              <li key={i}>
                <button
                  type="button"
                  onClick={() => go(i)}
                  aria-current={i === index ? "step" : undefined}
                  className={cn(
                    "flex w-full justify-between rounded px-2 py-1 text-left",
                    i === index
                      ? "bg-primary text-primary-foreground"
                      : i < index
                        ? "text-muted-foreground line-through"
                        : "hover:bg-surface",
                  )}
                >
                  <span>
                    {i + 1}. {b.title}
                  </span>
                  <span className="tabular">{mmss(b.minutes * 60 + extra[i])}</span>
                </button>
              </li>
            ))}
          </ol>
        </section>
      </div>
      <p className="text-muted-foreground text-xs">{t("help")}</p>
    </div>
  );
}
