"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { AuthHeading } from "@/components/auth/AuthShell";
import { Checkbox, FormAlert, SubmitButton } from "@/components/auth/fields";
import { ShieldCheck, Users } from "@/components/icons";
import { useToast } from "@/components/ui/Toast";
import { HttpError } from "@/lib/api/client";
import { useSession } from "@/lib/auth/useSession";
import { answerInvite, previewInvite, type Invite } from "@/lib/platform/shared";

/**
 * Invite link from the email (registration stage 8). The invitee signs in with their own account (or registers and
 * verifies their age first), then explicitly consents to join.
 */
export function JoinShared({ token }: { token: string }) {
  const session = useSession();
  const router = useRouter();
  const toast = useToast();
  const [invite, setInvite] = useState<Invite | null | undefined>(undefined);
  const [consent, setConsent] = useState(false);
  const [busy, setBusy] = useState<"accept" | "decline" | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    previewInvite(token).then(setInvite, () => setInvite(null));
  }, [token]);

  const next = encodeURIComponent(`/join/${token}`);
  const ready = session && session.emailVerified && session.ageVerified;

  const answer = async (accept: boolean) => {
    setBusy(accept ? "accept" : "decline");
    setError(null);
    try {
      await answerInvite(token, accept, consent);
      toast({ tone: "success", title: accept ? `You joined ${invite?.name}` : "Invite declined" });
      router.push(accept ? "/app/profile" : "/app");
    } catch (e) {
      setError(e instanceof HttpError ? e.message : "Something went wrong. Try again.");
      setBusy(null);
    }
  };

  if (invite === undefined)
    return (
      <div className="flex min-h-[20rem] items-center justify-center">
        <span className="h-8 w-8 animate-spin rounded-full border-2 border-gold-300 border-r-transparent" />
      </div>
    );
  if (invite === null || invite.status !== "invited")
    return (
      <div>
        <AuthHeading eyebrow="Shared profile" title="This invite isn't valid any more" body="It may have been used, cancelled or declined. Ask for a new one." />
        <Link href="/" className="mt-8 inline-block text-sm font-semibold text-gold-300">
          Back to Sorevya
        </Link>
      </div>
    );

  return (
    <div>
      <span className="bg-gradient-royal flex h-14 w-14 items-center justify-center rounded-2xl text-cream-50">
        <Users size={26} />
      </span>
      <div className="mt-5">
        <AuthHeading
          eyebrow={invite.kind === "couple" ? "Couple invite" : "Group invite"}
          title={`Join "${invite.name}"`}
          body={`${invite.invitedBy ?? "Someone"} invited you to link your account to their ${invite.kind} profile on Sorevya.`}
        />
      </div>
      <ul className="mt-6 space-y-2 text-sm text-cream-300">
        {[
          "You keep your own login and your own age check.",
          "Your shared profile shows the name and description you agree on.",
          "You can leave at any time from your profile.",
        ].map((x) => (
          <li key={x} className="flex items-start gap-2">
            <ShieldCheck size={15} className="mt-0.5 shrink-0 text-gold-300" /> {x}
          </li>
        ))}
      </ul>

      {!session ? (
        <div className="mt-8 space-y-3">
          <p className="text-sm text-cream-300">Sign in with the email this invite was sent to, or create your own account first.</p>
          <Link href={`/register?next=${next}`} className="bg-gradient-gold flex h-12 items-center justify-center rounded-full font-bold text-plum-950">
            Create my account
          </Link>
          <Link href={`/login?next=${next}`} className="flex h-12 items-center justify-center rounded-full border border-white/15 font-bold text-cream-100">
            I already have an account
          </Link>
        </div>
      ) : !ready ? (
        <div className="mt-8">
          <FormAlert tone="info">Finish your email and age checks first, then open this link again.</FormAlert>
          <Link href={session.emailVerified ? "/verify-age" : "/verify-email"} className="bg-gradient-gold mt-4 flex h-12 items-center justify-center rounded-full font-bold text-plum-950">
            Continue verification
          </Link>
        </div>
      ) : (
        <div className="mt-8 space-y-4">
          {error && <FormAlert>{error}</FormAlert>}
          <Checkbox checked={consent} onChange={setConsent}>
            <span className="text-sm leading-relaxed">
              I agree to link my account to &quot;{invite.name}&quot; and to be shown as part of this {invite.kind} profile.
            </span>
          </Checkbox>
          <SubmitButton type="button" onClick={() => answer(true)} state={busy === "accept" ? "loading" : "idle"} disabled={!consent || !!busy}>
            Join {invite.kind === "couple" ? "the couple" : "the group"}
          </SubmitButton>
          <button type="button" onClick={() => answer(false)} disabled={!!busy} className="h-11 w-full text-sm font-semibold text-cream-300 hover:text-heart-400">
            {busy === "decline" ? "Declining…" : "No thanks, decline"}
          </button>
        </div>
      )}
    </div>
  );
}
