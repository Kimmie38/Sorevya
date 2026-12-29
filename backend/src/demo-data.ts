/**
 * Made-up members and a year of activity for a LOCAL database, so the site and the admin area have something to show.
 *   npm run demo:add     fills the database (all members use the password DemoPass123!)
 *   npm run demo:clear   removes every trace of it again and leaves real accounts alone
 * Everything belongs to accounts ending in @demo.sorevya.test, which is how it's found again.
 * The rows are the same ones the app would have written, so every chart adds up. Never runs against a live site.
 */
import { randomUUID } from "node:crypto";
import sharp from "sharp";
import { config } from "./config.js";
import { exec, many, one, pool, tx, type Db } from "./db.js";
import { areaOf, NOT_BY_MEMBER, type Kind } from "./lib/activity.js";
import { hashPassword } from "./lib/crypto.js";
import { deleteFile, putFile } from "./lib/media.js";
import { hostShare, PRODUCTS, type ProductId } from "./lib/payments.js";
import { deleteReview, storeForReview } from "./lib/vault.js";

const DOMAIN = "@demo.sorevya.test";
const MEMBERS = 240;
const DAYS = 390;
const HOUR = 3600_000;
const DAY = 24 * HOUR;
const NOW = Date.now();

// ---------------------------------------------------------------- repeatable randomness
let seed = 20261229;
const rnd = () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
const int = (a: number, b: number) => a + Math.floor(rnd() * (b - a + 1));
const chance = (p: number) => rnd() < p;
const pick = <T>(l: readonly T[]) => l[Math.floor(rnd() * l.length)];
const some = <T>(l: readonly T[], n: number) => {
  const c = [...l];
  return Array.from({ length: Math.min(n, c.length) }, () => c.splice(Math.floor(rnd() * c.length), 1)[0]);
};
const weighted = <T>(l: readonly (readonly [T, number])[]) => {
  let r = rnd() * l.reduce((s, [, w]) => s + w, 0);
  for (const [v, w] of l) if ((r -= w) < 0) return v;
  return l[0][0];
};
const iso = (t: number) => new Date(t).toISOString();

// ---------------------------------------------------------------- words
const NAMES = "Jordan Maya Aisha Priya Kai Sam Ellie Leo Zara Ollie Nia Theo Chidi Ngozi Tunde Amara Femi Zainab Emeka Kemi Ada Sade Ifeoma Bola Yemi Kwame Ama Kofi Esi Liam Niamh Sean Aoife Conor Ciara Grace Tom Jess Ben Holly Jack Chloe Harry Sophie Daniel Emma Ryan Lucy Callum Megan Adam Hannah Josh Katie Lewis Amy Nathan Laura Marcus Naomi Andre Simone Tariq Layla Omar Yasmin Imran Sana Raj Anika Arjun Meera Dev Kavya Wei Mei Hana Kenji Mateo Lucia Diego Elena Marco Giulia Pierre Camille Lukas Anna Piotr Ola Ion Alina Alex Robin Charlie Frankie Rowan Morgan Riley Ash Quinn Blake".split(" ");
const PLACES: Record<string, [city: string, area: string, lat: number, lng: number][]> = {
  GB: [["London", "Shoreditch", 51.53, -0.08], ["London", "Brixton", 51.46, -0.12], ["Manchester", "Northern Quarter", 53.48, -2.24], ["Birmingham", "Jewellery Quarter", 52.49, -1.91], ["Bristol", "Clifton", 51.46, -2.62], ["Leeds", "Hyde Park", 53.81, -1.57], ["Liverpool", "Baltic Triangle", 53.39, -2.98], ["Edinburgh", "Leith", 55.97, -3.17], ["Cardiff", "Roath", 51.49, -3.16], ["Nottingham", "Hockley", 52.95, -1.14]],
  NG: [["Lagos", "Lekki", 6.45, 3.47], ["Lagos", "Yaba", 6.51, 3.38], ["Abuja", "Wuse", 9.08, 7.47], ["Ibadan", "Bodija", 7.42, 3.91]],
  IE: [["Dublin", "Smithfield", 53.35, -6.28], ["Cork", "Shandon", 51.9, -8.47]],
  GH: [["Accra", "Osu", 5.56, -0.18]],
  US: [["New York", "Brooklyn", 40.68, -73.94], ["Atlanta", "Midtown", 33.78, -84.38]],
  CA: [["Toronto", "Leslieville", 43.66, -79.33]],
};
const COUNTRIES = [["GB", 60], ["NG", 21], ["IE", 7], ["US", 5], ["GH", 4], ["CA", 3]] as const;
const INTERESTS = ["Live music", "Sunday roasts", "Festivals", "Travel", "Cocktails", "Art & galleries", "Karaoke", "Brunch", "Book clubs", "Dancing", "Comedy", "Hiking", "Foodie", "Coffee", "Gaming", "Wellness & spa", "Beaches"];
const LOOKING = ["Dating", "Friendship", "Socials & events", "Casual connections"];
const CONNECTIONS = ["Friendship", "Dating", "Romantic relationship", "Social networking", "Couple connections"];
const CHAT = ["Hey! How's your week going?", "That gig looked brilliant, who was playing?", "I'm a big fan of a Sunday roast too", "Ha, you're not wrong", "What are you up to this weekend?", "Coffee or cocktails?", "I've been meaning to go there for ages", "That sounds lovely", "Tell me more!", "Same here, honestly", "Have you been to the new place in town?", "Free on Thursday?", "Good luck with the interview!", "I nearly missed this, sorry!", "You choose the place, I'll bring the jokes", "Best comedy night I've been to", "Morning! Coffee first, then words", "Sounds like a plan"];
const CAPTIONS = ["Sunset after a long week", "First coffee of the day", "Found a new favourite spot", "Weekend walk done", "Live music never misses", "Trying out a new recipe", "Good company, good food", "Tiny win today", "Rain or shine", "Back to the sea"];
const COMMENTS = ["Love this!", "Where is this?", "Looks amazing", "Need to go here", "Great shot", "Save me a seat next time", "So jealous", "Perfect evening"];
const ADS: [area: "services" | "casual", mode: "seeking" | "offering", category: string, title: string, body: string, price: string | null][] = [
  ["services", "offering", "Photography", "Relaxed portrait photos outdoors", "One hour in a park near you, ten edited pictures. Great for profile photos.", "£60 a session"],
  ["services", "offering", "Fitness & wellbeing", "Personal training, first session free", "Qualified trainer. Strength, mobility and beginners very welcome.", "£30 an hour"],
  ["services", "offering", "Lessons & tutoring", "Guitar lessons for beginners", "Start with three chords and a song you love. Evenings and weekends.", "£25 a lesson"],
  ["services", "seeking", "Home & repairs", "Someone to put up shelves", "Four shelves in the living room, I have the tools and the biscuits.", "Up to £50"],
  ["services", "offering", "Events & DJ", "DJ for birthdays and small venues", "Afrobeats, house and soul. Own equipment and a very large playlist.", "From £150"],
  ["services", "seeking", "Tech help", "Help setting up a small website", "Just a few pages for my bakery. Happy to chat about ideas first.", null],
  ["services", "offering", "Creative & design", "Logo and flyer design", "Friendly designer for small businesses. Two rounds of changes included.", "From £80"],
  ["casual", "seeking", "Activity partner", "Climbing partner, indoor wall", "I go twice a week and would love company. All levels welcome.", null],
  ["casual", "seeking", "Events & gigs", "Gig buddy wanted", "Spare ticket for next month and nobody to sing along with.", null],
  ["casual", "offering", "Coffee & drinks", "Coffee and a wander on Saturday", "New to the area and keen to meet people over good coffee.", null],
  ["casual", "seeking", "Travel buddy", "Weekend by the sea", "Looking for someone to split a train and a bag of chips with.", null],
  ["casual", "seeking", "Nights out", "Quiz team needs a music expert", "We always lose the music round. Thursdays, friendly bunch.", null],
  ["casual", "offering", "Chat & friendship", "Book swap and a chat", "I have too many novels. Bring one, take one, stay for a brew.", null],
];
const GROUPS: [name: string, topic: string, country: string, description: string][] = [
  ["Weekend Walkers", "Fitness", "GB", "Gentle hikes and good food afterwards."], ["Lagos Foodies", "Food & drink", "NG", "Suya spots, supper clubs and strong opinions."],
  ["Couples' Social Club", "Couples", "GB", "Couples meeting couples for games and dinners."], ["Vinyl & Vibes", "Music", "GB", "What are you listening to?"],
  ["Page Turners", "Books & film", "GB", "One book a month, no guilt if you don't finish."], ["Abuja After Work", "Nights out", "NG", "Friday plans start here."],
  ["Solo Travellers", "Travel", "GB", "Tips, stories and travel buddies."], ["Cosy Gamers", "Gaming", "GB", "Low-stress games and good chat."],
  ["Rainbow Socials", "LGBTQ+", "GB", "Friendly meet-ups for everyone."], ["Dublin Newcomers", "Local", "IE", "New in town? Start here."],
  ["Calm Corner", "Wellbeing", "GB", "Small kind habits, shared."], ["Sunday Roast Society", "Food & drink", "GB", "Reviews, recipes and gravy debates."],
];

