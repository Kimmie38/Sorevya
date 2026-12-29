"use client";

import { getCommunityStats, getMoney, series, total, type Analytics, type Days, type MoneyStats } from "@/lib/admin/analytics";
import { AD_TYPES, countryName } from "@/lib/admin/events";
import { PRODUCTS, type ProductId } from "@/lib/platform/payments";
import { Download } from "../icons";
import { KindTile, OverTime, per, Tiles } from "./analyticsParts";
import { BarList, ChartCard, COLOR, compact, Meters, num, pounds, StatTile, TimeChart, timeTable } from "./charts";
import { Loading, useLoad } from "./ui";

/** Analytics for the Board, communities, chat hosts, and couples & groups. */
export function CommunityView({ a, days }: { a: Analytics; days: Days }) {
  const { data: c, error, loading, reload } = useLoad(() => getCommunityStats(days), [days]);
  return (
    <div className="space-y-5">
      <Tiles>
        <KindTile a={a} label="Ads posted" kinds={["board.posted"]} />
        <KindTile a={a} label="Group messages" kinds={["communities.message"]} />
        <KindTile a={a} label="Paid messages" kinds={["hosts.paid_message"]} />
        <KindTile a={a} label="Shared profiles created" kinds={["account.shared_created"]} />
      </Tiles>
      {!c || error ? (
        <Loading error={error} onRetry={reload} />
      ) : (
        <div className={`space-y-5 transition-opacity ${loading ? "opacity-50" : ""}`} aria-busy={loading}>
          <section aria-label="Right now">
            <p className="mb-2 text-xs text-cream-500">Right now</p>
            <Tiles>
              <StatTile label={`Live ads, ${num(c.ads.sponsored)} sponsored`} value={compact(c.ads.live)} />
              <StatTile label={`Communities, ${num(c.communities.private)} private`} value={compact(c.communities.active)} />
              <StatTile label={`Chat hosts, ${num(c.hosts.paused)} paused`} value={compact(c.hosts.active)} />
              <StatTile label={`Couples and groups, ${num(c.shared.people)} people`} value={compact(c.shared.couples + c.shared.groups)} />
            </Tiles>
          </section>
          <div className="grid gap-5 lg:grid-cols-2">
            <OverTime
              a={a}
              title="The Board"
              note={`Ads and replies to them, ${per(a)}`}
              type="lines"
              lines={[
                { label: "Ads posted", color: COLOR.gold, values: series(a, "board.posted") },
                { label: "Replies", color: COLOR.royal, values: series(a, "board.replied") },
              ]}
            />
            <OverTime a={a} title="Community chats" note={`Messages in communities, ${per(a)}`} type="bars" lines={[{ label: "Group messages", color: COLOR.teal, values: series(a, "communities.message") }]} />
            <OverTime
              a={a}
              title="Joining and leaving communities"
              note={`${num(total(a, "communities.created"))} communities were started in this period`}
              type="lines"
              lines={[
                { label: "Joined", color: COLOR.gold, values: series(a, "communities.joined") },
                { label: "Left", color: COLOR.royal, values: series(a, "communities.left") },
              ]}
            />
            <OverTime a={a} title="Paid chats" note={`Messages members paid for, ${per(a)}`} type="bars" lines={[{ label: "Paid messages", color: COLOR.ember, values: series(a, "hosts.paid_message") }]} />
            <ChartCard title="Are people getting answers?">
              <Meters
                items={[
                  { label: "Ads that got a reply", n: c.ads.answered, of: c.ads.posted, note: `${num(c.ads.answered)} of the ${num(c.ads.posted)} ads posted in this period` },
                  { label: "Paid messages answered", n: c.hosts.chats.answered, of: c.hosts.chats.sent - c.hosts.chats.waiting, note: `${num(c.hosts.chats.answered)} answered, ${num(c.hosts.chats.refunded)} refunded, ${num(c.hosts.chats.waiting)} still waiting` },
                  { label: "Shared-profile invites accepted", n: Math.min(total(a, "account.shared_joined"), total(a, "account.shared_invited")), of: total(a, "account.shared_invited"), note: `${num(total(a, "account.shared_joined"))} accepted, ${num(total(a, "account.shared_invited"))} sent` },
                ]}
              />
            </ChartCard>
            <ChartCard title="Kinds of ad" note={`${num(total(a, "board.promoted"))} ads were sponsored in this period`}>
              <BarList items={c.ads.types.map((t) => ({ label: AD_TYPES[t.key] ?? t.key, n: t.n }))} empty="No ads were posted in this period." />
            </ChartCard>
            <ChartCard title="Most popular ad categories">
              <BarList items={c.ads.categories.map((t) => ({ label: t.key, n: t.n }))} empty="No ads were posted in this period." />
            </ChartCard>
            <ChartCard title="Busiest communities" note="Messages in this period">
              <BarList items={c.communities.busiest.map((t) => ({ label: t.key, n: t.n }))} color={COLOR.teal} empty="Nobody posted in a community in this period." />
            </ChartCard>
            <ChartCard title="What communities are about" note={`${num(c.communities.people)} members are in at least one`}>
              <BarList items={c.communities.topics.map((t) => ({ label: t.key, n: t.n }))} color={COLOR.teal} empty="No communities yet." />
            </ChartCard>
            <ChartCard title="Couples and groups" note={`${num(c.shared.pending)} invites are waiting for an answer`}>
              <BarList items={[{ label: "Couples", n: c.shared.couples }, { label: "Groups", n: c.shared.groups }]} empty="No shared profiles yet." />
            </ChartCard>
          </div>
        </div>
      )}
    </div>
  );
}

