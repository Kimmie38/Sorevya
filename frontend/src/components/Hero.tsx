import Link from "next/link";
import { site } from "@/lib/site";
import { HeroPhone } from "./HeroPhone";
import { BadgeCheck, ImageLock, ShieldCheck } from "./icons";
import { InstallButton } from "./pwa/InstallButton";
import { Particles } from "./motion/Particles";

export function Hero() {
  return (
    <section className="relative isolate overflow-hidden pt-28 sm:pt-36 lg:pt-40">
      <Backdrop />

      <div className="mx-auto grid max-w-7xl items-center gap-14 px-5 pb-16 sm:px-8 lg:grid-cols-[1.1fr_0.9fr] lg:gap-10 lg:pb-24">
        <div className="text-center lg:text-left">
          <p className="inline-flex animate-fade-up items-center gap-2 rounded-full border border-gold-300/25 bg-gold-300/10 px-3.5 py-1.5 text-xs font-semibold uppercase tracking-[0.18em] text-gold-200">
            <span className="relative flex h-2 w-2">
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-gold-300 opacity-75" />
              <span className="relative inline-flex h-2 w-2 rounded-full bg-gold-300" />
            </span>
            Launching in the UK · Adults 18+
          </p>

          <h1 className="mt-6 font-display text-4xl font-semibold leading-[1.08] tracking-wide text-cream-50 sm:text-5xl lg:text-6xl xl:text-[4.25rem]">
            <span className="block animate-fade-up [animation-delay:120ms]">Connect freely.</span>
            <span className="text-shimmer-gold block animate-fade-up [animation-delay:280ms]">Explore together.</span>
          </h1>

          <p className="mx-auto mt-6 max-w-xl animate-fade-up text-base leading-relaxed text-cream-300 [animation-delay:440ms] sm:text-lg lg:mx-0">
            The verified social and dating community for open-minded adults, singles and couples. Meet people who share your vibe, with real age verification, private photos only by consent, and
            safety built into every tap.
          </p>

          <div className="mt-9 flex animate-fade-up flex-col items-center gap-3 [animation-delay:600ms] sm:flex-row sm:justify-center lg:justify-start">
            <Link
              href={site.routes.register}
              className="bg-gradient-gold btn-shine w-full rounded-full px-8 py-4 text-center text-base font-bold text-plum-950 shadow-[0_14px_40px_-10px_rgba(252,156,12,0.7)] transition-transform hover:-translate-y-0.5 sm:w-auto"
            >
              Create your free profile
            </Link>
            <a
              href="#how-it-works"
              className="w-full rounded-full border border-white/15 px-8 py-4 text-center text-base font-semibold text-cream-100 transition-colors hover:border-gold-300/50 hover:text-gold-200 sm:w-auto"
            >
              See how it works
            </a>
          </div>

          <div className="mt-5 flex animate-fade-up justify-center [animation-delay:700ms] lg:justify-start">
            <InstallButton variant="link" label="Install the free app on your phone or computer" />
          </div>

          <ul className="mt-7 flex flex-wrap items-center justify-center gap-x-6 gap-y-3 text-sm text-cream-300 lg:justify-start">
            {[
              { icon: ShieldCheck, label: "Real age verification" },
              { icon: BadgeCheck, label: "Verified badges" },
              { icon: ImageLock, label: "Consent-first photos" },
            ].map(({ icon: Icon, label }, n) => (
              <li key={label} className="flex animate-fade-up items-center gap-2" style={{ animationDelay: `${760 + n * 120}ms` }}>
                <Icon size={18} className="text-gold-300" /> {label}
              </li>
            ))}
          </ul>
        </div>

        <HeroPhone />
      </div>
    </section>
  );
}

function Backdrop() {
  return (
    <div aria-hidden="true" className="pointer-events-none absolute inset-0 -z-10">
      <div className="absolute -left-40 -top-40 h-[34rem] w-[34rem] animate-orbit rounded-full bg-royal-500/40 blur-[120px]" />
      <div className="absolute -right-32 top-10 h-[30rem] w-[30rem] animate-orbit rounded-full bg-gold-500/25 blur-[120px] [animation-delay:-5s]" />
      <div className="absolute bottom-0 left-1/3 h-80 w-80 animate-glow rounded-full bg-royal-300/20 blur-[110px]" />
      <svg className="absolute -left-10 top-0 h-full w-[60%] opacity-40" viewBox="0 0 600 800" preserveAspectRatio="none">
        <defs>
          <linearGradient id="hero-wave-a" x1="0" x2="1" y1="0" y2="1">
            <stop offset="0" stopColor="#fc9c0c" stopOpacity="0.55" />
            <stop offset="0.5" stopColor="#9c0cb4" stopOpacity="0.35" />
            <stop offset="1" stopColor="#9c0cb4" stopOpacity="0" />
          </linearGradient>
        </defs>
        <path d="M0 0h340C240 120 120 180 0 330Z" fill="url(#hero-wave-a)" />
      </svg>
      <Particles />
      <div className="absolute inset-x-0 bottom-0 h-40 bg-gradient-to-b from-transparent to-plum-950" />
    </div>
  );
}
