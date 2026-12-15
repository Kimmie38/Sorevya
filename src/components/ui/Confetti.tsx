"use client";

import { useMemo, type CSSProperties } from "react";

const colors = ["#fccc0c", "#fc9c0c", "#fce454", "#c026d3", "#9c0cb4", "#f80c23", "#fff4c2"];

/** A one-off burst of confetti hearts and ribbons (CSS only). Mount it to fire. */
export function Confetti({ pieces = 70 }: { pieces?: number }) {
  const bits = useMemo(
    () =>
      Array.from({ length: pieces }, (_, i) => {
        // Deterministic pseudo-random so re-renders don't reshuffle
        const r = (n: number) => {
          const x = Math.sin(i * 9301 + n * 49297) * 233280;
          return x - Math.floor(x);
        };
        return {
          left: r(1) * 100,
          delay: r(2) * 0.6,
          dur: 2.2 + r(3) * 1.8,
          drift: (r(4) - 0.5) * 220,
          spin: (r(5) - 0.5) * 1080,
          size: 6 + r(6) * 8,
          color: colors[i % colors.length],
          heart: i % 5 === 0,
        };
      }),
    [pieces],
  );

  return (
    <div aria-hidden="true" className="pointer-events-none fixed inset-0 z-[65] overflow-hidden">
      {bits.map((b, i) => (
        <span
          key={i}
          className="absolute -top-6 block animate-[confetti-fall_var(--dur)_cubic-bezier(0.2,0.6,0.4,1)_var(--delay)_both]"
          style={
            {
              left: `${b.left}%`,
              "--dur": `${b.dur}s`,
              "--delay": `${b.delay}s`,
              "--drift": `${b.drift}px`,
              "--spin": `${b.spin}deg`,
            } as CSSProperties
          }
        >
          {b.heart ? (
            <svg width={b.size * 1.6} height={b.size * 1.6} viewBox="0 0 24 24" fill={b.color}>
              <path d="M12 21s-8-4.9-8-11a4.6 4.6 0 0 1 8-3 4.6 4.6 0 0 1 8 3c0 6.1-8 11-8 11Z" />
            </svg>
          ) : (
            <span className="block rounded-sm" style={{ width: b.size, height: b.size * 0.45, background: b.color }} />
          )}
        </span>
      ))}
    </div>
  );
}
