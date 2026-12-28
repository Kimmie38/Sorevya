"use client";

import Link from "next/link";
import { Fragment, useEffect, useMemo, useState } from "react";
import { useSession } from "@/lib/auth/useSession";
import { matchScore, sharedInterests } from "@/lib/match";
import type { Member } from "@/lib/mock/data";
import { ArrowRight, BadgeCheck, Flame, Lock, Mail, MapPin, ShieldCheck, Sparkles, X } from "../icons";
import { InstallButton } from "../pwa/InstallButton";
import { useInstall } from "../pwa/InstallProvider";
import { useAppData } from "./AppData";
import { MemberArt } from "./MemberArt";
import { ProfileSheet } from "./MemberUI";
import { Composer, PostCard } from "./Moments";
import { SponsoredSlot } from "./Sponsored";

/**
 * Home = the Moments feed (Facebook-style): photos people share from their day,
 * with who they are, their interests and what they're looking for.
 */
export function AppHome() {
  const session = useSession();
  const { posts, canSee, blocked, profile, aiCredits, connection, members } = useAppData();
  const [open, setOpen] = useState<Member | null>(null);
  const [tab, setTab] = useState<"all" | "matches">("all");

  const me = { interests: profile.interests, lookingFor: profile.lookingFor };
  const people = useMemo(
    () =>
      members
        .filter((m) => !blocked.has(m.id))
        .map((m) => ({ m, score: matchScore(m, me) }))
        .sort((a, b) => b.score - a.score),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [members, blocked, profile.interests, profile.lookingFor],
  );

  const feed = posts.filter((p) => p.by === "me" || (!blocked.has(p.by) && canSee(p))).filter((p) => tab === "all" || p.by === "me" || connection(p.by) === "connected");

  if (!session) return null;

  return (
    <div className="mx-auto grid max-w-6xl gap-8 lg:grid-cols-[minmax(0,36rem)_20rem] lg:justify-center xl:gap-12">
      {/* Feed column */}
      <div className="mx-auto w-full min-w-0 max-w-xl space-y-5">
        <SetupCard compact />

        <Composer />

        {/* People for you */}
        <section>
          <div className="flex items-end justify-between">
            <h2 className="font-display text-xl font-semibold text-cream-50">People for you</h2>
            <Link href="/app/match" className="text-sm font-semibold text-gold-300 hover:text-gold-200">
              Find your match
            </Link>
          </div>
          <div className="-mx-4 mt-3 flex snap-x gap-3 overflow-x-auto px-4 pb-2 [scrollbar-width:none] sm:mx-0 sm:px-0">
            {people.slice(0, 8).map(({ m, score }, i) => (
              <button
                key={m.id}
                type="button"
                onClick={() => setOpen(m)}
                className="group relative aspect-[3/4] w-32 shrink-0 snap-start animate-fade-up overflow-hidden rounded-3xl border border-white/[0.07] text-left sm:w-36"
                style={{ animationDelay: `${i * 60}ms` }}
              >
                <div className="absolute inset-0 transition-transform duration-700 group-hover:scale-105">
                  <MemberArt seed={m.art[0]} />
                </div>
                <div className="absolute inset-0 bg-gradient-to-t from-plum-950 via-transparent to-transparent" />
                <span className="absolute left-2 top-2 flex items-center gap-1 rounded-full bg-plum-950/70 px-2 py-0.5 text-[10px] font-bold text-gold-200 backdrop-blur">
                  <Flame size={11} /> {score}%
                </span>
                {m.online && <span className="absolute right-2.5 top-2.5 h-2.5 w-2.5 rounded-full bg-emerald-400 ring-2 ring-plum-950" />}
                <div className="absolute inset-x-0 bottom-0 p-2.5">
                  <p className="flex items-center gap-1 truncate text-sm font-semibold text-cream-50">
                    {m.name}, {m.age} {m.verified && <BadgeCheck size={13} className="shrink-0 text-gold-300" />}
                  </p>
                  <p className="truncate text-[10px] text-cream-300">{m.lookingFor[0]}</p>
                </div>
              </button>
            ))}
          </div>
        </section>

        {/* Feed tabs */}
        <div className="flex gap-1 rounded-full border border-white/[0.07] bg-plum-900/60 p-1" role="tablist">
          {(
            [
              ["all", "For you"],
              ["matches", "From matches"],
            ] as const
          ).map(([v, label]) => (
            <button
              key={v}
              type="button"
              role="tab"
              aria-selected={tab === v}
              onClick={() => setTab(v)}
              className={`h-9 flex-1 rounded-full text-sm font-semibold transition-all ${tab === v ? "bg-gradient-gold text-plum-950" : "text-cream-300 hover:text-cream-50"}`}
            >
              {label}
            </button>
          ))}
        </div>

        {feed.length === 0 && (
          <p className="rounded-[1.75rem] border border-white/[0.07] p-8 text-center text-sm text-cream-500">
            Nothing here yet. Match with people to see their private moments.
          </p>
        )}

        {feed.map((p, i) => {
          const suggestion = i % 3 === 2 ? people[Math.floor(i / 3) % people.length] : null;
          return (
            <Fragment key={p.id}>
              <PostCard post={p} index={i} onOpenMember={setOpen} />
              {i === 0 && tab === "all" && <SponsoredSlot onOpenMember={setOpen} />}
              {suggestion && tab === "all" && <SuggestionCard m={suggestion.m} score={suggestion.score} onOpen={() => setOpen(suggestion.m)} />}
            </Fragment>
          );
        })}

        {feed.length > 0 && <p className="py-6 text-center text-xs text-cream-500">You&apos;re all caught up ✨</p>}
      </div>

      {/* Side column (desktop) */}
      <aside className="hidden lg:block">
        <div className="sticky top-24 space-y-5">
          <MatchCta />
          <SetupCard />
          <InstallCard />
          <section className="rounded-[1.75rem] border border-white/[0.07] bg-plum-900/70 p-5">
            <h2 className="flex items-center gap-2 font-bold text-cream-50">
              <Sparkles size={18} className="text-royal-200" /> Sorevya AI
            </h2>
            <p className="mt-1.5 text-sm text-cream-300">Stuck on what to say? Get an opener from someone&apos;s moment. {aiCredits} free today.</p>
            <Link href="/app/ai" className="mt-3 inline-flex items-center gap-1.5 text-sm font-semibold text-gold-300 hover:text-gold-200">
              Open Sorevya AI <ArrowRight size={15} />
            </Link>
          </section>
          <section className="rounded-[1.75rem] border border-white/[0.07] bg-plum-900/70 p-5">
            <h2 className="flex items-center gap-2 font-bold text-cream-50">
              <ShieldCheck size={18} className="text-gold-300" /> Safety, always on
            </h2>
            <p className="mt-1.5 text-sm text-cream-300">Every photo is safety-checked. Report or block from any post in two taps.</p>
            <Link href="/safety" className="mt-3 inline-flex items-center gap-1.5 text-sm font-semibold text-gold-300 hover:text-gold-200">
              Safety Centre <ArrowRight size={15} />
            </Link>
          </section>
        </div>
      </aside>

      <ProfileSheet m={open} onClose={() => setOpen(null)} />
    </div>
  );
}

