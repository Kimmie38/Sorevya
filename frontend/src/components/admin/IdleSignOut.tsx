"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { api } from "@/lib/api/client";
import { Modal } from "../ui/Modal";

const WARN_MS = 60_000;
const PING_MS = 30_000;
/** Shared by every open admin tab, so working in one keeps the others signed in. */
const KEY = "sorevya_admin_active";
const ACTIVITY = ["pointerdown", "pointermove", "keydown", "wheel", "touchstart"] as const;

/**
 * Signs staff out after `minutes` without activity, with a one-minute warning first.
 * This is the on-screen half: the API ends the session by itself too, so closing the page or stopping this script doesn't keep it alive.
 */
export function IdleSignOut({ minutes, onTimeout, onSignOut }: { minutes: number; onTimeout: () => void; onSignOut: () => void }) {
  const [endsAt, setEndsAt] = useState<number | null>(null); // set while the warning is up
  const last = useRef(0);
  const pinged = useRef(0);
  const warning = useRef(false);

  const active = useCallback(() => {
    const now = Date.now();
    if (now - last.current < 1000) return;
    last.current = now;
    try {
      localStorage.setItem(KEY, String(now));
    } catch {
      /* storage unavailable: this tab counts on its own */
    }
    if (now - pinged.current > PING_MS) {
      pinged.current = now;
      api("/api/auth/session").catch(() => {}); // any request counts as activity on the server
    }
  }, []);

  const stay = useCallback(() => {
    warning.current = false;
    setEndsAt(null);
    pinged.current = 0;
    active();
  }, [active]);

  useEffect(() => {
    let done = false;
    // Opening the page was itself a request, so the server's clock has just started too.
    last.current = pinged.current = Date.now();
    try {
      localStorage.setItem(KEY, String(last.current));
    } catch {
      /* see above */
    }
    const lastAnywhere = () => {
      try {
        return Math.max(last.current, Number(localStorage.getItem(KEY)) || 0);
      } catch {
        return last.current;
      }
    };
    // Works from the clock, not from counting ticks, so a laptop waking from sleep is signed out straight away.
    const check = () => {
      if (done) return;
      const end = lastAnywhere() + minutes * 60_000;
      const left = end - Date.now();
      if (left <= 0) {
        done = true;
        onTimeout();
        return;
      }
      warning.current = left <= WARN_MS;
      setEndsAt(warning.current ? end : null);
    };
    // Once the warning is up, it takes a deliberate click to stay signed in.
    const onActivity = () => {
      check();
      if (!done && !warning.current) active();
    };
    const timer = setInterval(check, 1000);
    ACTIVITY.forEach((e) => window.addEventListener(e, onActivity, { passive: true, capture: true }));
    document.addEventListener("visibilitychange", check);
    return () => {
      clearInterval(timer);
      ACTIVITY.forEach((e) => window.removeEventListener(e, onActivity, { capture: true }));
      document.removeEventListener("visibilitychange", check);
    };
  }, [minutes, onTimeout, active]);

  return (
    <Modal open={endsAt !== null} onClose={stay} title="Still there?" size="sm">
      <div className="space-y-5">
        <p className="text-sm text-cream-200">
          You haven&apos;t done anything for a while. To keep members&apos; details safe, you&apos;ll be signed out in{" "}
          <strong className="text-gold-300">{endsAt !== null && <Countdown to={endsAt} />}</strong>.
        </p>
        <div className="flex gap-3">
          <button type="button" onClick={stay} className="bg-gradient-gold h-11 flex-1 rounded-full text-sm font-bold text-plum-950">
            Stay signed in
          </button>
          <button type="button" onClick={onSignOut} className="h-11 flex-1 rounded-full border border-white/10 text-sm font-semibold text-cream-300 hover:text-cream-50">
            Sign out now
          </button>
        </div>
      </div>
    </Modal>
  );
}

function Countdown({ to }: { to: number }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 500);
    return () => clearInterval(t);
  }, []);
  const s = Math.max(0, Math.ceil((to - now) / 1000));
  return <>{s === 1 ? "1 second" : `${s} seconds`}</>;
}
