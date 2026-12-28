"use client";

import Link from "next/link";
import { useState } from "react";
import { api, DEMO } from "@/lib/api/client";
import type { Member } from "@/lib/mock/data";
import { GENDERS, label, ORIENTATIONS, RELATIONSHIP_STATUSES } from "@/lib/platform/setup";
import { BadgeCheck, Ban, Check, Flag, Heart, ImageLock, MapPin, MessageCircle, Sparkles, Users } from "../icons";
import { Modal } from "../ui/Modal";
import { useToast } from "../ui/Toast";
import { useAppData } from "./AppData";
import { MemberArt } from "./MemberArt";
import { MomentsGrid } from "./Moments";

/** Round portrait with optional online dot. */
export function MemberAvatar({ m, size = 48, ring = false }: { m: Member; size?: number; ring?: boolean }) {
  return (
    <span className="relative inline-block shrink-0" style={{ width: size, height: size }}>
      <span className={`block h-full w-full overflow-hidden rounded-full ${ring ? "ring-2 ring-gold-300/70 ring-offset-2 ring-offset-plum-950" : ""}`}>
        <MemberArt seed={m.art[0]} />
      </span>
      {m.online && <span className="absolute bottom-0 right-0 h-3 w-3 rounded-full border-2 border-plum-950 bg-emerald-400" aria-label="Online" />}
    </span>
  );
}

/** Heart button with a little burst animation. */
export function LikeButton({ id, className = "" }: { id: string; className?: string }) {
  const { liked, toggleLike } = useAppData();
  const [burst, setBurst] = useState(0);
  const on = liked.has(id);
  return (
    <button
      type="button"
      aria-pressed={on}
      aria-label={on ? "Unlike" : "Like"}
      onClick={(e) => {
        e.stopPropagation();
        if (!on) setBurst((b) => b + 1);
        toggleLike(id);
      }}
      className={`relative flex h-11 w-11 items-center justify-center rounded-full backdrop-blur transition-all duration-300 active:scale-90 ${
        on ? "bg-heart-500 text-cream-50 shadow-[0_0_20px_rgba(248,12,35,0.6)]" : "bg-plum-950/60 text-cream-50 hover:bg-plum-950/80"
      } ${className}`}
    >
      <Heart size={20} className={on ? "fill-cream-50" : ""} />
      {burst > 0 && (
        <span key={burst} aria-hidden="true" className="pointer-events-none absolute inset-0 rounded-full border-2 border-heart-400 animate-[heart-burst_0.6s_ease-out_both]" />
      )}
    </button>
  );
}

