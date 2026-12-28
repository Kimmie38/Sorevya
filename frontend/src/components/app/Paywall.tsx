"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { gbp, PRODUCTS, type ProductId } from "@/lib/platform/payments";
import { Coins, Crown, Search } from "../icons";
import { Modal } from "../ui/Modal";
import { PAYWALL_EVENT } from "./AppData";
import { useCheckout } from "./Checkout";

/** One place that offers a top-up or Premium when a paid chat, the daily cap or the search limit stops something. */
export function Paywall() {
  const [state, setState] = useState<{ code: string; message: string } | null>(null);
  const pay = useCheckout(() => setState(null));

  useEffect(() => {
    const on = (e: Event) => setState((e as CustomEvent<{ code: string; message: string }>).detail);
    window.addEventListener(PAYWALL_EVENT, on);
    return () => window.removeEventListener(PAYWALL_EVENT, on);
  }, []);

  const credits = state?.code === "no_credits";
  const search = state?.code === "search_limit";
  const packs: ProductId[] = ["credits_100", "credits_300", "credits_1000"];

  return (
    <>
      <Modal open={!!state} onClose={() => setState(null)} title={search ? "Out of searches" : credits ? "Top up credits" : "Daily limit reached"} size="sm">
        {state && (
          <div className="px-5 pb-6 sm:px-6">
            <span className={`mx-auto flex h-14 w-14 items-center justify-center rounded-2xl ${search ? "bg-gold-300/15 text-gold-300" : "bg-emerald-400/15 text-emerald-300"}`}>
              {search ? <Search size={26} /> : <Coins size={26} />}
            </span>
            <p className="mt-4 text-center text-sm leading-relaxed text-cream-200">{state.message}</p>
            {search && (
              <button
                type="button"
                disabled={!!pay.busy}
                onClick={() => pay.buy("premium")}
                className="bg-gradient-gold mt-5 flex h-12 w-full items-center justify-center gap-2 rounded-full font-bold text-plum-950 disabled:opacity-60"
              >
                <Crown size={17} /> Go Premium · {gbp(PRODUCTS.premium.pence)}/month
              </button>
            )}
            {credits && (
              <div className="mt-5 space-y-2">
                {packs.map((p) => (
                  <button
                    key={p}
                    type="button"
                    disabled={!!pay.busy}
                    onClick={() => pay.buy(p)}
                    className="flex w-full items-center justify-between rounded-2xl border border-white/10 bg-plum-950/50 px-4 py-3 text-left hover:border-gold-300/50 disabled:opacity-60"
                  >
                    <span className="text-sm font-semibold text-cream-50">{PRODUCTS[p].name}</span>
                    <span className="font-bold text-gold-200">{gbp(PRODUCTS[p].pence)}</span>
                  </button>
                ))}
              </div>
            )}
            {!search && !credits && (
              <Link href="/app/wallet" onClick={() => setState(null)} className="bg-gradient-gold mt-5 flex h-12 items-center justify-center rounded-full font-bold text-plum-950">
                Open wallet settings
              </Link>
            )}
            <p className="mt-4 text-center text-[11px] text-cream-500">{search ? "Searches reset at midnight." : "Set a daily limit for paid chats in your wallet."}</p>
          </div>
        )}
      </Modal>
      {pay.modal}
    </>
  );
}
