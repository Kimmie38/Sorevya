/**
 * Floating hearts & sparkles rising through a section (pure CSS, no JS).
 * Positions are fixed (not random) so server and client markup match.
 */
const items = [
  { left: "6%", size: 14, delay: 0, dur: 11, kind: "heart" },
  { left: "14%", size: 8, delay: 3.5, dur: 9, kind: "dot" },
  { left: "23%", size: 18, delay: 6, dur: 13, kind: "spark" },
  { left: "35%", size: 10, delay: 1.5, dur: 10, kind: "heart" },
  { left: "48%", size: 7, delay: 8, dur: 12, kind: "dot" },
  { left: "57%", size: 16, delay: 4.5, dur: 14, kind: "heart" },
  { left: "66%", size: 9, delay: 0.8, dur: 9.5, kind: "spark" },
  { left: "74%", size: 12, delay: 7, dur: 11.5, kind: "dot" },
  { left: "83%", size: 20, delay: 2.5, dur: 13.5, kind: "heart" },
  { left: "92%", size: 10, delay: 5.5, dur: 10.5, kind: "spark" },
] as const;

export function Particles({ className = "" }: { className?: string }) {
  return (
    <div aria-hidden="true" className={`pointer-events-none absolute inset-0 overflow-hidden ${className}`}>
      {items.map((p, i) => (
        <span
          key={i}
          className="absolute -bottom-8 animate-rise"
          style={{ left: p.left, animationDelay: `${p.delay}s`, animationDuration: `${p.dur}s` }}
        >
          {p.kind === "heart" && (
            <svg width={p.size} height={p.size} viewBox="0 0 24 24" className={i % 3 === 0 ? "fill-heart-500/70" : "fill-gold-300/60"}>
              <path d="M12 21s-8-4.9-8-11a4.6 4.6 0 0 1 8-3 4.6 4.6 0 0 1 8 3c0 6.1-8 11-8 11Z" />
            </svg>
          )}
          {p.kind === "spark" && (
            <svg width={p.size} height={p.size} viewBox="0 0 24 24" className="fill-royal-200/60">
              <path d="M12 2l2.2 7.8L22 12l-7.8 2.2L12 22l-2.2-7.8L2 12l7.8-2.2Z" />
            </svg>
          )}
          {p.kind === "dot" && (
            <span className="block rounded-full bg-gold-200/50 blur-[1px]" style={{ width: p.size, height: p.size }} />
          )}
        </span>
      ))}
    </div>
  );
}
