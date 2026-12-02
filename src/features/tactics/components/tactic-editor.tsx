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
  MousePointer2,
  Pause,
  Play,
  Plus,
  Redo2,
  Save,
  Square,
  Target,
  Trash2,
  Type,
  Undo2,
  Users,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Alert, Badge } from "@/components/ui/display";
import { Input, Select } from "@/components/ui/form-controls";
import { cn } from "@/lib/utils";
import { interpolate, type Frame, type FrameData } from "../domain/frame";
import { SITUATIONS } from "../domain/presets";
import type { TacticMeta } from "../schemas";
import { archiveTactic, duplicateTactic, saveTactic } from "../server/actions";
import { PoolBoard, type Tool } from "./pool-board";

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
  const [playback, setPlayback] = useState<FrameData | null>(null);
  const rafRef = useRef<number | null>(null);

  const commit = useCallback(
    (next: Frame[]) => {
      setPast((p) => [...p.slice(-HISTORY_LIMIT + 1), frames]);
      setFuture([]);
      setFrames(next);
      setDirty(true);
      setMessage(null);
    },
    [frames],
  );
  const updateCurrent = (data: FrameData) => commit(frames.map((f, i) => (i === current ? { ...f, data } : f)));

  const undo = useCallback(() => {
    if (!past.length) return;
    setFuture((f) => [frames, ...f]);
    setFrames(past[past.length - 1]);
    setPast((p) => p.slice(0, -1));
    setDirty(true);
  }, [past, frames]);
  const redo = useCallback(() => {
    if (!future.length) return;
    setPast((p) => [...p, frames]);
    setFrames(future[0]);
    setFuture((f) => f.slice(1));
    setDirty(true);
  }, [future, frames]);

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

  // Keyboard shortcuts (ignored while typing in inputs)
  useEffect(() => {
    if (!canEdit) return;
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
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [canEdit, selectedId, deleteSelected, undo, redo]);

  // Warn before leaving with unsaved changes
  useEffect(() => {
    if (!dirty) return;
    const handler = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", handler);
    return () => window.removeEventListener("beforeunload", handler);
  }, [dirty]);

  const stopPlayback = useCallback(() => {
    if (rafRef.current) cancelAnimationFrame(rafRef.current);
    rafRef.current = null;
    setPlayback(null);
  }, []);
  useEffect(() => stopPlayback, [stopPlayback]);

  const play = () => {
    if (frames.length < 2) return;
    setSelectedId(null);
    let i = 0;
    let startTs: number | null = null;
    const step = (ts: number) => {
      if (startTs == null) startTs = ts;
      const dur = frames[i + 1].duration_ms;
      const tt = (ts - startTs) / dur;
      setPlayback(interpolate(frames[i].data, frames[i + 1].data, Math.min(1, tt)));
      if (tt >= 1) {
        i += 1;
        startTs = ts;
        setCurrent(i);
        if (i >= frames.length - 1) {
          rafRef.current = null;
          setPlayback(null);
          return;
        }
      }
      rafRef.current = requestAnimationFrame(step);
    };
    setCurrent(0);
    rafRef.current = requestAnimationFrame(step);
  };

  const addFrame = () => {
    const copy: Frame = structuredClone({ ...frames[current], caption: null });
    // Arrows describe one step; a new frame starts without them.
    copy.data.arrows = [];
    const next = [...frames.slice(0, current + 1), copy, ...frames.slice(current + 1)];
    commit(next);
    setCurrent(current + 1);
  };
  const deleteFrame = () => {
    if (frames.length < 2) return;
    commit(frames.filter((_, i) => i !== current));
    setCurrent(Math.max(0, current - 1));
  };

  const save = () =>
    start(async () => {
      const r = await saveTactic(tacticId, meta, frames);
      if (!r.ok) return setMessage({ ok: false, text: tc(`errors.${r.error}` as "errors.unexpected") });
      setDirty(false);
      setMessage({ ok: true, text: t("saved") });
    });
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

  const frame = frames[current];
  const shown = playback ?? frame.data;

  return (
    <div className="flex flex-col gap-3">
      {/* Meta */}
      <div className="grid gap-2 sm:grid-cols-[2fr_1fr_1fr_1fr]">
        <Input
          aria-label={t("name")}
          value={meta.name}
          maxLength={120}
          disabled={!canEdit}
          onChange={(e) => {
            setMeta({ ...meta, name: e.target.value });
            setDirty(true);
          }}
        />
        <Select
          aria-label={t("situation")}
          value={meta.situation}
          disabled={!canEdit}
          onChange={(e) => {
            setMeta({ ...meta, situation: e.target.value as TacticMeta["situation"] });
            setDirty(true);
          }}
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
          disabled={!canEdit}
          onChange={(e) => {
            setMeta({ ...meta, folder_id: e.target.value || null });
            setDirty(true);
          }}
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
          onChange={(e) => {
            setMeta({ ...meta, visibility: e.target.value as TacticMeta["visibility"] });
            setDirty(true);
          }}
        >
          <option value="organization">{tc("drills.visibilityOrg")}</option>
          <option value="private">{tc("drills.visibilityPrivate")}</option>
        </Select>
      </div>

      {/* Toolbar */}
      <div className="flex flex-wrap items-center gap-1" role="toolbar" aria-label={t("boardLabel")}>
        {canEdit
          ? TOOLS.map(({ tool: tl, icon: Icon }) => (
              <button
                key={tl}
                type="button"
                aria-pressed={tool === tl}
                title={t(`tool.${tl}`)}
                aria-label={t(`tool.${tl}`)}
                onClick={() => setTool(tl)}
                className={cn(
                  "flex size-11 items-center justify-center rounded-md border",
                  tool === tl
                    ? "border-primary bg-primary text-primary-foreground"
                    : "border-border bg-background hover:bg-surface",
                  tl === "opp" && tool !== tl && "text-info",
                  tl === "pass" && "[&_svg]:stroke-[3] [&_svg]:[stroke-dasharray:3_3]",
                  tl === "shot" && tool !== tl && "text-danger",
                )}
              >
                <Icon className="size-5" />
              </button>
            ))
          : null}
        <span className="bg-border mx-1 h-8 w-px" />
        {canEdit ? (
          <>
            <Button variant="ghost" size="icon" aria-label={t("undo")} title={t("undo")} disabled={!past.length} onClick={undo}>
              <Undo2 />
            </Button>
            <Button variant="ghost" size="icon" aria-label={t("redo")} title={t("redo")} disabled={!future.length} onClick={redo}>
              <Redo2 />
            </Button>
            <Button
              variant="ghost"
              size="icon"
              aria-label={t("deleteSelected")}
              title={t("deleteSelected")}
              disabled={!selectedId}
              onClick={deleteSelected}
            >
              <Trash2 />
            </Button>
          </>
        ) : null}
        <Button variant="ghost" size="icon" aria-label={t("exportPng")} title={t("exportPng")} onClick={exportPng}>
          <Download />
        </Button>
        <div className="ml-auto flex flex-wrap items-center gap-2">
          {dirty ? <Badge tone="warning">{t("unsaved")}</Badge> : null}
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
      {!canEdit ? <Alert tone="info">{t("readOnly")}</Alert> : null}

      <PoolBoard
        length={meta.pool_length_m}
        width={meta.pool_width_m}
        data={shown}
        tool={playback ? "select" : tool}
        readOnly={!canEdit || playback != null}
        selectedId={selectedId}
        onSelect={setSelectedId}
        onChange={updateCurrent}
        stageRef={stageRef}
        ariaLabel={t("boardLabel")}
        textPrompt={t("textPrompt")}
      />
      {canEdit ? <p className="text-muted-foreground text-xs">{t("help")}</p> : null}

      {/* Frames */}
      <div className="flex flex-wrap items-center gap-2">
        <Button
          variant={playback ? "danger" : "default"}
          size="sm"
          disabled={frames.length < 2}
          onClick={() => (playback ? stopPlayback() : play())}
        >
          {playback ? <Pause aria-hidden /> : <Play aria-hidden />} {playback ? t("stop") : t("play")}
        </Button>
        <ol className="flex flex-wrap gap-1">
          {frames.map((_, i) => (
            <li key={i}>
              <button
                type="button"
                aria-current={i === current ? "step" : undefined}
                onClick={() => {
                  stopPlayback();
                  setCurrent(i);
                  setSelectedId(null);
                }}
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
        {canEdit ? (
          <>
            <Button variant="secondary" size="sm" onClick={addFrame} disabled={frames.length >= 50}>
              <Plus aria-hidden /> {t("addFrame")}
            </Button>
            <Button variant="ghost" size="sm" onClick={deleteFrame} disabled={frames.length < 2}>
              {t("deleteFrame")}
            </Button>
          </>
        ) : null}
      </div>
      <div className="grid gap-2 sm:grid-cols-[3fr_1fr]">
        <Input
          aria-label={t("caption")}
          placeholder={`${t("frame", { n: current + 1 })} — ${t("caption")}`}
          value={frame.caption ?? ""}
          maxLength={200}
          disabled={!canEdit}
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
          disabled={!canEdit || current === 0}
          onChange={(e) => {
            const ms = Math.round(Math.min(10, Math.max(0.3, Number(e.target.value) || 1.5)) * 1000);
            setFrames(frames.map((f, i) => (i === current ? { ...f, duration_ms: ms } : f)));
            setDirty(true);
          }}
        />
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
  );
}
