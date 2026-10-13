"use client";

const BARS = 41;

// Fixed per-bar variation so the wave looks organic but never jitters between renders.
const SEED = Array.from({ length: BARS }, (_, i) => {
  const x = Math.sin(i * 12.9898) * 43758.5453;
  return x - Math.floor(x);
});

/** Bell-shaped envelope: bars in the middle swing the most. */
const envelope = (i) => {
  const c = (i - (BARS - 1) / 2) / ((BARS - 1) / 2);
  return Math.exp(-3.2 * c * c);
};

export default function MicWave({ status, level = 0 }) {
  const speaking = status === "speaking";
  const listening = status === "listening";
  const waiting = status === "thinking" || status === "connecting";
  const live = listening;

  // mic RMS is small (0 - ~0.3); stretch it so ordinary speech fills the wave
  const drive = Math.min(1, level * 5.5);

  return (
    <div className="relative flex h-72 w-full max-w-xl items-center justify-center" aria-hidden="true">
      {(speaking || listening) && (
        <>
          <span className="pulse-ring absolute h-44 w-44 rounded-full bg-tide/20" />
          <span className="pulse-ring absolute h-44 w-44 rounded-full bg-tide/20" style={{ animationDelay: "1.1s" }} />
        </>
      )}
      <div className="relative flex h-full w-full items-center justify-center gap-[5px]">
        {SEED.map((r, i) => {
          const env = envelope(i);
          const base = {
            height: "100%",
            width: "6px",
            borderRadius: "999px",
            background: speaking ? "#1f6f78" : listening ? "#13202e" : "#8aa3b0",
          };

          if (live) {
            const h = 0.1 + Math.min(1, drive * env * (0.55 + r * 0.9));
            return (
              <span
                key={i}
                className="wave-bar wave-live"
                style={{ ...base, transform: `scaleY(${h})`, opacity: 0.55 + env * 0.45 }}
              />
            );
          }

          const animated = speaking || waiting;
          return (
            <span
              key={i}
              className={`wave-bar ${animated ? "wave-animated" : ""}`}
              style={{
                ...base,
                "--lo": speaking ? 0.12 + r * 0.12 : 0.1,
                "--hi": speaking ? 0.35 + env * (0.55 + r * 0.45) : 0.1 + env * 0.22,
                "--dur": speaking ? `${0.55 + r * 0.55}s` : `${1.8 + r * 0.8}s`,
                "--delay": `${-r * 1.2}s`,
                opacity: 0.45 + env * 0.55,
              }}
            />
          );
        })}
      </div>
    </div>
  );
}