/** Discover grid card. */
export function MemberCard({ m, onOpen, index = 0 }: { m: Member; onOpen: () => void; index?: number }) {
  return (
    <article
      className="group relative aspect-[3/4] animate-fade-up cursor-pointer overflow-hidden rounded-[1.75rem] border border-white/[0.07] bg-plum-900 shadow-[0_20px_50px_-30px_rgba(0,0,0,0.9)] transition-all duration-500 hover:-translate-y-1.5 hover:border-gold-300/40 hover:shadow-[0_30px_60px_-25px_rgba(156,12,180,0.7)]"
      style={{ animationDelay: `${Math.min(index, 12) * 60}ms` }}
      onClick={onOpen}
    >
      <div className="absolute inset-0 transition-transform duration-700 group-hover:scale-105">
        <MemberArt seed={m.art[0]} />
      </div>
      <div className="absolute inset-0 bg-gradient-to-t from-plum-950 via-plum-950/30 to-transparent" />
      <div className="absolute left-3 right-3 top-3 flex items-start justify-between">
        <span className="flex flex-col items-start gap-1">
          <span className="flex items-center gap-1 rounded-full bg-plum-950/60 px-2.5 py-1 text-[11px] font-semibold text-cream-100 backdrop-blur">
            <MapPin size={12} className="text-gold-300" /> ~{m.miles} mi
          </span>
          {m.sponsored && <span className="rounded-full bg-gold-300 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-plum-950">Sponsored</span>}
          {m.profileType && m.profileType !== "single" && (
            <span className="rounded-full bg-royal-500/80 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-cream-50">{m.profileType}</span>
          )}
          {m.isHost && <span className="rounded-full bg-emerald-500/85 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-plum-950">Paid chat</span>}
        </span>
        <LikeButton id={m.id} className="h-9 w-9" />
      </div>
      <div className="absolute inset-x-0 bottom-0 p-4">
        <div className="flex items-center gap-1.5">
          <h3 className="truncate font-display text-xl font-semibold text-cream-50">
            {m.shared?.name ?? m.name}
            {!m.shared && (
              <>
                , <span className="font-sans text-lg font-medium">{m.age}</span>
              </>
            )}
          </h3>
          {m.verified && <BadgeCheck size={18} className="shrink-0 text-gold-300" aria-label="Verified" />}
        </div>
        <p className="mt-0.5 flex items-center gap-1.5 text-xs text-cream-300">
          {m.online ? <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" /> : null}
          {m.online ? "Online now" : [m.area, m.city].filter(Boolean).join(", ")}
        </p>
        <div className="mt-2.5 flex flex-wrap gap-1 opacity-90 transition-all duration-500 sm:max-h-0 sm:opacity-0 sm:group-hover:max-h-20 sm:group-hover:opacity-100">
          {m.interests.slice(0, 3).map((t) => (
            <span key={t} className="rounded-full bg-white/10 px-2 py-0.5 text-[10px] text-cream-100 backdrop-blur">
              {t}
            </span>
          ))}
        </div>
      </div>
    </article>
  );
}

/** Report reasons → the API's codes (backend/src/routes/safety.ts). */
const REASONS: [string, string][] = [
  ["Fake profile or scam", "fake"],
  ["Under 18", "under_18"],
  ["Threats or violent language", "violence"],
  ["Harassment or hate", "harassment"],
  ["Nudity or sexual content", "explicit_public"],
  ["Selling sex or escorting", "sexual_services"],
  ["Asking for money or payment outside Sorevya", "money"],
  ["Shared my image without consent", "image_abuse"],
  ["Spam or selling", "spam"],
  ["Something else", "other"],
];
const reasons = REASONS.map(([r]) => r);
const URGENT = new Set(["Shared my image without consent", "Under 18", "Threats or violent language"]);

/** Report flow used from profiles, chats and images. */
export function ReportDialog({ m, open, onClose, context = "profile" }: { m: Member; open: boolean; onClose: () => void; context?: "profile" | "message" | "image" }) {
  const toast = useToast();
  const { block } = useAppData();
  const [reason, setReason] = useState<string | null>(null);
  const [alsoBlock, setAlsoBlock] = useState(true);
  const [details, setDetails] = useState("");

  const submit = () => {
    const code = REASONS.find(([r]) => r === reason)?.[1] ?? "other";
    if (!DEMO)
      api("/api/reports", { body: { userId: m.id, kind: context === "message" ? "message" : context === "image" ? "photo" : "profile", reason: code, details, alsoBlock: false } }).catch(() =>
        toast({ tone: "error", title: "Couldn't send the report. Try again." }),
      );
    if (alsoBlock) block(m.id);
    onClose();
    toast({
      tone: "success",
      title: "Report sent",
      body: reason && URGENT.has(reason) ? "This is being treated as urgent. Our team will act quickly." : "Thank you. Our moderators will review it.",
    });
    setReason(null);
    setDetails("");
  };

  return (
    <Modal open={open} onClose={onClose} title={`Report ${m.name}`} size="sm">
      <p className="text-sm text-cream-300">Reports are confidential. {m.name} won&apos;t know who reported them.</p>
      <div className="mt-5 space-y-2" role="radiogroup" aria-label="Reason">
        {reasons.map((r) => (
          <button
            key={r}
            type="button"
            role="radio"
            aria-checked={reason === r}
            onClick={() => setReason(r)}
            className={`flex w-full items-center justify-between rounded-2xl border px-4 py-3 text-left text-sm transition-all ${
              reason === r ? "border-gold-300/70 bg-gold-300/10 text-cream-50" : "border-white/10 text-cream-100 hover:border-white/25"
            }`}
          >
            {r}
            {reason === r && <Check size={16} className="text-gold-300" />}
          </button>
        ))}
      </div>
      {reason && (
        <div className="mt-4 animate-fade-up space-y-4">
          <textarea
            value={details}
            onChange={(e) => setDetails(e.target.value)}
            rows={3}
            placeholder="Anything else we should know? (optional)"
            className="w-full resize-none rounded-2xl border border-white/10 bg-plum-950/60 p-3 text-sm text-cream-50 outline-none placeholder:text-cream-500 focus:border-gold-300/60"
          />
          <label className="flex items-center gap-3 text-sm text-cream-100">
            <input type="checkbox" checked={alsoBlock} onChange={(e) => setAlsoBlock(e.target.checked)} className="h-4 w-4 accent-[#fccc0c]" />
            Also block {m.name}
          </label>
          <button type="button" onClick={submit} className="flex h-12 w-full items-center justify-center gap-2 rounded-full bg-heart-500 font-bold text-cream-50">
            <Flag size={17} /> Send report
          </button>
        </div>
      )}
    </Modal>
  );
}

/** Gender, relationship status, orientation (only if they chose to show it), languages and connection types. */
function MemberDetails({ m }: { m: Member }) {
  const facts = [label(GENDERS, m.gender), label(RELATIONSHIP_STATUSES, m.relationshipStatus), label(ORIENTATIONS, m.orientation)].filter(Boolean);
  const langs = (m.languages ?? []).filter((l) => l !== "English");
  if (!facts.length && !langs.length && !m.connectionTypes?.length) return null;
  return (
    <dl className="mt-4 space-y-1.5 text-sm">
      {facts.length > 0 && <dd className="text-cream-200">{facts.join(" · ")}</dd>}
      {langs.length > 0 && <dd className="text-cream-300">Speaks {["English", ...langs].join(", ")}</dd>}
      {!!m.connectionTypes?.length && <dd className="text-cream-300">Open to: {m.connectionTypes.join(", ").toLowerCase()}</dd>}
    </dl>
  );
}

/** Full member profile in a sheet / dialog. */
export function ProfileSheet({ m, onClose }: { m: Member | null; onClose: () => void }) {
  const toast = useToast();
  const { connection, connect, acceptRequest, block } = useAppData();
  const [photo, setPhoto] = useState(0);
  const [reporting, setReporting] = useState(false);
  if (!m) return null;
  const state = connection(m.id);

  return (
    <>
      <Modal open={!!m && !reporting} onClose={onClose} title={`${m.name}'s profile`} size="lg" hideTitle>
        <div className="grid gap-6 md:grid-cols-[1fr_1.1fr]">
          {/* Photos */}
          <div className="relative aspect-[3/4] overflow-hidden rounded-[1.75rem]">
            <div key={photo} className="absolute inset-0 animate-fade-in">
              <MemberArt seed={m.art[photo]} />
            </div>
            <div className="absolute inset-x-3 top-3 flex gap-1.5">
              {m.art.map((_, i) => (
                <span key={i} className={`h-1 flex-1 rounded-full transition-colors ${i === photo ? "bg-cream-50" : "bg-cream-50/30"}`} />
              ))}
            </div>
            <button type="button" aria-label="Previous photo" onClick={() => setPhoto((p) => Math.max(0, p - 1))} className="absolute inset-y-0 left-0 w-1/3" />
            <button type="button" aria-label="Next photo" onClick={() => setPhoto((p) => Math.min(m.art.length - 1, p + 1))} className="absolute inset-y-0 right-0 w-1/3" />
            <div className="absolute bottom-3 right-3">
              <LikeButton id={m.id} />
            </div>
          </div>

          {/* Details */}
          <div className="flex flex-col">
            <div className="flex items-center gap-2">
              <h2 className="font-display text-3xl font-semibold text-cream-50">
                {m.name}, <span className="font-sans text-2xl font-medium">{m.age}</span>
              </h2>
              {m.verified && <BadgeCheck size={24} className="text-gold-300" aria-label="Verified" />}
            </div>
            <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-cream-300">
              <span className="flex items-center gap-1">
                <MapPin size={14} className="text-gold-300" /> {[m.area, m.city].filter(Boolean).join(", ")} · ~{m.miles} mi
              </span>
              <span className={m.online ? "text-emerald-300" : ""}>{m.lastActive}</span>
            </p>

            {(m.sponsored || m.shared || m.isHost) && (
              <div className="mt-3 flex flex-wrap gap-1.5">
                {m.sponsored && <span className="rounded-full bg-gold-300 px-2.5 py-0.5 text-[11px] font-bold text-plum-950">Sponsored</span>}
                {m.shared && (
                  <span className="rounded-full bg-royal-500/70 px-2.5 py-0.5 text-[11px] font-bold text-cream-50">
                    {m.shared.kind === "couple" ? "Couple" : "Group"}: {m.shared.name}
                  </span>
                )}
                {m.isHost && <span className="rounded-full bg-emerald-500/85 px-2.5 py-0.5 text-[11px] font-bold text-plum-950">Chat host · {m.hostPrice} credits a message</span>}
              </div>
            )}
            {m.shared && (
              <div className="mt-4 rounded-2xl border border-royal-300/25 bg-royal-500/10 p-4 text-sm">
                {m.shared.description && <p className="text-cream-100">{m.shared.description}</p>}
                <p className="mt-1.5 text-xs text-cream-300">
                  Linked members (each verified): {m.shared.members.map((x) => x.name).join(", ")}
                </p>
              </div>
            )}
            <p className="mt-5 text-[15px] leading-relaxed text-cream-100">{m.bio}</p>
            <MemberDetails m={m} />

            <div className="mt-5 space-y-3">
              {m.prompts.map((p) => (
                <div key={p.q} className="rounded-2xl border border-white/[0.07] bg-plum-950/50 p-4">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-gold-300">{p.q}</p>
                  <p className="mt-1 font-display text-lg text-cream-50">{p.a}</p>
                </div>
              ))}
            </div>

            <div className="mt-5 flex flex-wrap gap-1.5">
              {m.interests.map((t) => (
                <span key={t} className="rounded-full border border-gold-300/25 bg-gold-300/[0.07] px-3 py-1 text-xs text-gold-100">
                  {t}
                </span>
              ))}
              {m.lookingFor.map((t) => (
                <span key={t} className="rounded-full border border-royal-300/30 bg-royal-500/10 px-3 py-1 text-xs text-royal-200">
                  {t}
                </span>
              ))}
            </div>

            <div className="mt-6">
              <h3 className="mb-2.5 flex items-center justify-between text-[11px] font-bold uppercase tracking-wider text-gold-300">
                Moments
              </h3>
              <MomentsGrid memberId={m.id} name={m.name} />
            </div>

            {m.privateCount > 0 && (
              <div className="mt-5 flex items-center gap-3 rounded-2xl border border-royal-300/30 bg-royal-600/15 p-4">
                <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-royal-400/25 text-royal-200">
                  <ImageLock size={22} />
                </span>
                <div className="text-sm">
                  <p className="font-semibold text-cream-50">{m.privateCount} private photos</p>
                  <p className="text-xs text-cream-300">{state === "connected" ? "Ask in your chat. They choose whether to share." : "Connect first. Private photos are only shared by consent."}</p>
                </div>
              </div>
            )}

            <div className="mt-6 grid grid-cols-2 gap-3 md:mt-auto md:pt-6">
              {state === "connected" ? (
                <Link href={`/app/messages?c=${m.id}`} className="bg-gradient-gold btn-shine col-span-2 flex h-12 items-center justify-center gap-2 rounded-full font-bold text-plum-950">
                  <MessageCircle size={18} /> Message
                </Link>
              ) : state === "incoming" ? (
                <button
                  type="button"
                  onClick={() => {
                    acceptRequest(m.id);
                    toast({ tone: "success", title: `You're connected with ${m.name}` });
                  }}
                  className="bg-gradient-gold btn-shine col-span-2 flex h-12 items-center justify-center gap-2 rounded-full font-bold text-plum-950"
                >
                  <Check size={18} /> Accept request
                </button>
              ) : (
                <button
                  type="button"
                  disabled={state === "sent"}
                  onClick={() => {
                    connect(m.id);
                    toast({ tone: "success", title: "Request sent", body: `We'll let you know when ${m.name} accepts.` });
                  }}
                  className="bg-gradient-gold btn-shine col-span-2 flex h-12 items-center justify-center gap-2 rounded-full font-bold text-plum-950 disabled:opacity-60"
                >
                  {state === "sent" ? (
                    <>
                      <Check size={18} /> Request sent
                    </>
                  ) : (
                    <>
                      <Users size={18} /> Connect
                    </>
                  )}
                </button>
              )}
              {m.isHost && state !== "connected" && (
                <Link
                  href={`/app/hosts?chat=${m.id}`}
                  className="col-span-2 flex h-11 items-center justify-center gap-2 rounded-full border border-emerald-400/50 text-sm font-semibold text-emerald-200 hover:bg-emerald-400/10"
                >
                  <MessageCircle size={16} /> Paid chat · {m.hostPrice} credits a message
                </Link>
              )}
              <Link href={`/app/ai?tool=openers&m=${m.id}`} className="flex h-11 items-center justify-center gap-2 rounded-full border border-royal-300/40 text-sm font-semibold text-royal-200 hover:bg-royal-500/10">
                <Sparkles size={16} /> AI opener
              </Link>
              <div className="flex gap-2">
                <button type="button" onClick={() => setReporting(true)} className="flex h-11 flex-1 items-center justify-center gap-1.5 rounded-full border border-white/10 text-sm text-cream-300 hover:text-heart-400" aria-label={`Report ${m.name}`}>
                  <Flag size={16} /> Report
                </button>
                <button
                  type="button"
                  onClick={() => {
                    block(m.id);
                    onClose();
                    toast({ tone: "info", title: `${m.name} is blocked`, body: "They can't see you or contact you. Undo in Privacy settings." });
                  }}
                  aria-label={`Block ${m.name}`}
                  className="flex h-11 w-11 items-center justify-center rounded-full border border-white/10 text-cream-300 hover:text-heart-400"
                >
                  <Ban size={16} />
                </button>
              </div>
            </div>
          </div>
        </div>
      </Modal>
      <ReportDialog
        m={m}
        open={reporting}
        onClose={() => {
          setReporting(false);
          onClose();
        }}
      />
    </>
  );
}
