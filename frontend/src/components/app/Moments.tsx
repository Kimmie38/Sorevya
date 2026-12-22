"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { useSession } from "@/lib/auth/useSession";
import type { Member } from "@/lib/mock/data";
import type { Audience, Post } from "@/lib/mock/posts";
import { BadgeCheck, Camera, Check, EyeOff, Flag, Globe, Heart, Lock, MapPin, MessageCircle, ScanCheck, Send, Trash, Users } from "../icons";
import { Modal } from "../ui/Modal";
import { useToast } from "../ui/Toast";
import { useAppData } from "./AppData";
import { Avatar } from "./AppShell";
import { MemberAvatar, ReportDialog } from "./MemberUI";
import { MomentArt, scenes, type Scene } from "./MomentArt";

/* ------------------------------------------------------------------ */
/*  Photo                                                              */
/* ------------------------------------------------------------------ */

export function MomentPhoto({ post, locked = false, className = "" }: { post: Post; locked?: boolean; className?: string }) {
  return (
    <div className={`relative overflow-hidden bg-plum-900 ${className}`}>
      {post.url && !locked ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={post.url} alt={post.caption || "Moment"} className="absolute inset-0 h-full w-full object-cover" />
      ) : (
        <div className="absolute inset-0">
          <MomentArt scene={post.scene ?? "sunset"} blur={locked} />
        </div>
      )}
      {locked && (
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-1 bg-plum-950/40 text-center">
          <Lock size={18} className="text-gold-200" />
          <span className="px-2 text-[10px] font-bold uppercase tracking-wider text-cream-100">Matches only</span>
        </div>
      )}
    </div>
  );
}

function AudienceTag({ audience }: { audience: Audience }) {
  return audience === "everyone" ? (
    <span className="inline-flex items-center gap-1" title="Visible to everyone">
      <Globe size={12} /> Everyone
    </span>
  ) : (
    <span className="inline-flex items-center gap-1 text-royal-200" title="Only your matches can see this">
      <Users size={12} /> Matches
    </span>
  );
}

/* ------------------------------------------------------------------ */
/*  Post card                                                          */
/* ------------------------------------------------------------------ */

