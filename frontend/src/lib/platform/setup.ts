/**
 * The set-up screens after the age check (registration document, stages 3–9).
 * Required: account type, display name, city. Everything else is optional and can be changed later.
 */
import { api, DEMO, HttpError } from "../api/client";
import { readSession, writeSession, type ProfileType, type Session } from "../auth/session";
import { readOnboarding } from "../onboarding";
import { demoStore, saveDemo, wait } from "./demo";

export const GENDERS = [
  ["woman", "Woman"],
  ["man", "Man"],
  ["non_binary", "Non-binary"],
  ["trans_woman", "Trans woman"],
  ["trans_man", "Trans man"],
  ["other", "Another identity"],
  ["prefer_not", "Prefer not to say"],
] as const;
export const ORIENTATIONS = [
  ["straight", "Straight"],
  ["gay", "Gay"],
  ["lesbian", "Lesbian"],
  ["bisexual", "Bisexual"],
  ["pansexual", "Pansexual"],
  ["queer", "Queer"],
  ["asexual", "Asexual"],
  ["questioning", "Questioning"],
  ["prefer_not", "Prefer not to say"],
] as const;
export const RELATIONSHIP_STATUSES = [
  ["single", "Single"],
  ["in_relationship", "In a relationship"],
  ["married", "Married"],
  ["open_relationship", "Open relationship"],
  ["separated", "Separated"],
  ["divorced", "Divorced"],
  ["widowed", "Widowed"],
  ["its_complicated", "It's complicated"],
  ["prefer_not", "Prefer not to say"],
] as const;
export const CONNECTION_TYPES = ["Friendship", "Dating", "Romantic relationship", "Social networking", "Couple connections", "Lifestyle networking", "Consensual non-monogamy"] as const;
export const RELATIONSHIP_PREFS = ["Monogamous", "Open to non-monogamy", "Long-term", "Short-term", "Taking it slow", "Not sure yet"];
export const LANGUAGES = ["English", "Welsh", "Gaelic", "Irish", "French", "Spanish", "Portuguese", "Italian", "German", "Polish", "Romanian", "Arabic", "Urdu", "Hindi", "Punjabi", "Bengali", "Gujarati", "Tamil", "Mandarin", "Cantonese", "Yoruba", "Igbo", "Hausa", "Swahili", "Somali", "Turkish", "Greek", "BSL"];

export const label = (list: readonly (readonly [string, string])[], v: string | null | undefined) => list.find(([k]) => k === v)?.[1] ?? "";

export type Details = {
  displayName: string;
  city: string;
  gender: string | null;
  relationshipStatus: string | null;
  languages: string[];
  bio: string;
  interests: string[];
  lookingFor: string[];
  interestedIn: ("singles" | "couples" | "groups")[];
  ageMin: number;
  ageMax: number;
  maxKm: number;
  connectionTypes: string[];
  relationshipPrefs: string[];
  /** Special-category data: only saved with explicit consent */
  orientation: string | null;
  orientationConsent: boolean;
  showOrientation: boolean;
};
export type PrivacyPrefs = {
  visibility: "everyone" | "members" | "restricted";
  location: "area" | "approximate" | "hidden";
  showOnline: boolean;
  whoCanMessage: "verified" | "connections";
  showInSearch: boolean;
  notifyEmail: boolean;
  notifyInApp: boolean;
  notifyPush: boolean;
};

export const DEFAULT_DETAILS: Details = {
  displayName: "",
  city: "",
  gender: null,
  relationshipStatus: null,
  languages: ["English"],
  bio: "",
  interests: [],
  lookingFor: [],
  interestedIn: ["singles"],
  ageMin: 18,
  ageMax: 60,
  maxKm: 50,
  connectionTypes: [],
  relationshipPrefs: [],
  orientation: null,
  orientationConsent: false,
  showOrientation: false,
};
/** Privacy-friendly defaults (registration document, stage 6). */
export const DEFAULT_PRIVACY: PrivacyPrefs = {
  visibility: "members",
  location: "approximate",
  showOnline: true,
  whoCanMessage: "verified",
  showInSearch: true,
  notifyEmail: true,
  notifyInApp: true,
  notifyPush: true,
};

async function refresh() {
  const { session } = await api<{ session: Session | null }>("/api/auth/session");
  if (session) writeSession(session);
  return session;
}

