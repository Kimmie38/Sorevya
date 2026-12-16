"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useSession } from "@/lib/auth/useSession";
import { members } from "@/lib/mock/data";
import { ArrowRight, BadgeCheck, Check, Compass, Lock, Mail, MapPin, MessageCircle, ShieldCheck, Sparkles, User } from "../icons";
import { Reveal } from "../motion/Reveal";
import { InstallButton } from "../pwa/InstallButton";
import { useInstall } from "../pwa/InstallProvider";
import { useToast } from "../ui/Toast";
import { useAppData } from "./AppData";
import { MemberArt } from "./MemberArt";

function greeting() {
  const h = new Date().getHours();
  return h < 12 ? "Good morning" : h < 18 ? "Good afternoon" : "Good evening";
}

export function AppHome() {
  const session = useSession();
  const toast = useToast();
  const { canPrompt, needsIosSteps, isInstalled } = useInstall();
  const { unread, incoming, aiCredits, blocked } = useAppData();
  const unreadTotal = Object.values(unread).reduce((a, b) => a + b, 0) + incoming.length;
  const [hello, setHello] = useState("Welcome");
  useEffect(() => setHello(greeting()), []);

  if (!session) return null;

  const steps = [
    { id: "account", label: "Create your account", done: true, href: null as string | null, icon: User },
    { id: "email", label: "Confirm your email", done: session.emailVerified, href: "/verify-email", icon: Mail },
    { id: "age", label: "Verify your age", done: session.ageVerified, href: "/verify-age", icon: ShieldCheck },
    { id: "profile", label: "Complete your profile", done: session.profileComplete, href: "/app/profile", icon: Sparkles },
    { id: "privacy", label: "Set your privacy", done: session.privacySet, href: "/app/profile?tab=privacy", icon: Lock },
  ];
  const done = steps.filter((s) => s.done).length;
  const pct = Math.round((done / steps.length) * 100);
  const next = steps.find((s) => !s.done);

  return (
    <div className="mx-auto max-w-5xl">
      {/* Greeting */}
      <section className="relative overflow-hidden rounded-[2rem] border border-white/[0.07] bg-gradient-to-br from-royal-600/50 via-plum-850 to-plum-950 p-6 sm:p-9">
        <div aria-hidden="true" className="absolute -right-20 -top-20 h-72 w-72 animate-orbit rounded-full bg-gold-400/25 blur-3xl" />
        <div className="relative flex flex-col gap-6 sm:flex-row sm:items-center sm:justify-between">
          <div className="animate-fade-up">
            <p className="text-sm font-semibold text-gold-200">{hello},</p>
            <h1 className="mt-1 flex flex-wrap items-center gap-2 font-display text-3xl font-semibold tracking-wide text-cream-50 sm:text-4xl">
              {session.displayName}
              {session.ageVerified && <BadgeCheck size={30} className="text-gold-300" aria-label="Verified" />}
            </h1>
            <p className="mt-2 max-w-md text-sm leading-relaxed text-cream-300">
              {pct === 100
                ? "Your profile is all set. Go and meet some people!"
                : `You're ${pct}% set up. ${next ? `Next up: ${next.label.toLowerCase()}.` : ""}`}
            </p>
          </div>
          <ProgressRing pct={pct} />
        </div>
      </section>

      <div className="mt-6 grid gap-6 lg:grid-cols-[1.25fr_1fr]">
        {/* Setup checklist */}
        <Reveal>
          <section className="h-full rounded-[2rem] border border-white/[0.07] bg-plum-900/70 p-6 sm:p-7">
            <h2 className="font-display text-xl font-semibold text-cream-50">Finish setting up</h2>
            <ol className="mt-5 space-y-2.5">
              {steps.map((s, i) => {
                const isNext = s === next;
                const body = (
                  <>
                    <span
                      className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl transition-all ${
                        s.done ? "bg-emerald-400/15 text-emerald-300" : isNext ? "bg-gold-300 text-plum-950" : "bg-plum-800 text-cream-500"
                      }`}
                    >
                      {s.done ? <Check size={18} /> : <s.icon size={18} />}
                    </span>
                    <span className={`flex-1 text-sm font-semibold ${s.done ? "text-cream-500 line-through decoration-cream-500/40" : "text-cream-50"}`}>{s.label}</span>
                    {!s.done && (isNext ? <ArrowRight size={18} className="text-gold-300" /> : !s.href && <span className="text-[10px] font-bold uppercase tracking-wider text-cream-500">Soon</span>)}
                  </>
                );
                const cls = `flex w-full animate-fade-up items-center gap-3 rounded-2xl border p-3 text-left transition-all ${
                  isNext ? "border-gold-300/40 bg-gold-300/[0.06] hover:bg-gold-300/10" : "border-transparent hover:bg-white/[0.03]"
                }`;
                const style = { animationDelay: `${i * 80}ms` };
                return (
                  <li key={s.id}>
                    {s.done || !s.href ? (
                      <button
                        type="button"
                        className={cls}
                        style={style}
                        onClick={() => !s.done && toast({ tone: "info", title: `${s.label} opens in the next build` })}
                      >
                        {body}
                      </button>
                    ) : s.href.startsWith("#") ? (
                      <a href={s.href} className={cls} style={style}>
                        {body}
                      </a>
                    ) : (
                      <Link href={s.href} className={cls} style={style}>
                        {body}
                      </Link>
                    )}
                  </li>
                );
              })}
            </ol>
          </section>
        </Reveal>

        <div className="space-y-6">
          {/* Install card */}
          {!isInstalled && (canPrompt || needsIosSteps) && (
            <Reveal delay={100}>
              <section className="relative overflow-hidden rounded-[2rem] border border-gold-300/30 bg-gradient-to-br from-gold-300/15 via-plum-900 to-plum-900 p-6">
                <h2 className="font-display text-xl font-semibold text-cream-50">Get the app</h2>
                <p className="mt-1.5 text-sm text-cream-300">Install Sorevya for a full-screen app with notifications. No app store needed.</p>
                <InstallButton variant="gold" className="mt-5" />
              </section>
            </Reveal>
          )}

          <Reveal delay={200}>
            <section className="rounded-[2rem] border border-white/[0.07] bg-plum-900/70 p-6">
              <div className="flex items-center gap-3">
                <span className="bg-gradient-royal flex h-10 w-10 items-center justify-center rounded-xl text-cream-50">
                  <ShieldCheck size={20} />
                </span>
                <h2 className="font-bold text-cream-50">Safety, always on</h2>
              </div>
              <p className="mt-3 text-sm leading-relaxed text-cream-300">Report anything in two taps, block anyone instantly, and get urgent help with image abuse.</p>
              <Link href="/safety" className="mt-4 inline-flex items-center gap-1.5 text-sm font-semibold text-gold-300 hover:text-gold-200">
                Visit the Safety Centre <ArrowRight size={16} />
              </Link>
            </section>
          </Reveal>
        </div>
      </div>

      {/* Quick actions */}
      <div className="mt-8 grid gap-4 sm:grid-cols-3">
        {[
          { href: "/app/discover", icon: Compass, title: "Discover", body: `${members.filter((m) => m.online).length} people online near you`, tone: "gold" },
          { href: "/app/messages", icon: MessageCircle, title: "Messages", body: unreadTotal ? `${unreadTotal} new for you` : "You're all caught up", tone: "royal" },
          { href: "/app/ai", icon: Sparkles, title: "Sorevya AI", body: `${aiCredits} free suggestions left today`, tone: "royal" },
        ].map(({ href, icon: Icon, title, body, tone }, i) => (
          <Reveal key={href} delay={i * 110}>
            <Link href={href} className="group relative flex h-full items-center gap-4 overflow-hidden rounded-3xl border border-white/[0.07] bg-plum-900/60 p-5 transition-all duration-500 hover:-translate-y-1 hover:border-gold-300/40">
              <span className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl transition-transform duration-500 group-hover:-rotate-6 group-hover:scale-110 ${tone === "gold" ? "bg-gradient-gold text-plum-950" : "bg-gradient-royal text-cream-50"}`}>
                <Icon size={22} />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block font-bold text-cream-50">{title}</span>
                <span className="block truncate text-sm text-cream-300">{body}</span>
              </span>
              <ArrowRight size={18} className="text-cream-500 transition-transform group-hover:translate-x-1 group-hover:text-gold-300" />
            </Link>
          </Reveal>
        ))}
      </div>

      {/* New near you */}
      <Reveal className="mt-10 flex items-end justify-between">
        <h2 className="font-display text-2xl font-semibold text-cream-50">New near you</h2>
        <Link href="/app/discover" className="text-sm font-semibold text-gold-300 hover:text-gold-200">See all</Link>
      </Reveal>
      <div className="-mx-4 mt-4 flex snap-x gap-4 overflow-x-auto px-4 pb-3 [scrollbar-width:none] sm:mx-0 sm:px-0">
        {members.filter((m) => !blocked.has(m.id)).slice(0, 8).map((m, i) => (
          <Link
            key={m.id}
            href="/app/discover"
            className="group relative aspect-[3/4] w-40 shrink-0 snap-start animate-fade-up overflow-hidden rounded-3xl border border-white/[0.07] sm:w-44"
            style={{ animationDelay: `${i * 70}ms` }}
          >
            <div className="absolute inset-0 transition-transform duration-700 group-hover:scale-105">
              <MemberArt seed={m.art[0]} />
            </div>
            <div className="absolute inset-0 bg-gradient-to-t from-plum-950 via-transparent to-transparent" />
            <div className="absolute inset-x-0 bottom-0 p-3">
              <p className="flex items-center gap-1 font-semibold text-cream-50">
                {m.name}, {m.age} {m.verified && <BadgeCheck size={14} className="text-gold-300" />}
              </p>
              <p className="flex items-center gap-1 text-[11px] text-cream-300">
                <MapPin size={11} className="text-gold-300" /> ~{m.miles} mi · {m.city}
              </p>
            </div>
            {m.online && <span className="absolute right-3 top-3 h-2.5 w-2.5 rounded-full bg-emerald-400 ring-2 ring-plum-950" />}
          </Link>
        ))}
      </div>
    </div>
  );
}

