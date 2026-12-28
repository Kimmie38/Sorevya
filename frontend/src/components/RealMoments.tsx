"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { landingPhotos } from "@/lib/photos";
import { ArrowRight, ChevronLeft, ChevronRight, Heart, MessageCircle, Users } from "./icons";
import { Reveal } from "./motion/Reveal";
import { SectionHeading } from "./SectionHeading";

function Photo({ src, className = "", children }: { src: string; className?: string; children?: ReactNode }) {
  const [ok, setOk] = useState(true);
  return (
    <div className={`group relative overflow-hidden rounded-[1.75rem] border border-white/10 bg-gradient-to-br from-royal-600/50 to-plum-900 ${className}`}>
      {ok && (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={src}
          alt=""
          loading="lazy"
          decoding="async"
          referrerPolicy="no-referrer"
          onError={() => setOk(false)}
          className="absolute inset-0 h-full w-full object-cover transition-transform duration-[1.2s] ease-out group-hover:scale-105"
        />
      )}
      <div className="absolute inset-0 bg-gradient-to-t from-plum-950/80 via-plum-950/10 to-transparent" />
      {children}
    </div>
  );
}

const Chip = ({ children, className = "" }: { children: ReactNode; className?: string }) => (
  <span className={`absolute flex items-center gap-1.5 rounded-full bg-plum-950/75 px-3 py-1.5 text-xs font-semibold text-cream-50 backdrop-blur ${className}`}>{children}</span>
);

const SLIDES: { src: string; chip: string; title: string; body: string }[] = [
  { src: landingPhotos.friends, chip: "Socials & events", title: "Friday plans, sorted", body: "Meet people who are into the same things, near you." },
  { src: landingPhotos.diverseSelfie, chip: "Communities", title: "Find your crew", body: "Group chats for every interest, from hikes to house parties." },
  { src: landingPhotos.girlsNight, chip: "Friendship", title: "Girls' night out", body: "Not everything has to be a date. Make friends too." },
  { src: landingPhotos.couple, chip: "Dating", title: "Then, just the two of you", body: "Verified people, real chemistry, no pressure." },
  { src: landingPhotos.adaeze, chip: "Adaeze, 29 · Lagos", title: "Real, verified people", body: "Every member passes an ID and selfie age check." },
  { src: landingPhotos.diverseWave, chip: "Worldwide", title: "Open-minded, everywhere", body: "Singles, couples and groups, from Lagos to London." },
  { src: landingPhotos.brunchClub, chip: "Moments", title: "Sunday brunch club", body: "Share your day. Choose who sees it." },
];

/** A sliding gallery of people: swipe, use the arrows or let it play. Pauses on hover and when it's off screen. */
function Gallery() {
  const track = useRef<HTMLDivElement>(null);
  const [i, setI] = useState(0);
  const [paused, setPaused] = useState(false);

  const go = useCallback((n: number) => {
    const el = track.current;
    if (!el) return;
    const next = (n + SLIDES.length) % SLIDES.length;
    el.scrollTo({ left: next * el.clientWidth, behavior: "smooth" });
  }, []);

  // Keep the dots in step with swipes
  useEffect(() => {
    const el = track.current;
    if (!el) return;
    const on = () => setI(Math.round(el.scrollLeft / Math.max(1, el.clientWidth)));
    el.addEventListener("scroll", on, { passive: true });
    return () => el.removeEventListener("scroll", on);
  }, []);

  // Auto-play (not for people who prefer reduced motion, nor while the tab is hidden)
  useEffect(() => {
    if (paused || window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;
    const t = setTimeout(() => document.visibilityState === "visible" && go(i + 1), 4500);
    return () => clearTimeout(t);
  }, [i, paused, go]);

  // A swipe pauses it for a moment, then it carries on
  const resumeLater = useRef<ReturnType<typeof setTimeout>>(undefined);
  const touched = () => {
    setPaused(true);
    clearTimeout(resumeLater.current);
    resumeLater.current = setTimeout(() => setPaused(false), 8000);
  };

  return (
    <div
      className="relative h-full"
      onPointerEnter={(e) => e.pointerType === "mouse" && setPaused(true)}
      onPointerLeave={(e) => e.pointerType === "mouse" && setPaused(false)}
      onTouchStart={touched}
      aria-roledescription="carousel"
      aria-label="Moments from members"
    >
      <div ref={track} className="flex h-full snap-x snap-mandatory overflow-x-auto rounded-[1.75rem] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {SLIDES.map((sl, n) => (
          <div key={sl.src} className="h-full w-full shrink-0 snap-center" aria-roledescription="slide" aria-label={`${n + 1} of ${SLIDES.length}`} aria-hidden={n !== i}>
            <Photo src={sl.src} className="h-full">
              <Chip className="left-4 top-4">
                <Users size={14} className="text-gold-300" /> {sl.chip}
              </Chip>
              <div className={`absolute inset-x-5 bottom-12 transition-all duration-700 ${n === i ? "translate-y-0 opacity-100" : "translate-y-3 opacity-0"}`}>
                <p className="font-display text-2xl font-semibold text-cream-50 sm:text-3xl">{sl.title}</p>
                <p className="mt-1 text-sm text-cream-200">{sl.body}</p>
              </div>
            </Photo>
          </div>
        ))}
      </div>

      {/* Arrows */}
      <button
        type="button"
        onClick={() => go(i - 1)}
        aria-label="Previous photo"
        className="absolute left-3 top-1/2 hidden h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full bg-plum-950/60 text-cream-50 backdrop-blur transition-colors hover:bg-plum-950/85 sm:flex"
      >
        <ChevronLeft size={20} />
      </button>
      <button
        type="button"
        onClick={() => go(i + 1)}
        aria-label="Next photo"
        className="absolute right-3 top-1/2 hidden h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full bg-plum-950/60 text-cream-50 backdrop-blur transition-colors hover:bg-plum-950/85 sm:flex"
      >
        <ChevronRight size={20} />
      </button>

      {/* Dots */}
      <div className="absolute inset-x-0 bottom-4 flex justify-center gap-1.5">
        {SLIDES.map((sl, n) => (
          <button
            key={sl.src}
            type="button"
            onClick={() => go(n)}
            aria-label={`Show photo ${n + 1}`}
            aria-current={n === i}
            className={`h-1.5 rounded-full transition-all duration-500 ${n === i ? "w-6 bg-gold-300" : "w-1.5 bg-cream-50/50 hover:bg-cream-50/80"}`}
          />
        ))}
      </div>
    </div>
  );
}

