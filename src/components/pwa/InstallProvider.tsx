"use client";

import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";

type BeforeInstallPromptEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
};

type Platform = "ios" | "android" | "desktop" | "other";

type InstallState = {
  /** The browser offered a native install prompt (Chrome, Edge, Samsung Internet, Android). */
  canPrompt: boolean;
  /** Running as an installed app already. */
  isInstalled: boolean;
  /** iPhone/iPad Safari: install is manual via Share → Add to Home Screen. */
  needsIosSteps: boolean;
  platform: Platform;
  /** Opens the native prompt, or the iOS steps sheet. Resolves true if installed. */
  install: () => Promise<boolean>;
  iosSheetOpen: boolean;
  closeIosSheet: () => void;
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

function detectPlatform(): Platform {
  const ua = navigator.userAgent;
  const iPadOS = navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1;
  if (/iPhone|iPad|iPod/.test(ua) || iPadOS) return "ios";
  if (/Android/.test(ua)) return "android";
  if (/Windows|Macintosh|Linux|CrOS/.test(ua)) return "desktop";
  return "other";
}

export function InstallProvider({ children }: { children: ReactNode }) {
  const [deferred, setDeferred] = useState<BeforeInstallPromptEvent | null>(null);
  const [isInstalled, setInstalled] = useState(false);
  const [platform, setPlatform] = useState<Platform>("other");
  const [iosSheetOpen, setIosSheetOpen] = useState(false);
  const [waiting, setWaiting] = useState<ServiceWorker | null>(null);

  useEffect(() => {
    setPlatform(detectPlatform());
    const standalone =
      window.matchMedia?.("(display-mode: standalone)").matches ||
      (navigator as Navigator & { standalone?: boolean }).standalone === true;
    setInstalled(!!standalone);

    const onPrompt = (e: Event) => {
      e.preventDefault(); // keep it for our own, nicer prompt
      setDeferred(e as BeforeInstallPromptEvent);
    };
    const onInstalled = () => {
      setInstalled(true);
      setDeferred(null);
    };
    window.addEventListener("beforeinstallprompt", onPrompt);
    window.addEventListener("appinstalled", onInstalled);

    // Register the service worker (needed for install + offline)
    if ("serviceWorker" in navigator && window.isSecureContext) {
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
          /* install still works where the browser allows it */
        });
    }

    return () => {
      window.removeEventListener("beforeinstallprompt", onPrompt);
      window.removeEventListener("appinstalled", onInstalled);
    };
  }, []);

  const needsIosSteps = platform === "ios" && !isInstalled;

  const install = useCallback(async () => {
    if (deferred) {
      await deferred.prompt();
      const { outcome } = await deferred.userChoice;
      setDeferred(null);
      return outcome === "accepted";
    }
    if (needsIosSteps) setIosSheetOpen(true);
    return false;
  }, [deferred, needsIosSteps]);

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
        needsIosSteps,
        platform,
        install,
        iosSheetOpen,
        closeIosSheet: () => setIosSheetOpen(false),
        updateReady: !!waiting,
        applyUpdate,
      }}
    >
      {children}
    </Ctx.Provider>
  );
}
