/** Client-side validation helpers. The backend must re-validate everything. */

export const MIN_AGE = 18;

export function isValidEmail(email: string) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email.trim());
}

export type PasswordRule = { id: string; label: string; test: (pw: string) => boolean };

export const passwordRules: PasswordRule[] = [
  { id: "length", label: "At least 10 characters", test: (pw) => pw.length >= 10 },
  { id: "upper", label: "An uppercase letter", test: (pw) => /[A-Z]/.test(pw) },
  { id: "lower", label: "A lowercase letter", test: (pw) => /[a-z]/.test(pw) },
  { id: "number", label: "A number", test: (pw) => /\d/.test(pw) },
  { id: "symbol", label: "A symbol (e.g. ! ? # @)", test: (pw) => /[^A-Za-z0-9]/.test(pw) },
];

const common = ["password", "sorevya", "qwerty", "123456", "letmein", "iloveyou", "welcome"];

/** 0 (empty) → 4 (strong). */
export function passwordStrength(pw: string): { score: 0 | 1 | 2 | 3 | 4; label: string } {
  if (!pw) return { score: 0, label: "" };
  const passed = passwordRules.filter((r) => r.test(pw)).length;
  let score = Math.max(1, passed - 1) as 1 | 2 | 3 | 4;
  if (pw.length >= 14 && passed === 5) score = 4;
  if (common.some((c) => pw.toLowerCase().includes(c))) score = Math.min(score, 1) as 1;
  const labels = ["", "Weak", "Fair", "Good", "Strong"];
  return { score, label: labels[score] };
}

export function isPasswordValid(pw: string) {
  return passwordRules.every((r) => r.test(pw)) && passwordStrength(pw).score >= 3;
}

/** Age in whole years on `today` for an ISO date string (yyyy-mm-dd). */
export function ageFrom(isoDate: string, today = new Date()) {
  const d = new Date(isoDate + "T00:00:00");
  if (Number.isNaN(d.getTime())) return NaN;
  let age = today.getFullYear() - d.getFullYear();
  const m = today.getMonth() - d.getMonth();
  if (m < 0 || (m === 0 && today.getDate() < d.getDate())) age--;
  return age;
}

/** Latest date of birth allowed (yyyy-mm-dd) for someone who is MIN_AGE today. */
export function latestAllowedDob(today = new Date()) {
  const d = new Date(today.getFullYear() - MIN_AGE, today.getMonth(), today.getDate());
  return d.toISOString().slice(0, 10);
}

export function isValidDisplayName(name: string) {
  return /^[\p{L}\p{N} '&.-]{2,30}$/u.test(name.trim());
}
