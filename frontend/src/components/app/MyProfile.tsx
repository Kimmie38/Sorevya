"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { logout } from "@/lib/auth/api";
import { writeSession } from "@/lib/auth/session";
import { disablePush, enablePush, pushState, type PushState } from "@/lib/push";
import { useSession } from "@/lib/auth/useSession";
import { allInterests, lookingForOptions, promptOptions } from "@/lib/mock/data";
import { AlertTriangle, BadgeCheck, Ban, Bell, Check, ChevronRight, Download, Eye, EyeOff, ImageLock, Lock, MapPin, PlusSquare, Settings, ShieldCheck, Sparkles, Users, X } from "../icons";
import { Modal } from "../ui/Modal";
import { useToast } from "../ui/Toast";
import { Composer, PostCard } from "./Moments";
import { useAppData, type MyProfile as Profile, type Photo, type Privacy } from "./AppData";
import { Avatar } from "./AppShell";
import { MemberArt } from "./MemberArt";
import { MemberAvatar } from "./MemberUI";

type Tab = "profile" | "moments" | "photos" | "privacy";
const MAX_PUBLIC = 6;
const MAX_PRIVATE = 6;
const MAX_INTERESTS = 8;

export function MyProfile() {
  const session = useSession();
  const { profile, setProfile } = useAppData();
  const [tab, setTab] = useState<Tab>("profile");

  useEffect(() => {
    const t = new URLSearchParams(window.location.search).get("tab");
    if (t === "photos" || t === "privacy" || t === "moments") setTab(t);
  }, []);

  if (!session) return null;

  const cover = profile.photos.find((p) => !p.private && p.status === "live");
  const checks = [
    { label: "Profile photo", done: !!cover },
    { label: "Bio", done: profile.bio.trim().length >= 30 },
    { label: "3+ interests", done: profile.interests.length >= 3 },
    { label: "Looking for", done: profile.lookingFor.length > 0 },
    { label: "A prompt answer", done: profile.prompts.some((p) => p.a.trim()) },
    { label: "Age verified", done: session.ageVerified },
  ];
  const pct = Math.round((checks.filter((c) => c.done).length / checks.length) * 100);

  return (
    <div className="mx-auto max-w-5xl">
      {/* Header */}
      <section className="relative overflow-hidden rounded-[2rem] border border-white/[0.07]">
        <div aria-hidden="true" className="h-32 bg-[radial-gradient(100%_120%_at_100%_0%,rgba(252,204,12,0.45),transparent_55%),linear-gradient(130deg,#c026d3,#6c0c84_55%,#2a0838)] sm:h-40">
          <div className="h-full w-full animate-shimmer bg-[linear-gradient(115deg,transparent_35%,rgba(255,255,255,0.12)_50%,transparent_65%)] bg-[length:200%_100%]" />
        </div>
        <div className="relative bg-plum-900/80 px-5 pb-6 sm:px-8">
          <div className="-mt-14 flex flex-col gap-4 sm:-mt-16 sm:flex-row sm:items-end">
            <div className="relative w-fit animate-pop">
              <span className="absolute -inset-1.5 animate-spin-slow rounded-full bg-[conic-gradient(from_0deg,#fce454,#c026d3,#fc9c0c,#fce454)] opacity-80 blur-[3px]" />
              <span className="relative block rounded-full border-4 border-plum-900">
                <Avatar name={session.displayName} url={cover?.url} size={112} />
              </span>
            </div>
            <div className="flex-1 animate-fade-up sm:pb-2">
              <h1 className="flex items-center gap-2 font-display text-3xl font-semibold text-cream-50">
                {session.displayName}
                {session.ageVerified ? (
                  <BadgeCheck size={26} className="text-gold-300" aria-label="Verified" />
                ) : (
                  <Link href="/verify-age" className="rounded-full border border-gold-300/40 px-2.5 py-1 font-sans text-xs font-semibold text-gold-200 hover:bg-gold-300/10">
                    Get verified
                  </Link>
                )}
              </h1>
              <p className="mt-1 flex items-center gap-1.5 text-sm text-cream-300">
                <MapPin size={14} className="text-gold-300" /> {profile.city || "Add your city"} · Free plan
              </p>
            </div>
            <div className="w-full rounded-2xl border border-white/[0.07] bg-plum-950/50 p-4 sm:w-64">
              <div className="flex items-center justify-between text-sm">
                <span className="font-semibold text-cream-50">Profile strength</span>
                <span className="font-bold text-gold-300">{pct}%</span>
              </div>
              <div className="mt-2 h-2 overflow-hidden rounded-full bg-white/10">
                <div className="h-full rounded-full bg-gradient-to-r from-gold-300 to-gold-500 shadow-[0_0_12px_rgba(252,180,12,0.7)] transition-[width] duration-1000 ease-out" style={{ width: `${pct}%` }} />
              </div>
              <p className="mt-2 text-xs text-cream-500">{checks.find((c) => !c.done) ? `Next: ${checks.find((c) => !c.done)!.label.toLowerCase()}` : "Looking great!"}</p>
            </div>
          </div>
        </div>
      </section>

      <AccountCards />

      {/* Tabs */}
      <div role="tablist" aria-label="Profile sections" className="relative mt-6 grid grid-cols-4 rounded-full border border-white/10 bg-plum-900/70 p-1 sm:max-w-lg">
        <span
          aria-hidden="true"
          className="bg-gradient-gold absolute inset-y-1 left-1 w-[calc((100%-0.5rem)/4)] rounded-full shadow-[0_0_16px_rgba(252,180,12,0.45)] transition-transform duration-500 ease-[cubic-bezier(0.3,1.4,0.5,1)]"
          style={{ transform: `translateX(${["profile", "moments", "photos", "privacy"].indexOf(tab) * 100}%)` }}
        />
        {(["profile", "moments", "photos", "privacy"] as const).map((t) => (
          <button
            key={t}
            role="tab"
            type="button"
            aria-selected={tab === t}
            onClick={() => setTab(t)}
            className={`relative z-10 min-w-0 rounded-full py-2.5 text-[13px] font-semibold capitalize transition-colors sm:text-sm ${tab === t ? "text-plum-950" : "text-cream-300 hover:text-cream-50"}`}
          >
            {t}
          </button>
        ))}
      </div>

      <div key={tab} className="mt-6 animate-step-in">
        {tab === "profile" && <EditProfile profile={profile} onSave={setProfile} />}
        {tab === "moments" && <MyMoments />}
        {tab === "photos" && <Photos profile={profile} onChange={setProfile} />}
        {tab === "privacy" && <PrivacySettings />}
      </div>
    </div>
  );
}

