"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { DEMO, HttpError } from "@/lib/api/client";
import { useSession } from "@/lib/auth/useSession";
import type { Member } from "@/lib/mock/data";
import { gbp } from "@/lib/platform/payments";
import { demoHosts, getHostMe, saveHost, startHostChat, type HostMe } from "@/lib/platform/hosts";
import { BadgeCheck, Check, Clock, Coins, MessageCircle, ShieldCheck, Wallet } from "../icons";
import { Modal } from "../ui/Modal";
import { useToast } from "../ui/Toast";
import { useAppData } from "./AppData";
import { ExploreTabs, PageTitle } from "./Explore";
import { MemberArt } from "./MemberArt";
import { ProfileSheet } from "./MemberUI";

const FIELD =
  "w-full rounded-2xl border border-white/10 bg-plum-950/60 text-sm text-cream-50 placeholder:text-cream-500/70 transition-colors focus:border-gold-300/60 focus:outline-none";

/**
 * Chat hosts. Members can pay to chat with a host, and anyone eligible can become one and earn.
 * Clearly labelled as paid; sexual content and off-app payment are blocked; unanswered messages are refunded.
 */
export function Hosts() {
  const params = useSearchParams();
  const router = useRouter();
  const toast = useToast();
  const session = useSession();
  const { openChat, loadMembers } = useAppData();
  const [hosts, setHosts] = useState<Member[] | null>(null);
  const [me, setMe] = useState<HostMe | null>(null);
  const [view, setView] = useState<Member | null>(null);
  const [confirm, setConfirm] = useState<Member | null>(null);
  const [editing, setEditing] = useState(false);

  const load = useCallback(async () => {
    setHosts(DEMO ? demoHosts() : await loadMembers("/api/hosts", "hosts").catch(() => []));
    getHostMe().then(setMe, () => {});
  }, [loadMembers]);
  useEffect(() => void load(), [load]);

  // ?chat=id from a profile's "Paid chat" button
  useEffect(() => {
    const id = params?.get("chat");
    if (id && hosts) {
      const h = hosts.find((x) => x.id === id);
      if (h) setConfirm(h);
    }
  }, [params, hosts]);

  const start = async (h: Member) => {
    try {
      const r = await startHostChat(h.id);
      openChat(h, { source: r.free ? "match" : "host", pricePerMessage: h.hostPrice ?? null, payer: true }, { matchId: r.matchId });
      setConfirm(null);
      router.push(`/app/messages?c=${h.id}`);
    } catch (e) {
      toast({ tone: "error", title: e instanceof HttpError ? e.message : "Couldn't open the chat. Try again." });
    }
  };

  return (
    <div>
      <ExploreTabs />
      <PageTitle
        eyebrow="Chat hosts"
        title="Paid chats"
        body="Some members host paid chats: you pay a few credits per message to talk with them. You only pay for messages they answer."
        aside={
          <span className="flex shrink-0 items-center gap-2 rounded-full border border-white/10 bg-plum-900/70 px-4 py-2.5 text-sm font-semibold text-cream-100">
            <Coins size={16} className="text-gold-300" /> {session?.credits ?? 0} credits
          </span>
        }
      />

      <div className="mb-6 grid gap-3 sm:grid-cols-3">
        {[
          { icon: Coins, t: "Pay per message", b: "Credits are held until the host replies." },
          { icon: Clock, t: "Refunded if unanswered", b: "No reply within 48 hours? Credits come back." },
          { icon: ShieldCheck, t: "Safe and on Sorevya", b: "No sexual content, no payments outside the app." },
        ].map((x) => (
          <div key={x.t} className="flex items-start gap-3 rounded-[1.5rem] border border-white/[0.07] bg-plum-900/60 p-4">
            <x.icon size={18} className="mt-0.5 shrink-0 text-gold-300" />
            <span className="text-sm">
              <span className="block font-semibold text-cream-50">{x.t}</span>
              <span className="text-cream-500">{x.b}</span>
            </span>
          </div>
        ))}
      </div>

      {hosts === null ? (
        <div className="grid grid-cols-2 gap-3 sm:gap-5 md:grid-cols-3 xl:grid-cols-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="aspect-[3/4] animate-pulse rounded-[1.75rem] bg-plum-900" />
          ))}
        </div>
      ) : hosts.length ? (
        <div className="grid grid-cols-2 gap-3 sm:gap-5 md:grid-cols-3 xl:grid-cols-4">
          {hosts.map((h, i) => (
            <article key={h.id} className="group relative aspect-[3/4] animate-fade-up overflow-hidden rounded-[1.75rem] border border-emerald-400/25 bg-plum-900" style={{ animationDelay: `${i * 60}ms` }}>
              <button type="button" onClick={() => setView(h)} className="absolute inset-0" aria-label={`View ${h.name}`}>
                <MemberArt seed={h.art[0]} />
                <span className="absolute inset-0 bg-gradient-to-t from-plum-950 via-plum-950/30 to-transparent" />
              </button>
              <span className="absolute left-3 top-3 rounded-full bg-emerald-400 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wide text-plum-950">Paid chat</span>
              <div className="pointer-events-none absolute inset-x-0 bottom-0 p-4">
                <p className="flex items-center gap-1.5 font-display text-xl font-semibold text-cream-50">
                  {h.name}, <span className="font-sans text-lg">{h.age}</span> {h.verified && <BadgeCheck size={17} className="text-gold-300" />}
                </p>
                {h.hostHeadline && <p className="mt-0.5 line-clamp-2 text-xs text-cream-300">{h.hostHeadline}</p>}
                <button
                  type="button"
                  onClick={() => setConfirm(h)}
                  className="pointer-events-auto mt-3 flex h-10 w-full items-center justify-center gap-1.5 rounded-full bg-emerald-400 text-sm font-bold text-plum-950"
                >
                  <MessageCircle size={15} /> {h.hostPrice} credits / msg
                </button>
              </div>
            </article>
          ))}
        </div>
      ) : (
        <p className="py-10 text-center text-sm text-cream-500">No chat hosts in your country yet.</p>
      )}

      <BecomeHost me={me} onEdit={() => setEditing(true)} />
      <HostSettings open={editing} me={me} onClose={() => setEditing(false)} onSaved={() => (setEditing(false), getHostMe().then(setMe))} />
      <ProfileSheet m={view} onClose={() => setView(null)} />

      <Modal open={!!confirm} onClose={() => setConfirm(null)} title="Start a paid chat" size="sm">
        {confirm && (
          <div className="px-5 pb-6 text-center sm:px-6">
            <span className="mx-auto block h-20 w-20 overflow-hidden rounded-full">
              <MemberArt seed={confirm.art[0]} />
            </span>
            <p className="mt-3 font-display text-xl font-semibold text-cream-50">{confirm.name}</p>
            <p className="mt-1 text-sm text-cream-300">
              Each message you send costs <strong className="text-gold-200">{confirm.hostPrice} credits</strong> (about {gbp((confirm.hostPrice ?? 0) * 10)}). You have {session?.credits ?? 0}.
            </p>
            <ul className="mx-auto mt-4 max-w-xs space-y-1.5 text-left text-xs text-cream-300">
              {["Credits are only paid when they reply", "Refunded after 48 hours without a reply", "Daily spending limit in your wallet", "No sexual content or off-app payments"].map((x) => (
                <li key={x} className="flex items-center gap-2">
                  <Check size={13} className="shrink-0 text-emerald-300" /> {x}
                </li>
              ))}
            </ul>
            <button type="button" onClick={() => start(confirm)} className="mt-5 flex h-12 w-full items-center justify-center gap-2 rounded-full bg-emerald-400 font-bold text-plum-950">
              <MessageCircle size={17} /> Open chat
            </button>
            {(session?.credits ?? 0) < (confirm.hostPrice ?? 0) && (
              <button type="button" onClick={() => router.push("/app/wallet#credits")} className="mt-2 h-11 w-full rounded-full border border-white/15 text-sm font-semibold text-cream-100">
                Top up credits first
              </button>
            )}
          </div>
        )}
      </Modal>
    </div>
  );
}

