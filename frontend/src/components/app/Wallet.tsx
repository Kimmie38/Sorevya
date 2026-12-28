"use client";

import { useSearchParams } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { HttpError, timeAgo } from "@/lib/api/client";
import { isPremium } from "@/lib/auth/session";
import { useSession } from "@/lib/auth/useSession";
import { cancelPremium, gbp, getWallet, PRODUCTS, setSpendCap, type ProductId, type Wallet } from "@/lib/platform/payments";
import { connectPayouts, getHostMe, requestPayout, type HostMe } from "@/lib/platform/hosts";
import { Check, Coins, Crown, Rocket, ShieldCheck, Wallet as WalletIcon } from "../icons";
import { useToast } from "../ui/Toast";
import { useCheckout } from "./Checkout";
import { ExploreTabs, PageTitle } from "./Explore";

const REASONS: Record<string, string> = {
  purchase: "Bought credits",
  chat_hold: "Paid chat message",
  chat_refund: "Refund: unanswered message",
  adjust: "Adjustment",
  chargeback: "Chargeback",
  welcome: "Welcome credits",
};

/** Credits, Premium, sponsoring your profile, spending limit, and (for hosts) earnings and payouts. */
export function WalletPage() {
  const params = useSearchParams();
  const toast = useToast();
  const session = useSession();
  const [w, setW] = useState<Wallet | null>(null);
  const [host, setHost] = useState<HostMe | null>(null);
  const [cap, setCap] = useState(500);
  const load = useCallback(() => {
    getWallet().then((x) => {
      setW(x);
      setCap(x.spendCap);
    });
    getHostMe().then(setHost, () => {});
  }, []);
  const pay = useCheckout(() => load());

  useEffect(() => {
    load();
    const on = () => load();
    window.addEventListener("sorevya:platform", on);
    return () => window.removeEventListener("sorevya:platform", on);
  }, [load]);

  // Coming back from Stripe or the test checkout
  useEffect(() => {
    const test = params?.get("test_checkout");
    if (test) {
      const p = w?.payments.find((x) => x.id === test);
      if (p) pay.open(test, p.product as ProductId);
    }
    if (params?.get("paid")) toast({ tone: "success", title: "Payment received", body: "Thanks! It can take a moment to show." });
    if (params?.get("connected")) toast({ tone: "success", title: "Payout account connected" });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [params, w?.payments.length]);

  const premium = isPremium(session);
  const shared = session?.profileType && session.profileType !== "single";
  const boosting = w?.boostUntil && Date.parse(w.boostUntil) > Date.now();

  return (
    <div>
      <ExploreTabs />
      <PageTitle eyebrow="Wallet" title="Credits & membership" body="Payments go through our payment provider. Sorevya never sees or stores your card details." />

      <div className="grid gap-5 lg:grid-cols-3">
        {/* Credits */}
        <section id="credits" className="rounded-[1.75rem] border border-white/[0.07] bg-plum-900/70 p-6 lg:col-span-2">
          <div className="flex items-start justify-between gap-4">
            <div>
              <p className="text-xs font-bold uppercase tracking-[0.18em] text-gold-300">Chat credits</p>
              <p className="mt-2 flex items-center gap-2 font-display text-4xl font-bold text-cream-50">
                <Coins size={30} className="text-gold-300" /> {w?.credits ?? "…"}
              </p>
              <p className="mt-1 text-sm text-cream-500">For paid chats with chat hosts. Unanswered messages are refunded.</p>
            </div>
          </div>
          <div className="mt-5 grid gap-3 sm:grid-cols-3">
            {(["credits_100", "credits_300", "credits_1000"] as const).map((p, i) => (
              <button
                key={p}
                type="button"
                disabled={!!pay.busy}
                onClick={() => pay.buy(p)}
                className={`relative rounded-2xl border p-4 text-left transition-all hover:-translate-y-0.5 disabled:opacity-60 ${i === 1 ? "border-gold-300/60 bg-gold-300/[0.07]" : "border-white/10 bg-plum-950/50 hover:border-white/25"}`}
              >
                {i === 2 && <span className="absolute right-3 top-3 rounded-full bg-gold-300 px-2 py-0.5 text-[10px] font-bold text-plum-950">BEST VALUE</span>}
                <span className="block font-semibold text-cream-50">{PRODUCTS[p].credits.toLocaleString("en-GB")} credits</span>
                <span className="mt-1 block font-display text-xl font-bold text-gold-200">{gbp(PRODUCTS[p].pence)}</span>
              </button>
            ))}
          </div>

          <div className="mt-6 rounded-2xl border border-white/[0.07] bg-plum-950/40 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
              <span className="font-semibold text-cream-50">Daily limit for paid chats</span>
              <span className="text-cream-300">
                Spent today {w?.spentToday ?? 0} / {cap} credits
              </span>
            </div>
            <input type="range" min={0} max={2000} step={10} value={cap} onChange={(e) => setCap(Number(e.target.value))} className="mt-3 w-full accent-gold-300" aria-label="Daily limit in credits" />
            <div className="mt-2 flex items-center justify-between gap-3">
              <span className="text-xs text-cream-500">You can lower it any time. Raising it waits 24 hours after your last paid chat.</span>
              <button
                type="button"
                disabled={cap === w?.spendCap}
                onClick={() =>
                  setSpendCap(cap).then(
                    () => (toast({ tone: "success", title: "Limit saved" }), load()),
                    (e) => toast({ tone: "error", title: e instanceof HttpError ? e.message : "Couldn't save." }),
                  )
                }
                className="shrink-0 rounded-full border border-gold-300/50 px-4 py-1.5 text-xs font-bold text-gold-200 disabled:opacity-40"
              >
                Save
              </button>
            </div>
          </div>
        </section>

        {/* Premium */}
        <section id="premium" className="rounded-[1.75rem] border border-gold-300/35 bg-gradient-to-br from-gold-300/[0.1] to-royal-600/15 p-6">
          <p className="flex items-center gap-2 text-xs font-bold uppercase tracking-[0.18em] text-gold-300">
            <Crown size={15} /> Membership
          </p>
          <p className="mt-2 font-display text-2xl font-semibold text-cream-50">{premium ? (session?.plan === "premium_shared" ? "Couple / Group Premium" : "Premium") : "Free"}</p>
          {premium && w?.premiumUntil && <p className="mt-1 text-sm text-cream-300">Renews or ends on {new Date(w.premiumUntil).toLocaleDateString("en-GB", { day: "numeric", month: "long" })}</p>}
          <ul className="mt-4 space-y-1.5 text-sm text-cream-200">
            {["Unlimited searches (free: 3 a day)", "See who likes you", "Incognito mode", "Unlimited Sorevya AI", "10 ads and 5 communities"].map((x) => (
              <li key={x} className="flex items-center gap-2">
                <Check size={14} className="text-gold-300" /> {x}
              </li>
            ))}
          </ul>
          {premium ? (
            <button
              type="button"
              onClick={() => cancelPremium().then(() => (toast({ tone: "info", title: "Premium won't renew", body: "You keep it until the end of this month." }), load()))}
              className="mt-5 h-11 w-full rounded-full border border-white/15 text-sm font-semibold text-cream-300"
            >
              Cancel renewal
            </button>
          ) : (
            <div className="mt-5 space-y-2">
              <button type="button" disabled={!!pay.busy} onClick={() => pay.buy("premium")} className="bg-gradient-gold h-12 w-full rounded-full font-bold text-plum-950 disabled:opacity-60">
                Individual · {gbp(PRODUCTS.premium.pence)}/month
              </button>
              {shared && (
                <button
                  type="button"
                  disabled={!!pay.busy || session?.shared?.status !== "active"}
                  onClick={() => pay.buy("premium_shared")}
                  className="h-12 w-full rounded-full border border-gold-300/60 font-bold text-gold-200 disabled:opacity-50"
                >
                  Couple / Group · {gbp(PRODUCTS.premium_shared.pence)}/month
                </button>
              )}
            </div>
          )}
        </section>
      </div>

      {/* Sponsor profile (in-app ads) */}
      <section className="mt-5 rounded-[1.75rem] border border-white/[0.07] bg-plum-900/70 p-6">
        <div className="flex flex-col gap-4 md:flex-row md:items-center">
          <div className="flex-1">
            <p className="flex items-center gap-2 text-xs font-bold uppercase tracking-[0.18em] text-gold-300">
              <Rocket size={15} /> Sponsor your profile
            </p>
            <p className="mt-2 text-sm leading-relaxed text-cream-300">
              Sponsored profiles appear first in Discover and Match and as a labelled &quot;Sponsored&quot; card in feeds, to people in your country who&apos;d be a good fit.
              {boosting && <strong className="text-gold-200"> Sponsored until {new Date(w!.boostUntil!).toLocaleString("en-GB", { weekday: "short", hour: "2-digit", minute: "2-digit" })}.</strong>}
            </p>
          </div>
          <div className="flex shrink-0 gap-2">
            {(["boost_24h", "boost_7d"] as const).map((p) => (
              <button key={p} type="button" disabled={!!pay.busy} onClick={() => pay.buy(p)} className="rounded-2xl border border-gold-300/40 px-4 py-3 text-left hover:bg-gold-300/10 disabled:opacity-60">
                <span className="block text-xs text-cream-300">{p === "boost_24h" ? "24 hours" : "7 days"}</span>
                <span className="font-bold text-gold-200">{gbp(PRODUCTS[p].pence)}</span>
              </button>
            ))}
          </div>
        </div>
      </section>

      {/* Host earnings */}
      {host?.host && (
        <section id="earnings" className="mt-5 rounded-[1.75rem] border border-emerald-400/25 bg-emerald-400/[0.05] p-6">
          <p className="flex items-center gap-2 text-xs font-bold uppercase tracking-[0.18em] text-emerald-300">
            <WalletIcon size={15} /> Host earnings
          </p>
          <div className="mt-3 grid gap-3 sm:grid-cols-3">
            {[
              ["Available", host.balance.available],
              ["On hold", host.balance.held],
              ["Earned so far", host.balance.lifetime],
            ].map(([k, v]) => (
              <div key={k as string} className="rounded-2xl bg-plum-950/50 p-4">
                <p className="text-xs text-cream-500">{k}</p>
                <p className="mt-1 font-display text-2xl font-bold text-cream-50">{gbp(v as number)}</p>
              </div>
            ))}
          </div>
          <p className="mt-3 text-xs text-cream-500">
            Earnings are held {host.rules.holdDays} days in case a payment is disputed. Every payout is checked by our team, usually within 3 working days. Minimum {gbp(host.rules.minPayoutPence)}.
          </p>
          <div className="mt-4 flex flex-wrap gap-2">
            {!host.host.payoutsEnabled ? (
              <button
                type="button"
                onClick={() => connectPayouts().then((r) => (r.url.startsWith("http") ? (window.location.href = r.url) : (toast({ tone: "success", title: "Payout account connected" }), load())))}
                className="bg-gradient-gold h-11 rounded-full px-5 text-sm font-bold text-plum-950"
              >
                Set up payouts
              </button>
            ) : (
              <button
                type="button"
                onClick={() =>
                  requestPayout().then(
                    (r) => (toast({ tone: "success", title: `Payout of ${gbp(r.payout.amountPence)} requested`, body: "We'll check it and send it within 3 working days." }), load()),
                    (e) => toast({ tone: "error", title: e instanceof HttpError ? e.message : "Couldn't request a payout." }),
                  )
                }
                className="bg-gradient-gold h-11 rounded-full px-5 text-sm font-bold text-plum-950"
              >
                Withdraw {gbp(host.balance.available)}
              </button>
            )}
          </div>
          {host.payouts.length > 0 && (
            <ul className="mt-4 divide-y divide-white/[0.06] text-sm">
              {host.payouts.map((p) => (
                <li key={p.id} className="flex justify-between py-2.5">
                  <span className="text-cream-200">{gbp(p.amountPence)}</span>
                  <span className={p.status === "paid" ? "text-emerald-300" : p.status === "rejected" ? "text-heart-400" : "text-gold-200"}>{p.status === "review" ? "Being checked" : p.status}</span>
                  <span className="text-cream-500">{timeAgo(p.createdAt)}</span>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}

      {/* History */}
      <section className="mt-5 grid gap-5 lg:grid-cols-2">
        <div className="rounded-[1.75rem] border border-white/[0.07] bg-plum-900/70 p-6">
          <h2 className="text-xs font-bold uppercase tracking-[0.18em] text-gold-300">Credit history</h2>
          <ul className="mt-3 divide-y divide-white/[0.06] text-sm">
            {(w?.ledger ?? []).map((l, i) => (
              <li key={i} className="flex justify-between gap-3 py-2.5">
                <span className="text-cream-200">{REASONS[l.reason] ?? l.reason}</span>
                <span className={l.delta > 0 ? "font-semibold text-emerald-300" : "text-cream-300"}>
                  {l.delta > 0 ? "+" : ""}
                  {l.delta}
                </span>
                <span className="w-24 shrink-0 text-right text-cream-500">{timeAgo(l.createdAt)}</span>
              </li>
            ))}
            {!w?.ledger.length && <li className="py-4 text-cream-500">Nothing yet.</li>}
          </ul>
        </div>
        <div className="rounded-[1.75rem] border border-white/[0.07] bg-plum-900/70 p-6">
          <h2 className="text-xs font-bold uppercase tracking-[0.18em] text-gold-300">Payments</h2>
          <ul className="mt-3 divide-y divide-white/[0.06] text-sm">
            {(w?.payments ?? []).map((p) => (
              <li key={p.id} className="flex justify-between gap-3 py-2.5">
                <span className="min-w-0 truncate text-cream-200">{PRODUCTS[p.product as ProductId]?.name ?? p.product}</span>
                <span className="text-cream-100">{gbp(p.amountPence)}</span>
                <span className={`w-20 shrink-0 text-right ${p.status === "paid" ? "text-emerald-300" : p.status === "pending" ? "text-cream-500" : "text-heart-400"}`}>{p.status}</span>
              </li>
            ))}
            {!w?.payments.length && <li className="py-4 text-cream-500">No payments yet.</li>}
          </ul>
          <p className="mt-4 flex items-start gap-2 text-[11px] leading-relaxed text-cream-500">
            <ShieldCheck size={13} className="mt-px shrink-0 text-gold-300" /> Every payment is checked for fraud. Something you don&apos;t recognise? Contact support before disputing it with your
            bank: chargebacks pause payments on the account.
          </p>
        </div>
      </section>
      {pay.modal}
    </div>
  );
}