function Card({ title, children, aside }: { title: string; children: ReactNode; aside?: ReactNode }) {
  return (
    <section className="rounded-[1.75rem] border border-white/[0.07] bg-plum-900/60 p-5 sm:p-6">
      <div className="flex items-center justify-between gap-3">
        <h2 className="font-bold text-cream-50">{title}</h2>
        {aside}
      </div>
      <div className="mt-4">{children}</div>
    </section>
  );
}

function Chips({ options, value, onChange, max, accent = "gold" }: { options: string[]; value: string[]; onChange: (v: string[]) => void; max?: number; accent?: "gold" | "royal" }) {
  return (
    <div className="flex flex-wrap gap-2">
      {options.map((o) => {
        const on = value.includes(o);
        const full = !on && max !== undefined && value.length >= max;
        return (
          <button
            key={o}
            type="button"
            aria-pressed={on}
            disabled={full}
            onClick={() => onChange(on ? value.filter((v) => v !== o) : [...value, o])}
            className={`flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-sm transition-all duration-300 disabled:opacity-35 ${
              on ? (accent === "gold" ? "scale-105 border-gold-300 bg-gold-300 text-plum-950" : "scale-105 border-royal-300 bg-royal-400 text-cream-50") : "border-white/12 text-cream-100 hover:border-white/30"
            }`}
          >
            {on && <Check size={13} className="animate-pop" />}
            {o}
          </button>
        );
      })}
    </div>
  );
}

