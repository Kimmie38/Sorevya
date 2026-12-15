import { SectionHeading } from "./SectionHeading";
import { Reveal } from "./motion/Reveal";

const steps = [
  {
    n: "01",
    title: "Create your profile",
    body: "Sign up with your email and choose your profile type: single, couple or group. It takes about two minutes.",
  },
  {
    n: "02",
    title: "Verify you're 18+",
    body: "A quick age check with our certified partner, usually a selfie age estimate. You earn your verified badge and unlock private features.",
  },
  {
    n: "03",
    title: "Set your privacy",
    body: "Decide who sees what, how precise your location is, and who can contact you. You can change it any time.",
  },
  {
    n: "04",
    title: "Discover & connect",
    body: "Browse nearby members, join communities and send a connection request. Spark can help with the first message.",
  },
];

export function HowItWorks() {
  return (
    <section id="how-it-works" className="relative overflow-hidden py-20 sm:py-24">
      <div aria-hidden="true" className="absolute inset-x-0 top-1/2 -z-10 h-72 -translate-y-1/2 animate-glow bg-gradient-to-r from-royal-600/0 via-royal-600/25 to-royal-600/0 blur-3xl" />
      <div className="mx-auto max-w-7xl px-5 sm:px-8">
        <Reveal>
          <SectionHeading
            eyebrow="How it works"
            title={
              <>
                From hello to <span className="text-gradient-gold">verified</span> in minutes
              </>
            }
          />
        </Reveal>

        <Reveal as="ol" className="relative mt-16 grid gap-10 md:grid-cols-2 lg:grid-cols-4 lg:gap-6">
          {/* Connector line draws itself on reveal (desktop) */}
          <span
            aria-hidden="true"
            className="draw-line absolute left-[12%] right-[12%] top-8 hidden h-px bg-gradient-to-r from-gold-300/0 via-gold-300/60 to-gold-300/0 lg:block"
          />
          {steps.map((s, i) => (
            <li key={s.n} className="relative flex flex-col items-center text-center">
              <Reveal variant="zoom" delay={250 + i * 180}>
                <span className="group relative z-10 flex h-16 w-16 items-center justify-center rounded-full border border-gold-300/40 bg-plum-900 font-display text-lg font-semibold text-gold-200 shadow-[0_0_40px_-8px_rgba(252,180,12,0.5)] transition-all duration-500 hover:scale-110 hover:bg-gold-300 hover:text-plum-950">
                  {s.n}
                  <span aria-hidden="true" className="absolute inset-0 animate-pulse-ring rounded-full" style={{ animationDelay: `${i * 0.6}s` }} />
                </span>
              </Reveal>
              <Reveal delay={350 + i * 180}>
                <h3 className="mt-6 text-lg font-bold text-cream-50">{s.title}</h3>
                <p className="mx-auto mt-2.5 max-w-xs text-[15px] leading-relaxed text-cream-300">{s.body}</p>
              </Reveal>
            </li>
          ))}
        </Reveal>
      </div>
    </section>
  );
}
