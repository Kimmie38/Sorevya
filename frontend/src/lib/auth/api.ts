/**
 * Auth API client.
 *
 * ⚠️ FRONTEND MOCK. Every function here simulates the backend so the UI
 * can be built and demoed now. When the API exists, replace each body
 * with a `fetch` to the matching endpoint (suggested paths in comments);
 * the components only depend on these signatures.
 *
 * Demo behaviour:
 *  - Any email + a valid password logs in, except the password "wrong".
 *  - Email codes: any 6 digits work except 000000. (Demo code: 246810)
 *  - Age check always passes after a short delay.
 */

import { clearSession, readSession, writeSession, type Session, type ProfileType } from "./session";

export class ApiError extends Error {
  constructor(
    message: string,
    public code: "invalid_credentials" | "rate_limited" | "invalid_code" | "email_taken" | "network" | "unknown" = "unknown",
    public retryAfter?: number,
  ) {
    super(message);
  }
}

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
const jitter = (base: number) => base + Math.round(Math.random() * 400);

let failedLogins = 0;
let lockedUntil = 0;

/** POST /api/auth/login */
export async function login(input: { email: string; password: string; remember: boolean }): Promise<Session> {
  await wait(jitter(900));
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
        emailVerified: true,
        ageVerified: false,
        profileComplete: false,
        privacySet: false,
      };
  writeSession(session, input.remember);
  return session;
}

/** POST /api/auth/magic-link */
export async function sendMagicLink(_email: string) {
  await wait(jitter(800));
}

export type RegisterInput = {
  profileType: ProfileType;
  displayName: string;
  email: string;
  password: string;
  dob: string;
  lookingFor: string[];
  interests: string[];
  marketing: boolean;
};

/** POST /api/auth/register */
export async function register(input: RegisterInput): Promise<Session> {
  await wait(jitter(1200));
  if (input.email.toLowerCase().startsWith("taken@")) {
    throw new ApiError("An account already exists for that email. Try logging in instead.", "email_taken");
  }
  const session: Session = {
    email: input.email,
    displayName: input.displayName,
    profileType: input.profileType,
    emailVerified: false,
    ageVerified: false,
    profileComplete: false,
    privacySet: false,
  };
  writeSession(session, true);
  return session;
}

/** POST /api/auth/verify-email */
export async function verifyEmailCode(code: string) {
  await wait(jitter(900));
  if (!/^\d{6}$/.test(code) || code === "000000") throw new ApiError("That code isn't right. Check your email and try again.", "invalid_code");
  const s = readSession();
  if (s) writeSession({ ...s, emailVerified: true });
}

/** POST /api/auth/resend-code */
export async function resendEmailCode() {
  await wait(jitter(600));
}

/** POST /api/auth/forgot-password (always succeeds, so emails can't be probed) */
export async function requestPasswordReset(_email: string) {
  await wait(jitter(900));
}

/** POST /api/auth/reset-password */
export async function resetPassword(_token: string, _password: string) {
  await wait(jitter(1000));
}

/** POST /api/age-assurance/session → provider SDK → webhook. Only the result is stored. */
export type Pose = "left" | "right" | "center";
export type AgeCheckResult = { status: "passed" | "review" | "failed"; message: string; retry: boolean };

/** POST /api/age-check/challenge: a random order of head poses for the live check. */
export async function startAgeCheck(): Promise<{ challengeId: string; poses: Pose[] }> {
  if (DEMO_MODE) {
    await wait(jitter(400));
    const turns: Pose[] = Math.random() < 0.5 ? ["left", "right"] : ["right", "left"];
    return { challengeId: "demo", poses: Math.random() < 0.5 ? ["center", ...turns] : [turns[0], "center", turns[1]] };
  }
  const res = await fetch("/api/age-check/challenge", { method: "POST", credentials: "include" });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiError(data.message ?? "Couldn't start the check", res.status === 429 ? "rate_limited" : "unknown");
  return data;
}

/**
 * POST /api/age-check/submit (multipart): the ID photo plus one live frame per pose.
 * Our own verifier reads the ID, checks the live frames and matches the faces; images are deleted after.
 */
export async function submitAgeCheck(challengeId: string, document: Blob, frames: Blob[]): Promise<AgeCheckResult> {
  if (DEMO_MODE) {
    await wait(jitter(3200));
    const s = readSession();
    if (s) writeSession({ ...s, ageVerified: true });
    return { status: "passed", message: "You're verified.", retry: false };
  }
  const form = new FormData();
  form.append("challengeId", challengeId);
  form.append("document", document, "document.jpg");
  frames.forEach((f, i) => form.append("frame", f, `frame${i}.jpg`));
  const res = await fetch("/api/age-check/submit", { method: "POST", body: form, credentials: "include" });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiError(data.message ?? "Something went wrong. Please try again.", res.status === 429 ? "rate_limited" : "unknown");
  if (data.session) writeSession(data.session);
  return { status: data.status, message: data.message, retry: data.retry };
}

/** POST /api/auth/logout */
export async function logout() {
  await wait(300);
  clearSession();
}

export { readSession };
export const DEMO_EMAIL_CODE = "246810";

/** Shows demo hints on the auth pages. Set to false once the real API is wired up. */
export const DEMO_MODE = true;
