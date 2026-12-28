/**
 * Sample members and chats for the frontend demo. These are made-up people
 * with abstract artwork. Replace with API data (GET /api/discover, /api/threads…).
 */

export type Member = {
  id: string;
  name: string;
  age: number;
  area: string;
  city: string;
  miles: number; // already rounded for privacy (PRD §6.7)
  verified: boolean;
  online: boolean;
  lastActive: string;
  bio: string;
  interests: string[];
  lookingFor: string[];
  prompts: { q: string; a: string }[];
  art: number[]; // photo seeds, see lib/photos.ts (first = main photo)
  privateCount: number;
  // Optional profile details (registration stages 3–5)
  profileType?: "single" | "couple" | "group";
  shared?: { name: string; kind: "couple" | "group"; description?: string; members: { id: string; name: string }[] } | null;
  gender?: string | null;
  relationshipStatus?: string | null;
  orientation?: string | null; // only when they chose to show it
  languages?: string[];
  connectionTypes?: string[];
  /** Paid to appear first (in-app ad) */
  sponsored?: boolean;
  /** Chat host: paid chats, price per message in credits */
  isHost?: boolean;
  hostPrice?: number;
  hostHeadline?: string;
};

export const members: Member[] = [
  {
    id: "m1", name: "Jordan", age: 34, area: "Clifton", city: "Bristol", miles: 3, verified: true, online: true, lastActive: "Online now",
    bio: "Gig-goer, terrible dancer, excellent Sunday roast critic. Looking for someone who laughs easily and plans spontaneous weekends.",
    interests: ["Live music", "Sunday roasts", "Festivals", "Travel"], lookingFor: ["Dating", "Socials & events"],
    prompts: [{ q: "My ideal Sunday", a: "Long walk, longer lunch, a gig in the evening." }, { q: "Green flag", a: "You text back when you say you will." }],
    art: [101, 203, 205], privateCount: 3,
  },
  {
    id: "m2", name: "Maya", age: 29, area: "Northern Quarter", city: "Manchester", miles: 2, verified: true, online: true, lastActive: "Online now",
    bio: "Designer by day, karaoke menace by night. Will absolutely judge your cocktail order (kindly).",
    interests: ["Cocktails", "Art & galleries", "Karaoke", "Brunch"], lookingFor: ["Dating", "Friendship"],
    prompts: [{ q: "Two truths and a lie", a: "I've met a penguin, I can't whistle, I hate cheese." }, { q: "Let's debate", a: "Pineapple on pizza is fine, actually." }],
    art: [102, 201, 211], privateCount: 2,
  },
  {
    id: "m3", name: "Priya", age: 27, area: "Headingley", city: "Leeds", miles: 4, verified: true, online: false, lastActive: "Active 20 min ago",
    bio: "Stand-up comedy fan, yoga at 7am, brunch at 11. Here to meet kind, curious people.",
    interests: ["Comedy", "Yoga", "Brunch", "Theatre"], lookingFor: ["Dating", "Just exploring"],
    prompts: [{ q: "I'm happiest when", a: "Front row at a comedy night, crying with laughter." }],
    art: [103, 208, 212], privateCount: 1,
  },
  {
    id: "m4", name: "Tunde", age: 31, area: "Lekki", city: "Lagos", miles: 6, verified: true, online: false, lastActive: "Active 1 hr ago",
    bio: "Chef who never cooks at home. Vinyl collector. Happiest at a market on a Saturday morning.",
    interests: ["Foodie", "Vinyl", "Markets", "Cinema"], lookingFor: ["Casual connections", "Dating"],
    prompts: [{ q: "Best meal I've ever had", a: "A tiny taco stand in Mexico City. Still dreaming about it." }],
    art: [104, 206, 207], privateCount: 4,
  },
  {
    id: "m5", name: "Aisha", age: 30, area: "Wuse", city: "Abuja", miles: 8, verified: true, online: true, lastActive: "Online now",
    bio: "Bookshop wanderer and amateur salsa dancer. Big believer in second dates and good playlists.",
    interests: ["Book clubs", "Dancing", "Live music", "Wellness & spa"], lookingFor: ["Dating"],
    prompts: [{ q: "Swipe right if", a: "You'll let me pick the restaurant." }],
    art: [105, 209, 202], privateCount: 0,
  },
  {
    id: "m6", name: "Tom", age: 36, area: "Kemptown", city: "Brighton", miles: 12, verified: false, online: false, lastActive: "Active yesterday",
    bio: "Sea swimmer, all year round. Board-game evangelist. Make me a cup of tea and I'm yours.",
    interests: ["Board games", "Hiking", "Sea swimming", "Pub quizzes"], lookingFor: ["Friendship", "Socials & events"],
    prompts: [{ q: "Unpopular opinion", a: "Cold-water swimming in January is fun." }],
    art: [106, 210, 204], privateCount: 0,
  },
  {
    id: "m7", name: "Amara", age: 26, area: "Yaba", city: "Lagos", miles: 5, verified: true, online: false, lastActive: "Active 3 hr ago",
    bio: "Festival season is my personality. Plant parent to 34 plants. Good at playlists, bad at plans.",
    interests: ["Festivals", "Plants", "Dancing", "Travel"], lookingFor: ["Casual connections", "Socials & events"],
    prompts: [{ q: "We'll get along if", a: "You know at least one song word-for-word." }],
    art: [107, 205, 201], privateCount: 2,
  },
  {
    id: "m8", name: "Chidi", age: 33, area: "Maitama", city: "Abuja", miles: 9, verified: true, online: true, lastActive: "Online now",
    bio: "Photographer and coffee nerd. I'll show you the best hidden spots in the city.",
    interests: ["Photography", "Coffee", "Hiking", "Art & galleries"], lookingFor: ["Dating", "Friendship"],
    prompts: [{ q: "First date idea", a: "Golden-hour walk, then the best flat white in Cardiff." }],
    art: [108, 202, 203], privateCount: 1,
  },
  {
    id: "m9", name: "Zainab", age: 28, area: "Rayfield", city: "Jos", miles: 15, verified: true, online: false, lastActive: "Active 2 days ago",
    bio: "Doctor who needs reminding to have fun. Fluent in sarcasm and Spanish.",
    interests: ["Travel", "Theatre", "Fitness", "Cocktails"], lookingFor: ["Dating"],
    prompts: [{ q: "Weekends are for", a: "Escaping to the Highlands with no signal." }],
    art: [109, 204, 210], privateCount: 0,
  },
  {
    id: "m10", name: "Kwame", age: 32, area: "Osu", city: "Accra", miles: 7, verified: true, online: false, lastActive: "Active 40 min ago",
    bio: "DJ on weekends, accountant on weekdays. Yes, both. Ask me for a playlist.",
    interests: ["Dancing", "Live music", "Gaming", "Foodie"], lookingFor: ["Socials & events", "Casual connections"],
    prompts: [{ q: "Ask me about", a: "The time I played a set at a wedding by accident." }],
    art: [110, 209, 206], privateCount: 2,
  },
  {
    id: "m11", name: "Ifeoma", age: 35, area: "Peckham", city: "London", miles: 10, verified: true, online: true, lastActive: "Online now",
    bio: "Theatre lover, terrible at crosswords, great at spontaneous road trips.",
    interests: ["Theatre", "Weekend getaways", "Wine", "Comedy"], lookingFor: ["Dating", "Just exploring"],
    prompts: [{ q: "Let's go", a: "Anywhere with a coastline and a chippy." }],
    art: [111, 211, 205], privateCount: 1,
  },
  {
    id: "m12", name: "Emeka", age: 38, area: "Ikeja", city: "Lagos", miles: 18, verified: false, online: false, lastActive: "Active 4 days ago",
    bio: "Recently back in the dating world. Loves cooking for friends and long countryside walks.",
    interests: ["Cooking", "Hiking", "Cinema", "Wine"], lookingFor: ["Dating", "Friendship"],
    prompts: [{ q: "Perfect night in", a: "Cooking something ambitious and a film I've seen ten times." }],
    art: [112, 207, 208], privateCount: 0,
  },
];

