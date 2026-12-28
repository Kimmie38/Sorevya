"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { HttpError, timeAgo } from "@/lib/api/client";
import { useSession } from "@/lib/auth/useSession";
import { memberById, type Member } from "@/lib/mock/data";
import { CATEGORIES, listBoard, myListings, postListing, removeListing, replyToListing, type Area, type Listing, type Mode } from "@/lib/platform/board";
import { gbp, PRODUCTS } from "@/lib/platform/payments";
import { BadgeCheck, Briefcase, Flag, Heart, MapPin, Megaphone, MessageCircle, Plus, Rocket, Search, ShieldCheck, Trash } from "../icons";
import { Modal } from "../ui/Modal";
import { useToast } from "../ui/Toast";
import { useAppData } from "./AppData";
import { useCheckout } from "./Checkout";
import { ExploreTabs, PageTitle } from "./Explore";

const FIELD =
  "w-full rounded-2xl border border-white/10 bg-plum-950/60 text-sm text-cream-50 placeholder:text-cream-500/70 transition-colors focus:border-gold-300/60 focus:outline-none";

/**
 * The Board: two areas (Services, Casual connections). In each, members switch between Seeking and Offering
 * to browse ads, and post their own. Replies open a chat with the advertiser (same country only).
 */
export function Board() {
  const params = useSearchParams();
  const toast = useToast();
  const [area, setArea] = useState<Area>(params?.get("area") === "casual" ? "casual" : "services");
  const [mode, setMode] = useState<Mode | "all">("all");
  const [category, setCategory] = useState<string | null>(null);
  const [q, setQ] = useState("");
  const [list, setList] = useState<Listing[] | null>(null);
  const [mine, setMine] = useState<{ listings: Listing[]; limit: number } | null>(null);
  const [posting, setPosting] = useState(false);
  const [open, setOpen] = useState<Listing | null>(null);
  const [tab, setTab] = useState<"browse" | "mine">("browse");
  const pay = useCheckout(() => loadMine());

  const load = useCallback(() => {
    setList(null);
    listBoard({ area, mode: mode === "all" ? undefined : mode, category: category ?? undefined, q: q.trim() || undefined })
      .then(setList)
      .catch((e) => {
        setList([]);
        toast({ tone: "error", title: e instanceof HttpError ? e.message : "Couldn't load the Board." });
      });
  }, [area, mode, category, q, toast]);
  const loadMine = useCallback(() => myListings().then(setMine, () => setMine({ listings: [], limit: 2 })), []);

  useEffect(() => {
    const t = setTimeout(load, q ? 350 : 0);
    return () => clearTimeout(t);
  }, [load, q]);
  useEffect(() => void loadMine(), [loadMine]);
  useEffect(() => {
    // Back from Stripe / the test checkout
    const id = params?.get("test_checkout");
    if (id) pay.open(id, "listing_7d");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div>
      <ExploreTabs />
      <PageTitle
        eyebrow="The Board"
        title={area === "services" ? "Services" : "Casual connections"}
        body="Advertise what you offer or what you're looking for. Every ad is checked by Sorevya AI; selling sex or escorting is never allowed."
        aside={
          <button type="button" onClick={() => setPosting(true)} className="bg-gradient-gold btn-shine flex h-12 shrink-0 items-center justify-center gap-2 rounded-full px-6 font-bold text-plum-950">
            <Plus size={18} /> Post an ad
          </button>
        }
      />

      {/* Area + Seeking/Offering switch */}
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
        <div className="flex rounded-full border border-white/10 bg-plum-900/70 p-1">
          {(
            [
              ["services", "Services", Briefcase],
              ["casual", "Casual connections", Heart],
            ] as const
          ).map(([k, label, Icon]) => (
            <button
              key={k}
              type="button"
              aria-pressed={area === k}
              onClick={() => {
                setArea(k);
                setCategory(null);
              }}
              className={`flex flex-1 items-center justify-center gap-2 rounded-full px-4 py-2.5 text-sm font-semibold transition-all lg:flex-none ${area === k ? "bg-gradient-gold text-plum-950" : "text-cream-300 hover:text-cream-50"}`}
            >
              <Icon size={16} /> {label}
            </button>
          ))}
        </div>
        <div className="flex rounded-full border border-white/10 bg-plum-900/70 p-1">
          {(
            [
              ["all", "All"],
              ["seeking", "Seeking"],
              ["offering", "Offering"],
            ] as const
          ).map(([k, label]) => (
            <button
              key={k}
              type="button"
              aria-pressed={mode === k}
              onClick={() => setMode(k)}
              className={`flex-1 rounded-full px-4 py-2.5 text-sm font-semibold transition-all lg:flex-none ${mode === k ? "bg-royal-500 text-cream-50" : "text-cream-300 hover:text-cream-50"}`}
            >
              {label}
            </button>
          ))}
        </div>
        <label className="relative lg:ml-auto lg:w-72">
          <Search size={16} className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-cream-500" />
          <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search ads" aria-label="Search ads" className={`${FIELD} h-11 rounded-full pl-10 pr-4`} />
        </label>
      </div>

      <div className="-mx-4 mt-4 flex gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:none] sm:mx-0 sm:px-0">
        {[null, ...CATEGORIES[area]].map((c) => (
          <button
            key={c ?? "all"}
            type="button"
            aria-pressed={category === c}
            onClick={() => setCategory(c)}
            className={`shrink-0 rounded-full border px-3.5 py-1.5 text-xs font-semibold transition-all ${category === c ? "border-gold-300 bg-gold-300/15 text-gold-200" : "border-white/10 text-cream-300 hover:border-white/25"}`}
          >
            {c ?? "All categories"}
          </button>
        ))}
      </div>

      <div className="mt-6 flex gap-5 border-b border-white/[0.06] text-sm font-semibold">
        {(
          [
            ["browse", "Browse"],
            ["mine", `My ads${mine?.listings.length ? ` (${mine.listings.length})` : ""}`],
          ] as const
        ).map(([k, label]) => (
          <button key={k} type="button" onClick={() => setTab(k)} className={`-mb-px border-b-2 pb-3 ${tab === k ? "border-gold-300 text-cream-50" : "border-transparent text-cream-500 hover:text-cream-200"}`}>
            {label}
          </button>
        ))}
      </div>

      {tab === "browse" ? (
        list === null ? (
          <div className="mt-5 grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {Array.from({ length: 6 }).map((_, i) => (
              <div key={i} className="h-48 animate-pulse rounded-[1.75rem] bg-plum-900" />
            ))}
          </div>
        ) : list.length ? (
          <div className="mt-5 grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {list.map((l, i) => (
              <ListingCard key={l.id} l={l} index={i} onOpen={() => setOpen(l)} />
            ))}
          </div>
        ) : (
          <Empty onPost={() => setPosting(true)} />
        )
      ) : (
        <MyAds mine={mine} onRemoved={loadMine} onSponsor={(l) => pay.buy("listing_7d", l.id)} busy={!!pay.busy} />
      )}

      <PostAd
        open={posting}
        area={area}
        onClose={() => setPosting(false)}
        onPosted={() => {
          setPosting(false);
          setTab("mine");
          loadMine();
          load();
        }}
      />
      <ListingSheet l={open} onClose={() => setOpen(null)} />
      {pay.modal}
    </div>
  );
}

