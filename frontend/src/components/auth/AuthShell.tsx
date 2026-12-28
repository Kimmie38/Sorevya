"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useState, type ReactNode } from "react";
import { ArrowLeft, BadgeCheck, ImageLock, ShieldCheck, Sparkles } from "../icons";
import { Logo } from "../Logo";
import { Particles } from "../motion/Particles";

const highlights = [
  { icon: ShieldCheck, title: "Verified adults only", body: "Every member passes a real age check before private features unlock." },
  { icon: ImageLock, title: "Your photos, your rules", body: "Private photos move only by consent, through links that expire." },
  { icon: BadgeCheck, title: "Every adult verified", body: "Singles, couples and groups: everyone has their own login and passes the age check. No fake accounts." },
  { icon: Sparkles, title: "Sorevya AI, your wingman", body: "Never stuck for the first message again." },
];

/** Split-screen frame for every auth page: brand story on the left, form on the right. */
export function AuthShell({ children }: { children: ReactNode }) {
  const [i, setI] = useState(0);

  useEffect(() => {
    if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;
    const id = setInterval(() => setI((n) => (n + 1) % highlights.length), 4500);
    return () => clearInterval(id);
  }, []);

  const H = highlights[i];

  return (
    <div className="relative grid min-h-dvh lg:grid-cols-[1fr_1.05fr]">
      {/* Brand panel (desktop) */}
      <aside className="relative hidden overflow-hidden bg-gradient-to-br from-royal-700 via-plum-850 to-plum-950 lg:flex lg:flex-col">
        <div aria-hidden="true" className="absolute inset-0">
          <div className="absolute -left-24 -top-24 h-[30rem] w-[30rem] animate-orbit rounded-full bg-royal-400/40 blur-[120px]" />
          <div className="absolute -bottom-32 -right-20 h-[28rem] w-[28rem] animate-orbit rounded-full bg-gold-500/30 blur-[120px] [animation-delay:-6s]" />
          <Particles />
          <svg className="absolute inset-0 h-full w-full opacity-[0.07]" aria-hidden="true">
            <defs>
              <pattern id="auth-grid" width="36" height="36" patternUnits="userSpaceOnUse">
                <path d="M36 0H0v36" fill="none" stroke="#fff" strokeWidth="1" />
              </pattern>
            </defs>
            <rect width="100%" height="100%" fill="url(#auth-grid)" />
          </svg>
        </div>

        <div className="relative flex items-center justify-between p-10">
          <Logo />
          <Link href="/" className="group inline-flex items-center gap-2 text-sm font-semibold text-cream-300 hover:text-gold-200">
            <ArrowLeft size={16} className="transition-transform group-hover:-translate-x-1" /> Back to site
          </Link>
        </div>

        <div className="relative flex flex-1 flex-col items-center justify-center px-12 text-center">
          <div className="relative">
            <div aria-hidden="true" className="absolute inset-0 -z-10 animate-glow rounded-full bg-gold-400/30 blur-3xl" />
            <Image
              src="/brand/sorevya-mark.png"
              alt=""
              width={220}
              height={177}
              priority
              className="animate-float drop-shadow-[0_0_40px_rgba(252,180,12,0.45)]"
            />
          </div>
          <h2 className="mt-10 font-display text-4xl font-semibold leading-tight tracking-wide text-cream-50 xl:text-5xl">
            Connect freely.
            <br />
            <span className="text-shimmer-gold">Explore together.</span>
          </h2>

          <div key={i} className="mt-10 flex max-w-sm animate-fade-up items-start gap-4 rounded-2xl border border-white/10 bg-plum-950/40 p-5 text-left backdrop-blur">
            <span className="bg-gradient-gold flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-plum-950">
              <H.icon size={22} />
            </span>
            <div>
              <p className="font-bold text-cream-50">{H.title}</p>
              <p className="mt-1 text-sm leading-relaxed text-cream-300">{H.body}</p>
            </div>
          </div>
          <div className="mt-5 flex gap-1.5" aria-hidden="true">
            {highlights.map((_, n) => (
              <span key={n} className={`h-1.5 rounded-full transition-all duration-500 ${n === i ? "w-6 bg-gold-300" : "w-1.5 bg-white/25"}`} />
            ))}
          </div>
        </div>

        <p className="relative p-10 text-xs text-cream-500">Adults 18+ only · Worldwide · Private by design</p>
      </aside>

      {/* Form side */}
      <main id="main" className="relative flex min-h-dvh flex-col overflow-x-hidden">
        <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden lg:hidden">
          <div className="absolute -left-32 -top-32 h-80 w-80 animate-orbit rounded-full bg-royal-500/30 blur-[100px]" />
          <div className="absolute -right-24 top-40 h-72 w-72 animate-orbit rounded-full bg-gold-500/15 blur-[100px] [animation-delay:-5s]" />
        </div>
        <div className="relative flex items-center justify-between px-5 pt-[max(1.25rem,env(safe-area-inset-top))] sm:px-8 lg:hidden">
          <Logo size="sm" />
          <Link href="/" className="text-sm font-semibold text-cream-300 hover:text-gold-200">
            Back to site
          </Link>
        </div>
        <div className="relative flex flex-1 items-center justify-center px-5 py-10 sm:px-8">
          <div className="w-full min-w-0 max-w-md">{children}</div>
        </div>
        <footer className="relative flex flex-wrap items-center justify-center gap-x-5 gap-y-2 px-5 pb-[max(1.5rem,env(safe-area-inset-bottom))] text-xs text-cream-500">
          <Link href="/legal/terms" className="hover:text-cream-100">Terms</Link>
          <Link href="/legal/privacy" className="hover:text-cream-100">Privacy</Link>
          <Link href="/safety" className="hover:text-cream-100">Safety Centre</Link>
          <span>© {new Date().getFullYear()} Sorevya</span>
        </footer>
      </main>
    </div>
  );
}

/** Heading block used at the top of each auth card. */
export function AuthHeading({ eyebrow, title, body }: { eyebrow?: string; title: ReactNode; body?: ReactNode }) {
  return (
    <div className="animate-fade-up">
      {eyebrow && <p className="text-xs font-bold uppercase tracking-[0.22em] text-gold-300">{eyebrow}</p>}
      <h1 className="mt-3 font-display text-3xl font-semibold leading-tight tracking-wide text-cream-50 sm:text-4xl">{title}</h1>
      {body && <p className="mt-3 text-[15px] leading-relaxed text-cream-300">{body}</p>}
    </div>
  );
}
