"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { replies, tones, type Tone } from "@/lib/ai";
import { useSession } from "@/lib/auth/useSession";
import type { Member, Message } from "@/lib/mock/data";
import {
  AlertTriangle,
  ArrowLeft,
  BadgeCheck,
  Ban,
  Check,
  Coins,
  Flag,
  ImageLock,
  Lock,
  MessageCircle,
  PlusSquare,
  Send,
  ShieldCheck,
  Sparkles,
  Users,
  X,
} from "../icons";
import { Modal } from "../ui/Modal";
import { useToast } from "../ui/Toast";
import { AI_DAILY_FREE, useAppData } from "./AppData";
import { MemberArt } from "./MemberArt";
import { MemberAvatar, ProfileSheet, ReportDialog } from "./MemberUI";

const setQuery = (params: Record<string, string | null>) => {
  const u = new URL(window.location.href);
  Object.entries(params).forEach(([k, v]) => (v ? u.searchParams.set(k, v) : u.searchParams.delete(k)));
  window.history.replaceState(null, "", `${u.pathname}${u.search}`);
};

export function Messages() {
  const { threads, unread, incoming, blocked, memberById } = useAppData();
  const [selected, setSelected] = useState<string | null>(null);
  const [tab, setTab] = useState<"chats" | "requests">("chats");
  const [draft, setDraft] = useState("");
  const [q, setQ] = useState("");

  useEffect(() => {
    const p = new URLSearchParams(window.location.search);
    if (p.get("c")) setSelected(p.get("c"));
    if (p.get("tab") === "requests") setTab("requests");
    if (p.get("draft")) setDraft(p.get("draft") ?? "");
  }, []);

  const open = (id: string | null) => {
    setSelected(id);
    setQuery({ c: id, draft: null });
  };

  const ids = useMemo(
    () =>
      Object.keys(threads)
        .filter((id) => !blocked.has(id))
        .filter((id) => !q || (memberById(id)?.name ?? "").toLowerCase().includes(q.toLowerCase()))
        .sort((a, b) => (unread[b] ?? 0) - (unread[a] ?? 0)),
    [threads, blocked, q, unread],
  );

  return (
    <div className="lg:grid lg:h-[calc(100dvh-9.5rem)] lg:grid-cols-[22rem_1fr] lg:overflow-hidden lg:rounded-[2rem] lg:border lg:border-white/[0.07] lg:bg-plum-900/50">
      {/* Inbox */}
      <aside className={`${selected ? "hidden lg:flex" : "flex"} flex-col lg:border-r lg:border-white/[0.06]`}>
        <div className="lg:p-5">
          <h1 className="font-display text-3xl font-semibold tracking-wide text-cream-50">Messages</h1>
          <div role="tablist" aria-label="Inbox" className="relative mt-4 grid grid-cols-2 rounded-full border border-white/10 bg-plum-950/60 p-1">
            <span
              aria-hidden="true"
              className="bg-gradient-gold absolute inset-y-1 left-1 w-[calc(50%-0.25rem)] rounded-full transition-transform duration-500 ease-[cubic-bezier(0.3,1.4,0.5,1)]"
              style={{ transform: tab === "requests" ? "translateX(100%)" : "none" }}
            />
            {(["chats", "requests"] as const).map((t) => (
              <button
                key={t}
                role="tab"
                type="button"
                aria-selected={tab === t}
                onClick={() => {
                  setTab(t);
                  setQuery({ tab: t === "requests" ? "requests" : null });
                }}
                className={`relative z-10 flex items-center justify-center gap-2 rounded-full py-2 text-sm font-semibold capitalize transition-colors ${tab === t ? "text-plum-950" : "text-cream-300"}`}
              >
                {t}
                {t === "requests" && incoming.length > 0 && (
                  <span className={`flex h-5 min-w-5 items-center justify-center rounded-full px-1 text-[10px] font-bold ${tab === t ? "bg-plum-950 text-gold-200" : "bg-heart-500 text-cream-50"}`}>
                    {incoming.length}
                  </span>
                )}
              </button>
            ))}
          </div>
          {tab === "chats" && (
            <input
              type="search"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Search chats"
              aria-label="Search chats"
              className="mt-3 w-full rounded-full border border-white/10 bg-plum-950/60 px-4 py-2.5 text-sm text-cream-50 outline-none placeholder:text-cream-500 focus:border-gold-300/60"
            />
          )}
        </div>
        <div className="mt-3 flex-1 overflow-y-auto lg:mt-0 lg:px-3 lg:pb-3">
          {tab === "chats" ? <ThreadList ids={ids} selected={selected} onOpen={open} /> : <Requests onOpenChat={(id) => { setTab("chats"); open(id); }} />}
        </div>
      </aside>

      {/* Conversation */}
      <section className={`${selected ? "flex" : "hidden lg:flex"} min-w-0 flex-col`}>
        {selected && memberById(selected) && !blocked.has(selected) ? (
          <Thread key={selected} m={memberById(selected)!} onBack={() => open(null)} initialDraft={draft} />
        ) : (
          <div className="m-auto flex flex-col items-center p-10 text-center">
            <span className="relative flex h-20 w-20 items-center justify-center">
              <span className="absolute inset-0 animate-glow rounded-full bg-gold-300/20 blur-xl" />
              <span className="bg-gradient-gold relative flex h-16 w-16 items-center justify-center rounded-2xl text-plum-950">
                <MessageCircle size={30} />
              </span>
            </span>
            <h2 className="mt-5 font-display text-2xl font-semibold text-cream-50">Your conversations</h2>
            <p className="mt-2 max-w-xs text-sm text-cream-300">Pick a chat on the left, or find someone new in Discover.</p>
            <Link href="/app/discover" className="bg-gradient-gold mt-6 rounded-full px-6 py-3 text-sm font-bold text-plum-950">
              Go to Discover
            </Link>
          </div>
        )}
      </section>
    </div>
  );
}

