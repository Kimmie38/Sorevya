/**
 * Auth API client.
 *
 * Two modes (see lib/api/client.ts):
 *  - Demo (default): simulated backend so the site can be shown without a server.
 *      Any email + password logs in, except the password "wrong". Email code: any 6 digits except 000000 (e.g. 246810).
 *  - Live (NEXT_PUBLIC_DEMO_MODE=false): calls the Sorevya API. The login itself is an httpOnly cookie set by the API;
 *      the copy kept in storage below is only the non-secret profile summary the UI shows.
 */

import { api, DEMO, HttpError } from "../api/client";
import { clearSession, readSession, writeSession, type Session } from "./session";

export class ApiError extends Error {
  constructor(
    message: string,
    public code: "invalid_credentials" | "rate_limited" | "invalid_code" | "email_taken" | "network" | "unknown" = "unknown",
    public retryAfter?: number,
  ) {
    super(message);
  }
}

/** Turn an API error into the ApiError the auth screens understand. */
function toApiError(e: unknown): ApiError {
  if (!(e instanceof HttpError)) return new ApiError("Something went wrong. Please try again.");
  const map: Record<string, ApiError["code"]> = {
    invalid_credentials: "invalid_credentials",
    rate_limited: "rate_limited",
    invalid_code: "invalid_code",
    code_expired: "invalid_code",
    email_taken: "email_taken",
    network: "network",
  };
  return new ApiError(e.message, map[e.code] ?? "unknown", typeof e.data.retryAfter === "number" ? e.data.retryAfter : undefined);
}

async function live<T>(fn: () => Promise<T>): Promise<T> {
  try {
    return await fn();
  } catch (e) {
    throw toApiError(e);
  }
}

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
const jitter = (base: number) => base + Math.round(Math.random() * 400);

/** The demo site has no server to check a staff password, so say so instead of treating staff as a new member. */
function noStaffInDemo(email: string) {
  const forAdmin = new URLSearchParams(window.location.search).get("next")?.startsWith("/admin");
  if (forAdmin || /^(admin|moderator)@/i.test(email.trim()))
    throw new ApiError("Admin login isn't available on this demo site. It isn't connected to the Sorevya server yet.", "unknown");
}

let failedLogins = 0;
let lockedUntil = 0;

/** GET /api/auth/session: refresh the cached session from the server (live mode). */
export async function refreshSession(): Promise<Session | null> {
  if (DEMO) return readSession();
  try {
    const { session } = await api<{ session: Session | null }>("/api/auth/session");
    if (session) writeSession(session);
    else clearSession();
    return session;
  } catch {
    return readSession(); // offline: keep what we have
  }
}

/** POST /api/auth/login */
export async function login(input: { email: string; password: string; remember: boolean }): Promise<Session> {
  if (!DEMO) {
    return live(async () => {
      const { session } = await api<{ session: Session }>("/api/auth/login", { body: input });
      writeSession(session, input.remember);
      return session;
    });
  }
  await wait(jitter(900));
  noStaffInDemo(input.email);
  const now = Date.now();
  if (lockedUntil > now) {
    throw new ApiError("Too many attempts. Please wait a moment and try again.", "rate_limited", Math.ceil((lockedUntil - now) / 1000));
  }
  if (input.password === "wrong") {
    failedLogins++;
    if (failedLogins >= 5) {
      failedLogins = 0;
      lockedUntil = now + 30_000;
      throw new ApiError("Too many attempts. Please wait a moment and try again.", "rate_limited", 30);
    }
    throw new ApiError("That email and password don't match. Check them and try again.", "invalid_credentials");
  }
  failedLogins = 0;
  const existing = readSession();
  const session: Session = existing?.email === input.email
    ? existing
    : {
        email: input.email,
        displayName: input.email.split("@")[0],
        profileType: "single",
        country: "GB",
        emailVerified: true,
        // Demo sign-in goes straight to the app; use Register to walk through every step.
        ageVerified: true,
        onboarded: true,
        profileComplete: false,
        privacySet: true,
        plan: "free",
        credits: 40,
      };
  session.role = "member"; // staff only exist in the real database
  writeSession(session, input.remember);
  return session;
}

/** POST /api/auth/magic-link */
export async function sendMagicLink(email: string) {
  if (!DEMO) return live(() => api("/api/auth/magic-link", { body: { email } }).then(() => undefined));
  await wait(jitter(800));
}

/** POST /api/auth/magic-link/consume (the link in the email opens /login?magic=TOKEN) */
export async function consumeMagicLink(token: string): Promise<Session> {
  return live(async () => {
    const { session } = await api<{ session: Session }>("/api/auth/magic-link/consume", { body: { token } });
    writeSession(session, true);
    return session;
  });
}

/** Registration stage 1 (see the registration document): everything here is required. */
export type RegisterInput = {
  firstName: string;
  email: string;
  password: string;
  confirmPassword: string;
  country: string;
  dob: string;
  acceptTerms: boolean;
  acceptPrivacy: boolean;
  acceptGuidelines: boolean;
  marketing: boolean;
};