function BecomeHost({ me, onEdit }: { me: HostMe | null; onEdit: () => void }) {
  const router = useRouter();
  if (!me) return null;
  const on = me.host?.enabled;
  return (
    <section className="mt-10 overflow-hidden rounded-[2rem] border border-gold-300/25 bg-gradient-to-br from-gold-300/[0.08] via-plum-900 to-royal-600/15 p-6 sm:p-8">
      <div className="flex flex-col gap-5 md:flex-row md:items-center">
        <div className="flex-1">
          <p className="text-xs font-bold uppercase tracking-[0.2em] text-gold-300">{on ? "You're a chat host" : "Become a chat host"}</p>
          <h2 className="mt-2 font-display text-2xl font-semibold text-cream-50">{on ? `${me.host!.pricePerMessage} credits a message` : "Get paid to chat"}</h2>
          <p className="mt-2 max-w-xl text-sm leading-relaxed text-cream-300">
            Set your price, chat when you like, and earn {me.rules.earnPerCreditPence}p for every credit when you reply (Sorevya keeps {me.rules.commissionPct}%). Earnings are held for{" "}
            {me.rules.holdDays} days before you can withdraw, and every payout is checked to protect against fraud.
          </p>
          {on && (
            <p className="mt-3 text-sm text-cream-100">
              Available {gbp(me.balance.available)} · on hold {gbp(me.balance.held)} · earned {gbp(me.balance.lifetime)}
            </p>
          )}
        </div>
        <div className="flex shrink-0 flex-col gap-2 sm:flex-row md:flex-col">
          <button type="button" onClick={onEdit} disabled={!me.eligible && !on} className="bg-gradient-gold h-12 rounded-full px-6 font-bold text-plum-950 disabled:opacity-50">
            {on ? "Hosting settings" : "Start hosting"}
          </button>
          {on && (
            <button type="button" onClick={() => router.push("/app/wallet#earnings")} className="flex h-12 items-center justify-center gap-2 rounded-full border border-white/15 px-6 font-semibold text-cream-100">
              <Wallet size={16} /> Earnings
            </button>
          )}
          {!me.eligible && !on && <p className="text-xs text-cream-500">Available once your account is {me.rules.minAccountDays} days old.</p>}
        </div>
      </div>
    </section>
  );
}

