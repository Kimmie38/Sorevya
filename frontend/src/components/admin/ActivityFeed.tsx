"use client";

import { useCallback, useEffect, useRef, useState, type ComponentType, type SVGProps } from "react";
import { timeAgo } from "@/lib/api/client";
import { getActivity, type ActivityEvent } from "@/lib/admin/analytics";
import { AREAS, countryName, eventNote, eventSentence, type Area } from "@/lib/admin/events";
import { AlertTriangle, Camera, Coins, Flag, Flame, Lock, Megaphone, MessageCircle, RefreshCw, Sparkles, User, Users, Wallet } from "../icons";
import { Empty, Loading, Pills } from "./ui";

const ICON: Record<Area, ComponentType<SVGProps<SVGSVGElement> & { size?: number }>> = {
  account: Users,
  profile: User,
  matching: Flame,
  messages: MessageCircle,
  moments: Camera,
  ai: Sparkles,
  safety: Flag,
  security: Lock,
  system: AlertTriangle,
  payments: Coins,
  board: Megaphone,
  communities: Users,
  hosts: Wallet,
};

export function EventRow({ e, showName = true }: { e: ActivityEvent; showName?: boolean }) {
  const Icon = ICON[e.area] ?? User;
  const alert = e.area === "safety" || e.area === "security" || e.area === "system";
  const note = eventNote(e.kind, e.detail);
  const sentence = eventSentence(e.kind);
  return (
    <li className="flex items-center gap-3 py-2.5 text-sm">
      <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full ${alert ? "bg-heart-500/15 text-heart-400" : "bg-gold-300/10 text-gold-300"}`}>
        <Icon size={15} />
      </span>
      <span className="min-w-0 flex-1 text-cream-300">
        {showName ? (
          <>
            <b className="font-semibold text-cream-50">{e.userName ?? (e.area === "security" ? "A visitor" : "Someone")}</b> {sentence}
          </>
        ) : (
          <span className="text-cream-100">{sentence.charAt(0).toUpperCase() + sentence.slice(1)}</span>
        )}
        {note && <span className="text-cream-500"> · {note}</span>}
      </span>
      <span className="shrink-0 text-right text-xs text-cream-500">
        <time dateTime={e.at} title={new Date(e.at).toLocaleString("en-GB")}>
          {timeAgo(e.at)}
        </time>
        {e.country && <span className="hidden sm:inline"> · {countryName(e.country)}</span>}
      </span>
    </li>
  );
}

const EVERY = 10_000;

/** Everything happening in the app, newest first, refreshed every 10 seconds while the page is open. */
export function ActivityFeed({ userId, live = true }: { userId?: string; live?: boolean }) {
  const [area, setArea] = useState<Area | "all">("all");
  const [on, setOn] = useState(live);
  const [events, setEvents] = useState<ActivityEvent[] | null>(null);
  const [next, setNext] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [more, setMore] = useState(false);
  const run = useRef(0); // goes up whenever the list restarts, so late answers for the old filter are dropped
  const newest = events?.[0]?.id;
  const filter = useCallback(() => ({ area: area === "all" ? undefined : area, userId }), [area, userId]);

  const load = useCallback(() => {
    const mine = ++run.current;
    setError(null);
    setEvents(null);
    getActivity(filter())
      .then((p) => {
        if (mine !== run.current) return;
        setEvents(p.events);
        setNext(p.nextBefore);
      })
      .catch((e) => mine === run.current && setError(e instanceof Error ? e.message : "Couldn't load"));
  }, [filter]);
  useEffect(load, [load]);

  const loaded = events !== null;
  useEffect(() => {
    if (!on || !loaded) return;
    const t = setInterval(async () => {
      if (document.hidden) return;
      const mine = run.current;
      const p = await getActivity({ ...filter(), after: newest }).catch(() => null); // a missed refresh is made up by the next one
      if (!p?.events.length || mine !== run.current) return;
      // A full page means there may be more in between, so start again from the top.
      if (newest !== undefined && p.events.length === 50) return load();
      setEvents((old) => {
        const have = new Set(old?.map((e) => e.id));
        return [...p.events.filter((e) => !have.has(e.id)), ...(old ?? [])];
      });
    }, EVERY);
    return () => clearInterval(t);
  }, [on, loaded, newest, filter, load]);

  const loadMore = async () => {
    if (!next) return;
    const mine = run.current;
    setMore(true);
    try {
      const p = await getActivity({ ...filter(), before: next });
      if (mine !== run.current) return;
      setEvents((old) => [...(old ?? []), ...p.events]);
      setNext(p.nextBefore);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn't load");
    } finally {
      setMore(false);
    }
  };

  return (
    <div>
      {!userId && (
        <div className="mb-4 flex flex-wrap items-center gap-2">
          <Pills label="Part of the app" options={[{ id: "all" as const, label: "Everything" }, ...AREAS]} value={area} onChange={setArea} />
          <button type="button" aria-pressed={on} onClick={() => setOn((v) => !v)} className="ml-auto flex h-10 items-center gap-2 rounded-full border border-white/10 px-3.5 text-xs font-semibold text-cream-300 hover:text-cream-50">
            <span className={`h-2 w-2 rounded-full ${on ? "animate-pulse bg-gold-300" : "bg-cream-500"}`} /> {on ? "Live" : "Paused"}
          </button>
          <button type="button" onClick={load} aria-label="Refresh" className="flex h-10 w-10 items-center justify-center rounded-full text-cream-500 hover:text-cream-100">
            <RefreshCw size={15} />
          </button>
        </div>
      )}
      {error && <Loading error={error} onRetry={load} />}
      {!events ? (
        !error && <Loading error={null} onRetry={load} />
      ) : events.length === 0 ? (
        <Empty>Nothing here yet.</Empty>
      ) : (
        <div className={userId ? "" : "rounded-[1.75rem] border border-white/[0.07] bg-plum-900/70 px-5 py-2"}>
          <ul className="divide-y divide-white/[0.06]">
            {events.map((e) => (
              <EventRow key={e.id} e={e} showName={!userId} />
            ))}
          </ul>
          {next && (
            <button type="button" disabled={more} onClick={loadMore} className="my-3 h-10 w-full rounded-full border border-white/10 text-sm font-semibold text-cream-200 hover:bg-white/5 disabled:opacity-60">
              {more ? "Loading…" : "Show older"}
            </button>
          )}
        </div>
      )}
      <p className="mt-3 text-xs text-cream-500">Message text, photos and who someone liked or messaged are never recorded here.{userId && " Opening this page is noted in the staff log."}</p>
    </div>
  );
}