// Demo extras: a sponsored profile, a couple, and three chat hosts.
const extras: Record<string, Partial<Member>> = {
  m1: { gender: "man", connectionTypes: ["Dating", "Social networking"], languages: ["English"] },
  m2: { gender: "woman", connectionTypes: ["Dating", "Friendship"], languages: ["English", "Spanish"], isHost: true, hostPrice: 8, hostHeadline: "Karaoke queen & brilliant listener" },
  m3: { gender: "woman", connectionTypes: ["Dating", "Friendship"], languages: ["English", "Hindi"] },
  m4: { gender: "man", connectionTypes: ["Dating", "Lifestyle networking"], sponsored: true, languages: ["English", "Yoruba"] },
  m5: { gender: "woman", connectionTypes: ["Dating", "Romantic relationship"], languages: ["English", "Arabic"] },
  m6: {
    profileType: "couple",
    connectionTypes: ["Couple connections", "Friendship"],
    shared: { name: "Tom & Sam", kind: "couple", description: "Brighton couple who love the beach, board games and meeting new friends.", members: [{ id: "m6", name: "Tom" }, { id: "m6b", name: "Sam" }] },
  },
  m7: { gender: "woman", connectionTypes: ["Friendship", "Social networking"], languages: ["English", "Yoruba"] },
  m8: { gender: "man", connectionTypes: ["Dating"], languages: ["English", "Igbo"] },
  m9: { gender: "woman", connectionTypes: ["Dating", "Romantic relationship"], languages: ["English", "Hausa"] },
  m10: { gender: "man", connectionTypes: ["Friendship", "Social networking"], languages: ["English", "Twi"], isHost: true, hostPrice: 6, hostHeadline: "Footy, films and a good laugh" },
  m11: { gender: "woman", connectionTypes: ["Dating", "Friendship"], languages: ["English", "Igbo"], isHost: true, hostPrice: 12, hostHeadline: "Life coach energy, zero judgement" },
  m12: { gender: "man", connectionTypes: ["Dating", "Lifestyle networking"], languages: ["English", "Yoruba"] },
};
for (const m of members) Object.assign(m, { profileType: "single", languages: ["English"], ...extras[m.id] });

