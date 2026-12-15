import type { Metadata } from "next";
import Link from "next/link";
import { FaqBrowser, FaqJsonLd } from "@/components/Faq";
import { Reveal } from "@/components/motion/Reveal";
import { PageHero } from "@/components/PageHero";
import { site } from "@/lib/site";

export const metadata: Metadata = {
  title: "FAQ",
  description: "Answers about joining Sorevya, age verification, private photos, couples and groups, Premium billing, Spark AI and the app.",
};

export default function FaqPage() {
  return (
    <>
      <PageHero
        crumbs={[{ label: "FAQ" }]}
        eyebrow="Help & FAQ"
        title={
          <>
            Questions, <span className="text-shimmer-gold">answered</span>
          </>
        }
        body="Everything you need to know about Sorevya. Search, or browse by topic."
      />

      <section className="relative pb-24">
        <div className="mx-auto max-w-3xl px-5 sm:px-8">
          <FaqBrowser />

          <Reveal className="mt-16">
            <div className="rounded-3xl border border-white/[0.07] bg-gradient-to-br from-royal-700/40 via-plum-900 to-plum-900 p-8 text-center">
              <h2 className="font-display text-2xl font-semibold text-cream-50">Still need help?</h2>
              <p className="mt-2 text-sm text-cream-300">Our team is here for you. For anything urgent, go straight to the Safety Centre.</p>
              <div className="mt-6 flex flex-col justify-center gap-3 sm:flex-row">
                <a
                  href={`mailto:${site.supportEmail}`}
                  className="bg-gradient-gold btn-shine rounded-full px-6 py-3 text-sm font-bold text-plum-950"
                >
                  Email support
                </a>
                <Link href="/safety" className="rounded-full border border-white/15 px-6 py-3 text-sm font-semibold text-cream-100 hover:border-gold-300/50">
                  Safety Centre
                </Link>
              </div>
            </div>
          </Reveal>
        </div>
      </section>

      <FaqJsonLd />
    </>
  );
}