function lastPreview(msgs: Message[]) {
  const m = msgs[msgs.length - 1];
  if (!m) return "";
  const who = m.from === "me" ? "You: " : "";
  if (m.kind === "photo") return `${who}📷 Private photo`;
  if (m.kind === "photo-request") return m.from === "me" ? "You asked to share private photos" : "Wants to share private photos";
  return `${who}${m.text ?? ""}`;
}

function ThreadList({ ids, selected, onOpen }: { ids: string[]; selected: string | null; onOpen: (id: string) => void }) {
  const { threads, unread, typing, memberById, chatInfo } = useAppData();
  if (!ids.length) return <p className="p-6 text-center text-sm text-cream-500">No chats yet. Connect with someone in Discover to start talking.</p>;
  return (
    <ul className="space-y-1">
      {ids.map((id, i) => {
        const m = memberById(id)!;
        const msgs = threads[id] ?? [];
        const n = unread[id] ?? 0;
        return (
          <li key={id} className="animate-fade-up" style={{ animationDelay: `${i * 60}ms` }}>
            <button
              type="button"
              onClick={() => onOpen(id)}
              className={`flex w-full items-center gap-3 rounded-2xl p-3 text-left transition-all ${
                selected === id ? "bg-gold-300/10 ring-1 ring-gold-300/30" : "hover:bg-white/[0.04]"
              }`}
            >
              <MemberAvatar m={m} size={52} />
              <span className="min-w-0 flex-1">
                <span className="flex items-center gap-1.5">
                  <span className={`truncate font-semibold ${n ? "text-cream-50" : "text-cream-100"}`}>{m.name}</span>
                  {m.verified && <BadgeCheck size={14} className="shrink-0 text-gold-300" />}
                  {chatInfo[id]?.source === "host" && <span className="shrink-0 rounded-full bg-emerald-400/15 px-1.5 text-[10px] font-bold text-emerald-300">PAID</span>}
                  {chatInfo[id]?.source === "listing" && <span className="shrink-0 rounded-full bg-royal-500/25 px-1.5 text-[10px] font-bold text-royal-200">AD</span>}
                  <span className="ml-auto shrink-0 text-[11px] text-cream-500">{msgs[msgs.length - 1]?.at.replace(/^(Today|Yesterday) /, "")}</span>
                </span>
                <span className="mt-0.5 flex items-center gap-2">
                  <span className={`truncate text-sm ${typing[id] ? "text-gold-300" : n ? "font-semibold text-cream-100" : "text-cream-500"}`}>
                    {typing[id] ? "typing…" : lastPreview(msgs)}
                  </span>
                  {n > 0 && <span className="ml-auto flex h-5 min-w-5 shrink-0 items-center justify-center rounded-full bg-gold-300 px-1.5 text-[10px] font-bold text-plum-950">{n}</span>}
                </span>
              </span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}

function Requests({ onOpenChat }: { onOpenChat: (id: string) => void }) {
  const { incoming, acceptRequest, declineRequest, memberById } = useAppData();
  const toast = useToast();
  const [viewing, setViewing] = useState<Member | null>(null);
  if (!incoming.length)
    return (
      <div className="flex flex-col items-center p-8 text-center">
        <Users size={30} className="text-cream-500" />
        <p className="mt-3 text-sm text-cream-500">No pending requests right now.</p>
      </div>
    );
  return (
    <>
      <ul className="space-y-3 p-1">
        {incoming.map((id, i) => {
          const m = memberById(id)!;
          return (
            <li key={id} className="animate-fade-up rounded-3xl border border-white/[0.07] bg-plum-950/40 p-4" style={{ animationDelay: `${i * 80}ms` }}>
              <button type="button" onClick={() => setViewing(m)} className="flex w-full items-center gap-3 text-left">
                <MemberAvatar m={m} size={52} />
                <span className="min-w-0">
                  <span className="flex items-center gap-1.5 font-semibold text-cream-50">
                    {m.name}, {m.age} {m.verified && <BadgeCheck size={14} className="text-gold-300" />}
                  </span>
                  <span className="block truncate text-xs text-cream-300">
                    {m.city} · {m.interests.slice(0, 2).join(" · ")}
                  </span>
                </span>
              </button>
              <div className="mt-3 grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => {
                    acceptRequest(id);
                    toast({ tone: "success", title: `You're connected with ${m.name}`, body: "Say hello!" });
                    onOpenChat(id);
                  }}
                  className="bg-gradient-gold rounded-full py-2.5 text-sm font-bold text-plum-950"
                >
                  Accept
                </button>
                <button type="button" onClick={() => declineRequest(id)} className="rounded-full border border-white/15 py-2.5 text-sm font-semibold text-cream-300 hover:text-cream-50">
                  Decline
                </button>
              </div>
            </li>
          );
        })}
      </ul>
      <ProfileSheet m={viewing} onClose={() => setViewing(null)} />
    </>
  );
}

const PUSHY = /(send (me )?(pics|photos|nudes)|show me|why (aren'?t|won'?t) you|answer me|u up|come on+)/i;

function Thread({ m, onBack, initialDraft }: { m: Member; onBack: () => void; initialDraft: string }) {
  const session = useSession();
  const toast = useToast();
  const { threads, send, markRead, typing, updateMessage, block, aiCredits, spendAiCredit, sendTyping, chatInfo } = useAppData();
  const msgs = useMemo(() => threads[m.id] ?? [], [threads, m.id]);
  const info = chatInfo[m.id];
  const [text, setText] = useState(initialDraft);
  const [ai, setAi] = useState(false);
  const [menu, setMenu] = useState(false);
  const [reporting, setReporting] = useState(false);
  const [profile, setProfile] = useState(false);
  const [viewer, setViewer] = useState<Message | null>(null);
  const [warn, setWarn] = useState(false);
  const scroller = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLTextAreaElement>(null);
  const file = useRef<HTMLInputElement>(null);

  useEffect(() => markRead(m.id), [m.id, markRead, msgs.length]);
  // Keep the newest message in view (scroll only the chat, never the page)
  useEffect(() => {
    const el = scroller.current;
    if (el) el.scrollTo({ top: el.scrollHeight, behavior: "smooth" });
  }, [msgs.length, typing[m.id]]); // eslint-disable-line react-hooks/exhaustive-deps

  // Auto-grow the composer
  useEffect(() => {
    const el = input.current;
    if (!el) return;
    el.style.height = "0px";
    el.style.height = `${Math.min(el.scrollHeight, 140)}px`;
  }, [text]);

  const doSend = (force = false) => {
    const t = text.trim();
    if (!t) return;
    if (!force && PUSHY.test(t)) return setWarn(true);
    send(m.id, { kind: "text", text: t });
    setText("");
    setWarn(false);
    setAi(false);
  };

  const canSharePrivate = !!session?.ageVerified && m.verified;

  const sharePhoto = (_f: File) => {
    // In production: upload the file to private storage → automated scan → delivery via a short-lived signed link
    send(m.id, { kind: "photo", photo: { seed: (m.art[0] + 7) % 24, state: "scanning", expiresIn: "24h" } });
  };

  // Turn "scanning" photos into "ready" after a moment (mock scan)
  useEffect(() => {
    const scanning = msgs.filter((x) => x.kind === "photo" && x.photo?.state === "scanning");
    if (!scanning.length) return;
    const t = setTimeout(() => scanning.forEach((x) => updateMessage(m.id, x.id, { photo: { ...x.photo!, state: "ready" } })), 1800);
    return () => clearTimeout(t);
  }, [msgs, m.id, updateMessage]);

  const lastTheirs = [...msgs].reverse().find((x) => x.from === "them" && x.kind === "text")?.text ?? "Hey!";

  return (
    // Phones: the chat takes over the whole screen (like native chat apps). Desktop: right-hand pane.
    <div className="fixed inset-0 z-50 flex min-h-0 flex-col overflow-hidden bg-plum-950 pb-[env(safe-area-inset-bottom)] pt-[env(safe-area-inset-top)] lg:static lg:z-auto lg:h-full lg:flex-1 lg:bg-transparent lg:p-0">
      {/* Header */}
      <header className="flex items-center gap-3 border-b border-white/[0.06] px-3 py-3 sm:px-5">
        <button type="button" onClick={onBack} aria-label="Back to chats" className="rounded-full p-2 text-cream-300 hover:bg-white/5 lg:hidden">
          <ArrowLeft size={20} />
        </button>
        <button type="button" onClick={() => setProfile(true)} className="flex min-w-0 items-center gap-3 text-left">
          <MemberAvatar m={m} size={44} />
          <span className="min-w-0">
            <span className="flex items-center gap-1.5 font-semibold text-cream-50">
              <span className="truncate">{m.name}</span> {m.verified && <BadgeCheck size={15} className="shrink-0 text-gold-300" />}
            </span>
            <span className={`block truncate text-xs ${typing[m.id] ? "text-gold-300" : m.online ? "text-emerald-300" : "text-cream-500"}`}>
              {typing[m.id] ? "typing…" : info?.source === "host" ? `Paid chat · ${info.pricePerMessage ?? "?"} credits a message` : info?.source === "listing" ? `Ad: ${info.listingTitle ?? ""}` : m.lastActive}
            </span>
          </span>
        </button>
        <div className="relative ml-auto flex items-center gap-1">
          <button
            type="button"
            onClick={() => {
              send(m.id, { kind: "photo-request", request: "pending" });
              toast({ tone: "info", title: "Request sent", body: `${m.name} chooses whether to share private photos.` });
            }}
            aria-label="Ask to share private photos"
            title="Ask to share private photos"
            className="rounded-full p-2.5 text-royal-200 hover:bg-royal-500/15"
          >
            <ImageLock size={20} />
          </button>
          <button type="button" onClick={() => setMenu((o) => !o)} aria-label="Chat options" aria-expanded={menu} className="rounded-full p-2.5 text-cream-300 hover:bg-white/5">
            <span className="flex gap-0.5">
              {[0, 1, 2].map((i) => (
                <span key={i} className="h-1 w-1 rounded-full bg-current" />
              ))}
            </span>
          </button>
          {menu && (
            <div className="absolute right-0 top-full z-20 mt-2 w-52 border border-white/10 bg-plum-900/95 backdrop-blur-xl animate-[toast-in_0.3s_both] rounded-2xl p-1.5 shadow-2xl">
              <button type="button" onClick={() => { setMenu(false); setProfile(true); }} className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-sm text-cream-100 hover:bg-white/5">
                <Users size={16} /> View profile
              </button>
              <button type="button" onClick={() => { setMenu(false); toast({ tone: "info", title: `Notifications muted for ${m.name}` }); }} className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-sm text-cream-100 hover:bg-white/5">
                <X size={16} /> Mute
              </button>
              <button type="button" onClick={() => { setMenu(false); setReporting(true); }} className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-sm text-heart-400 hover:bg-heart-500/10">
                <Flag size={16} /> Report
              </button>
              <button
                type="button"
                onClick={() => {
                  setMenu(false);
                  block(m.id);
                  toast({ tone: "info", title: `${m.name} is blocked`, body: "They can no longer see your shared photos." });
                  onBack();
                }}
                className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-sm text-heart-400 hover:bg-heart-500/10"
              >
                <Ban size={16} /> Block
              </button>
            </div>
          )}
        </div>
      </header>

      {/* Messages */}
      <div ref={scroller} className="min-h-0 flex-1 space-y-3 overflow-y-auto overscroll-contain px-3 py-5 sm:px-6">
        {info?.source === "host" && (
          <div className="mx-auto flex max-w-md items-start gap-2.5 rounded-2xl border border-emerald-400/30 bg-emerald-400/[0.07] p-3 text-xs leading-relaxed text-cream-200">
            <Coins size={16} className="mt-px shrink-0 text-emerald-300" />
            <span>
              {info.payer ? (
                <>
                  <strong>Paid chat.</strong> Each message you send costs {info.pricePerMessage} credits ({session?.credits ?? 0} left). Messages that aren&apos;t answered within 48 hours are refunded.
                  Sexual content and payments outside Sorevya aren&apos;t allowed.{" "}
                  <Link href="/app/wallet" className="font-semibold text-emerald-300 hover:underline">Wallet</Link>
                </>
              ) : (
                <>
                  <strong>You&apos;re hosting this chat.</strong> You earn when you reply. Keep it friendly; sexual content and off-app payments are blocked.
                </>
              )}
            </span>
          </div>
        )}
        <div className="mx-auto flex max-w-md items-start gap-2.5 rounded-2xl border border-gold-300/20 bg-gold-300/[0.05] p-3 text-xs leading-relaxed text-cream-300">
          <ShieldCheck size={16} className="mt-px shrink-0 text-gold-300" />
          <span>
            Keep chats on Sorevya until you&apos;re comfortable. Meeting up? Pick somewhere public and tell a friend.{" "}
            <Link href="/safety#meeting-safely" className="font-semibold text-gold-300 hover:underline">Safety tips</Link>
          </span>
        </div>
        {msgs.map((msg, i) => (
          <Bubble key={msg.id} msg={msg} m={m} index={i} onView={() => setViewer(msg)} />
        ))}
        {typing[m.id] && (
          <div className="flex items-end gap-2">
            <MemberAvatar m={m} size={28} />
            <div className="flex gap-1 rounded-2xl rounded-bl-md bg-plum-800 px-4 py-3">
              {[0, 1, 2].map((i) => (
                <span key={i} className="h-2 w-2 rounded-full bg-cream-300 animate-[typing-dot_1.2s_ease-in-out_infinite]" style={{ animationDelay: `${i * 0.15}s` }} />
              ))}
            </div>
          </div>
        )}
      </div>

      {/* AI tray */}
      {ai && <AiTray lastTheirs={lastTheirs} credits={aiCredits} spend={spendAiCredit} onPick={(s) => { setText(s); input.current?.focus(); }} onClose={() => setAi(false)} />}

      {/* Pushy warning */}
      {warn && (
        <div className="mx-3 mb-2 flex animate-fade-up flex-wrap items-center gap-3 rounded-2xl border border-gold-300/40 bg-gold-300/10 p-3 text-sm text-cream-100 sm:mx-6">
          <AlertTriangle size={18} className="shrink-0 text-gold-300" />
          <span className="flex-1">This might come across as pushy. Let them set the pace, especially with photos.</span>
          <button type="button" onClick={() => setWarn(false)} className="font-semibold text-gold-300">Edit</button>
          <button type="button" onClick={() => doSend(true)} className="text-cream-500 hover:text-cream-100">Send anyway</button>
        </div>
      )}

      {/* Composer */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          doSend();
        }}
        className="flex items-end gap-2 border-t border-white/[0.06] p-3 sm:px-5"
      >
        <button
          type="button"
          onClick={() => setAi((a) => !a)}
          aria-label="Sorevya AI suggestions"
          aria-pressed={ai}
          className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-full transition-all ${ai ? "bg-gradient-royal text-cream-50 shadow-[0_0_20px_rgba(192,38,211,0.6)]" : "bg-royal-500/15 text-royal-200 hover:bg-royal-500/25"}`}
        >
          <Sparkles size={19} />
        </button>
        <button
          type="button"
          onClick={() => (canSharePrivate ? file.current?.click() : toast({ tone: "info", title: "Private photos need verification", body: "Both of you must pass the age check before sharing private photos." }))}
          aria-label="Share a private photo"
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-white/5 text-cream-300 hover:text-cream-50"
        >
          <PlusSquare size={19} />
        </button>
        <input
          ref={file}
          type="file"
          accept="image/*"
          className="sr-only"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) sharePhoto(f);
            e.target.value = "";
          }}
        />
        <textarea
          ref={input}
          rows={1}
          value={text}
          onChange={(e) => {
            setText(e.target.value);
            if (e.target.value) sendTyping(m.id);
            if (warn) setWarn(false);
          }}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey) {
              e.preventDefault();
              doSend();
            }
          }}
          placeholder={`Message ${m.name}…`}
          aria-label={`Message ${m.name}`}
          className="max-h-36 min-h-11 flex-1 resize-none rounded-3xl border border-white/10 bg-plum-950/70 px-4 py-2.5 text-[15px] leading-relaxed text-cream-50 outline-none placeholder:text-cream-500 focus:border-gold-300/60"
        />
        <button
          type="submit"
          disabled={!text.trim()}
          aria-label="Send"
          className="bg-gradient-gold flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-plum-950 transition-all enabled:hover:scale-105 enabled:active:scale-90 disabled:opacity-40"
        >
          <Send size={18} />
        </button>
      </form>

      <PhotoViewer msg={viewer} m={m} onClose={() => { if (viewer) updateMessage(m.id, viewer.id, { photo: { ...viewer.photo!, state: "viewed" } }); setViewer(null); }} onReport={() => { setViewer(null); setReporting(true); }} />
      <ReportDialog m={m} open={reporting} onClose={() => setReporting(false)} context="message" />
      <ProfileSheet m={profile ? m : null} onClose={() => setProfile(false)} />
    </div>
  );
}

function Ticks({ status }: { status?: Message["status"] }) {
  if (!status) return null;
  const read = status === "read";
  return (
    <span className={`inline-flex ${read ? "text-plum-950" : "text-plum-950/50"}`} aria-label={status}>
      <Check size={13} />
      {status !== "sent" && <Check size={13} className="-ml-2" />}
    </span>
  );
}

function Bubble({ msg, m, index, onView }: { msg: Message; m: Member; index: number; onView: () => void }) {
  const { updateMessage, send } = useAppData();
  const mine = msg.from === "me";
  const anim = "animate-[flip-in_0.45s_cubic-bezier(0.2,0.8,0.2,1)_both]";
  const style = { "--fx": mine ? "24px" : "-24px", animationDelay: `${Math.min(index, 6) * 40}ms` } as CSSProperties;

  if (msg.kind === "system")
    return (
      <p className="py-2 text-center">
        <span className="rounded-full bg-white/5 px-3 py-1 text-xs text-cream-300">{msg.text}</span>
      </p>
    );

  if (msg.kind === "photo-request") {
    if (mine)
      return (
        <div className={`ml-auto max-w-[80%] rounded-2xl border border-royal-300/30 bg-royal-600/15 p-3 text-sm text-cream-100 sm:max-w-sm ${anim}`} style={style}>
          <span className="flex items-center gap-2"><ImageLock size={16} className="text-royal-200" /> You asked to share private photos</span>
          <span className="mt-1 block text-xs text-cream-500">Waiting for {m.name} · {msg.at}</span>
        </div>
      );
    return (
      <div className={`max-w-[85%] rounded-3xl border border-royal-300/35 bg-gradient-to-br from-royal-600/25 to-plum-900 p-4 sm:max-w-sm ${anim}`} style={style}>
        <p className="flex items-center gap-2 font-semibold text-cream-50">
          <ImageLock size={18} className="text-royal-200" /> Private photos
        </p>
        <p className="mt-1.5 text-sm text-cream-300">{m.name} would like to share private photos with you. Only accept if you&apos;re comfortable.</p>
        {msg.request === "pending" ? (
          <div className="mt-3 grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => {
                updateMessage(m.id, msg.id, { request: "accepted" });
                // Their photo arrives after acceptance (mock)
                setTimeout(() => send(m.id, { kind: "system", text: `${m.name} can now share private photos with you` }), 300);
              }}
              className="bg-gradient-gold rounded-full py-2 text-sm font-bold text-plum-950"
            >
              Accept
            </button>
            <button type="button" onClick={() => updateMessage(m.id, msg.id, { request: "declined" })} className="rounded-full border border-white/15 py-2 text-sm font-semibold text-cream-300">
              Decline
            </button>
          </div>
        ) : (
          <p className={`mt-3 flex items-center gap-1.5 text-xs font-semibold ${msg.request === "accepted" ? "text-emerald-300" : "text-cream-500"}`}>
            {msg.request === "accepted" ? <><Check size={14} /> Accepted. You can stop this any time by blocking.</> : "Declined"}
          </p>
        )}
      </div>
    );
  }

  if (msg.kind === "photo") {
    const p = msg.photo!;
    return (
      <div className={`${mine ? "ml-auto" : ""} w-52 ${anim}`} style={style}>
        <button
          type="button"
          disabled={mine || p.state !== "ready"}
          onClick={onView}
          className="group relative block aspect-[3/4] w-full overflow-hidden rounded-3xl border border-white/10"
        >
          <MemberArt seed={p.seed} blur />
          <span className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-plum-950/40 text-center">
            {p.state === "scanning" ? (
              <>
                <span className="h-7 w-7 animate-spin rounded-full border-2 border-gold-300 border-r-transparent" />
                <span className="text-xs font-semibold text-cream-50">Safety scan…</span>
              </>
            ) : (
              <>
                <span className="flex h-12 w-12 items-center justify-center rounded-full bg-plum-950/70 text-gold-300 transition-transform group-hover:scale-110 group-enabled:animate-pulse">
                  <Lock size={20} />
                </span>
                <span className="px-3 text-xs font-semibold text-cream-50">
                  {mine ? "Sent privately" : p.state === "viewed" ? "Viewed" : "Tap to view"}
                </span>
              </>
            )}
          </span>
        </button>
        <p className={`mt-1 px-1 text-[10.5px] text-cream-500 ${mine ? "text-right" : ""}`}>
          Private · expires in {p.expiresIn} · {msg.at}
        </p>
      </div>
    );
  }

  return (
    <div className={`flex items-end gap-2 ${mine ? "justify-end" : ""} ${anim}`} style={style}>
      <div
        className={`max-w-[78%] rounded-3xl px-4 py-2.5 text-[15px] leading-relaxed sm:max-w-md ${
          mine ? "bg-gradient-to-br from-gold-200 via-gold-300 to-gold-500 rounded-br-md text-plum-950" : "rounded-bl-md bg-plum-800 text-cream-50"
        }`}
      >
        <p className="whitespace-pre-wrap break-words">{msg.text}</p>
        <p className={`mt-0.5 flex items-center justify-end gap-1 text-[10.5px] ${mine ? "text-plum-950/60" : "text-cream-500"}`}>
          {!!msg.credits && (
            <span className="mr-1 rounded-full bg-plum-950/15 px-1.5 font-semibold">
              {msg.credits} cr · {msg.settled === "held" ? "waiting for a reply" : msg.settled === "refunded" ? "refunded" : "paid"}
            </span>
          )}
          {msg.at.replace(/^(Today|Yesterday|Mon|Sun) /, "")} {mine && <Ticks status={msg.status} />}
        </p>
      </div>
    </div>
  );
}

function AiTray({ lastTheirs, credits, spend, onPick, onClose }: { lastTheirs: string; credits: number; spend: () => boolean; onPick: (s: string) => void; onClose: () => void }) {
  const [tone, setTone] = useState<Tone>("Playful");
  const [items, setItems] = useState<string[] | null>(null);
  const [busy, setBusy] = useState(false);

  const gen = useCallback(
    async (t: Tone) => {
      if (!spend()) return setItems([]);
      setBusy(true);
      setItems(null);
      try {
        setItems(await replies(lastTheirs, t));
      } catch {
        setItems([]);
      } finally {
        setBusy(false);
      }
    },
    [lastTheirs, spend],
  );

  useEffect(() => {
    gen(tone);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div className="mx-3 mb-2 animate-fade-up rounded-3xl border border-royal-300/30 bg-gradient-to-br from-royal-600/25 to-plum-900 p-4 sm:mx-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-royal-200">
          <Sparkles size={14} className={busy ? "animate-spin" : ""} /> Sorevya AI
          <span className="ml-1 rounded-full bg-plum-950/60 px-2 py-0.5 text-[10px] normal-case tracking-normal text-cream-300">
            {credits}/{AI_DAILY_FREE} left today
          </span>
        </p>
        <div className="flex items-center gap-1">
          {tones.map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => {
                setTone(t);
                gen(t);
              }}
              className={`rounded-full px-2.5 py-1 text-[11px] font-semibold transition-all ${tone === t ? "bg-gold-300 text-plum-950" : "bg-white/5 text-cream-300 hover:bg-white/10"}`}
            >
              {t}
            </button>
          ))}
          <button type="button" onClick={onClose} aria-label="Close suggestions" className="ml-1 rounded-full p-1 text-cream-500 hover:text-cream-50">
            <X size={16} />
          </button>
        </div>
      </div>
      <div className="mt-3 space-y-2">
        {items === null &&
          [0, 1, 2].map((i) => <div key={i} className="h-10 animate-pulse rounded-xl bg-plum-950/50" style={{ animationDelay: `${i * 120}ms` }} />)}
        {items?.length === 0 && (
          <p className="rounded-xl bg-plum-950/50 p-3 text-sm text-cream-300">
            You&apos;ve used today&apos;s free suggestions.{" "}
            <Link href="/membership" className="font-semibold text-gold-300 hover:underline">Go Premium</Link> for unlimited Sorevya AI.
          </p>
        )}
        {items?.map((s, i) => (
          <button
            key={s}
            type="button"
            onClick={() => onPick(s)}
            className="block w-full animate-fade-up rounded-xl border border-white/5 bg-plum-950/60 px-3.5 py-2.5 text-left text-sm text-cream-100 transition-all hover:-translate-y-0.5 hover:border-gold-300/40"
            style={{ animationDelay: `${i * 110}ms` }}
          >
            {s}
          </button>
        ))}
      </div>
    </div>
  );
}

function PhotoViewer({ msg, m, onClose, onReport }: { msg: Message | null; m: Member; onClose: () => void; onReport: () => void }) {
  const [left, setLeft] = useState(10);
  useEffect(() => {
    if (!msg) return;
    setLeft(10);
    const id = setInterval(() => setLeft((s) => (s > 0 ? s - 1 : 0)), 1000);
    return () => clearInterval(id);
  }, [msg]);
  useEffect(() => {
    if (msg && left === 0) onClose();
  }, [left, msg, onClose]);

  return (
    <Modal open={!!msg} onClose={onClose} title={`Private photo from ${m.name}`} size="sm">
      {msg && (
        <div>
          <div className="relative aspect-[3/4] select-none overflow-hidden rounded-3xl" onContextMenu={(e) => e.preventDefault()}>
            <MemberArt seed={msg.photo!.seed} />
            {/* Watermark */}
            <div aria-hidden="true" className="pointer-events-none absolute inset-0 flex rotate-[-24deg] scale-150 flex-wrap content-center gap-x-10 gap-y-8 opacity-[0.13]">
              {Array.from({ length: 24 }).map((_, i) => (
                <span key={i} className="font-display text-sm font-bold tracking-widest text-cream-50">SOREVYA · PRIVATE</span>
              ))}
            </div>
            <div className="absolute inset-x-3 top-3 h-1 overflow-hidden rounded-full bg-white/20">
              <div className="h-full bg-gold-300 transition-[width] duration-1000 ease-linear" style={{ width: `${left * 10}%` }} />
            </div>
          </div>
          <p className="mt-4 text-xs leading-relaxed text-cream-500">
            Shared privately by {m.name}. Screenshots can&apos;t be blocked on every device, so please respect their privacy. Sharing someone&apos;s image without consent is against the law.
          </p>
          <button type="button" onClick={onReport} className="mt-4 flex w-full items-center justify-center gap-2 rounded-full border border-heart-500/40 py-3 text-sm font-semibold text-heart-400 hover:bg-heart-500/10">
            <Flag size={16} /> Report this image
          </button>
        </div>
      )}
    </Modal>
  );
}
