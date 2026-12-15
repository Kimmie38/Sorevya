"use client";

import { useEffect, useState } from "react";
import { BadgeCheck, Heart, ImageLock, MapPin, MessageCircle, ShieldCheck, Sparkles } from "./icons";
import { useTypewriter } from "./motion/useTypewriter";

type Profile = {
  name: string;
  meta: string;
  tags: string[];
  badge: string;
  art: "couple" | "single" | "group";
};

const profiles: Profile[] = [
  { name: "Alex & Sam", meta: "Couple · 31 & 29 · ~4 miles away", tags: ["Jazz bars", "Weekend trips", "Socials"], badge: "Both verified", art: "couple" },
  { name: "Priya", meta: "Single · 27 · ~2 miles away", tags: ["Comedy nights", "Yoga", "Brunch"], badge: "Verified", art: "single" },
  { name: "The Northern Social", meta: "Group · 4 members · ~7 miles away", tags: ["Festivals", "Dinner parties", "Travel"], badge: "All verified", art: "group" },
];

const sparkLines = [
  "Important question: best jazz bar in Manchester? Go.",
  "Comedy night or brunch first? I'm flexible… mostly.",
  "Festival season plans? I need a crew with taste.",
];

export function HeroPhone() {
  const [i, setI] = useState(0);
  const [liked, setLiked] = useState(false);
  const { text } = useTypewriter(sparkLines, { holdMs: 2200 });

  useEffect(() => {
    if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;
    const id = setInterval(() => {
      setLiked(true);
      setTimeout(() => {
        setLiked(false);
        setI((n) => (n + 1) % profiles.length);
      }, 650);
    }, 4200);
    return () => clearInterval(id);
  }, []);

  const p = profiles[i];

  return (
    <div className="relative mx-auto w-full max-w-[22rem] animate-fade-up [animation-delay:500ms] sm:max-w-sm">
      {/* Orbiting glows behind phone */}
      <div aria-hidden="true" className="absolute inset-6 -z-10 animate-orbit rounded-[3rem] bg-gradient-to-br from-gold-400/40 via-royal-400/40 to-royal-600/30 blur-3xl" />
      <div aria-hidden="true" className="absolute -inset-10 -z-20 animate-spin-slow rounded-full bg-[conic-gradient(from_0deg,transparent,rgba(156,12,180,0.25),transparent,rgba(252,180,12,0.2),transparent)] blur-2xl" />

      {/* Phone frame */}
      <div className="relative rounded-[2.75rem] border border-white/10 bg-plum-900 p-3 shadow-[0_40px_120px_-30px_rgba(156,12,180,0.65)]">
        <div className="overflow-hidden rounded-[2.2rem] bg-plum-850">
          <div className="flex items-center justify-between px-6 pb-2 pt-4 text-[11px] font-semibold text-cream-300">
            <span>21:04</span>
            <span className="h-5 w-24 rounded-full bg-plum-950" />
            <span>5G</span>
          </div>

          <div className="flex items-center justify-between px-5 py-2">
            <span className="font-display text-sm tracking-[0.2em] text-cream-100">DISCOVER</span>
            <span className="flex items-center gap-1 rounded-full bg-white/5 px-2.5 py-1 text-[11px] text-cream-300">
              <MapPin size={12} className="text-gold-300" /> Within 10 mi
            </span>
          </div>

          <div className="px-4 pb-4">
            {/* Card stack */}
            <div className="relative h-80">
              <div aria-hidden="true" className="absolute inset-x-4 -bottom-2 top-3 rounded-3xl bg-plum-700/60" />
              <div
                key={i}
                className={`absolute inset-0 overflow-hidden rounded-3xl shadow-2xl ${liked ? "translate-x-[-120%] -rotate-12 opacity-0 transition-all duration-500 ease-in" : "animate-card-in"}`}
              >
                <ProfileArt kind={p.art} />
                <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-plum-950 via-plum-950/80 to-transparent p-4 pt-16">
                  <div className="flex items-center gap-2">
                    <h3 className="font-display text-xl font-semibold text-cream-50">{p.name}</h3>
                    <BadgeCheck size={20} className="text-gold-300" aria-label="Verified" />
                  </div>
                  <p className="mt-0.5 text-xs text-cream-300">{p.meta}</p>
                  <div className="mt-3 flex flex-wrap gap-1.5">
                    {p.tags.map((t, n) => (
                      <span
                        key={t}
                        className="animate-pop rounded-full bg-white/10 px-2.5 py-1 text-[11px] text-cream-100"
                        style={{ animationDelay: `${300 + n * 90}ms` }}
                      >
                        {t}
                      </span>
                    ))}
                  </div>
                </div>
                <span className="absolute left-3 top-3 flex items-center gap-1 rounded-full bg-plum-950/70 px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider text-gold-200 backdrop-blur">
                  <ShieldCheck size={12} /> {p.badge}
                </span>
                {liked && (
                  <span className="absolute inset-0 flex items-center justify-center">
                    <span className="animate-pop rounded-2xl border-2 border-gold-300 px-4 py-1 font-display text-2xl font-bold tracking-widest text-gold-300 -rotate-12">
                      LIKE
                    </span>
                  </span>
                )}
              </div>
            </div>

            {/* Actions */}
            <div className="mt-4 flex items-center justify-center gap-4">
              <span className="flex h-12 w-12 items-center justify-center rounded-full border border-white/10 bg-plum-800 text-cream-300">
                <MessageCircle size={20} />
              </span>
              <span
                className={`bg-gradient-gold flex h-14 w-14 animate-pulse-ring items-center justify-center rounded-full text-plum-950 transition-transform duration-300 ${liked ? "scale-125" : ""}`}
              >
                <Heart size={24} className="fill-plum-950" />
              </span>
              <span className="bg-gradient-royal flex h-12 w-12 items-center justify-center rounded-full text-cream-50">
                <Sparkles size={20} />
              </span>
            </div>

            {/* Pager dots */}
            <div className="mt-3 flex justify-center gap-1.5">
              {profiles.map((_, n) => (
                <span key={n} className={`h-1.5 rounded-full transition-all duration-500 ${n === i ? "w-5 bg-gold-300" : "w-1.5 bg-white/20"}`} />
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Floating chips */}
      <div className="glass absolute -left-36 top-44 hidden w-56 animate-float rounded-2xl p-3 shadow-xl md:block lg:-left-24 xl:-left-40">
        <p className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-gold-200">
          <Sparkles size={13} /> Spark suggests
        </p>
        <p className="mt-1.5 min-h-[2.5rem] text-xs leading-snug text-cream-100">
          “{text}
          <span className="ml-px inline-block h-3 w-[2px] translate-y-0.5 animate-blink bg-gold-300" />”
        </p>
      </div>

      <div className="glass absolute -right-36 top-36 hidden w-48 animate-float rounded-2xl p-3 shadow-xl [animation-delay:-3.5s] md:block lg:-right-6 xl:-right-32">
        <p className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-royal-200">
          <ImageLock size={13} /> Photo request
        </p>
        <p className="mt-1.5 text-xs text-cream-100">Accepted by Jordan</p>
        <p className="mt-0.5 text-[10px] text-cream-500">Private · scanned · revocable</p>
      </div>

      <div className="glass absolute -left-10 bottom-10 hidden animate-float items-center gap-2 rounded-full py-2 pl-2 pr-4 shadow-xl [animation-delay:-1.5s] md:flex lg:-left-6 xl:-left-16">
        <span className="bg-gradient-gold flex h-7 w-7 items-center justify-center rounded-full text-plum-950">
          <Heart size={14} className="fill-plum-950" />
        </span>
        <span className="text-xs font-semibold text-cream-100">It&apos;s a match!</span>
      </div>
    </div>
  );
}

/** Abstract, non-photographic profile art in brand colours (no real people). */
function ProfileArt({ kind }: { kind: Profile["art"] }) {
  const id = `pa-${kind}`;
  const bg =
    kind === "couple" ? ["#9c0cb4", "#4e0a62"] : kind === "single" ? ["#c026d3", "#6c0c84"] : ["#e46c0c", "#6c0c84"];
  return (
    <svg viewBox="0 0 320 320" className="h-full w-full" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      <defs>
        <radialGradient id={`${id}-bg`} cx="0.3" cy="0.25" r="0.9">
          <stop offset="0" stopColor={bg[0]} />
          <stop offset="0.55" stopColor={bg[1]} />
          <stop offset="1" stopColor="#13051b" />
        </radialGradient>
        <linearGradient id={`${id}-gold`} x1="0" x2="1" y1="0" y2="1">
          <stop offset="0" stopColor="#fce454" />
          <stop offset="0.6" stopColor="#fcb40c" />
          <stop offset="1" stopColor="#e46c0c" />
        </linearGradient>
      </defs>
      <rect width="320" height="320" fill={`url(#${id}-bg)`} />
      <circle cx="60" cy="60" r="70" fill="#fc9c0c" opacity="0.18" />
      <g fill={`url(#${id}-gold)`} opacity="0.95">
        {kind === "couple" && (
          <>
            <circle cx="112" cy="112" r="36" />
            <path d="M36 320c0-88 34-148 76-152 42 4 76 64 76 152Z" />
            <circle cx="210" cy="124" r="32" />
            <circle cx="228" cy="88" r="14" />
            <path d="M140 320c2-80 32-140 70-144 38 4 68 64 70 144Z" />
          </>
        )}
        {kind === "single" && (
          <>
            <circle cx="160" cy="118" r="44" />
            <path d="M118 96c6-40 78-46 92 4 6 30-4 70-10 96-8-30-14-60-40-70-18 14-34 10-42-30Z" opacity="0.8" />
            <path d="M70 320c0-96 40-150 90-154 50 4 90 58 90 154Z" />
          </>
        )}
        {kind === "group" && (
          <>
            <circle cx="80" cy="140" r="26" />
            <path d="M28 320c0-70 22-118 52-122 30 4 52 52 52 122Z" />
            <circle cx="240" cy="140" r="26" />
            <path d="M188 320c0-70 22-118 52-122 30 4 52 52 52 122Z" />
            <circle cx="160" cy="118" r="32" />
            <path d="M96 320c0-84 28-138 64-142 36 4 64 58 64 142Z" />
          </>
        )}
      </g>
      <path d="M162 40c7-11 25-6 22 9-3 12-22 22-22 22s-19-10-22-22c-3-15 15-20 22-9Z" fill="#f80c23" />
    </svg>
  );
}