// ---------------------------------------------------------------- rows
type Row = Record<string, unknown>;
type Member = { id: string; name: string; email: string; dob: string; country: string; joined: number; ready: number; left: number; keen: number; last: number; credits: number; type: string; city: string };
const rows: Record<string, Row[]> = {};
const add = (table: string, row: Row) => (rows[table] ??= []).push(row);
const files: { key: string; image: () => Promise<Buffer> }[] = [];
const people = new Map<string, Member>();

function event(kind: Kind, at: number, who: Member | null, detail: Row = {}) {
  if (at > NOW) return;
  const country = who?.country ?? (detail.country as string | undefined) ?? null;
  add("activity_events", { at: iso(at), area: areaOf(kind), kind, user_id: who?.id ?? null, country, detail: who ? detail : { ...detail, demo: true } });
  if (who && !NOT_BY_MEMBER.includes(kind)) who.last = Math.max(who.last, at);
}

/** People are mostly around in the evening, a bit at lunch, and later at weekends. */
const HOURS = [2, 1, 0.5, 0.3, 0.3, 0.5, 1.5, 3, 4, 3.5, 3.5, 4, 6, 5.5, 4, 4, 5, 7, 10, 13, 15, 15, 11, 6].map((w, h) => [h, w] as const);
const startOfDay = (t: number) => Math.floor(t / DAY) * DAY;
function timeOn(day: number, after = 0) {
  for (let i = 0; i < 12; i++) {
    const t = day + weighted(HOURS) * HOUR + rnd() * HOUR;
    if (t > after && t < NOW - 60_000) return t;
  }
  return null;
}

