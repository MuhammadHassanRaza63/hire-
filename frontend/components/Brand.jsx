/** The HirePlus mark (an H with a plus) and wordmark. */
export function LogoMark({ className = "h-8 w-8", light = false }) {
  return (
    <span
      className={`inline-flex flex-none items-center justify-center rounded-[10px] ${
        light ? "bg-white/10 ring-1 ring-white/15" : "bg-tide shadow-glow"
      } ${className}`}
      aria-hidden="true"
    >
      <svg viewBox="0 0 64 64" className="h-[62%] w-[62%]" fill={light ? "#5fbfc9" : "#fff"}>
        <rect x="4" y="12" width="8" height="40" rx="2.5" />
        <rect x="24" y="12" width="8" height="40" rx="2.5" />
        <rect x="4" y="28" width="28" height="8" rx="2.5" />
        <rect x="45" y="18" width="7" height="28" rx="2.5" />
        <rect x="34.5" y="28.5" width="28" height="7" rx="2.5" />
      </svg>
    </span>
  );
}

export function Wordmark({ light = false, size = "text-lg" }) {
  return (
    <span className={`inline-flex items-center gap-2.5 font-display font-semibold tracking-tight ${size} ${light ? "text-white" : "text-ink"}`}>
      <LogoMark light={light} />
      <span>
        Hire<span className={light ? "text-tide-bright" : "text-tide"}>Plus</span>
      </span>
    </span>
  );
}

const AVATAR_TONES = [
  "bg-tide-light text-tide-dark",
  "bg-[#fdf0dc] text-[#8a5a00]",
  "bg-[#e7f2ea] text-pine",
  "bg-[#efe9fb] text-[#5b3fa3]",
  "bg-[#fbe9e5] text-brick",
  "bg-[#e6eef8] text-[#2c5282]",
];

/** Initials in a colour picked from the name, so each candidate keeps the same colour. */
export function Avatar({ name = "", size = "h-9 w-9 text-sm" }) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  const initials = ((parts[0]?.[0] || "") + (parts.length > 1 ? parts[parts.length - 1][0] : "")).toUpperCase() || "?";
  let hash = 0;
  for (const ch of name) hash = (hash * 31 + ch.charCodeAt(0)) >>> 0;
  return (
    <span className={`inline-flex flex-none items-center justify-center rounded-full font-semibold ${AVATAR_TONES[hash % AVATAR_TONES.length]} ${size}`} aria-hidden="true">
      {initials}
    </span>
  );
}
