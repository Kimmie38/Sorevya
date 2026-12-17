import type { Member } from "./mock/data";

/** Demo match score (0–100) from shared interests, what you're looking for and distance. Server-side in production. */
export function matchScore(m: Member, me: { interests: string[]; lookingFor: string[] }) {
  const mine = me.interests.length ? me.interests : ["Live music", "Travel", "Comedy", "Foodie"];
  const want = me.lookingFor.length ? me.lookingFor : ["Dating"];
  const shared = m.interests.filter((i) => mine.includes(i)).length;
  const goals = m.lookingFor.filter((l) => want.includes(l)).length;
  const near = Math.max(0, 1 - m.miles / 25);
  const raw = 40 + shared * 12 + goals * 10 + near * 14 + (m.verified ? 6 : 0) + (m.online ? 3 : 0);
  return Math.min(99, Math.round(raw));
}

export function sharedInterests(m: Member, me: { interests: string[] }) {
  const mine = me.interests.length ? me.interests : ["Live music", "Travel", "Comedy", "Foodie"];
  return m.interests.filter((i) => mine.includes(i));
}
