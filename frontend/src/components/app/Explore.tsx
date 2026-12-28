"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { useSession } from "@/lib/auth/useSession";
import { ArrowRight, Coins, Megaphone, MessageCircle, Sparkles, Users, Wallet } from "../icons";
import { exploreNav } from "./AppShell";

/** Tabs across the Explore pages. */
export function ExploreTabs() {
  const pathname = usePathname() ?? "";
  return (
    <nav aria-label="Explore" className="-mx-4 mb-6 flex gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:none] sm:mx-0 sm:px-0">
      {exploreNav.map((x) => {
        const on = pathname.startsWith(x.href);
        return (
          <Link
            key={x.href}
            href={x.href}
            aria-current={on ? "page" : undefined}
            className={`shrink-0 rounded-full border px-4 py-2 text-sm font-semibold transition-all ${
              on ? "border-gold-300 bg-gold-300 text-plum-950 shadow-[0_0_16px_rgba(252,180,12,0.4)]" : "border-white/12 bg-plum-900/60 text-cream-100 hover:border-white/30"
            }`}
          >
            {x.label}
          </Link>
        );
      })}
    </nav>
  );
}

export function PageTitle({ eyebrow, title, body, aside }: { eyebrow: string; title: string; body?: ReactNode; aside?: ReactNode }) {
  return (
    <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
      <div className="animate-fade-up">
        <p className="text-xs font-bold uppercase tracking-[0.22em] text-gold-300">{eyebrow}</p>
        <h1 className="mt-2 font-display text-3xl font-semibold tracking-wide text-cream-50 sm:text-4xl">{title}</h1>
        {body && <p className="mt-1.5 max-w-2xl text-sm text-cream-300">{body}</p>}
      </div>
      {aside}
    </div>
  );
}

const CARDS = [
  { href: "/app/board", icon: Megaphone, title: "The Board", body: "Advertise or find services and casual connections. Switch between Seeking and Offering.", tone: "from-gold-300/20" },
  { href: "/app/communities", icon: Users, title: "Communities", body: "Join groups near you and chat with more than one person at once.", tone: "from-royal-400/25" },
  { href: "/app/hosts", icon: MessageCircle, title: "Chat hosts", body: "Pay to chat with members who host, or become a host and earn.", tone: "from-emerald-400/20" },
  { href: "/app/ai", icon: Sparkles, title: "Sorevya AI", body: "Openers, replies, bio help and your dating coach.", tone: "from-royal-300/25" },
  { href: "/app/wallet", icon: Wallet, title: "Wallet", body: "Credits, Premium, sponsoring your profile or ads, and host earnings.", tone: "from-gold-400/20" },
];

export function ExploreHub() {
  const session = useSession();
  return (
    <div>
      <PageTitle eyebrow="Explore" title="More ways to connect" body="Everything here is limited to members in your country, checked by Sorevya AI, and covered by our safety team." />
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {CARDS.map((c, i) => (
          <Link
            key={c.href}
            href={c.href}
            className={`group relative animate-fade-up overflow-hidden rounded-[1.75rem] border border-white/[0.07] bg-gradient-to-br ${c.tone} to-plum-900 p-6 transition-all hover:-translate-y-1 hover:border-gold-300/40`}
            style={{ animationDelay: `${i * 60}ms` }}
          >
            <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-plum-950/60 text-gold-300">
              <c.icon size={24} />
            </span>
            <h2 className="mt-4 font-display text-xl font-semibold text-cream-50">{c.title}</h2>
            <p className="mt-1.5 text-sm leading-relaxed text-cream-300">{c.body}</p>
            <span className="mt-4 inline-flex items-center gap-1.5 text-sm font-semibold text-gold-300">
              Open <ArrowRight size={15} className="transition-transform group-hover:translate-x-1" />
            </span>
            {c.href === "/app/wallet" && (
              <span className="absolute right-5 top-5 flex items-center gap-1 rounded-full bg-plum-950/60 px-2.5 py-1 text-xs font-semibold text-cream-100">
                <Coins size={13} className="text-gold-300" /> {session?.credits ?? 0}
              </span>
            )}
          </Link>
        ))}
      </div>
    </div>
  );
}