function EditProfile({ profile, onSave }: { profile: Profile; onSave: (p: Profile) => void }) {
  const toast = useToast();
  const session = useSession();
  const [d, setD] = useState<Profile>(profile);
  const dirty = JSON.stringify(d) !== JSON.stringify(profile);
  useEffect(() => setD(profile), [profile]);

  const save = () => {
    // PATCH /api/me/profile
    onSave(d);
    if (session) writeSession({ ...session, profileComplete: d.bio.trim().length >= 30 && d.interests.length >= 3 });
    toast({ tone: "success", title: "Profile saved", body: "Looking good!" });
  };

  return (
    <div className="grid gap-5 lg:grid-cols-[1.4fr_1fr]">
      <div className="space-y-5">
        <Card
          title="About you"
          aside={
            <Link href="/app/ai?tool=bio" className="flex items-center gap-1.5 rounded-full bg-royal-500/15 px-3 py-1.5 text-xs font-semibold text-royal-200 hover:bg-royal-500/25">
              <Sparkles size={13} /> Write with AI
            </Link>
          }
        >
          <textarea
            value={d.bio}
            onChange={(e) => setD({ ...d, bio: e.target.value.slice(0, 300) })}
            rows={4}
            placeholder="A few lines about you: what you love, what you're looking for, what makes you laugh…"
            className="w-full resize-none rounded-2xl border border-white/10 bg-plum-950/60 p-4 text-[15px] leading-relaxed text-cream-50 outline-none placeholder:text-cream-500 focus:border-gold-300/60"
          />
          <p className={`mt-1 text-right text-xs ${d.bio.length >= 280 ? "text-gold-300" : "text-cream-500"}`}>{d.bio.length}/300</p>
          <label className="mt-2 block">
            <span className="text-xs font-bold uppercase tracking-[0.18em] text-gold-300">City or area</span>
            <input
              value={d.city}
              onChange={(e) => setD({ ...d, city: e.target.value })}
              placeholder="e.g. Manchester"
              className="mt-2 w-full rounded-full border border-white/10 bg-plum-950/60 px-4 py-2.5 text-sm text-cream-50 outline-none placeholder:text-cream-500 focus:border-gold-300/60"
            />
          </label>
        </Card>

        <Card title="Prompts">
          <div className="space-y-4">
            {d.prompts.map((p, i) => (
              <div key={i} className="rounded-2xl border border-white/[0.07] bg-plum-950/40 p-4">
                <div className="flex items-center gap-2">
                  <select
                    value={p.q}
                    onChange={(e) => setD({ ...d, prompts: d.prompts.map((x, n) => (n === i ? { ...x, q: e.target.value } : x)) })}
                    aria-label="Prompt"
                    className="flex-1 rounded-full border border-white/10 bg-plum-900 px-3 py-2 text-xs font-bold uppercase tracking-wider text-gold-300 outline-none"
                  >
                    {promptOptions.map((o) => (
                      <option key={o}>{o}</option>
                    ))}
                  </select>
                  {d.prompts.length > 1 && (
                    <button type="button" aria-label="Remove prompt" onClick={() => setD({ ...d, prompts: d.prompts.filter((_, n) => n !== i) })} className="rounded-full p-2 text-cream-500 hover:text-heart-400">
                      <X size={16} />
                    </button>
                  )}
                </div>
                <input
                  value={p.a}
                  maxLength={120}
                  onChange={(e) => setD({ ...d, prompts: d.prompts.map((x, n) => (n === i ? { ...x, a: e.target.value } : x)) })}
                  placeholder="Your answer…"
                  className="mt-3 w-full border-0 border-b border-white/15 bg-transparent pb-2 font-display text-lg text-cream-50 outline-none placeholder:text-cream-500 focus:border-gold-300"
                />
              </div>
            ))}
            {d.prompts.length < 3 && (
              <button
                type="button"
                onClick={() => setD({ ...d, prompts: [...d.prompts, { q: promptOptions.find((o) => !d.prompts.some((p) => p.q === o)) ?? promptOptions[0], a: "" }] })}
                className="flex w-full items-center justify-center gap-2 rounded-2xl border border-dashed border-white/15 py-3 text-sm font-semibold text-cream-300 hover:border-gold-300/50 hover:text-gold-200"
              >
                <PlusSquare size={16} /> Add a prompt
              </button>
            )}
          </div>
        </Card>
      </div>

      <div className="space-y-5">
        <Card title="Interests" aside={<span className="text-xs font-semibold text-cream-500">{d.interests.length}/{MAX_INTERESTS}</span>}>
          <Chips options={allInterests} value={d.interests} onChange={(v) => setD({ ...d, interests: v })} max={MAX_INTERESTS} />
        </Card>
        <Card title="Looking for">
          <Chips options={lookingForOptions} value={d.lookingFor} onChange={(v) => setD({ ...d, lookingFor: v })} accent="royal" />
        </Card>
      </div>

      {/* Sticky save bar */}
      <div className={`fixed inset-x-3 bottom-[calc(max(0.75rem,env(safe-area-inset-bottom))+5rem)] z-30 mx-auto max-w-md transition-all duration-500 lg:bottom-6 ${dirty ? "translate-y-0 opacity-100" : "pointer-events-none translate-y-6 opacity-0"}`}>
        <div className="glass flex items-center gap-3 rounded-full p-2 pl-5 shadow-2xl">
          <span className="flex-1 text-sm text-cream-100">You have unsaved changes</span>
          <button type="button" onClick={() => setD(profile)} className="text-sm font-semibold text-cream-500 hover:text-cream-100">Discard</button>
          <button type="button" onClick={save} className="bg-gradient-gold btn-shine rounded-full px-5 py-2.5 text-sm font-bold text-plum-950">Save</button>
        </div>
      </div>
    </div>
  );
}

