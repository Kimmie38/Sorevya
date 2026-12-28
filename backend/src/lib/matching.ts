/**
 * Sorevya AI match suggestions: who fits whom, using only what members chose to share.
 * Sexual orientation and gender are used only when the member gave them (orientation needs explicit consent).
 * Everything here is plain scoring the member can understand; each suggestion says why it was made.
 */

export type Seeker = {
  accountType: "single" | "couple" | "group";
  age: number;
  gender: string | null;
  orientation: string | null; // null = not shared
  interestedIn: string[]; // singles / couples / groups
  ageMin: number;
  ageMax: number;
  interests: string[];
  lookingFor: string[];
  connectionTypes: string[];
  languages: string[];
};
export type Candidate = Seeker & { km: number | null; verified: boolean; online: boolean; sponsored: boolean };

const ACCOUNT_TO_INTEREST = { single: "singles", couple: "couples", group: "groups" } as const;
const FRIENDLY = new Set(["Friendship", "Social networking"]);

const WOMEN = new Set(["woman", "trans_woman"]);
const MEN = new Set(["man", "trans_man"]);

/** Which genders someone's orientation points to. null = anyone / not known. */
function seeks(orientation: string | null, gender: string | null): ((g: string | null) => boolean) | null {
  if (!orientation || !gender || orientation === "prefer_not" || orientation === "questioning") return null;
  if (["bisexual", "pansexual", "queer", "asexual"].includes(orientation)) return null;
  const isWoman = WOMEN.has(gender);
  const isMan = MEN.has(gender);
  if (orientation === "lesbian") return (g) => g == null || WOMEN.has(g) || g === "non_binary";
  if (orientation === "gay") return (g) => g == null || (isMan ? MEN.has(g) : isWoman ? WOMEN.has(g) : true) || g === "non_binary";
  if (orientation === "straight") return (g) => g == null || (isMan ? WOMEN.has(g) : isWoman ? MEN.has(g) : true);
  return null;
}

const overlap = (a: string[], b: string[]) => a.filter((x) => b.includes(x));

/** Romance-type connections only: if both only want friendship, orientation doesn't matter. */
const romanceIn = (types: string[]) => types.length === 0 || types.some((t) => !FRIENDLY.has(t));

export type Suggestion = { score: number; reasons: string[] };

/** Returns null when they don't fit at all (wrong account type, outside age range or radius, orientation mismatch). */
export function suggest(me: Seeker, them: Candidate, radiusKm: number): Suggestion | null {
  if (them.km != null && them.km > radiusKm) return null;
  // Both sides must want to meet the other's kind of profile.
  if (!me.interestedIn.includes(ACCOUNT_TO_INTEREST[them.accountType])) return null;
  if (!them.interestedIn.includes(ACCOUNT_TO_INTEREST[me.accountType])) return null;
  // Age ranges both ways.
  if (them.age < me.ageMin || them.age > me.ageMax) return null;
  if (me.age < them.ageMin || me.age > them.ageMax) return null;
  // Orientation both ways, only for romantic connections and only for single profiles.
  const romantic = romanceIn(me.connectionTypes) && romanceIn(them.connectionTypes);
  if (romantic && me.accountType === "single" && them.accountType === "single") {
    const mine = seeks(me.orientation, me.gender);
    const theirs = seeks(them.orientation, them.gender);
    if (mine && !mine(them.gender)) return null;
    if (theirs && !theirs(me.gender)) return null;
  }

  const reasons: string[] = [];
  let score = 30;
  const sharedInterests = overlap(me.interests, them.interests);
  score += Math.min(4, sharedInterests.length) * 8;
  if (sharedInterests.length) reasons.push(sharedInterests.length === 1 ? `You both like ${sharedInterests[0].toLowerCase()}` : `${sharedInterests.length} shared interests`);
  const sharedTypes = overlap(me.connectionTypes, them.connectionTypes);
  score += Math.min(2, sharedTypes.length) * 9;
  if (sharedTypes.length) reasons.push(`Both open to ${sharedTypes[0].toLowerCase()}`);
  const sharedGoals = overlap(me.lookingFor, them.lookingFor);
  score += Math.min(2, sharedGoals.length) * 5;
  if (!sharedTypes.length && sharedGoals.length) reasons.push(`Both looking for ${sharedGoals[0].toLowerCase()}`);
  const langs = overlap(me.languages, them.languages).filter((l) => l.toLowerCase() !== "english");
  if (langs.length) (score += 4), reasons.push(`Both speak ${langs[0]}`);
  if (them.km != null) {
    score += Math.max(0, 12 * (1 - them.km / radiusKm));
    reasons.push(them.km < 2 ? "Very close to you" : `About ${Math.round(them.km)} km away`);
  }
  if (them.verified) score += 4;
  if (them.online) score += 3;
  return { score: Math.min(99, Math.round(score)), reasons: reasons.slice(0, 3) };
}
