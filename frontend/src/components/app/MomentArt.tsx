"use client";

import { useId, useState } from "react";
import { scenePhotos } from "@/lib/photos";

/**
 * Illustrated "moment" scenes (food, coffee, sunsets, gigs…) used for the demo feed,
 * so no real people's photos are shown. Real uploads replace these.
 */
export type Scene = "brunch" | "coffee" | "sunset" | "gig" | "beach" | "city" | "pizza" | "hike" | "cocktail" | "books" | "walk" | "karaoke";

export const scenes: Scene[] = ["brunch", "coffee", "sunset", "gig", "beach", "city", "pizza", "hike", "cocktail", "books"];

export function MomentArt({ scene, className = "", blur = false }: { scene: Scene; className?: string; blur?: boolean }) {
  const [failed, setFailed] = useState(false);
  const photo = scenePhotos[scene];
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
  return <SceneSvg scene={scene} className={className} blur={blur} />;
}

function SceneSvg({ scene, className = "", blur = false }: { scene: Scene; className?: string; blur?: boolean }) {
  const id = `mo${useId().replace(/[^a-zA-Z0-9]/g, "")}`;
  return (
    <svg viewBox="0 0 400 400" preserveAspectRatio="xMidYMid slice" className={`h-full w-full ${className}`} aria-hidden="true">
      <defs>
        <linearGradient id={`${id}-sky`} x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" stopColor={sky[scene][0]} />
          <stop offset="1" stopColor={sky[scene][1]} />
        </linearGradient>
        <linearGradient id={`${id}-gold`} x1="0" x2="1" y1="0" y2="1">
          <stop offset="0" stopColor="#fce454" />
          <stop offset="0.6" stopColor="#fcb40c" />
          <stop offset="1" stopColor="#e46c0c" />
        </linearGradient>
        <radialGradient id={`${id}-glow`} cx="0.5" cy="0.5" r="0.5">
          <stop offset="0" stopColor="#fff4c2" stopOpacity="0.9" />
          <stop offset="1" stopColor="#fff4c2" stopOpacity="0" />
        </radialGradient>
        {blur && (
          <filter id={`${id}-b`}>
            <feGaussianBlur stdDeviation="22" />
          </filter>
        )}
      </defs>
      <g filter={blur ? `url(#${id}-b)` : undefined}>
        <rect width="400" height="400" fill={`url(#${id}-sky)`} />
        {draw(scene, id)}
      </g>
    </svg>
  );
}

const sky: Record<Scene, [string, string]> = {
  brunch: ["#4e0a62", "#c026d3"],
  coffee: ["#2a0838", "#7a0c96"],
  sunset: ["#fc9c0c", "#6c0c84"],
  gig: ["#0b0310", "#4e0a62"],
  beach: ["#fcb40c", "#9c0cb4"],
  city: ["#13051b", "#6c0c84"],
  pizza: ["#7a0c96", "#2a0838"],
  hike: ["#e46c0c", "#4e0a62"],
  cocktail: ["#2a0838", "#c026d3"],
  books: ["#4e0a62", "#13051b"],
  walk: ["#e46c0c", "#4e0a62"],
  karaoke: ["#0b0310", "#4e0a62"],
};

