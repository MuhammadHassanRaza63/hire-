/** Soft wave that ends a dark band. `fill` must match the colour of the section below. */
export default function Wave({ fill = "#f3f6f7", className = "h-16 sm:h-24" }) {
  return (
    <svg viewBox="0 0 1440 120" preserveAspectRatio="none" className={`pointer-events-none absolute inset-x-0 bottom-0 w-full ${className}`} aria-hidden="true">
      <path d="M0 70 C 240 130 480 10 760 40 C 1040 70 1200 110 1440 50 L1440 120 L0 120 Z" fill={fill} />
      <path d="M0 78 C 260 128 520 22 780 48 C 1050 76 1220 112 1440 60" fill="none" stroke="#3fe3a4" strokeOpacity="0.55" strokeWidth="2" />
    </svg>
  );
}
