import type { Metadata } from "next";
import Link from "next/link";
import { Flag, ImageLock, Lock, ScanCheck, ShieldCheck, Ban } from "@/components/icons";
import { Reveal } from "@/components/motion/Reveal";
import { SpotlightCard } from "@/components/motion/SpotlightCard";
import { PageHero } from "@/components/PageHero";
import { pillars } from "@/components/Safety";
import { SectionHeading } from "@/components/SectionHeading";
import { site } from "@/lib/site";

export const metadata: Metadata = {
  title: "Safety Centre",
  description:
    "How Sorevya keeps members safe: real age verification, consent-first private photos, image scanning, fast reporting and support for non-consensual image abuse.",
};

const ageSteps = [
  { title: "Sign up", body: "Create your account and confirm your email address." },
  { title: "Quick age check", body: "Complete a short check with our certified partner, usually a selfie age estimate, or an ID check if needed." },
  { title: "Get verified", body: "We store only the result. Your badge appears and private features unlock." },
];

const photoFlow = [
  { icon: Lock, title: "Both verified", body: "Private sharing only switches on when both members have passed age assurance." },
  { icon: ImageLock, title: "Request & accept", body: "The recipient must accept your request first, and can decline or stop at any time." },
  { icon: ScanCheck, title: "Scanned first", body: "Every image is automatically checked, including for illegal content, before delivery." },
  { icon: ShieldCheck, title: "Expiring access", body: "Photos are delivered through short-lived private links. Never a public URL." },
  { icon: Ban, title: "Block = revoke", body: "Blocking someone ends their access to everything you've shared with them." },
];

const reportSteps = [
  { title: "You report", body: "Tap report on any profile, post, message or image and tell us what's wrong." },
  { title: "We review", body: "Reports go to our moderation team. Non-consensual image reports are treated as urgent." },
  { title: "We act", body: "Warnings, content removal, suspension or permanent bans. Repeat offenders are tracked." },
  { title: "Recorded", body: "Every moderation action is logged, and serious cases are escalated to the authorities." },
];

const meetingTips = [
  "Meet somewhere public for the first time, like a busy bar, café or restaurant.",
  "Tell a friend where you're going, who with, and when you expect to be home.",
  "Arrange your own transport there and back.",
  "Keep conversations on Sorevya until you're comfortable, so reporting stays easy.",
  "Never send money to someone you've met online, however convincing the story.",
  "Trust your instincts. You can leave, unmatch or block at any time, no explanation needed.",
];

