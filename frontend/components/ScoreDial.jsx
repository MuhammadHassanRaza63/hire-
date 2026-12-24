export const scoreColor = (pct) => (pct >= 70 ? "#2f7a4f" : pct >= 50 ? "#d08f2a" : "#b4432f");
export const scoreWord = (pct) => (pct >= 80 ? "Excellent" : pct >= 70 ? "Strong" : pct >= 50 ? "Mixed" : "Weak");

export default function ScoreDial({ value, label, size = 140 }) {
  const stroke = 11;
  const r = (size - stroke) / 2;
  const circ = 2 * Math.PI * r;
  const pct = Math.max(0, Math.min(100, value ?? 0));
  const color = scoreColor(pct);

  return (
    <div className="flex flex-col items-center gap-3">
      <div className="relative" style={{ width: size, height: size }}>
        <svg width={size} height={size} className="-rotate-90" aria-hidden="true">
          <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="#edf1f4" strokeWidth={stroke} />
          <circle
            cx={size / 2} cy={size / 2} r={r} fill="none" stroke={color} strokeWidth={stroke}
            strokeLinecap="round" strokeDasharray={circ} strokeDashoffset={circ * (1 - pct / 100)}
            style={{ transition: "stroke-dashoffset 0.8s ease-out" }}
          />
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center">
          <span className="font-display text-4xl font-semibold tabular-nums text-ink">{value == null ? "-" : pct}</span>
          {value != null && <span className="text-[11px] font-medium" style={{ color }}>{scoreWord(pct)}</span>}
        </div>
      </div>
      <div className="text-sm font-medium text-slate2">{label}</div>
    </div>
  );
}

/** Compact horizontal score for tables. */
export function ScoreBar({ value }) {
  if (value == null) return <span className="text-slate2/60">-</span>;
  const pct = Math.max(0, Math.min(100, value));
  return (
    <div className="flex items-center gap-2.5">
      <span className="w-7 text-right text-sm font-semibold tabular-nums">{pct}</span>
      <span className="h-1.5 w-16 overflow-hidden rounded-full bg-fog">
        <span className="block h-full rounded-full" style={{ width: `${pct}%`, background: scoreColor(pct) }} />
      </span>
    </div>
  );
}
