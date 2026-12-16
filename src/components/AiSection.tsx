import Link from "next/link";
import { SectionHeading } from "./SectionHeading";
import { ArrowRight, Check, Sparkles } from "./icons";
import { Reveal } from "./motion/Reveal";
import { AiDemo } from "./AiDemo";

const points = [
  "Openers inspired by someone's public profile",
  "Reply ideas when the conversation stalls",
  "A bio that actually sounds like you",
  "Gentle nudges if a message could land wrong",
];

/** Landing-page teaser for Sorevya AI; full details live on /ai. */
export function AiSection() {
  return (
    <section id="ai" className="relative overflow-hidden py-20 sm:py-24">
      <div className="mx-auto grid max-w-7xl items-center gap-16 px-5 sm:px-8 lg:grid-cols-2">
        <Reveal variant="left">
          <SectionHeading
            align="left"
            eyebrow="Meet Sorevya AI"
            title={
              <>
                Your AI wingman for <span className="text-gradient-royal">better</span> first messages
              </>
            }
            body="Never stare at a blank chat again. Sorevya AI reads the vibe and suggests what to say. You stay in control, and nothing is sent without your tap."
          />

          <ul className="mt-8 space-y-3.5">
            {points.map((p, i) => (
              <Reveal as="li" key={p} delay={200 + i * 100} className="flex items-start gap-3 text-cream-100">
                <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-royal-400/20 text-royal-200">
                  <Check size={14} />
                </span>
                <span className="text-[15px] leading-relaxed">{p}</span>
              </Reveal>
            ))}
          </ul>

          <div className="mt-9 flex flex-wrap items-center gap-4">
            <Link
              href="/ai"
              className="bg-gradient-royal btn-shine inline-flex items-center gap-2 rounded-full px-7 py-3.5 text-sm font-bold text-cream-50 shadow-[0_14px_40px_-12px_rgba(156,12,180,0.8)] transition-transform hover:-translate-y-0.5"
            >
              <Sparkles size={18} /> Discover Sorevya AI
            </Link>
            <Link href="/ai#how-it-protects-you" className="group inline-flex items-center gap-1.5 text-sm font-semibold text-cream-300 hover:text-gold-200">
              How it protects your privacy
              <ArrowRight size={16} className="transition-transform group-hover:translate-x-1" />
            </Link>
          </div>
        </Reveal>

        <Reveal variant="right" delay={150}>
          <AiDemo />
        </Reveal>
      </div>
    </section>
  );
}
