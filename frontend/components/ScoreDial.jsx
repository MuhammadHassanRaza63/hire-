export default function ScoreDial({ value, label, size = 132 }) {
  const stroke = 10;
  const r = (size - stroke) / 2;
  const circ = 2 * Math.PI * r;
  const pct = Math.max(0, Math.min(100, value ?? 0));
  const color = pct >= 70 ? "#2f7a4f" : pct >= 50 ? "#e8a33d" : "#b4432f";

  return (
    <div className="flex flex-col items-center gap-2">
      <div className="relative" style={{ width: size, height: size }}>
        <svg width={size} height={size} className="-rotate-90">
          <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="#dde3e9" strokeWidth={stroke} />
          <circle
            cx={size / 2} cy={size / 2} r={r} fill="none" stroke={color} strokeWidth={stroke}
            strokeLinecap="round" strokeDasharray={circ} strokeDashoffset={circ * (1 - pct / 100)}
          />
        </svg>
        <div className="absolute inset-0 flex items-center justify-center font-display text-4xl font-semibold text-ink">
          {value == null ? "-" : pct}
        </div>
      </div>
      <div className="text-sm text-slate2">{label}</div>
    </div>
  );
}
