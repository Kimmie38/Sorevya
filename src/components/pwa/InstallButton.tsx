"use client";

import { Download, Smartphone } from "../icons";
import { useInstall } from "./InstallProvider";

type Variant = "outline" | "gold" | "link" | "pill" | "icon";

/**
 * "Install app" button for every device: phones (Android & iPhone) and computers.
 * Uses the browser's own install prompt when there is one, otherwise opens the
 * step-by-step guide. Hidden once Sorevya is running as an installed app.
 */
export function InstallButton({ variant = "outline", className = "", label }: { variant?: Variant; className?: string; label?: string }) {
  const { canInstall, install, platform } = useInstall();
  if (!canInstall) return null;

  const mobile = platform === "ios" || platform === "android";
  const text = label ?? (mobile ? "Get the app" : "Install app");
  const Icon = mobile ? Smartphone : Download;

  const styles: Record<Variant, string> = {
    outline: "rounded-full border border-gold-300/40 px-4 py-2 text-sm font-semibold text-gold-200 hover:bg-gold-300/10",
    gold: "bg-gradient-gold btn-shine rounded-full px-5 py-3 text-sm font-bold text-plum-950",
    link: "text-sm font-semibold text-gold-300 hover:text-gold-200",
    // Compact gold pill for phone headers
    pill: "bg-gradient-gold btn-shine whitespace-nowrap rounded-full px-2.5 py-2 min-[380px]:px-3 min-[380px]:py-1.5 text-xs font-bold text-plum-950 shadow-[0_0_16px_rgba(252,180,12,0.45)]",
    // Icon-only, for tight toolbars
    icon: "relative h-10 w-10 rounded-full text-gold-300 hover:bg-white/5",
  };

  return (
    <button
      type="button"
      onClick={() => install()}
      aria-label={variant === "icon" || variant === "pill" ? text : undefined}
      title={variant === "icon" ? text : undefined}
      className={`inline-flex items-center justify-center gap-1.5 transition-colors ${styles[variant]} ${className}`}
    >
      <Icon size={variant === "pill" ? 14 : variant === "icon" ? 20 : 16} />
      {variant === "pill" ? <span className="hidden min-[380px]:inline">{text}</span> : variant !== "icon" && text}
      {variant === "icon" && <span className="absolute right-1.5 top-1.5 h-2 w-2 animate-pulse rounded-full bg-gold-300" />}
    </button>
  );
}
