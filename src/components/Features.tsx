import type { ComponentType, SVGProps } from "react";
import { BadgeCheck, ImageLock, MapPin, MessageCircle, Sparkles, Users } from "./icons";
import { Reveal } from "./motion/Reveal";
import { SectionHeading } from "./SectionHeading";
import { SpotlightCard } from "./motion/SpotlightCard";

type Feature = {
  icon: ComponentType<SVGProps<SVGSVGElement> & { size?: number }>;
  title: string;
  body: string;
  accent: "gold" | "royal";
};

const features: Feature[] = [
  {
    icon: Users,
    title: "Made for singles",
    body: "One person, one verified account. Show your vibe with interests, prompts and photos that you control, and meet people who are here for the same reasons.",
    accent: "gold",
  },
  {
    icon: BadgeCheck,
    title: "Verified members",
    body: "Age assurance through a certified provider plus optional photo verification. Look for the gold badge in search and on every profile.",
    accent: "royal",
  },
  {
    icon: ImageLock,
    title: "Private photos, by consent",
    body: "Share private photos only with verified adults who accept your request. No public links, every image scanned, and access ends the moment you block.",
    accent: "gold",
  },
  {
    icon: MapPin,
    title: "Discovery that protects you",
    body: "Find people nearby by miles or area, filtered by profile type, age, interests and verification. Your exact location is never shown.",
    accent: "royal",
  },
  {
    icon: MessageCircle,
    title: "Communities & real-time chat",
    body: "Join communities around shared interests, post listings and chat one-to-one in real time, with mute, block and report always one tap away.",
    accent: "gold",
  },
  {
    icon: Sparkles,
    title: "Sorevya AI, your wingman",
    body: "Stuck on what to say? Sorevya AI suggests openers and replies in your tone, and helps you write a bio that sounds like you.",
    accent: "royal",
  },
];

export function Features() {
  return (
    <section id="features" className="relative py-16 sm:py-20">
      <div className="mx-auto max-w-7xl px-5 sm:px-8">
        <Reveal>
        <SectionHeading
          eyebrow="Why Sorevya"
          title={
            <>
              A community built on <span className="text-gradient-gold">trust</span>
            </>
          }
          body="Everything you'd expect from a modern dating app, with the safety, privacy and consent controls a grown-up community deserves."
        />
        </Reveal>

        <div className="mt-16 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {features.map(({ icon: Icon, title, body, accent }, i) => (
            <Reveal key={title} delay={(i % 3) * 110} className="h-full">
              <SpotlightCard className="h-full overflow-hidden rounded-3xl border border-white/[0.07] bg-plum-900/70 p-7 transition-all duration-500 hover:-translate-y-1.5 hover:border-gold-300/30 hover:shadow-[0_30px_60px_-30px_rgba(156,12,180,0.6)]">
                <div
                  aria-hidden="true"
                  className={`absolute -right-16 -top-16 h-40 w-40 rounded-full blur-3xl transition-all duration-700 group-hover:scale-150 ${
                    accent === "gold" ? "bg-gold-400/15" : "bg-royal-400/20"
                  }`}
                />
                <span
                  className={`relative inline-flex h-12 w-12 items-center justify-center rounded-2xl transition-transform duration-500 group-hover:-rotate-6 group-hover:scale-110 ${
                    accent === "gold" ? "bg-gradient-gold text-plum-950" : "bg-gradient-royal text-cream-50"
                  }`}
                >
                  <Icon size={22} />
                </span>
                <h3 className="relative mt-6 text-lg font-bold text-cream-50">{title}</h3>
                <p className="relative mt-2.5 text-[15px] leading-relaxed text-cream-300">{body}</p>
              </SpotlightCard>
            </Reveal>
          ))}
        </div>
      </div>
    </section>
  );
}
