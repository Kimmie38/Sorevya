"use client";

import { useState } from "react";
import { DEMO, HttpError } from "@/lib/api/client";
import { refreshSession } from "@/lib/auth/api";
import { checkout, completeTestPayment, gbp, PRODUCTS, type ProductId } from "@/lib/platform/payments";
import { Lock, ShieldCheck } from "../icons";
import { Modal } from "../ui/Modal";
import { useToast } from "../ui/Toast";

/**
 * Buying something. Live with Stripe: sends the member to Stripe Checkout (cards never touch Sorevya).
 * Demo, or the API's test payments: shows a test checkout where no money moves.
 */
export function useCheckout(onPaid?: (product: ProductId) => void) {
  const toast = useToast();
  const [pending, setPending] = useState<{ id: string; product: ProductId } | null>(null);
  const [busy, setBusy] = useState<ProductId | null>(null);

  const buy = async (product: ProductId, refId?: string, beforeRedirect?: () => Promise<unknown>) => {
    setBusy(product);
    try {
      const r = await checkout(product, refId);
      if (r.test) setPending({ id: r.paymentId, product });
      else {
        await beforeRedirect?.();
        window.location.href = r.url;
      }
    } catch (e) {
      toast({ tone: "error", title: e instanceof HttpError ? e.message : "Couldn't start the payment. Try again." });
    } finally {
      setBusy(null);
    }
  };

  const modal = (
    <TestCheckout
      payment={pending}
      onClose={() => setPending(null)}
      onDone={(ok) => {
        const p = pending;
        setPending(null);
        if (ok && p) {
          if (!DEMO) refreshSession(); // plan, credits
          toast({ tone: "success", title: "Payment received", body: PRODUCTS[p.product].name });
          onPaid?.(p.product);
        } else toast({ tone: "error", title: "Payment declined", body: "Nothing was charged. Try another card." });
      }}
    />
  );
  return { buy, busy, modal, open: (id: string, product: ProductId) => setPending({ id, product }) };
}

export function TestCheckout({ payment, onClose, onDone }: { payment: { id: string; product: ProductId } | null; onClose: () => void; onDone: (ok: boolean) => void }) {
  const [busy, setBusy] = useState<"ok" | "fail" | null>(null);
  const item = payment ? PRODUCTS[payment.product] : null;
  const pay = async (ok: boolean) => {
    if (!payment) return;
    setBusy(ok ? "ok" : "fail");
    try {
      const r = (await completeTestPayment(payment.id, ok)) as { ok?: boolean };
      onDone(ok && r.ok !== false);
    } catch {
      onDone(false);
    } finally {
      setBusy(null);
    }
  };
  return (
    <Modal open={!!payment} onClose={onClose} title="Checkout" size="sm">
      {item && (
        <div className="px-5 pb-6 sm:px-6">
          <p className="rounded-2xl border border-royal-300/30 bg-royal-500/10 px-4 py-3 text-xs leading-relaxed text-cream-100">
            <strong>Test checkout.</strong> No card is charged and no money moves. With Stripe switched on, members pay on Stripe&apos;s secure page instead.
          </p>
          <div className="mt-5 flex items-start justify-between gap-4">
            <div>
              <p className="font-semibold text-cream-50">{item.name}</p>
              <p className="mt-1 text-sm text-cream-300">{item.blurb}</p>
            </div>
            <p className="shrink-0 font-display text-2xl font-bold text-gold-200">
              {gbp(item.pence)}
              {"recurring" in item && <span className="text-xs font-normal text-cream-500">/mo</span>}
            </p>
          </div>
          <div className="mt-5 space-y-2.5">
            <button
              type="button"
              disabled={!!busy}
              onClick={() => pay(true)}
              className="bg-gradient-gold flex h-12 w-full items-center justify-center gap-2 rounded-full font-bold text-plum-950 disabled:opacity-60"
            >
              {busy === "ok" ? <span className="h-5 w-5 animate-spin rounded-full border-2 border-plum-950 border-r-transparent" /> : <Lock size={16} />} Pay {gbp(item.pence)}
            </button>
            <button type="button" disabled={!!busy} onClick={() => pay(false)} className="h-11 w-full rounded-full border border-white/15 text-sm font-semibold text-cream-300 hover:border-white/30">
              {busy === "fail" ? "Declining…" : "Simulate a declined card"}
            </button>
          </div>
          <p className="mt-4 flex items-center justify-center gap-1.5 text-[11px] text-cream-500">
            <ShieldCheck size={13} /> Fraud-checked · card details are never stored by Sorevya
          </p>
        </div>
      )}
    </Modal>
  );
}
