import Wave from "./Wave";

/**
 * Dark navy band at the top of an app page, ending in the landing page's wave.
 * Content placed after it can overlap the wave with a negative top margin.
 */
export default function PageHero({ children, className = "max-w-7xl", pad = "pb-24 sm:pb-28" }) {
  return (
    <section className={`backdrop-ink relative overflow-hidden text-white print:hidden ${pad}`}>
      <div className="grid-lines pointer-events-none absolute inset-0 opacity-60" />
      <div className={`relative mx-auto px-4 pt-8 sm:px-6 ${className}`}>{children}</div>
      <Wave className="h-12 sm:h-20" />
    </section>
  );
}
