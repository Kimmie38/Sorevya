import type { ReactNode } from "react";
import { DEMO_MODE } from "@/lib/auth/api";
import { Sparkles } from "../icons";

/** Shown only while the auth API is mocked (DEMO_MODE). */
export function DemoHint({ children }: { children: ReactNode }) {
  if (!DEMO_MODE) return null;
  return (
    <p className="mt-6 flex items-start gap-2 rounded-xl border border-dashed border-royal-300/30 bg-royal-500/[0.07] px-3.5 py-2.5 text-xs leading-relaxed text-cream-300">
      <Sparkles size={14} className="mt-0.5 shrink-0 text-royal-200" />
      <span>
        <strong className="text-royal-200">Demo mode:</strong> {children}
      </span>
    </p>
  );
}
