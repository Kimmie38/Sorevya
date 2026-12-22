"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState, type PointerEvent as RPointerEvent, type ReactNode } from "react";
import { matchScore, sharedInterests } from "@/lib/match";
import type { Member } from "@/lib/mock/data";
import { BadgeCheck, ChevronLeft, ChevronRight, Compass, Flame, Heart, MapPin, MessageCircle, RefreshCw, X } from "../icons";
import { Confetti } from "../ui/Confetti";
import { Modal } from "../ui/Modal";
import { useToast } from "../ui/Toast";
import { useAppData } from "./AppData";
import { Avatar } from "./AppShell";
import { MemberArt } from "./MemberArt";
import { ProfileSheet } from "./MemberUI";
import { MomentPhoto } from "./Moments";
import { useSession } from "@/lib/auth/useSession";

/**
 * Find your match.
 *  - Swipe UP   = yes, I like this person
 *  - Swipe DOWN = no, pass
 *  - Swipe LEFT / RIGHT = browse to the next / previous person (nothing is decided)
 * Never auto-advances: the member moves the cards themselves.
 */

type Drag = { x: number; y: number; axis: "x" | "y" | null };
type Fly = "up" | "down" | "left" | "right" | null;

const LIKE_AT = 110; // px up/down to decide
const BROWSE_AT = 80; // px sideways to browse

