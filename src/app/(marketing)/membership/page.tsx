import type { Metadata } from "next";
import Link from "next/link";
import { Accordion } from "@/components/Faq";
import { Check, X } from "@/components/icons";
import { PricingPlans } from "@/components/Membership";
import { Reveal } from "@/components/motion/Reveal";
import { PageHero } from "@/components/PageHero";
import { SectionHeading } from "@/components/SectionHeading";
import { faqs } from "@/lib/site";

export const metadata: Metadata = {
  title: "Membership & pricing",
  description: "Join Sorevya free, or go Premium monthly, every three months or annually for unlimited Sorevya AI, advanced filters and incognito browsing.",
};

type Cell = boolean | string;

/** TODO(client): confirm the final free vs premium split (PRD §6.12). */
const comparison: { feature: string; free: Cell; premium: Cell }[] = [
  { feature: "Your own verified profile", free: true, premium: true },
  { feature: "Age verification & verified badge", free: true, premium: true },
  { feature: "Search & distance-based discovery", free: true, premium: true },
  { feature: "Communities, posts & listings", free: true, premium: true },
  { feature: "Private messaging with connections", free: true, premium: true },
  { feature: "Private photo sharing (verified, by consent)", free: true, premium: true },
  { feature: "Connection requests", free: "Daily limit", premium: "Unlimited" },
  { feature: "Sorevya AI suggestions", free: "3 a day", premium: "Unlimited" },
  { feature: "Advanced filters & saved searches", free: false, premium: true },
  { feature: "See who viewed your profile", free: false, premium: true },
  { feature: "Incognito browsing", free: false, premium: true },
  { feature: "Priority placement in discovery", free: false, premium: true },
];

const billingPoints = [
  { title: "Choose your rhythm", body: "Pay monthly, every three months or once a year. Longer plans cost less per month." },
  { title: "Cancel any time", body: "Cancel from your dashboard in a couple of taps. Premium stays active until the end of your paid period." },
  { title: "Secure payments", body: "Payments are handled by a regulated provider. We never see or store your full card details." },
];

function CellView({ value, gold = false }: { value: Cell; gold?: boolean }) {
  if (value === true)
    return (
      <span className={`mx-auto flex h-7 w-7 items-center justify-center rounded-full ${gold ? "bg-gold-300 text-plum-950" : "bg-royal-400/20 text-royal-200"}`}>
        <Check size={16} />
        <span className="sr-only">Included</span>
      </span>
    );
  if (value === false)
    return (
      <span className="mx-auto flex h-7 w-7 items-center justify-center rounded-full text-cream-500/60">
        <X size={16} />
        <span className="sr-only">Not included</span>
      </span>
    );
  return <span className={`text-sm font-semibold ${gold ? "text-gold-200" : "text-cream-300"}`}>{value}</span>;
}

export default function MembershipPage() {
  return (
    <>
      <PageHero
        crumbs={[{ label: "Membership" }]}
        eyebrow="Membership"
        title={
          <>
            Free to join. <span className="text-shimmer-gold">Premium</span> when you want more.
          </>
        }
        body="Everything you need to meet people is free. Premium adds more reach, more control and unlimited Sorevya AI."
      />

      <section className="relative pb-20">
        <div className="mx-auto max-w-5xl px-5 sm:px-8">
          <PricingPlans />
        </div>
      </section>

      {/* Comparison table */}
      <section className="relative py-20 sm:py-24">
        <div className="mx-auto max-w-4xl px-5 sm:px-8">
          <Reveal>
            <SectionHeading eyebrow="Compare" title="Free vs Premium, side by side" />
          </Reveal>
          <Reveal delay={150} className="mt-12 overflow-hidden rounded-3xl border border-white/[0.07] bg-plum-900/70">
            <table className="w-full text-left">
              <caption className="sr-only">Free and Premium features compared</caption>
              <thead>
                <tr className="border-b border-white/[0.07] bg-plum-850/80">
                  <th scope="col" className="px-5 py-4 text-xs font-bold uppercase tracking-[0.15em] text-cream-500 sm:px-8">
                    Feature
                  </th>
                  <th scope="col" className="w-24 px-2 py-4 text-center font-display text-base text-cream-50 sm:w-32">
                    Free
                  </th>
                  <th scope="col" className="w-24 bg-gold-300/[0.06] px-2 py-4 text-center font-display text-base text-gold-200 sm:w-32">
                    Premium
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.05]">
                {comparison.map((row) => (
                  <tr key={row.feature} className="transition-colors hover:bg-white/[0.03]">
                    <th scope="row" className="px-5 py-4 text-sm font-medium text-cream-100 sm:px-8">
                      {row.feature}
                    </th>
                    <td className="px-2 py-4 text-center">
                      <CellView value={row.free} />
                    </td>
                    <td className="bg-gold-300/[0.04] px-2 py-4 text-center">
                      <CellView value={row.premium} gold />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Reveal>
        </div>
      </section>

      {/* Billing */}
      <section className="relative py-20 sm:py-24">
        <div className="mx-auto max-w-6xl px-5 sm:px-8">
          <Reveal>
            <SectionHeading eyebrow="Billing" title="Simple, honest billing" />
          </Reveal>
          <div className="mt-12 grid gap-5 md:grid-cols-3">
            {billingPoints.map((b, i) => (
              <Reveal key={b.title} delay={i * 120}>
                <div className="h-full rounded-3xl border border-white/[0.07] bg-plum-900/70 p-7 transition-transform duration-500 hover:-translate-y-1">
                  <span className="font-display text-3xl text-gold-300/80">0{i + 1}</span>
                  <h3 className="mt-3 text-lg font-bold text-cream-50">{b.title}</h3>
                  <p className="mt-2 text-[15px] leading-relaxed text-cream-300">{b.body}</p>
                </div>
              </Reveal>
            ))}
          </div>
        </div>
      </section>

      {/* Billing FAQs */}
      <section className="relative pb-24 pt-8">
        <div className="mx-auto max-w-3xl px-5 sm:px-8">
          <Reveal>
            <h2 className="text-center font-display text-2xl font-semibold text-cream-50 sm:text-3xl">Billing questions</h2>
          </Reveal>
          <Reveal delay={120} className="mt-8">
            <Accordion items={faqs.filter((f) => f.category === "Membership & billing")} />
          </Reveal>
          <p className="mt-8 text-center text-sm text-cream-500">
            More answers in our{" "}
            <Link href="/faq" className="font-semibold text-gold-300 hover:underline">
              FAQ
            </Link>
            .
          </p>
        </div>
      </section>
    </>
  );
}
