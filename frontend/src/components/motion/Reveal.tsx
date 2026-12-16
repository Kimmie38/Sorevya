"use client";

import { useEffect, useRef, type CSSProperties, type ElementType, type ReactNode } from "react";

type RevealProps = {
  children: ReactNode;
  /** Direction / style of the entrance */
  variant?: "up" | "left" | "right" | "zoom";
  /** Delay in ms, handy for staggering items in a list */
  delay?: number;
  as?: ElementType;
  className?: string;
  /** Re-hide when scrolled out of view (default: animate once) */
  repeat?: boolean;
};

/**
 * Fades/slides its children into view when scrolled to.
 * Styling lives in globals.css ([data-reveal]); content is only hidden
 * when <html> has the "js" class, so nothing is lost without JS.
 */
export function Reveal({ children, variant = "up", delay = 0, as: Tag = "div", className = "", repeat = false }: RevealProps) {
  const ref = useRef<HTMLElement>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (typeof IntersectionObserver === "undefined") {
      el.dataset.shown = "true";
      return;
    }
    const io = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          el.dataset.shown = "true";
          if (!repeat) io.disconnect();
        } else if (repeat) {
          el.dataset.shown = "false";
        }
      },
      { threshold: 0.12, rootMargin: "0px 0px -8% 0px" },
    );
    io.observe(el);
    return () => io.disconnect();
  }, [repeat]);

  return (
    <Tag
      ref={ref}
      data-reveal={variant}
      className={className}
      style={delay ? ({ "--reveal-delay": `${delay}ms` } as CSSProperties) : undefined}
    >
      {children}
    </Tag>
  );
}
