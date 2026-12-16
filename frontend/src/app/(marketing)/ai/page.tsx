import type { Metadata } from "next";
import Link from "next/link";
import { Accordion } from "@/components/Faq";
import { Ban, EyeOff, Lock, MessageCircle, ShieldCheck, Sparkles, Users, Heart } from "@/components/icons";
import { Reveal } from "@/components/motion/Reveal";
import { SpotlightCard } from "@/components/motion/SpotlightCard";
import { PageHero } from "@/components/PageHero";
import { SectionHeading } from "@/components/SectionHeading";
import { AiDemo } from "@/components/AiDemo";
import { faqs, site } from "@/lib/site";

export const metadata: Metadata = {
  title: "Sorevya AI: your dating wingman",
  description: "Sorevya AI suggests openers, replies and bios in your tone. You stay in control: nothing is sent without your tap and Sorevya AI never sees your photos.",
};

const abilities = [
  { icon: Sparkles, title: "Perfect openers", body: "Personalised first messages inspired by someone's public profile, so you never send a boring 'hey'." },
  { icon: MessageCircle, title: "Reply ideas", body: "Conversation gone quiet? Get three fresh replies in the tone you choose: playful, flirty, witty or respectful." },
  { icon: Users, title: "Bio writer", body: "Turn a few keywords into a bio that sounds like you, with versions for couples and groups too." },
  { icon: Heart, title: "Message coach", body: "A gentle heads-up if a message might come across wrong, plus a smoother way to say it." },
];

const privacy = [
  { icon: Lock, title: "Minimal data", body: "Sorevya AI only uses public profile details and, for replies, the last few messages, with names, numbers and locations stripped out." },
  { icon: EyeOff, title: "Never your photos", body: "Images are never sent to Sorevya AI. Not public photos, not private ones." },
  { icon: ShieldCheck, title: "You press send", body: "Sorevya AI suggests. You decide. Nothing is ever sent automatically on your behalf." },
  { icon: Ban, title: "Respect built in", body: "Sorevya AI won't help with pressure, manipulation or ignoring a 'no'. Ever." },
];

export default function AiPage() {
  return (
    <>
      <PageHero
        crumbs={[{ label: "Sorevya AI" }]}
        eyebrow="Meet Sorevya AI"
        title={
          <>
            Your AI <span className="text-gradient-royal">wingman</span>
          </>
        }
        body="Sorevya AI reads the vibe and helps you say the right thing, from the first hello to the perfect bio. Always your words, your call."
      >
        <Link
          href={site.routes.register}
          className="bg-gradient-royal btn-shine inline-flex items-center gap-2 rounded-full px-8 py-4 text-base font-bold text-cream-50 shadow-[0_14px_40px_-12px_rgba(156,12,180,0.8)] transition-transform hover:-translate-y-0.5"
        >
          <Sparkles size={18} /> Try Sorevya AI free
        </Link>
      </PageHero>

      {/* Live demo */}
      <section className="relative pb-20">
        <div className="mx-auto grid max-w-6xl items-center gap-14 px-5 sm:px-8 lg:grid-cols-[0.9fr_1.1fr]">
          <Reveal variant="left">
            <SectionHeading
              align="left"
              eyebrow="Try it"
              title="Pick a tone. Tap a line."
              body="This is how Sorevya AI looks inside a chat. Switch tones to see how the suggestions change, then tap one to drop it in."
            />
          </Reveal>
          <Reveal variant="right" delay={120}>
            <AiDemo />
          </Reveal>
        </div>
      </section>

      {/* Abilities */}
      <section className="relative py-20 sm:py-24">
        <div className="mx-auto max-w-7xl px-5 sm:px-8">
          <Reveal>
            <SectionHeading eyebrow="What Sorevya AI does" title="Four ways Sorevya AI helps" />
          </Reveal>
          <div className="mt-14 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {abilities.map(({ icon: Icon, title, body }, i) => (
              <Reveal key={title} delay={i * 110}>
                <SpotlightCard className="h-full rounded-3xl border border-white/[0.07] bg-plum-900/70 p-7 transition-all duration-500 hover:-translate-y-1.5 hover:border-royal-300/40">
                  <span className="bg-gradient-royal relative inline-flex h-12 w-12 items-center justify-center rounded-2xl text-cream-50 transition-transform duration-500 group-hover:-rotate-6 group-hover:scale-110">
                    <Icon size={22} />
                  </span>
                  <h3 className="relative mt-5 text-lg font-bold text-cream-50">{title}</h3>
                  <p className="relative mt-2 text-[15px] leading-relaxed text-cream-300">{body}</p>
                </SpotlightCard>
              </Reveal>
            ))}
          </div>
        </div>
      </section>

      {/* Privacy */}
      <section id="how-it-protects-you" className="relative py-20 sm:py-24">
        <div className="mx-auto max-w-6xl px-5 sm:px-8">
          <div className="overflow-hidden rounded-[2.5rem] border border-white/[0.07] bg-gradient-to-br from-plum-850 via-plum-900 to-plum-950 p-8 sm:p-12 lg:p-14">
            <Reveal>
              <SectionHeading
                eyebrow="Privacy"
                title={
                  <>
                    Smart, but <span className="text-gradient-gold">discreet</span>
                  </>
                }
                body="Sorevya AI is designed to know as little as possible about you and the people you talk to."
              />
            </Reveal>
            <div className="mt-12 grid gap-8 sm:grid-cols-2">
              {privacy.map(({ icon: Icon, title, body }, i) => (
                <Reveal key={title} delay={i * 110} className="group flex gap-4">
                  <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-gold-300/10 text-gold-300 transition-all duration-500 group-hover:bg-gold-300 group-hover:text-plum-950">
                    <Icon size={22} />
                  </span>
                  <div>
                    <h3 className="font-bold text-cream-50">{title}</h3>
                    <p className="mt-1.5 text-sm leading-relaxed text-cream-300">{body}</p>
                  </div>
                </Reveal>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* Allowance + FAQ */}
      <section className="relative py-20 sm:py-24">
        <div className="mx-auto max-w-3xl px-5 sm:px-8">
          <Reveal>
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="rounded-3xl border border-white/[0.08] bg-plum-900/80 p-6 text-center">
                <p className="text-sm font-semibold text-cream-300">Free</p>
                <p className="mt-1 font-display text-3xl text-cream-50">3 a day</p>
                <p className="mt-1 text-xs text-cream-500">Sorevya AI suggestions</p>
              </div>
              <div className="ring-gold-soft rounded-3xl bg-gradient-to-br from-royal-600/40 via-plum-850 to-plum-900 p-6 text-center">
                <p className="text-sm font-semibold text-gold-200">Premium</p>
                <p className="text-shimmer-gold mt-1 font-display text-3xl">Unlimited</p>
                <p className="mt-1 text-xs text-cream-500">Sorevya AI suggestions</p>
              </div>
            </div>
          </Reveal>
          <Reveal delay={120} className="mt-14">
            <h2 className="mb-8 text-center font-display text-2xl font-semibold text-cream-50 sm:text-3xl">Sorevya AI questions</h2>
            <Accordion items={faqs.filter((f) => f.category === "Sorevya AI")} />
          </Reveal>
          <div className="mt-10 text-center">
            <Link href="/membership" className="text-sm font-semibold text-gold-300 hover:underline">
              Compare Free and Premium →
            </Link>
          </div>
        </div>
      </section>
    </>
  );
}
