"use client";

import Link from "next/link";
import { useEffect, useState, type FormEvent } from "react";
import { AuthHeading } from "@/components/auth/AuthShell";
import { FormAlert, PasswordField, SubmitButton } from "@/components/auth/fields";
import { ShieldCheck } from "@/components/icons";
import { Confetti } from "@/components/ui/Confetti";
import { resetPassword } from "@/lib/auth/api";
import { isPasswordValid } from "@/lib/auth/validation";

export function ResetPassword() {
  const [token, setToken] = useState<string | null | undefined>(undefined);
  const [pw, setPw] = useState("");
  const [confirm, setConfirm] = useState("");
  const [touched, setTouched] = useState(false);
  const [state, setState] = useState<"idle" | "loading" | "success">("idle");
  const [done, setDone] = useState(false);

  useEffect(() => setToken(new URLSearchParams(window.location.search).get("token")), []);

  const mismatch = confirm.length > 0 && confirm !== pw;

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setTouched(true);
    if (!isPasswordValid(pw) || pw !== confirm || !token) return;
    setState("loading");
    await resetPassword(token, pw);
    setState("success");
    setTimeout(() => setDone(true), 500);
  };

  if (token === null) {
    return (
      <div>
        <AuthHeading title="This link has expired" body="Reset links only work once and expire after 30 minutes. Request a new one." />
        <Link href="/forgot-password" className="bg-gradient-gold mt-8 flex h-14 items-center justify-center rounded-full font-bold text-plum-950">
          Request a new link
        </Link>
      </div>
    );
  }

  if (done) {
    return (
      <div className="text-center">
        <Confetti pieces={50} />
        <span className="mx-auto mb-2 flex h-20 w-20 animate-pop items-center justify-center rounded-full bg-emerald-400 text-plum-950">
          <ShieldCheck size={38} />
        </span>
        <AuthHeading title="Password updated" body="You're all set. For your security we've signed you out on your other devices." />
        <Link href="/login" className="bg-gradient-gold btn-shine mt-8 flex h-14 items-center justify-center rounded-full font-bold text-plum-950">
          Log in
        </Link>
      </div>
    );
  }

  return (
    <div>
      <AuthHeading title="Set a new password" body="Make it strong and unique: one you don't use anywhere else." />
      <form onSubmit={onSubmit} noValidate className="mt-8 space-y-4">
        {touched && !isPasswordValid(pw) && <FormAlert>Your new password needs to meet every rule below.</FormAlert>}
        <PasswordField label="New password" autoComplete="new-password" value={pw} onChange={(e) => setPw(e.target.value)} showStrength autoFocus />
        <PasswordField
          label="Confirm new password"
          autoComplete="new-password"
          value={confirm}
          onChange={(e) => setConfirm(e.target.value)}
          error={mismatch || (touched && confirm !== pw) ? "Passwords don't match." : null}
          valid={confirm.length > 0 && confirm === pw && isPasswordValid(pw)}
        />
        <div className="pt-2">
          <SubmitButton state={state}>Update password</SubmitButton>
        </div>
      </form>
    </div>
  );
}
