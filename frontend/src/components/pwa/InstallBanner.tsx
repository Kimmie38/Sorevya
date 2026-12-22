"use client";

import Image from "next/image";
import { usePathname } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { Download, Menu, PlusSquare, RefreshCw, Share, Smartphone, X } from "../icons";
import { useInstall, type Browser, type Platform } from "./InstallProvider";

const DISMISS_KEY = "sorevya_install_dismissed";
const DISMISS_DAYS = 7;
const SHOW_AFTER_MS = 12000;

function dismissedRecently() {
  try {
    const t = Number(localStorage.getItem(DISMISS_KEY) ?? 0);
    return Date.now() - t < DISMISS_DAYS * 86400000;
  } catch {
    return false;
  }
}

/**
 * Friendly install card that slides up after a short delay on every device,
 * the step-by-step install guide, and the "new version" prompt.
 */
export function InstallBanner() {
  const { canInstall, install, guideOpen, closeGuide, updateReady, applyUpdate, platform, browser } = useInstall();
  const [visible, setVisible] = useState(false);
  const staffArea = usePathname()?.startsWith("/admin"); // the installed app is for members

  useEffect(() => {
    if (!canInstall || dismissedRecently()) return;
    const id = setTimeout(() => setVisible(true), SHOW_AFTER_MS);
    return () => clearTimeout(id);
  }, [canInstall]);

  const dismiss = () => {
    setVisible(false);
    try {
      localStorage.setItem(DISMISS_KEY, String(Date.now()));
    } catch {
      /* ignore */
    }
  };

  const mobile = platform === "ios" || platform === "android";

  return (
    <>
      {visible && !staffArea && canInstall && !guideOpen && (
        <div
          role="dialog"
          aria-label="Install Sorevya"
          className="fixed inset-x-3 bottom-[calc(max(0.75rem,env(safe-area-inset-bottom))+0.25rem)] z-[55] mx-auto max-w-md animate-[sheet-up_0.6s_cubic-bezier(0.2,1.1,0.3,1)_both] sm:inset-x-auto sm:right-6"
        >
          <div className="flex items-center gap-4 rounded-3xl border border-white/10 bg-plum-900/95 p-4 shadow-[0_30px_80px_-20px_rgba(0,0,0,0.8)] backdrop-blur-xl">
            <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-royal-600 to-plum-950 shadow-inner">
              <Image src="/brand/sorevya-mark.png" alt="" width={42} height={34} />
            </span>
            <div className="min-w-0 flex-1">
              <p className="font-bold text-cream-50">Get the Sorevya app</p>
              <p className="text-xs leading-snug text-cream-300">
                {mobile ? "Add it to your home screen: full-screen, faster, with notifications." : "Install it on this computer: opens in its own window."}
              </p>
            </div>
            <div className="flex shrink-0 flex-col gap-1.5">
              <button
                type="button"
                onClick={async () => {
                  setVisible(false);
                  await install();
                }}
                className="bg-gradient-gold btn-shine flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-bold text-plum-950"
              >
                <Download size={14} /> Install
              </button>
              <button type="button" onClick={dismiss} className="text-[11px] font-semibold text-cream-500 hover:text-cream-100">
                Not now
              </button>
            </div>
          </div>
        </div>
      )}

      {guideOpen && <InstallGuide platform={platform} browser={browser} onClose={closeGuide} />}

      {updateReady && (
        <div className="fixed inset-x-3 top-[max(0.75rem,env(safe-area-inset-top))] z-[56] mx-auto max-w-sm animate-[toast-in_0.5s_both]">
          <div className="flex items-center gap-3 rounded-2xl border border-white/10 bg-plum-900/95 p-3 pl-4 shadow-2xl backdrop-blur-xl">
            <RefreshCw size={18} className="text-gold-300" />
            <p className="flex-1 text-sm font-semibold text-cream-50">A new version is ready</p>
            <button type="button" onClick={applyUpdate} className="bg-gradient-gold rounded-full px-4 py-2 text-xs font-bold text-plum-950">
              Update
            </button>
          </div>
        </div>
      )}
    </>
  );
}

/* ------------------------------------------------------------------
   Step-by-step guides, picked by device and browser
   ------------------------------------------------------------------ */

const Dots = () => (
  <svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
    <circle cx="12" cy="5" r="2" />
    <circle cx="12" cy="12" r="2" />
    <circle cx="12" cy="19" r="2" />
  </svg>
);

type Step = { icon: ReactNode; text: ReactNode };
type Guide = { title: string; steps: Step[]; note?: string };

const B = ({ children }: { children: ReactNode }) => <strong className="text-cream-50">{children}</strong>;

