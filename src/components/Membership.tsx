"use client";

import Link from "next/link";
import { useState } from "react";
import { billingCycles, plans, premiumPricing, site, type BillingCycle } from "@/lib/site";
import { ArrowRight, Check } from "./icons";
import { Reveal } from "./motion/Reveal";
import { SectionHeading } from "./SectionHeading";

const gbp = new Intl.NumberFormat("en-GB", { style: "currency", currency: "GBP" });

/** Billing toggle + Free / Premium cards. Used on /membership. */
export function PricingPlans() {
  const [cycle, setCycle] = useState<BillingCycle>("monthly");
  const price = premiumPricing[cycle];
  const idx = billingCycles.findIndex((c) => c.id === cycle);
  const months = billingCycles[idx].months;

  return (
    <div>
      {/* Billing toggle with sliding indicator */}
      <div className="flex justify-center">
        <div role="radiogroup" aria-label="Billing period" className="relative grid grid-cols-3 rounded-full border border-white/10 bg-plum-900 p-1">
          <span
            aria-hidden="true"
            className="bg-gradient-gold absolute inset-y-1 left-1 w-[calc((100%-0.5rem)/3)] rounded-full shadow-[0_6px_20px_-6px_rgba(252,156,12,0.8)] transition-transform duration-500 ease-[cubic-bezier(0.3,1.4,0.5,1)]"
            style={{ transform: `translateX(${idx * 100}%)` }}
          />
          {billingCycles.map((c) => (
            <button
              key={c.id}
              type="button"
              role="radio"
              aria-checked={cycle === c.id}
              onClick={() => setCycle(c.id)}
              className={`relative z-10 whitespace-nowrap rounded-full px-4 py-2 text-sm font-semibold transition-colors duration-300 sm:px-6 ${
                cycle === c.id ? "text-plum-950" : "text-cream-300 hover:text-cream-50"
              }`}
            >
              {c.label}
            </button>
          ))}
        </div>
      </div>
      <p className="mt-3 h-4 text-center text-xs font-semibold text-gold-300">{cycle === "annual" ? "Best value: pay once a year" : ""}</p>

      <div className="mt-8 grid gap-6 md:grid-cols-2">
        <Reveal variant="left" className="flex">
          <div className="flex w-full flex-col rounded-3xl border border-white/[0.08] bg-plum-900/80 p-8 transition-all duration-500 hover:-translate-y-1 hover:border-white/20">
            <h3 className="font-display text-2xl font-semibold tracking-wide text-cream-50">{plans.free.name}</h3>
            <p className="mt-2 text-sm text-cream-300">{plans.free.blurb}</p>
            <p className="mt-6 flex items-baseline gap-1.5">
              <span className="font-display text-4xl font-semibold text-cream-50">£0</span>
              <span className="text-sm text-cream-500">forever</span>
            </p>
            <FeatureList items={plans.free.features} />
            <Link
              href={site.routes.register}
              className="mt-8 rounded-full border border-white/15 py-3.5 text-center text-sm font-bold text-cream-50 transition-colors hover:border-gold-300/50"
            >
              Join free
            </Link>
          </div>
        </Reveal>

        <Reveal variant="right" delay={120} className="flex">
          <div className="ring-gold-soft relative flex w-full flex-col overflow-hidden rounded-3xl bg-gradient-to-br from-royal-600/40 via-plum-850 to-plum-900 p-8 transition-transform duration-500 hover:-translate-y-1">
            <span className="bg-gradient-gold absolute right-6 top-6 animate-float rounded-full px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-plum-950">
              Most popular
            </span>
            <h3 className="text-shimmer-gold font-display text-2xl font-semibold tracking-wide">{plans.premium.name}</h3>
            <p className="mt-2 text-sm text-cream-300">{plans.premium.blurb}</p>
            <div key={cycle} className="mt-6 min-h-[3.25rem] animate-fade-up">
              {price !== null ? (
                <>
                  <p className="flex items-baseline gap-1.5">
                    <span className="font-display text-4xl font-semibold text-cream-50">{gbp.format(price)}</span>
                    <span className="text-sm text-cream-500">/ {months === 1 ? "month" : `${months} months`}</span>
                  </p>
                  {months > 1 && <p className="mt-1 text-xs text-gold-200">{gbp.format(price / months)} a month, inc. VAT</p>}
                </>
              ) : (
                <>
                  <p className="font-display text-2xl font-semibold text-cream-50">Launch pricing soon</p>
                  <p className="mt-1 text-xs text-cream-500">
                    Billed {cycle === "monthly" ? "monthly" : cycle === "quarterly" ? "every 3 months" : "annually"} · prices in GBP inc. VAT
                  </p>
                </>
              )}
            </div>
            <FeatureList items={plans.premium.features} highlight />
            <Link
              href={`${site.routes.register}?plan=premium&billing=${cycle}`}
              className="bg-gradient-gold btn-shine relative mt-8 rounded-full py-3.5 text-center text-sm font-bold text-plum-950 shadow-[0_14px_40px_-12px_rgba(252,156,12,0.7)] transition-transform hover:-translate-y-0.5"
            >
              Go Premium
            </Link>
          </div>
        </Reveal>
      </div>

      <p className="mt-8 text-center text-xs leading-relaxed text-cream-500">
        Subscriptions renew automatically until cancelled. Cancel any time from your dashboard. Card payments are handled
        securely by our payment provider; we never store your card details.
      </p>
    </div>
  );
}