// ---------------------------------------------------------------- pictures: plain colours and an initial, no real people
const COLOURS = [["#6d28d9", "#f59e0b"], ["#be185d", "#f97316"], ["#1d4ed8", "#a21caf"], ["#0f766e", "#7c3aed"], ["#9d174d", "#4c1d95"], ["#b45309", "#7f1d1d"]];
const art = (text: string, w: number, h: number, turn: number, size = 300) => {
  const [a, b] = COLOURS[turn % COLOURS.length];
  return Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient></defs>
     <rect width="100%" height="100%" fill="url(#g)"/><circle cx="${w * 0.8}" cy="${h * 0.2}" r="${w * 0.35}" fill="#fff" opacity=".08"/><circle cx="${w * 0.15}" cy="${h * 0.85}" r="${w * 0.45}" fill="#000" opacity=".12"/>
     <text x="50%" y="50%" dy=".35em" text-anchor="middle" font-family="Georgia,serif" font-size="${size}" fill="#fff" opacity=".9">${text}</text></svg>`,
  );
};
function photo(owner: Member, kind: "profile" | "private" | "moment" | "listing", at: number, status = "live") {
  const id = randomUUID();
  const key = `${kind}/${id}.webp`;
  const svg = art(kind === "moment" ? "" : owner.name[0], 600, 750, int(0, 99));
  files.push({ key, image: () => sharp(svg).webp({ quality: 70 }).toBuffer() });
  add("media", { id, owner_id: owner.id, kind, storage_key: key, mime: "image/webp", width: 600, height: 750, status, position: 0, created_at: iso(at) });
  return id;
}

// ---------------------------------------------------------------- the simulation
async function build() {
  const hash = await hashPassword("DemoPass123!");
  const first = startOfDay(NOW) - DAYS * DAY;
  const all: Member[] = [];
  const profile = new Map<string, Row>();
  const users = new Map<string, Row>();

  // --- members: more join as time goes on
  const joins = Array.from({ length: MEMBERS }, () => first + Math.pow(rnd(), 0.6) * (DAYS - 0.2) * DAY).sort((a, b) => a - b);
  joins.forEach((t, i) => {
    const joined = timeOn(startOfDay(t)) ?? t;
    const country = weighted(COUNTRIES);
    const [city, area, lat, lng] = pick(PLACES[country]);
    const name = NAMES[i % NAMES.length];
    const m: Member = { id: randomUUID(), name, email: `${name.toLowerCase()}${i >= NAMES.length ? Math.floor(i / NAMES.length) + 1 : ""}${DOMAIN}`, dob: iso(NOW - (weighted([[int(19, 24), 24], [int(25, 34), 42], [int(35, 44), 20], [int(45, 54), 10], [int(55, 66), 4]]) * 365.25 + int(10, 350)) * DAY).slice(0, 10), country, joined, ready: Infinity, left: chance(0.45) ? joined + Math.pow(rnd(), 2) * 200 * DAY : Infinity, keen: 0.1 + rnd() * 0.5, last: joined, credits: 0, type: "single", city };
    all.push(m);
    people.set(m.id, m);
    event("account.joined", joined, m, { country });
    const user: Row = { id: m.id, email: m.email, password_hash: hash, first_name: name, display_name: name, dob: m.dob, role: "member", status: "active", plan: "free", failed_logins: 0, country, signup_country: country, marketing_opt_in: chance(0.3), terms_accepted_at: iso(joined), privacy_accepted_at: iso(joined), guidelines_accepted_at: iso(joined), account_type: "single", strikes: 0, spend_cap_credits: 500, created_at: iso(joined), email_verified_at: null, age_verified_at: null, age_method: null, onboarded_at: null, premium_until: null };
    users.set(m.id, user);
    const p: Row = { user_id: m.id, bio: "", interests: some(INTERESTS, int(3, 6)), looking_for: some(LOOKING, int(1, 2)), prompts: [], area, city, lat, lng, updated_at: iso(joined), gender: weighted([["woman", 46], ["man", 46], ["non_binary", 5], ["prefer_not", 3]]), relationship_status: weighted([["single", 70], ["in_relationship", 12], ["divorced", 8], ["prefer_not", 10]]), languages: ["English"], show_orientation: false, interested_in: ["singles"], age_min: 18, age_max: 99, max_km: 100, connection_types: some(CONNECTIONS, int(1, 3)), relationship_prefs: [] };
    profile.set(m.id, p);
    add("privacy", { user_id: m.id, location: "area", show_online: true, read_receipts: true, who_can_message: "verified", incognito: false, moments_audience: "everyone", reviewed_at: iso(joined), profile_visibility: "members", show_in_search: true, notify_email: false, notify_inapp: true, notify_push: true, push_previews: false });

    // Every step loses a few people
    let at = joined + int(1, 12) * 60_000;
    if (!chance(0.95) || at > NOW) return;
    user.email_verified_at = iso(at);
    event("account.email_verified", at, m);
    at += int(1, 30) * 60_000;
    if (!chance(0.95) || at > NOW - 10 * 60_000) return;
    event("account.age_started", at, m);
    at += int(2, 8) * 60_000;
    const check = { user_id: m.id, provider: "inhouse", method: "id_document", document_kind: pick(["passport", "driving_licence", "national_id"]), document_country: null, review_key: null, review_expires_at: null };
    if (chance(0.1)) {
      const reason = pick(["document_unreadable", "face_mismatch", "liveness_no_movement", "document_expired"]);
      event("account.age_failed", at, m, { reason });
      add("age_checks", { ...check, id: randomUUID(), status: "failed", face_score: 0.3, reasons: [reason], created_at: iso(at), completed_at: iso(at) });
      if (chance(0.35)) return;
      at += int(5, 90) * 60_000;
      if (at > NOW) return;
    }
    user.age_verified_at = iso(at);
    user.age_method = "id_document";
    add("age_checks", { ...check, id: randomUUID(), status: "passed", face_score: 0.6 + rnd() * 0.35, reasons: [], created_at: iso(at), completed_at: iso(at) });
    event("account.age_passed", at, m);
    at += int(3, 25) * 60_000;
    if (!chance(0.94) || at > NOW) return;
    user.onboarded_at = iso(at);
    p.bio = `Based in ${city}. Into ${(p.interests as string[]).slice(0, 2).join(" and ").toLowerCase()}, and always up for something new.`;
    if (chance(0.88)) {
      photo(m, "profile", at - 60_000);
      event("profile.photo_added", at - 60_000, m, { private: false });
    }
    event("profile.updated", at - 90_000, m);
    event("account.setup_done", at, m);
    m.ready = at;
    if (chance(0.45)) {
      add("push_subscriptions", { id: randomUUID(), user_id: m.id, endpoint: `https://push.invalid/${randomUUID()}`, p256dh: "demo", auth: "demo", created_at: iso(at) });
      event("account.push_on", at + 60_000, m);
    }
  });
  const there = (m: Member, t: number) => m.ready < t && m.left > t;
  const near = (m: Member, t: number) => all.filter((o) => o !== m && o.country === m.country && there(o, t));

  // --- conversations: one per pair, however it started
  const pairs = new Set<string>();
  const swiped = new Set<string>();
  const pairKey = (a: Member, b: Member) => (a.id < b.id ? `${a.id} ${b.id}` : `${b.id} ${a.id}`);
  function talk(a: Member, b: Member, source: "match" | "listing" | "host", at: number, hello: string, extra: Row = {}) {
    if (pairs.has(pairKey(a, b))) return null;
    pairs.add(pairKey(a, b));
    const id = randomUUID();
    add("matches", { id, user_a: a.id < b.id ? a.id : b.id, user_b: a.id < b.id ? b.id : a.id, created_at: iso(at), source, started_by: source === "match" ? null : a.id, listing_id: null, unmatched_at: null, ...extra });
    add("messages", { id: randomUUID(), match_id: id, sender_id: null, kind: "system", body: hello, created_at: iso(at), credits: 0 });
    return id;
  }
  function say(match: string, from: Member, at: number, extra: Row = {}, body = pick(CHAT)) {
    const id = randomUUID();
    add("messages", { id, match_id: match, sender_id: from.id, kind: "text", body, created_at: iso(at), read_at: NOW - at > DAY || chance(0.5) ? iso(Math.min(NOW, at + 5 * 60_000)) : null, credits: 0, ...extra });
    event("messages.sent", at, from);
    return id;
  }
  function chat(match: string, a: Member, b: Member, at: number) {
    let t = at;
    let from = chance(0.5) ? a : b;
    for (let n = chance(0.25) ? 0 : int(2, 16); n > 0; n--) {
      t += chance(0.7) ? int(1, 25) * 60_000 : int(2, 30) * HOUR;
      if (t > NOW - 60_000) return;
      say(match, from, t);
      if (chance(0.8)) from = from === a ? b : a;
    }
    if (chance(0.06) && t + HOUR < NOW) event("messages.photo_request", t + HOUR, from);
    if (chance(0.04) && t + 2 * HOUR < NOW) event("messages.photo_shared", t + 2 * HOUR, from === a ? b : a);
  }

  // --- everyday use, day by day
  for (let day = first; day <= NOW; day += DAY) {
    const weekend = [0, 5, 6].includes(new Date(day).getUTCDay()) ? 1.25 : 1;
    for (const m of all) {
      if (!there(m, day + DAY)) continue;
      const age = (day - m.ready) / DAY;
      if (age > 0.5 && !chance(m.keen * weekend * (0.45 + 0.9 * Math.exp(-age / 25)))) continue;
      const t = timeOn(day, m.ready);
      if (!t) continue;
      const soon = (mins: number) => Math.min(NOW - 30_000, t + rnd() * mins * 60_000);
      if (chance(0.35)) event("account.login", t, m, { method: chance(0.12) ? "email_link" : "password" });
      const others = near(m, t);
      for (const o of some(others, int(0, 5))) {
        if (swiped.has(`${m.id} ${o.id}`)) continue;
        swiped.add(`${m.id} ${o.id}`);
        const at = soon(20);
        const like = chance(0.55);
        add("swipes", { from_id: m.id, to_id: o.id, decision: like ? "like" : "pass", created_at: iso(at) });
        event(like ? "matching.like" : "matching.pass", at, m);
        const back = at + (chance(0.5) ? int(5, 300) * 60_000 : int(6, 60) * HOUR);
        if (!like || !chance(0.32) || back > NOW - 60_000 || !there(o, back) || swiped.has(`${o.id} ${m.id}`)) continue;
        swiped.add(`${o.id} ${m.id}`);
        add("swipes", { from_id: o.id, to_id: m.id, decision: "like", created_at: iso(back) });
        event("matching.like", back, o);
        const match = talk(o, m, "match", back, "You matched! Say hello 👋");
        if (!match) continue;
        event("matching.match", back + 100, o);
        chat(match, o, m, back);
      }
      if (chance(0.2)) event("matching.search", soon(20), m);
      if (chance(0.03)) event("matching.search_limit", soon(20), m);
      if (chance(0.25)) event("matching.suggestions", soon(10), m);
      if (chance(0.13)) event(weighted([["ai.openers", 40], ["ai.reply", 30], ["ai.coach", 15], ["ai.bio", 15]] as const), soon(30), m);
      if (chance(0.015)) event("ai.limit_reached", soon(30), m);
      if (chance(0.03)) event("profile.updated", soon(15), m);
      if (chance(0.01)) event("profile.privacy_updated", soon(15), m);
      if (chance(0.006)) event("security.login_failed", t - 60_000, m, { knownAccount: true });
      if (chance(0.05)) {
        const at = soon(30);
        const id = randomUUID();
        const audience = chance(0.8) ? "everyone" : "matches";
        add("moments", { id, author_id: m.id, media_id: photo(m, "moment", at), caption: pick(CAPTIONS), audience, created_at: iso(at) });
        event("moments.posted", at, m, { audience });
        for (const o of some(others, int(0, 9))) {
          const seen = at + int(5, 1500) * 60_000;
          if (seen > NOW || !there(o, seen)) continue;
          add("moment_likes", { moment_id: id, user_id: o.id, created_at: iso(seen) });
          event("moments.liked", seen, o);
          if (!chance(0.25)) continue;
          add("moment_comments", { id: randomUUID(), moment_id: id, author_id: o.id, body: pick(COMMENTS), created_at: iso(seen + 40_000) });
          event("moments.commented", seen + 40_000, o);
        }
      }
    }
  }
  const active = all.filter((m) => m.ready < NOW - 3 * DAY && m.left > NOW);
  const early = active.filter((m) => m.ready < NOW - 120 * DAY);

  // --- communities
  for (const [name, topic, country, description] of GROUPS) {
    const pool_ = all.filter((m) => m.country === country && m.ready < NOW - 20 * DAY);
    const owner = pick(pool_.filter((m) => m.left > NOW));
    if (!owner) continue;
    const id = randomUUID();
    const privacy = chance(0.25) ? "private" : "public";
    const start = Math.max(owner.ready + DAY, NOW - int(20, 260) * DAY);
    add("communities", { id, name, description, topic, privacy, country, city: owner.city, owner_id: owner.id, status: "active", created_at: iso(start) });
    add("community_members", { community_id: id, user_id: owner.id, role: "owner", status: "member", joined_at: iso(start), last_read_at: iso(NOW) });
    add("community_messages", { id: randomUUID(), community_id: id, sender_id: null, body: `${owner.name} started ${name}. Say hello!`, created_at: iso(start) });
    event("communities.created", start, owner, { privacy });
    const members = some(pool_.filter((m) => m !== owner), int(8, 38)).map((m) => ({ m, at: Math.max(start, m.ready) + rnd() * 25 * DAY })).filter((x) => x.at < NOW && x.at < x.m.left);
    for (const { m, at } of members) {
      add("community_members", { community_id: id, user_id: m.id, role: "member", status: "member", joined_at: iso(at), last_read_at: iso(at) });
      event("communities.joined", at, m, privacy === "private" ? { approved: true } : {});
    }
    const busy = 0.4 + rnd() * 2.2;
    for (let day = startOfDay(start) + DAY; day <= NOW; day += DAY)
      for (let n = Math.floor(rnd() * 2 * busy); n > 0; n--) {
        const t = timeOn(day);
        const from = t && pick([{ m: owner, at: start }, ...members].filter((x) => x.at < t && x.m.left > t))?.m;
        if (!t || !from) continue;
        add("community_messages", { id: randomUUID(), community_id: id, sender_id: from.id, body: pick(CHAT), created_at: iso(t) });
        event("communities.message", t, from);
      }
  }

  // --- couples and groups
  const spare = active.filter((m) => m.ready < NOW - 10 * DAY);
  const shared: Member[] = [];
  for (let i = 0; i < 13; i++) {
    const kind = i < 9 ? "couple" : "group";
    const owner = spare.splice(int(0, spare.length - 1), 1)[0];
    if (!owner) break;
    const others = some(spare.filter((m) => m.country === owner.country), kind === "couple" ? 1 : int(2, 4));
    others.forEach((o) => spare.splice(spare.indexOf(o), 1));
    const id = randomUUID();
    const at = Math.max(owner.ready, ...others.map((o) => o.ready)) + rnd() * 8 * DAY;
    if (!others.length || at > NOW - DAY) continue;
    add("shared_profiles", { id, kind, name: kind === "couple" ? `${owner.name} & ${others[0].name}` : `The ${owner.city} Crew`, description: kind === "couple" ? "Love a dinner party and a good board game." : "Friends who like meeting friends.", created_by: owner.id, created_at: iso(at) });
    event("account.shared_created", at, owner, { kind });
    for (const [n, m] of [owner, ...others].entries()) {
      const pending = n > 0 && i % 5 === 4 && n === others.length;
      const joined = at + n * int(1, 20) * HOUR;
      if (n) event("account.shared_invited", at + n * 60_000, owner, { kind });
      add("shared_profile_members", { id: randomUUID(), profile_id: id, user_id: pending ? null : m.id, invited_email: n ? m.email : null, role: n ? "member" : "owner", status: pending ? "invited" : "active", invited_at: iso(at), consented_at: pending ? null : iso(Math.min(NOW, joined)) });
      if (pending) continue;
      users.get(m.id)!.account_type = m.type = kind;
      if (n) event("account.shared_joined", joined, m, { kind });
    }
    shared.push(owner);
  }

  // --- payments. Provider "dev" = the test checkout, so refunding one in admin never reaches Stripe
  function buy(m: Member, product: ProductId, at: number, o: { status?: string; renewal?: boolean; flags?: string[]; card?: string; ref?: string } = {}) {
    const status = o.status ?? "paid";
    const id = randomUUID();
    const paid = ["paid", "refunded", "disputed"].includes(status) ? at + 90_000 : null;
    add("payments", { id, user_id: m.id, product, ref_id: o.ref ?? null, amount_pence: PRODUCTS[product].pence, currency: "GBP", status, provider: "dev", card_country: o.card ?? (paid ? m.country : null), risk_score: (o.flags?.length ?? 0) * 25, risk_flags: o.flags ?? [], created_at: iso(at), paid_at: paid && iso(paid) });
    if (status === "blocked") event("payments.blocked", at, m, { reason: o.flags?.[0] ?? "velocity" });
    else if (!o.renewal) event("payments.checkout", at, m, { product });
    if (paid) event("payments.paid", paid, m, { product, ...(o.renewal ? { renewal: true } : {}) });
    if (status === "failed") event(chance(0.5) ? "payments.abandoned" : "payments.failed", at + 40 * 60_000, m, { product });
    if (status === "refunded") event("payments.refunded", at + 2 * DAY, m, { product });
    if (status === "disputed") event("payments.disputed", at + 9 * DAY, m, { product });
    const credits = "credits" in PRODUCTS[product] ? (PRODUCTS[product] as { credits: number }).credits : 0;
    if (paid && credits) {
      add("credit_ledger", { user_id: m.id, delta: credits, reason: "purchase", ref_id: id, created_at: iso(paid) });
      if (status === "paid") m.credits += credits;
      else add("credit_ledger", { user_id: m.id, delta: -credits, reason: status === "disputed" ? "chargeback" : "adjust", ref_id: id, created_at: iso(at + 9 * DAY) });
    }
    if (paid && product.startsWith("boost_")) {
      add("boosts", { id: randomUUID(), user_id: m.id, payment_id: id, starts_at: iso(paid), ends_at: iso(paid + (product === "boost_7d" ? 168 : 24) * HOUR) });
      event("payments.boost", paid + 50, m);
    }
    return id;
  }
  const payers = new Set<Member>([...some(shared, 5), ...some(all.filter((m) => m.ready < NOW - 2 * DAY && !shared.includes(m)), 46)]);
  for (const m of payers) {
    const product = shared.includes(m) ? "premium_shared" : "premium";
    let t = m.ready + Math.pow(rnd(), 2) * Math.min(60 * DAY, NOW - m.ready - DAY);
    const until = chance(0.55) ? Infinity : t + int(1, 5) * 30 * DAY;
    for (let n = 0; t < NOW && t < until && t < m.left + 30 * DAY; n++, t += 30 * DAY) buy(m, product, t, { renewal: n > 0 });
    const u = users.get(m.id)!;
    if (t > NOW) Object.assign(u, { plan: product, premium_until: iso(t) });
    else {
      event("payments.premium_cancelled", t - 4 * DAY, m);
      event("payments.premium_ended", t, m);
    }
  }

  // --- the Board
  const ads = 74;
  for (let i = 0; i < ads; i++) {
    const m = pick(i < 3 ? active : all.filter((x) => x.ready < NOW - 3 * DAY));
    const [area, mode, category, title, body, price] = ADS[i % ADS.length];
    const at = i < 3 ? NOW - int(1, 20) * HOUR : m.ready + rnd() * (Math.min(NOW, m.left) - m.ready);
    const id = randomUUID();
    const status = i < 3 ? "review" : i < 9 ? "rejected" : i < 11 ? "removed" : NOW - at < 30 * DAY ? "live" : "expired";
    add("listings", { id, author_id: m.id, area, mode, category, title, body: i < 3 ? `${body} Message me on WhatsApp instead.` : body, city: m.city, country: m.country, price_text: price, status, moderation: status === "live" || status === "expired" ? { ai: "allow", categories: [] } : { ai: "flag", categories: ["off_platform_contact"] }, created_at: iso(at), expires_at: iso(at + 30 * DAY), media_id: i === 0 ? photo(m, "listing", at, "review") : null, promoted_until: null });
    event("board.posted", at, m, { area, mode });
    if (i < 9) event("safety.ai_flagged", at + 100, m, { where: "listing", reason: "off_platform_contact" });
    if (status === "rejected") event("board.rejected", at + 5 * HOUR, m);
    if (status === "removed") event("board.taken_down", at + 9 * HOUR, m);
    if (status !== "live" && status !== "expired") continue;
    if (chance(0.2)) {
      const when = Math.min(NOW - 200_000, at + int(1, 20) * HOUR);
      buy(m, "listing_7d", when, { ref: id });
      event("board.promoted", when + 90_100, m);
      rows.listings.at(-1)!.promoted_until = iso(when + 7 * DAY);
    }
    for (const o of some(near(m, at), int(0, 4))) {
      const t = at + int(1, 90) * HOUR;
      const match = t < NOW - HOUR && there(o, t) && talk(o, m, "listing", t, `About the ad "${title}"`, { listing_id: id });
      if (!match) continue;
      say(match, o, t + 1000, {}, "Hi! Is this still open?");
      event("board.replied", t + 1000, o);
      if (chance(0.7) && t + 3 * HOUR < NOW) say(match, m, t + int(5, 170) * 60_000);
    }
  }

  // --- chat hosts and paid chats
  const hosts = some(early, 8).map((m, i) => ({ m, price: [5, 8, 10, 12][i % 4], from: Math.max(m.ready + 8 * DAY, NOW - int(60, 200) * DAY), earned: [] as { at: number; pence: number }[] }));
  const LINES = ["Good listener, zero judgement", "Footy, films and a good laugh", "Karaoke queen and night owl", "Travel stories on tap", "Calm chats after a long day", "Book nerd, tea expert", "Your hype person", "Late-night philosopher"];
  hosts.forEach(({ m, price, from }, i) => {
    const state = i === 6 ? { enabled: false, status: "paused" } : { enabled: true, status: "active" };
    add("hosts", { user_id: m.id, ...state, price_credits: price, headline: LINES[i], topics: some(INTERESTS, 3), stripe_account_id: null, payouts_enabled: i < 6, created_at: iso(from) });
    event("hosts.enabled", from, m);
    if (i < 6) event("hosts.payout_setup", from + HOUR, m);
    if (i === 6) event("hosts.paused", NOW - 6 * DAY, m);
  });
  for (let i = 0; i < 58; i++) {
    const m = pick(all.filter((x) => x.ready < NOW - 4 * DAY && !hosts.some((h) => h.m === x)));
    const start = Math.max(m.ready + DAY, NOW - 200 * DAY);
    const at = start + Math.pow(rnd(), 0.7) * (Math.min(NOW, m.left) - start - DAY);
    if (at < start) continue;
    const status = i === 0 ? "disputed" : i === 1 ? "refunded" : "paid";
    buy(m, weighted([["credits_100", 55], ["credits_300", 35], ["credits_1000", 10]] as const), i === 0 ? NOW - 12 * DAY : at, { status });
    if (status !== "paid") continue;
    for (const h of some(hosts, int(1, 3))) {
      let t = Math.max(at, h.from) + int(1, 40) * HOUR;
      if (t > NOW - HOUR || m.credits < h.price) continue;
      const match = talk(m, h.m, "host", t, "Paid chat: each message you send costs credits. Unanswered messages are refunded. Keep it friendly and on Sorevya.");
      if (!match) continue;
      event("hosts.chat_started", t, m);
      for (let n = int(4, 26); n > 0 && m.credits >= h.price; n--) {
        t += chance(0.75) ? int(2, 40) * 60_000 : int(4, 40) * HOUR;
        if (t > NOW - 5 * 60_000) break;
        const reply = t + int(2, 300) * 60_000;
        const settled = reply < NOW && chance(0.93) ? "paid" : t + 48 * HOUR < NOW ? "refunded" : "held";
        const id = say(match, m, t, { credits: h.price, settled });
        m.credits -= h.price;
        add("credit_ledger", { user_id: m.id, delta: -h.price, reason: "chat_hold", ref_id: id, created_at: iso(t) });
        event("hosts.paid_message", t + 10, m);
        if (settled === "refunded") {
          m.credits += h.price;
          add("credit_ledger", { user_id: m.id, delta: h.price, reason: "chat_refund", ref_id: id, created_at: iso(t + 48 * HOUR) });
        } else if (settled === "paid") {
          const pence = hostShare(h.price);
          h.earned.push({ at: reply, pence });
          add("host_ledger", { host_id: h.m.id, amount_pence: pence, reason: "earning", ref_id: id, available_at: iso(reply + 7 * DAY), created_at: iso(reply) });
          say(match, h.m, reply);
          event("hosts.replied", reply + 10, h.m, { messages: 1 });
        }
      }
      if (m.credits < h.price && t < NOW) event("payments.no_credits", t + 60_000, m);
    }
  }
  // Hosts cash out what has cleared: an older payout, then one waiting for approval
  const waiting: string[] = [];
  hosts.forEach(({ m, earned }, i) => {
    if (i >= 6) return;
    let taken = 0;
    for (const [when, state] of [[NOW - 34 * DAY, "paid"], [NOW - 9 * DAY, "paid"], [NOW - int(2, 40) * HOUR, "review"]] as const) {
      const free = earned.filter((e) => e.at + 7 * DAY < when).reduce((s, e) => s + e.pence, 0) - taken;
      if (free < 2000 || (state === "review" && waiting.length === 3)) continue;
      taken += free;
      const id = randomUUID();
      const done = state === "paid" ? iso(when + 20 * HOUR) : null;
      add("payouts", { id, host_id: m.id, amount_pence: free, status: state, risk_flags: state === "review" ? (taken === free ? ["first_payout"] : []) : [], provider_ref: done && "test", created_at: iso(when), decided_at: done });
      add("host_ledger", { host_id: m.id, amount_pence: -free, reason: "payout", ref_id: id, available_at: iso(when), created_at: iso(when) });
      event("hosts.payout_requested", when, m);
      if (done) event("hosts.payout_paid", when + 20 * HOUR, m);
      else waiting.push(id);
    }
  });
  for (let i = 0; i < 26; i++) {
    const m = pick(all.filter((x) => x.ready < NOW - 3 * DAY));
    const at = m.ready + Math.pow(rnd(), 0.6) * (Math.min(NOW, m.left) - m.ready - HOUR);
    if (i < 14) buy(m, chance(0.7) ? "boost_24h" : "boost_7d", at);
    else if (i < 23) buy(m, pick(["premium", "credits_100", "boost_24h"] as const), at, { status: "failed" });
    else buy(m, "credits_1000", NOW - int(1, 25) * DAY, { status: "blocked", flags: ["new_account_large"] });
  }
  buy(pick(active), "boost_7d", NOW - 2 * DAY);

  // --- safety: a real moderator's queue
  const mod: Row = { ...users.get(all[0].id)!, id: randomUUID(), email: `moderator${DOMAIN}`, password_hash: null, first_name: "Demi", display_name: "Demi (demo)", role: "moderator", plan: "free", premium_until: null, account_type: "single", created_at: iso(first), email_verified_at: iso(first), age_verified_at: iso(first), onboarded_at: iso(first), last_active_at: iso(NOW - 2 * HOUR) };
  const audit = (action: string, at: number, target: Member | null, detail: Row = {}) => at < NOW && add("admin_audit", { admin_id: mod.id, action, target_id: target?.id ?? null, detail, created_at: iso(at) });
  const report = (o: { by: Member | null; about: Member; kind?: string; target?: string; reason: string; details?: string; at: number; urgent?: boolean; done?: [string, string] }) => {
    const wait = int(1, 30) * HOUR;
    const done = o.done && o.at + wait < NOW ? o.done : undefined;
    add("reports", { id: randomUUID(), reporter_id: o.by?.id ?? null, target_user_id: o.about.id, target_kind: o.kind ?? "profile", target_id: o.target ?? o.about.id, reason: o.reason, details: o.details ?? "", urgent: !!o.urgent, status: done ? (done[0] === "dismiss" ? "dismissed" : "actioned") : "open", action: done?.[0] ?? null, action_note: done?.[1] ?? null, resolved_by: done ? mod.id : null, resolved_at: done ? iso(o.at + wait) : null, created_at: iso(o.at), source: o.by ? "member" : "ai" });
    if (o.by) event("safety.reported", o.at, o.by, { reason: o.reason, urgent: !!o.urgent });
    if (done) audit(`report.${done[0]}`, o.at + wait, o.about, { note: done[1] });
  };
  for (let i = 0; i < 52; i++) {
    const by = pick(all.filter((m) => m.ready < NOW - 6 * DAY));
    const at = by.ready + Math.pow(rnd(), 0.6) * (Math.min(NOW - 4 * DAY, by.left) - by.ready);
    const about = pick(near(by, at));
    if (!about || at < by.ready) continue;
    const reason = weighted([["fake", 30], ["harassment", 22], ["spam", 18], ["money", 14], ["explicit_public", 8], ["other", 8]] as const);
    report({ by, about, reason, at, done: weighted([[["dismiss", "Nothing against the rules"], 45], [["warn", "First warning"], 35], [["remove_content", ""], 20]] as const) as [string, string] });
    if (!chance(0.55)) continue;
    add("blocks", { blocker_id: by.id, blocked_id: about.id, created_at: iso(at + 60_000) });
    event("safety.blocked", at + 60_000, by);
  }
  for (let i = 0; i < 46; i++) {
    const m = pick(all.filter((x) => x.ready < NOW - 2 * DAY));
    const at = m.ready + rnd() * (Math.min(NOW, m.left) - m.ready);
    const where = weighted([["message", 40], ["comment", 18], ["group", 16], ["profile", 14], ["paid_chat", 12]] as const);
    const kind = chance(0.65) ? "safety.ai_blocked" : "safety.ai_flagged";
    event(kind, at, m, { where, reason: weighted([["off_platform_contact", 35], ["off_platform_payment", 25], ["explicit", 15], ["scam", 12], ["hate", 7], ["violence", 6]] as const) });
  }
  // What's waiting right now
  const [a, b, c, d, e, f] = some(active.filter((m) => m.country === "GB"), 6);
  const newest = (l: Row[], before: number) => l.filter((r) => (r.created_at as string) < iso(before)).sort((x, y) => (y.created_at as string).localeCompare(x.created_at as string))[0];
  const msg = newest(rows.messages.filter((m) => m.sender_id && !m.credits), NOW - 4 * HOUR);
  const msgFrom = people.get(msg.sender_id as string)!;
  Object.assign(msg, { body: "Send me £50 first and then we can meet" });
  report({ by: a, about: msgFrom, kind: "message", target: msg.id as string, reason: "money", details: "Asked me for money after two messages.", at: NOW - 3 * HOUR });
  report({ by: b, about: c, reason: "image_abuse", details: "They're using my photos on their profile.", at: NOW - 2 * HOUR, urgent: true });
  report({ by: d, about: e, reason: "fake", details: "Same pictures as another account.", at: NOW - 20 * HOUR });
  const note = newest(rows.moment_comments, NOW - 29 * HOUR);
  Object.assign(note, { body: "Nobody asked you" });
  report({ by: f, about: people.get(note.author_id as string)!, kind: "comment", target: note.id as string, reason: "harassment", at: NOW - 28 * HOUR });
  report({ by: null, about: c, kind: "listing", target: rows.listings[0].id as string, reason: "ai_off_platform_contact", details: "Flagged by Sorevya AI (off_platform_contact)", at: Date.parse(rows.listings[0].created_at as string) + 1000 });

  // --- photos waiting to be looked at
  for (const m of [b, d]) {
    photo(m, "private", NOW - int(1, 30) * HOUR, "review");
    event("profile.photo_added", NOW - 40 * 60_000, m, { private: true });
  }

  // --- age checks waiting for a person, with "SAMPLE" pictures in place of an ID
  const unverified = all.filter((m) => users.get(m.id)!.email_verified_at && !users.get(m.id)!.age_verified_at).slice(-2);
  const reviews: string[] = [];
  for (const [i, m] of unverified.entries()) {
    const id = randomUUID();
    const at = Math.max(m.joined + HOUR, NOW - int(3, 40) * HOUR);
    if (at > NOW) continue;
    const reason = ["face_mismatch", "dob_mismatch"][i];
    reviews.push(id);
    add("age_checks", { id, user_id: m.id, provider: "inhouse", method: "id_document", status: "review", document_kind: ["driving_licence", "passport"][i], document_country: "GBR", face_score: [0.41, 0.66][i], reasons: [reason], review_key: config.AGE_REVIEW_KEY ? `review/${id}.bin` : null, review_expires_at: iso(at + 7 * DAY), created_at: iso(at), completed_at: null });
    event("account.age_review", at, m, { reason });
  }

  // --- fraud flags
  const flag = (m: Member, kind: string, severity: string, detail: Row, at: number, status = "open") => add("fraud_flags", { id: randomUUID(), user_id: m.id, kind, severity, detail, status, created_at: iso(at), resolved_by: status === "open" ? null : mod.id, resolved_at: status === "open" ? null : iso(at + 5 * HOUR) });
  const disputed = rows.payments.find((p) => p.status === "disputed")!;
  flag(people.get(disputed.user_id as string)!, "chargeback", "high", { payment: disputed.id }, NOW - 3 * DAY);
  flag(a, "card_country", "low", { card: "US", member: "GB" }, NOW - 26 * HOUR);
  flag(d, "risky_checkout", "medium", { product: "credits_1000", flags: ["new_account", "country_mismatch"], score: 50 }, NOW - 5 * HOUR);
  flag(e, "card_country", "low", { card: "IE", member: "GB" }, NOW - 40 * DAY, "cleared");
  audit("fraud.clear", NOW - 40 * DAY + 5 * HOUR, e);

  // --- accounts that were stopped, and people who left for good (only the count is kept)
  const usedNow = new Set([a, b, c, d, e, f, msgFrom, ...hosts.map((h) => h.m), ...payers, ...shared]);
  some(all.filter((m) => m.ready < NOW - 30 * DAY && !usedNow.has(m) && m.type === "single" && !rows.communities.some((g) => g.owner_id === m.id)), 5).forEach((m, i) => {
    const status = i < 3 ? "suspended" : "banned";
    users.get(m.id)!.status = status;
    audit(`user.${status}`, Math.min(NOW - HOUR, m.last + HOUR), m, { note: i < 3 ? "Asked several members for money" : "Repeated harassment" });
    if (i === 0) event("safety.auto_suspended", m.last + 60_000, m);
  });
  for (let i = 0; i < 9; i++) event("account.deleted", NOW - Math.pow(rnd(), 1.5) * 300 * DAY, null);
  for (let i = 0; i < 70; i++) {
    const at = NOW - Math.pow(rnd(), 1.4) * 330 * DAY;
    const kind = weighted([["security.login_failed", 60], ["security.rate_limited", 14], ["security.region_blocked", 14], ["security.login_locked", 6], ["system.error", 6]] as const);
    event(kind, at, null, kind === "security.login_failed" ? { knownAccount: false } : kind === "security.region_blocked" ? { country: pick(["FR", "DE", "BR"]) } : kind === "system.error" ? { route: "/api/moments" } : kind === "security.rate_limited" ? { route: "/api/auth/login" } : {});
  }

  rows.users = [...users.values()].map((u) => ({ ...u, last_active_at: iso(Math.min(NOW, people.get(u.id as string)!.last)) }));
  rows.users.push(mod);
  rows.profiles = [...profile.values()];
  rows.activity_events.sort((x, y) => (x.at as string).localeCompare(y.at as string));
  return reviews;
}

