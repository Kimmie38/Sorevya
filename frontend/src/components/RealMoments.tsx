"use client";

import Link from "next/link";
import { useState, type ReactNode } from "react";
import { landingPhotos } from "@/lib/photos";
import { ArrowRight, Heart, MessageCircle, Users } from "./icons";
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
            <Photo src={landingPhotos.friends} className="h-full">
              <Chip className="left-4 top-4">
                <Users size={14} className="text-gold-300" /> Socials &amp; events
              </Chip>
              <div className="absolute inset-x-5 bottom-5">
                <p className="font-display text-2xl font-semibold text-cream-50 sm:text-3xl">Friday plans, sorted</p>
                <p className="mt-1 text-sm text-cream-200">Meet people who are into the same things, near you.</p>
              </div>
            </Photo>
          </Reveal>
          <Reveal>
            <Photo src={landingPhotos.brunch} className="h-full">
              <Chip className="bottom-3 left-3">
                <Heart size={13} className="fill-heart-500 text-heart-500" /> 48
              </Chip>
            </Photo>
          </Reveal>
          <Reveal>
            <Photo src={landingPhotos.gig} className="h-full">
              <Chip className="bottom-3 left-3">🎶 Front row</Chip>
            </Photo>
          </Reveal>
          <Reveal>
            <Photo src={landingPhotos.coffee} className="h-full">
              <Chip className="bottom-3 left-3">
                <MessageCircle size={13} className="text-gold-300" /> &ldquo;Best flat white?&rdquo;
              </Chip>
            </Photo>
          </Reveal>
          <Reveal>
            <Photo src={landingPhotos.coast} className="h-full">
              <Chip className="bottom-3 left-3">🔒 Matches only</Chip>
            </Photo>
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