type Tile = { src: string; chip: ReactNode };

const COLUMNS: Tile[][] = [
  [
    { src: landingPhotos.brunch, chip: <><Heart size={13} className="fill-heart-500 text-heart-500" /> 48</> },
    { src: landingPhotos.coffee, chip: <><MessageCircle size={13} className="text-gold-300" /> &ldquo;Best flat white?&rdquo;</> },
    { src: landingPhotos.toast, chip: <>🥂 Birthday drinks</> },
    { src: landingPhotos.laughing, chip: <><Heart size={13} className="fill-heart-500 text-heart-500" /> 112</> },
  ],
  [
    { src: landingPhotos.gig, chip: <>🎶 Front row</> },
    { src: landingPhotos.coast, chip: <>🔒 Matches only</> },
    { src: landingPhotos.table, chip: <><Users size={13} className="text-gold-300" /> Supper club</> },
  ],
];

/**
 * Two columns of moments drifting past, in opposite directions. Each list is rendered twice and moved up by half its
 * height, so the loop is seamless. Pauses on hover; still for people who prefer reduced motion.
 */
function MomentsTicker() {
  return (
    <div className="grid h-full grid-cols-2 gap-3 sm:gap-4 [mask-image:linear-gradient(to_bottom,transparent,black_8%,black_92%,transparent)]" aria-label="Moments members have shared">
      {COLUMNS.map((col, c) => (
        <div key={c} className="group/col relative h-full overflow-hidden rounded-[1.75rem]">
          <div
            className={`flex flex-col group-hover/col:[animation-play-state:paused] ${c === 0 ? "animate-marquee-up" : "animate-marquee-down"}`}
          >
            {[...col, ...col].map((t, n) => (
              <div key={n} className="pb-3 sm:pb-4" aria-hidden={n >= col.length}>
                <Photo src={t.src} className="h-[9.5rem] sm:h-[11rem]">
                  <Chip className="bottom-3 left-3">{t.chip}</Chip>
                </Photo>
              </div>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}

/** Landing: a collage of the kind of moments members share. */
export function RealMoments() {
  return (
    <section className="relative overflow-hidden py-20 sm:py-24">
      <div className="mx-auto max-w-7xl px-5 sm:px-8">
        <Reveal>
          <SectionHeading
            eyebrow="Moments"
            title={
              <>
                See their day, <span className="text-gradient-gold">not just a bio</span>
              </>
            }
            body="Members share moments: the brunch spot, the gig, the sunset walk. You see what people are really into, and they choose who sees each one: everyone, or only their matches."
          />
        </Reveal>

        <div className="mt-12 grid auto-rows-[9.5rem] grid-cols-2 gap-3 sm:auto-rows-[11rem] sm:gap-4 lg:grid-cols-4">
          <Reveal className="col-span-2 row-span-2">
            <Gallery />
          </Reveal>
          <Reveal className="col-span-2 row-span-2">
            <MomentsTicker />
          </Reveal>
        </div>

        <Reveal className="mt-10 text-center">
          <Link
            href="/register"
            className="bg-gradient-gold btn-shine inline-flex h-12 items-center gap-2 rounded-full px-7 font-bold text-plum-950 transition-transform hover:scale-[1.03]"
          >
            Join and share yours <ArrowRight size={18} />
          </Link>
        </Reveal>
      </div>
    </section>
  );
}
