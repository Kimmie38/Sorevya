/**
 * Demo store for the new platform features (board, communities, chat hosts, wallet, shared profiles, set-up).
 * Kept in this browser so a demo survives a reload. Live mode never touches it.
 */
import { readSession, writeSession } from "../auth/session";

export type DemoListing = {
  id: string;
  area: "services" | "casual";
  mode: "seeking" | "offering";
  category: string;
  title: string;
  body: string;
  city: string | null;
  priceText: string | null;
  authorId: string; // "me" or a demo member id
  status: "live" | "review" | "rejected" | "removed";
  sponsored: boolean;
  createdAt: string;
  replies: number;
};
export type DemoCommunityMessage = { id: string; senderId: string | null; senderName: string; body: string; createdAt: string };
export type DemoCommunity = {
  id: string;
  name: string;
  description: string;
  topic: string;
  privacy: "public" | "private";
  city: string | null;
  members: { id: string; name: string; role: "owner" | "moderator" | "member" }[];
  myStatus: "member" | "requested" | null;
  myRole: "owner" | "moderator" | "member" | null;
  messages: DemoCommunityMessage[];
  lastRead: string;
  createdAt: string;
};
export type DemoStore = {
  credits: number;
  spendCap: number;
  spent: { day: string; credits: number };
  searches: { day: string; used: number };
  ledger: { delta: number; reason: string; createdAt: string }[];
  payments: { id: string; product: string; amountPence: number; status: string; createdAt: string; refId?: string }[];
  boostUntil: string | null;
  listings: DemoListing[];
  communities: DemoCommunity[];
  host: { enabled: boolean; pricePerMessage: number; headline: string; topics: string[]; payoutsEnabled: boolean } | null;
  earnings: { available: number; held: number; lifetime: number };
  payouts: { id: string; amountPence: number; status: string; createdAt: string }[];
  shared: {
    id: string;
    kind: "couple" | "group";
    name: string;
    description: string;
    members: { id: string; userId: string | null; name: string | null; email: string | null; role: "owner" | "member"; status: "active" | "invited"; verified: boolean }[];
  } | null;
  details: Record<string, unknown>;
  privacy: Record<string, unknown>;
};

const KEY = "sorevya_demo_platform";
const ago = (h: number) => new Date(Date.now() - h * 3600_000).toISOString();
export const today = () => new Date().toLocaleDateString("en-CA", { timeZone: "Europe/London" });
export const demoId = () => Math.random().toString(36).slice(2, 10);

