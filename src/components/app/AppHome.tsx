"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { sendPartnerInvite } from "@/lib/auth/api";
import { useSession } from "@/lib/auth/useSession";
import { isValidEmail } from "@/lib/auth/validation";
import { ArrowRight, BadgeCheck, Check, Compass, Copy, Lock, Mail, MessageCircle, ShieldCheck, Share, Sparkles, User, Users } from "../icons";
import { Reveal } from "../motion/Reveal";
import { InstallButton } from "../pwa/InstallButton";
import { useInstall } from "../pwa/InstallProvider";
import { useToast } from "../ui/Toast";

function greeting() {
  const h = new Date().getHours();
  return h < 12 ? "Good morning" : h < 18 ? "Good afternoon" : "Good evening";
}

export function AppHome() {
  const session = useSession();
  const toast = useToast();
  const { canPrompt, needsIosSteps, isInstalled } = useInstall();
  const [hello, setHello] = useState("Welcome");
  useEffect(() => setHello(greeting()), []);

  if (!session) return null;

  const shared = session.profileType !== "single";
  const steps = [
    { id: "account", label: "Create your account", done: true, href: null as string | null, icon: User },
    { id: "email", label: "Confirm your email", done: session.emailVerified, href: "/verify-email", icon: Mail },
    { id: "age", label: "Verify your age", done: session.ageVerified, href: "/verify-age", icon: ShieldCheck },
    ...(shared
      ? [{ id: "invite", label: session.profileType === "couple" ? "Invite your partner" : "Invite your group", done: session.invites.length > 0, href: "#invite", icon: Users }]
      : []),
    { id: "profile", label: "Complete your profile", done: session.profileComplete, href: null, icon: Sparkles },
    { id: "privacy", label: "Set your privacy", done: session.privacySet, href: null, icon: Lock },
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
                ? "Your profile is ready. Discovery opens in the next build."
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

          {shared && <InviteCard onSent={(email) => toast({ tone: "success", title: "Invite sent", body: `We've emailed ${email}.` })} />}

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

      {/* Coming next */}
      <Reveal className="mt-10">
        <h2 className="font-display text-xl font-semibold text-cream-50">Coming in the next build</h2>
      </Reveal>
      <div className="mt-5 grid gap-4 sm:grid-cols-3">
        {[
          { icon: Compass, title: "Discover", body: "Verified members near you, by miles, filters and vibe." },
          { icon: MessageCircle, title: "Messages", body: "Real-time chat with consent-first private photos." },
          { icon: Sparkles, title: "Spark", body: "Your AI wingman for openers and replies." },
        ].map(({ icon: Icon, title, body }, i) => (
          <Reveal key={title} delay={i * 110}>
            <div className="group relative h-full overflow-hidden rounded-3xl border border-white/[0.07] bg-plum-900/60 p-6">
              <div aria-hidden="true" className="absolute inset-0 bg-[repeating-linear-gradient(135deg,transparent_0_14px,rgba(255,255,255,0.02)_14px_28px)]" />
              <span className="relative flex h-11 w-11 items-center justify-center rounded-xl bg-plum-800 text-gold-300 transition-transform duration-500 group-hover:scale-110 group-hover:-rotate-6">
                <Icon size={22} />
              </span>
              <h3 className="relative mt-4 font-bold text-cream-50">{title}</h3>
              <p className="relative mt-1.5 text-sm text-cream-300">{body}</p>
              <span className="relative mt-4 inline-block rounded-full bg-white/5 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-cream-500">Soon</span>
            </div>
          </Reveal>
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

function InviteCard({ onSent }: { onSent: (email: string) => void }) {
  const session = useSession();
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const link = typeof window !== "undefined" ? `${window.location.origin}/invite?code=demo-${(session?.displayName ?? "").length}` : "";

  const share = async () => {
    const data = { title: "Join me on Sorevya", text: `Join my ${session?.profileType} profile on Sorevya`, url: link };
    try {
      if (navigator.share) await navigator.share(data);
      else {
        await navigator.clipboard.writeText(link);
        onSent("your clipboard");
      }
    } catch {
      /* cancelled */
    }
  };

  return (
    <Reveal delay={150}>
      <section id="invite" className="rounded-[2rem] border border-white/[0.07] bg-plum-900/70 p-6">
        <h2 className="font-display text-xl font-semibold text-cream-50">{session?.profileType === "couple" ? "Invite your partner" : "Invite your group"}</h2>
        {session && session.invites.length > 0 && (
          <ul className="mt-4 space-y-2">
            {session.invites.map((i) => (
              <li key={i.email} className="flex items-center justify-between rounded-xl bg-plum-950/50 px-3 py-2 text-sm">
                <span className="truncate text-cream-100">{i.email}</span>
                <span className="ml-3 shrink-0 rounded-full bg-gold-300/15 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-gold-200">{i.status}</span>
              </li>
            ))}
          </ul>
        )}
        <form
          className="mt-4 flex gap-2"
          onSubmit={async (e) => {
            e.preventDefault();
            if (!isValidEmail(email)) return;
            setBusy(true);
            await sendPartnerInvite(email);
            setBusy(false);
            onSent(email);
            setEmail("");
          }}
        >
          <input
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="Their email"
            aria-label="Email to invite"
            className="min-w-0 flex-1 rounded-full border border-white/10 bg-plum-950/60 px-4 py-2.5 text-sm text-cream-50 outline-none placeholder:text-cream-500 focus:border-gold-300/60"
          />
          <button type="submit" disabled={busy || !isValidEmail(email)} className="bg-gradient-gold rounded-full px-4 text-sm font-bold text-plum-950 disabled:opacity-50">
            {busy ? "…" : "Send"}
          </button>
        </form>
        <button type="button" onClick={share} className="mt-3 inline-flex items-center gap-2 text-sm font-semibold text-gold-300 hover:text-gold-200">
          {typeof navigator !== "undefined" && "share" in navigator ? <Share size={16} /> : <Copy size={16} />} Share an invite link instead
        </button>
      </section>
    </Reveal>
  );
}
