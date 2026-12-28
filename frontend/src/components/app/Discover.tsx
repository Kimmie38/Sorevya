"use client";

import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { api, DEMO, HttpError } from "@/lib/api/client";
import { isPremium, readSession } from "@/lib/auth/session";
import type { Member } from "@/lib/mock/data";
import { demoStore } from "@/lib/platform/demo";
import { BadgeCheck, Check, Compass, MapPin, RefreshCw, Search, Settings, Sparkles } from "../icons";
import { raisePaywall, useAppData, type SearchAllowance } from "./AppData";
import { MemberArt } from "./MemberArt";
import { MemberCard, ProfileSheet } from "./MemberUI";

const distances = [5, 10, 25, 50];
const topInterests = ["Live music", "Travel", "Dancing", "Comedy", "Foodie", "Theatre", "Hiking", "Cocktails"];

type Filters = { miles: number; minAge: number; maxAge: number; verified: boolean; online: boolean; interests: string[]; q: string; profileType: "" | "single" | "couple" | "group" };
const defaults: Filters = { miles: 25, minAge: 18, maxAge: 60, verified: false, online: false, interests: [], q: "", profileType: "" };
const FREE_SEARCHES = 3;

/** The filters as an API query (only what differs from the defaults). */
function toQuery(f: Filters) {
  return {
    q: f.q.trim() || undefined,
    maxKm: f.miles !== defaults.miles ? Math.min(100, Math.round(f.miles * 1.609)) : undefined,
    minAge: f.minAge !== 18 ? f.minAge : undefined,
    maxAge: f.maxAge !== 60 ? f.maxAge : undefined,
    online: f.online ? "true" : undefined,
    interest: f.interests[0],
    profileType: f.profileType || undefined,
  };
}

