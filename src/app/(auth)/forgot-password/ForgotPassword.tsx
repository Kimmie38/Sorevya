"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";
import { AuthHeading } from "@/components/auth/AuthShell";
import { DemoHint } from "@/components/auth/DemoHint";
import { SubmitButton, TextField } from "@/components/auth/fields";
import { ArrowLeft, Key, Mail } from "@/components/icons";
import { requestPasswordReset } from "@/lib/auth/api";
import { isValidEmail } from "@/lib/auth/validation";

export function ForgotPassword() {
  const [email, setEmail] = useState("");
  const [touched, setTouched] = useState(false);
  const [state, setState] = useState<"idle" | "loading" | "success">("idle");
  const [sent, setSent] = useState(false);

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setTouched(true);
    if (!isValidEmail(email)) return;
    setState("loading");
    await requestPasswordReset(email);
    setState("idle");
    setSent(true);
  };

  if (sent) {
    return (
      <div className="text-center">
        <div className="relative mx-auto mb-2 flex h-24 w-24 animate-pop items-center justify-center">
          <span className="absolute inset-0 animate-ping rounded-full bg-gold-300/20 [animation-duration:2.4s]" />
          <span className="bg-gradient-gold relative flex h-20 w-20 items-center justify-center rounded-full text-plum-950">
            <Mail size={34} />
          </span>
        </div>
        <AuthHeading
          title="Check your inbox"
          body={
            <>
              If there&apos;s an account for <strong className="text-cream-50">{email}</strong>, we&apos;ve sent a link to reset your password.
              It expires in 30 minutes.
            </>
          }
        />
        <div className="mt-8 animate-fade-up [animation-delay:200ms]">
          <Link
            href="/login"
            className="bg-gradient-gold btn-shine flex h-14 w-full items-center justify-center rounded-full text-[15px] font-bold text-plum-950"
          >
            Back to log in
          </Link>
        </div>
        <button type="button" onClick={() => setSent(false)} className="mt-5 text-sm font-semibold text-gold-300 hover:text-gold-200">
          Try a different email
        </button>
        <DemoHint>
          no email is sent. Open{" "}
          <Link href="/reset-password?token=demo" className="font-semibold text-royal-200 underline">
            the reset page
          </Link>{" "}
          to continue.
        </DemoHint>
      </div>
    );
  }

  return (
    <div>
      <Link href="/login" className="group mb-8 inline-flex items-center gap-2 text-sm font-semibold text-cream-300 hover:text-gold-200">
        <ArrowLeft size={16} className="transition-transform group-hover:-translate-x-1" /> Back to log in
      </Link>
      <span className="bg-gradient-royal mb-6 flex h-14 w-14 animate-pop items-center justify-center rounded-2xl text-cream-50">
        <Key size={26} />
      </span>
      <AuthHeading title="Forgot your password?" body="It happens. Enter your email and we'll send you a link to set a new one." />
      <form onSubmit={onSubmit} noValidate className="mt-8 space-y-5">
        <TextField
          label="Email address"
          type="email"
          icon={Mail}
          autoComplete="email"
          inputMode="email"
          autoFocus
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          error={touched && !isValidEmail(email) ? "Enter a valid email address." : null}
          valid={isValidEmail(email)}
        />
        <SubmitButton state={state}>Send reset link</SubmitButton>
      </form>
    </div>
  );
}
