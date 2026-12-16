"use client";

import { useEffect, useState } from "react";

const reducedMotion = () =>
  typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

/**
 * Types out each phrase, pauses, erases, then moves to the next.
 * Returns the visible text and the index of the current phrase.
 * With reduced motion it simply shows each phrase in full.
 */
export function useTypewriter(phrases: string[], { typeMs = 38, eraseMs = 18, holdMs = 2600, startDelay = 600 } = {}) {
  const [index, setIndex] = useState(0);
  const [text, setText] = useState(phrases[0] ?? "");
  const [started, setStarted] = useState(false);

  useEffect(() => {
    if (reducedMotion()) {
      const id = setInterval(() => {
        setIndex((i) => {
          const n = (i + 1) % phrases.length;
          setText(phrases[n]);
          return n;
        });
      }, holdMs + 1500);
      return () => clearInterval(id);
    }

    let cancelled = false;
    let timer: ReturnType<typeof setTimeout>;
    const sleep = (ms: number) => new Promise<void>((r) => (timer = setTimeout(r, ms)));

    (async () => {
      await sleep(startDelay);
      let i = 0;
      setText("");
      setStarted(true);
      while (!cancelled) {
        const phrase = phrases[i];
        setIndex(i);
        for (let c = 1; c <= phrase.length && !cancelled; c++) {
          setText(phrase.slice(0, c));
          await sleep(typeMs);
        }
        await sleep(holdMs);
        for (let c = phrase.length; c >= 0 && !cancelled; c--) {
          setText(phrase.slice(0, c));
          await sleep(eraseMs);
        }
        i = (i + 1) % phrases.length;
        await sleep(300);
      }
    })();

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
    // phrases are static per component
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return { text, index, typing: started };
}
