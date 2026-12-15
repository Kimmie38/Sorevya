"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { AuthHeading } from "@/components/auth/AuthShell";
import { DemoHint } from "@/components/auth/DemoHint";
import { FormAlert, OtpInput, SubmitButton } from "@/components/auth/fields";
import { Mail, RefreshCw } from "@/components/icons";
import { Confetti } from "@/components/ui/Confetti";
import { useToast } from "@/components/ui/Toast";
import { DEMO_EMAIL_CODE, resendEmailCode, verifyEmailCode } from "@/lib/auth/api";
import { useSession } from "@/lib/auth/useSession";

const RESEND_SECONDS = 45;

export function VerifyEmail() {
  const router = useRouter();
  const toast = useToast();
  const session = useSession();
  const [code, setCode] = useState("");
  const [state, setState] = useState<"idle" | "loading" | "success">("idle");
  const [error, setError] = useState<string | null>(null);
  const [cooldown, setCooldown] = useState(RESEND_SECONDS);

  useEffect(() => {
    if (cooldown <= 0) return;
    const id = setTimeout(() => setCooldown((s) => s - 1), 1000);
    return () => clearTimeout(id);
  }, [cooldown]);

  const submit = async (value = code) => {
    if (value.length !== 6 || state !== "idle") return;
    setState("loading");
    setError(null);
    try {
      await verifyEmailCode(value);
      setState("success");
      setTimeout(() => router.push("/verify-age"), 1800);
    } catch (err) {
      setState("idle");
      setError(err instanceof Error ? err.message : "That code didn't work.");
      setCode("");
    }
  };

  const resend = async () => {
    setCooldown(RESEND_SECONDS);
    await resendEmailCode();
    toast({ tone: "info", title: "New code sent", body: "It can take a minute to arrive. Check spam too." });
  };

  const masked = session?.email ? session.email.replace(/^(.{2}).*(@.*)$/, "$1•••$2") : "your email";

  return (
    <div className="text-center">
      {state === "success" && <Confetti />}
      <div className="relative mx-auto mb-2 flex h-24 w-24 items-center justify-center">
        <span className={`absolute inset-0 rounded-full ${state === "success" ? "animate-ping bg-emerald-400/30" : "animate-glow bg-gold-300/20"}`} />
        <span
          className={`relative flex h-20 w-20 items-center justify-center rounded-full transition-all duration-500 ${
            state === "success" ? "scale-110 bg-emerald-400 text-plum-950" : "bg-gradient-gold text-plum-950"
          }`}
        >
          {state === "success" ? (
            <svg viewBox="0 0 24 24" className="h-10 w-10" fill="none" stroke="currentColor" strokeWidth={3}>
              <path d="m5 12.5 4.5 4.5L19 7.5" strokeDasharray="60" className="animate-draw" />
            </svg>
          ) : (
            <Mail size={36} className="animate-float" />
          )}
        </span>
      </div>

      <AuthHeading
        title={state === "success" ? "Email confirmed!" : "Check your email"}
        body={
          state === "success" ? (
            "Nice one. Next: a quick age check to unlock everything."
          ) : (
            <>
              We sent a 6-digit code to <strong className="text-cream-50">{masked}</strong>. Enter it below.
            </>
          )
        }
      />

      <div className="mt-9 animate-fade-up [animation-delay:120ms]">
        <OtpInput
          value={code}
          onChange={(v) => {
            setCode(v);
            if (error) setError(null);
          }}
          onComplete={(v) => submit(v)}
          error={!!error}
          success={state === "success"}
          disabled={state !== "idle"}
        />
      </div>

      {error && (
        <div className="mt-5 text-left">
          <FormAlert>{error}</FormAlert>
        </div>
      )}

      <div className="mt-8">
        <SubmitButton type="button" state={state} disabled={code.length !== 6} onClick={() => submit()}>
          Verify email
        </SubmitButton>
      </div>

      <div className="mt-6 text-sm text-cream-300">
        Didn&apos;t get it?{" "}
        {cooldown > 0 ? (
          <span className="text-cream-500">
            Resend in <span className="tabular-nums text-cream-100">0:{String(cooldown).padStart(2, "0")}</span>
          </span>
        ) : (
          <button type="button" onClick={resend} className="inline-flex items-center gap-1.5 font-semibold text-gold-300 hover:text-gold-200">
            <RefreshCw size={14} /> Resend code
          </button>
        )}
      </div>

      <DemoHint>use {DEMO_EMAIL_CODE} (any 6 digits work except 000000). Try pasting it.</DemoHint>
    </div>
  );
}
