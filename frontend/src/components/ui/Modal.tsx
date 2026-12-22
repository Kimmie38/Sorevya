"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { X } from "../icons";

/**
 * Accessible dialog: a bottom sheet on phones, a centred card on larger screens.
 * Closes on Escape and backdrop click; locks page scroll; returns focus on close.
 * Rendered straight into <body>: inside an animated parent, "fixed" would be positioned against that parent.
 */
export function Modal({
  open,
  onClose,
  title,
  children,
  size = "md",
  hideTitle = false,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
  size?: "sm" | "md" | "lg";
  hideTitle?: boolean;
}) {
  const panel = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const prev = document.activeElement as HTMLElement | null;
    document.body.style.overflow = "hidden";
    panel.current?.focus();
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = "";
      window.removeEventListener("keydown", onKey);
      prev?.focus?.();
    };
  }, [open, onClose]);

  if (!open) return null;
  const width = { sm: "sm:max-w-md", md: "sm:max-w-xl", lg: "sm:max-w-3xl" }[size];

  return createPortal(
    <div className="fixed inset-0 z-[58] flex items-end justify-center sm:items-center sm:p-6">
      <div className="absolute inset-0 animate-fade-in bg-plum-950/75 backdrop-blur-md" onClick={onClose} aria-hidden="true" />
      <div
        ref={panel}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        tabIndex={-1}
        className={`relative max-h-[92dvh] w-full overflow-y-auto overscroll-contain rounded-t-[2rem] border border-white/10 bg-plum-900 shadow-[0_40px_120px_-30px_rgba(0,0,0,0.9)] outline-none animate-[sheet-up_0.45s_cubic-bezier(0.2,1,0.3,1)_both] sm:rounded-[2rem] sm:animate-[toast-in_0.4s_cubic-bezier(0.2,1.2,0.4,1)_both] ${width}`}
      >
        <div className="sticky top-0 z-10 flex items-center justify-between gap-4 bg-plum-900/90 px-5 pb-2 pt-3 backdrop-blur sm:px-6 sm:pt-5">
          <span className="mx-auto h-1.5 w-12 rounded-full bg-white/15 sm:hidden" aria-hidden="true" />
          {!hideTitle && <h2 className="hidden font-display text-xl font-semibold text-cream-50 sm:block">{title}</h2>}
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="absolute right-3 top-2.5 rounded-full p-2 text-cream-500 hover:bg-white/5 hover:text-cream-50 sm:static"
          >
            <X size={20} />
          </button>
        </div>
        <div className="px-5 pb-[max(1.5rem,env(safe-area-inset-bottom))] sm:px-6 sm:pb-6">{children}</div>
      </div>
    </div>,
    document.body,
  );
}
