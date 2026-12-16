"use client";

import { useMemo, useSyncExternalStore } from "react";
import type { Session } from "./session";

const KEY = "sorevya_demo_session";

function subscribe(cb: () => void) {
  window.addEventListener("sorevya:session", cb);
  window.addEventListener("storage", cb);
  return () => {
    window.removeEventListener("sorevya:session", cb);
    window.removeEventListener("storage", cb);
  };
}

function snapshot() {
  try {
    return window.localStorage.getItem(KEY) ?? window.sessionStorage.getItem(KEY) ?? "";
  } catch {
    return "";
  }
}

/**
 * Current demo session. `undefined` while loading on the client's first
 * render (so server and client markup match), `null` when signed out.
 */
export function useSession(): Session | null | undefined {
  const raw = useSyncExternalStore(subscribe, snapshot, () => "__server__");
  return useMemo(() => {
    if (raw === "__server__") return undefined;
    if (!raw) return null;
    try {
      return JSON.parse(raw) as Session;
    } catch {
      return null;
    }
  }, [raw]);
}