/** POST /api/auth/register */
export async function register(input: RegisterInput): Promise<Session> {
  if (!DEMO) {
    return live(async () => {
      const { session } = await api<{ session: Session }>("/api/auth/register", { body: input });
      writeSession(session, true);
      return session;
    });
  }
  await wait(jitter(1200));
  noStaffInDemo(input.email);
  try {
    localStorage.removeItem("sorevya_demo_onboarding"); // fresh demo account, fresh profile
    localStorage.removeItem("sorevya_demo_platform");
  } catch {
    /* ignore */
  }
  if (input.email.toLowerCase().startsWith("taken@")) {
    throw new ApiError("An account already exists for that email. Try logging in instead.", "email_taken");
  }
  const session: Session = {
    email: input.email,
    firstName: input.firstName,
    displayName: input.firstName,
    profileType: "single",
    country: input.country,
    emailVerified: false,
    ageVerified: false,
    onboarded: false,
    profileComplete: false,
    privacySet: false,
    role: "member",
    plan: "free",
    credits: 0,
  };
  writeSession(session, true);
  return session;
}

/** POST /api/auth/verify-email */
export async function verifyEmailCode(code: string) {
  if (!DEMO) {
    return live(async () => {
      const { session } = await api<{ session: Session }>("/api/auth/verify-email", { body: { code } });
      writeSession(session);
    });
  }
  await wait(jitter(900));
  if (!/^\d{6}$/.test(code) || code === "000000") throw new ApiError("That code isn't right. Check your email and try again.", "invalid_code");
  const s = readSession();
  if (s) writeSession({ ...s, emailVerified: true });
}

/** POST /api/auth/resend-code */
export async function resendEmailCode() {
  if (!DEMO) return live(() => api("/api/auth/resend-code", { method: "POST" }).then(() => undefined));
  await wait(jitter(600));
}

/** POST /api/auth/forgot-password (always succeeds, so emails can't be probed) */
export async function requestPasswordReset(email: string) {
  if (!DEMO) return live(() => api("/api/auth/forgot-password", { body: { email } }).then(() => undefined));
  await wait(jitter(900));
}

/** POST /api/auth/reset-password */
export async function resetPassword(token: string, password: string) {
  if (!DEMO) return live(() => api("/api/auth/reset-password", { body: { token, password } }).then(() => undefined));
  await wait(jitter(1000));
}

export type Pose = "left" | "right" | "center";
export type AgeCheckResult = { status: "passed" | "review" | "failed"; message: string; retry: boolean };

/** Ready to take the live frames, or already settled: verified, or waiting for the safety team. */
export type AgeCheckStart = { status: "ready"; challengeId: string; poses: Pose[] } | { status: "passed" | "review" };

/** GET /api/age-assurance/status: is an earlier check still with the safety team? */
export async function ageCheckInReview() {
  if (DEMO) return false;
  return api<{ status: string }>("/api/age-assurance/status").then((r) => r.status === "review", () => false);
}

/** POST /api/age-check/challenge: a random order of head poses for the live check. */
export async function startAgeCheck(): Promise<AgeCheckStart> {
  if (DEMO) {
    await wait(jitter(400));
    const turns: Pose[] = Math.random() < 0.5 ? ["left", "right"] : ["right", "left"];
    return { status: "ready", challengeId: "demo", poses: Math.random() < 0.5 ? ["center", ...turns] : [turns[0], "center", turns[1]] };
  }
  return live(async () => {
    const r = await api<{ challengeId: string; poses: Pose[] } | { status: "passed" | "review"; session?: Session }>("/api/age-check/challenge", { method: "POST" });
    if ("poses" in r) return { status: "ready", ...r };
    if (r.session) writeSession(r.session);
    return { status: r.status };
  });
}

/**
 * POST /api/age-check/submit (multipart): the ID photo plus one live frame per pose.
 * Our own verifier reads the ID, checks the live frames and matches the faces; images are deleted after.
 */
export async function submitAgeCheck(challengeId: string, document: Blob, frames: Blob[]): Promise<AgeCheckResult> {
  if (DEMO) {
    await wait(jitter(3200));
    const s = readSession();
    if (s) writeSession({ ...s, ageVerified: true });
    return { status: "passed", message: "You're verified.", retry: false };
  }
  const form = new FormData();
  form.append("challengeId", challengeId);
  form.append("document", document, "document.jpg");
  frames.forEach((f, i) => form.append("frame", f, `frame${i}.jpg`));
  return live(async () => {
    const data = await api<AgeCheckResult & { session: Session | null }>("/api/age-check/submit", { form });
    if (data.session) writeSession(data.session);
    return { status: data.status, message: data.message, retry: data.retry };
  });
}

/** POST /api/auth/logout */
export async function logout() {
  if (!DEMO) await api("/api/auth/logout", { method: "POST" }).catch(() => {});
  else await wait(300);
  clearSession();
}

export { readSession };
export const DEMO_EMAIL_CODE = "246810";

/** Shows demo hints on the auth pages. Follows NEXT_PUBLIC_DEMO_MODE. */
export const DEMO_MODE = DEMO;
