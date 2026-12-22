"use client";

import Link from "next/link";
import { useEffect, useState, type ComponentType, type ReactNode, type SVGProps } from "react";
import { bio as writeBio, coach, openers, replies, tones, type CoachResult, type Tone } from "@/lib/ai";
import { HttpError } from "@/lib/api/client";
import type { Member } from "@/lib/mock/data";
import { AlertTriangle, BadgeCheck, Check, Copy, Lock, MessageCircle, Sparkles, User, X } from "../icons";
import { useToast } from "../ui/Toast";
import { AI_DAILY_FREE, useAppData } from "./AppData";
import { MemberAvatar } from "./MemberUI";

type ToolId = "openers" | "reply" | "bio" | "coach";
type IconT = ComponentType<SVGProps<SVGSVGElement> & { size?: number }>;

const tools: { id: ToolId; label: string; blurb: string; icon: IconT }[] = [
  { id: "openers", label: "Openers", blurb: "First messages from their profile", icon: Sparkles },
  { id: "reply", label: "Reply help", blurb: "Stuck? Get three replies", icon: MessageCircle },
  { id: "bio", label: "Bio writer", blurb: "A bio that sounds like you", icon: User },
  { id: "coach", label: "Message coach", blurb: "Check before you send", icon: Check },
];

