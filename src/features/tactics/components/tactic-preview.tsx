"use client";

import { useEffect, useState } from "react";
import type { FrameData } from "../domain/frame";

/**
 * Lightweight animated thumbnail (SVG, no Konva): loops through the play's
 * frames; tokens glide between positions with CSS transitions.
 * Respects prefers-reduced-motion (shows the first frame only).
 */
export function TacticPreview({
  frames,
  length,
  width = 20,
  label,
}: {
  frames: { duration_ms: number; data: FrameData }[];
  length: number;
  width?: number;
  label: string;
}) {
  const [i, setI] = useState(0);
  const animated = frames.length > 1;

  useEffect(() => {
    if (!animated) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const next = (i + 1) % frames.length;
    const delay = next === 0 ? 1200 : frames[next].duration_ms;
    const id = window.setTimeout(() => setI(next), delay);
    return () => window.clearTimeout(id);
  }, [i, animated, frames]);

  const m = 1.2;
  const vbW = length + 2 * m;
  const vbH = width + 2 * m;
  const X = (x: number) => x + length / 2 + m;
  const Y = (y: number) => y + width / 2 + m;
  const g = length / 2;
  const data = frames[i]?.data ?? frames[0]?.data;
  const transition = animated
    ? `transform ${frames[(i || frames.length) % frames.length]?.duration_ms ?? 1500}ms ease-in-out`
    : undefined;

  return (
    <svg viewBox={`0 0 ${vbW} ${vbH}`} className="block w-full rounded-md" role="img" aria-label={label}>
      <rect x={0} y={0} width={vbW} height={vbH} fill="#17639a" />
      <rect x={X(-g)} y={Y(-width / 2)} width={length} height={width} fill="#1f78b4" />
      {[
        [-g, "#fff"],
        [g, "#fff"],
        [-g + 2, "#e53935"],
        [g - 2, "#e53935"],
        [-g + 5, "#fdd835"],
        [g - 5, "#fdd835"],
        [0, "rgba(255,255,255,0.7)"],
      ].map(([x, c], k) => (
        <line
          key={k}
          x1={X(x as number)}
          x2={X(x as number)}
          y1={Y(-width / 2)}
          y2={Y(width / 2)}
          stroke={c as string}
          strokeWidth={0.12}
        />
      ))}
      <rect x={X(-g - 0.5)} y={Y(-1.5)} width={0.5} height={3} fill="none" stroke="#fff" strokeWidth={0.12} />
      <rect x={X(g)} y={Y(-1.5)} width={0.5} height={3} fill="none" stroke="#fff" strokeWidth={0.12} />
      {data?.arrows.map((a) => (
        <line
          key={a.id}
          x1={X(a.points[0])}
          y1={Y(a.points[1])}
          x2={X(a.points[2])}
          y2={Y(a.points[3])}
          stroke={a.kind === "pass" ? "#ffd600" : a.kind === "shot" ? "#ff5252" : "#fff"}
          strokeWidth={0.18}
          strokeDasharray={a.kind === "pass" ? "0.5 0.35" : undefined}
          opacity={0.9}
        />
      ))}
      {data?.tokens.map((tok) => {
        const isBall = tok.kind === "ball";
        const fill = isBall ? "#ffd600" : tok.kind.endsWith("gk") ? "#d32f2f" : tok.kind === "own" ? "#ffffff" : "#0b2a5b";
        const textFill = tok.kind === "own" ? "#0b2a5b" : "#fff";
        return (
          <g key={tok.id} style={{ transform: `translate(${X(tok.x)}px, ${Y(tok.y)}px)`, transition }}>
            <circle r={isBall ? 0.32 : 0.6} fill={fill} stroke={isBall ? "#7a5d00" : "#fff"} strokeWidth={0.08} />
            {!isBall && tok.cap != null ? (
              <text textAnchor="middle" dominantBaseline="central" fontSize={0.65} fontWeight={700} fill={textFill}>
                {tok.cap}
              </text>
            ) : null}
          </g>
        );
      })}
    </svg>
  );
}