function ListingCard({ l, index, onOpen }: { l: Listing; index: number; onOpen: () => void }) {
  return (
    <button
      type="button"
      onClick={onOpen}
      className={`group flex animate-fade-up flex-col rounded-[1.75rem] border p-5 text-left transition-all hover:-translate-y-1 ${
        l.sponsored ? "border-gold-300/45 bg-gradient-to-br from-gold-300/[0.09] to-plum-900" : "border-white/[0.07] bg-plum-900/70 hover:border-white/20"
      }`}
      style={{ animationDelay: `${Math.min(index, 9) * 50}ms` }}
    >
      <span className="flex flex-wrap items-center gap-1.5">
        <span className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wide ${l.mode === "offering" ? "bg-emerald-400/15 text-emerald-300" : "bg-royal-500/25 text-royal-200"}`}>
          {l.mode === "offering" ? "Offering" : "Seeking"}
        </span>
        <span className="rounded-full bg-white/5 px-2.5 py-0.5 text-[11px] text-cream-300">{l.category}</span>
        {l.sponsored && <span className="ml-auto rounded-full bg-gold-300 px-2 py-0.5 text-[10px] font-bold uppercase text-plum-950">Sponsored</span>}
      </span>
      <h3 className="mt-3 font-display text-lg font-semibold leading-snug text-cream-50">{l.title}</h3>
      <p className="mt-1.5 line-clamp-3 text-sm leading-relaxed text-cream-300">{l.body}</p>
      <span className="mt-auto flex items-center gap-2.5 pt-4">
        <Avatar url={l.author.photoUrl} name={l.author.name} />
        <span className="min-w-0 flex-1 text-xs">
          <span className="flex items-center gap-1 font-semibold text-cream-100">
            {l.author.name} {l.author.verified && <BadgeCheck size={13} className="text-gold-300" />}
          </span>
          <span className="flex items-center gap-1 text-cream-500">
            {l.city && (
              <>
                <MapPin size={11} /> {l.city} ·
              </>
            )}{" "}
            {timeAgo(l.createdAt)}
          </span>
        </span>
        {l.priceText && <span className="shrink-0 rounded-full bg-gold-300/10 px-2.5 py-1 text-xs font-bold text-gold-200">{l.priceText}</span>}
      </span>
    </button>
  );
}

function Avatar({ url, name }: { url: string | null; name: string }) {
  return url ? (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={url} alt="" className="h-9 w-9 shrink-0 rounded-full object-cover" />
  ) : (
    <span className="bg-gradient-gold flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-sm font-bold text-plum-950">{name.charAt(0)}</span>
  );
}

function Empty({ onPost }: { onPost: () => void }) {
  return (
    <div className="mt-6 flex flex-col items-center rounded-[2rem] border border-dashed border-white/10 px-6 py-14 text-center">
      <Megaphone size={30} className="text-gold-300" />
      <h2 className="mt-4 font-display text-2xl font-semibold text-cream-50">No ads here yet</h2>
      <p className="mt-2 max-w-sm text-sm text-cream-300">Be the first in your area. It takes a minute.</p>
      <button type="button" onClick={onPost} className="bg-gradient-gold mt-5 rounded-full px-6 py-3 text-sm font-bold text-plum-950">
        Post an ad
      </button>
    </div>
  );
}

function ListingSheet({ l, onClose }: { l: Listing | null; onClose: () => void }) {
  const toast = useToast();
  const router = useRouter();
  const { openChat, memberById: liveMember } = useAppData();
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => setText(l ? `Hi ${l.author.name}! I saw your ad "${l.title}". ` : ""), [l]);
  if (!l) return null;

  const reply = async () => {
    if (!text.trim()) return;
    setBusy(true);
    try {
      const r = await replyToListing(l.id, text.trim());
      const m: Member =
        liveMember(l.author.id) ??
        memberById(l.author.id) ??
        ({
          id: l.author.id,
          name: l.author.name,
          age: l.author.age,
          area: "",
          city: l.city ?? "",
          miles: 0,
          verified: l.author.verified,
          online: false,
          lastActive: "",
          bio: "",
          interests: [],
          lookingFor: [],
          prompts: [],
          art: [l.author.name.length % 24],
          privateCount: 0,
        } as Member);
      openChat(m, { source: "listing", listingTitle: l.title }, { matchId: r.matchId, firstMessage: text.trim() });
      toast({ tone: "success", title: "Message sent", body: `Your chat with ${l.author.name} is in Messages.` });
      onClose();
      router.push(`/app/messages?c=${m.id}`);
    } catch (e) {
      toast({ tone: "error", title: e instanceof HttpError ? e.message : "Couldn't send. Try again." });
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal open={!!l} onClose={onClose} title={l.title} size="md">
      <div className="px-5 pb-6 sm:px-6">
        <span className="flex flex-wrap gap-1.5">
          <span className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold uppercase ${l.mode === "offering" ? "bg-emerald-400/15 text-emerald-300" : "bg-royal-500/25 text-royal-200"}`}>{l.mode}</span>
          <span className="rounded-full bg-white/5 px-2.5 py-0.5 text-[11px] text-cream-300">{l.category}</span>
          {l.sponsored && <span className="rounded-full bg-gold-300 px-2 py-0.5 text-[10px] font-bold uppercase text-plum-950">Sponsored</span>}
        </span>
        <h2 className="mt-3 font-display text-2xl font-semibold text-cream-50 sm:hidden">{l.title}</h2>
        <p className="mt-3 whitespace-pre-wrap text-[15px] leading-relaxed text-cream-100">{l.body}</p>
        <p className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-sm text-cream-300">
          {l.priceText && <span className="font-bold text-gold-200">{l.priceText}</span>}
          {l.city && (
            <span className="flex items-center gap-1">
              <MapPin size={13} /> {l.city}
            </span>
          )}
          <span>{timeAgo(l.createdAt)}</span>
        </p>
        <div className="mt-5 flex items-center gap-3 rounded-2xl border border-white/[0.07] bg-plum-950/50 p-3">
          <Avatar url={l.author.photoUrl} name={l.author.name} />
          <span className="text-sm">
            <span className="flex items-center gap-1 font-semibold text-cream-50">
              {l.author.name}
              {l.author.age ? `, ${l.author.age}` : ""} {l.author.verified && <BadgeCheck size={14} className="text-gold-300" />}
            </span>
            <span className="text-xs text-cream-500">Age-verified member</span>
          </span>
        </div>
        {l.mine ? (
          <p className="mt-5 text-center text-sm text-cream-500">This is your ad.</p>
        ) : (
          <div className="mt-5">
            <textarea value={text} onChange={(e) => setText(e.target.value.slice(0, 1000))} rows={3} className={`${FIELD} block resize-none p-4`} aria-label="Your reply" />
            <button type="button" disabled={busy || !text.trim()} onClick={reply} className="bg-gradient-gold mt-3 flex h-12 w-full items-center justify-center gap-2 rounded-full font-bold text-plum-950 disabled:opacity-60">
              <MessageCircle size={17} /> {busy ? "Sending…" : "Reply privately"}
            </button>
            <p className="mt-3 flex items-start gap-2 text-[11px] leading-relaxed text-cream-500">
              <ShieldCheck size={13} className="mt-px shrink-0 text-gold-300" /> Never pay anyone outside Sorevya or send money in advance. Meet somewhere public.
              <a href={`/safety/report`} className="ml-auto flex shrink-0 items-center gap-1 text-cream-300 hover:text-heart-400">
                <Flag size={12} /> Report
              </a>
            </p>
          </div>
        )}
      </div>
    </Modal>
  );
}

