"use client";
import { useState } from "react";
import Icon from "../Icon";

/**
 * FAQ list: hovering a question shows its answer and moving away hides it again.
 * Tap (touch screens) and keyboard focus open it too; tapping or tabbing elsewhere closes it.
 */
export default function Faq({ items }) {
  const [open, setOpen] = useState(null);

  return (
    <div className="space-y-3" onMouseLeave={() => setOpen(null)}>
      {items.map(([q, a], i) => {
        const isOpen = open === i;
        const id = `faq-${i}`;
        return (
          <div
            key={q}
            onMouseEnter={() => setOpen(i)}
            onMouseLeave={() => setOpen(null)}
            className={`rounded-2xl border bg-white shadow-card transition ${isOpen ? "border-mint/50 shadow-lift" : "border-mist"}`}
          >
            <h3>
              <button
                type="button"
                aria-expanded={isOpen}
                aria-controls={id}
                onClick={() => setOpen(i)}
                onFocus={() => setOpen(i)}
                onBlur={() => setOpen((cur) => (cur === i ? null : cur))}
                className="flex w-full items-center justify-between gap-4 p-5 text-left font-semibold"
              >
                {q}
                <Icon name="chevronDown" strokeWidth={2}
                  className={`h-5 w-5 flex-none text-mint-dark transition-transform duration-300 ${isOpen ? "rotate-180" : ""}`} />
              </button>
            </h3>
            {/* grid-rows trick animates to the answer's natural height */}
            <div id={id} role="region"
              className={`grid transition-[grid-template-rows,opacity] duration-300 ease-out ${isOpen ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0"}`}>
              <div className="overflow-hidden">
                <p className="px-5 pb-5 leading-relaxed text-slate2">{a}</p>
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}
