"use client";

import { getStats } from "@/lib/admin/api";
import { getActivity, series, total, totalBefore, type Days } from "@/lib/admin/analytics";
import { insights } from "@/lib/admin/insights";
import type { SectionId } from "@/lib/admin/sections";
import { AlertTriangle, ArrowRight, Flame, Sparkles } from "../icons";
import { EventRow } from "./ActivityFeed";
import { EverythingChart, RangePicker, type AnalyticsData, type View } from "./Analytics";
import { compact, num, StatTile } from "./charts";
import { Empty, Loading, Panel, useLoad } from "./ui";

type Go = (section: SectionId, view?: View, tab?: string) => void;

/** The first thing staff see: what needs doing, what changed, and what's happening now. */
export function Overview({ analytics, days, setDays, go, isAdmin }: { analytics: AnalyticsData; days: Days; setDays: (d: Days) => void; go: Go; isAdmin: boolean }) {
  const stats = useLoad(getStats);
  const { data: a, error, loading, reload } = analytics;
  const s = stats.data?.stats;
  return (
    <div className="space-y-5">
      {s ? (
        <div className={`grid grid-cols-2 gap-3 ${isAdmin ? "lg:grid-cols-4" : "lg:grid-cols-3"}`}>
          <Todo label="Urgent reports" n={s.urgentReports} alert={s.urgentReports > 0} onClick={() => go("reports")} />
          <Todo label="Open reports" n={s.openReports} onClick={() => go("reports")} />
          <Todo label="Age checks to review" n={s.ageChecksToReview} onClick={() => go("age-checks")} />
          <Todo label="Ads to review" n={s.adsToReview ?? 0} onClick={() => go("ads")} />
          <Todo label="Photos to check" n={s.photosToReview} onClick={() => go("photos")} />
          {isAdmin && (
            <>
              <Todo label="Fraud flags" n={s.fraudFlags ?? 0} onClick={() => go("payments", undefined, "fraud")} />
              <Todo label="Payouts to approve" n={s.payoutsToReview ?? 0} onClick={() => go("payments", undefined, "payouts")} />
            </>
          )}
          <Todo label="Members" n={s.members} onClick={() => go("members")} />
        </div>
      ) : (
        stats.error && <Loading error={stats.error} onRetry={stats.reload} />
      )}

      <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
        <h2 className="font-display text-xl font-semibold text-cream-50">How it&apos;s going</h2>
        <RangePicker days={days} onChange={setDays} />
      </div>

      {!a ? (
        <Loading error={error} onRetry={reload} />
      ) : (
        <div className={`space-y-5 transition-opacity ${loading ? "opacity-50" : ""}`} aria-busy={loading}>
          {error && <Loading error={error} onRetry={reload} />}
          <Insights items={insights(a)} go={go} />
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            {(
              [
                ["New members", "account.joined", "growth"],
                ["Active members", "active", "growth"],
                ["Matches", "matching.match", "engagement"],
                ["Messages sent", "messages.sent", "engagement"],
                ["Searches", "matching.search", "engagement"],
                ["Ads posted", "board.posted", "community"],
                ["Group messages", "communities.message", "community"],
                isAdmin ? (["Payments", "payments.paid", "money"] as const) : (["Paid messages", "hosts.paid_message", "community"] as const),
              ] as const
            ).map(([label, kind, view]) => (
              <StatTile key={kind} label={label} value={compact(total(a, kind))} now={total(a, kind)} before={totalBefore(a, kind)} trend={series(a, kind)} onClick={() => go("analytics", view)} />
            ))}
          </div>
          <EverythingChart a={a} />
        </div>
      )}
      {isAdmin && <Latest go={go} />}
    </div>
  );
}

function Todo({ label, n, alert = false, onClick }: { label: string; n: number; alert?: boolean; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} className={`rounded-3xl border p-4 text-left transition-colors hover:border-gold-300/40 ${alert ? "border-heart-400/40 bg-heart-500/10" : "border-white/[0.07] bg-plum-900/70"}`}>
      <span className={`flex items-center gap-2 text-2xl font-bold sm:text-3xl ${alert ? "text-heart-400" : "text-cream-50"}`}>
        {alert && <AlertTriangle size={20} />} {num(n)}
      </span>
      <span className="mt-1 block text-xs text-cream-300">{label}</span>
    </button>
  );
}

const TONE = {
  good: { box: "border-gold-300/25 bg-gold-300/[0.06]", icon: "text-gold-300", Icon: Flame },
  alert: { box: "border-heart-400/30 bg-heart-500/[0.08]", icon: "text-heart-400", Icon: AlertTriangle },
  info: { box: "border-royal-300/25 bg-royal-500/10", icon: "text-royal-200", Icon: Sparkles },
};

function Insights({ items, go }: { items: ReturnType<typeof insights>; go: Go }) {
  if (!items.length) return null;
  return (
    <ul className="grid gap-3 sm:grid-cols-2" aria-label="What stands out">
      {items.map((i) => {
        const t = TONE[i.tone];
        return (
          <li key={i.id}>
            <button type="button" onClick={() => (i.id === "urgent" ? go("reports") : go("analytics", i.view))} className={`flex h-full w-full items-start gap-3 rounded-3xl border p-4 text-left transition-colors hover:border-gold-300/40 ${t.box}`}>
              <t.Icon size={18} className={`mt-0.5 shrink-0 ${t.icon}`} />
              <span>
                <span className="block text-sm font-semibold text-cream-50">{i.title}</span>
                <span className="mt-0.5 block text-xs text-cream-300">{i.body}</span>
              </span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}

function Latest({ go }: { go: Go }) {
  const { data, error, reload } = useLoad(getActivity);
  return (
    <Panel
      title="Latest activity"
      aside={
        <button type="button" onClick={() => go("activity")} className="flex items-center gap-1 text-xs font-semibold text-gold-300 hover:text-gold-200">
          See everything <ArrowRight size={13} />
        </button>
      }
    >
      {!data ? (
        <Loading error={error} onRetry={reload} />
      ) : data.events.length ? (
        <ul className="divide-y divide-white/[0.06]">
          {data.events.slice(0, 8).map((e) => (
            <EventRow key={e.id} e={e} />
          ))}
        </ul>
      ) : (
        <Empty>Nothing has happened yet.</Empty>
      )}
    </Panel>
  );
}