function PostAd({ open, area, onClose, onPosted }: { open: boolean; area: Area; onClose: () => void; onPosted: () => void }) {
  const toast = useToast();
  const session = useSession();
  const [a, setA] = useState<Area>(area);
  const [mode, setMode] = useState<Mode>("offering");
  const [category, setCategory] = useState(CATEGORIES[area][0]);
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [city, setCity] = useState("");
  const [price, setPrice] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (!open) return;
    setA(area);
    setCategory(CATEGORIES[area][0]);
  }, [open, area]);

  const submit = async () => {
    if (title.trim().length < 4 || body.trim().length < 10) return toast({ tone: "error", title: "Add a title (4+ characters) and a description (10+)." });
    setBusy(true);
    try {
      const r = await postListing({ area: a, mode, category, title: title.trim(), body: body.trim(), city: city.trim() || null, priceText: a === "services" ? price.trim() || null : null });
      toast({ tone: r.status === "live" ? "success" : "info", title: r.status === "live" ? "Your ad is live" : "Ad sent for review", body: r.message });
      setTitle("");
      setBody("");
      setPrice("");
      onPosted();
    } catch (e) {
      toast({ tone: "error", title: e instanceof HttpError ? e.message : "Couldn't post. Try again." });
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal open={open} onClose={onClose} title="Post an ad" size="md">
      <div className="space-y-4 px-5 pb-6 sm:px-6">
        <div className="grid grid-cols-2 gap-2">
          {(["services", "casual"] as const).map((k) => (
            <button
              key={k}
              type="button"
              aria-pressed={a === k}
              onClick={() => {
                setA(k);
                setCategory(CATEGORIES[k][0]);
              }}
              className={`rounded-2xl border px-3 py-3 text-sm font-semibold ${a === k ? "border-gold-300 bg-gold-300/10 text-gold-100" : "border-white/10 text-cream-300"}`}
            >
              {k === "services" ? "Services" : "Casual connections"}
            </button>
          ))}
        </div>
        <div className="flex rounded-full border border-white/10 bg-plum-950/50 p-1">
          {(["offering", "seeking"] as const).map((k) => (
            <button key={k} type="button" aria-pressed={mode === k} onClick={() => setMode(k)} className={`flex-1 rounded-full py-2 text-sm font-semibold ${mode === k ? "bg-royal-500 text-cream-50" : "text-cream-300"}`}>
              {k === "offering" ? "I'm offering" : "I'm looking for"}
            </button>
          ))}
        </div>
        <select value={category} onChange={(e) => setCategory(e.target.value)} className={`${FIELD} h-12 px-4 [color-scheme:dark]`} aria-label="Category">
          {CATEGORIES[a].map((c) => (
            <option key={c} className="bg-plum-900">
              {c}
            </option>
          ))}
        </select>
        <input value={title} onChange={(e) => setTitle(e.target.value.slice(0, 80))} placeholder="Title" aria-label="Title" className={`${FIELD} h-12 px-4`} />
        <textarea value={body} onChange={(e) => setBody(e.target.value.slice(0, 1500))} rows={5} placeholder="Describe what you're offering or looking for" aria-label="Description" className={`${FIELD} block resize-none p-4`} />
        <div className="grid gap-3 sm:grid-cols-2">
          <input value={city} onChange={(e) => setCity(e.target.value.slice(0, 60))} placeholder="Town or city (optional)" aria-label="City" className={`${FIELD} h-12 px-4`} />
          {a === "services" && <input value={price} onChange={(e) => setPrice(e.target.value.slice(0, 40))} placeholder="Price, e.g. From £30 (optional)" aria-label="Price" className={`${FIELD} h-12 px-4`} />}
        </div>
        <p className="flex items-start gap-2 rounded-2xl border border-royal-300/25 bg-royal-500/10 p-3 text-xs leading-relaxed text-cream-200">
          <ShieldCheck size={15} className="mt-px shrink-0 text-royal-200" />
          Sorevya AI checks every ad. Ads for sex, escorting or &quot;paid companionship&quot;, scams, asking for payment outside Sorevya, and nude or sexual photos are refused and can
          lead to a ban. {session?.plan === "free" || !session?.plan ? "Free members can run 2 ads at once." : ""}
        </p>
        <button type="button" disabled={busy} onClick={submit} className="bg-gradient-gold flex h-12 w-full items-center justify-center gap-2 rounded-full font-bold text-plum-950 disabled:opacity-60">
          {busy ? <span className="h-5 w-5 animate-spin rounded-full border-2 border-plum-950 border-r-transparent" /> : <Megaphone size={17} />} Post ad
        </button>
      </div>
    </Modal>
  );
}