function HostSettings({ open, me, onClose, onSaved }: { open: boolean; me: HostMe | null; onClose: () => void; onSaved: () => void }) {
  const toast = useToast();
  const [enabled, setEnabled] = useState(true);
  const [price, setPrice] = useState(10);
  const [headline, setHeadline] = useState("");
  const [topics, setTopics] = useState("");
  const [terms, setTerms] = useState(false);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (!open || !me) return;
    setEnabled(me.host?.enabled ?? true);
    setPrice(me.host?.pricePerMessage ?? 10);
    setHeadline(me.host?.headline ?? "");
    setTopics((me.host?.topics ?? []).join(", "));
  }, [open, me]);
  const first = !me?.host;
  const save = async () => {
    setBusy(true);
    try {
      await saveHost({
        enabled,
        pricePerMessage: price,
        headline: headline.trim(),
        topics: topics
          .split(",")
          .map((t) => t.trim())
          .filter(Boolean)
          .slice(0, 6),
        acceptHostTerms: terms,
      });
      toast({ tone: "success", title: enabled ? "You're hosting" : "Hosting paused" });
      onSaved();
    } catch (e) {
      toast({ tone: "error", title: e instanceof HttpError ? e.message : "Couldn't save. Try again." });
    } finally {
      setBusy(false);
    }
  };
  return (
    <Modal open={open} onClose={onClose} title="Hosting settings" size="sm">
      <div className="space-y-4 px-5 pb-6 sm:px-6">
        <label className="flex items-center justify-between rounded-2xl border border-white/10 bg-plum-950/50 px-4 py-3 text-sm font-semibold text-cream-50">
          Taking paid chats
          <input type="checkbox" checked={enabled} onChange={(e) => setEnabled(e.target.checked)} className="h-5 w-5 accent-[#fccc0c]" />
        </label>
        <div>
          <p className="mb-1.5 flex justify-between text-xs font-bold uppercase tracking-wider text-cream-500">
            Price per message <span className="normal-case tracking-normal text-gold-200">{price} credits · you earn {gbp(price * (me?.rules.earnPerCreditPence ?? 7))}</span>
          </p>
          <input type="range" min={2} max={100} value={price} onChange={(e) => setPrice(Number(e.target.value))} className="w-full accent-gold-300" aria-label="Price per message" />
        </div>
        <input value={headline} onChange={(e) => setHeadline(e.target.value.slice(0, 80))} placeholder="Headline, e.g. Film buff and brilliant listener" aria-label="Headline" className={`${FIELD} h-12 px-4`} />
        <input value={topics} onChange={(e) => setTopics(e.target.value)} placeholder="Topics, comma separated (e.g. Films, Football)" aria-label="Topics" className={`${FIELD} h-12 px-4`} />
        {first && (
          <label className="flex items-start gap-3 rounded-2xl border border-royal-300/25 bg-royal-500/10 p-3 text-xs leading-relaxed text-cream-200">
            <input type="checkbox" checked={terms} onChange={(e) => setTerms(e.target.checked)} className="mt-0.5 h-4 w-4 shrink-0 accent-[#fccc0c]" />
            I agree to the chat host rules: conversation only, no sexual content or images, never ask anyone to pay me outside Sorevya, and reply honestly. I understand earnings are held
            for {me?.rules.holdDays ?? 7} days, payouts are checked, and breaking the rules ends hosting.
          </label>
        )}
        <button type="button" disabled={busy || (first && !terms)} onClick={save} className="bg-gradient-gold flex h-12 w-full items-center justify-center rounded-full font-bold text-plum-950 disabled:opacity-50">
          {busy ? "Saving…" : "Save"}
        </button>
      </div>
    </Modal>
  );
}
