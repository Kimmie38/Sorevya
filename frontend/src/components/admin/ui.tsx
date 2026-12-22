"use client";

import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";

/** Load data when `deps` change. The previous data stays while the next lot loads, so the page doesn't jump. */
export function useLoad<T>(fn: () => Promise<T>, deps: unknown[] = []) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const latest = useRef(0);
  const load = useCallback(() => {
    const mine = ++latest.current;
    const current = () => mine === latest.current; // ignore answers that arrive after a newer request
    setError(null);
    setLoading(true);
    fn()
      .then((d) => current() && setData(d))
      .catch((e) => current() && setError(e instanceof Error ? e.message : "Couldn't load"))
      .finally(() => current() && setLoading(false));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
  useEffect(load, [load]);
  return { data, error, loading, reload: load };
}

export function Panel({ title, aside, children }: { title?: string; aside?: ReactNode; children: ReactNode }) {
  return (
    <section className="min-w-0 rounded-[1.75rem] border border-white/[0.07] bg-plum-900/70 p-5">
      {(title || aside) && (
        <div className="mb-4 flex items-center justify-between gap-3">
          {title && <h2 className="font-bold text-cream-50">{title}</h2>}
          {aside}
        </div>
      )}
      {children}
    </section>
  );
}

export function Loading({ error, onRetry }: { error: string | null; onRetry: () => void }) {
  if (error)
    return (
      <div className="rounded-2xl border border-heart-400/30 bg-heart-500/10 p-4 text-sm text-heart-400">
        {error}{" "}
        <button type="button" onClick={onRetry} className="font-semibold underline">
          Try again
        </button>
      </div>
    );
  return (
    <div className="space-y-3">
      {[0, 1, 2].map((i) => (
        <div key={i} className="h-20 animate-pulse rounded-2xl bg-white/[0.04]" />
      ))}
    </div>
  );
}

export const Empty = ({ children }: { children: ReactNode }) => <p className="rounded-2xl border border-dashed border-white/10 p-8 text-center text-sm text-cream-500">{children}</p>;

/** A row of small pill buttons where one is picked. */
export function Pills<T extends string | number>({ label, options, value, onChange }: { label: string; options: readonly { id: T; label: string }[]; value: T; onChange: (v: T) => void }) {
  return (
    <div role="group" aria-label={label} className="flex max-w-full gap-1 overflow-x-auto rounded-full border border-white/[0.07] bg-plum-900/70 p-1 [scrollbar-width:none]">
      {options.map((o) => (
        <button
          key={o.id}
          type="button"
          aria-pressed={value === o.id}
          onClick={() => onChange(o.id)}
          className={`h-8 shrink-0 rounded-full px-3.5 text-xs font-semibold transition-colors ${value === o.id ? "bg-gold-300/15 text-gold-200" : "text-cream-300 hover:text-cream-50"}`}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}