function MatchCta() {
  return (
    <Link
      href="/app/match"
      className="group relative block overflow-hidden rounded-[1.75rem] border border-gold-300/30 bg-gradient-to-br from-royal-600/60 via-plum-850 to-plum-950 p-5"
    >
      <div aria-hidden="true" className="absolute -right-10 -top-10 h-40 w-40 animate-orbit rounded-full bg-gold-400/25 blur-3xl" />
      <div className="relative">
        <span className="bg-gradient-gold flex h-11 w-11 items-center justify-center rounded-2xl text-plum-950 transition-transform group-hover:-rotate-6 group-hover:scale-110">
          <Flame size={22} />
        </span>
        <h2 className="mt-3 font-display text-xl font-semibold text-cream-50">Find your match</h2>
        <p className="mt-1 text-sm text-cream-300">Swipe up if you like them, down to pass. People who share your interests, near you.</p>
        <span className="mt-3 inline-flex items-center gap-1.5 text-sm font-bold text-gold-200">
          Start <ArrowRight size={15} className="transition-transform group-hover:translate-x-1" />
        </span>
      </div>
    </Link>
  );
}

function InstallCard() {
  const { canInstall } = useInstall();
  if (!canInstall) return null;
  return (
    <section className="rounded-[1.75rem] border border-gold-300/30 bg-gradient-to-br from-gold-300/15 via-plum-900 to-plum-900 p-5">
      <h2 className="font-bold text-cream-50">Get the app</h2>
      <p className="mt-1 text-sm text-cream-300">Full-screen, with notifications. No app store needed.</p>
      <InstallButton variant="gold" className="mt-4" />
    </section>
  );
}

