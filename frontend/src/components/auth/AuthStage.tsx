import Link from "next/link";
import type { ReactNode } from "react";
import { ArrowLeft } from "../icons";
import { Logo } from "../Logo";
import { Particles } from "../motion/Particles";
import { InstallButton } from "../pwa/InstallButton";

/** Full-screen backdrop for the glowing login / register card. */
export function AuthStage({ children }: { children: ReactNode }) {
  return (
    <div className="relative flex min-h-dvh flex-col overflow-hidden">
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 -z-10">
        <div className="absolute -left-40 -top-40 h-[36rem] w-[36rem] animate-orbit rounded-full bg-royal-500/30 blur-[130px]" />
        <div className="absolute -bottom-40 -right-32 h-[34rem] w-[34rem] animate-orbit rounded-full bg-gold-500/20 blur-[130px] [animation-delay:-7s]" />
        <svg className="absolute inset-0 h-full w-full opacity-[0.05]">
          <defs>
            <pattern id="stage-grid" width="40" height="40" patternUnits="userSpaceOnUse">
              <path d="M40 0H0v40" fill="none" stroke="#fff" strokeWidth="1" />
            </pattern>
          </defs>
          <rect width="100%" height="100%" fill="url(#stage-grid)" />
        </svg>
        <Particles />
      </div>

      <header className="flex items-center justify-between px-5 pt-[max(1.25rem,env(safe-area-inset-top))] sm:px-10 sm:pt-8">
        <Logo />
        <div className="flex items-center gap-3 sm:gap-4">
          <InstallButton variant="pill" />
        <Link href="/" aria-label="Back to site" className="group inline-flex items-center gap-2 text-sm font-semibold text-cream-300 hover:text-gold-200">
          <ArrowLeft size={16} className="transition-transform group-hover:-translate-x-1" />
          <span className="hidden sm:inline">Back to site</span>
        </Link>
        </div>
      </header>

      <main id="main" className="flex min-w-0 flex-1 items-center justify-center overflow-x-hidden px-4 py-8 sm:px-8">
        {children}
      </main>

      <footer className="flex flex-wrap items-center justify-center gap-x-5 gap-y-2 px-5 pb-[max(1.5rem,env(safe-area-inset-bottom))] text-xs text-cream-500">
        <Link href="/legal/terms" className="hover:text-cream-100">Terms</Link>
        <Link href="/legal/privacy" className="hover:text-cream-100">Privacy</Link>
        <Link href="/safety" className="hover:text-cream-100">Safety Centre</Link>
        <span>Adults 18+ only</span>
      </footer>
    </div>
  );
}
