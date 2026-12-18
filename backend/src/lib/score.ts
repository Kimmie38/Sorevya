/** Match score 0–99 from shared interests, shared goals, distance and trust signals. */
export function matchScore(
  them: { interests: string[]; looking_for: string[]; miles: number | null; verified: boolean; online: boolean },
  me: { interests: string[]; looking_for: string[] },
) {
  const shared = them.interests.filter((i) => me.interests.includes(i)).length;
  const goals = them.looking_for.filter((l) => me.looking_for.includes(l)).length;
  const near = them.miles == null ? 0.3 : Math.max(0, 1 - them.miles / 25);
  const raw = 40 + shared * 12 + goals * 10 + near * 14 + (them.verified ? 6 : 0) + (them.online ? 3 : 0);
  return Math.min(99, Math.round(raw));
}
