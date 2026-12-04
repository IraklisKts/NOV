"use client";

import { useCallback, useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import type Konva from "konva";
import {
  ArrowRight,
  Circle as CircleIcon,
  Copy,
  Download,
  FlipHorizontal2,
  FlipVertical2,
  Footprints,
  Maximize2,
  Minimize2,
  MousePointer2,
  Pause,
  Play,
  Plus,
  Printer,
  Redo2,
  Repeat,
  Save,
  SkipBack,
  SkipForward,
  Sparkles,
  Square,
  Target,
  Trash2,
  Type,
  Undo2,
  Users,
} from "lucide-react";
import { useLeaveGuard } from "@/components/ui/leave-guard";
import { Button } from "@/components/ui/button";
import { Alert, Badge } from "@/components/ui/display";
import { Input, Select } from "@/components/ui/form-controls";
import { cn } from "@/lib/utils";
import { applyArrows, frameAt, frameStart, mirrorData, totalDuration, type Frame, type FrameData } from "../domain/frame";
import { presetFrame, SITUATIONS, type Situation } from "../domain/presets";
import type { TacticMeta } from "../schemas";
import { archiveTactic, duplicateTactic, saveTactic } from "../server/actions";
import { PoolBoard, type Tool } from "./pool-board";
import { TacticPreview } from "./tactic-preview";

const TOOLS: { tool: Tool; icon: typeof MousePointer2 }[] = [
  { tool: "select", icon: MousePointer2 },
  { tool: "own", icon: Users },
  { tool: "opp", icon: Users },
  { tool: "ball", icon: CircleIcon },
  { tool: "move", icon: ArrowRight },
  { tool: "pass", icon: ArrowRight },
  { tool: "shot", icon: Target },
  { tool: "text", icon: Type },
  { tool: "zone", icon: Square },
];
const HISTORY_LIMIT = 60;
const SPEEDS = [0.5, 1, 1.5, 2];

/**
 * Tactical board editor. Everyone can move pieces and draw (free practice);
 * only the author or an admin can save — others keep their version with
 * "Duplicate". Playback runs on a timeline that can be scrubbed.
 */
export function TacticEditor({
  tacticId,
  initialMeta,
  initialFrames,
  folders,
  canEdit,
}: {
  tacticId: string;
  initialMeta: TacticMeta;
  initialFrames: Frame[];
  folders: { id: string; name: string }[];
  canEdit: boolean;
}) {
  const t = useTranslations("tactics");
  const tc = useTranslations();
  const router = useRouter();
  const stageRef = useRef<Konva.Stage | null>(null);
  const boardWrapRef = useRef<HTMLDivElement>(null);
  const [pending, start] = useTransition();
  const [meta, setMeta] = useState<TacticMeta>(initialMeta);
  const [frames, setFrames] = useState<Frame[]>(initialFrames);
  const [current, setCurrent] = useState(0);
  const [past, setPast] = useState<Frame[][]>([]);
  const [future, setFuture] = useState<Frame[][]>([]);
  const [tool, setTool] = useState<Tool>("select");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [dirty, setDirty] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);

  // Timeline: when `time` is not null the board shows the animation at that time.
  const [time, setTime] = useState<number | null>(null);
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState(1);
  const [loop, setLoop] = useState(false);
  const [fullscreen, setFullscreen] = useState(false);
  const [trails, setTrails] = useState(true);
  const rafRef = useRef<number | null>(null);
  // Latest values for the animation loop (synced after each render).
  const framesRef = useRef(frames);
  const speedRef = useRef(speed);
  const loopRef = useRef(loop);
  useEffect(() => {
    framesRef.current = frames;
    speedRef.current = speed;
    loopRef.current = loop;
  });
  const total = totalDuration(frames);

  const commit = useCallback(
    (next: Frame[]) => {
      setPast((p) => [...p.slice(-HISTORY_LIMIT + 1), frames]);
      setFuture([]);
      setFrames(next);
      framesRef.current = next; // so navigation right after a commit sees the new frames
      setDirty(true);
      setMessage(null);
    },
    [frames],
  );
  const updateCurrent = (data: FrameData) => commit(frames.map((f, i) => (i === current ? { ...f, data } : f)));

  /** Undo / redo may change the number of frames: keep the current frame in range. */
  const restore = useCallback((next: Frame[]) => {
    setFrames(next);
    framesRef.current = next;
    setCurrent((c) => Math.min(c, next.length - 1));
    setTime(null);
    setSelectedId(null);
    setDirty(true);
  }, []);
  const undo = useCallback(() => {
    if (!past.length) return;
    setFuture((f) => [frames, ...f]);
    restore(past[past.length - 1]);
    setPast((p) => p.slice(0, -1));
  }, [past, frames, restore]);
  const redo = useCallback(() => {
    if (!future.length) return;
    setPast((p) => [...p, frames]);
    restore(future[0]);
    setFuture((f) => f.slice(1));
  }, [future, frames, restore]);

  const deleteSelected = useCallback(() => {
    if (!selectedId) return;
    const d = frames[current].data;
    commit(
      frames.map((f, i) =>
        i === current
          ? {
              ...f,
              data: {
                tokens: d.tokens.filter((x) => x.id !== selectedId),
                arrows: d.arrows.filter((x) => x.id !== selectedId),
                texts: d.texts.filter((x) => x.id !== selectedId),
                zones: d.zones.filter((x) => x.id !== selectedId),
              },
            }
          : f,
      ),
    );
    setSelectedId(null);
  }, [selectedId, frames, current, commit]);

  // ---------------------------------------------------------------- playback
  const stop = useCallback(() => {
    if (rafRef.current) cancelAnimationFrame(rafRef.current);
    rafRef.current = null;
    setPlaying(false);
  }, []);

  /** Leaves timeline mode and shows frame i for editing. */
  const goToFrame = useCallback(
    (i: number) => {
      stop();
      setTime(null);
      setCurrent(Math.max(0, Math.min(i, framesRef.current.length - 1)));
      setSelectedId(null);
    },
    [stop],
  );

  /** Plays from `from` ms; stops at `until` (or the end, unless looping). */
  const playFrom = useCallback(
    (from: number, until?: number) => {
      stop();
      const end = until ?? totalDuration(framesRef.current);
      if (end <= 0) return;
      setSelectedId(null);
      setPlaying(true);
      let last: number | null = null;
      let tNow = from;
      setTime(tNow);
      const step = (ts: number) => {
        if (last != null) tNow += (ts - last) * speedRef.current;
        last = ts;
        if (tNow >= end) {
          if (loopRef.current && until == null) {
            tNow = 0;
          } else {
            rafRef.current = null;
            setPlaying(false);
            setTime(null);
            setCurrent(frameAt(framesRef.current, end).index);
            return;
          }
        }
        setTime(tNow);
        setCurrent(frameAt(framesRef.current, tNow).index);
        rafRef.current = requestAnimationFrame(step);
      };
      rafRef.current = requestAnimationFrame(step);
    },
    [stop],
  );
  useEffect(() => stop, [stop]);

  const togglePlay = () => {
    if (playing) {
      stop();
      return;
    }
    const from = time != null && time < total ? time : frameStart(frames, current) >= total ? 0 : frameStart(frames, current);
    playFrom(from);
  };

  /** Turns the current frame's arrows into the next frame and animates the move. */
  const animateArrows = () => {
    const cur = frames[current];
    if (cur.data.arrows.length === 0) {
      setMessage({ ok: false, text: t("noArrows") });
      return;
    }
    const nextFrame: Frame = { duration_ms: 1500, caption: null, data: applyArrows(cur.data) };
    const next = [...frames.slice(0, current + 1), nextFrame, ...frames.slice(current + 1)];
    commit(next);
    const startAt = frameStart(next, current);
    playFrom(startAt, startAt + nextFrame.duration_ms);
  };

  // ---------------------------------------------------------------- keyboard
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement;
      if (["INPUT", "TEXTAREA", "SELECT"].includes(el.tagName)) return;
      if ((e.key === "Delete" || e.key === "Backspace") && selectedId) {
        e.preventDefault();
        deleteSelected();
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "z") {
        e.preventDefault();
        if (e.shiftKey) redo();
        else undo();
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "y") {
        e.preventDefault();
        redo();
      } else if (e.key === " " && el.tagName !== "BUTTON") {
        e.preventDefault();
        togglePlay();
      } else if (/^[1-9]$/.test(e.key) && !e.ctrlKey && !e.metaKey && !e.altKey && time == null) {
        setTool(TOOLS[Number(e.key) - 1].tool);
      } else if (e.key === "Escape") {
        setTool("select");
        setSelectedId(null);
      } else if (e.key === "ArrowRight" && !e.ctrlKey) {
        goToFrame(current + 1);
      } else if (e.key === "ArrowLeft" && !e.ctrlKey) {
        goToFrame(current - 1);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  // Fullscreen
  useEffect(() => {
    const onChange = () => setFullscreen(document.fullscreenElement === boardWrapRef.current);
    document.addEventListener("fullscreenchange", onChange);
    return () => document.removeEventListener("fullscreenchange", onChange);
  }, []);
  const toggleFullscreen = () => {
    if (document.fullscreenElement) void document.exitFullscreen();
    else void boardWrapRef.current?.requestFullscreen?.();
  };

  // ---------------------------------------------------------------- actions
  const addFrame = () => {
    const copy: Frame = structuredClone({ ...frames[current], caption: null });
    copy.data.arrows = [];
    commit([...frames.slice(0, current + 1), copy, ...frames.slice(current + 1)]);
    goToFrame(current + 1);
  };
  const deleteFrame = () => {
    if (frames.length < 2) return;
    commit(frames.filter((_, i) => i !== current));
    goToFrame(Math.max(0, current - 1));
  };
  /** Mirrors the whole play, so the animation stays consistent. */
  const mirror = (axis: "x" | "y") => commit(frames.map((f) => ({ ...f, data: mirrorData(f.data, axis) })));
  const applyFormation = (situation: Situation) => {
    const preset = presetFrame(situation, meta.pool_length_m);
    updateCurrent({ ...frames[current].data, tokens: preset.tokens });
    setSelectedId(null);
  };
  const persist = async () => {
    const r = await saveTactic(tacticId, meta, framesRef.current);
    if (!r.ok) {
      setMessage({ ok: false, text: tc(`errors.${r.error}` as "errors.unexpected") });
      return false;
    }
    setDirty(false);
    setMessage({ ok: true, text: t("saved") });
    return true;
  };
  const save = () =>
    start(async () => {
      await persist();
    });
  // Ask before leaving with unsaved changes (only for those who can save).
  const leaveGuard = useLeaveGuard({ when: dirty && canEdit, onSave: persist });
  const duplicate = () =>
    start(async () => {
      const r = await duplicateTactic(tacticId, { ...meta, name: t("copyName", { name: meta.name }).slice(0, 120) }, frames);
      if (!r.ok) return setMessage({ ok: false, text: tc(`errors.${r.error}` as "errors.unexpected") });
      router.push(`/tactics/${r.data.id}`);
    });
  const exportPng = () => {
    const uri = stageRef.current?.toDataURL({ pixelRatio: 2 });
    if (!uri) return;
    const a = document.createElement("a");
    a.href = uri;
    a.download = `${meta.name.replace(/[^\p{L}\p{N}_-]+/gu, "_")}-${current + 1}.png`;
    a.click();
  };
  const setMetaField = <K extends keyof TacticMeta>(k: K, v: TacticMeta[K]) => {
    setMeta({ ...meta, [k]: v });
    setDirty(true);
  };

  const frame = frames[Math.min(current, frames.length - 1)];
  const shown = time != null ? frameAt(frames, time).data : frame.data;
  const inTimeline = time != null;
  const fmt = (ms: number) => (ms / 1000).toFixed(1);

  return (
    <>
      {leaveGuard}
      <div className="flex flex-col gap-3 print:hidden">
        {/* Meta */}
        <div className="grid gap-2 sm:grid-cols-[2fr_1fr_1fr_1fr]">
          <Input
            aria-label={t("name")}
            value={meta.name}
            maxLength={120}
            onChange={(e) => setMetaField("name", e.target.value)}
          />
          <Select
            aria-label={t("situation")}
            value={meta.situation}
            onChange={(e) => setMetaField("situation", e.target.value as TacticMeta["situation"])}
          >
            {SITUATIONS.map((s) => (
              <option key={s} value={s}>
                {t(`situations.${s}`)}
              </option>
            ))}
          </Select>
          <Select
            aria-label={t("folder")}
            value={meta.folder_id ?? ""}
            onChange={(e) => setMetaField("folder_id", e.target.value || null)}
          >
            <option value="">{t("noFolder")}</option>
            {folders.map((f) => (
              <option key={f.id} value={f.id}>
                {f.name}
              </option>
            ))}
          </Select>
          <Select
            aria-label={tc("drills.visibility")}
            value={meta.visibility}
            disabled={!canEdit}
            onChange={(e) => setMetaField("visibility", e.target.value as TacticMeta["visibility"])}
          >
            <option value="organization">{tc("drills.visibilityOrg")}</option>
            <option value="private">{tc("drills.visibilityPrivate")}</option>
          </Select>
        </div>

        {!canEdit ? <Alert tone="info">{t("sandbox")}</Alert> : null}

        <div ref={boardWrapRef} className={cn("flex flex-col gap-3", fullscreen && "bg-background overflow-auto p-4")}>
          {/* Toolbar */}
          <div className="flex flex-wrap items-center gap-1" role="toolbar" aria-label={t("boardLabel")}>
            {TOOLS.map(({ tool: tl, icon: Icon }) => (
              <button
                key={tl}
                type="button"
                aria-pressed={tool === tl}
                title={`${t(`tool.${tl}`)} (${TOOLS.findIndex((x) => x.tool === tl) + 1})`}
                aria-label={t(`tool.${tl}`)}
                disabled={inTimeline}
                onClick={() => setTool(tl)}
                className={cn(
                  "flex size-11 items-center justify-center rounded-md border disabled:opacity-40",
                  tool === tl
                    ? "border-primary bg-primary text-primary-foreground"
                    : "border-border bg-background hover:bg-surface",
                  tl === "opp" && tool !== tl && "text-info",
                  tl === "pass" && "[&_svg]:[stroke-dasharray:3_3]",
                  tl === "shot" && tool !== tl && "text-danger",
                )}
              >
                <Icon className="size-5" />
              </button>
            ))}
            <span className="bg-border mx-1 h-8 w-px" />
            <Button
              variant="ghost"
              size="icon"
              aria-label={t("undo")}
              title={t("undo")}
              disabled={!past.length || inTimeline}
              onClick={undo}
            >
              <Undo2 />
            </Button>
            <Button
              variant="ghost"
              size="icon"
              aria-label={t("redo")}
              title={t("redo")}
              disabled={!future.length || inTimeline}
              onClick={redo}
            >
              <Redo2 />
            </Button>
            <Button
              variant="ghost"
              size="icon"
              aria-label={t("deleteSelected")}
              title={t("deleteSelected")}
              disabled={!selectedId || inTimeline}
              onClick={deleteSelected}
            >
              <Trash2 />
            </Button>
            <Button variant="ghost" size="icon" aria-label={t("exportPng")} title={t("exportPng")} onClick={exportPng}>
              <Download />
            </Button>
            <Button
              variant="ghost"
              size="icon"
              aria-label={fullscreen ? t("exitFullscreen") : t("fullscreen")}
              title={fullscreen ? t("exitFullscreen") : t("fullscreen")}
              onClick={toggleFullscreen}
            >
              {fullscreen ? <Minimize2 /> : <Maximize2 />}
            </Button>
            <Button
              variant="ghost"
              size="icon"
              aria-label={t("mirror")}
              title={t("mirror")}
              disabled={inTimeline}
              onClick={() => mirror("y")}
            >
              <FlipVertical2 />
            </Button>
            <Button
              variant="ghost"
              size="icon"
              aria-label={t("swapSides")}
              title={t("swapSides")}
              disabled={inTimeline}
              onClick={() => mirror("x")}
            >
              <FlipHorizontal2 />
            </Button>
            <button
              type="button"
              aria-pressed={trails}
              aria-label={t("trails")}
              title={t("trailsHelp")}
              onClick={() => setTrails(!trails)}
              className={cn(
                "flex size-10 items-center justify-center rounded-md border",
                trails ? "border-primary bg-primary text-primary-foreground" : "border-border hover:bg-surface",
              )}
            >
              <Footprints className="size-4" />
            </button>
            <Button variant="ghost" size="icon" aria-label={t("print")} title={t("print")} onClick={() => window.print()}>
              <Printer />
            </Button>
            <Select
              aria-label={t("applyFormation")}
              value=""
              disabled={inTimeline}
              onChange={(e) => {
                if (e.target.value) applyFormation(e.target.value as Situation);
              }}
              className="h-9 w-48 text-xs"
            >
              <option value="">{t("applyFormation")}…</option>
              {SITUATIONS.filter((x) => x !== "other").map((x) => (
                <option key={x} value={x}>
                  {t(`situations.${x}`)}
                </option>
              ))}
            </Select>
            <Button variant="secondary" size="sm" title={t("animateArrowsHelp")} disabled={inTimeline} onClick={animateArrows}>
              <Sparkles aria-hidden /> {t("animateArrows")}
            </Button>
            <div className="ml-auto flex flex-wrap items-center gap-2">
              {dirty && canEdit ? <Badge tone="warning">{t("unsaved")}</Badge> : null}
              <Button variant="secondary" size="sm" disabled={pending} onClick={duplicate}>
                <Copy aria-hidden /> {t("duplicate")}
              </Button>
              {canEdit ? (
                <Button size="sm" disabled={pending || !meta.name.trim()} onClick={save}>
                  <Save aria-hidden /> {t("save")}
                </Button>
              ) : null}
            </div>
          </div>
          {message ? <Alert tone={message.ok ? "success" : "danger"}>{message.text}</Alert> : null}

          <PoolBoard
            length={meta.pool_length_m}
            width={meta.pool_width_m}
            data={shown}
            tool={inTimeline ? "select" : tool}
            readOnly={inTimeline}
            selectedId={selectedId}
            onSelect={setSelectedId}
            onChange={updateCurrent}
            stageRef={stageRef}
            ariaLabel={t("boardLabel")}
            textPrompt={t("textPrompt")}
            ghost={trails && !inTimeline && current > 0 ? frames[current - 1].data : null}
          />

          {/* Playback */}
          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="ghost"
              size="icon"
              aria-label={t("prevStep")}
              title={t("prevStep")}
              disabled={current === 0 && !inTimeline}
              onClick={() => goToFrame(current - 1)}
            >
              <SkipBack />
            </Button>
            <Button size="sm" variant={playing ? "danger" : "default"} disabled={frames.length < 2} onClick={togglePlay}>
              {playing ? <Pause aria-hidden /> : <Play aria-hidden />} {playing ? t("stop") : t("play")}
            </Button>
            <Button
              variant="ghost"
              size="icon"
              aria-label={t("nextStep")}
              title={t("nextStep")}
              disabled={current >= frames.length - 1 && !inTimeline}
              onClick={() => goToFrame(inTimeline ? current : current + 1)}
            >
              <SkipForward />
            </Button>
            <input
              type="range"
              aria-label={t("timeline")}
              min={0}
              max={Math.max(1, total)}
              step={10}
              value={time ?? frameStart(frames, current)}
              disabled={frames.length < 2}
              onChange={(e) => {
                stop();
                const v = Number(e.target.value);
                setTime(v);
                setCurrent(frameAt(frames, v).index);
              }}
              onPointerUp={() => {
                if (time == null) return;
                // Snap to the nearest frame to continue editing
                const starts = frames.map((_, i) => frameStart(frames, i));
                const nearest = starts.reduce((best, s, i) => (Math.abs(s - time) < Math.abs(starts[best] - time) ? i : best), 0);
                goToFrame(nearest);
              }}
              className="min-w-40 flex-1 accent-[var(--primary)]"
            />
            <span className="tabular text-muted-foreground w-24 text-xs">
              {t("seconds", { now: fmt(time ?? frameStart(frames, current)), total: fmt(total) })}
            </span>
            <Select aria-label={t("speed")} value={speed} onChange={(e) => setSpeed(Number(e.target.value))} className="h-9 w-20">
              {SPEEDS.map((s) => (
                <option key={s} value={s}>
                  {s}×
                </option>
              ))}
            </Select>
            <button
              type="button"
              aria-pressed={loop}
              aria-label={t("loop")}
              title={t("loop")}
              onClick={() => setLoop(!loop)}
              className={cn(
                "flex size-9 items-center justify-center rounded-md border",
                loop ? "border-primary bg-primary text-primary-foreground" : "border-border",
              )}
            >
              <Repeat className="size-4" />
            </button>
          </div>

          {/* Frames */}
          <div className="flex flex-wrap items-center gap-2">
            <ol className="flex flex-wrap gap-1">
              {frames.map((f, i) => (
                <li key={i}>
                  <button
                    type="button"
                    aria-current={i === current ? "step" : undefined}
                    title={f.caption ?? t("frame", { n: i + 1 })}
                    onClick={() => goToFrame(i)}
                    className={cn(
                      "tabular h-9 min-w-9 rounded-md border px-2 text-sm",
                      i === current ? "border-primary bg-primary text-primary-foreground" : "border-border hover:bg-surface",
                    )}
                  >
                    {i + 1}
                  </button>
                </li>
              ))}
            </ol>
            <Button variant="secondary" size="sm" onClick={addFrame} disabled={frames.length >= 50 || inTimeline}>
              <Plus aria-hidden /> {t("addFrame")}
            </Button>
            <Button variant="ghost" size="sm" onClick={deleteFrame} disabled={frames.length < 2 || inTimeline}>
              {t("deleteFrame")}
            </Button>
          </div>
          <div className="grid gap-2 sm:grid-cols-[3fr_1fr]">
            <Input
              aria-label={t("caption")}
              placeholder={`${t("frame", { n: current + 1 })} — ${t("caption")}`}
              value={frame.caption ?? ""}
              maxLength={200}
              onChange={(e) => {
                setFrames(frames.map((f, i) => (i === current ? { ...f, caption: e.target.value || null } : f)));
                setDirty(true);
              }}
            />
            <Input
              aria-label={t("duration")}
              type="number"
              min={0.3}
              max={10}
              step={0.1}
              value={frame.duration_ms / 1000}
              disabled={current === 0}
              onChange={(e) => {
                const ms = Math.round(Math.min(10, Math.max(0.3, Number(e.target.value) || 1.5)) * 1000);
                setFrames(frames.map((f, i) => (i === current ? { ...f, duration_ms: ms } : f)));
                setDirty(true);
              }}
            />
          </div>
          {frame.caption && inTimeline ? <p className="text-center text-sm font-medium">{frame.caption}</p> : null}
          <p className="text-muted-foreground text-xs">
            {t("help")} {t("shortcutsHelp")}
          </p>
        </div>

        {canEdit ? (
          <div>
            <Button
              variant="outline"
              size="sm"
              disabled={pending}
              onClick={() =>
                start(async () => {
                  const r = await archiveTactic(tacticId);
                  if (r.ok) router.push("/tactics");
                })
              }
            >
              {t("archive")}
            </Button>
          </div>
        ) : null}
      </div>

      {/* Printable sheet: every frame with its caption */}
      <section className="hidden print:block">
        <h1 className="mb-1 text-xl font-bold">{meta.name}</h1>
        <p className="mb-4 text-sm">{t(`situations.${meta.situation}`)}</p>
        <div className="grid grid-cols-2 gap-4">
          {frames.map((f, i) => (
            <figure key={i} className="break-inside-avoid">
              <TacticPreview
                frames={[f]}
                length={meta.pool_length_m}
                width={meta.pool_width_m}
                label={t("frame", { n: i + 1 })}
              />
              <figcaption className="mt-1 text-sm">
                <strong>{i + 1}.</strong> {f.caption ?? ""}
              </figcaption>
            </figure>
          ))}
        </div>
      </section>
    </>
  );
}
