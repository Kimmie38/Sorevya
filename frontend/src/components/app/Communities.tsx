"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { DEMO, HttpError, timeAgo, wsUrl } from "@/lib/api/client";
import {
  createCommunity,
  demoGroupReply,
  getCommunity,
  groupMembers,
  groupMessages,
  joinCommunity,
  leaveCommunity,
  listCommunities,
  markGroupRead,
  sendGroupMessage,
  toGroupMessage,
  TOPICS,
  type Community,
  type GroupMember,
  type GroupMessage,
} from "@/lib/platform/communities";
import { useSession } from "@/lib/auth/useSession";
import { ArrowLeft, Globe, Lock, LogOut, MapPin, Plus, Search, Send, ShieldCheck, Users } from "../icons";
import { Modal } from "../ui/Modal";
import { useToast } from "../ui/Toast";
import { ExploreTabs, PageTitle } from "./Explore";

const FIELD =
  "w-full rounded-2xl border border-white/10 bg-plum-950/60 text-sm text-cream-50 placeholder:text-cream-500/70 transition-colors focus:border-gold-300/60 focus:outline-none";

/** Communities: find and join groups near you, or start one, then chat with everyone in it. */
export function Communities() {
  const params = useSearchParams();
  const router = useRouter();
  const open = params?.get("c");
  return open ? <GroupChat id={open} onBack={() => router.push("/app/communities")} /> : <CommunityList onOpen={(id) => router.push(`/app/communities?c=${id}`)} />;
}