export function Discover() {
  const { blocked, members, searchMembers } = useAppData();
  const [f, setF] = useState<Filters>(defaults);
  const [panel, setPanel] = useState(false);
  const [open, setOpen] = useState<Member | null>(null);
  const [loading, setLoading] = useState(true);
  const [allowance, setAllowance] = useState<SearchAllowance | null>(null);
  const counted = useRef(JSON.stringify(toQuery(defaults)));

  useEffect(() => {
    if (DEMO) {
      const premium = isPremium(readSession());
      setAllowance({ unlimited: premium, remaining: premium ? null : Math.max(0, FREE_SEARCHES - demoStore().searches.used), daily: FREE_SEARCHES });
    } else api<{ searches: SearchAllowance }>("/api/discover/allowance").then((r) => setAllowance(r.searches), () => {});
  }, []);

  // A search is counted once the filters settle on something new (free members: 3 a day).
  useEffect(() => {
    const key = JSON.stringify(toQuery(f));
    if (key === counted.current || key === JSON.stringify(toQuery(defaults))) return;
    const t = setTimeout(() => {
      counted.current = key;
      searchMembers(toQuery(f))
        .then(setAllowance)
        .catch((e) => {
          if (e instanceof HttpError && e.code === "search_limit") {
            raisePaywall(e.code, e.message);
            setAllowance((a) => (a ? { ...a, remaining: 0 } : a));
            counted.current = JSON.stringify(toQuery(defaults));
            setF(defaults);
          }
        });
    }, 900);
    return () => clearTimeout(t);
  }, [f, searchMembers]);

  // Simulated fetch: GET /api/discover?…
  useEffect(() => {
    setLoading(true);
    const t = setTimeout(() => setLoading(false), 450);
    return () => clearTimeout(t);
  }, [f.miles, f.verified, f.online, f.interests.length, f.minAge, f.maxAge]);

  const list = useMemo(
    () =>
      members
        .filter((m) => !blocked.has(m.id))
        .filter((m) => m.miles <= f.miles && m.age >= f.minAge && m.age <= f.maxAge)
        .filter((m) => (!f.verified || m.verified) && (!f.online || m.online))
        .filter((m) => !f.interests.length || f.interests.some((i) => m.interests.includes(i)))
        .filter((m) => !f.q || `${m.name} ${m.city} ${m.area} ${m.interests.join(" ")}`.toLowerCase().includes(f.q.toLowerCase()))
        .filter((m) => !f.profileType || (m.profileType ?? "single") === f.profileType)
        // Sponsored profiles (in-app ads) come first, labelled
        .sort((a, b) => Number(!!b.sponsored) - Number(!!a.sponsored) || Number(b.online) - Number(a.online) || a.miles - b.miles),
    [f, blocked, members],
  );

  const activeCount =
    (f.miles !== defaults.miles ? 1 : 0) + (f.verified ? 1 : 0) + (f.online ? 1 : 0) + f.interests.length + (f.minAge !== 18 || f.maxAge !== 60 ? 1 : 0) + (f.profileType ? 1 : 0);
  const set = <K extends keyof Filters>(k: K, v: Filters[K]) => setF((x) => ({ ...x, [k]: v }));

  return (
    <div>
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="animate-fade-up">
          <p className="text-xs font-bold uppercase tracking-[0.22em] text-gold-300">Discover</p>
          <h1 className="mt-2 font-display text-3xl font-semibold tracking-wide text-cream-50 sm:text-4xl">People near you</h1>
          <p className="mt-1 flex items-center gap-1.5 text-sm text-cream-300">
            <MapPin size={14} className="text-gold-300" /> Within {f.miles} miles · distances are approximate for everyone&apos;s privacy
          </p>
          {allowance && (
            <p className={`mt-2 inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold ${allowance.unlimited ? "bg-gold-300/15 text-gold-200" : allowance.remaining ? "bg-white/5 text-cream-300" : "bg-heart-500/15 text-heart-400"}`}>
              <Search size={12} />
              {allowance.unlimited ? "Unlimited searches (Premium)" : `${allowance.remaining} of ${allowance.daily} free searches left today`}
            </p>
          )}
        </div>
        <div className="flex gap-2">
          <input
            type="search"
            value={f.q}
            onChange={(e) => set("q", e.target.value)}
            placeholder="Search name, city or interest"
            aria-label="Search members"
            className="w-full rounded-full border border-white/10 bg-plum-900/80 px-5 py-3 text-sm text-cream-50 outline-none placeholder:text-cream-500 focus:border-gold-300/60 sm:w-72"
          />
          <button
            type="button"
            onClick={() => setPanel((p) => !p)}
            aria-expanded={panel}
            aria-label="Filters"
            className={`relative flex shrink-0 items-center gap-2 rounded-full border px-5 text-sm font-semibold transition-all ${
              panel ? "border-gold-300 bg-gold-300 text-plum-950" : "border-white/15 text-cream-100 hover:border-gold-300/50"
            }`}
          >
            <Settings size={17} /> <span className="hidden sm:inline">Filters</span>
            {activeCount > 0 && (
              <span className={`flex h-5 min-w-5 items-center justify-center rounded-full px-1 text-[10px] font-bold ${panel ? "bg-plum-950 text-gold-200" : "bg-gold-300 text-plum-950"}`}>{activeCount}</span>
            )}
          </button>
        </div>
      </div>

      {/* Quick chips */}
      <div className="-mx-4 mt-5 flex gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:none] sm:mx-0 sm:px-0">
        {distances.map((d) => (
          <Chip key={d} tick={false} on={f.miles === d} onClick={() => set("miles", d)}>
            {d} mi
          </Chip>
        ))}
        <span className="mx-1 w-px shrink-0 bg-white/10" />
        <Chip tick={false} on={f.verified} onClick={() => set("verified", !f.verified)}>
          <BadgeCheck size={14} /> Verified only
        </Chip>
        <Chip tick={false} on={f.online} onClick={() => set("online", !f.online)}>
          <span className="h-2 w-2 rounded-full bg-emerald-400" /> Online now
        </Chip>
      </div>

      {/* Filter panel */}
      <div className={`grid transition-[grid-template-rows,opacity] duration-500 ${panel ? "mt-4 grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0"}`}>
        <div className="overflow-hidden">
          <div className="rounded-[1.75rem] border border-white/[0.07] bg-plum-900/70 p-5 sm:p-6">
            <div className="grid gap-6 md:grid-cols-[1fr_2fr]">
              <div>
                <p className="text-xs font-bold uppercase tracking-[0.18em] text-gold-300">Age range</p>
                <div className="mt-3 flex items-center gap-3">
                  <AgeSelect value={f.minAge} onChange={(v) => set("minAge", Math.min(v, f.maxAge))} label="Minimum age" />
                  <span className="text-cream-500">to</span>
                  <AgeSelect value={f.maxAge} onChange={(v) => set("maxAge", Math.max(v, f.minAge))} label="Maximum age" />
                </div>
              </div>
              <div>
                <p className="text-xs font-bold uppercase tracking-[0.18em] text-gold-300">Profile type</p>
                <div className="mt-3 flex flex-wrap gap-2">
                  {(
                    [
                      ["", "Everyone"],
                      ["single", "Singles"],
                      ["couple", "Couples"],
                      ["group", "Groups"],
                    ] as const
                  ).map(([k, v]) => (
                    <Chip key={k} on={f.profileType === k} onClick={() => set("profileType", k)}>
                      {v}
                    </Chip>
                  ))}
                </div>
                <p className="mt-5 text-xs font-bold uppercase tracking-[0.18em] text-gold-300">Interests</p>
                <div className="mt-3 flex flex-wrap gap-2">
                  {topInterests.map((i) => (
                    <Chip key={i} on={f.interests.includes(i)} onClick={() => set("interests", f.interests.includes(i) ? f.interests.filter((x) => x !== i) : [...f.interests, i])}>
                      {i}
                    </Chip>
                  ))}
                </div>
              </div>
            </div>
            <div className="mt-5 flex justify-end gap-3">
              <button type="button" onClick={() => setF(defaults)} className="flex items-center gap-1.5 text-sm font-semibold text-cream-300 hover:text-cream-50">
                <RefreshCw size={14} /> Reset
              </button>
              <button type="button" onClick={() => setPanel(false)} className="bg-gradient-gold rounded-full px-5 py-2 text-sm font-bold text-plum-950">
                Show {list.length} {list.length === 1 ? "person" : "people"}
              </button>
            </div>
          </div>
        </div>
      </div>

      <Suggestions onOpen={setOpen} />

      {/* Grid */}
      <p className="mt-6 text-sm text-cream-500" aria-live="polite">
        {loading ? "Finding people…" : `${list.length} ${list.length === 1 ? "person" : "people"}`}
      </p>
      {loading ? (
        <div className="mt-4 grid grid-cols-2 gap-3 sm:gap-5 md:grid-cols-3 xl:grid-cols-4">
          {Array.from({ length: 8 }).map((_, i) => (
            <div key={i} className="aspect-[3/4] animate-pulse rounded-[1.75rem] bg-gradient-to-br from-plum-800 to-plum-900" style={{ animationDelay: `${i * 80}ms` }} />
          ))}
        </div>
      ) : list.length ? (
        <div className="mt-4 grid grid-cols-2 gap-3 sm:gap-5 md:grid-cols-3 xl:grid-cols-4">
          {list.map((m, i) => (
            <MemberCard key={m.id} m={m} index={i} onOpen={() => setOpen(m)} />
          ))}
        </div>
      ) : (
        <div className="mt-6 flex animate-fade-up flex-col items-center rounded-[2rem] border border-dashed border-white/10 px-6 py-16 text-center">
          <span className="flex h-16 w-16 items-center justify-center rounded-2xl bg-plum-800 text-gold-300">
            <Compass size={30} />
          </span>
          <h2 className="mt-5 font-display text-2xl font-semibold text-cream-50">No one matches yet</h2>
          <p className="mt-2 max-w-sm text-sm text-cream-300">Try widening your distance or clearing a filter. New verified members join every day.</p>
          <button type="button" onClick={() => setF(defaults)} className="bg-gradient-gold mt-6 rounded-full px-6 py-3 text-sm font-bold text-plum-950">
            Reset filters
          </button>
        </div>
      )}

      <ProfileSheet m={open} onClose={() => setOpen(null)} />
    </div>
  );
}

