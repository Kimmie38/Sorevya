/**
 * Sample "Moments" (photo posts) for the demo feed.
 * Replace with GET /api/feed and GET /api/members/:id/moments.
 */
import type { Scene } from "@/components/app/MomentArt";

export type Audience = "everyone" | "matches";

export type Comment = { id: string; by: string; text: string; at: string };

export type Post = {
  id: string;
  by: string; // member id, or "me"
  scene?: Scene; // demo artwork
  url?: string; // real upload (object URL in the demo)
  caption: string;
  at: string;
  audience: Audience;
  likes: number;
  comments: Comment[];
  status?: "scanning" | "live";
  /** Live mode: total comments on the server (comments[] may hold only the latest few) */
  commentCount?: number;
  /** Live mode: a "matches only" moment you can't open yet */
  locked?: boolean;
};

export const postsSeed: Post[] = [
  {
    id: "p1", by: "m2", scene: "brunch", caption: "Sunday brunch in the Northern Quarter. The pancakes were worth the queue 🥞", at: "25 min ago", audience: "everyone", likes: 48,
    comments: [
      { id: "c1", by: "m10", text: "Which place?? I need this", at: "20 min ago" },
      { id: "c2", by: "m2", text: "Federal! Go early 😄", at: "18 min ago" },
    ],
  },
  { id: "p2", by: "m1", scene: "gig", caption: "Front row at the Fleece last night. My ears are still ringing 🎶", at: "1 hr ago", audience: "everyone", likes: 73, comments: [{ id: "c3", by: "m7", text: "Jealous! Who was playing?", at: "50 min ago" }] },
  { id: "p3", by: "m8", scene: "coffee", caption: "Found the best flat white in Cardiff. Fight me.", at: "2 hr ago", audience: "everyone", likes: 31, comments: [] },
  { id: "p4", by: "m11", scene: "sunset", caption: "Tynemouth at golden hour. Who's up for a coastal walk?", at: "3 hr ago", audience: "everyone", likes: 92, comments: [{ id: "c4", by: "m9", text: "Stunning 😍", at: "2 hr ago" }] },
  { id: "p5", by: "m4", scene: "pizza", caption: "Day off, so obviously I made pizza from scratch. Chef's kiss.", at: "5 hr ago", audience: "matches", likes: 40, comments: [] },
  { id: "p6", by: "m7", scene: "beach", caption: "Escaped to the seaside for the weekend ☀️", at: "Yesterday", audience: "everyone", likes: 64, comments: [] },
  { id: "p7", by: "m5", scene: "books", caption: "New book haul. Recommendations welcome, I have no self-control 📚", at: "Yesterday", audience: "everyone", likes: 27, comments: [{ id: "c5", by: "m3", text: "Read the top one! So good", at: "Yesterday" }] },
  { id: "p8", by: "m10", scene: "city", caption: "Liverpool lights from the rooftop. Set starts at 10 🎧", at: "Yesterday", audience: "everyone", likes: 55, comments: [] },
  { id: "p9", by: "m3", scene: "cocktail", caption: "Friday plans: comedy night then cocktails 🍸", at: "2 days ago", audience: "matches", likes: 38, comments: [] },
  { id: "p10", by: "m9", scene: "hike", caption: "Highlands with zero signal. Bliss.", at: "3 days ago", audience: "everyone", likes: 81, comments: [] },
  { id: "p11", by: "m2", scene: "karaoke", caption: "Karaoke warm-up drinks 🎤", at: "3 days ago", audience: "matches", likes: 22, comments: [] },
  { id: "p12", by: "m1", scene: "walk", caption: "Weekend walk up Leigh Woods.", at: "4 days ago", audience: "everyone", likes: 19, comments: [] },
];

/** Demo: members who have already liked you, so liking them back is a match. */
export const likesYou = ["m3", "m7", "m8", "m11", "m4"];
