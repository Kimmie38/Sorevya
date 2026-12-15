import Image from "next/image";
import Link from "next/link";
import { site } from "@/lib/site";
import { Smartphone } from "./icons";
import { InstallButton } from "./pwa/InstallButton";
import { Particles } from "./motion/Particles";
import { Reveal } from "./motion/Reveal";

export function FinalCta() {
  return (
    <section className="relative py-16 sm:py-20">
      <div className="mx-auto max-w-6xl px-5 sm:px-8">
        <Reveal variant="zoom" className="relative overflow-hidden rounded-[2.5rem] bg-gradient-to-br from-royal-600 via-royal-700 to-plum-900 px-6 py-16 text-center sm:px-12 sm:py-20">
          <Particles />
          {/* Decorative ribbons */}
          <div aria-hidden="true" className="absolute -left-24 -top-24 h-72 w-72 animate-orbit rounded-full bg-gold-400/30 blur-3xl" />
          <div aria-hidden="true" className="absolute -bottom-28 -right-20 h-80 w-80 animate-orbit rounded-full bg-gold-500/25 blur-3xl [animation-delay:-6s]" />

          <Image
            src="/brand/sorevya-mark.png"
            alt=""
            width={112}
            height={90}
            className="relative mx-auto animate-float drop-shadow-[0_0_30px_rgba(252,180,12,0.5)]"
          />
          <h2 className="relative mx-auto mt-6 max-w-2xl font-display text-3xl font-semibold leading-tight tracking-wide text-cream-50 sm:text-5xl">
            Your next connection is <span className="text-shimmer-gold">waiting</span>
          </h2>
          <p className="relative mx-auto mt-5 max-w-xl text-base text-cream-100/85 sm:text-lg">
            Join Sorevya free today. Verify once, set your boundaries, and start exploring with people who get it.
          </p>

          <div className="relative mt-9 flex flex-col items-center justify-center gap-3 sm:flex-row">
            <Link
              href={site.routes.register}
              className="bg-gradient-gold btn-shine w-full rounded-full px-9 py-4 text-base font-bold text-plum-950 shadow-[0_14px_40px_-10px_rgba(252,156,12,0.8)] transition-transform hover:-translate-y-0.5 sm:w-auto"
            >
              Join Sorevya free
            </Link>
            <Link
              href={site.routes.login}
              className="w-full rounded-full border border-white/25 px-9 py-4 text-base font-semibold text-cream-50 transition-colors hover:bg-white/10 sm:w-auto"
            >
              I already have an account
            </Link>
          </div>

          <p className="relative mx-auto mt-8 flex max-w-md items-center justify-center gap-2 text-sm text-cream-100/75">
            <Smartphone size={18} className="shrink-0 text-gold-200" />
            Install Sorevya on your phone or computer: no app store needed.
          </p>
          <div className="relative mt-4 flex justify-center">
            <InstallButton variant="outline" />
          </div>
        </Reveal>
      </div>
    </section>
  );
}
