/**
 * "Set up your profile" step after sign-up. Every part is optional; whatever is filled in is saved
 * to the profile (API when live, this browser in demo mode) and can be finished later in Profile.
 */
import { api, DEMO } from "./api/client";
import { readSession, writeSession, type Session } from "./auth/session";

export type OnboardingData = {
  displayName: string;
  photo: string | null; // data URL (demo) / preview of the file being uploaded
  bio: string;
  city: string;
  interests: string[];
  lookingFor: string[];
  prompt: { q: string; a: string } | null;
};

const KEY = "sorevya_demo_onboarding";

/** Demo: the saved answers, used to fill in "My profile". */
export function readOnboarding(): OnboardingData | null {
  try {
    const raw = localStorage.getItem(KEY);
    return raw ? (JSON.parse(raw) as OnboardingData) : null;
  } catch {
    return null;
  }
}

/** Shrink a photo in the browser before saving / uploading (keeps demo storage small, uploads quick). */
export async function shrinkPhoto(file: File, max = 900): Promise<{ dataUrl: string; blob: Blob }> {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const i = new Image();
      i.onload = () => resolve(i);
      i.onerror = reject;
      i.src = url;
    });
    const scale = Math.min(1, max / Math.max(img.width, img.height));
    const c = document.createElement("canvas");
    c.width = Math.round(img.width * scale);
    c.height = Math.round(img.height * scale);
    c.getContext("2d")!.drawImage(img, 0, 0, c.width, c.height);
    const dataUrl = c.toDataURL("image/jpeg", 0.85);
    const blob = await new Promise<Blob>((r) => c.toBlob((b) => r(b!), "image/jpeg", 0.85));
    return { dataUrl, blob };
  } finally {
    URL.revokeObjectURL(url);
  }
}

const complete = (d: OnboardingData) => !!d.photo && d.bio.trim().length >= 20 && d.interests.length >= 3 && !!d.city.trim();

export async function saveOnboarding(d: OnboardingData, photoBlob: Blob | null) {
  if (DEMO) {
    try {
      localStorage.setItem(KEY, JSON.stringify(d));
    } catch {
      /* storage full: keep going without the photo */
      try {
        localStorage.setItem(KEY, JSON.stringify({ ...d, photo: null }));
      } catch {
        /* ignore */
      }
    }
    const s = readSession();
    if (s) writeSession({ ...s, displayName: d.displayName.trim() || s.displayName, profileComplete: complete(d) });
    return;
  }

  const prompts = d.prompt && d.prompt.a.trim() ? [d.prompt] : undefined;
  const body: Record<string, unknown> = {
    displayName: d.displayName.trim() || undefined,
    bio: d.bio.trim(),
    interests: d.interests,
    lookingFor: d.lookingFor,
    city: d.city.trim() || null,
  };
  if (prompts) body.prompts = prompts;
  await api("/api/me/profile", { method: "PATCH", body });
  if (photoBlob) {
    const form = new FormData();
    form.append("file", photoBlob, "profile.jpg");
    await api("/api/me/photos", { form });
  }
  const { session } = await api<{ session: Session }>("/api/auth/session");
  if (session) writeSession(session);
}
