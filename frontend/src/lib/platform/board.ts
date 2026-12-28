/** The Board: Services and Casual connections, each with Seeking / Offering. */
import { api, DEMO, HttpError, mediaUrl } from "../api/client";
import { memberById } from "../mock/data";
import { photoForSeed } from "../photos";
import { isPremium, readSession } from "../auth/session";
import { demoId, demoStore, saveDemo, wait, type DemoListing } from "./demo";
import { demoModerate } from "./moderation";

export type Area = "services" | "casual";
export type Mode = "seeking" | "offering";

export const CATEGORIES: Record<Area, string[]> = {
  services: ["Photography", "Fitness & wellbeing", "Beauty & grooming", "Events & DJ", "Lessons & tutoring", "Home & repairs", "Creative & design", "Tech help", "Other"],
  casual: ["Coffee & drinks", "Activity partner", "Nights out", "Events & gigs", "Travel buddy", "Chat & friendship", "Dating", "Other"],
};

export type Listing = {
  id: string;
  area: Area;
  mode: Mode;
  category: string;
  title: string;
  body: string;
  city: string | null;
  priceText: string | null;
  mediaId: string | null;
  status: "live" | "review" | "rejected" | "removed" | "expired";
  createdAt: string;
  sponsored: boolean;
  mine: boolean;
  replies: number;
  author: { id: string; name: string; age: number; verified: boolean; photoUrl: string | null };
};

export type ListingInput = { area: Area; mode: Mode; category: string; title: string; body: string; city?: string | null; priceText?: string | null };

type ApiListing = Omit<Listing, "author"> & { author: { id: string; name: string; age: number; verified: boolean; photoId: string | null } };
const fromApi = (l: ApiListing): Listing => ({ ...l, author: { ...l.author, photoUrl: l.author.photoId ? mediaUrl(l.author.photoId) : null } });

function fromDemo(l: DemoListing): Listing {
  const me = readSession();
  const m = l.authorId === "me" ? null : memberById(l.authorId);
  return {
    ...l,
    mediaId: null,
    mine: l.authorId === "me",
    author: m
      ? { id: m.id, name: m.name, age: m.age, verified: m.verified, photoUrl: photoForSeed(m.art[0]) }
      : { id: "me", name: me?.displayName ?? "You", age: 0, verified: true, photoUrl: null },
  };
}

export async function listBoard(q: { area: Area; mode?: Mode; category?: string; q?: string }): Promise<Listing[]> {
  if (!DEMO) return (await api<{ listings: ApiListing[] }>("/api/board", { query: q })).listings.map(fromApi);
  await wait(350);
  const term = q.q?.toLowerCase().trim();
  return demoStore()
    .listings.filter((l) => l.status === "live" && l.area === q.area && (!q.mode || l.mode === q.mode) && (!q.category || l.category === q.category))
    .filter((l) => !term || `${l.title} ${l.body} ${l.city ?? ""}`.toLowerCase().includes(term))
    .sort((a, b) => Number(b.sponsored) - Number(a.sponsored) || Date.parse(b.createdAt) - Date.parse(a.createdAt))
    .map(fromDemo);
}

export async function myListings(): Promise<{ listings: Listing[]; limit: number }> {
  if (!DEMO) {
    const r = await api<{ listings: ApiListing[]; limit: number }>("/api/board/mine");
    return { listings: r.listings.map(fromApi), limit: r.limit };
  }
  await wait(200);
  return { listings: demoStore().listings.filter((l) => l.authorId === "me" && l.status !== "removed").map(fromDemo), limit: isPremium(readSession()) ? 10 : 2 };
}

/** Post an ad. Sorevya AI checks it: clean → live, borderline → waits for a moderator, selling sex / scams → refused. */
export async function postListing(input: ListingInput): Promise<{ id: string; status: string; message: string }> {
  if (!DEMO) return api("/api/board", { body: input });
  await wait(700);
  if (!CATEGORIES[input.area].includes(input.category)) throw new HttpError("Choose a category from the list.", 400, "category");
  if (input.area === "casual" && input.priceText) throw new HttpError("Casual connection ads can't have a price.", 400, "no_price");
  const mine = demoStore().listings.filter((l) => l.authorId === "me" && (l.status === "live" || l.status === "review"));
  const limit = isPremium(readSession()) ? 10 : 2;
  if (mine.length >= limit) throw new HttpError(`Free members can have ${limit} ads at once. Go Premium for up to 10.`, 400, "ad_limit");
  const v = demoModerate(`${input.title}\n${input.body}\n${input.priceText ?? ""}`, "listing");
  const id = demoId();
  const status = v.action === "flag" ? "review" : "live";
  saveDemo((s) =>
    s.listings.unshift({ id, ...input, city: input.city ?? null, priceText: input.priceText ?? null, authorId: "me", status, sponsored: false, createdAt: new Date().toISOString(), replies: 0 }),
  );
  return { id, status, message: status === "review" ? "Thanks! A moderator will check your ad shortly before it goes live." : "Your ad is live." };
}

export async function removeListing(id: string) {
  if (!DEMO) return api(`/api/board/${id}`, { method: "DELETE" });
  await wait(300);
  saveDemo((s) => {
    const l = s.listings.find((x) => x.id === id);
    if (l) l.status = "removed";
  });
}

/** Reply to an ad: opens a chat with the advertiser. */
export async function replyToListing(id: string, body: string): Promise<{ matchId: string }> {
  if (!DEMO) return api(`/api/board/${id}/reply`, { body: { body } });
  await wait(500);
  demoModerate(body, "message");
  const l = demoStore().listings.find((x) => x.id === id);
  if (!l) throw new HttpError("This ad isn't available", 404, "not_found");
  saveDemo(() => (l.replies += 1));
  return { matchId: `listing-${id}` };
}