function draw(scene: Scene, id: string) {
  const g = `url(#${id}-gold)`;
  switch (scene) {
    case "brunch":
      return (
        <>
          <ellipse cx="200" cy="300" rx="190" ry="60" fill="#13051b" opacity="0.5" />
          <circle cx="200" cy="250" r="120" fill="#fbf7f0" opacity="0.95" />
          <circle cx="200" cy="250" r="96" fill="#fff4c2" />
          <ellipse cx="170" cy="240" rx="42" ry="34" fill="#fffdf8" />
          <circle cx="172" cy="238" r="16" fill={g} />
          <rect x="215" y="215" width="70" height="26" rx="10" fill="#cc540c" transform="rotate(-12 250 228)" />
          <rect x="215" y="255" width="70" height="26" rx="10" fill="#e46c0c" transform="rotate(-8 250 268)" />
          <circle cx="200" cy="300" r="8" fill="#34d399" />
          <circle cx="216" cy="296" r="6" fill="#34d399" />
          <path d="M330 90c0 30-20 40-20 40s-20-10-20-40a20 20 0 0 1 40 0Z" fill="#f80c23" opacity="0.8" />
        </>
      );
    case "coffee":
      return (
        <>
          <circle cx="300" cy="90" r="70" fill={`url(#${id}-glow)`} />
          <rect x="0" y="290" width="400" height="110" fill="#13051b" opacity="0.6" />
          <path d="M120 170h150l-14 140a24 24 0 0 1-24 22h-74a24 24 0 0 1-24-22Z" fill="#fbf7f0" />
          <path d="M270 200h18a30 30 0 0 1 0 60h-24" fill="none" stroke="#fbf7f0" strokeWidth="14" />
          <ellipse cx="195" cy="172" rx="75" ry="14" fill="#7a3b0c" />
          <path d="M185 168c10-6 22-6 30 0-8 6-20 6-30 0Z" fill="#fff4c2" />
          <path d="M170 140c-10-20 10-30 0-50M200 135c-10-20 10-30 0-50M230 140c-10-20 10-30 0-50" stroke="#fff4c2" strokeWidth="6" fill="none" strokeLinecap="round" opacity="0.6" />
        </>
      );
    case "sunset":
      return (
        <>
          <circle cx="200" cy="230" r="90" fill={g} />
          <circle cx="200" cy="230" r="150" fill={`url(#${id}-glow)`} opacity="0.5" />
          <path d="M0 260c60-30 120-30 200 0s140 30 200 0v140H0Z" fill="#4e0a62" />
          <path d="M0 300c80-25 150-25 220 0s130 20 180 0v100H0Z" fill="#2a0838" />
          <path d="M60 270h70M150 290h110M270 275h80" stroke="#fce454" strokeWidth="4" strokeLinecap="round" opacity="0.6" />
        </>
      );
    case "gig":
    case "karaoke":
      return (
        <>
          <path d="M80 0 30 260h100Z" fill="#fce454" opacity="0.25" />
          <path d="M320 0l50 260H270Z" fill="#c026d3" opacity="0.3" />
          <path d="M200 0l-50 240h100Z" fill="#fc9c0c" opacity="0.25" />
          <rect x="0" y="250" width="400" height="30" fill="#13051b" />
          {[40, 90, 140, 190, 240, 290, 340].map((x, i) => (
            <g key={x} fill="#0b0310">
              <circle cx={x} cy={318 - (i % 2) * 12} r="20" />
              <rect x={x - 26} y={330 - (i % 2) * 12} width="52" height="80" rx="20" />
            </g>
          ))}
          <path d="M120 300l-10-60M280 296l14-62" stroke="#0b0310" strokeWidth="12" strokeLinecap="round" />
          {[60, 170, 300, 350].map((x) => (
            <circle key={x} cx={x} cy={60 + (x % 70)} r="4" fill="#fff4c2" />
          ))}
        </>
      );
    case "beach":
      return (
        <>
          <circle cx="300" cy="110" r="50" fill="#fff4c2" />
          <rect y="220" width="400" height="80" fill="#6c0c84" />
          <path d="M0 230c40 10 80 10 120 0s80-10 120 0 80 10 160 0" stroke="#e07af0" strokeWidth="5" fill="none" opacity="0.7" />
          <path d="M0 290c100-30 300-30 400 0v110H0Z" fill="#fcb40c" />
          <path d="M90 300V180" stroke="#2a0838" strokeWidth="8" />
          <path d="M90 180c-50 0-70 30-70 30h140s-20-30-70-30Z" fill="#f80c23" />
          <rect x="230" y="320" width="90" height="10" rx="5" fill="#2a0838" opacity="0.4" />
        </>
      );
    case "city":
      return (
        <>
          <circle cx="320" cy="80" r="26" fill="#fff4c2" />
          {[
            [10, 180, 60],
            [80, 120, 50],
            [140, 200, 70],
            [220, 90, 60],
            [290, 160, 50],
            [345, 130, 55],
          ].map(([x, top, w]) => (
            <g key={x}>
              <rect x={x} y={top} width={w} height={400 - top} fill="#0b0310" />
              {Array.from({ length: 8 }).map((_, r) =>
                Array.from({ length: 3 }).map((__, c) => (
                  <rect key={`${r}-${c}`} x={x + 8 + c * (w / 3.4)} y={top + 14 + r * 26} width="8" height="12" fill={(r + c + x) % 3 ? "#fccc0c" : "#4e0a62"} opacity="0.8" />
                )),
              )}
            </g>
          ))}
          <rect y="340" width="400" height="60" fill="#c026d3" opacity="0.25" />
        </>
      );
    case "pizza":
      return (
        <>
          <circle cx="200" cy="210" r="150" fill="#cc540c" />
          <circle cx="200" cy="210" r="130" fill="#fccc0c" />
          {[
            [150, 160],
            [250, 170],
            [200, 230],
            [140, 260],
            [260, 260],
            [205, 140],
          ].map(([x, y]) => (
            <circle key={`${x}${y}`} cx={x} cy={y} r="20" fill="#f80c23" opacity="0.85" />
          ))}
          {[
            [175, 200],
            [235, 215],
            [185, 285],
          ].map(([x, y]) => (
            <ellipse key={`${x}${y}`} cx={x} cy={y} rx="10" ry="5" fill="#34d399" />
          ))}
          <path d="M200 210 340 140M200 210 340 280M200 210 60 140" stroke="#cc540c" strokeWidth="4" opacity="0.5" />
        </>
      );
    case "hike":
    case "walk":
      return (
        <>
          <circle cx="110" cy="100" r="40" fill="#fff4c2" />
          <path d="M0 300 120 140l90 110 70-80 120 130v100H0Z" fill="#4e0a62" />
          <path d="M120 140l30 36-30-6-20 14Z" fill="#fbf7f0" />
          <path d="M0 340c80-40 160-20 220-10s120 0 180-30v100H0Z" fill="#2a0838" />
          <path d="M60 400c40-30 70-60 140-70" stroke={g} strokeWidth="6" strokeDasharray="10 12" fill="none" />
        </>
      );
    case "cocktail":
      return (
        <>
          <circle cx="90" cy="90" r="60" fill={`url(#${id}-glow)`} opacity="0.6" />
          <path d="M120 120h160l-80 110Z" fill="#c026d3" opacity="0.85" />
          <path d="M138 140h124l-62 85Z" fill="#fc9c0c" opacity="0.9" />
          <path d="M200 230v90" stroke="#fbf7f0" strokeWidth="8" />
          <ellipse cx="200" cy="330" rx="50" ry="10" fill="#fbf7f0" />
          <circle cx="260" cy="118" r="18" fill="#fccc0c" />
          <path d="M150 105 250 60" stroke="#34d399" strokeWidth="5" />
        </>
      );
    case "books":
      return (
        <>
          <rect y="300" width="400" height="100" fill="#13051b" />
          {[
            [60, 150, "#c026d3"],
            [100, 130, "#fccc0c"],
            [135, 160, "#e46c0c"],
            [170, 120, "#9c0cb4"],
            [210, 145, "#fce454"],
            [245, 125, "#f80c23"],
            [280, 155, "#7a0c96"],
          ].map(([x, top, c]) => (
            <rect key={x as number} x={x as number} y={top as number} width="34" height={300 - (top as number)} rx="4" fill={c as string} />
          ))}
          <circle cx="335" cy="250" r="30" fill="#fbf7f0" />
          <path d="M365 240h12a14 14 0 0 1 0 28h-12" stroke="#fbf7f0" strokeWidth="8" fill="none" />
        </>
      );
  }
}