const CHECKOUTS: Record<string, string> = { paid: "Paid", pending: "Not finished yet", failed: "Failed or left unpaid", blocked: "Stopped by fraud checks", refunded: "Paid, then refunded", disputed: "Paid, then disputed" };
const product = (key: string) => PRODUCTS[key as ProductId]?.name ?? key;

/** Revenue, Premium, credits and what chat hosts earn. Admins only (the API checks too). */
export function MoneyView({ days }: { days: Days }) {
  const { data: m, error, loading, reload } = useLoad(() => getMoney(days), [days]);
  if (!m) return <Loading error={error} onRetry={reload} />;
  const lines = [
    { label: "Premium", color: COLOR.gold, values: m.series.premium },
    { label: "Chat credits", color: COLOR.royal, values: m.series.credits },
    { label: "Sponsored profiles and ads", color: COLOR.ember, values: m.series.sponsored },
  ];
  const title = "Revenue";
  return (
    <div className={`space-y-5 transition-opacity ${loading ? "opacity-50" : ""}`} aria-busy={loading}>
      {error && <Loading error={error} onRetry={reload} />}
      <Tiles>
        <StatTile label="Revenue" value={pounds(m.revenue.now)} now={m.revenue.now} before={m.revenue.before} trend={m.buckets.map((_, i) => m.series.premium[i] + m.series.credits[i] + m.series.sponsored[i])} />
        <StatTile label="Purchases" value={compact(m.orders.now)} now={m.orders.now} before={m.orders.before} />
        <StatTile label="People who paid" value={compact(m.buyers)} />
        <StatTile label="Refunded or disputed" value={pounds(m.refunded + m.disputed)} />
      </Tiles>
      <ChartCard title={title} note={`What members paid, ${m.range.bucket === "week" ? "each week" : "each day"}. Refunded and disputed payments aren't counted.`} legend={lines} table={timeTable(m.buckets, m.range.bucket, lines, true)}>
        <TimeChart buckets={m.buckets} bucket={m.range.bucket} series={lines} type="bars" label={title} money />
      </ChartCard>
      <div className="grid gap-5 lg:grid-cols-2">
        <ChartCard title="What sells">
          <BarList items={m.products.map((p) => ({ label: product(p.key), n: p.pence, note: `${num(p.n)} sold` }))} format={pounds} empty="Nothing was sold in this period." />
        </ChartCard>
        <ChartCard title="How checkouts ended" note="Every purchase started in this period">
          <BarList items={m.checkouts.map((c) => ({ label: CHECKOUTS[c.key] ?? c.key, n: c.n }))} empty="Nobody started a checkout in this period." />
        </ChartCard>
        <ChartCard title="Members on Premium" note="Right now">
          <BarList items={[{ label: "Individual", n: m.premium.single }, { label: "Couple or group", n: m.premium.shared }]} empty="Nobody has Premium yet." />
        </ChartCard>
        <ChartCard title="Chat credits" note={`Members have ${num(m.credits.held)} credits left to spend right now`}>
          <BarList items={[{ label: "Bought", n: m.credits.bought }, { label: "Spent on paid chats", n: m.credits.spent }, { label: "Given back: no answer in time", n: m.credits.refunded }]} color={COLOR.royal} empty="No credits were bought or spent in this period." />
        </ChartCard>
        <ChartCard title="Paid chats: who gets what" note={`Hosts are owed ${pounds(m.hosts.owed)} right now, including earnings still on hold`}>
          <BarList
            items={[
              { label: "Earned by hosts", n: m.hosts.earned },
              { label: "Sorevya's commission", n: m.hosts.commission },
              { label: "Paid out to hosts", n: m.hosts.paidOut },
              { label: "Payouts waiting for approval", n: m.hosts.payoutsWaiting, note: "now" },
            ]}
            format={pounds}
            color={COLOR.ember}
            empty="No paid chats in this period."
          />
        </ChartCard>
        <ChartCard title="Where buyers live">
          <BarList items={m.countries.map((c) => ({ label: countryName(c.key), n: c.n }))} format={pounds} empty="Nothing was sold in this period." />
        </ChartCard>
      </div>
      <button type="button" onClick={() => downloadMoney(m)} className="flex h-10 items-center gap-1.5 rounded-full border border-white/10 px-3.5 text-xs font-semibold text-cream-300 hover:text-cream-50">
        <Download size={14} /> Download revenue (CSV)
      </button>
    </div>
  );
}

function downloadMoney(m: MoneyStats) {
  const p = (n: number) => (n / 100).toFixed(2);
  const rows = m.buckets.map((b, i) => [b, p(m.series.premium[i]), p(m.series.credits[i]), p(m.series.sponsored[i])]);
  saveCsv([[m.range.bucket === "week" ? "Week starting" : "Day", "Premium (GBP)", "Chat credits (GBP)", "Sponsored (GBP)"], ...rows], `revenue-${m.range.from}-to-${m.range.to}`);
}

/** Save rows as a spreadsheet file. */
export function saveCsv(rows: (string | number)[][], name: string) {
  const csv = rows.map((r) => r.map((c) => (/[",\n]/.test(String(c)) ? `"${String(c).replace(/"/g, '""')}"` : c)).join(",")).join("\r\n");
  const url = URL.createObjectURL(new Blob(["\ufeff", csv], { type: "text/csv;charset=utf-8" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = `sorevya-${name}.csv`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