function Photos({ profile, onChange }: { profile: Profile; onChange: (p: Profile) => void }) {
  const toast = useToast();
  const session = useSession();
  const pub = profile.photos.filter((p) => !p.private);
  const priv = profile.photos.filter((p) => p.private);
  const input = useRef<HTMLInputElement>(null);
  const [target, setTarget] = useState<"public" | "private">("public");
  const { live } = useAppData();

  // Demo moderation: scanning → live (the real API scans on upload)
  useEffect(() => {
    if (live || !profile.photos.some((p) => p.status === "scanning")) return;
    const t = setTimeout(() => onChange({ ...profile, photos: profile.photos.map((p) => ({ ...p, status: "live" })) }), 2200);
    return () => clearTimeout(t);
  }, [profile, onChange, live]);

  const add = (files: FileList | null) => {
    if (!files?.length) return;
    const room = target === "public" ? MAX_PUBLIC - pub.length : MAX_PRIVATE - priv.length;
    const list = Array.from(files).slice(0, room);
    // POST /api/me/photos → private bucket → scan → live
    const added: Photo[] = list.map((f) => ({ id: Math.random().toString(36).slice(2), url: URL.createObjectURL(f), file: f, seed: 0, private: target === "private", status: "scanning" }));
    onChange({ ...profile, photos: [...profile.photos, ...added] });
    toast({ tone: "info", title: "Checking your photos", body: "Every photo is scanned before it goes live." });
  };

  const pick = (t: "public" | "private") => {
    if (t === "private" && !session?.ageVerified) {
      toast({ tone: "info", title: "Verify your age first", body: "Private photos unlock after the age check." });
      return;
    }
    setTarget(t);
    setTimeout(() => input.current?.click(), 0);
  };

  const Grid = ({ items, max, kind }: { items: Photo[]; max: number; kind: "public" | "private" }) => (
    <div className="grid grid-cols-3 gap-3 sm:gap-4">
      {items.map((p, i) => (
        <div key={p.id} className="group relative aspect-[3/4] animate-pop overflow-hidden rounded-2xl border border-white/10 bg-plum-950" style={{ animationDelay: `${i * 60}ms` }}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {p.url ? <img src={p.url} alt="" className={`h-full w-full object-cover ${p.status === "scanning" ? "scale-105 blur-md" : ""} transition-all duration-700`} /> : <MemberArt seed={p.seed} />}
          {p.status === "scanning" && (
            <span className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-plum-950/50 text-xs font-semibold text-cream-50">
              <span className="h-6 w-6 animate-spin rounded-full border-2 border-gold-300 border-r-transparent" /> Safety scan…
            </span>
          )}
          {i === 0 && kind === "public" && p.status === "live" && <span className="absolute left-2 top-2 rounded-full bg-gold-300 px-2 py-0.5 text-[10px] font-bold text-plum-950">MAIN</span>}
          {kind === "private" && <span className="absolute left-2 top-2 flex h-6 w-6 items-center justify-center rounded-full bg-plum-950/70 text-royal-200"><Lock size={12} /></span>}
          <div className="absolute inset-x-2 bottom-2 flex justify-end gap-1.5 opacity-100 transition-opacity sm:opacity-0 sm:group-hover:opacity-100">
            {!live && (
            <button
              type="button"
              aria-label={kind === "public" ? "Make private" : "Make public"}
              onClick={() => onChange({ ...profile, photos: profile.photos.map((x) => (x.id === p.id ? { ...x, private: !x.private, status: "scanning" } : x)) })}
              className="flex h-8 w-8 items-center justify-center rounded-full bg-plum-950/80 text-cream-50 backdrop-blur hover:text-gold-300"
            >
              {kind === "public" ? <EyeOff size={14} /> : <Eye size={14} />}
            </button>
            )}
            <button
              type="button"
              aria-label="Delete photo"
              onClick={() => onChange({ ...profile, photos: profile.photos.filter((x) => x.id !== p.id) })}
              className="flex h-8 w-8 items-center justify-center rounded-full bg-plum-950/80 text-cream-50 backdrop-blur hover:text-heart-400"
            >
              <X size={14} />
            </button>
          </div>
        </div>
      ))}
      {items.length < max && (
        <button
          type="button"
          onClick={() => pick(kind)}
          className="group flex aspect-[3/4] flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-white/15 text-cream-500 transition-all hover:border-gold-300/60 hover:bg-gold-300/[0.04] hover:text-gold-200"
        >
          <PlusSquare size={26} className="transition-transform duration-300 group-hover:scale-110" />
          <span className="text-xs font-semibold">Add photo</span>
        </button>
      )}
    </div>
  );

  return (
    <div className="grid gap-5 lg:grid-cols-2">
      <input ref={input} type="file" accept="image/*" multiple className="sr-only" onChange={(e) => { add(e.target.files); e.target.value = ""; }} />
      <Card title="Public photos" aside={<span className="text-xs text-cream-500">{pub.length}/{MAX_PUBLIC}</span>}>
        <p className="mb-4 flex items-start gap-2 text-xs leading-relaxed text-cream-300">
          <AlertTriangle size={14} className="mt-px shrink-0 text-gold-300" /> Seen by verified members in Discover. No nudity or explicit images on public photos. Clear face photos get more connections.
        </p>
        <Grid items={pub} max={MAX_PUBLIC} kind="public" />
      </Card>
      <Card title="Private photos" aside={<span className="flex items-center gap-1 text-xs text-royal-200"><ImageLock size={14} /> {priv.length}/{MAX_PRIVATE}</span>}>
        <p className="mb-4 flex items-start gap-2 text-xs leading-relaxed text-cream-300">
          <Lock size={14} className="mt-px shrink-0 text-royal-200" /> Only shared one-to-one, only when you choose, through links that expire. Blocking someone revokes access instantly.
        </p>
        <Grid items={priv} max={MAX_PRIVATE} kind="private" />
      </Card>
    </div>
  );
}