export async function loadDetails(): Promise<{ details: Details; privacy: PrivacyPrefs }> {
  const s = readSession();
  if (!DEMO) {
    const r = await api<{ session: Session; profile: Partial<Details> & { city: string | null }; privacy: Partial<PrivacyPrefs> }>("/api/me");
    return {
      details: { ...DEFAULT_DETAILS, ...r.profile, city: r.profile.city ?? "", displayName: r.session.displayName, orientationConsent: !!r.profile.orientationConsent },
      privacy: { ...DEFAULT_PRIVACY, ...r.privacy },
    };
  }
  const o = readOnboarding();
  const store = demoStore();
  return {
    details: { ...DEFAULT_DETAILS, displayName: o?.displayName || s?.displayName || "", city: o?.city ?? "", bio: o?.bio ?? "", interests: o?.interests ?? [], lookingFor: o?.lookingFor ?? [], ...(store.details as Partial<Details>) },
    privacy: { ...DEFAULT_PRIVACY, ...(store.privacy as Partial<PrivacyPrefs>) },
  };
}

export async function setAccountType(type: ProfileType) {
  if (!DEMO) {
    const { session } = await api<{ session: Session }>("/api/me/account-type", { body: { type } });
    writeSession(session);
    return;
  }
  await wait(250);
  const s = readSession();
  if (s) writeSession({ ...s, profileType: type });
}

/** Save the profile part. Orientation needs `orientationConsent: true`; withdrawing consent deletes it. */
export async function saveDetails(d: Details) {
  if (!d.displayName.trim() || d.displayName.trim().length < 2) throw new HttpError("Please add a display name.", 400, "name_required");
  if (!d.city.trim()) throw new HttpError("Please add your city or town.", 400, "city_required");
  if (!DEMO) {
    await api("/api/me/profile", {
      method: "PATCH",
      body: {
        displayName: d.displayName.trim(),
        city: d.city.trim(),
        bio: d.bio.trim(),
        interests: d.interests,
        lookingFor: d.lookingFor,
        gender: d.gender,
        relationshipStatus: d.relationshipStatus,
        languages: d.languages,
        interestedIn: d.interestedIn,
        ageMin: d.ageMin,
        ageMax: d.ageMax,
        maxKm: d.maxKm,
        connectionTypes: d.connectionTypes,
        relationshipPrefs: d.relationshipPrefs,
        showOrientation: d.orientationConsent ? d.showOrientation : false,
        ...(d.orientationConsent ? (d.orientation ? { orientation: d.orientation, orientationConsent: true } : {}) : { orientationConsent: false }),
      },
    });
    return;
  }
  await wait(350);
  const o = readOnboarding();
  try {
    localStorage.setItem(
      "sorevya_demo_onboarding",
      JSON.stringify({ photo: null, prompt: null, ...(o ?? {}), displayName: d.displayName, city: d.city, bio: d.bio, interests: d.interests, lookingFor: d.lookingFor }),
    );
  } catch {
    /* ignore */
  }
  const { displayName: _n, city: _c, bio: _b, interests: _i, lookingFor: _l, ...extra } = d;
  saveDemo((s) => (s.details = d.orientationConsent ? extra : { ...extra, orientation: null, showOrientation: false }));
  const s = readSession();
  if (s) writeSession({ ...s, displayName: d.displayName.trim() });
}

export async function savePrivacy(p: PrivacyPrefs) {
  if (!DEMO) {
    await api("/api/me/privacy", { method: "PATCH", body: p });
    return;
  }
  await wait(250);
  saveDemo((s) => (s.privacy = p));
  const sess = readSession();
  if (sess) writeSession({ ...sess, privacySet: true });
}

export async function uploadProfilePhoto(blob: Blob, dataUrl: string) {
  if (!DEMO) {
    const form = new FormData();
    form.append("file", blob, "profile.jpg");
    await api("/api/me/photos", { form });
    return;
  }
  const o = readOnboarding();
  try {
    localStorage.setItem("sorevya_demo_onboarding", JSON.stringify({ displayName: "", bio: "", city: "", interests: [], lookingFor: [], prompt: null, ...(o ?? {}), photo: dataUrl }));
  } catch {
    /* demo storage full: carry on without saving the photo */
  }
}

/** Finish set-up (needs a city). Opens the app. */
export async function finishSetup() {
  if (!DEMO) {
    await api("/api/me/setup-done", { method: "POST" });
    return refresh();
  }
  await wait(300);
  const s = readSession();
  if (s) writeSession({ ...s, onboarded: true, privacySet: true });
  return readSession();
}