export default function SafetyPage() {
  return (
    <>
      <PageHero
        crumbs={[{ label: "Safety Centre" }]}
        eyebrow="Safety Centre"
        title={
          <>
            Explore freely. <span className="text-shimmer-gold">Stay safe.</span>
          </>
        }
        body="Safety, privacy and consent are built into every part of Sorevya. Here's how we protect you, and how you can get help fast."
      >
        <div className="flex flex-col items-center justify-center gap-3 sm:flex-row">
          <Link
            href={site.routes.report}
            className="btn-shine inline-flex items-center gap-2 rounded-full bg-heart-500 px-7 py-3.5 text-sm font-bold text-cream-50 shadow-[0_14px_40px_-12px_rgba(248,12,35,0.7)] transition-transform hover:-translate-y-0.5"
          >
            <Flag size={18} /> Report something
          </Link>
          <Link href={site.routes.guidelines} className="rounded-full border border-white/15 px-7 py-3.5 text-sm font-semibold text-cream-100 hover:border-gold-300/50">
            Community guidelines
          </Link>
        </div>
      </PageHero>

      {/* Pillars */}
      <section className="relative py-16 sm:py-20">
        <div className="mx-auto grid max-w-7xl gap-5 px-5 sm:grid-cols-2 sm:px-8 lg:grid-cols-3">
          {pillars.map(({ icon: Icon, title, body }, i) => (
            <Reveal key={title} delay={(i % 3) * 110}>
              <SpotlightCard className="h-full rounded-3xl border border-white/[0.07] bg-plum-900/70 p-7 transition-all duration-500 hover:-translate-y-1 hover:border-gold-300/30">
                <span className="relative inline-flex h-12 w-12 items-center justify-center rounded-2xl bg-gold-300/10 text-gold-300 transition-all duration-500 group-hover:rotate-6 group-hover:bg-gold-300 group-hover:text-plum-950">
                  <Icon size={22} />
                </span>
                <h2 className="relative mt-5 text-lg font-bold text-cream-50">{title}</h2>
                <p className="relative mt-2 text-[15px] leading-relaxed text-cream-300">{body}</p>
              </SpotlightCard>
            </Reveal>
          ))}
        </div>
      </section>

      {/* Age verification */}
      <section id="age-verification" className="relative py-20 sm:py-24">
        <div className="mx-auto max-w-6xl px-5 sm:px-8">
          <Reveal>
            <SectionHeading
              eyebrow="Age verification"
              title={
                <>
                  More than an <span className="text-gradient-gold">18+ button</span>
                </>
              }
              body="UK online safety rules expect real age checks for adult services, and so do we. It's quick, private, and you only do it once."
            />
          </Reveal>
          <Reveal as="ol" className="relative mt-14 grid gap-8 md:grid-cols-3">
            <span aria-hidden="true" className="draw-line absolute left-[16%] right-[16%] top-7 hidden h-px bg-gradient-to-r from-gold-300/0 via-gold-300/60 to-gold-300/0 md:block" />
            {ageSteps.map((s, i) => (
              <li key={s.title} className="relative text-center">
                <Reveal variant="zoom" delay={200 + i * 200}>
                  <span className="relative z-10 mx-auto flex h-14 w-14 items-center justify-center rounded-full border border-gold-300/40 bg-plum-900 font-display text-lg text-gold-200 shadow-[0_0_40px_-8px_rgba(252,180,12,0.5)]">
                    {i + 1}
                  </span>
                </Reveal>
                <h3 className="mt-5 text-lg font-bold text-cream-50">{s.title}</h3>
                <p className="mx-auto mt-2 max-w-xs text-[15px] leading-relaxed text-cream-300">{s.body}</p>
              </li>
            ))}
          </Reveal>
        </div>
      </section>

      {/* Private photos */}
      <section id="private-photos" className="relative py-20 sm:py-24">
        <div className="mx-auto max-w-7xl px-5 sm:px-8">
          <div className="overflow-hidden rounded-[2.5rem] border border-white/[0.07] bg-gradient-to-br from-royal-700/40 via-plum-900 to-plum-950 p-8 sm:p-12">
            <Reveal>
              <SectionHeading
                eyebrow="Private photos"
                title={
                  <>
                    Consent <span className="text-gradient-royal">before</span> content
                  </>
                }
                body="Explicit photos are never allowed on public profiles. Private sharing follows five rules, every time."
              />
            </Reveal>
            <div className="mt-12 grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
              {photoFlow.map(({ icon: Icon, title, body }, i) => (
                <Reveal key={title} delay={i * 120} variant="up">
                  <div className="group relative h-full rounded-2xl border border-white/[0.07] bg-plum-950/50 p-5 transition-all duration-500 hover:-translate-y-1 hover:border-royal-300/40">
                    <span className="absolute right-4 top-4 font-display text-sm text-cream-500">0{i + 1}</span>
                    <Icon size={26} className="text-royal-200 transition-transform duration-500 group-hover:scale-110" />
                    <h3 className="mt-4 font-bold text-cream-50">{title}</h3>
                    <p className="mt-1.5 text-sm leading-relaxed text-cream-300">{body}</p>
                  </div>
                </Reveal>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* Reporting */}
      <section id="reporting" className="relative py-20 sm:py-24">
        <div className="mx-auto max-w-6xl px-5 sm:px-8">
          <Reveal>
            <SectionHeading eyebrow="Reporting" title="What happens when you report" />
          </Reveal>
          <div className="mt-12 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {reportSteps.map((s, i) => (
              <Reveal key={s.title} delay={i * 120}>
                <div className="h-full rounded-3xl border border-white/[0.07] bg-plum-900/70 p-6">
                  <div className="flex items-center gap-3">
                    <span className="bg-gradient-gold flex h-9 w-9 items-center justify-center rounded-full font-display text-sm font-bold text-plum-950">{i + 1}</span>
                    <h3 className="font-bold text-cream-50">{s.title}</h3>
                  </div>
                  <p className="mt-3 text-sm leading-relaxed text-cream-300">{s.body}</p>
                </div>
              </Reveal>
            ))}
          </div>

          {/* NCII callout */}
          <Reveal variant="zoom" delay={100} className="mt-10">
            <div className="relative overflow-hidden rounded-3xl border border-heart-500/40 bg-gradient-to-br from-heart-500/15 via-plum-900 to-plum-900 p-7 sm:p-10">
              <div aria-hidden="true" className="absolute -right-16 -top-16 h-48 w-48 animate-glow rounded-full bg-heart-500/25 blur-3xl" />
              <div className="relative grid gap-6 lg:grid-cols-[1.4fr_1fr] lg:items-center">
                <div>
                  <p className="text-xs font-bold uppercase tracking-[0.2em] text-heart-400">Urgent</p>
                  <h3 className="mt-2 font-display text-2xl font-semibold text-cream-50 sm:text-3xl">
                    Has someone shared an intimate image of you without consent?
                  </h3>
                  <p className="mt-3 text-[15px] leading-relaxed text-cream-300">
                    Report it now. We review these reports urgently, remove the image, suspend the account, keep evidence securely and
                    escalate to the authorities where required. It is not your fault, and you don&apos;t need an account to report.
                  </p>
                </div>
                <div className="flex flex-col gap-3">
                  <Link href={`${site.routes.report}?type=ncii`} className="btn-shine rounded-full bg-heart-500 px-6 py-3.5 text-center text-sm font-bold text-cream-50">
                    Report an image urgently
                  </Link>
                  <a
                    href="https://revengepornhelpline.org.uk"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="rounded-full border border-white/15 px-6 py-3 text-center text-sm font-semibold text-cream-100 hover:border-white/30"
                  >
                    Revenge Porn Helpline (UK) ↗
                  </a>
                  <a
                    href="https://stopncii.org"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="rounded-full border border-white/15 px-6 py-3 text-center text-sm font-semibold text-cream-100 hover:border-white/30"
                  >
                    StopNCII.org ↗
                  </a>
                </div>
              </div>
            </div>
          </Reveal>
        </div>
      </section>

      {/* Meeting tips */}
      <section id="meeting-safely" className="relative py-20 sm:py-24">
        <div className="mx-auto grid max-w-6xl gap-12 px-5 sm:px-8 lg:grid-cols-[0.9fr_1.1fr] lg:items-start">
          <Reveal variant="left">
            <SectionHeading
              align="left"
              eyebrow="Meeting up"
              title={
                <>
                  Meeting <span className="text-gradient-gold">safely</span> in person
                </>
              }
              body="Most meet-ups are great fun. A few simple habits make sure they stay that way."
            />
            <div className="mt-8 rounded-2xl border border-gold-300/30 bg-gold-300/[0.06] p-5">
              <p className="font-bold text-gold-200">In an emergency, call 999.</p>
              <p className="mt-1 text-sm text-cream-300">If you can&apos;t speak, call 999 from a mobile, listen to the questions, then press 55 when prompted so the operator knows it&apos;s a genuine emergency.</p>
            </div>
          </Reveal>
          <ul className="space-y-3">
            {meetingTips.map((t, i) => (
              <Reveal as="li" key={t} delay={i * 90} variant="right">
                <div className="flex items-start gap-4 rounded-2xl border border-white/[0.07] bg-plum-900/70 p-5 transition-colors hover:border-gold-300/30">
                  <span className="font-display text-lg text-gold-300">{String(i + 1).padStart(2, "0")}</span>
                  <p className="text-[15px] leading-relaxed text-cream-100">{t}</p>
                </div>
              </Reveal>
            ))}
          </ul>
        </div>
      </section>
    </>
  );
}