function Toggle({ on, onChange, label, hint, locked }: { on: boolean; onChange: (v: boolean) => void; label: string; hint?: string; locked?: boolean }) {
  return (
    <div className="flex items-center justify-between gap-4 py-3.5">
      <div>
        <p className="flex items-center gap-2 text-sm font-semibold text-cream-50">
          {label} {locked && <span className="rounded-full bg-gold-300/15 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-gold-200">Premium</span>}
        </p>
        {hint && <p className="mt-0.5 text-xs text-cream-500">{hint}</p>}
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={on}
        aria-label={label}
        onClick={() => onChange(!on)}
        className={`relative h-7 w-12 shrink-0 rounded-full transition-colors duration-300 ${on ? "bg-gradient-to-r from-gold-300 to-gold-500 shadow-[0_0_14px_rgba(252,180,12,0.5)]" : "bg-white/15"}`}
      >
        <span className={`absolute top-1 h-5 w-5 rounded-full bg-cream-50 shadow transition-all duration-300 ease-[cubic-bezier(0.3,1.4,0.5,1)] ${on ? "left-6" : "left-1"}`} />
      </button>
    </div>
  );
}

function PrivacySettings() {
  const toast = useToast();
  const router = useRouter();
  const session = useSession();
  const { privacy, setPrivacy, blocked, unblock, memberById } = useAppData();
  const [confirmDelete, setConfirmDelete] = useState(false);
  const set = <K extends keyof Privacy>(k: K, v: Privacy[K]) => {
    // PATCH /api/me/privacy
    setPrivacy({ ...privacy, [k]: v });
    if (session && !session.privacySet) writeSession({ ...session, privacySet: true });
  };

  return (
    <div className="grid gap-5 lg:grid-cols-2">
      <Card title="Your location">
        <div className="space-y-2" role="radiogroup" aria-label="Location precision">
          {(
            [
              ["area", "Show my area", "e.g. “Northern Quarter, Manchester”, with distance rounded"],
              ["approximate", "City only", "e.g. “Manchester”, with distance in wider bands"],
              ["hidden", "Hide my location", "You won't appear in distance search"],
            ] as const
          ).map(([id, title, body]) => (
            <button
              key={id}
              type="button"
              role="radio"
              aria-checked={privacy.location === id}
              onClick={() => set("location", id)}
              className={`flex w-full items-center gap-3 rounded-2xl border p-3.5 text-left transition-all ${privacy.location === id ? "border-gold-300/60 bg-gold-300/10" : "border-white/10 hover:border-white/25"}`}
            >
              <span className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full border-2 transition-all ${privacy.location === id ? "border-gold-300" : "border-white/25"}`}>
                {privacy.location === id && <span className="h-2.5 w-2.5 animate-pop rounded-full bg-gold-300" />}
              </span>
              <span>
                <span className="block text-sm font-semibold text-cream-50">{title}</span>
                <span className="block text-xs text-cream-500">{body}</span>
              </span>
            </button>
          ))}
        </div>
        <p className="mt-3 flex items-start gap-2 text-xs text-cream-500">
          <ShieldCheck size={14} className="mt-px shrink-0 text-gold-300" /> Your exact location is never shown to anyone, whatever you choose.
        </p>
      </Card>

      <NotificationsCard previews={!!privacy.pushPreviews} setPreviews={(v) => set("pushPreviews", v)} />

      <Card title="Who can see my moments">
        <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label="Who can see my moments">
          {(
            [
              ["everyone", "Anybody", "Any verified member"],
              ["matches", "Matches only", "Only people you've matched with"],
            ] as const
          ).map(([id, title, body]) => (
            <button
              key={id}
              type="button"
              role="radio"
              aria-checked={privacy.moments === id}
              onClick={() => set("moments", id)}
              className={`min-w-0 rounded-2xl border p-3.5 text-left transition-all ${privacy.moments === id ? "border-gold-300/60 bg-gold-300/10" : "border-white/10 hover:border-white/25"}`}
            >
              <span className="block text-sm font-semibold text-cream-50">{title}</span>
              <span className="block text-xs text-cream-500">{body}</span>
            </button>
          ))}
        </div>
        <p className="mt-3 text-xs text-cream-500">This is the default for new moments. You can change any single moment in the Moments tab.</p>
      </Card>

      <Card title="Visibility & messages">
        <div className="divide-y divide-white/[0.06]">
          <Toggle on={privacy.showOnline} onChange={(v) => set("showOnline", v)} label="Show when I'm online" />
          <Toggle on={privacy.readReceipts} onChange={(v) => set("readReceipts", v)} label="Read receipts" hint="If off, you won't see theirs either" />
          <Toggle
            on={privacy.incognito}
            onChange={() => toast({ tone: "info", title: "Incognito is a Premium feature", body: "Browse without appearing in Discover." })}
            label="Incognito browsing"
            hint="Only people you like can see you"
            locked
          />
          <div className="pt-3.5">
            <p className="text-sm font-semibold text-cream-50">Who can message me</p>
            <div className="mt-2 grid grid-cols-2 gap-2">
              {(
                [
                  ["verified", "Verified members"],
                  ["connections", "Connections only"],
                ] as const
              ).map(([id, l]) => (
                <button
                  key={id}
                  type="button"
                  aria-pressed={privacy.whoCanMessage === id}
                  onClick={() => set("whoCanMessage", id)}
                  className={`rounded-full border py-2 text-sm font-semibold transition-all ${privacy.whoCanMessage === id ? "border-gold-300 bg-gold-300 text-plum-950" : "border-white/12 text-cream-300 hover:border-white/30"}`}
                >
                  {l}
                </button>
              ))}
            </div>
          </div>
        </div>
      </Card>

      <Card title="Blocked members" aside={<span className="text-xs text-cream-500">{blocked.size}</span>}>
        {blocked.size === 0 ? (
          <p className="flex items-center gap-2 text-sm text-cream-500">
            <Ban size={16} /> You haven&apos;t blocked anyone.
          </p>
        ) : (
          <ul className="space-y-2">
            {[...blocked].map((id) => {
              const m = memberById(id);
              if (!m) return null;
              return (
                <li key={id} className="flex items-center gap-3 rounded-2xl bg-plum-950/40 p-2.5">
                  <MemberAvatar m={m} size={40} />
                  <span className="flex-1 text-sm font-semibold text-cream-50">{m.name}</span>
                  <button type="button" onClick={() => unblock(id)} className="rounded-full border border-white/15 px-3 py-1.5 text-xs font-semibold text-cream-300 hover:text-cream-50">
                    Unblock
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </Card>

      <Card title="Your data">
        <div className="space-y-3">
          <button type="button" onClick={() => toast({ tone: "success", title: "Export requested", body: "We'll email you a download link within 48 hours." })} className="flex w-full items-center gap-3 rounded-2xl border border-white/10 p-3.5 text-left text-sm font-semibold text-cream-100 hover:border-white/25">
            <Download size={18} className="text-gold-300" /> Download my data
          </button>
          <button type="button" onClick={() => setConfirmDelete(true)} className="flex w-full items-center gap-3 rounded-2xl border border-heart-500/30 p-3.5 text-left text-sm font-semibold text-heart-400 hover:bg-heart-500/10">
            <AlertTriangle size={18} /> Delete my account
          </button>
        </div>
      </Card>

      <Modal open={confirmDelete} onClose={() => setConfirmDelete(false)} title="Delete your account?" size="sm">
        <p className="text-sm leading-relaxed text-cream-300">
          Your profile disappears straight away and your photos, messages and matches are permanently deleted in line with our Privacy Policy. This can&apos;t be undone.
        </p>
        <div className="mt-6 grid grid-cols-2 gap-3">
          <button type="button" onClick={() => setConfirmDelete(false)} className="rounded-full border border-white/15 py-3 text-sm font-semibold text-cream-100">
            Keep my account
          </button>
          <button
            type="button"
            onClick={async () => {
              // DELETE /api/me
              await logout();
              toast({ tone: "info", title: "Account deleted", body: "We're sorry to see you go." });
              router.replace("/");
            }}
            className="rounded-full bg-heart-500 py-3 text-sm font-bold text-cream-50"
          >
            Delete forever
          </button>
        </div>
      </Modal>
    </div>
  );
}

function MyMoments() {
  const { posts, setPostAudience, privacy } = useAppData();
  const mine = posts.filter((p) => p.by === "me");
  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_18rem]">
      <div className="min-w-0 space-y-5">
        <Composer />
        {mine.length === 0 ? (
          <Card title="Your moments">
            <p className="text-sm text-cream-300">
              Share photos from your day: what you&apos;re eating, where you are, what you&apos;re up to. They show on your profile and in people&apos;s Home feed.
            </p>
          </Card>
        ) : (
          mine.map((p) => (
            <div key={p.id} className="space-y-2">
              <div className="flex items-center justify-end gap-1.5 text-xs">
                <span className="text-cream-500">Visible to</span>
                {(
                  [
                    ["everyone", "Anybody"],
                    ["matches", "Matches only"],
                  ] as const
                ).map(([v, l]) => (
                  <button
                    key={v}
                    type="button"
                    aria-pressed={p.audience === v}
                    onClick={() => setPostAudience(p.id, v)}
                    className={`rounded-full border px-2.5 py-1 font-semibold transition-all ${p.audience === v ? "border-gold-300 bg-gold-300 text-plum-950" : "border-white/10 text-cream-300"}`}
                  >
                    {l}
                  </button>
                ))}
              </div>
              <PostCard post={p} />
            </div>
          ))
        )}
      </div>
      <Card title="How moments work">
        <ul className="space-y-2.5 text-sm text-cream-300">
          <li>• New moments are visible to <b className="text-cream-50">{privacy.moments === "everyone" ? "anybody" : "your matches only"}</b> by default (change it in Privacy).</li>
          <li>• Matches-only moments show as locked tiles on your profile to everyone else.</li>
          <li>• Every photo gets a safety check. No nudity on moments.</li>
          <li>• Delete a moment any time from its ··· menu.</li>
        </ul>
      </Card>
    </div>
  );
}

function NotificationsCard({ previews, setPreviews }: { previews: boolean; setPreviews: (v: boolean) => void }) {
  const toast = useToast();
  const [state, setState] = useState<PushState | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    pushState().then(setState).catch(() => setState("unsupported"));
  }, []);

  const toggle = async (on: boolean) => {
    setBusy(true);
    try {
      const s = on ? await enablePush() : await disablePush();
      setState(s);
      if (on && s === "denied") toast({ tone: "error", title: "Notifications are blocked", body: "Allow them for Sorevya in your browser or phone settings." });
      if (on && s === "on") toast({ tone: "success", title: "Notifications on" });
    } catch (e) {
      toast({ tone: "error", title: e instanceof Error ? e.message : "Couldn't turn on notifications" });
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card title="Notifications">
      {state === "needs-install" ? (
        <p className="flex items-start gap-2 text-sm text-cream-300">
          <Bell size={16} className="mt-0.5 shrink-0 text-gold-300" />
          On iPhone and iPad, add Sorevya to your Home Screen first (Share → Add to Home Screen), then turn notifications on from the app.
        </p>
      ) : state === "unsupported" ? (
        <p className="text-sm text-cream-500">This browser doesn&apos;t support notifications.</p>
      ) : (
        <div className="space-y-1">
          <Toggle
            on={state === "on"}
            onChange={(v) => !busy && state !== null && toggle(v)}
            label="Matches and messages"
            hint={state === "denied" ? "Blocked in your browser settings" : "Only when Sorevya isn't open"}
          />
          <Toggle on={previews} onChange={setPreviews} label="Show names and message text" hint="Off: your lock screen just says “New message”" />
        </div>
      )}
    </Card>
  );
}

/** Details & preferences (registration stages 4–6) and the couple/group link, each reopening the set-up screens. */
function AccountCards() {
  const session = useSession();
  const shared = session?.shared;
  return (
    <div className="mt-5 grid gap-3 sm:grid-cols-2">
      <Link href="/setup?edit=1" className="group flex items-center gap-4 rounded-[1.5rem] border border-white/[0.07] bg-plum-900/70 p-4 hover:border-gold-300/40">
        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-gold-300/10 text-gold-300">
          <Settings size={20} />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block font-semibold text-cream-50">Details & preferences</span>
          <span className="block truncate text-xs text-cream-500">Gender, languages, who to meet, distance, orientation, privacy</span>
        </span>
        <ChevronRight size={18} className="text-cream-500 transition-transform group-hover:translate-x-0.5" />
      </Link>
      <Link href="/setup?edit=account" className="group flex items-center gap-4 rounded-[1.5rem] border border-white/[0.07] bg-plum-900/70 p-4 hover:border-gold-300/40">
        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-royal-500/20 text-royal-200">
          <Users size={20} />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block font-semibold text-cream-50">{shared ? `${shared.kind === "couple" ? "Couple" : "Group"}: ${shared.name}` : "Single account"}</span>
          <span className="block truncate text-xs text-cream-500">{shared ? (shared.status === "active" ? "Manage linked members and invites" : "Invite pending") : "Link a partner or a group"}</span>
        </span>
        <ChevronRight size={18} className="text-cream-500 transition-transform group-hover:translate-x-0.5" />
      </Link>
    </div>
  );
}
