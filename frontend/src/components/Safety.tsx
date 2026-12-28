import Link from "next/link";
import { site } from "@/lib/site";
import { SectionHeading } from "./SectionHeading";
import { Ban, EyeOff, Flag, ImageLock, ScanCheck, ShieldCheck } from "./icons";
import { Reveal } from "./motion/Reveal";

export const pillars = [
  {
    icon: ShieldCheck,
    title: "Real age assurance",
    body: "Not just an 18+ button. Every member completes an age check with a certified third-party provider before using private features.",
  },
  {
    icon: ImageLock,
    title: "Consent before content",
    body: "Private photos only move between verified adults after the recipient says yes. Nothing explicit is ever allowed on public profiles.",
  },
  {
    icon: ScanCheck,
    title: "Every upload scanned",
    body: "Images are automatically checked, including for illegal content, before anyone sees them. Flagged content goes straight to our moderators.",
  },
  {
    icon: Flag,
    title: "Report anything, fast",
    body: "Report profiles, posts, messages or individual images in two taps. Reports of non-consensual images get urgent review and immediate removal.",
  },
  {
    icon: EyeOff,
    title: "Your location stays yours",
    body: "We show approximate distance, never where you are. Hide your location, hide from specific people, or go incognito.",
  },
  {
    icon: Ban,
    title: "Block means gone",
    body: "Block someone and they can't see you, contact you or open anything you've shared with them. Repeat offenders are tracked and removed.",
  },
];

export function SafetyTeaser() {
  return (
    <section id="safety" className="relative py-20 sm:py-24">
      <div className="mx-auto max-w-7xl px-5 sm:px-8">
        <Reveal variant="zoom" className="overflow-hidden rounded-[2.5rem] border border-white/[0.07] bg-gradient-to-br from-plum-850 via-plum-900 to-plum-950 p-8 sm:p-12 lg:p-16">
          <div className="grid gap-12 lg:grid-cols-[0.85fr_1.15fr] lg:gap-16">
            <div>
              <SectionHeading
                align="left"
                eyebrow="Safety & privacy"
                title={
                  <>
                    Freedom works best when you feel <span className="text-gradient-gold">safe</span>
                  </>
                }
                body="We built Sorevya around strict online safety and data protection standards, so you can explore with confidence wherever you are."
              />
              <div className="mt-8 flex flex-col gap-3 sm:flex-row lg:flex-col xl:flex-row">
                <Link
                  href={site.routes.safety}
                  className="whitespace-nowrap rounded-full border border-gold-300/40 px-6 py-3 text-center text-sm font-semibold text-gold-200 transition-colors hover:bg-gold-300/10"
                >
                  Visit the Safety Centre
                </Link>
                <Link
                  href={site.routes.guidelines}
                  className="rounded-full px-6 py-3 text-center text-sm font-semibold text-cream-300 transition-colors hover:text-cream-50"
                >
                  Community guidelines →
                </Link>
              </div>
            </div>

            <div className="grid gap-x-8 gap-y-9 sm:grid-cols-2">
              {pillars.map(({ icon: Icon, title, body }, i) => (
                <Reveal key={title} delay={200 + i * 90} className="group">
                  <span className="inline-flex h-11 w-11 items-center justify-center rounded-xl bg-gold-300/10 text-gold-300 transition-all duration-500 group-hover:scale-110 group-hover:bg-gold-300 group-hover:text-plum-950">
                    <Icon size={22} />
                  </span>
                  <h3 className="mt-4 font-bold text-cream-50">{title}</h3>
                  <p className="mt-2 text-sm leading-relaxed text-cream-300">{body}</p>
                </Reveal>
              ))}
            </div>
          </div>
        </Reveal>
      </div>
    </section>
  );
}
