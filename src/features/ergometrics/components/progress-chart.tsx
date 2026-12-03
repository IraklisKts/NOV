/**
 * Small server-rendered SVG line chart for test progression. Values are drawn
 * so that "better" is always up (the y-axis is flipped for lower-is-better tests).
 */
export type Series = { label: string; color: string; points: { date: string; value: number }[]; dashed?: boolean };

export function ProgressChart({
  series,
  better,
  format,
  formatDate,
  label,
  reference,
}: {
  series: Series[];
  /** horizontal line, e.g. the club target */
  reference?: { value: number; label: string };
  better: "lower" | "higher";
  format: (v: number) => string;
  formatDate: (d: string) => string;
  label: string;
}) {
  const all = series.flatMap((s) => s.points);
  if (all.length === 0) return null;
  const dates = [...new Set(all.map((p) => p.date))].sort();
  const values = [...all.map((p) => p.value), ...(reference ? [reference.value] : [])];
  let lo = Math.min(...values);
  let hi = Math.max(...values);
  if (lo === hi) {
    lo -= 1;
    hi += 1;
  }
  const pad = (hi - lo) * 0.1;
  lo -= pad;
  hi += pad;

  const W = 640;
  const H = 240;
  const L = 56;
  const R = 12;
  const T = 12;
  const B = 32;
  const x = (d: string) => (dates.length === 1 ? (L + W - R) / 2 : L + (dates.indexOf(d) / (dates.length - 1)) * (W - L - R));
  const y = (v: number) => {
    const f = (v - lo) / (hi - lo);
    return better === "higher" ? T + (1 - f) * (H - T - B) : T + f * (H - T - B);
  };
  const ticks = Array.from({ length: 4 }, (_, i) => lo + ((hi - lo) * (i + 0.5)) / 4);
  const step = Math.max(1, Math.ceil(dates.length / 6));

  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="h-auto w-full" role="img" aria-label={label}>
      {ticks.map((v) => (
        <g key={v}>
          <line x1={L} x2={W - R} y1={y(v)} y2={y(v)} stroke="currentColor" strokeOpacity={0.12} />
          <text x={L - 6} y={y(v)} textAnchor="end" dominantBaseline="central" fontSize={11} fill="currentColor" opacity={0.6}>
            {format(v)}
          </text>
        </g>
      ))}
      {dates.map((d, i) =>
        i % step === 0 || i === dates.length - 1 ? (
          <text
            key={d}
            x={x(d)}
            y={H - 10}
            textAnchor={dates.length > 1 && i === 0 ? "start" : dates.length > 1 && i === dates.length - 1 ? "end" : "middle"}
            fontSize={11}
            fill="currentColor"
            opacity={0.6}
          >
            {formatDate(d)}
          </text>
        ) : null,
      )}
      {reference ? (
        <g>
          <line
            x1={L}
            x2={W - R}
            y1={y(reference.value)}
            y2={y(reference.value)}
            stroke="#16a34a"
            strokeOpacity={0.7}
            strokeDasharray="2 4"
            strokeWidth={1.5}
          />
          <text x={W - R} y={y(reference.value) - 4} textAnchor="end" fontSize={11} fill="#16a34a">
            {`${reference.label} ${format(reference.value)}`}
          </text>
        </g>
      ) : null}
      {series.map((s) => {
        const pts = [...s.points].sort((a, b) => a.date.localeCompare(b.date));
        return (
          <g key={s.label}>
            <polyline
              points={pts.map((p) => `${x(p.date)},${y(p.value)}`).join(" ")}
              fill="none"
              stroke={s.color}
              strokeWidth={2.5}
              strokeDasharray={s.dashed ? "6 5" : undefined}
              strokeLinejoin="round"
            />
            {pts.map((p) => (
              <circle key={p.date} cx={x(p.date)} cy={y(p.value)} r={3.5} fill={s.color}>
                <title>{`${s.label} · ${formatDate(p.date)} · ${format(p.value)}`}</title>
              </circle>
            ))}
          </g>
        );
      })}
    </svg>
  );
}