export function PostCard({ post, onOpenMember, index = 0 }: { post: Post; onOpenMember?: (m: Member) => void; index?: number }) {
  const session = useSession();
  const toast = useToast();
  const { likedPosts, togglePostLike, addComment, connection, connect, deletePost, profile, memberById, loadComments, live } = useAppData();
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState("");
  const [pop, setPop] = useState(0);
  const [menu, setMenu] = useState(false);
  const [hidden, setHidden] = useState(false);
  const [reporting, setReporting] = useState(false);
  const lastTap = useRef(0);

  const mine = post.by === "me";
  const m = mine ? null : memberById(post.by);
  if ((!mine && !m) || hidden) return null;
  const liked = likedPosts.has(post.id);
  const state = m ? connection(m.id) : "connected";
  const name = mine ? session?.displayName ?? "You" : m!.name;
  const me = profile.photos.find((p) => !p.private && p.url);

  const like = () => {
    if (!liked) setPop((p) => p + 1);
    togglePostLike(post.id);
  };
  const doubleTap = () => {
    const t = Date.now();
    if (t - lastTap.current < 320) {
      if (!liked) like();
      else setPop((p) => p + 1);
    }
    lastTap.current = t;
  };
  const shown = open ? post.comments : post.comments.slice(-1);
  const commentTotal = post.commentCount ?? post.comments.length;
  const openComments = () => {
    setOpen(true);
    if (live && commentTotal > post.comments.length) loadComments(post.id);
  };

  return (
    <article
      className="animate-fade-up overflow-hidden rounded-[1.75rem] border border-white/[0.07] bg-plum-900/70 shadow-[0_30px_60px_-40px_rgba(0,0,0,0.9)]"
      style={{ animationDelay: `${Math.min(index, 6) * 70}ms` }}
    >
      {/* Header */}
      <header className="flex items-center gap-3 p-4">
        <button type="button" onClick={() => m && onOpenMember?.(m)} className="shrink-0" aria-label={`Open ${name}'s profile`}>
          {m ? <MemberAvatar m={m} size={42} /> : <Avatar name={name} size={42} url={me?.url} />}
        </button>
        <div className="min-w-0 flex-1">
          <button type="button" onClick={() => m && onOpenMember?.(m)} className="flex max-w-full items-center gap-1 text-left font-semibold text-cream-50">
            <span className="truncate">{mine ? "You" : `${m!.name}, ${m!.age}`}</span>
            {m?.verified && <BadgeCheck size={15} className="shrink-0 text-gold-300" aria-label="Verified" />}
          </button>
          <p className="flex flex-wrap items-center gap-x-2 text-[11px] text-cream-500">
            {m && (
              <span className="inline-flex items-center gap-1">
                <MapPin size={11} className="text-gold-300" /> {m.city}
              </span>
            )}
            <span>{post.at}</span>
            <AudienceTag audience={post.audience} />
          </p>
        </div>
        <div className="relative">
          <button
            type="button"
            aria-label="Post options"
            aria-expanded={menu}
            onClick={() => setMenu((v) => !v)}
            className="flex h-9 w-9 items-center justify-center rounded-full text-cream-300 hover:bg-white/5"
          >
            <span className="text-lg leading-none">···</span>
          </button>
          {menu && (
            <>
              <button type="button" aria-hidden="true" tabIndex={-1} className="fixed inset-0 z-10 cursor-default" onClick={() => setMenu(false)} />
              <div className="absolute right-0 top-10 z-20 w-48 overflow-hidden rounded-2xl border border-white/10 bg-plum-900/95 p-1.5 shadow-2xl backdrop-blur">
                {mine ? (
                  <button
                    type="button"
                    onClick={() => {
                      deletePost(post.id);
                      toast({ tone: "info", title: "Moment deleted" });
                    }}
                    className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-left text-sm text-heart-400 hover:bg-white/5"
                  >
                    <Trash size={16} /> Delete moment
                  </button>
                ) : (
                  <>
                    <button type="button" onClick={() => setHidden(true)} className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-left text-sm text-cream-100 hover:bg-white/5">
                      <EyeOff size={16} /> Hide this post
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setMenu(false);
                        setReporting(true);
                      }}
                      className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-left text-sm text-heart-400 hover:bg-white/5"
                    >
                      <Flag size={16} /> Report
                    </button>
                  </>
                )}
              </div>
            </>
          )}
        </div>
      </header>

      {/* Photo (double-tap to like) */}
      <div className="relative select-none" onClick={doubleTap}>
        <MomentPhoto post={post} className="aspect-[4/5] sm:aspect-square" />
        {pop > 0 && (
          <span key={pop} aria-hidden="true" className="pointer-events-none absolute inset-0 flex items-center justify-center">
            <Heart size={110} className="animate-[heart-pop_0.9s_ease-out_both] fill-heart-500 text-heart-500 drop-shadow-[0_0_30px_rgba(248,12,35,0.7)]" />
          </span>
        )}
        {post.status === "scanning" && (
          <div className="absolute inset-0 flex items-center justify-center bg-plum-950/60 backdrop-blur-sm">
            <span className="flex items-center gap-2 rounded-full bg-plum-950/80 px-4 py-2 text-sm font-semibold text-gold-200">
              <ScanCheck size={18} className="animate-pulse" /> Safety check…
            </span>
          </div>
        )}
      </div>

      {/* Actions */}
      <div className="flex items-center gap-1 px-3 pt-3">
        <button
          type="button"
          onClick={like}
          aria-pressed={liked}
          className={`flex h-10 items-center gap-1.5 rounded-full px-3 text-sm font-semibold transition-all active:scale-90 ${liked ? "text-heart-400" : "text-cream-100 hover:bg-white/5"}`}
        >
          <Heart size={21} className={liked ? "fill-heart-500 text-heart-500" : ""} /> {post.likes}
          <span className="sr-only">likes</span>
        </button>
        <button type="button" onClick={openComments} className="flex h-10 items-center gap-1.5 rounded-full px-3 text-sm font-semibold text-cream-100 hover:bg-white/5">
          <MessageCircle size={20} /> {commentTotal}
          <span className="sr-only">comments</span>
        </button>
        <span className="flex-1" />
        {m &&
          (state === "connected" ? (
            <Link href={`/app/messages?c=${m.id}`} className="flex h-9 items-center gap-1.5 rounded-full border border-gold-300/40 px-3.5 text-xs font-bold text-gold-200 hover:bg-gold-300/10">
              <MessageCircle size={15} /> Message
            </Link>
          ) : (
            <button
              type="button"
              disabled={state === "sent"}
              onClick={() => {
                connect(m.id);
                toast({ tone: "success", title: state === "incoming" ? `You're connected with ${m.name}` : "Request sent", body: state === "incoming" ? undefined : `We'll tell you when ${m.name} accepts.` });
              }}
              className="bg-gradient-gold flex h-9 items-center gap-1.5 rounded-full px-3.5 text-xs font-bold text-plum-950 disabled:opacity-60"
            >
              {state === "sent" ? (
                <>
                  <Check size={15} /> Requested
                </>
              ) : (
                <>
                  <Users size={15} /> {state === "incoming" ? "Accept" : "Connect"}
                </>
              )}
            </button>
          ))}
      </div>

      {/* Caption + who they are */}
      <div className="px-4 pb-4 pt-1.5">
        {post.caption && (
          <p className="text-[15px] leading-relaxed text-cream-100">
            <span className="mr-1.5 font-semibold text-cream-50">{mine ? "You" : m!.name}</span>
            {post.caption}
          </p>
        )}
        {m && (
          <div className="mt-2.5 flex flex-wrap gap-1.5">
            {m.interests.slice(0, 3).map((t) => (
              <span key={t} className="rounded-full border border-gold-300/20 bg-gold-300/[0.06] px-2.5 py-0.5 text-[11px] text-gold-100">
                {t}
              </span>
            ))}
            <span className="rounded-full border border-royal-300/30 bg-royal-500/10 px-2.5 py-0.5 text-[11px] text-royal-200">Looking for: {m.lookingFor[0]}</span>
          </div>
        )}

        {/* Comments */}
        {commentTotal > 1 && !open && (
          <button type="button" onClick={openComments} className="mt-3 text-xs font-semibold text-cream-500 hover:text-cream-300">
            View all {commentTotal} comments
          </button>
        )}
        {shown.length > 0 && (
          <ul className="mt-2 space-y-1.5">
            {shown.map((c) => {
              const who = c.by === "me" ? "You" : memberById(c.by)?.name ?? "Member";
              return (
                <li key={c.id} className="animate-fade-up text-sm leading-snug text-cream-200">
                  <span className="mr-1.5 font-semibold text-cream-50">{who}</span>
                  {c.text}
                  <span className="ml-2 text-[10px] text-cream-500">{c.at}</span>
                </li>
              );
            })}
          </ul>
        )}
        {open && (
          <form
            className="mt-3 flex items-center gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              const t = draft.trim();
              if (!t) return;
              addComment(post.id, t);
              setDraft("");
            }}
          >
            <input
              autoFocus
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              maxLength={300}
              placeholder="Add a kind comment…"
              aria-label="Add a comment"
              className="h-10 min-w-0 flex-1 rounded-full border border-white/10 bg-plum-950/60 px-4 text-base text-cream-50 placeholder:text-cream-500 focus:border-gold-300/50 focus:outline-none sm:text-sm"
            />
            <button type="submit" disabled={!draft.trim()} aria-label="Post comment" className="bg-gradient-gold flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-plum-950 disabled:opacity-40">
              <Send size={16} />
            </button>
          </form>
        )}
      </div>
      {m && <ReportDialog m={m} open={reporting} onClose={() => setReporting(false)} context="image" />}
    </article>
  );
}