// ---------------------------------------------------------------- writing it
const ORDER = ["users", "profiles", "privacy", "age_checks", "media", "moments", "moment_likes", "moment_comments", "swipes", "shared_profiles", "shared_profile_members", "listings", "matches", "messages", "communities", "community_members", "community_messages", "payments", "credit_ledger", "hosts", "host_ledger", "payouts", "boosts", "fraud_flags", "blocks", "reports", "push_subscriptions", "admin_audit", "activity_events"];

async function insert(table: string, list: Row[], db: Db) {
  // Only the columns we set, so the table's own defaults fill in the rest
  const cols = [...new Set(list.flatMap((r) => Object.keys(r)))].join(", ");
  for (let i = 0; i < list.length; i += 2000)
    await exec(`INSERT INTO ${table} (${cols}) SELECT ${cols} FROM jsonb_populate_recordset(NULL::${table}, $1::jsonb)`, [JSON.stringify(list.slice(i, i + 2000))], db);
}

async function addAll() {
  if (await one(`SELECT 1 FROM users WHERE email LIKE $1 LIMIT 1`, [`%${DOMAIN}`])) {
    console.log("Demo data is already there. Run  npm run demo:clear  first to start again.");
    return;
  }
  const reviews = await build();
  const missing = Object.keys(rows).filter((t) => !ORDER.includes(t));
  if (missing.length) throw new Error(`No insert order for: ${missing.join(", ")}`);
  await tx(async (db) => {
    for (const t of ORDER) if (rows[t]?.length) await insert(t, rows[t], db);
    await exec(
      `INSERT INTO user_days (day, user_id)
       SELECT DISTINCT (e.at AT TIME ZONE 'Europe/London')::date, e.user_id FROM activity_events e JOIN users u ON u.id = e.user_id
       WHERE u.email LIKE $1 AND e.kind <> ALL ($2::text[]) ON CONFLICT DO NOTHING`,
      [`%${DOMAIN}`, NOT_BY_MEMBER],
      db,
    );
  });
  for (let i = 0; i < files.length; i += 24) await Promise.all(files.slice(i, i + 24).map(async (f) => putFile(f.key, await f.image())));
  if (config.AGE_REVIEW_KEY) {
    const jpg = (text: string, w: number, h: number) => sharp(art(text, w, h, 2, 90)).jpeg().toBuffer();
    const [id, ...frames] = await Promise.all([jpg("SAMPLE ID", 860, 540), ...["1", "2", "3"].map((n) => jpg(`SAMPLE ${n}`, 480, 640))]);
    for (const r of reviews) await storeForReview(r, { document: id, frames });
  } else if (reviews.length) console.log("AGE_REVIEW_KEY isn't set, so the sample age checks have no pictures.");
  console.log(`Added ${rows.users.length - 1} demo members, ${rows.messages.length} messages, ${rows.payments.length} payments and ${rows.activity_events.length} activity events.`);
  const busiest = await one<{ email: string }>(
    `SELECT u.email FROM users u JOIN matches m ON u.id IN (m.user_a, m.user_b)
     WHERE u.email LIKE $1 AND u.status = 'active' AND u.country = 'GB' GROUP BY u.id ORDER BY (u.plan <> 'free') DESC, count(*) DESC, u.email LIMIT 1`,
    [`%${DOMAIN}`],
  );
  console.log(`Log in as any of them, e.g. ${busiest?.email}, with DemoPass123!   Remove it all with: npm run demo:clear`);
}

