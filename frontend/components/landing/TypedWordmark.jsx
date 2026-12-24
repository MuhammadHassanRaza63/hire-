"use client";
import { useEffect, useState } from "react";

const WORD = "HirePlus";
const SPLIT = 4; // "Hire" | "Plus"
const TYPE_MS = 170;   // per letter while writing
const ERASE_MS = 70;   // per letter while erasing
const HOLD_MS = 1800;  // full word stays on screen
const GAP_MS = 500;    // empty pause before writing again

/**
 * Giant faded "HirePlus" at the foot of the landing page. It writes itself letter by
 * letter ("Hire", then "Plus"), holds, erases, and starts over. Letters that are not
 * written yet stay in the layout (invisible), so nothing around it moves.
 */
export default function TypedWordmark() {
  const [count, setCount] = useState(WORD.length);
  const [erasing, setErasing] = useState(false);

  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return; // keep the full word
    let n = 0;
    let back = false;
    let timer;
    setCount(0);
    const tick = () => {
      if (!back) {
        n += 1;
        setCount(n);
        if (n === WORD.length) { back = true; setErasing(true); timer = setTimeout(tick, HOLD_MS); return; }
        // short beat between "Hire" and "Plus"
        timer = setTimeout(tick, n === SPLIT ? TYPE_MS * 2.5 : TYPE_MS);
      } else {
        n -= 1;
        setCount(n);
        if (n === 0) { back = false; setErasing(false); timer = setTimeout(tick, GAP_MS); return; }
        timer = setTimeout(tick, ERASE_MS);
      }
    };
    timer = setTimeout(tick, GAP_MS);
    return () => clearTimeout(timer);
  }, []);

  return (
    <div className="relative select-none overflow-hidden" aria-label={WORD} role="img">
      <p
        aria-hidden="true"
        className="whitespace-nowrap font-display font-bold leading-[0.8] tracking-[-0.04em]"
        style={{ fontSize: "min(24vw, 25rem)", marginBottom: "-0.12em" }}
      >
        {WORD.split("").map((ch, i) => (
          <span key={i} className="contents">
            {i === count && <Caret />}
            <span
              className={`inline-block bg-gradient-to-b bg-clip-text text-transparent transition-all duration-300 ease-out ${
                i < SPLIT ? "from-white/[0.17] to-white/[0.03]" : "from-mint-bright/[0.22] to-mint/[0.03]"
              } ${i < count ? "translate-y-0 opacity-100" : "translate-y-[0.08em] opacity-0"}`}
            >
              {ch}
            </span>
          </span>
        ))}
        {count === WORD.length && <Caret blink={erasing} />}
      </p>
    </div>
  );
}

/** Zero-width caret, so moving it never shifts the letters. */
function Caret({ blink = false }) {
  return (
    <span className="relative inline-block w-0 align-baseline" aria-hidden="true">
      <span className={`absolute bottom-[0.06em] left-[0.02em] h-[0.62em] w-[0.035em] rounded-full bg-mint-bright/40 ${blink ? "animate-pulse" : ""}`} />
    </span>
  );
}