/* ------------------------------------------------------------------ */
/*  Composer                                                           */
/* ------------------------------------------------------------------ */

const sceneLabel: Record<Scene, string> = {
  brunch: "Brunch", coffee: "Coffee", sunset: "Sunset", gig: "Gig", beach: "Beach", city: "City", pizza: "Pizza", hike: "Hike", cocktail: "Drinks", books: "Books", walk: "Walk", karaoke: "Karaoke",
};

export function Composer() {
  const session = useSession();
  const toast = useToast();
  const { addPost, privacy, profile, live } = useAppData();
  const [open, setOpen] = useState(false);
  const [url, setUrl] = useState<string | undefined>();
  const [pickedFile, setPickedFile] = useState<File | undefined>();
  const [scene, setScene] = useState<Scene | undefined>();
  const [caption, setCaption] = useState("");
  const [audience, setAudience] = useState<Audience>(privacy.moments);
  const file = useRef<HTMLInputElement>(null);
  const me = profile.photos.find((p) => !p.private && p.url);

  useEffect(() => {
    if (open) setAudience(privacy.moments);
  }, [open, privacy.moments]);

  const reset = () => {
    setUrl(undefined);
    setPickedFile(undefined);
    setScene(undefined);
    setCaption("");
  };
  const pick = (f?: File) => {
    if (!f) return;
    if (!f.type.startsWith("image/")) return toast({ tone: "error", title: "Please choose a photo" });
    if (f.size > 15 * 1024 * 1024) return toast({ tone: "error", title: "That photo is over 15 MB" });
    setScene(undefined);
    setPickedFile(f);
    setUrl(URL.createObjectURL(f));
  };
  const has = !!url || !!scene;

  return (
    <>
      <section className="rounded-[1.75rem] border border-white/[0.07] bg-plum-900/70 p-4">
        <div className="flex items-center gap-3">
          <Avatar name={session?.displayName ?? "S"} size={42} url={me?.url} />
          <button
            type="button"
            onClick={() => setOpen(true)}
            className="h-11 min-w-0 flex-1 truncate rounded-full border border-white/10 bg-plum-950/60 px-4 text-left text-sm text-cream-500 transition-colors hover:border-gold-300/40"
          >
            Share a moment from your day…
          </button>
          <button
            type="button"
            onClick={() => setOpen(true)}
            aria-label="Add a photo"
            className="bg-gradient-gold flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-plum-950 transition-transform hover:scale-105"
          >
            <Camera size={20} />
          </button>
        </div>
      </section>

      <Modal
        open={open}
        onClose={() => {
          setOpen(false);
          reset();
        }}
        title="Share a moment"
      >
        <div className="space-y-4">
          <input ref={file} type="file" accept="image/*" className="hidden" onChange={(e) => pick(e.target.files?.[0])} />
          {has ? (
            <div className="relative overflow-hidden rounded-2xl">
              <MomentPhoto post={{ id: "draft", by: "me", url, scene, caption, at: "", audience, likes: 0, comments: [] }} className="aspect-square" />
              <button type="button" onClick={reset} className="absolute right-3 top-3 rounded-full bg-plum-950/70 px-3 py-1.5 text-xs font-semibold text-cream-50 backdrop-blur">
                Change
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => file.current?.click()}
              className="flex aspect-[16/10] w-full flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-gold-300/30 bg-gold-300/[0.04] text-cream-200 transition-colors hover:border-gold-300/60"
            >
              <span className="bg-gradient-gold flex h-14 w-14 items-center justify-center rounded-2xl text-plum-950">
                <Camera size={26} />
              </span>
              <span className="font-semibold">Add a photo</span>
              <span className="text-xs text-cream-500">What you&apos;re eating, where you are, your day</span>
            </button>
          )}

          {!has && !live && (
            <div>
              <p className="text-[11px] font-bold uppercase tracking-wider text-cream-500">Or try a sample (demo)</p>
              <div className="mt-2 flex gap-2 overflow-x-auto pb-1 [scrollbar-width:none]">
                {scenes.map((s) => (
                  <button key={s} type="button" onClick={() => setScene(s)} className="w-16 shrink-0 text-center">
                    <span className="block h-16 w-16 overflow-hidden rounded-xl border border-white/10">
                      <MomentArt scene={s} />
                    </span>
                    <span className="mt-1 block text-[10px] text-cream-300">{sceneLabel[s]}</span>
                  </button>
                ))}
              </div>
            </div>
          )}

          <textarea
            value={caption}
            onChange={(e) => setCaption(e.target.value)}
            maxLength={280}
            rows={2}
            placeholder="Say something about it…"
            aria-label="Caption"
            className="w-full resize-none rounded-2xl border border-white/10 bg-plum-950/60 p-3.5 text-base text-cream-50 placeholder:text-cream-500 focus:border-gold-300/50 focus:outline-none sm:text-sm"
          />

          <fieldset>
            <legend className="text-[11px] font-bold uppercase tracking-wider text-cream-500">Who can see this</legend>
            <div className="mt-2 grid grid-cols-2 gap-2">
              {(
                [
                  ["everyone", Globe, "Everyone", "Any verified member"],
                  ["matches", Users, "Matches only", "People you've matched with"],
                ] as const
              ).map(([v, Icon, label, sub]) => (
                <button
                  key={v}
                  type="button"
                  aria-pressed={audience === v}
                  onClick={() => setAudience(v)}
                  className={`flex min-w-0 items-start gap-2 rounded-2xl border p-3 text-left transition-all ${
                    audience === v ? "border-gold-300/60 bg-gold-300/10" : "border-white/10 hover:border-white/20"
                  }`}
                >
                  <Icon size={18} className={audience === v ? "mt-0.5 shrink-0 text-gold-300" : "mt-0.5 shrink-0 text-cream-500"} />
                  <span className="min-w-0">
                    <span className="block text-sm font-semibold text-cream-50">{label}</span>
                    <span className="block text-[11px] leading-snug text-cream-500">{sub}</span>
                  </span>
                </button>
              ))}
            </div>
          </fieldset>

          <p className="flex items-start gap-2 text-[11px] leading-relaxed text-cream-500">
            <ScanCheck size={14} className="mt-0.5 shrink-0 text-gold-300" />
            Every photo gets an automatic safety check before it goes live. No nudity on Moments: use private photos for that, shared only by consent.
          </p>

          <button
            type="button"
            disabled={!has}
            onClick={() => {
              addPost({ url, file: pickedFile, scene, caption: caption.trim(), audience });
              toast({ tone: "success", title: "Moment shared", body: audience === "matches" ? "Only your matches can see it." : "It's live after a quick safety check." });
              setOpen(false);
              setUrl(undefined);
              setPickedFile(undefined);
              setScene(undefined);
              setCaption("");
              window.scrollTo({ top: 0, behavior: "smooth" });
            }}
            className="bg-gradient-gold btn-shine flex h-12 w-full items-center justify-center gap-2 rounded-full font-bold text-plum-950 disabled:opacity-50"
          >
            <Send size={18} /> Share moment
          </button>
        </div>
      </Modal>
    </>
  );
}

