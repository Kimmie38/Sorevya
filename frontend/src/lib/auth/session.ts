/**
 * Demo session store for the frontend mock.
 * In production the session lives in an httpOnly, Secure, SameSite cookie
 * set by the API: never in localStorage. Only this mock uses storage.
 */

/** Sorevya accounts are single, individual profiles only. */
export type ProfileType = "single";

export type Session = {
  email: string;
  displayName: string;
  profileType: ProfileType;
  emailVerified: boolean;
  ageVerified: boolean;
  profileComplete: boolean;
  privacySet: boolean;
  // Present when signed in against the real API
  id?: string;
  role?: "member" | "moderator" | "admin";
  plan?: "free" | "premium";
  photoId?: string | null;
};

/** Staff use /admin and members use /app. An account is one or the other. */
export const isStaff = (s: Session | null | undefined) => s?.role === "admin" || s?.role === "moderator";

/** Where to go after signing in. `next` is only followed within this site and within the person's own area. */
export function afterLogin(session: Session, next?: string | null) {
  const home = isStaff(session) ? "/admin" : "/app";
  if (!next || !/^\/(?![/\\])/.test(next)) return home;
  return /^\/admin(?=[/?#]|$)/.test(next) === isStaff(session) ? next : home;
}

const KEY = "sorevya_demo_session";

function store(persistent: boolean): Storage | null {
  try {
    return persistent ? window.localStorage : window.sessionStorage;
  } catch {
    return null;
  }
}

export function readSession(): Session | null {
  if (typeof window === "undefined") return null;
  for (const s of [store(true), store(false)]) {
    try {
      const raw = s?.getItem(KEY);
      if (raw) return JSON.parse(raw) as Session;
    } catch {
      /* ignore */
    }
  }
  return null;
}

export function writeSession(session: Session, persistent?: boolean) {
  if (typeof window === "undefined") return;
  // Keep the session in whichever store it already lives in, unless told otherwise
  let useLocal = persistent;
  if (useLocal === undefined) {
    try {
      useLocal = !!window.localStorage.getItem(KEY) || !window.sessionStorage.getItem(KEY);
    } catch {
      useLocal = false;
    }
  }
  try {
    store(!useLocal)?.removeItem(KEY);
    store(!!useLocal)?.setItem(KEY, JSON.stringify(session));
  } catch {
    /* storage unavailable: session lasts for this page only */
  }
  window.dispatchEvent(new Event("sorevya:session"));
}

export function clearSession() {
  try {
    window.localStorage.removeItem(KEY);
    window.sessionStorage.removeItem(KEY);
  } catch {
    /* ignore */
  }
  window.dispatchEvent(new Event("sorevya:session"));
}
