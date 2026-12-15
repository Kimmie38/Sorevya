"use client";

import { createContext, useCallback, useContext, useState, type ReactNode } from "react";
import { AlertTriangle, Check, Sparkles, X } from "../icons";

type Tone = "success" | "error" | "info";
type Toast = { id: number; title: string; body?: string; tone: Tone };

const ToastCtx = createContext<(t: Omit<Toast, "id">) => void>(() => {});

export const useToast = () => useContext(ToastCtx);

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);

  const push = useCallback((t: Omit<Toast, "id">) => {
    const id = Date.now() + Math.random();
    setToasts((all) => [...all.slice(-2), { ...t, id }]);
    setTimeout(() => setToasts((all) => all.filter((x) => x.id !== id)), 4800);
  }, []);

  return (
    <ToastCtx.Provider value={push}>
      {children}
      <div
        aria-live="polite"
        className="pointer-events-none fixed inset-x-0 top-[max(1rem,env(safe-area-inset-top))] z-[70] flex flex-col items-center gap-2 px-4"
      >
        {toasts.map((t) => (
          <div
            key={t.id}
            role={t.tone === "error" ? "alert" : "status"}
            className="glass pointer-events-auto flex w-full max-w-sm animate-[toast-in_0.5s_cubic-bezier(0.2,1.3,0.4,1)_both] items-start gap-3 rounded-2xl p-4 shadow-2xl"
          >
            <span
              className={`mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full ${
                t.tone === "success" ? "bg-gold-300 text-plum-950" : t.tone === "error" ? "bg-heart-500 text-cream-50" : "bg-royal-400 text-cream-50"
              }`}
            >
              {t.tone === "success" ? <Check size={16} /> : t.tone === "error" ? <AlertTriangle size={15} /> : <Sparkles size={15} />}
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold text-cream-50">{t.title}</p>
              {t.body && <p className="mt-0.5 text-xs leading-relaxed text-cream-300">{t.body}</p>}
            </div>
            <button
              type="button"
              aria-label="Dismiss"
              onClick={() => setToasts((all) => all.filter((x) => x.id !== t.id))}
              className="text-cream-500 hover:text-cream-50"
            >
              <X size={16} />
            </button>
          </div>
        ))}
      </div>
    </ToastCtx.Provider>
  );
}
