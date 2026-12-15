"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { AuthHeading } from "@/components/auth/AuthShell";
import { DemoHint } from "@/components/auth/DemoHint";
import { BadgeCheck, Heart, ShieldCheck } from "@/components/icons";

/**
 * Landing page for a couple / group invite link (/invite?code=…).
 * TODO(api): GET /api/profiles/invites/:code → inviter, profile name, type, expiry.
 */
export function AcceptInvite() {
  const [code, setCode] = useState<string | null>(null);
  const [declined, setDeclined] = useState(false);

  useEffect(() => setCode(new URLSearchParams(window.location.search).get("code") ?? "demo"), []);

  // Mocked invite details
  const invite = { from: "Alex", profileName: "Alex & Sam", type: "couple" as const };

  if (declined) {
    return (
      <div className="text-center">
        <AuthHeading title="Invite declined" body={`We've let ${invite.from} know. Nothing has been shared about you.`} />
        <Link href="/" className="mt-8 inline-block text-sm font-semibold text-gold-300 hover:text-gold-200">
          Back to Sorevya
        </Link>
      </div>
    );
  }

  return (
    <div className="text-center">
      <div className="relative mx-auto flex h-28 w-48 items-center justify-center">
        <span className="bg-gradient-gold absolute left-6 flex h-20 w-20 animate-[step-back_0.8s_cubic-bezier(0.2,0.8,0.2,1)_both] items-center justify-center rounded-full border-4 border-plum-900 font-display text-3xl font-bold text-plum-950">
          {invite.from.charAt(0)}
        </span>
        <span className="bg-gradient-royal absolute right-6 flex h-20 w-20 animate-[step-in_0.8s_cubic-bezier(0.2,0.8,0.2,1)_both] items-center justify-center rounded-full border-4 border-plum-900 font-display text-3xl font-bold text-cream-50">
          ?
        </span>
        <span className="relative z-10 flex h-11 w-11 animate-pop items-center justify-center rounded-full bg-heart-500 text-cream-50 shadow-lg [animation-delay:600ms]">
          <Heart size={20} className="fill-cream-50" />
        </span>
      </div>

      <AuthHeading
        eyebrow="You're invited"
        title={
          <>
            Join <span className="text-shimmer-gold">{invite.profileName}</span>
          </>
        }
        body={`${invite.from} has invited you to share a ${invite.type} profile on Sorevya.`}
      />

      <ul className="mx-auto mt-7 max-w-sm space-y-3 rounded-3xl border border-white/[0.07] bg-plum-950/40 p-5 text-left text-sm text-cream-300">
        <li className="flex gap-3">
          <ShieldCheck size={18} className="mt-px shrink-0 text-gold-300" /> You&apos;ll verify your own age. Nothing goes live until you both agree.
        </li>
        <li className="flex gap-3">
          <BadgeCheck size={18} className="mt-px shrink-0 text-gold-300" /> You can leave the joint profile at any time, and it comes down straight away.
        </li>
      </ul>

      <div className="mt-8 space-y-3">
        <Link
          href={`/register?type=${invite.type}&invite=${code ?? ""}`}
          className="bg-gradient-gold btn-shine flex h-14 items-center justify-center rounded-full font-bold text-plum-950"
        >
          Accept &amp; create my account
        </Link>
        <Link
          href={`/login?next=${encodeURIComponent(`/invite?code=${code ?? ""}`)}`}
          className="flex h-14 items-center justify-center rounded-full border border-white/15 font-semibold text-cream-100 hover:border-gold-300/50"
        >
          I already have an account
        </Link>
        <button type="button" onClick={() => setDeclined(true)} className="pt-2 text-sm font-semibold text-cream-500 hover:text-heart-400">
          Decline invite
        </button>
      </div>
      <DemoHint>invite details are sample data until the API exists.</DemoHint>
    </div>
  );
}
