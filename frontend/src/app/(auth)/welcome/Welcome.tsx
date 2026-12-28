"use client";

import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { ArrowRight, Compass, MessageCircle, User, Users } from "@/components/icons";
import { Confetti } from "@/components/ui/Confetti";
import { useSession } from "@/lib/auth/useSession";

/** Registration stage 10: account activated. */
export function Welcome() {
  const session = useSession();
  const router = useRouter();

  useEffect(() => {
    if (session === null) router.replace("/login");
    else if (session && !session.onboarded) router.replace("/setup");
  }, [session, router]);

  return (
    <div className="relative text-center">
      <Confetti />
      <div className="relative mx-auto w-fit">
        <div aria-hidden="true" className="absolute inset-0 -z-10 animate-glow rounded-full bg-gold-400/40 blur-3xl" />
        <Image src="/brand/sorevya-mark.png" alt="" width={120} height={96} className="mx-auto" priority />
      </div>
      <p className="mt-6 text-xs font-bold uppercase tracking-[0.22em] text-gold-300">You&apos;re in</p>
      <h1 className="mt-3 font-display text-4xl font-semibold tracking-wide text-cream-50">Welcome to SOREVYA!</h1>
      <p className="mx-auto mt-4 max-w-md text-[15px] leading-relaxed text-cream-200">Your account has been created successfully.</p>
      <p className="mx-auto mt-2 max-w-md text-[15px] leading-relaxed text-cream-300">
        You can now discover members, explore communities and start making connections.
      </p>
      <p className="mx-auto mt-2 max-w-md text-sm leading-relaxed text-cream-500">Complete your profile to improve your discovery experience.</p>

      <div className="mx-auto mt-8 grid max-w-md grid-cols-3 gap-2.5 text-xs text-cream-300">
        {[
          { icon: Compass, t: "Discover members" },
          { icon: Users, t: "Join communities" },
          { icon: MessageCircle, t: "Start chatting" },
        ].map((x) => (
          <span key={x.t} className="flex flex-col items-center gap-2 rounded-2xl border border-white/[0.07] bg-plum-950/40 px-2 py-4">
            <x.icon size={20} className="text-gold-300" /> {x.t}
          </span>
        ))}
      </div>

      <div className="mx-auto mt-8 max-w-md space-y-3">
        <Link href="/app" className="bg-gradient-gold btn-shine flex h-14 items-center justify-center gap-2 rounded-full text-[15px] font-bold text-plum-950 shadow-[0_0_24px_rgba(252,180,12,0.45)]">
          Start exploring <ArrowRight size={18} />
        </Link>
        <Link href="/app/profile" className="flex h-12 items-center justify-center gap-2 rounded-full border border-white/15 font-bold text-cream-100 hover:border-gold-300/50">
          <User size={17} /> Complete your profile
        </Link>
      </div>
    </div>
  );
}