/** Sorevya AI picks: people within 100 km who fit what both of you are looking for, with the reasons. */
function Suggestions({ onOpen }: { onOpen: (m: Member) => void }) {
  const { members, blocked, profile, loadMembers, decisions } = useAppData();
  const [live, setLive] = useState<(Member & { reasons?: string[] })[] | null>(null);
  useEffect(() => {
    if (!DEMO) loadMembers("/api/match/suggestions", "suggestions").then(setLive, () => setLive([]));
  }, [loadMembers]);
  const picks = useMemo(() => {
    if (!DEMO) return live ?? [];
    return members
      .filter((m) => !blocked.has(m.id) && decisions[m.id] !== "passed" && Math.round(m.miles * 1.609) <= 100)
      .map((m) => {
        const shared = m.interests.filter((i) => profile.interests.includes(i));
        const reasons = [shared.length ? (shared.length === 1 ? `You both like ${shared[0].toLowerCase()}` : `${shared.length} shared interests`) : null, m.connectionTypes?.[0] ? `Open to ${m.connectionTypes[0].toLowerCase()}` : null, `About ${Math.max(1, Math.round(m.miles * 1.609))} km away`].filter(Boolean) as string[];
        return { ...m, reasons, score: shared.length * 10 + (m.online ? 3 : 0) - m.miles };
      })
      .sort((a, b) => b.score - a.score)
      .slice(0, 8);
  }, [members, blocked, profile.interests, decisions, live]);
  if (!picks.length) return null;
  return (
    <section className="mt-6">
      <h2 className="flex items-center gap-2 text-xs font-bold uppercase tracking-[0.18em] text-royal-200">
        <Sparkles size={14} /> Sorevya AI picks · within 100 km
      </h2>
      <div className="-mx-4 mt-3 flex gap-3 overflow-x-auto px-4 pb-2 [scrollbar-width:none] sm:mx-0 sm:px-0">
        {picks.map((m) => (
          <button
            key={m.id}
            type="button"
            onClick={() => onOpen(m)}
            className="flex w-64 shrink-0 items-center gap-3 rounded-[1.5rem] border border-royal-300/25 bg-gradient-to-br from-royal-500/15 to-plum-900 p-3 text-left transition-all hover:-translate-y-0.5 hover:border-royal-300/50"
          >
            <span className="h-16 w-16 shrink-0 overflow-hidden rounded-2xl">
              <MemberArt seed={m.art[0]} />
            </span>
            <span className="min-w-0">
              <span className="flex items-center gap-1 font-semibold text-cream-50">
                <span className="truncate">{m.shared?.name ?? m.name}</span>
                {m.verified && <BadgeCheck size={14} className="shrink-0 text-gold-300" />}
              </span>
              {(m.reasons ?? []).slice(0, 2).map((r) => (
                <span key={r} className="block truncate text-xs text-cream-300">
                  {r}
                </span>
              ))}
            </span>
          </button>
        ))}
      </div>
    </section>
  );
}

