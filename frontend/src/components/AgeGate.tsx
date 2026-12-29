"use client";

import Image from "next/image";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { site } from "@/lib/site";

const COOKIE = "sorevya_age_ok";
const MAX_AGE_DAYS = 30;

/**
 * First-visit 18+ confirmation (PRD §6.1).
 * This is only the age *gate*. Real age *assurance* happens after
 * registration through the third-party provider, before any
 * restricted feature is unlocked.
 *
 * Stored as a cookie (not localStorage) so middleware can also read it
 * later to protect adult-oriented routes server-side.
 */
export function AgeGate() {
  const pathname = usePathname();
  const [show, setShow] = useState(false);
  const confirmRef = useRef<HTMLButtonElement>(null);

  // Checked on every page change, so skipping it for staff never skips it for the rest of the site.
  useEffect(() => {
    const next = pathname === "/login" ? new URLSearchParams(window.location.search).get("next") : null;
    const staffArea = [pathname, next].some((p) => /^\/admin(\/|$)/.test(p ?? ""));
    const ok = document.cookie.split("; ").some((c) => c === `${COOKIE}=1`);
    setShow(!ok && !staffArea);
  }, [pathname]);

  useEffect(() => {
    if (!show) return;
    document.body.style.overflow = "hidden";
    confirmRef.current?.focus();
    return () => {
      document.body.style.overflow = "";
    };
  }, [show]);

  if (!show) return null;

  const confirm = () => {
    const secure = window.location.protocol === "https:" ? "; Secure" : "";
    document.cookie = `${COOKIE}=1; Max-Age=${MAX_AGE_DAYS * 86400}; Path=/; SameSite=Lax${secure}`;
    setShow(false);
  };

  const leave = () => {
    window.location.href = "https://www.google.co.uk";
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="age-gate-title"
      aria-describedby="age-gate-desc"
      className="fixed inset-0 z-50 flex items-center justify-center bg-plum-950/85 p-5 backdrop-blur-xl"
    >
      <div className="relative w-full max-w-md overflow-hidden rounded-[2rem] border border-white/10 bg-plum-900 p-8 text-center shadow-[0_40px_120px_-30px_rgba(156,12,180,0.7)] sm:p-10">
        <div aria-hidden="true" className="absolute -top-24 left-1/2 h-48 w-72 -translate-x-1/2 rounded-full bg-royal-500/40 blur-3xl" />

        <Image src="/brand/sorevya-mark.png" alt="" width={84} height={68} className="relative mx-auto" priority />

        <p className="relative mx-auto mt-5 inline-flex rounded-full border border-heart-500/40 bg-heart-500/10 px-3 py-1 text-xs font-bold tracking-wider text-heart-400">
          ADULTS ONLY · {site.minAge}+
        </p>

        <h2 id="age-gate-title" className="relative mt-5 font-display text-2xl font-semibold tracking-wide text-cream-50">
          Are you {site.minAge} or over?
        </h2>
        <p id="age-gate-desc" className="relative mt-3 text-sm leading-relaxed text-cream-300">
          Sorevya is a social and dating community for consenting adults. By entering you confirm you are at least{" "}
          {site.minAge} years old. Members also complete age verification after signing up.
        </p>

        <div className="relative mt-8 flex flex-col gap-3">
          <button
            ref={confirmRef}
            type="button"
            onClick={confirm}
            className="bg-gradient-gold rounded-full py-3.5 text-sm font-bold text-plum-950 shadow-[0_14px_40px_-12px_rgba(252,156,12,0.8)]"
          >
            I&apos;m {site.minAge} or over: enter
          </button>
          <button
            type="button"
            onClick={leave}
            className="rounded-full border border-white/15 py-3.5 text-sm font-semibold text-cream-300 transition-colors hover:text-cream-50"
          >
            I&apos;m under {site.minAge}: leave
          </button>
        </div>

        <p className="relative mt-6 text-[11px] leading-relaxed text-cream-500">
          We use a small cookie to remember your answer. See our{" "}
          <a href={site.routes.cookies} className="text-gold-300 hover:underline">
            Cookie Policy
          </a>
          .
        </p>
      </div>
    </div>
  );
}
