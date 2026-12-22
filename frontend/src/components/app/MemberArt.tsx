"use client";

/**
 * Member picture. Seeds 100+ are demo photos (lib/photos.ts); lower seeds, or a photo
 * that fails to load, draw an abstract portrait in brand colours.
 */
import { useId, useState } from "react";
import { memberPhotos } from "@/lib/photos";

const palettes = [
  ["#c026d3", "#4e0a62"],
  ["#9c0cb4", "#2a0838"],
  ["#e46c0c", "#6c0c84"],
  ["#7a0c96", "#13051b"],
  ["#d9468f", "#4e0a62"],
  ["#fc9c0c", "#7a0c96"],
];

const gold = [
  ["#fce454", "#fcb40c", "#e46c0c"],
  ["#fff4c2", "#fccc0c", "#fc9c0c"],
  ["#fcb40c", "#fc9c0c", "#cc540c"],
];

export function MemberArt({ seed, className = "", blur = false }: { seed: number; className?: string; blur?: boolean }) {
  const [failed, setFailed] = useState(false);
  const photo = memberPhotos[seed];
  if (photo && !failed) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={photo}
        alt=""
        aria-hidden="true"
        draggable={false}
        loading="lazy"
        decoding="async"
        referrerPolicy="no-referrer"
        onError={() => setFailed(true)}
        className={`h-full w-full object-cover ${blur ? "scale-110 blur-2xl" : ""} ${className}`}
      />
    );
  }
  return <ArtSvg seed={seed % 100} className={className} blur={blur} />;
}

function ArtSvg({ seed, className = "", blur = false }: { seed: number; className?: string; blur?: boolean }) {
  const [a, b] = palettes[seed % palettes.length];
  const g = gold[seed % gold.length];
  const hair = seed % 4;
  // Unique per instance: shared SVG ids break when another copy is hidden (display:none)
  const id = `ma${useId().replace(/[^a-zA-Z0-9]/g, "")}`;
  const tilt = ((seed * 37) % 9) - 4;

  return (
    <svg viewBox="0 0 300 380" preserveAspectRatio="xMidYMid slice" className={`h-full w-full ${className}`} aria-hidden="true">
      <defs>
        <radialGradient id={`${id}-bg`} cx={0.25 + (seed % 3) * 0.2} cy="0.2" r="1">
          <stop offset="0" stopColor={a} />
          <stop offset="0.55" stopColor={b} />
          <stop offset="1" stopColor="#0b0310" />
        </radialGradient>
        <linearGradient id={`${id}-g`} x1="0" x2="1" y1="0" y2="1">
          <stop offset="0" stopColor={g[0]} />
          <stop offset="0.55" stopColor={g[1]} />
          <stop offset="1" stopColor={g[2]} />
        </linearGradient>
        {blur && (
          <filter id={`${id}-blur`}>
            <feGaussianBlur stdDeviation="18" />
          </filter>
        )}
      </defs>
      <rect width="300" height="380" fill={`url(#${id}-bg)`} />
      <circle cx={60 + (seed % 5) * 40} cy={70} r="80" fill="#fc9c0c" opacity="0.14" />
      <g fill={`url(#${id}-g)`} transform={`rotate(${tilt} 150 200)`} filter={blur ? `url(#${id}-blur)` : undefined}>
        {/* hair behind */}
        {hair === 1 && <path d="M98 150c-6-70 110-82 108-6 4 46-8 96-14 120H112c-8-30-16-70-14-114Z" opacity="0.85" />}
        {hair === 3 && <circle cx="150" cy="118" r="70" opacity="0.8" />}
        {/* head + neck */}
        <ellipse cx="150" cy="150" rx="48" ry="56" />
        <rect x="132" y="196" width="36" height="34" rx="12" />
        {/* hair on top */}
        {hair === 0 && <path d="M102 140c0-46 30-66 52-66s46 18 46 56c-16-20-50-26-98 10Z" />}
        {hair === 2 && <circle cx="172" cy="84" r="20" />}
        {/* shoulders */}
        <path d="M50 380c0-100 44-150 100-150s100 50 100 150Z" />
      </g>
    </svg>
  );
}
