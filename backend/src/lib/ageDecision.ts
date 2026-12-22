/**
 * Turns the verifier's findings into pass / review / fail.
 * Kept separate (no database, no network) so the rules are easy to read and test.
 */
import { ageOn } from "./age.js";

export type VerifierResult = {
  document: { kind: string; birthDate: string | null; expiryDate: string | null; country: string | null; checks: Record<string, boolean>; valid: boolean };
  liveness: { passed: boolean; reason?: string | null };
  face: { passed: boolean; score?: number; reason?: string };
};

export type Decision = { status: "passed" | "review" | "failed"; reasons: string[]; retry: boolean; message: string };

export function decide(v: VerifierResult, claimedDob: string, today = new Date()): Decision {
  const reasons: string[] = [];
  const doc = v.document;

  // Under 18 on the document: hard stop, never reviewed into a pass.
  if (doc.birthDate && ageOn(doc.birthDate, today) < 18) {
    return { status: "failed", reasons: ["under_18"], retry: false, message: "Sorevya is only for adults aged 18 and over." };
  }
  // A photo or video instead of a live person: try again (lighting, follow the prompts).
  if (!v.liveness.passed && v.liveness.reason !== "engine_unavailable") {
    return {
      status: "failed",
      reasons: [`liveness_${v.liveness.reason ?? "failed"}`],
      retry: true,
      message: "We couldn't confirm the live check. Use good light, keep your face in the oval and turn when asked.",
    };
  }
  if (doc.kind === "unknown" || !doc.birthDate) {
    return { status: "failed", reasons: ["document_unreadable"], retry: true, message: "We couldn't read your ID. Lay it flat in good light with all four corners in the frame." };
  }
  if (doc.checks.not_expired === false) {
    return { status: "failed", reasons: ["document_expired"], retry: true, message: "That ID has expired. Please use one that's in date." };
  }

  if (!doc.valid) reasons.push("document_checks_failed");
  if (doc.birthDate !== claimedDob) reasons.push("dob_mismatch");
  if (!v.face.passed && v.liveness.reason !== "engine_unavailable") reasons.push(v.face.reason ? `face_${v.face.reason}` : "face_mismatch");
  if (v.liveness.reason === "engine_unavailable") reasons.push("engine_unavailable");

  if (reasons.length === 0) return { status: "passed", reasons: [], retry: false, message: "You're verified." };
  // Anything doubtful goes to a person, not an automatic yes.
  return {
    status: "review",
    reasons,
    retry: false,
    message: "Thanks! A member of our safety team will check this, usually within a few hours. We'll email you.",
  };
}