/* ------------------------------------------------------------------ */
/*  Profile grid (respects "matches only")                             */
/* ------------------------------------------------------------------ */

export function MomentsGrid({ memberId, name }: { memberId: string; name: string }) {
  const { posts, canSee, loadMemberMoments } = useAppData();
  useEffect(() => loadMemberMoments(memberId), [memberId, loadMemberMoments]);
  const [view, setView] = useState<Post | null>(null);
  const theirs = posts.filter((p) => p.by === memberId);
  if (!theirs.length) return <p className="rounded-2xl border border-white/[0.07] p-4 text-center text-sm text-cream-500">No moments yet.</p>;
  const locked = theirs.filter((p) => !canSee(p)).length;

  if (view)
    return (
      <div className="animate-fade-in">
        <button type="button" onClick={() => setView(null)} className="mb-3 text-sm font-semibold text-gold-300 hover:text-gold-200">
          ← All moments
        </button>
        <PostCard post={view} />
      </div>
    );

  return (
    <div>
      <div className="grid grid-cols-3 gap-1.5">
        {theirs.map((p) => {
          const ok = canSee(p);
          return (
            <button
              key={p.id}
              type="button"
              disabled={!ok}
              onClick={() => setView(p)}
              aria-label={ok ? `Open moment: ${p.caption}` : "Locked: matches only"}
              className="overflow-hidden rounded-xl transition-transform enabled:hover:scale-[1.03] disabled:cursor-not-allowed"
            >
              <MomentPhoto post={p} locked={!ok} className="aspect-square" />
            </button>
          );
        })}
      </div>
      {locked > 0 && (
        <p className="mt-2.5 flex items-center gap-1.5 text-xs text-cream-500">
          <Lock size={12} className="text-gold-300" /> {locked} {locked === 1 ? "moment is" : "moments are"} for {name}&apos;s matches only.
        </p>
      )}
    </div>
  );
}
