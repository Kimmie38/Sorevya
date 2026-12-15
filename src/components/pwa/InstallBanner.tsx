"use client";

import Image from "next/image";
import { useEffect, useState } from "react";
import { Download, PlusSquare, RefreshCw, Share, X } from "../icons";
import { useInstall } from "./InstallProvider";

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
 * Friendly install card that slides up after a short delay,
 * plus the iPhone "Add to Home Screen" steps sheet and the update toast.
 */
export function InstallBanner() {
  const { canPrompt, needsIosSteps, isInstalled, install, iosSheetOpen, closeIosSheet, updateReady, applyUpdate, platform } = useInstall();
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    if (isInstalled || dismissedRecently()) return;
    if (!canPrompt && !needsIosSteps) return;
    const id = setTimeout(() => setVisible(true), SHOW_AFTER_MS);
    return () => clearTimeout(id);
  }, [canPrompt, needsIosSteps, isInstalled]);

  const dismiss = () => {
    setVisible(false);
    try {
      localStorage.setItem(DISMISS_KEY, String(Date.now()));
    } catch {
      /* ignore */
    }
  };

  return (
    <>
      {visible && !isInstalled && (
        <div
          role="dialog"
          aria-label="Install Sorevya"
          className="fixed inset-x-3 bottom-[max(0.75rem,env(safe-area-inset-bottom))] z-[55] mx-auto max-w-md animate-[sheet-up_0.6s_cubic-bezier(0.2,1.1,0.3,1)_both] sm:inset-x-auto sm:right-6"
        >
          <div className="glass flex items-center gap-4 rounded-3xl p-4 shadow-[0_30px_80px_-20px_rgba(0,0,0,0.8)]">
            <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-royal-600 to-plum-950 shadow-inner">
              <Image src="/brand/sorevya-mark.png" alt="" width={42} height={34} />
            </span>
            <div className="min-w-0 flex-1">
              <p className="font-bold text-cream-50">Get the Sorevya app</p>
              <p className="text-xs leading-snug text-cream-300">
                {platform === "desktop" ? "Install on this computer: opens in its own window." : "Add it to your home screen: faster, full-screen, with notifications."}
              </p>
            </div>
            <div className="flex shrink-0 flex-col gap-1.5">
              <button
                type="button"
                onClick={async () => {
                  const ok = await install();
                  if (ok || !needsIosSteps) setVisible(false);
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

      {iosSheetOpen && <IosSheet onClose={() => { closeIosSheet(); setVisible(false); }} />}

      {updateReady && (
        <div className="fixed inset-x-3 top-[max(0.75rem,env(safe-area-inset-top))] z-[56] mx-auto max-w-sm animate-[toast-in_0.5s_both]">
          <div className="glass flex items-center gap-3 rounded-2xl p-3 pl-4 shadow-2xl">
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

function IosSheet({ onClose }: { onClose: () => void }) {
  const steps = [
    { icon: Share, text: (<>Tap the <strong className="text-cream-50">Share</strong> button in Safari&apos;s toolbar</>) },
    { icon: PlusSquare, text: (<>Scroll down and tap <strong className="text-cream-50">Add to Home Screen</strong></>) },
    { icon: Download, text: (<>Tap <strong className="text-cream-50">Add</strong>. Sorevya appears on your home screen</>) },
  ];
  return (
    <div className="fixed inset-0 z-[60] flex items-end justify-center bg-plum-950/70 backdrop-blur-sm" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="ios-install-title"
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md animate-[sheet-up_0.5s_cubic-bezier(0.2,1,0.3,1)_both] rounded-t-[2rem] border border-white/10 bg-plum-900 p-6 pb-[max(1.5rem,env(safe-area-inset-bottom))]"
      >
        <div className="mx-auto mb-5 h-1.5 w-12 rounded-full bg-white/15" />
        <div className="flex items-start justify-between">
          <h2 id="ios-install-title" className="font-display text-2xl font-semibold text-cream-50">
            Install on iPhone
          </h2>
          <button type="button" onClick={onClose} aria-label="Close" className="text-cream-500 hover:text-cream-50">
            <X size={22} />
          </button>
        </div>
        <ol className="mt-6 space-y-4">
          {steps.map(({ icon: Icon, text }, i) => (
            <li key={i} className="flex animate-fade-up items-center gap-4" style={{ animationDelay: `${150 + i * 120}ms` }}>
              <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-plum-800 text-gold-300">
                <Icon size={22} />
              </span>
              <p className="text-sm leading-relaxed text-cream-300">
                <span className="mr-1 font-display text-gold-300">{i + 1}.</span> {text}
              </p>
            </li>
          ))}
        </ol>
        <p className="mt-6 rounded-2xl bg-white/5 p-3 text-xs leading-relaxed text-cream-500">
          Use Safari for this. Once installed, open Sorevya from your home screen to turn on notifications.
        </p>
      </div>
    </div>
  );
}
