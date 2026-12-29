"use client";

import { useEffect, useState, type ReactNode } from "react";
import { timeAgo } from "@/lib/api/client";
import * as M from "@/lib/admin/money";
import { gbp, PRODUCTS, type ProductId } from "@/lib/platform/payments";
import { AlertTriangle, Check, RefreshCw, X } from "../icons";
import { useToast } from "../ui/Toast";
import { useAdmin } from "./AdminShell";
import { Empty, Loading, Panel, Pills, useLoad } from "./ui";

const flag = (f: string) => M.FLAG_LABELS[f] ?? f.replace(/_/g, " ");
const product = (p: string) => PRODUCTS[p as ProductId]?.name ?? p;

function Chip({ children, tone = "plain" }: { children: ReactNode; tone?: "plain" | "warn" | "bad" | "good" }) {
  const cls = { plain: "bg-white/[0.06] text-cream-200", warn: "bg-gold-300/15 text-gold-200", bad: "bg-heart-500/15 text-heart-400", good: "bg-emerald-400/15 text-emerald-300" }[tone];
  return <span className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${cls}`}>{children}</span>;
}

function useAct(reload: () => void) {
  const toast = useToast();
  const [busy, setBusy] = useState<string | null>(null);
  const run = async (key: string, fn: () => Promise<unknown>, ok = "Done") => {
    setBusy(key);
    try {
      await fn();
      toast({ tone: "success", title: ok });
      reload();
    } catch (e) {
      toast({ tone: "error", title: e instanceof Error ? e.message : "Failed" });
    } finally {
      setBusy(null);
    }
  };
  return { busy, run };
}

// ------------------------------------------------------------------ ads
/** Ads Sorevya AI held back (borderline), waiting for a person to approve or reject. */
export function AdsReview() {
  const [status, setStatus] = useState("review");
  const { data, error, reload } = useLoad(() => M.getListings(status), [status]);
  const { busy, run } = useAct(reload);
  return (
    <div>
      <div className="mb-4 flex items-center gap-2">
        <Pills
          label="Status"
          value={status}
          onChange={setStatus}
          options={[
            { id: "review", label: "Waiting" },
            { id: "live", label: "Live" },
            { id: "rejected", label: "Rejected" },
            { id: "removed", label: "Removed" },
          ]}
        />
        <button type="button" onClick={reload} aria-label="Refresh" className="ml-auto flex h-8 w-8 items-center justify-center rounded-full text-cream-500 hover:text-cream-100">
          <RefreshCw size={15} />
        </button>
      </div>
      <p className="mb-4 text-sm text-cream-500">Clean ads go live straight away. Ads selling sex, scams or asking for money off Sorevya are refused automatically. These are the borderline ones.</p>
      {!data ? (
        <Loading error={error} onRetry={reload} />
      ) : !data.length ? (
        <Empty>No ads here.</Empty>
      ) : (
        <ul className="space-y-3">
          {data.map((l) => (
            <li key={l.id} className="rounded-3xl border border-white/[0.07] bg-plum-900/70 p-4 sm:p-5">
              <div className="flex flex-wrap items-center gap-2">
                <Chip>{l.area === "services" ? "Services" : "Casual"}</Chip>
                <Chip>{l.mode}</Chip>
                <Chip>{l.category}</Chip>
                {(l.moderation.categories ?? []).map((c) => (
                  <Chip key={c} tone="warn">
                    AI: {c.replace(/_/g, " ")}
                  </Chip>
                ))}
                <span className="ml-auto text-xs text-cream-500">{timeAgo(l.createdAt)}</span>
              </div>
              <p className="mt-3 font-semibold text-cream-50">{l.title}</p>
              <p className="mt-1 text-sm text-cream-300">{l.body}</p>
              {l.mediaId && (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={`/media/${l.mediaId}`} alt="Photo on this ad" className="mt-3 h-40 rounded-2xl object-cover" />
              )}
              <p className="mt-2 text-xs text-cream-500">
                {l.userName} · {l.userEmail} {l.city ? `· ${l.city}` : ""} {l.priceText ? `· ${l.priceText}` : ""}
              </p>
              {l.status === "review" && (
                <div className="mt-4 flex gap-2">
                  <button type="button" disabled={!!busy} onClick={() => run(l.id, () => M.decideListing(l.id, "approve"), "Ad approved")} className="bg-gradient-gold flex h-9 items-center gap-1.5 rounded-full px-4 text-xs font-bold text-plum-950">
                    <Check size={14} /> Approve
                  </button>
                  <button type="button" disabled={!!busy} onClick={() => run(l.id, () => M.decideListing(l.id, "reject"), "Ad rejected")} className="flex h-9 items-center gap-1.5 rounded-full bg-heart-500/15 px-4 text-xs font-bold text-heart-400">
                    <X size={14} /> Reject
                  </button>
                </div>
              )}
              {l.status === "live" && (
                <button type="button" disabled={!!busy} onClick={() => run(l.id, () => M.decideListing(l.id, "remove"), "Ad removed")} className="mt-4 h-9 rounded-full border border-white/10 px-4 text-xs font-bold text-cream-200">
                  Take down
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

// ------------------------------------------------------------------ payments, fraud, payouts
export function Payments() {
  const [tab, setTab] = useState<"payments" | "fraud" | "payouts">("fraud");
  // The overview links straight to one of the tabs.
  useEffect(() => {
    const h = window.location.hash.slice(1);
    if (h === "payments" || h === "payouts") setTab(h);
  }, []);
  return (
    <div>
      <div className="mb-5">
        <Pills
          label="Section"
          value={tab}
          onChange={setTab}
          options={[
            { id: "fraud", label: "Fraud flags" },
            { id: "payouts", label: "Host payouts" },
            { id: "payments", label: "Payments" },
          ]}
        />
      </div>
      {tab === "payments" && <PaymentList />}
      {tab === "fraud" && <FraudList />}
      {tab === "payouts" && <PayoutList />}
    </div>
  );
}

function PaymentList() {
  const [status, setStatus] = useState("all");
  const { data, error, reload } = useLoad(() => M.getPayments(status), [status]);
  const { busy, run } = useAct(reload);
  return (
    <div className="space-y-5">
      {data && (
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
          {[
            ["Revenue (30 days)", gbp(data.totals.revenue30d)],
            ["Premium", gbp(data.totals.premium30d)],
            ["Credits", gbp(data.totals.credits30d)],
            ["Sponsored", gbp(data.totals.ads30d)],
          ].map(([k, v]) => (
            <div key={k} className="rounded-3xl border border-white/[0.07] bg-plum-900/70 p-4">
              <p className="text-xs text-cream-500">{k}</p>
              <p className="mt-1 font-display text-2xl font-bold text-cream-50">{v}</p>
            </div>
          ))}
        </div>
      )}
      <Panel
        title="Payments"
        aside={
          <Pills
            label="Status"
            value={status}
            onChange={setStatus}
            options={["all", "paid", "pending", "blocked", "failed", "refunded", "disputed"].map((s) => ({ id: s, label: s[0].toUpperCase() + s.slice(1) }))}
          />
        }
      >
        {!data ? (
          <Loading error={error} onRetry={reload} />
        ) : !data.payments.length ? (
          <Empty>No payments.</Empty>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[42rem] text-left text-sm">
              <thead className="text-xs text-cream-500">
                <tr>
                  <th className="pb-2 font-semibold">Member</th>
                  <th className="pb-2 font-semibold">Product</th>
                  <th className="pb-2 font-semibold">Amount</th>
                  <th className="pb-2 font-semibold">Status</th>
                  <th className="pb-2 font-semibold">Risk</th>
                  <th className="pb-2 font-semibold">When</th>
                  <th />
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.06]">
                {data.payments.map((p) => (
                  <tr key={p.id}>
                    <td className="py-2.5 text-cream-100">
                      {p.userName}
                      <span className="block text-xs text-cream-500">{p.userEmail}</span>
                    </td>
                    <td className="py-2.5 text-cream-200">{product(p.product)}</td>
                    <td className="py-2.5 text-cream-100">{gbp(p.amountPence)}</td>
                    <td className="py-2.5">
                      <Chip tone={p.status === "paid" ? "good" : p.status === "pending" ? "plain" : "bad"}>{p.status}</Chip>
                    </td>
                    <td className="py-2.5">
                      <span className={`text-xs font-bold ${p.riskScore >= 50 ? "text-heart-400" : p.riskScore >= 20 ? "text-gold-200" : "text-cream-500"}`}>{p.riskScore}</span>
                      {p.riskFlags.length > 0 && <span className="block text-[11px] text-cream-500">{p.riskFlags.map(flag).join(", ")}</span>}
                    </td>
                    <td className="py-2.5 text-xs text-cream-500">{timeAgo(p.createdAt)}</td>
                    <td className="py-2.5 text-right">
                      {p.status === "paid" && (
                        <button type="button" disabled={!!busy} onClick={() => run(p.id, () => M.refundPayment(p.id), "Refund sent")} className="h-8 rounded-full border border-white/10 px-3 text-xs font-semibold text-cream-200">
                          Refund
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Panel>
    </div>
  );
}

function FraudList() {
  const { isAdmin } = useAdmin();
  const [status, setStatus] = useState("open");
  const { data, error, reload } = useLoad(() => M.getFraud(status), [status]);
  const { busy, run } = useAct(reload);
  return (
    <div>
      <div className="mb-4 flex items-center gap-2">
        <Pills
          label="Status"
          value={status}
          onChange={setStatus}
          options={[
            { id: "open", label: "Open" },
            { id: "actioned", label: "Actioned" },
            { id: "cleared", label: "Cleared" },
          ]}
        />
      </div>
      <p className="mb-4 text-sm text-cream-500">
        Raised automatically: chargebacks, card or IP country different from where the member lives, risky checkouts, and tries to pay after a chargeback. Chargebacks already pause
        payments and reverse host earnings still on hold.
      </p>
      {!data ? (
        <Loading error={error} onRetry={reload} />
      ) : !data.length ? (
        <Empty>No fraud flags. 🎉</Empty>
      ) : (
        <ul className="space-y-3">
          {data.map((f) => (
            <li key={f.id} className={`rounded-3xl border p-4 sm:p-5 ${f.severity === "high" ? "border-heart-400/40 bg-heart-500/[0.07]" : "border-white/[0.07] bg-plum-900/70"}`}>
              <div className="flex flex-wrap items-center gap-2">
                <Chip tone={f.severity === "high" ? "bad" : f.severity === "medium" ? "warn" : "plain"}>
                  {f.severity === "high" && <AlertTriangle size={11} className="mr-1 inline" />}
                  {f.severity}
                </Chip>
                <Chip>{flag(f.kind)}</Chip>
                {f.isHost && <Chip tone="good">Chat host</Chip>}
                <span className="ml-auto text-xs text-cream-500">{timeAgo(f.createdAt)}</span>
              </div>
              <p className="mt-3 text-sm text-cream-100">
                <b>{f.userName ?? "Deleted account"}</b> <span className="text-cream-500">· {f.userEmail}</span>
              </p>
              <p className="mt-1 text-xs text-cream-500">
                Joined {f.joinedAt ? timeAgo(f.joinedAt) : "?"} · {f.paidPayments} paid payments · account {f.userStatus}
              </p>
              {Object.keys(f.detail).length > 0 && (
                <p className="mt-2 rounded-2xl bg-plum-950/60 px-3.5 py-2 text-xs text-cream-300">
                  {Object.entries(f.detail)
                    .map(([k, v]) => `${k}: ${Array.isArray(v) ? v.map((x) => flag(String(x))).join(", ") : String(v)}`)
                    .join(" · ")}
                </p>
              )}
              {f.status === "open" && (
                <div className="mt-4 flex flex-wrap gap-2">
                  <button type="button" disabled={!!busy} onClick={() => run(f.id, () => M.resolveFraud(f.id, "clear"), "Cleared")} className="h-9 rounded-full border border-white/10 px-4 text-xs font-bold text-cream-200">
                    Looks fine
                  </button>
                  {f.isHost && (
                    <button type="button" disabled={!!busy} onClick={() => run(f.id, () => M.resolveFraud(f.id, "pause_host"), "Hosting paused")} className="h-9 rounded-full border border-gold-300/40 px-4 text-xs font-bold text-gold-200">
                      Pause hosting
                    </button>
                  )}
                  <button type="button" disabled={!!busy} onClick={() => run(f.id, () => M.resolveFraud(f.id, "suspend"), "Account suspended")} className="h-9 rounded-full bg-heart-500/15 px-4 text-xs font-bold text-heart-400">
                    Suspend account
                  </button>
                </div>
              )}
              {!isAdmin && f.kind === "chargeback" && <p className="mt-2 text-[11px] text-cream-500">Refunds and payouts are handled by admins.</p>}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function PayoutList() {
  const [status, setStatus] = useState("review");
  const { data, error, reload } = useLoad(() => M.getPayouts(status), [status]);
  const { busy, run } = useAct(reload);
  return (
    <div>
      <div className="mb-4">
        <Pills
          label="Status"
          value={status}
          onChange={setStatus}
          options={[
            { id: "review", label: "To check" },
            { id: "paid", label: "Paid" },
            { id: "rejected", label: "Rejected" },
          ]}
        />
      </div>
      <p className="mb-4 text-sm text-cream-500">Every host payout is checked before money moves. Watch for one person paying a host from several new accounts.</p>
      {!data ? (
        <Loading error={error} onRetry={reload} />
      ) : !data.length ? (
        <Empty>No payouts waiting.</Empty>
      ) : (
        <ul className="space-y-3">
          {data.map((p) => (
            <li key={p.id} className="rounded-3xl border border-white/[0.07] bg-plum-900/70 p-4 sm:p-5">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-display text-2xl font-bold text-cream-50">{gbp(p.amountPence)}</span>
                {p.riskFlags.map((f) => (
                  <Chip key={f} tone={f === "first_payout" ? "plain" : "warn"}>
                    {flag(f)}
                  </Chip>
                ))}
                <span className="ml-auto text-xs text-cream-500">{timeAgo(p.createdAt)}</span>
              </div>
              <p className="mt-2 text-sm text-cream-100">
                <b>{p.userName}</b> <span className="text-cream-500">· {p.userEmail}</span>
              </p>
              <p className="mt-1 text-xs text-cream-500">
                Host since {p.joinedAt ? timeAgo(p.joinedAt) : "?"} · paid by {p.payers} {p.payers === 1 ? "person" : "people"} · earned {gbp(p.lifetime)} in total
              </p>
              {p.status === "review" && (
                <div className="mt-4 flex gap-2">
                  <button type="button" disabled={!!busy} onClick={() => run(p.id, () => M.decidePayout(p.id, "approve"), "Payout sent")} className="bg-gradient-gold flex h-9 items-center gap-1.5 rounded-full px-4 text-xs font-bold text-plum-950">
                    <Check size={14} /> Approve & pay
                  </button>
                  <button type="button" disabled={!!busy} onClick={() => run(p.id, () => M.decidePayout(p.id, "reject"), "Payout rejected; money back in their balance")} className="flex h-9 items-center gap-1.5 rounded-full bg-heart-500/15 px-4 text-xs font-bold text-heart-400">
                    <X size={14} /> Reject
                  </button>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

// ------------------------------------------------------------------ communities and hosts
export function CommunityAdmin() {
  const hosts = useLoad(() => M.getHosts(), []);
  const groups = useLoad(() => M.getCommunities(), []);
  const shared = useLoad(() => M.getSharedProfiles(), []);
  const h = useAct(hosts.reload);
  const g = useAct(groups.reload);
  return (
    <div className="grid gap-5 xl:grid-cols-2">
      <Panel title="Communities">
        {!groups.data ? (
          <Loading error={groups.error} onRetry={groups.reload} />
        ) : !groups.data.length ? (
          <Empty>No communities yet.</Empty>
        ) : (
          <ul className="divide-y divide-white/[0.06]">
            {groups.data.map((c) => (
              <li key={c.id} className="flex flex-wrap items-center gap-3 py-3">
                <span className="min-w-0 flex-1">
                  <span className="flex items-center gap-2 font-semibold text-cream-50">
                    {c.name} {c.openReports > 0 && <Chip tone="bad">{c.openReports} open {c.openReports === 1 ? "report" : "reports"}</Chip>}
                    {c.status !== "active" && <Chip tone="bad">{c.status}</Chip>}
                  </span>
                  <span className="text-xs text-cream-500">
                    {c.members} members · {c.messages7d} messages this week · {c.privacy} · owner {c.ownerName ?? "?"} · {c.country}
                  </span>
                </span>
                <button
                  type="button"
                  disabled={!!g.busy}
                  onClick={() => g.run(c.id, () => M.setCommunity(c.id, c.status === "active" ? "remove" : "restore"), c.status === "active" ? "Community removed" : "Community restored")}
                  className={`h-8 rounded-full px-3 text-xs font-bold ${c.status === "active" ? "bg-heart-500/15 text-heart-400" : "border border-white/10 text-cream-200"}`}
                >
                  {c.status === "active" ? "Remove" : "Restore"}
                </button>
              </li>
            ))}
          </ul>
        )}
      </Panel>
      <Panel title="Chat hosts">
        {!hosts.data ? (
          <Loading error={hosts.error} onRetry={hosts.reload} />
        ) : !hosts.data.length ? (
          <Empty>No chat hosts yet.</Empty>
        ) : (
          <ul className="divide-y divide-white/[0.06]">
            {hosts.data.map((x) => (
              <li key={x.userId} className="flex flex-wrap items-center gap-3 py-3">
                <span className="min-w-0 flex-1">
                  <span className="flex items-center gap-2 font-semibold text-cream-50">
                    {x.userName} <span className="text-xs font-normal text-cream-500">{x.pricePerMessage} cr/msg</span>
                    {x.reports30d > 0 && <Chip tone="warn">{x.reports30d} reports (30d)</Chip>}
                    {x.status === "suspended" && <Chip tone="bad">suspended</Chip>}
                  </span>
                  <span className="text-xs text-cream-500">
                    Earned {gbp(x.lifetime)} · payouts {x.payoutsEnabled ? "set up" : "not set up"} · {x.userEmail}
                  </span>
                </span>
                <button
                  type="button"
                  disabled={!!h.busy}
                  onClick={() => h.run(x.userId, () => M.setHost(x.userId, x.status === "suspended" ? "restore" : "suspend"), x.status === "suspended" ? "Hosting restored" : "Hosting suspended")}
                  className={`h-8 rounded-full px-3 text-xs font-bold ${x.status === "suspended" ? "border border-white/10 text-cream-200" : "bg-heart-500/15 text-heart-400"}`}
                >
                  {x.status === "suspended" ? "Restore" : "Suspend"}
                </button>
              </li>
            ))}
          </ul>
        )}
      </Panel>
      <Panel title="Couples and groups">
        {!shared.data ? (
          <Loading error={shared.error} onRetry={shared.reload} />
        ) : !shared.data.length ? (
          <Empty>No shared profiles yet.</Empty>
        ) : (
          <ul className="divide-y divide-white/[0.06]">
            {shared.data.map((p) => (
              <li key={p.id} className="py-3">
                <span className="flex flex-wrap items-center gap-2 font-semibold text-cream-50">
                  {p.name} <Chip>{p.kind}</Chip> {p.premium && <Chip tone="warn">Premium</Chip>}
                </span>
                <span className="text-xs text-cream-500">
                  {p.members.join(", ") || "Nobody left"} {p.invited > 0 && `· ${p.invited} invited`} · created {timeAgo(p.createdAt).replace(/^[A-Z]/, (c) => c.toLowerCase())}
                </span>
              </li>
            ))}
          </ul>
        )}
      </Panel>
    </div>
  );
}