function MyAds({ mine, onRemoved, onSponsor, busy }: { mine: { listings: Listing[]; limit: number } | null; onRemoved: () => void; onSponsor: (l: Listing) => void; busy: boolean }) {
  const toast = useToast();
  if (!mine) return <div className="mt-5 h-40 animate-pulse rounded-[1.75rem] bg-plum-900" />;
  if (!mine.listings.length) return <p className="mt-8 text-center text-sm text-cream-500">You haven&apos;t posted any ads yet. You can have {mine.limit} at once.</p>;
  return (
    <ul className="mt-5 space-y-3">
      {mine.listings.map((l) => (
        <li key={l.id} className="flex flex-col gap-3 rounded-[1.5rem] border border-white/[0.07] bg-plum-900/70 p-4 sm:flex-row sm:items-center">
          <span className="min-w-0 flex-1">
            <span className="flex flex-wrap items-center gap-1.5 text-[11px]">
              <span className={`rounded-full px-2 py-0.5 font-bold uppercase ${l.status === "live" ? "bg-emerald-400/15 text-emerald-300" : l.status === "review" ? "bg-gold-300/15 text-gold-200" : "bg-heart-500/15 text-heart-400"}`}>
                {l.status === "review" ? "Waiting for review" : l.status}
              </span>
              <span className="text-cream-500">
                {l.area === "services" ? "Services" : "Casual"} · {l.mode} · {l.replies} {l.replies === 1 ? "reply" : "replies"}
              </span>
              {l.sponsored && <span className="rounded-full bg-gold-300 px-2 py-0.5 font-bold uppercase text-plum-950">Sponsored</span>}
            </span>
            <span className="mt-1 block truncate font-semibold text-cream-50">{l.title}</span>
          </span>
          <span className="flex gap-2">
            {l.status === "live" && !l.sponsored && (
              <button type="button" disabled={busy} onClick={() => onSponsor(l)} className="flex items-center gap-1.5 rounded-full border border-gold-300/50 px-3.5 py-2 text-xs font-bold text-gold-200 hover:bg-gold-300/10 disabled:opacity-60">
                <Rocket size={14} /> Sponsor · {gbp(PRODUCTS.listing_7d.pence)}
              </button>
            )}
            <button
              type="button"
              onClick={() =>
                removeListing(l.id).then(
                  () => {
                    toast({ tone: "success", title: "Ad removed" });
                    onRemoved();
                  },
                  () => toast({ tone: "error", title: "Couldn't remove it. Try again." }),
                )
              }
              aria-label="Remove ad"
              className="rounded-full border border-white/10 p-2.5 text-cream-300 hover:text-heart-400"
            >
              <Trash size={15} />
            </button>
          </span>
        </li>
      ))}
    </ul>
  );
}