function seed(): DemoStore {
  return {
    credits: 40,
    spendCap: 500,
    spent: { day: today(), credits: 0 },
    searches: { day: today(), used: 0 },
    ledger: [{ delta: 40, reason: "welcome", createdAt: ago(30) }],
    payments: [],
    boostUntil: null,
    listings: [
      { id: "l1", area: "services", mode: "offering", category: "Photography", title: "Relaxed portrait shoots in Shoreditch", body: "Natural-light portraits for dating profiles and socials. An hour around the markets, 20 edited photos. Happy to chat through ideas first.", city: "London", priceText: "From £60", authorId: "m4", status: "live", sponsored: true, createdAt: ago(5), replies: 3 },
      { id: "l2", area: "services", mode: "offering", category: "Fitness & wellbeing", title: "Morning yoga in the park (beginners welcome)", body: "Small, friendly group sessions in Hyde Park on Saturdays at 8am. Bring a mat and good vibes.", city: "Leeds", priceText: "£8 a session", authorId: "m3", status: "live", sponsored: false, createdAt: ago(20), replies: 5 },
      { id: "l3", area: "services", mode: "seeking", category: "Events & DJ", title: "Looking for a DJ for a 40th birthday", body: "Soul, Motown and a bit of 90s house. Saturday night in March, Nottingham city centre. Message me with your style and availability.", city: "Nottingham", priceText: null, authorId: "m12", status: "live", sponsored: false, createdAt: ago(28), replies: 2 },
      { id: "l4", area: "services", mode: "offering", category: "Lessons & tutoring", title: "Salsa basics: two-hour taster", body: "Never danced before? Perfect. I'll get you through the basic steps and a couple of turns so you can enjoy the next social.", city: "Birmingham", priceText: "£15", authorId: "m5", status: "live", sponsored: false, createdAt: ago(50), replies: 7 },
      { id: "l5", area: "casual", mode: "seeking", category: "Events & gigs", title: "Gig buddy for Fontaines D.C.?", body: "Got two tickets for Manchester in April and my friend dropped out. Looking for someone who actually likes the band!", city: "Manchester", priceText: null, authorId: "m2", status: "live", sponsored: false, createdAt: ago(3), replies: 4 },
      { id: "l6", area: "casual", mode: "offering", category: "Coffee & drinks", title: "Sunday coffee and a wander round the market", body: "New to Bristol and up for a relaxed Sunday coffee with whoever fancies it. Strictly good chat, no pressure.", city: "Bristol", priceText: null, authorId: "m1", status: "live", sponsored: false, createdAt: ago(9), replies: 6 },
      { id: "l7", area: "casual", mode: "seeking", category: "Activity partner", title: "Hiking partner for the Pentlands", body: "Planning a few weekend walks before spring. Moderate pace, plenty of snack breaks.", city: "Edinburgh", priceText: null, authorId: "m9", status: "live", sponsored: false, createdAt: ago(40), replies: 1 },
      { id: "l8", area: "casual", mode: "offering", category: "Nights out", title: "Board-game night, couples and singles welcome", body: "We host a monthly games night in Kemptown. Snacks provided, competitive streak optional.", city: "Brighton", priceText: null, authorId: "m6", status: "live", sponsored: false, createdAt: ago(70), replies: 9 },
    ],
    communities: [
      community("c1", "London Foodies", "Supper clubs, street-food crawls and the best new openings. Monthly meet-ups.", "Food & drink", "London", 214, [
        ["m4", "Anyone tried the new Peruvian place on Redchurch Street?", 6],
        ["m1", "Yes! Get the ceviche. Worth the queue.", 5],
        ["m4", "Booking a table for 8 on Friday if people want in 🙌", 2],
      ]),
      community("c2", "Weekend Walkers UK", "Gentle hikes, pub lunches and new friends. Every level welcome.", "Fitness", null, 486, [
        ["m9", "Pentlands loop this Sunday, 10am at Flotterstone.", 20],
        ["m7", "Count me in!", 18],
      ]),
      community("c3", "Couples' Social Club", "For couples who love meeting other couples for dinners, games and days out.", "Couples", "Brighton", 92, [["m6", "Games night is on the 14th. Who's bringing Catan?", 30]]),
      community("c4", "Comedy Night Crew", "We pick a show, grab tickets together and debrief over drinks.", "Nights out", "Leeds", 57, [["m3", "Leeds Comedy Festival line-up just dropped!", 12]]),
    ],
    host: null,
    earnings: { available: 0, held: 0, lifetime: 0 },
    payouts: [],
    shared: null,
    details: {},
    privacy: {},
  };
}

function community(id: string, name: string, description: string, topic: string, city: string | null, size: number, msgs: [string, string, number][]): DemoCommunity {
  const names: Record<string, string> = { m1: "Jordan", m2: "Maya", m3: "Priya", m4: "Leo", m6: "Tom", m7: "Chloe", m9: "Nia" };
  const owner = msgs[0][0];
  return {
    id,
    name,
    description,
    topic,
    privacy: "public",
    city,
    members: [
      { id: owner, name: names[owner] ?? "Member", role: "owner" },
      ...Object.entries(names)
        .filter(([k]) => k !== owner)
        .slice(0, 4)
        .map(([k, v]) => ({ id: k, name: v, role: "member" as const })),
      ...Array.from({ length: Math.max(0, size - 5) }, (_, i) => ({ id: `x${id}${i}`, name: "Member", role: "member" as const })),
    ],
    myStatus: null,
    myRole: null,
    messages: msgs.map(([who, body, h], i) => ({ id: `${id}m${i}`, senderId: who, senderName: names[who] ?? "Member", body, createdAt: ago(h) })),
    lastRead: ago(1000),
    createdAt: ago(24 * 40),
  };
}

let cache: DemoStore | null = null;

export function demoStore(): DemoStore {
  if (cache) return cache;
  try {
    const raw = localStorage.getItem(KEY);
    cache = raw ? { ...seed(), ...(JSON.parse(raw) as DemoStore) } : seed();
  } catch {
    cache = seed();
  }
  if (cache.spent.day !== today()) cache.spent = { day: today(), credits: 0 };
  if (cache.searches.day !== today()) cache.searches = { day: today(), used: 0 };
  return cache;
}

export function saveDemo(mut?: (s: DemoStore) => void) {
  const s = demoStore();
  mut?.(s);
  try {
    localStorage.setItem(KEY, JSON.stringify(s));
  } catch {
    /* storage full: keeps working for this visit */
  }
  // Keep the credit count on the session in step (the header shows it)
  const sess = readSession();
  if (sess && sess.credits !== s.credits) writeSession({ ...sess, credits: s.credits });
  window.dispatchEvent(new Event("sorevya:platform"));
  return s;
}

export const wait = (ms = 450) => new Promise((r) => setTimeout(r, ms + Math.round(Math.random() * 250)));