export function SorevyaAI() {
  const { aiCredits } = useAppData();
  const [tool, setTool] = useState<ToolId>("openers");
  const [preset, setPreset] = useState<string | null>(null);

  useEffect(() => {
    const p = new URLSearchParams(window.location.search);
    const t = p.get("tool") as ToolId | null;
    if (t && tools.some((x) => x.id === t)) setTool(t);
    if (p.get("m")) setPreset(p.get("m"));
  }, []);

  return (
    <div className="mx-auto max-w-5xl">
      {/* Hero */}
      <section className="relative overflow-hidden rounded-[2rem] border border-royal-300/25 bg-gradient-to-br from-royal-600/50 via-plum-850 to-plum-950 p-6 sm:p-9">
        <div aria-hidden="true" className="absolute -right-10 -top-10 h-64 w-64">
          <div className="absolute inset-0 animate-spin-slow rounded-full bg-[conic-gradient(from_0deg,#fce454,#c026d3,#fc9c0c,#9c0cb4,#fce454)] opacity-60 blur-2xl" />
          <div className="absolute inset-10 animate-orbit rounded-full bg-gold-300/40 blur-xl" />
        </div>
        <div className="relative flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
          <div className="animate-fade-up">
            <p className="flex items-center gap-2 text-xs font-bold uppercase tracking-[0.22em] text-royal-200">
              <Sparkles size={14} /> Your wingman
            </p>
            <h1 className="mt-2 font-display text-4xl font-semibold tracking-wide text-cream-50 sm:text-5xl">
              Sorevya <span className="text-shimmer-gold">AI</span>
            </h1>
            <p className="mt-2 max-w-md text-sm leading-relaxed text-cream-300">
              Better first messages, smoother replies and a bio that sounds like you. You always press send.
            </p>
          </div>
          <div className="animate-fade-up rounded-2xl border border-white/10 bg-plum-950/50 p-4 backdrop-blur [animation-delay:150ms]">
            <p className="text-xs text-cream-500">Free suggestions today</p>
            <div className="mt-2 flex items-center gap-1.5">
              {Array.from({ length: AI_DAILY_FREE }).map((_, i) => (
                <span key={i} className={`h-2.5 w-8 rounded-full transition-all duration-500 ${i < aiCredits ? "bg-gradient-to-r from-gold-300 to-gold-500 shadow-[0_0_10px_rgba(252,180,12,0.6)]" : "bg-white/10"}`} />
              ))}
              <span className="ml-2 text-sm font-bold text-cream-50">{aiCredits}/{AI_DAILY_FREE}</span>
            </div>
            <Link href="/membership" className="mt-2 inline-block text-xs font-semibold text-gold-300 hover:text-gold-200">
              Unlimited with Premium →
            </Link>
          </div>
        </div>
      </section>

      {/* Tool picker */}
      <div className="mt-6 grid grid-cols-2 gap-3 lg:grid-cols-4" role="tablist" aria-label="Sorevya AI tools">
        {tools.map((t, i) => {
          const on = tool === t.id;
          return (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={on}
              onClick={() => setTool(t.id)}
              style={{ animationDelay: `${i * 70}ms` }}
              className={`group flex animate-fade-up items-center gap-3 rounded-2xl border p-3.5 text-left transition-all duration-300 ${
                on ? "border-gold-300/60 bg-gold-300/10 shadow-[0_15px_40px_-20px_rgba(252,180,12,0.8)]" : "border-white/[0.07] bg-plum-900/60 hover:-translate-y-0.5 hover:border-white/20"
              }`}
            >
              <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl transition-all duration-500 ${on ? "bg-gradient-gold rotate-[-6deg] text-plum-950" : "bg-plum-800 text-royal-200 group-hover:text-gold-300"}`}>
                <t.icon size={19} />
              </span>
              <span className="min-w-0">
                <span className="block text-sm font-bold text-cream-50">{t.label}</span>
                <span className="hidden truncate text-xs text-cream-500 sm:block">{t.blurb}</span>
              </span>
            </button>
          );
        })}
      </div>

      <section key={tool} className="mt-6 animate-step-in rounded-[2rem] border border-white/[0.07] bg-plum-900/60 p-5 sm:p-7">
        {tool === "openers" && <Openers preset={preset} />}
        {tool === "reply" && <ReplyHelp />}
        {tool === "bio" && <BioWriter />}
        {tool === "coach" && <Coach />}
      </section>

      <p className="mt-6 flex items-start justify-center gap-2 text-center text-xs text-cream-500">
        <Lock size={13} className="mt-px shrink-0" /> Sorevya AI never sees photos. Names, numbers and locations are removed before anything is processed.
      </p>
    </div>
  );
}

/* ------------------------------------------------------------------ */

function ToneRow({ tone, setTone }: { tone: Tone; setTone: (t: Tone) => void }) {
  return (
    <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Tone">
      {tones.map((t) => (
        <button
          key={t}
          type="button"
          role="radio"
          aria-checked={tone === t}
          onClick={() => setTone(t)}
          className={`rounded-full px-4 py-2 text-sm font-semibold transition-all duration-300 ${
            tone === t ? "scale-105 bg-gold-300 text-plum-950 shadow-[0_0_16px_rgba(252,180,12,0.45)]" : "border border-white/12 text-cream-300 hover:border-white/30 hover:text-cream-50"
          }`}
        >
          {t}
        </button>
      ))}
    </div>
  );
}

function GenerateButton({ busy, onClick, disabled, children = "Generate" }: { busy: boolean; onClick: () => void; disabled?: boolean; children?: ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={busy || disabled}
      className="bg-gradient-royal btn-shine relative flex h-12 items-center justify-center gap-2 rounded-full px-7 font-bold text-cream-50 shadow-[0_14px_40px_-12px_rgba(156,12,180,0.8)] transition-all enabled:hover:-translate-y-0.5 disabled:opacity-50"
    >
      <Sparkles size={18} className={busy ? "animate-spin" : ""} />
      {busy ? "Thinking…" : children}
    </button>
  );
}

function Typed({ text, delay = 0 }: { text: string; delay?: number }) {
  const [n, setN] = useState(0);
  useEffect(() => {
    setN(0);
    let i = 0;
    let id: ReturnType<typeof setInterval>;
    const start = setTimeout(() => {
      id = setInterval(() => {
        i += 2;
        setN(i);
        if (i >= text.length) clearInterval(id);
      }, 18);
    }, delay);
    return () => {
      clearTimeout(start);
      clearInterval(id);
    };
  }, [text, delay]);
  return (
    <>
      {text.slice(0, n)}
      {n < text.length && <span className="ml-px inline-block h-4 w-[2px] translate-y-0.5 animate-blink bg-gold-300" />}
    </>
  );
}

function ResultCard({ text, index, actions }: { text: string; index: number; actions?: ReactNode }) {
  const toast = useToast();
  return (
    <div className="animate-fade-up rounded-2xl border border-white/[0.08] bg-plum-950/60 p-4" style={{ animationDelay: `${index * 140}ms` }}>
      <p className="min-h-[3rem] text-[15px] leading-relaxed text-cream-50">
        <Typed text={text} delay={index * 350} />
      </p>
      <div className="mt-3 flex flex-wrap gap-2">
        <button
          type="button"
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(text);
              toast({ tone: "success", title: "Copied" });
            } catch {
              toast({ tone: "error", title: "Couldn't copy on this device" });
            }
          }}
          className="flex items-center gap-1.5 rounded-full border border-white/10 px-3 py-1.5 text-xs font-semibold text-cream-300 hover:text-cream-50"
        >
          <Copy size={13} /> Copy
        </button>
        {actions}
      </div>
    </div>
  );
}

function OutOfCredits() {
  return (
    <div className="mt-6 flex animate-fade-up flex-col items-center rounded-2xl border border-gold-300/30 bg-gold-300/[0.06] p-6 text-center">
      <Sparkles size={26} className="text-gold-300" />
      <p className="mt-3 font-semibold text-cream-50">You&apos;ve used today&apos;s free suggestions</p>
      <p className="mt-1 text-sm text-cream-300">They refresh tomorrow, or go Premium for unlimited Sorevya AI.</p>
      <Link href="/membership" className="bg-gradient-gold mt-4 rounded-full px-5 py-2.5 text-sm font-bold text-plum-950">
        See Premium
      </Link>
    </div>
  );
}

function useGenerate<T>() {
  const { spendAiCredit } = useAppData();
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const [out, setOut] = useState<T | null>(null);
  const [empty, setEmpty] = useState(false);
  const run = async (fn: () => Promise<T>) => {
    if (!spendAiCredit()) return setEmpty(true);
    setEmpty(false);
    setBusy(true);
    setOut(null);
    try {
      setOut(await fn());
    } catch (e) {
      // 402 = today's free uses are gone (the server keeps count)
      if (e instanceof HttpError && e.status === 402) setEmpty(true);
      else toast({ tone: "error", title: e instanceof Error ? e.message : "Sorevya AI is busy. Try again in a moment." });
    } finally {
      setBusy(false);
    }
  };
  return { busy, out, empty, run };
}

function Openers({ preset }: { preset: string | null }) {
  const { blocked, connection, members } = useAppData();
  const pool = members.filter((m) => !blocked.has(m.id));
  const [whoId, setWho] = useState<Member | undefined>(pool.find((m) => m.id === preset) ?? pool[2] ?? pool[0]);
  const who = whoId ?? pool[0];
  const [tone, setTone] = useState<Tone>("Playful");
  const g = useGenerate<string[]>();

  useEffect(() => {
    const m = pool.find((x) => x.id === preset);
    if (m) setWho(m);
  }, [preset]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!who)
    return <p className="rounded-2xl border border-white/[0.07] p-5 text-sm text-cream-300">Match with someone first, then Sorevya AI can suggest an opener from their profile.</p>;

  return (
    <div>
      <h2 className="text-lg font-bold text-cream-50">Who do you want to message?</h2>
      <div className="-mx-1 mt-4 flex gap-3 overflow-x-auto px-1 pb-2 [scrollbar-width:none]">
        {pool.map((m) => (
          <button
            key={m.id}
            type="button"
            onClick={() => setWho(m)}
            aria-pressed={who.id === m.id}
            className={`flex shrink-0 flex-col items-center gap-1.5 rounded-2xl p-2 transition-all ${who.id === m.id ? "bg-gold-300/10" : "opacity-70 hover:opacity-100"}`}
          >
            <MemberAvatar m={m} size={56} ring={who.id === m.id} />
            <span className="text-xs font-semibold text-cream-100">{m.name}</span>
          </button>
        ))}
      </div>
      <div className="mt-4 rounded-2xl border border-white/[0.07] bg-plum-950/40 p-4 text-sm text-cream-300">
        <span className="font-semibold text-cream-50">{who.name}</span> · {who.interests.join(", ")}
        {who.prompts[0] && <span className="mt-1 block italic">“{who.prompts[0].a}”</span>}
      </div>
      <p className="mt-5 text-xs font-bold uppercase tracking-[0.18em] text-gold-300">Tone</p>
      <div className="mt-3 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <ToneRow tone={tone} setTone={setTone} />
        <GenerateButton busy={g.busy} onClick={() => g.run(() => openers(who, tone))}>
          Write openers
        </GenerateButton>
      </div>
      {g.empty && <OutOfCredits />}
      {g.busy && <Skeletons />}
      {g.out && (
        <div className="mt-6 space-y-3">
          {g.out.map((s, i) => (
            <ResultCard
              key={s}
              text={s}
              index={i}
              actions={
                connection(who.id) === "connected" ? (
                  <Link href={`/app/messages?c=${who.id}&draft=${encodeURIComponent(s)}`} className="bg-gradient-gold flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-bold text-plum-950">
                    <MessageCircle size={13} /> Use in chat
                  </Link>
                ) : (
                  <span className="flex items-center gap-1 text-xs text-cream-500">Connect with {who.name} to send this</span>
                )
              }
            />
          ))}
        </div>
      )}
    </div>
  );
}

function ReplyHelp() {
  const [their, setTheir] = useState("");
  const [tone, setTone] = useState<Tone>("Witty");
  const g = useGenerate<string[]>();
  return (
    <div>
      <h2 className="text-lg font-bold text-cream-50">What did they say?</h2>
      <textarea
        value={their}
        onChange={(e) => setTheir(e.target.value)}
        rows={3}
        maxLength={500}
        placeholder="Paste their last message… e.g. “What's the most spontaneous thing you've ever done?”"
        className="mt-4 w-full resize-none rounded-2xl border border-white/10 bg-plum-950/60 p-4 text-[15px] text-cream-50 outline-none placeholder:text-cream-500 focus:border-gold-300/60"
      />
      <div className="mt-4 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <ToneRow tone={tone} setTone={setTone} />
        <GenerateButton busy={g.busy} disabled={!their.trim()} onClick={() => g.run(() => replies(their, tone))}>
          Suggest replies
        </GenerateButton>
      </div>
      {g.empty && <OutOfCredits />}
      {g.busy && <Skeletons />}
      {g.out && <div className="mt-6 space-y-3">{g.out.map((s, i) => <ResultCard key={s} text={s} index={i} />)}</div>}
    </div>
  );
}

const bioIdeas = ["live music", "Sunday roasts", "spontaneous trips", "terrible puns", "dogs", "cocktails", "hiking", "board games", "comedy nights", "good coffee"];

function BioWriter() {
  const toast = useToast();
  const { profile, setProfile } = useAppData();
  const [keys, setKeys] = useState<string[]>(["live music", "spontaneous trips"]);
  const [custom, setCustom] = useState("");
  const [tone, setTone] = useState<Tone>("Playful");
  const g = useGenerate<string>();
  const toggle = (k: string) => setKeys((ks) => (ks.includes(k) ? ks.filter((x) => x !== k) : ks.length < 5 ? [...ks, k] : ks));

  return (
    <div>
      <h2 className="text-lg font-bold text-cream-50">Pick up to five things about you</h2>
      <div className="mt-4 flex flex-wrap gap-2">
        {[...new Set([...bioIdeas, ...keys])].map((k) => (
          <button
            key={k}
            type="button"
            aria-pressed={keys.includes(k)}
            onClick={() => toggle(k)}
            className={`flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-sm transition-all ${keys.includes(k) ? "border-royal-300 bg-royal-400 text-cream-50" : "border-white/12 text-cream-100 hover:border-white/30"}`}
          >
            {keys.includes(k) && <Check size={13} />} {k}
          </button>
        ))}
      </div>
      <form
        className="mt-3 flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          const c = custom.trim().toLowerCase();
          if (c && !keys.includes(c) && keys.length < 5) setKeys([...keys, c]);
          setCustom("");
        }}
      >
        <input
          value={custom}
          onChange={(e) => setCustom(e.target.value)}
          maxLength={30}
          placeholder="Add your own…"
          className="min-w-0 flex-1 rounded-full border border-white/10 bg-plum-950/60 px-4 py-2 text-sm text-cream-50 outline-none placeholder:text-cream-500 focus:border-gold-300/60"
        />
        <button type="submit" className="rounded-full border border-white/15 px-4 text-sm font-semibold text-cream-100 hover:border-gold-300/50">
          Add
        </button>
      </form>
      <div className="mt-5 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <ToneRow tone={tone} setTone={setTone} />
        <GenerateButton busy={g.busy} disabled={!keys.length} onClick={() => g.run(() => writeBio(keys, tone))}>
          Write my bio
        </GenerateButton>
      </div>
      {g.empty && <OutOfCredits />}
      {g.busy && <Skeletons n={1} />}
      {g.out && (
        <div className="mt-6">
          <ResultCard
            text={g.out}
            index={0}
            actions={
              <button
                type="button"
                onClick={() => {
                  setProfile({ ...profile, bio: g.out! });
                  toast({ tone: "success", title: "Bio updated", body: "You can tweak it on your profile." });
                }}
                className="bg-gradient-gold flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-bold text-plum-950"
              >
                <User size={13} /> Use as my bio
              </button>
            }
          />
        </div>
      )}
    </div>
  );
}

function Coach() {
  const [msg, setMsg] = useState("");
  const g = useGenerate<CoachResult>();
  const r = g.out;
  const colour = r ? (r.verdict === "great" ? "text-emerald-300" : r.verdict === "good" ? "text-gold-300" : "text-heart-400") : "";
  const stroke = r ? (r.verdict === "great" ? "#34d399" : r.verdict === "good" ? "#fccc0c" : "#ff3b4f") : "#fccc0c";
  const c = 2 * Math.PI * 40;

  return (
    <div>
      <h2 className="text-lg font-bold text-cream-50">Check a message before you send it</h2>
      <textarea
        value={msg}
        onChange={(e) => setMsg(e.target.value)}
        rows={3}
        maxLength={500}
        placeholder="Type the message you're thinking of sending…"
        className="mt-4 w-full resize-none rounded-2xl border border-white/10 bg-plum-950/60 p-4 text-[15px] text-cream-50 outline-none placeholder:text-cream-500 focus:border-gold-300/60"
      />
      <div className="mt-4 flex justify-end">
        <GenerateButton busy={g.busy} disabled={!msg.trim()} onClick={() => g.run(() => coach(msg))}>
          Check it
        </GenerateButton>
      </div>
      {g.empty && <OutOfCredits />}
      {r && (
        <div className="mt-6 grid animate-fade-up gap-5 rounded-2xl border border-white/[0.08] bg-plum-950/60 p-5 sm:grid-cols-[auto_1fr] sm:items-center">
          <div className="relative mx-auto h-28 w-28">
            <svg viewBox="0 0 100 100" className="h-full w-full -rotate-90">
              <circle cx="50" cy="50" r="40" fill="none" stroke="rgba(255,255,255,0.1)" strokeWidth="9" />
              <circle cx="50" cy="50" r="40" fill="none" stroke={stroke} strokeWidth="9" strokeLinecap="round" strokeDasharray={c} strokeDashoffset={c - (c * r.score) / 100} className="transition-[stroke-dashoffset] duration-1000 ease-out" />
            </svg>
            <span className="absolute inset-0 flex flex-col items-center justify-center">
              <span className={`font-display text-3xl font-semibold ${colour}`}>{r.score}</span>
              <span className="text-[10px] font-bold uppercase tracking-wider text-cream-500">score</span>
            </span>
          </div>
          <div>
            <p className={`flex items-center gap-2 font-bold ${colour}`}>
              {r.verdict === "careful" ? <AlertTriangle size={18} /> : r.verdict === "great" ? <BadgeCheck size={18} /> : <Sparkles size={18} />}
              {r.verdict === "great" ? "Great message" : r.verdict === "good" ? "Good, could be better" : "Worth rethinking"}
            </p>
            <ul className="mt-2 space-y-1.5">
              {r.notes.map((n) => (
                <li key={n} className="flex items-start gap-2 text-sm text-cream-300">
                  {r.verdict === "great" ? <Check size={15} className="mt-0.5 shrink-0 text-emerald-300" /> : <X size={15} className="mt-0.5 shrink-0 text-cream-500" />}
                  {n}
                </li>
              ))}
            </ul>
          </div>
          {r.verdict !== "great" && (
            <div className="sm:col-span-2">
              <p className="text-xs font-bold uppercase tracking-[0.18em] text-gold-300">Try instead</p>
              <div className="mt-2">
                <ResultCard text={r.improved} index={0} />
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function Skeletons({ n = 3 }: { n?: number }) {
  return (
    <div className="mt-6 space-y-3" aria-label="Generating">
      {Array.from({ length: n }).map((_, i) => (
        <div key={i} className="relative h-20 overflow-hidden rounded-2xl bg-plum-950/60">
          <div className="absolute inset-0 animate-shimmer bg-[linear-gradient(110deg,transparent_30%,rgba(192,38,211,0.18)_50%,transparent_70%)] bg-[length:200%_100%]" style={{ animationDelay: `${i * 150}ms` }} />
        </div>
      ))}
    </div>
  );
}
