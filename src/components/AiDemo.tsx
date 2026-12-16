"use client";

import { useEffect, useState } from "react";
import { Send, Sparkles } from "./icons";
import { useTypewriter } from "./motion/useTypewriter";

const suggestions: Record<string, string[]> = {
  Playful: [
    "Caught a brilliant gig in Camden last week. Now I need someone with good taste to recommend the next one 👀",
    "Define 'good'. Are we talking stadium singalong or tiny basement jazz club?",
  ],
  Flirty: [
    "Live music and a Sunday roast? You might be my type of trouble.",
    "Tell me your go-to karaoke song and I'll decide if we're compatible 😉",
  ],
  Witty: [
    "Last gig I went to, I lost my voice and my dignity. Worth it. You?",
    "I rank people by their Sunday roast opinions. Choose your answer wisely.",
  ],
  Respectful: [
    "I'd love to hear what you've been listening to lately. Any recommendations?",
    "Your profile mentions live music. What's the best show you've ever been to?",
  ],
};

const tones = Object.keys(suggestions);

/** Animated chat mock-up showing Sorevya AI suggesting replies. */
export function AiDemo() {
  const [tone, setTone] = useState(tones[0]);
  const [auto, setAuto] = useState(true);
  const [picked, setPicked] = useState<string | null>(null);
  const { text: typing } = useTypewriter(["Sorevya AI is thinking…", "Reading the vibe…", "Matching your tone…"], {
    holdMs: 1400,
    typeMs: 45,
  });

  // Rotate tones automatically until the visitor clicks one
  useEffect(() => {
    if (!auto || window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;
    const id = setInterval(() => setTone((t) => tones[(tones.indexOf(t) + 1) % tones.length]), 5000);
    return () => clearInterval(id);
  }, [auto]);

  return (
    <div className="relative">
      <div aria-hidden="true" className="absolute inset-0 -z-10 animate-orbit rounded-[3rem] bg-royal-500/25 blur-3xl lg:-inset-6" />
      <div className="rounded-[2rem] border border-white/10 bg-plum-900/90 p-5 shadow-2xl sm:p-7">
        <div className="flex items-center gap-3 border-b border-white/5 pb-4">
          <span className="bg-gradient-gold relative flex h-11 w-11 items-center justify-center rounded-full font-display font-bold text-plum-950">
            J
            <span className="absolute -bottom-0.5 -right-0.5 h-3 w-3 rounded-full border-2 border-plum-900 bg-emerald-400" />
          </span>
          <div>
            <p className="font-semibold text-cream-50">Jordan</p>
            <p className="text-xs text-cream-500">Verified · Loves live music &amp; Sunday roasts</p>
          </div>
        </div>

        <div className="space-y-3 py-5">
          <div className="max-w-[80%] animate-fade-up rounded-2xl rounded-tl-md bg-plum-800 px-4 py-2.5 text-sm text-cream-100">
            Hey! Saw you&apos;re into live music too. Been to anything good lately? 🎶
          </div>
          {picked && (
            <div key={picked} className="ml-auto max-w-[80%] animate-fade-up rounded-2xl rounded-tr-md bg-gradient-to-br from-gold-300 to-gold-500 px-4 py-2.5 text-sm font-medium text-plum-950">
              {picked}
            </div>
          )}
        </div>

        <div className="rounded-2xl border border-royal-300/30 bg-royal-600/15 p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-royal-200">
              <Sparkles size={14} className="animate-pulse" /> Sorevya AI suggestions
            </p>
            <div role="radiogroup" aria-label="Tone" className="flex flex-wrap gap-1">
              {tones.map((t) => (
                <button
                  key={t}
                  type="button"
                  role="radio"
                  aria-checked={tone === t}
                  onClick={() => {
                    setAuto(false);
                    setTone(t);
                  }}
                  className={`rounded-full px-2.5 py-1 text-[11px] font-semibold transition-all duration-300 ${
                    tone === t ? "scale-105 bg-gold-300 text-plum-950" : "bg-white/5 text-cream-300 hover:bg-white/10"
                  }`}
                >
                  {t}
                </button>
              ))}
            </div>
          </div>
          <div key={tone} className="mt-3 space-y-2">
            {suggestions[tone].map((s, i) => (
              <button
                key={s}
                type="button"
                onClick={() => {
                  setAuto(false);
                  setPicked(s);
                }}
                className="block w-full animate-fade-up rounded-xl border border-white/5 bg-plum-950/60 px-3.5 py-2.5 text-left text-[13px] leading-snug text-cream-100 transition-all hover:-translate-y-0.5 hover:border-gold-300/40"
                style={{ animationDelay: `${i * 140}ms` }}
              >
                {s}
              </button>
            ))}
          </div>
          <p className="mt-3 flex items-center gap-1.5 text-[11px] text-cream-500">
            <span className="flex gap-0.5">
              <span className="h-1 w-1 animate-bounce rounded-full bg-royal-200" />
              <span className="h-1 w-1 animate-bounce rounded-full bg-royal-200 [animation-delay:150ms]" />
              <span className="h-1 w-1 animate-bounce rounded-full bg-royal-200 [animation-delay:300ms]" />
            </span>
            {typing}
          </p>
        </div>

        <div className="mt-4 flex items-center gap-2 rounded-full border border-white/10 bg-plum-950/70 py-1.5 pl-4 pr-1.5">
          <span className="flex-1 truncate text-sm text-cream-500">{picked ? "Tap send when you're happy" : "Write a message…"}</span>
          <span className="bg-gradient-gold flex h-9 w-9 items-center justify-center rounded-full text-plum-950 transition-transform hover:scale-110">
            <Send size={16} />
          </span>
        </div>
        <p className="mt-3 text-center text-[11px] text-cream-500">Tap a tone or a suggestion to try it</p>
      </div>
    </div>
  );
}
