"use client";

import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";

type BeforeInstallPromptEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
};

export type Platform = "ios" | "android" | "desktop" | "other";
export type Browser = "safari" | "chrome" | "edge" | "samsung" | "firefox" | "opera" | "other";

type InstallState = {
  /** The browser offered its own install prompt (Chrome, Edge, Samsung Internet on Android & desktop). */
  canPrompt: boolean;
  /** Running as an installed app already: hide every install button. */
  isInstalled: boolean;
  /** Not installed yet: show install buttons (native prompt or our step-by-step guide). */
  canInstall: boolean;
  platform: Platform;
  browser: Browser;
  /** Opens the native prompt when available, otherwise the guide. Resolves true if installed. */
  install: () => Promise<boolean>;
  guideOpen: boolean;
  closeGuide: () => void;
  /** A new version of the app is waiting; call to reload into it. */
  updateReady: boolean;
  applyUpdate: () => void;
};

const Ctx = createContext<InstallState | null>(null);

export function useInstall() {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error("useInstall must be used inside <InstallProvider>");
  return ctx;
}

function detect(): { platform: Platform; browser: Browser } {
  const ua = navigator.userAgent;
  const iPadOS = navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1;
  const platform: Platform = /iPhone|iPad|iPod/.test(ua) || iPadOS ? "ios" : /Android/.test(ua) ? "android" : /Windows|Macintosh|Linux|CrOS/.test(ua) ? "desktop" : "other";
  const browser: Browser = /SamsungBrowser/.test(ua)
    ? "samsung"
    : /Edg(A|iOS)?\//.test(ua)
      ? "edge"
      : /OPR\/|Opera/.test(ua)
        ? "opera"
        : /Firefox|FxiOS/.test(ua)
          ? "firefox"
          : /Chrome|CriOS/.test(ua)
            ? "chrome"
            : /Safari/.test(ua)
              ? "safari"
              : "other";
  return { platform, browser };
}

export function InstallProvider({ children }: { children: ReactNode }) {
  const [deferred, setDeferred] = useState<BeforeInstallPromptEvent | null>(null);
  const [isInstalled, setInstalled] = useState(true); // assume installed until checked, so nothing flashes
  const [env, setEnv] = useState<{ platform: Platform; browser: Browser }>({ platform: "other", browser: "other" });
  const [guideOpen, setGuideOpen] = useState(false);
  const [waiting, setWaiting] = useState<ServiceWorker | null>(null);

  useEffect(() => {
    setEnv(detect());
    const standalone =
      window.matchMedia?.("(display-mode: standalone)").matches ||
      window.matchMedia?.("(display-mode: window-controls-overlay)").matches ||
      (navigator as Navigator & { standalone?: boolean }).standalone === true;
    setInstalled(!!standalone);

    const onPrompt = (e: Event) => {
      e.preventDefault(); // keep it for our own, nicer prompt
      setDeferred(e as BeforeInstallPromptEvent);
    };
    const onInstalled = () => {
      setInstalled(true);
      setDeferred(null);
      setGuideOpen(false);
    };
    window.addEventListener("beforeinstallprompt", onPrompt);
    window.addEventListener("appinstalled", onInstalled);

    // Register the service worker (needed for install + offline)
    if ("serviceWorker" in navigator && process.env.NODE_ENV !== "production") {
      // Dev: chunk URLs aren't content-hashed, so a cache-first worker would keep serving old code
      // (hydration mismatches, edits that "revert" after load). Remove any worker and its caches.
      navigator.serviceWorker.getRegistrations().then((regs) => regs.forEach((r) => r.unregister()));
      caches?.keys().then((keys) => keys.filter((k) => k.startsWith("sorevya-")).forEach((k) => caches.delete(k)));
    } else if ("serviceWorker" in navigator && window.isSecureContext) {
      navigator.serviceWorker
        .register("/sw.js", { scope: "/" })
        .then((reg) => {
          if (reg.waiting && navigator.serviceWorker.controller) setWaiting(reg.waiting);
          reg.addEventListener("updatefound", () => {
            const sw = reg.installing;
            sw?.addEventListener("statechange", () => {
              if (sw.state === "installed" && navigator.serviceWorker.controller) setWaiting(sw);
            });
          });
        })
        .catch(() => {
          /* install guide still works */
        });
    }

    return () => {
      window.removeEventListener("beforeinstallprompt", onPrompt);
      window.removeEventListener("appinstalled", onInstalled);
    };
  }, []);

  const install = useCallback(async () => {
    if (deferred) {
      await deferred.prompt();
      const { outcome } = await deferred.userChoice;
      setDeferred(null);
      return outcome === "accepted";
    }
    // No native prompt (iPhone, Firefox, Safari, or Chrome hasn't offered one yet): show the steps
    setGuideOpen(true);
    return false;
  }, [deferred]);

  const applyUpdate = useCallback(() => {
    if (!waiting) return;
    navigator.serviceWorker.addEventListener("controllerchange", () => window.location.reload(), { once: true });
    waiting.postMessage("SKIP_WAITING");
  }, [waiting]);

  return (
    <Ctx.Provider
      value={{
        canPrompt: !!deferred,
        isInstalled,
        canInstall: !isInstalled,
        platform: env.platform,
        browser: env.browser,
        install,
        guideOpen,
        closeGuide: () => setGuideOpen(false),
        updateReady: !!waiting,
        applyUpdate,
      }}
    >
      {children}
    </Ctx.Provider>
  );
}
