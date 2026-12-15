import Link from "next/link";
import type { ReactNode } from "react";
import { Particles } from "./motion/Particles";

type Crumb = { label: string; href?: string };

/** Animated header band for inner pages (/membership, /safety, /spark, /faq). */
export function PageHero({
  eyebrow,
  title,
  body,
  crumbs = [],
  children,
}: {
  eyebrow: string;
  title: ReactNode;
  body?: string;
  crumbs?: Crumb[];
  children?: ReactNode;
}) {
  return (
    <section className="relative isolate overflow-hidden pb-14 pt-32 sm:pb-20 sm:pt-40">
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 -z-10">
        <div className="absolute -left-32 -top-32 h-[28rem] w-[28rem] animate-orbit rounded-full bg-royal-500/35 blur-[120px]" />
        <div className="absolute -right-24 top-0 h-[24rem] w-[24rem] animate-orbit rounded-full bg-gold-500/20 blur-[120px] [animation-delay:-6s]" />
        <Particles className="opacity-70" />
        <div className="absolute inset-x-0 bottom-0 h-32 bg-gradient-to-b from-transparent to-plum-950" />
      </div>

      <div className="mx-auto max-w-4xl px-5 text-center sm:px-8">
        {crumbs.length > 0 && (
          <nav aria-label="Breadcrumb" className="mb-6 animate-fade-up">
            <ol className="flex items-center justify-center gap-2 text-xs text-cream-500">
              <li>
                <Link href="/" className="hover:text-gold-200">
                  Home
                </Link>
              </li>
              {crumbs.map((c) => (
                <li key={c.label} className="flex items-center gap-2">
                  <span aria-hidden="true">/</span>
                  {c.href ? (
                    <Link href={c.href} className="hover:text-gold-200">
                      {c.label}
                    </Link>
                  ) : (
                    <span aria-current="page" className="text-cream-300">
                      {c.label}
                    </span>
                  )}
                </li>
              ))}
            </ol>
          </nav>
        )}
        <p className="animate-fade-up text-xs font-bold uppercase tracking-[0.25em] text-gold-300 [animation-delay:80ms]">{eyebrow}</p>
        <h1 className="mt-5 animate-fade-up font-display text-4xl font-semibold leading-[1.1] tracking-wide text-cream-50 [animation-delay:180ms] sm:text-5xl lg:text-6xl">
          {title}
        </h1>
        {body && (
          <p className="mx-auto mt-6 max-w-2xl animate-fade-up text-base leading-relaxed text-cream-300 [animation-delay:300ms] sm:text-lg">
            {body}
          </p>
        )}
        {children && <div className="mt-9 animate-fade-up [animation-delay:420ms]">{children}</div>}
      </div>
    </section>
  );
}