function CommunityList({ onOpen }: { onOpen: (id: string) => void }) {
  const toast = useToast();
  const [data, setData] = useState<{ mine: Community[]; discover: Community[] } | null>(null);
  const [q, setQ] = useState("");
  const [topic, setTopic] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);

  const load = useCallback(() => {
    listCommunities({ q: q.trim() || undefined, topic: topic ?? undefined }).then(setData, () => setData({ mine: [], discover: [] }));
  }, [q, topic]);
  useEffect(() => {
    const t = setTimeout(load, q ? 300 : 0);
    return () => clearTimeout(t);
  }, [load, q]);

  const join = async (c: Community) => {
    try {
      const r = await joinCommunity(c.id);
      toast({ tone: "success", title: r.status === "member" ? `You joined ${c.name}` : "Request sent", body: r.status === "member" ? "Say hello!" : "The owner will let you in." });
      if (r.status === "member") onOpen(c.id);
      else load();
    } catch (e) {
      toast({ tone: "error", title: e instanceof HttpError ? e.message : "Couldn't join. Try again." });
    }
  };

  return (
    <div>
      <ExploreTabs />
      <PageTitle
        eyebrow="Communities"
        title="Find your people"
        body="Group chats for shared interests, in your country. Everyone is age-verified and Sorevya AI keeps conversations safe."
        aside={
          <button type="button" onClick={() => setCreating(true)} className="bg-gradient-gold btn-shine flex h-12 shrink-0 items-center justify-center gap-2 rounded-full px-6 font-bold text-plum-950">
            <Plus size={18} /> Start a community
          </button>
        }
      />

      {data?.mine.length ? (
        <section className="mb-8">
          <h2 className="mb-3 text-xs font-bold uppercase tracking-[0.18em] text-gold-300">Your communities</h2>
          <ul className="grid gap-3 md:grid-cols-2">
            {data.mine.map((c) => (
              <li key={c.id}>
                <button type="button" onClick={() => c.myStatus === "member" && onOpen(c.id)} className="flex w-full items-center gap-4 rounded-[1.5rem] border border-white/[0.07] bg-plum-900/70 p-4 text-left hover:border-gold-300/40">
                  <Badge c={c} />
                  <span className="min-w-0 flex-1">
                    <span className="flex items-center gap-2">
                      <span className="truncate font-semibold text-cream-50">{c.name}</span>
                      {c.myRole === "owner" && <span className="shrink-0 rounded-full bg-gold-300/15 px-2 text-[10px] font-bold text-gold-200">OWNER</span>}
                    </span>
                    <span className="mt-0.5 block truncate text-sm text-cream-500">
                      {c.myStatus === "requested" ? "Waiting for approval" : c.lastMessage ? `${c.lastMessage.senderName ? `${c.lastMessage.senderName}: ` : ""}${c.lastMessage.body}` : `${c.members} members`}
                    </span>
                  </span>
                  {!!c.unread && <span className="flex h-6 min-w-6 items-center justify-center rounded-full bg-gold-300 px-1.5 text-xs font-bold text-plum-950">{c.unread}</span>}
                </button>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <h2 className="mb-3 text-xs font-bold uppercase tracking-[0.18em] text-gold-300">Discover</h2>
      <div className="flex flex-col gap-3 sm:flex-row">
        <label className="relative sm:w-80">
          <Search size={16} className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-cream-500" />
          <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search communities" aria-label="Search communities" className={`${FIELD} h-11 rounded-full pl-10 pr-4`} />
        </label>
        <div className="-mx-4 flex gap-2 overflow-x-auto px-4 [scrollbar-width:none] sm:mx-0 sm:px-0">
          {[null, ...TOPICS].map((t) => (
            <button
              key={t ?? "all"}
              type="button"
              aria-pressed={topic === t}
              onClick={() => setTopic(t)}
              className={`shrink-0 rounded-full border px-3.5 py-2 text-xs font-semibold ${topic === t ? "border-gold-300 bg-gold-300/15 text-gold-200" : "border-white/10 text-cream-300"}`}
            >
              {t ?? "All"}
            </button>
          ))}
        </div>
      </div>
      {!data ? (
        <div className="mt-5 grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {Array.from({ length: 3 }).map((_, i) => (
            <div key={i} className="h-44 animate-pulse rounded-[1.75rem] bg-plum-900" />
          ))}
        </div>
      ) : data.discover.length ? (
        <ul className="mt-5 grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {data.discover.map((c, i) => (
            <li key={c.id} className="flex animate-fade-up flex-col rounded-[1.75rem] border border-white/[0.07] bg-plum-900/70 p-5" style={{ animationDelay: `${i * 50}ms` }}>
              <div className="flex items-center gap-3">
                <Badge c={c} />
                <span className="min-w-0">
                  <span className="block truncate font-display text-lg font-semibold text-cream-50">{c.name}</span>
                  <span className="flex items-center gap-1.5 text-xs text-cream-500">
                    <Users size={12} /> {c.members} · {c.topic}
                    {c.city && (
                      <>
                        {" "}
                        · <MapPin size={11} /> {c.city}
                      </>
                    )}
                  </span>
                </span>
              </div>
              <p className="mt-3 line-clamp-2 text-sm text-cream-300">{c.description}</p>
              <button type="button" onClick={() => join(c)} className="mt-auto flex h-10 items-center justify-center gap-1.5 rounded-full border border-gold-300/50 pt-0 text-sm font-bold text-gold-200 hover:bg-gold-300/10 [margin-top:1rem]">
                {c.privacy === "private" ? (
                  <>
                    <Lock size={14} /> Ask to join
                  </>
                ) : (
                  "Join"
                )}
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-8 text-center text-sm text-cream-500">No communities match. Why not start one?</p>
      )}
      <CreateCommunity open={creating} onClose={() => setCreating(false)} onCreated={(id) => onOpen(id)} />
    </div>
  );
}

function Badge({ c }: { c: Community }) {
  return (
    <span className="bg-gradient-royal flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl font-display text-lg font-bold text-cream-50">
      {c.name
        .split(/\s+/)
        .slice(0, 2)
        .map((w) => w[0])
        .join("")
        .toUpperCase()}
    </span>
  );
}

function CreateCommunity({ open, onClose, onCreated }: { open: boolean; onClose: () => void; onCreated: (id: string) => void }) {
  const toast = useToast();
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [topic, setTopic] = useState(TOPICS[0]);
  const [privacy, setPrivacy] = useState<"public" | "private">("public");
  const [city, setCity] = useState("");
  const [busy, setBusy] = useState(false);
  const submit = async () => {
    if (name.trim().length < 3) return toast({ tone: "error", title: "Give it a name (3+ characters)" });
    setBusy(true);
    try {
      const r = await createCommunity({ name: name.trim(), description: description.trim(), topic, privacy, city: city.trim() || null });
      toast({ tone: "success", title: "Community created", body: "Invite people by sharing it, or wait for them to find it." });
      onClose();
      onCreated(r.id);
    } catch (e) {
      toast({ tone: "error", title: e instanceof HttpError ? e.message : "Couldn't create it. Try again." });
    } finally {
      setBusy(false);
    }
  };
  return (
    <Modal open={open} onClose={onClose} title="Start a community" size="md">
      <div className="space-y-4 px-5 pb-6 sm:px-6">
        <input value={name} onChange={(e) => setName(e.target.value.slice(0, 60))} placeholder="Name, e.g. Leeds Board Gamers" aria-label="Name" className={`${FIELD} h-12 px-4`} />
        <textarea value={description} onChange={(e) => setDescription(e.target.value.slice(0, 600))} rows={3} placeholder="What's it about?" aria-label="Description" className={`${FIELD} block resize-none p-4`} />
        <div className="grid gap-3 sm:grid-cols-2">
          <select value={topic} onChange={(e) => setTopic(e.target.value)} aria-label="Topic" className={`${FIELD} h-12 px-4 [color-scheme:dark]`}>
            {TOPICS.map((t) => (
              <option key={t} className="bg-plum-900">
                {t}
              </option>
            ))}
          </select>
          <input value={city} onChange={(e) => setCity(e.target.value.slice(0, 60))} placeholder="Town or city (optional)" aria-label="City" className={`${FIELD} h-12 px-4`} />
        </div>
        <div className="grid grid-cols-2 gap-2">
          {(
            [
              ["public", "Public", "Anyone in your country can join", Globe],
              ["private", "Private", "People ask, you approve", Lock],
            ] as const
          ).map(([k, t, b, Icon]) => (
            <button key={k} type="button" aria-pressed={privacy === k} onClick={() => setPrivacy(k)} className={`rounded-2xl border p-3 text-left ${privacy === k ? "border-gold-300 bg-gold-300/10" : "border-white/10"}`}>
              <span className="flex items-center gap-1.5 text-sm font-semibold text-cream-50">
                <Icon size={14} /> {t}
              </span>
              <span className="mt-0.5 block text-xs text-cream-500">{b}</span>
            </button>
          ))}
        </div>
        <button type="button" disabled={busy} onClick={submit} className="bg-gradient-gold flex h-12 w-full items-center justify-center rounded-full font-bold text-plum-950 disabled:opacity-60">
          {busy ? "Creating…" : "Create community"}
        </button>
      </div>
    </Modal>
  );
}

function GroupChat({ id, onBack }: { id: string; onBack: () => void }) {
  const toast = useToast();
  const session = useSession();
  const [c, setC] = useState<Community | null>(null);
  const [msgs, setMsgs] = useState<GroupMessage[] | null>(null);
  const [members, setMembers] = useState<GroupMember[] | null>(null);
  const [text, setText] = useState("");
  const [showMembers, setShowMembers] = useState(false);
  const scroller = useRef<HTMLDivElement>(null);

  useEffect(() => {
    getCommunity(id).then(setC, () => onBack());
    groupMessages(id).then(setMsgs, () => setMsgs([]));
    markGroupRead(id);
  }, [id, onBack]);

  // Live: new messages over the WebSocket the app already uses
  useEffect(() => {
    if (DEMO) return;
    const ws = new WebSocket(wsUrl());
    ws.onmessage = (ev) => {
      try {
        const e = JSON.parse(String(ev.data));
        if (e.type === "community_message" && e.communityId === id) {
          const m = toGroupMessage(e.message, session?.id);
          setMsgs((x) => (x?.some((y) => y.id === m.id) ? x : [...(x ?? []), m]));
          markGroupRead(id);
        }
        if (e.type === "community_deleted" && e.communityId === id) setMsgs((x) => x?.filter((y) => y.id !== e.messageId) ?? null);
      } catch {
        /* ignore */
      }
    };
    return () => ws.close();
  }, [id, session?.id]);

  useEffect(() => {
    scroller.current?.scrollTo({ top: scroller.current.scrollHeight, behavior: "smooth" });
  }, [msgs?.length]);

  const send = async () => {
    const body = text.trim();
    if (!body) return;
    setText("");
    try {
      const m = await sendGroupMessage(id, body);
      setMsgs((x) => (x?.some((y) => y.id === m.id) ? x : [...(x ?? []), m]));
      if (DEMO && Math.random() < 0.7)
        setTimeout(() => {
          const r = demoGroupReply(id);
          if (r) setMsgs((x) => [...(x ?? []), r]);
        }, 2200);
    } catch (e) {
      setText(body);
      toast({ tone: "error", title: e instanceof HttpError ? e.message : "Couldn't send. Try again." });
    }
  };

  const leave = async () => {
    await leaveCommunity(id).catch(() => {});
    toast({ tone: "info", title: `You left ${c?.name ?? "the community"}` });
    onBack();
  };

  const notMember = c && c.myStatus !== "member";

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-plum-950 pb-[env(safe-area-inset-bottom)] pt-[env(safe-area-inset-top)] lg:static lg:z-auto lg:h-[calc(100dvh-9.5rem)] lg:overflow-hidden lg:rounded-[2rem] lg:border lg:border-white/[0.07] lg:bg-plum-900/50 lg:p-0">
      <header className="flex items-center gap-3 border-b border-white/[0.06] px-3 py-3 sm:px-5">
        <button type="button" onClick={onBack} aria-label="Back to communities" className="rounded-full p-2 text-cream-300 hover:bg-white/5">
          <ArrowLeft size={20} />
        </button>
        {c && <Badge c={c} />}
        <button type="button" onClick={() => (setShowMembers(true), groupMembers(id).then(setMembers, () => setMembers([])))} className="min-w-0 flex-1 text-left">
          <span className="block truncate font-semibold text-cream-50">{c?.name ?? "…"}</span>
          <span className="block truncate text-xs text-cream-500">{c ? `${c.members} members · tap for the list` : ""}</span>
        </button>
        <button type="button" onClick={leave} aria-label="Leave community" title="Leave" className="rounded-full p-2.5 text-cream-300 hover:bg-white/5 hover:text-heart-400">
          <LogOut size={18} />
        </button>
      </header>

      <div ref={scroller} className="min-h-0 flex-1 space-y-3 overflow-y-auto overscroll-contain px-3 py-5 sm:px-6">
        <p className="mx-auto flex max-w-md items-start gap-2.5 rounded-2xl border border-gold-300/20 bg-gold-300/[0.05] p-3 text-xs leading-relaxed text-cream-300">
          <ShieldCheck size={16} className="mt-px shrink-0 text-gold-300" />
          Be kind. Threats, hate, explicit content and asking for money are blocked by Sorevya AI. Everyone here lives in your country and is age-verified.
        </p>
        {msgs === null ? (
          <div className="flex justify-center py-10">
            <span className="h-7 w-7 animate-spin rounded-full border-2 border-gold-300 border-r-transparent" />
          </div>
        ) : (
          msgs.map((m) =>
            !m.senderId ? (
              <p key={m.id} className="py-1 text-center">
                <span className="rounded-full bg-white/5 px-3 py-1 text-xs text-cream-300">{m.body}</span>
              </p>
            ) : (
              <div key={m.id} className={`flex items-end gap-2 ${m.mine ? "justify-end" : ""}`}>
                {!m.mine &&
                  (m.photoUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={m.photoUrl} alt="" className="h-8 w-8 shrink-0 rounded-full object-cover" />
                  ) : (
                    <span className="bg-gradient-gold flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-xs font-bold text-plum-950">{(m.senderName ?? "?").charAt(0)}</span>
                  ))}
                <div className={`max-w-[78%] rounded-3xl px-4 py-2.5 text-[15px] leading-relaxed sm:max-w-md ${m.mine ? "rounded-br-md bg-gradient-to-br from-gold-200 via-gold-300 to-gold-500 text-plum-950" : "rounded-bl-md bg-plum-800 text-cream-50"}`}>
                  {!m.mine && <p className="text-xs font-bold text-gold-300">{m.senderName}</p>}
                  <p className="whitespace-pre-wrap break-words">{m.body}</p>
                  <p className={`mt-0.5 text-right text-[10.5px] ${m.mine ? "text-plum-950/60" : "text-cream-500"}`}>{timeAgo(m.createdAt)}</p>
                </div>
              </div>
            ),
          )
        )}
      </div>

      {notMember ? (
        <p className="border-t border-white/[0.06] p-4 text-center text-sm text-cream-500">{c?.myStatus === "requested" ? "Waiting for the owner to let you in." : "Join this community to chat."}</p>
      ) : (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            send();
          }}
          className="flex items-end gap-2 border-t border-white/[0.06] p-3 sm:px-5"
        >
          <textarea
            value={text}
            onChange={(e) => setText(e.target.value.slice(0, 2000))}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                send();
              }
            }}
            rows={1}
            placeholder={`Message ${c?.name ?? "the group"}`}
            aria-label="Message"
            className="max-h-36 min-h-11 flex-1 resize-none rounded-3xl border border-white/10 bg-plum-900/80 px-4 py-2.5 text-[15px] text-cream-50 outline-none placeholder:text-cream-500 focus:border-gold-300/60"
          />
          <button type="submit" disabled={!text.trim()} aria-label="Send" className="bg-gradient-gold flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-plum-950 disabled:opacity-50">
            <Send size={18} />
          </button>
        </form>
      )}

      <Modal open={showMembers} onClose={() => setShowMembers(false)} title="Members" size="sm">
        <ul className="max-h-[60vh] space-y-1 overflow-y-auto px-3 pb-5">
          {members === null ? (
            <li className="py-6 text-center text-sm text-cream-500">Loading…</li>
          ) : (
            members.map((m) => (
              <li key={m.id} className="flex items-center gap-3 rounded-2xl px-3 py-2">
                {m.photoUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={m.photoUrl} alt="" className="h-9 w-9 rounded-full object-cover" />
                ) : (
                  <span className="bg-gradient-gold flex h-9 w-9 items-center justify-center rounded-full text-sm font-bold text-plum-950">{m.name.charAt(0)}</span>
                )}
                <span className="flex-1 text-sm font-semibold text-cream-50">{m.name}</span>
                {m.role !== "member" && <span className="rounded-full bg-gold-300/15 px-2 text-[10px] font-bold uppercase text-gold-200">{m.role}</span>}
              </li>
            ))
          )}
        </ul>
      </Modal>
    </div>
  );
}