async function clearAll() {
  const who = `(SELECT id FROM users WHERE email LIKE '%${DOMAIN}')`;
  const [photos, reviews] = await Promise.all([
    many<{ key: string }>(`SELECT storage_key AS key FROM media WHERE owner_id IN ${who}`),
    many<{ id: string }>(`SELECT id FROM age_checks WHERE status = 'review' AND user_id IN ${who}`),
  ]);
  const n = await tx(async (db) => {
    // These keep their row when a member is deleted, so they go first. Everything else goes with the account.
    await exec(`DELETE FROM activity_events WHERE user_id IN ${who} OR detail ? 'demo'`, [], db);
    await exec(`DELETE FROM reports WHERE reporter_id IN ${who} OR target_user_id IN ${who}`, [], db);
    await exec(`DELETE FROM admin_audit WHERE admin_id IN ${who} OR target_id IN ${who}`, [], db);
    await exec(`DELETE FROM payouts WHERE host_id IN ${who}`, [], db);
    await exec(`DELETE FROM payments WHERE user_id IN ${who}`, [], db);
    await exec(`DELETE FROM communities WHERE owner_id IN ${who}`, [], db);
    await exec(`DELETE FROM community_messages WHERE sender_id IN ${who}`, [], db);
    await exec(`DELETE FROM shared_profiles WHERE created_by IN ${who}`, [], db);
    return exec(`DELETE FROM users WHERE id IN ${who}`, [], db);
  });
  await Promise.all([...photos.map((p) => deleteFile(p.key)), ...reviews.map((r) => deleteReview(r.id))]);
  console.log(n ? `Removed ${n} demo accounts and everything that belonged to them.` : "No demo data to remove.");
}

async function main() {
  const host = new URL(config.DATABASE_URL).hostname;
  if (config.NODE_ENV === "production" || !["localhost", "127.0.0.1", "[::1]"].includes(host)) throw new Error("Demo data is only for a database on this computer.");
  if (process.argv[2] === "add") await addAll();
  else if (process.argv[2] === "clear") await clearAll();
  else throw new Error("Use: npm run demo:add or npm run demo:clear");
  await pool.end();
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