function ProgressRing({ pct }: { pct: number }) {
  const [shown, setShown] = useState(0);
  useEffect(() => {
    const id = setTimeout(() => setShown(pct), 250);
    return () => clearTimeout(id);
  }, [pct]);
  const c = 2 * Math.PI * 42;
  return (
    <div className="relative h-32 w-32 shrink-0 self-center sm:self-auto">
      <svg viewBox="0 0 100 100" className="h-full w-full -rotate-90">
        <circle cx="50" cy="50" r="42" fill="none" stroke="rgba(255,255,255,0.1)" strokeWidth="8" />
        <circle
          cx="50"
          cy="50"
          r="42"
          fill="none"
          stroke="url(#ring-g)"
          strokeWidth="8"
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={c - (c * shown) / 100}
          className="transition-[stroke-dashoffset] duration-[1400ms] ease-out"
        />
        <defs>
          <linearGradient id="ring-g" x1="0" x2="1">
            <stop offset="0" stopColor="#fce454" />
            <stop offset="1" stopColor="#fc9c0c" />
          </linearGradient>
        </defs>
      </svg>
      <span className="absolute inset-0 flex flex-col items-center justify-center">
        <span className="font-display text-3xl font-semibold text-cream-50">{pct}%</span>
        <span className="text-[10px] font-bold uppercase tracking-wider text-cream-500">set up</span>
      </span>
    </div>
  );
}