function Chip({ on, onClick, children, tick = true }: { on: boolean; onClick: () => void; children: ReactNode; tick?: boolean }) {
  return (
    <button
      type="button"
      aria-pressed={on}
      onClick={onClick}
      className={`flex shrink-0 items-center gap-1.5 rounded-full border px-4 py-2 text-sm font-medium transition-all duration-300 ${
        on ? "border-gold-300 bg-gold-300 text-plum-950 shadow-[0_0_16px_rgba(252,180,12,0.4)]" : "border-white/12 bg-plum-900/60 text-cream-100 hover:border-white/30"
      }`}
    >
      {on && tick && <Check size={13} />}
      {children}
    </button>
  );
}

function AgeSelect({ value, onChange, label }: { value: number; onChange: (v: number) => void; label: string }) {
  return (
    <select
      value={value}
      aria-label={label}
      onChange={(e) => onChange(Number(e.target.value))}
      className="rounded-full border border-white/10 bg-plum-950/70 px-4 py-2.5 text-sm text-cream-50 outline-none focus:border-gold-300/60"
    >
      {Array.from({ length: 43 }, (_, i) => 18 + i).map((a) => (
        <option key={a} value={a}>
          {a === 60 ? "60+" : a}
        </option>
      ))}
    </select>
  );
}