function FeatureList({ items, highlight = false }: { items: string[]; highlight?: boolean }) {
  return (
    <ul className="relative mt-7 flex-1 space-y-3">
      {items.map((f) => (
        <li key={f} className="flex items-start gap-3 text-sm text-cream-100">
          <Check size={18} className={`mt-px shrink-0 ${highlight ? "text-gold-300" : "text-royal-200"}`} />
          {f}
        </li>
      ))}
    </ul>
  );
}

/** Compact membership band for the landing page; links to /membership. */
export function MembershipTeaser() {
  return (
    <section id="membership" className="relative overflow-hidden py-20 sm:py-24">
      <div aria-hidden="true" className="absolute left-1/2 top-1/2 -z-10 h-80 w-[40rem] -translate-x-1/2 -translate-y-1/2 animate-glow rounded-full bg-gold-500/10 blur-[120px]" />
      <div className="mx-auto max-w-6xl px-5 sm:px-8">
        <div className="grid items-center gap-12 lg:grid-cols-[1fr_1.1fr]">
          <Reveal variant="left">
            <SectionHeading
              align="left"
              eyebrow="Membership"
              title={
                <>
                  Free to join. <span className="text-shimmer-gold">Premium</span> when you want more.
                </>
              }
              body="Start free with everything you need to meet people. Upgrade monthly, every three months or annually, and cancel any time."
            />
            <Link
              href="/membership"
              className="bg-gradient-gold btn-shine mt-8 inline-flex items-center gap-2 rounded-full px-7 py-3.5 text-sm font-bold text-plum-950 shadow-[0_14px_40px_-12px_rgba(252,156,12,0.7)] transition-transform hover:-translate-y-0.5"
            >
              Compare plans <ArrowRight size={16} />
            </Link>
          </Reveal>

          <div className="grid gap-4 sm:grid-cols-2">
            <Reveal delay={100}>
              <div className="h-full rounded-3xl border border-white/[0.08] bg-plum-900/80 p-6 transition-transform duration-500 hover:-translate-y-1">
                <p className="font-display text-xl font-semibold text-cream-50">Free</p>
                <p className="mt-1 font-display text-3xl text-cream-50">£0</p>
                <ul className="mt-4 space-y-2">
                  {plans.free.features.slice(0, 4).map((f) => (
                    <li key={f} className="flex gap-2 text-[13px] text-cream-300">
                      <Check size={16} className="mt-px shrink-0 text-royal-200" /> {f}
                    </li>
                  ))}
                </ul>
              </div>
            </Reveal>
            <Reveal delay={220}>
              <div className="ring-gold-soft h-full rounded-3xl bg-gradient-to-br from-royal-600/40 via-plum-850 to-plum-900 p-6 transition-transform duration-500 hover:-translate-y-1">
                <p className="text-shimmer-gold font-display text-xl font-semibold">Premium</p>
                <p className="mt-1 text-sm text-cream-300">Monthly · 3 months · Annual</p>
                <ul className="mt-4 space-y-2">
                  {plans.premium.features.slice(1, 5).map((f) => (
                    <li key={f} className="flex gap-2 text-[13px] text-cream-100">
                      <Check size={16} className="mt-px shrink-0 text-gold-300" /> {f}
                    </li>
                  ))}
                </ul>
              </div>
            </Reveal>
          </div>
        </div>
      </div>
    </section>
  );
}
