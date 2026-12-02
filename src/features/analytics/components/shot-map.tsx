import type { StatEvent } from "../domain/stats";

const COLORS: Record<string, string> = {
  goal: "#22c55e",
  saved: "#60a5fa",
  missed: "#cbd5e1",
  post: "#a78bfa",
  blocked: "#f59e0b",
};

/**
 * Shot map on the attacked half (goal on the right). Opponent shots are
 * mirrored so NOV's goal is also on the right when `side = opponent`.
 * Positions in metres from the halfway line (x) and the centre line (y).
 */
export function ShotMap({ shots, length = 25, label }: { shots: StatEvent[]; length?: number; label: string }) {
  const half = length / 2;
  const w = 20;
  const located = shots.filter((s) => s.location_x != null && s.location_y != null);
  return (
    <svg viewBox={`0 0 ${half + 1} ${w}`} className="w-full rounded-md" role="img" aria-label={label}>
      <rect x={0} y={0} width={half + 1} height={w} fill="#1f78b4" />
      {[
        [half - 6, "#43a047"],
        [half - 5, "#fdd835"],
        [half - 2, "#e53935"],
        [half, "#fff"],
      ].map(([x, c]) => (
        <line key={String(x)} x1={x as number} x2={x as number} y1={0} y2={w} stroke={c as string} strokeWidth={0.1} />
      ))}
      <line x1={0} x2={0} y1={0} y2={w} stroke="#fff" strokeWidth={0.2} strokeDasharray="0.5 0.3" />
      <rect x={half} y={w / 2 - 1.5} width={0.5} height={3} fill="none" stroke="#fff" strokeWidth={0.12} />
      {located.map((s, i) => {
        const sign = s.side === "own" ? 1 : -1;
        const x = Math.abs((s.location_x ?? 0) * sign);
        const y = (s.location_y ?? 0) * sign + w / 2;
        return (
          <circle
            key={i}
            cx={x}
            cy={y}
            r={s.shot_outcome === "goal" ? 0.42 : 0.32}
            fill={COLORS[s.shot_outcome ?? "missed"]}
            stroke="#0b1220"
            strokeWidth={0.06}
            opacity={0.9}
          >
            <title>{s.shot_outcome}</title>
          </circle>
        );
      })}
    </svg>
  );
}

export const SHOT_COLORS = COLORS;