export function Match() {
  const toast = useToast();
  const session = useSession();
  const { decisions, likeMember, passMember, resetDecisions, blocked, profile, posts, canSee, members, memberById, connection, live } = useAppData();
  const [i, setI] = useState(0);
  const [drag, setDrag] = useState<Drag>({ x: 0, y: 0, axis: null });
  const [fly, setFly] = useState<Fly>(null);
  const [enter, setEnter] = useState<Fly>(null);
  const [photo, setPhoto] = useState(0);
  const [matched, setMatched] = useState<Member | null>(null);
  const [open, setOpen] = useState<Member | null>(null);
  const [filter, setFilter] = useState<string>("All");
  const start = useRef<{ x: number; y: number; t: number; id: number } | null>(null);
  const busy = useRef(false);

  const me = { interests: profile.interests, lookingFor: profile.lookingFor };
  const ranked = useMemo(
    () =>
      members
        .filter((m) => !blocked.has(m.id))
        // Already matched (or already liked, when live) → not in the deck
        .filter((m) => connection(m.id) !== "connected" && !(live && connection(m.id) === "sent"))
        .map((m) => ({ m, score: matchScore(m, me) }))
        .sort((a, b) => b.score - a.score),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [members, blocked, profile.interests, profile.lookingFor],
  );
  const goals = ["All", "Dating", "Friendship", "Casual connections", "Socials & events"];
  const deck = ranked.filter(({ m }) => !decisions[m.id] && (filter === "All" || m.lookingFor.includes(filter)));
  const idx = Math.min(i, Math.max(0, deck.length - 1));
  const card = deck[idx];

  // Open on a specific person (?m=id) e.g. from the feed
  useEffect(() => {
    const id = new URLSearchParams(window.location.search).get("m");
    if (!id) return;
    const at = deck.findIndex(({ m }) => m.id === id);
    if (at >= 0) setI(at);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Stop pull-to-refresh / overscroll fighting the vertical swipe
  useEffect(() => {
    const el = document.documentElement;
    const prev = el.style.overscrollBehaviorY;
    el.style.overscrollBehaviorY = "none";
    return () => {
      el.style.overscrollBehaviorY = prev;
    };
  }, []);

  useEffect(() => setPhoto(0), [card?.m.id]);

  const decide = useCallback(
    (dir: "up" | "down") => {
      if (!card || busy.current) return;
      busy.current = true;
      setFly(dir);
      const m = card.m;
      setTimeout(async () => {
        if (dir === "up") {
          const isMatch = await likeMember(m.id);
          if (isMatch) setMatched(m);
          else toast({ tone: "success", title: `You liked ${m.name}`, body: "If they like you back, it's a match." });
        } else {
          passMember(m.id);
        }
        setFly(null);
        setDrag({ x: 0, y: 0, axis: null });
        setEnter("up");
        busy.current = false;
      }, 320);
    },
    [card, likeMember, passMember, toast],
  );

  const browse = useCallback(
    (dir: 1 | -1) => {
      if (busy.current || deck.length < 2) return;
      if ((dir === 1 && idx >= deck.length - 1) || (dir === -1 && idx <= 0)) {
        setDrag({ x: 0, y: 0, axis: null });
        return;
      }
      busy.current = true;
      setFly(dir === 1 ? "left" : "right");
      setTimeout(() => {
        setI(idx + dir);
        setFly(null);
        setDrag({ x: 0, y: 0, axis: null });
        setEnter(dir === 1 ? "right" : "left");
        busy.current = false;
      }, 260);
    },
    [deck.length, idx],
  );

  // Clear the entry animation after it plays
  useEffect(() => {
    if (!enter) return;
    const t = setTimeout(() => setEnter(null), 380);
    return () => clearTimeout(t);
  }, [enter]);

  // Keyboard: ↑ like, ↓ pass, ←/→ browse
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (open || matched) return;
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA") return;
      if (e.key === "ArrowUp") {
        e.preventDefault();
        decide("up");
      } else if (e.key === "ArrowDown") {
        e.preventDefault();
        decide("down");
      }
      else if (e.key === "ArrowRight") browse(1);
      else if (e.key === "ArrowLeft") browse(-1);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [decide, browse, open, matched]);

  const onDown = (e: RPointerEvent<HTMLDivElement>) => {
    if (busy.current || (e.pointerType === "mouse" && e.button !== 0)) return;
    start.current = { x: e.clientX, y: e.clientY, t: Date.now(), id: e.pointerId };
    e.currentTarget.setPointerCapture(e.pointerId);
  };
  const onMove = (e: RPointerEvent<HTMLDivElement>) => {
    const s = start.current;
    if (!s || s.id !== e.pointerId) return;
    const x = e.clientX - s.x;
    const y = e.clientY - s.y;
    let axis = drag.axis;
    if (!axis && Math.hypot(x, y) > 10) axis = Math.abs(y) > Math.abs(x) ? "y" : "x";
    setDrag({ x: axis === "x" ? x : 0, y: axis === "y" ? y : 0, axis });
  };
  const onUp = (e: RPointerEvent<HTMLDivElement>) => {
    const s = start.current;
    start.current = null;
    if (!s) return;
    const dt = Math.max(1, Date.now() - s.t);
    const x = e.clientX - s.x;
    const y = e.clientY - s.y;
    const fast = (d: number) => Math.abs(d) / dt > 0.6 && Math.abs(d) > 40;
    if (drag.axis === "y" && (Math.abs(y) > LIKE_AT || fast(y))) return decide(y < 0 ? "up" : "down");
    if (drag.axis === "x" && (Math.abs(x) > BROWSE_AT || fast(x))) return browse(x < 0 ? 1 : -1);
    // Tap (no real movement): left/right thirds flip photos, middle opens profile
    if (!drag.axis && card) {
      const r = e.currentTarget.getBoundingClientRect();
      const px = (e.clientX - r.left) / r.width;
      const py = (e.clientY - r.top) / r.height;
      if (py < 0.62) {
        if (px < 0.3) setPhoto((p) => Math.max(0, p - 1));
        else if (px > 0.7) setPhoto((p) => Math.min(card.m.art.length - 1, p + 1));
        else setOpen(card.m);
      } else setOpen(card.m);
    }
    setDrag({ x: 0, y: 0, axis: null });
  };

  // Card transform
  const h = typeof window !== "undefined" ? window.innerHeight : 800;
  let transform = `translate3d(${drag.x}px, ${drag.y}px, 0) rotate(${drag.x / 30 + drag.y / -60}deg)`;
  if (fly === "up") transform = `translate3d(0, ${-h}px, 0) rotate(-6deg)`;
  if (fly === "down") transform = `translate3d(0, ${h}px, 0) rotate(6deg)`;
  if (fly === "left") transform = "translate3d(-120%, 0, 0) rotate(-8deg)";
  if (fly === "right") transform = "translate3d(120%, 0, 0) rotate(8deg)";
  const moving = drag.axis !== null && !fly;
  const likeAmt = Math.min(1, Math.max(0, -drag.y / LIKE_AT));
  const passAmt = Math.min(1, Math.max(0, drag.y / LIKE_AT));
  const enterAnim =
    enter === "right" ? "animate-[deck-in-right_0.35s_ease-out_both]" : enter === "left" ? "animate-[deck-in-left_0.35s_ease-out_both]" : enter === "up" ? "animate-[deck-in-up_0.35s_ease-out_both]" : "";

  const moments = card ? posts.filter((p) => p.by === card.m.id) : [];

  return (
    <div className="mx-auto flex max-w-md flex-col">
      {/* Title + filter */}
      <div className="flex items-center justify-between gap-3">
        <h1 className="flex items-center gap-2 font-display text-xl font-semibold text-cream-50 sm:text-3xl">
          <Flame size={24} className="text-gold-300" /> Find your match
        </h1>
        <Link href="/app/discover" className="flex h-9 shrink-0 items-center gap-1.5 rounded-full border border-white/10 px-3 text-xs font-semibold text-cream-200 hover:border-gold-300/40" aria-label="Browse everyone in a grid">
          <Compass size={15} /> Grid
        </Link>
      </div>
      <div className="-mx-4 mt-3 flex gap-1.5 overflow-x-auto px-4 pb-1 [scrollbar-width:none] sm:mx-0 sm:px-0">
        {goals.map((g) => (
          <button
            key={g}
            type="button"
            aria-pressed={filter === g}
            onClick={() => {
              setFilter(g);
              setI(0);
            }}
            className={`h-8 shrink-0 rounded-full border px-3 text-xs font-semibold transition-all ${filter === g ? "border-gold-300 bg-gold-300 text-plum-950" : "border-white/10 text-cream-300 hover:text-cream-50"}`}
          >
            {g === "All" ? "Everyone" : g}
          </button>
        ))}
      </div>

      {/* Deck */}
      <div className="relative mt-3 h-[calc(100dvh-25.5rem)] max-h-[36rem] min-h-[18rem] sm:mt-4 lg:h-[calc(100dvh-20rem)] lg:min-h-[24rem]">
        {card ? (
          <>
            {/* Cards behind */}
            {deck.slice(idx + 1, idx + 3).map(({ m }, k) => (
              <div
                key={m.id}
                aria-hidden="true"
                className="absolute inset-0 overflow-hidden rounded-[2rem] border border-white/[0.07] transition-transform duration-300"
                style={{ transform: `translateY(${(k + 1) * 10}px) scale(${1 - (k + 1) * 0.045})`, zIndex: 2 - k, opacity: moving ? 0.9 : 0.6 }}
              >
                <MemberArt seed={m.art[0]} />
                <div className="absolute inset-0 bg-plum-950/40" />
              </div>
            ))}

            {/* Top card */}
            <div
              key={card.m.id}
              role="group"
              aria-roledescription="profile card"
              aria-label={`${card.m.name}, ${card.m.age}. ${card.score}% match. Swipe up to like, down to pass, sideways to browse.`}
              onPointerDown={onDown}
              onPointerMove={onMove}
              onPointerUp={onUp}
              onPointerCancel={() => {
                start.current = null;
                setDrag({ x: 0, y: 0, axis: null });
              }}
              className={`absolute inset-0 z-10 cursor-grab touch-none select-none overflow-hidden rounded-[2rem] border border-white/10 bg-plum-900 shadow-[0_40px_80px_-30px_rgba(0,0,0,0.9)] active:cursor-grabbing ${enterAnim}`}
              style={{
                transform,
                transition: moving ? "none" : "transform 0.32s cubic-bezier(.2,.8,.2,1)",
              }}
            >
              <div key={photo} className="pointer-events-none absolute inset-0 animate-fade-in">
                <MemberArt seed={card.m.art[photo]} />
              </div>
              <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-plum-950 via-plum-950/20 to-transparent" />

              {/* Photo bars */}
              <div className="pointer-events-none absolute inset-x-4 top-3 flex gap-1.5">
                {card.m.art.map((_, k) => (
                  <span key={k} className={`h-1 flex-1 rounded-full ${k === photo ? "bg-cream-50" : "bg-cream-50/30"}`} />
                ))}
              </div>
              <span className="pointer-events-none absolute left-4 top-7 flex items-center gap-1 rounded-full bg-plum-950/70 px-2.5 py-1 text-xs font-bold text-gold-200 backdrop-blur">
                <Flame size={13} /> {card.score}% match
              </span>
              {card.m.online && (
                <span className="pointer-events-none absolute right-4 top-7 flex items-center gap-1.5 rounded-full bg-plum-950/70 px-2.5 py-1 text-[11px] font-semibold text-emerald-300 backdrop-blur">
                  <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" /> Online
                </span>
              )}

              {/* Stamps */}
              <span
                className="pointer-events-none absolute left-1/2 top-[28%] -translate-x-1/2 rounded-2xl border-4 border-emerald-400 px-5 py-1.5 font-display text-4xl font-bold tracking-widest text-emerald-300"
                style={{ opacity: fly === "up" ? 1 : likeAmt, transform: `translateX(-50%) rotate(-10deg) scale(${0.8 + likeAmt * 0.2})` }}
              >
                LIKE
              </span>
              <span
                className="pointer-events-none absolute left-1/2 top-[28%] -translate-x-1/2 rounded-2xl border-4 border-heart-400 px-5 py-1.5 font-display text-4xl font-bold tracking-widest text-heart-400"
                style={{ opacity: fly === "down" ? 1 : passAmt, transform: `translateX(-50%) rotate(10deg) scale(${0.8 + passAmt * 0.2})` }}
              >
                PASS
              </span>

              {/* Info */}
              <div className="pointer-events-none absolute inset-x-0 bottom-0 p-5">
                <div className="flex items-center gap-2">
                  <h2 className="truncate font-display text-3xl font-semibold text-cream-50">
                    {card.m.name}, <span className="font-sans text-2xl font-medium">{card.m.age}</span>
                  </h2>
                  {card.m.verified && <BadgeCheck size={24} className="shrink-0 text-gold-300" aria-label="Verified" />}
                </div>
                <p className="mt-0.5 flex items-center gap-1 text-sm text-cream-200">
                  <MapPin size={14} className="text-gold-300" /> {card.m.area}, {card.m.city} · ~{card.m.miles} mi
                </p>
                <p className="mt-2 line-clamp-2 text-sm leading-snug text-cream-100 [@media(max-height:700px)]:hidden">{card.m.bio}</p>
                <div className="mt-2.5 flex flex-wrap gap-1.5">
                  {card.m.interests.slice(0, 4).map((t) => {
                    const both = sharedInterests(card.m, profile).includes(t);
                    return (
                      <span key={t} className={`rounded-full px-2.5 py-0.5 text-[11px] backdrop-blur ${both ? "bg-gold-300 font-semibold text-plum-950" : "bg-white/10 text-cream-100"}`}>
                        {t}
                      </span>
                    );
                  })}
                  <span className="rounded-full bg-royal-500/40 px-2.5 py-0.5 text-[11px] text-cream-50 backdrop-blur">Looking for: {card.m.lookingFor[0]}</span>
                </div>
                {moments.length > 0 && (
                  <div className="mt-3 flex items-center gap-1.5 [@media(max-height:700px)]:hidden">
                    {moments.slice(0, 4).map((p) => (
                      <MomentPhoto key={p.id} post={p} locked={!canSee(p)} className="h-11 w-11 rounded-lg border border-white/10" />
                    ))}
                    <span className="ml-1 text-[11px] text-cream-300">Tap for moments</span>
                  </div>
                )}
              </div>
            </div>

          </>
        ) : (
          <EndOfDeck
            filtered={filter !== "All"}
            onReset={() => {
              resetDecisions();
              setFilter("All");
              setI(0);
            }}
          />
        )}
      </div>

      {/* Controls */}
      {card && (
        <>
          <div className="mt-4 flex items-center justify-center gap-3 sm:mt-5 sm:gap-4">
            <RoundBtn label="Previous person" onClick={() => browse(-1)} disabled={idx === 0} size="sm">
              <ChevronLeft size={22} />
            </RoundBtn>
            <RoundBtn label={`Pass on ${card.m.name} (swipe down)`} onClick={() => decide("down")} tone="pass">
              <X size={28} />
            </RoundBtn>
            <RoundBtn label={`Like ${card.m.name} (swipe up)`} onClick={() => decide("up")} tone="like">
              <Heart size={28} className="fill-cream-50" />
            </RoundBtn>
            <RoundBtn label="Next person" onClick={() => browse(1)} disabled={idx >= deck.length - 1} size="sm">
              <ChevronRight size={22} />
            </RoundBtn>
          </div>
          <p className="mt-2 text-center text-[11px] text-cream-500 sm:mt-3 sm:text-xs">
            Swipe <b className="text-emerald-300">up</b> to like · <b className="text-heart-400">down</b> to pass · sideways to browse
            <span className="ml-1.5 text-cream-500/80 sm:ml-0 sm:block">
              · {idx + 1} of {deck.length}
            </span>
          </p>
        </>
      )}

      {/* It's a match */}
      <Modal open={!!matched} onClose={() => setMatched(null)} title="It's a match!" hideTitle size="sm">
        {matched && (
          <div className="relative text-center">
            <Confetti />
            <p className="font-display text-4xl font-semibold text-gradient-gold">It&apos;s a match!</p>
            <p className="mt-2 text-sm text-cream-300">You and {matched.name} like each other. Their matches-only moments are now open to you.</p>
            <div className="mt-6 flex items-center justify-center">
              <span className="h-24 w-24 -rotate-6 overflow-hidden rounded-full ring-4 ring-gold-300">
                <Avatar name={session?.displayName ?? "You"} size={96} url={profile.photos.find((p) => !p.private && p.url)?.url} />
              </span>
              <span className="-ml-4 h-24 w-24 rotate-6 overflow-hidden rounded-full ring-4 ring-heart-500">
                <MemberArt seed={memberById(matched.id)!.art[0]} />
              </span>
            </div>
            <div className="mt-7 grid gap-2.5">
              <Link href={`/app/messages?c=${matched.id}`} className="bg-gradient-gold btn-shine flex h-12 items-center justify-center gap-2 rounded-full font-bold text-plum-950">
                <MessageCircle size={18} /> Say hello
              </Link>
              <button type="button" onClick={() => setMatched(null)} className="h-11 rounded-full border border-white/10 text-sm font-semibold text-cream-100 hover:bg-white/5">
                Keep swiping
              </button>
            </div>
          </div>
        )}
      </Modal>

      <ProfileSheet m={open} onClose={() => setOpen(null)} />
    </div>
  );
}

function RoundBtn({
  children,
  label,
  onClick,
  disabled,
  tone,
  size = "lg",
}: {
  children: ReactNode;
  label: string;
  onClick: () => void;
  disabled?: boolean;
  tone?: "like" | "pass";
  size?: "sm" | "lg";
}) {
  const base = size === "sm" ? "h-12 w-12 border border-white/10 bg-plum-900/80 text-cream-200 hover:border-gold-300/40" : "h-16 w-16";
  const t =
    tone === "like"
      ? "bg-gradient-to-br from-emerald-400 to-emerald-600 text-cream-50 shadow-[0_10px_30px_-8px_rgba(52,211,153,0.7)]"
      : tone === "pass"
        ? "border-2 border-heart-400/60 bg-plum-900/80 text-heart-400 hover:bg-heart-500/10"
        : "";
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={onClick}
      disabled={disabled}
      className={`flex shrink-0 items-center justify-center rounded-full transition-all hover:scale-105 active:scale-90 disabled:opacity-30 disabled:hover:scale-100 ${base} ${t}`}
    >
      {children}
    </button>
  );
}

function EndOfDeck({ onReset, filtered }: { onReset: () => void; filtered: boolean }) {
  return (
    <div className="flex h-full flex-col items-center justify-center rounded-[2rem] border border-dashed border-white/10 p-8 text-center">
      <span className="bg-gradient-gold flex h-16 w-16 animate-float items-center justify-center rounded-3xl text-plum-950">
        <Flame size={30} />
      </span>
      <h2 className="mt-5 font-display text-2xl font-semibold text-cream-50">You&apos;ve seen everyone</h2>
      <p className="mt-2 max-w-xs text-sm text-cream-300">
        {filtered ? "No one else matches that filter right now." : "New people join every day. Share a moment so more people notice you."}
      </p>
      <div className="mt-6 flex flex-wrap justify-center gap-2.5">
        <button type="button" onClick={onReset} className="flex h-11 items-center gap-2 rounded-full border border-white/10 px-5 text-sm font-semibold text-cream-100 hover:bg-white/5">
          <RefreshCw size={16} /> Start over
        </button>
        <Link href="/app" className="bg-gradient-gold flex h-11 items-center rounded-full px-5 text-sm font-bold text-plum-950">
          Back to Home
        </Link>
      </div>
    </div>
  );
}
