"use client";

import { useEffect, useRef, useState, type RefObject } from "react";
import { Arrow, Circle, Group, Layer, Line, Rect, Stage, Text } from "react-konva";
import type Konva from "konva";
import { clampToPool, movements, newId, nextCap, snapBall, type FrameData, type Token } from "../domain/frame";

export type Tool = "select" | "own" | "opp" | "ball" | "move" | "pass" | "shot" | "text" | "zone";

const MARGIN_X = 1.6; // metres beyond each goal line (goals + space)
const MARGIN_Y = 0.8;
const TOKEN_R = 0.6;

const COLORS = {
  water: "#1f78b4",
  waterDeep: "#17639a",
  line: "#ffffff",
  two: "#e53935", // 2 m line
  five: "#fdd835", // 5 m line
  six: "#43a047", // 6 m line
  own: { fill: "#ffffff", stroke: "#211452", text: "#211452" },
  opp: { fill: "#211452", stroke: "#ffffff", text: "#ffffff" },
  gk: { fill: "#d32f2f", stroke: "#ffffff", text: "#ffffff" },
  ball: "#ffd600",
  arrow: { move: "#ffffff", pass: "#ffd600", shot: "#ff5252" },
  zone: "rgba(255, 214, 0, 0.25)",
  select: "#22c3d6",
};