function SuggestionCard({ m, score, onOpen }: { m: Member; score: number; onOpen: () => void }) {
  const { profile } = useAppData();
  const shared = sharedInterests(m, profile);
  return (
    <section className="animate-fade-up overflow-hidden rounded-[1.75rem] border border-gold-300/25 bg-gradient-to-br from-gold-300/[0.08] via-plum-900/80 to-plum-900/80 p-4">
      <p className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-gold-300">
        <Flame size={13} /> Someone you might like
      </p>
      <div className="mt-3 flex items-center gap-4">
        <button type="button" onClick={onOpen} className="relative h-24 w-20 shrink-0 overflow-hidden rounded-2xl" aria-label={`Open ${m.name}'s profile`}>
          <MemberArt seed={m.art[0]} />
        </button>
        <div className="min-w-0 flex-1">
          <p className="flex items-center gap-1 font-display text-lg font-semibold text-cream-50">
            <span className="truncate">
              {m.name}, {m.age}
            </span>
            {m.verified && <BadgeCheck size={16} className="shrink-0 text-gold-300" />}
          </p>
          <p className="flex items-center gap-1 text-xs text-cream-300">
            <MapPin size={12} className="text-gold-300" /> ~{m.miles} mi · {m.city} · <span className="font-bold text-gold-200">{score}% match</span>
          </p>
          <p className="mt-1.5 line-clamp-2 text-xs text-cream-300">
            {shared.length ? `You both like ${shared.slice(0, 2).join(" and ").toLowerCase()}.` : m.bio}
          </p>
        </div>
      </div>
      <div className="mt-3 grid grid-cols-2 gap-2">
        <button type="button" onClick={onOpen} className="h-10 rounded-full border border-white/10 text-sm font-semibold text-cream-100 hover:bg-white/5">
          View profile
        </button>
        <Link href={`/app/match?m=${m.id}`} className="bg-gradient-gold flex h-10 items-center justify-center rounded-full text-sm font-bold text-plum-950">
          Swipe on {m.name}
        </Link>
      </div>
    </section>
  );
}

/** Account setup progress. Compact version sits on top of the feed on phones. */
function SetupCard({ compact = false }: { compact?: boolean }) {
  const session = useSession();
  const [hide, setHide] = useState(false);
  const [shown, setShown] = useState(0);
  const steps = session
    ? [
        { label: "Confirm your email", done: session.emailVerified, href: "/verify-email", icon: Mail },
        { label: "Verify your age", done: session.ageVerified, href: "/verify-age", icon: ShieldCheck },
        { label: "Complete your profile", done: session.profileComplete, href: "/app/profile", icon: Sparkles },
        { label: "Set your privacy", done: session.privacySet, href: "/app/profile?tab=privacy", icon: Lock },
      ]
    : [];
  const done = steps.filter((s) => s.done).length + 1;
  const pct = Math.round((done / (steps.length + 1)) * 100);
  const next = steps.find((s) => !s.done);
  useEffect(() => {
    const id = setTimeout(() => setShown(pct), 250);
    return () => clearTimeout(id);
  }, [pct]);

  if (!session || !next || hide) return null;

  const c = 2 * Math.PI * 20;
  const ring = (
    <span className="relative h-12 w-12 shrink-0">
      <svg viewBox="0 0 48 48" className="h-full w-full -rotate-90">
        <circle cx="24" cy="24" r="20" fill="none" stroke="rgba(255,255,255,0.1)" strokeWidth="5" />
        <circle cx="24" cy="24" r="20" fill="none" stroke="#fccc0c" strokeWidth="5" strokeLinecap="round" strokeDasharray={c} strokeDashoffset={c - (c * shown) / 100} className="transition-[stroke-dashoffset] duration-[1200ms] ease-out" />
      </svg>
      <span className="absolute inset-0 flex items-center justify-center text-[11px] font-bold text-cream-50">{pct}%</span>
    </span>
  );

  if (compact)
    return (
      <section className="flex items-center gap-3 rounded-[1.75rem] border border-gold-300/25 bg-gold-300/[0.05] p-3.5 lg:hidden">
        {ring}
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold text-cream-50">Finish setting up</p>
          <p className="truncate text-xs text-cream-300">Next: {next.label.toLowerCase()}</p>
        </div>
        <Link href={next.href} className="bg-gradient-gold flex h-9 shrink-0 items-center rounded-full px-4 text-xs font-bold text-plum-950">
          Go
        </Link>
        <button type="button" aria-label="Hide" onClick={() => setHide(true)} className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-cream-500 hover:text-cream-100">
          <X size={16} />
        </button>
      </section>
    );

  return (
    <section className="rounded-[1.75rem] border border-white/[0.07] bg-plum-900/70 p-5">
      <div className="flex items-center gap-3">
        {ring}
        <div>
          <h2 className="font-bold text-cream-50">Finish setting up</h2>
          <p className="text-xs text-cream-300">Verified profiles get more matches.</p>
        </div>
      </div>
      <ol className="mt-4 space-y-1">
        {steps.map((s) => (
          <li key={s.label}>
            <Link
              href={s.href}
              className={`flex items-center gap-2.5 rounded-xl px-2 py-2 text-sm transition-colors hover:bg-white/[0.04] ${s.done ? "text-cream-500 line-through decoration-cream-500/40" : s === next ? "font-semibold text-gold-200" : "text-cream-100"}`}
            >
              <s.icon size={16} className={s.done ? "text-emerald-300" : s === next ? "text-gold-300" : "text-cream-500"} />
              {s.label}
            </Link>
          </li>
        ))}
      </ol>
    </section>
  );
}