function guideFor(platform: Platform, browser: Browser): Guide {
  if (platform === "ios") {
    const where = browser === "safari" || browser === "other" ? "at the bottom of Safari" : "in the address bar (top right)";
    return {
      title: "Install on iPhone or iPad",
      steps: [
        { icon: <Share size={22} />, text: <>Tap the <B>Share</B> button {where}</> },
        { icon: <PlusSquare size={22} />, text: <>Scroll down and tap <B>Add to Home Screen</B></> },
        { icon: <Download size={22} />, text: <>Tap <B>Add</B>. Sorevya appears on your home screen</> },
      ],
      note: "Open Sorevya from your home screen to turn on notifications. Needs iOS 16.4 or later; if you don't see the option, try Safari.",
    };
  }
  if (platform === "android") {
    if (browser === "samsung")
      return {
        title: "Install on Samsung Internet",
        steps: [
          { icon: <Menu size={22} />, text: <>Tap the <B>menu</B> (☰) at the bottom right</> },
          { icon: <PlusSquare size={22} />, text: <>Tap <B>Add page to</B>, then <B>Home screen</B></> },
          { icon: <Download size={22} />, text: <>Tap <B>Add</B>. Sorevya appears on your home screen</> },
        ],
      };
    if (browser === "firefox")
      return {
        title: "Install on Firefox",
        steps: [
          { icon: <Dots />, text: <>Tap the <B>⋮ menu</B></> },
          { icon: <PlusSquare size={22} />, text: <>Tap <B>Install</B> (or <B>Add to Home screen</B>)</> },
          { icon: <Download size={22} />, text: <>Confirm with <B>Add</B></> },
        ],
      };
    return {
      title: "Install on Android",
      steps: [
        { icon: <Dots />, text: <>Tap the <B>⋮ menu</B> at the top right of your browser</> },
        { icon: <Smartphone size={22} />, text: <>Tap <B>Install app</B> (or <B>Add to Home screen</B>)</> },
        { icon: <Download size={22} />, text: <>Tap <B>Install</B>. Sorevya appears with your apps</> },
      ],
    };
  }
  // Computers
  if (browser === "safari")
    return {
      title: "Install on Mac (Safari)",
      steps: [
        { icon: <Share size={22} />, text: <>Click <B>File</B> in the menu bar (or the Share button)</> },
        { icon: <PlusSquare size={22} />, text: <>Choose <B>Add to Dock</B></> },
        { icon: <Download size={22} />, text: <>Click <B>Add</B>. Sorevya opens like any other app</> },
      ],
      note: "Needs macOS Sonoma or later.",
    };
  if (browser === "firefox")
    return {
      title: "Install on your computer",
      steps: [
        { icon: <Download size={22} />, text: <>Firefox can't install web apps on computers yet</> },
        { icon: <Share size={22} />, text: <>Open <B>sorevya.com</B> in <B>Chrome</B> or <B>Edge</B></> },
        { icon: <PlusSquare size={22} />, text: <>Click <B>Install app</B> there</> },
      ],
    };
  return {
    title: "Install on your computer",
    steps: [
      { icon: <Download size={22} />, text: <>Look for the <B>install icon</B> at the right end of the address bar</> },
      { icon: <Dots />, text: <>Or open the <B>⋮ menu</B> → <B>Cast, save and share</B> → <B>Install page as app</B> (Edge: <B>Apps</B> → <B>Install this site as an app</B>)</> },
      { icon: <PlusSquare size={22} />, text: <>Click <B>Install</B>. Sorevya opens in its own window</> },
    ],
  };
}

function InstallGuide({ platform, browser, onClose }: { platform: Platform; browser: Browser; onClose: () => void }) {
  const g = guideFor(platform, browser);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  return (
    <div className="fixed inset-0 z-[60] flex items-end justify-center bg-plum-950/70 backdrop-blur-sm sm:items-center sm:p-6" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="install-guide-title"
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md animate-[sheet-up_0.5s_cubic-bezier(0.2,1,0.3,1)_both] rounded-t-[2rem] border border-white/10 bg-plum-900 p-6 pb-[max(1.5rem,env(safe-area-inset-bottom))] sm:rounded-[2rem]"
      >
        <div className="mx-auto mb-5 h-1.5 w-12 rounded-full bg-white/15 sm:hidden" />
        <div className="flex items-start gap-4">
          <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-royal-600 to-plum-950">
            <Image src="/brand/sorevya-mark.png" alt="" width={42} height={34} />
          </span>
          <div className="flex-1">
            <h2 id="install-guide-title" className="font-display text-2xl font-semibold text-cream-50">
              {g.title}
            </h2>
            <p className="text-xs text-cream-500">Three quick steps. No app store needed.</p>
          </div>
          <button type="button" onClick={onClose} aria-label="Close" className="text-cream-500 hover:text-cream-50">
            <X size={22} />
          </button>
        </div>
        <ol className="mt-6 space-y-4">
          {g.steps.map((s, i) => (
            <li key={i} className="flex animate-fade-up items-center gap-4" style={{ animationDelay: `${150 + i * 120}ms` }}>
              <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-plum-800 text-gold-300">{s.icon}</span>
              <p className="text-sm leading-relaxed text-cream-300">
                <span className="mr-1 font-display text-gold-300">{i + 1}.</span> {s.text}
              </p>
            </li>
          ))}
        </ol>
        {g.note && <p className="mt-6 rounded-2xl bg-white/5 p-3 text-xs leading-relaxed text-cream-500">{g.note}</p>}
        <button type="button" onClick={onClose} className="bg-gradient-gold mt-6 h-12 w-full rounded-full text-sm font-bold text-plum-950">
          Got it
        </button>
      </div>
    </div>
  );
}