/** Interactive pool. Coordinates in the frame are metres from the pool centre. */
export function PoolBoard({
  length,
  width,
  data,
  tool,
  readOnly,
  selectedId,
  onSelect,
  onChange,
  stageRef,
  ariaLabel,
  textPrompt,
  ghost,
}: {
  length: number;
  width: number;
  data: FrameData;
  tool: Tool;
  readOnly: boolean;
  selectedId: string | null;
  onSelect: (id: string | null) => void;
  onChange: (data: FrameData) => void;
  stageRef: RefObject<Konva.Stage | null>;
  ariaLabel: string;
  textPrompt: string;
  /** previous frame: drawn faded, with a trail to each player's new position */
  ghost?: FrameData | null;
}) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const [px, setPx] = useState(800);
  const [draft, setDraft] = useState<{ kind: Tool; x1: number; y1: number; x2: number; y2: number } | null>(null);

  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const ro = new ResizeObserver(([entry]) => setPx(Math.max(280, entry.contentRect.width)));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const totalW = length + 2 * MARGIN_X;
  const totalH = width + 2 * MARGIN_Y;
  const s = px / totalW; // pixels per metre
  const X = (m: number) => (m + length / 2 + MARGIN_X) * s;
  const Y = (m: number) => (m + width / 2 + MARGIN_Y) * s;
  const toM = (p: { x: number; y: number }) => ({ x: p.x / s - length / 2 - MARGIN_X, y: p.y / s - width / 2 - MARGIN_Y });
  const g = length / 2;
  const w2 = width / 2;

  const pointer = (e: Konva.KonvaEventObject<MouseEvent | TouchEvent>) => {
    const p = e.target.getStage()?.getPointerPosition();
    return p ? toM(p) : null;
  };
  const isBackground = (e: Konva.KonvaEventObject<MouseEvent | TouchEvent>) =>
    e.target.name() === "bg" || e.target === e.target.getStage();

  const onDown = (e: Konva.KonvaEventObject<MouseEvent | TouchEvent>) => {
    if (readOnly) return;
    const p = pointer(e);
    if (!p) return;
    if (tool === "select") {
      if (isBackground(e)) onSelect(null);
      return;
    }
    const { x, y } = clampToPool(p.x, p.y, length, width);
    if (tool === "own" || tool === "opp") {
      const team = tool;
      const cap = nextCap(data.tokens, team);
      if (cap == null) return;
      const token: Token = { id: newId(team === "own" ? "o" : "p"), kind: cap === 1 ? `${team}_gk` : team, cap, x, y };
      onChange({ ...data, tokens: [...data.tokens, token] });
      onSelect(token.id);
    } else if (tool === "ball") {
      const rest = data.tokens.filter((t) => t.kind !== "ball");
      const at = snapBall(rest, x, y);
      onChange({ ...data, tokens: [...rest, { id: "ball", kind: "ball", cap: null, ...at }] });
    } else if (tool === "text") {
      const text = window.prompt(textPrompt)?.trim().slice(0, 80);
      if (text) onChange({ ...data, texts: [...data.texts, { id: newId("t"), x, y, text }] });
    } else {
      setDraft({ kind: tool, x1: x, y1: y, x2: x, y2: y });
    }
  };
  const onMove = (e: Konva.KonvaEventObject<MouseEvent | TouchEvent>) => {
    if (!draft) return;
    const p = pointer(e);
    if (!p) return;
    const { x, y } = clampToPool(p.x, p.y, length, width);
    setDraft({ ...draft, x2: x, y2: y });
  };
  const onUp = () => {
    if (!draft) return;
    const d = draft;
    setDraft(null);
    const dist = Math.hypot(d.x2 - d.x1, d.y2 - d.y1);
    if (dist < 0.4) return;
    if (d.kind === "zone") {
      const zone = {
        id: newId("z"),
        x: Math.min(d.x1, d.x2),
        y: Math.min(d.y1, d.y2),
        w: Math.abs(d.x2 - d.x1),
        h: Math.abs(d.y2 - d.y1),
      };
      if (zone.w >= 0.2 && zone.h >= 0.2) onChange({ ...data, zones: [...data.zones, zone] });
    } else if (d.kind === "move" || d.kind === "pass" || d.kind === "shot") {
      onChange({ ...data, arrows: [...data.arrows, { id: newId("a"), kind: d.kind, points: [d.x1, d.y1, d.x2, d.y2] }] });
    }
  };

  const draggable = tool === "select" && !readOnly;
  const dragEnd = (id: string, collection: "tokens" | "texts" | "zones") => (e: Konva.KonvaEventObject<DragEvent>) => {
    const node = e.target;
    const m = toM({ x: node.x(), y: node.y() });
    const { x, y } = clampToPool(m.x, m.y, length, width);
    if (collection === "tokens") {
      const moved = data.tokens.find((t) => t.id === id);
      const at = moved?.kind === "ball" ? snapBall(data.tokens, x, y) : { x, y };
      // Snapped positions differ from where Konva left the node: move it there.
      if (moved?.kind === "ball") node.position({ x: X(at.x), y: Y(at.y) });
      onChange({ ...data, tokens: data.tokens.map((t) => (t.id === id ? { ...t, ...at } : t)) });
    }
    if (collection === "texts") onChange({ ...data, texts: data.texts.map((t) => (t.id === id ? { ...t, x, y } : t)) });
    if (collection === "zones") onChange({ ...data, zones: data.zones.map((z) => (z.id === id ? { ...z, x: m.x, y: m.y } : z)) });
  };
  const select = (id: string) => (e: Konva.KonvaEventObject<MouseEvent | TouchEvent>) => {
    if (tool !== "select") return;
    e.cancelBubble = true;
    onSelect(id);
  };

  const vline = (xm: number, color: string, dash?: number[]) => (
    <Line
      points={[X(xm), Y(-w2), X(xm), Y(w2)]}
      stroke={color}
      strokeWidth={Math.max(1.5, s * 0.08)}
      dash={dash}
      listening={false}
    />
  );
  const goal = (side: 1 | -1) => (
    <Rect
      x={side === 1 ? X(g) : X(-g - 0.5)}
      y={Y(-1.5)}
      width={0.5 * s}
      height={3 * s}
      stroke={COLORS.line}
      strokeWidth={Math.max(2, s * 0.1)}
      fill="rgba(255,255,255,0.15)"
      listening={false}
    />
  );

  return (
    <div ref={wrapRef} className="w-full touch-none select-none" role="img" aria-label={ariaLabel}>
      <Stage
        ref={stageRef}
        width={px}
        height={totalH * s}
        onMouseDown={onDown}
        onTouchStart={onDown}
        onMouseMove={onMove}
        onTouchMove={onMove}
        onMouseUp={onUp}
        onTouchEnd={onUp}
        style={{ cursor: tool === "select" ? "default" : "crosshair" }}
      >
        <Layer>
          <Rect name="bg" x={0} y={0} width={px} height={totalH * s} fill={COLORS.waterDeep} />
          <Rect name="bg" x={X(-g)} y={Y(-w2)} width={length * s} height={width * s} fill={COLORS.water} />
          {vline(-g, COLORS.line)}
          {vline(g, COLORS.line)}
          {vline(-g + 2, COLORS.two)}
          {vline(g - 2, COLORS.two)}
          {vline(-g + 5, COLORS.five)}
          {vline(g - 5, COLORS.five)}
          {vline(-g + 6, COLORS.six, [s * 0.4, s * 0.25])}
          {vline(g - 6, COLORS.six, [s * 0.4, s * 0.25])}
          {vline(0, COLORS.line, [s * 0.5, s * 0.3])}
          {goal(-1)}
          {goal(1)}
        </Layer>
        {ghost ? (
          <Layer listening={false} opacity={0.45}>
            {movements(ghost, data).map((mv) => (
              <Arrow
                key={`trail-${mv.id}`}
                points={[X(mv.points[0]), Y(mv.points[1]), X(mv.points[2]), Y(mv.points[3])]}
                stroke={mv.kind === "ball" ? COLORS.ball : "#ffffff"}
                fill={mv.kind === "ball" ? COLORS.ball : "#ffffff"}
                strokeWidth={Math.max(1.5, s * 0.06)}
                dash={[s * 0.15, s * 0.2]}
                pointerLength={s * 0.3}
                pointerWidth={s * 0.3}
              />
            ))}
            {ghost.tokens.map((t) => {
              const style =
                t.kind === "ball" ? null : t.kind.endsWith("gk") ? COLORS.gk : t.kind === "own" ? COLORS.own : COLORS.opp;
              return (
                <Circle
                  key={`ghost-${t.id}`}
                  x={X(t.x)}
                  y={Y(t.y)}
                  radius={(t.kind === "ball" ? 0.32 : TOKEN_R) * s}
                  fill={style ? style.fill : COLORS.ball}
                  opacity={0.5}
                  stroke={style ? style.stroke : "#7a5d00"}
                  strokeWidth={1}
                  dash={[3, 3]}
                />
              );
            })}
          </Layer>
        ) : null}
        <Layer>
          {data.zones.map((z) => (
            <Rect
              key={z.id}
              x={X(z.x)}
              y={Y(z.y)}
              width={z.w * s}
              height={z.h * s}
              fill={COLORS.zone}
              stroke={selectedId === z.id ? COLORS.select : "rgba(255,214,0,0.8)"}
              strokeWidth={selectedId === z.id ? 3 : 1.5}
              draggable={draggable}
              onDragEnd={dragEnd(z.id, "zones")}
              onMouseDown={select(z.id)}
              onTouchStart={select(z.id)}
            />
          ))}
          {[
            ...data.arrows,
            ...(draft && draft.kind !== "zone"
              ? [{ id: "draft", kind: draft.kind, points: [draft.x1, draft.y1, draft.x2, draft.y2] }]
              : []),
          ].map((a) => {
            const kind = a.kind as "move" | "pass" | "shot";
            const color = COLORS.arrow[kind] ?? COLORS.arrow.move;
            return (
              <Arrow
                key={a.id}
                points={[X(a.points[0]), Y(a.points[1]), X(a.points[2]), Y(a.points[3])]}
                stroke={selectedId === a.id ? COLORS.select : color}
                fill={selectedId === a.id ? COLORS.select : color}
                strokeWidth={kind === "shot" ? Math.max(3, s * 0.14) : Math.max(2, s * 0.09)}
                pointerLength={s * 0.5}
                pointerWidth={s * 0.45}
                dash={kind === "pass" ? [s * 0.35, s * 0.25] : undefined}
                hitStrokeWidth={20}
                onMouseDown={select(a.id)}
                onTouchStart={select(a.id)}
                opacity={a.id === "draft" ? 0.7 : 1}
              />
            );
          })}
          {draft && draft.kind === "zone" ? (
            <Rect
              x={X(Math.min(draft.x1, draft.x2))}
              y={Y(Math.min(draft.y1, draft.y2))}
              width={Math.abs(draft.x2 - draft.x1) * s}
              height={Math.abs(draft.y2 - draft.y1) * s}
              fill={COLORS.zone}
              listening={false}
            />
          ) : null}
          {data.texts.map((t) => (
            <Text
              key={t.id}
              x={X(t.x)}
              y={Y(t.y)}
              text={t.text}
              fontSize={Math.max(12, s * 0.75)}
              fontStyle="bold"
              fill={selectedId === t.id ? COLORS.select : "#ffffff"}
              shadowColor="#000"
              shadowBlur={3}
              draggable={draggable}
              onDragEnd={dragEnd(t.id, "texts")}
              onMouseDown={select(t.id)}
              onTouchStart={select(t.id)}
            />
          ))}
          {data.tokens.map((t) => {
            const style =
              t.kind === "ball" ? null : t.kind.endsWith("gk") ? COLORS.gk : t.kind === "own" ? COLORS.own : COLORS.opp;
            const r = (t.kind === "ball" ? 0.32 : TOKEN_R) * s;
            return (
              <Group
                key={t.id}
                x={X(t.x)}
                y={Y(t.y)}
                draggable={draggable}
                onDragEnd={dragEnd(t.id, "tokens")}
                onMouseDown={select(t.id)}
                onTouchStart={select(t.id)}
              >
                <Circle
                  radius={r}
                  fill={style ? style.fill : COLORS.ball}
                  stroke={selectedId === t.id ? COLORS.select : style ? style.stroke : "#7a5d00"}
                  strokeWidth={selectedId === t.id ? 4 : 2}
                  shadowColor="#000"
                  shadowBlur={4}
                  shadowOpacity={0.35}
                />
                {style && t.cap != null ? (
                  <Text
                    text={String(t.cap)}
                    fontSize={r * 1.1}
                    fontStyle="bold"
                    fill={style.text}
                    width={r * 2}
                    height={r * 2}
                    offsetX={r}
                    offsetY={r}
                    align="center"
                    verticalAlign="middle"
                    listening={false}
                  />
                ) : null}
              </Group>
            );
          })}
        </Layer>
      </Stage>
    </div>
  );
}