export const memberById = (id: string) => members.find((m) => m.id === id);

export type Message = {
  id: string;
  from: "me" | "them";
  kind: "text" | "photo-request" | "photo" | "system";
  text?: string;
  at: string; // display time
  status?: "sent" | "delivered" | "read";
  request?: "pending" | "accepted" | "declined";
  photo?: { seed: number; state: "scanning" | "ready" | "viewed" | "expired"; expiresIn: string };
  /** Paid chat: credits this message cost, and whether they're held, paid to the host, or refunded */
  credits?: number;
  settled?: "held" | "paid" | "refunded";
};

export const initialThreads: Record<string, Message[]> = {
  m1: [
    { id: "a1", from: "them", kind: "text", text: "Hey! Saw you're into live music too. Been to anything good lately? 🎶", at: "Yesterday 21:14" },
    { id: "a2", from: "me", kind: "text", text: "Caught a brilliant gig at the Fleece last week! You?", at: "Yesterday 21:20", status: "read" },
    { id: "a3", from: "them", kind: "text", text: "No way, I nearly went to that. Next one's on me then 😄", at: "Yesterday 21:22" },
    { id: "a4", from: "them", kind: "photo-request", at: "Today 09:41", request: "pending" },
  ],
  m2: [
    { id: "b1", from: "me", kind: "text", text: "Important question: what's your go-to karaoke song?", at: "Mon 19:02", status: "read" },
    { id: "b2", from: "them", kind: "text", text: "Mr Brightside, obviously. I don't make the rules 🎤", at: "Mon 19:05" },
    { id: "b3", from: "them", kind: "photo", at: "Mon 19:07", photo: { seed: 10, state: "ready", expiresIn: "23h" } },
    { id: "b4", from: "them", kind: "text", text: "That's me at the last one. Your turn to impress me 😉", at: "Mon 19:07" },
  ],
  m5: [
    { id: "c1", from: "them", kind: "text", text: "Your playlist recommendation was spot on. What else have you got?", at: "Sun 14:30" },
  ],
};

export const unreadSeed: Record<string, number> = { m1: 2, m2: 0, m5: 1 };

/** Members who have sent you a connection request. */
export const incomingRequests = ["m3", "m8"];

/** Members you're already connected with. */
export const connectedSeed = ["m1", "m2", "m5"];

export const cannedReplies = [
  "Haha, love that 😄",
  "Okay you've got my attention. Tell me more!",
  "That sounds brilliant. When are you free next week?",
  "Ha! I was not expecting that answer.",
  "Right, we definitely need to swap recommendations.",
];

export const allInterests = [
  "Live music", "Dinner dates", "Travel", "Festivals", "Dancing", "Wellness & spa", "Comedy", "Fitness", "Art & galleries",
  "Board games", "Cocktails", "Cinema", "Weekend getaways", "Foodie", "Theatre", "Hiking", "Gaming", "Book clubs",
];

export const lookingForOptions = ["Friendship", "Dating", "Casual connections", "Socials & events", "Just exploring"];

export const promptOptions = [
  "My ideal Sunday",
  "Green flag",
  "Two truths and a lie",
  "I'm happiest when",
  "First date idea",
  "Unpopular opinion",
  "We'll get along if",
  "Ask me about",
];

export const notificationsSeed = [
  { id: "n1", kind: "request", memberId: "m3", text: "sent you a connection request", at: "5 min ago", read: false },
  { id: "n2", kind: "photo", memberId: "m1", text: "asked to share private photos with you", at: "1 hr ago", read: false },
  { id: "n3", kind: "message", memberId: "m5", text: "sent you a message", at: "Sun", read: true },
  { id: "n4", kind: "view", memberId: "m7", text: "viewed your profile", at: "Sat", read: true },
] as const;
