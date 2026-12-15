"use client";

import { Download, Smartphone } from "../icons";
import { useInstall } from "./InstallProvider";

/** "Install app" button. Hidden when installed or when the browser can't install. */
export function InstallButton({ variant = "outline", className = "" }: { variant?: "outline" | "gold" | "link"; className?: string }) {
  const { canPrompt, needsIosSteps, isInstalled, install, platform } = useInstall();
  if (isInstalled || (!canPrompt && !needsIosSteps)) return null;

  const label = platform === "desktop" ? "Install app" : "Add to home screen";
  const Icon = platform === "desktop" ? Download : Smartphone;

  const styles = {
    outline: "rounded-full border border-gold-300/40 px-4 py-2 text-sm font-semibold text-gold-200 hover:bg-gold-300/10",
    gold: "bg-gradient-gold btn-shine rounded-full px-5 py-3 text-sm font-bold text-plum-950",
    link: "text-sm font-semibold text-gold-300 hover:text-gold-200",
  }[variant];

  return (
    <button type="button" onClick={() => install()} className={`inline-flex items-center justify-center gap-2 transition-colors ${styles} ${className}`}>
      <Icon size={16} /> {label}
    </button>
  );
}
