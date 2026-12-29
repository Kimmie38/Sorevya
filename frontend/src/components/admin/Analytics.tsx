"use client";

import { useState } from "react";
import { getAudience, RANGES, series, share, total, totalBefore, type Analytics, type Days } from "@/lib/admin/analytics";
import { AI_PLACES, aiReason, countryName, eventLabel, REPORT_OUTCOMES, REPORT_REASONS } from "@/lib/admin/events";
import { Download } from "../icons";
import { useAdmin } from "./AdminShell";
import { KindTile, OverTime, per, Tiles } from "./analyticsParts";
import { BarList, ChartCard, Cohorts, COLOR, compact, Funnel, HourMap, hourTable, Meters, num, pct, StatTile } from "./charts";
import { CommunityView, MoneyView, saveCsv } from "./FeatureViews";
import { Loading, Pills, useLoad } from "./ui";

export type View = "growth" | "engagement" | "community" | "money" | "members" | "safety";

const VIEWS: { id: View; label: string; admin?: boolean }[] = [
  { id: "growth", label: "Growth" },
  { id: "engagement", label: "Engagement" },
  { id: "community", label: "Community" },
  { id: "money", label: "Money", admin: true },
  { id: "members", label: "Members" },
  { id: "safety", label: "Safety" },
];

export const RangePicker = ({ days, onChange }: { days: Days; onChange: (d: Days) => void }) => (
  <Pills label="Date range" options={RANGES.map((r) => ({ id: r.days, label: r.label }))} value={days} onChange={onChange} />
);

type Data = { data: Analytics | null; error: string | null; loading: boolean; reload: () => void };

/** Charts about the whole community. Totals only: no member is named here. */
export function AnalyticsTab({ analytics, days, setDays, view, setView }: { analytics: Data; days: Days; setDays: (d: Days) => void; view: View; setView: (v: View) => void }) {
  const { data, error, loading, reload } = analytics;
  const { isAdmin } = useAdmin();
  return (
    <div>
      <div className="flex flex-wrap items-center gap-2">
        <Pills label="Analytics section" options={VIEWS.filter((v) => isAdmin || !v.admin)} value={view} onChange={setView} />
        {view !== "members" && (
          <div className="flex min-w-0 max-w-full items-center gap-2 sm:ml-auto">
            <RangePicker days={days} onChange={setDays} />
            {data && view !== "money" && (
              <button type="button" onClick={() => downloadCsv(data)} className="flex h-10 shrink-0 items-center gap-1.5 rounded-full border border-white/10 px-3.5 text-xs font-semibold text-cream-300 hover:text-cream-50" aria-label="Download these numbers as a spreadsheet (CSV)">
                <Download size={14} /> CSV
              </button>
            )}
          </div>
        )}
      </div>

      <div className="mt-5">
        {view === "members" ? (
          <MembersView />
        ) : view === "money" ? (
          isAdmin && <MoneyView days={days} />
        ) : !data ? (
          <Loading error={error} onRetry={reload} />
        ) : (
          <div className={`transition-opacity ${loading ? "opacity-50" : ""}`} aria-busy={loading}>
            {error && (
              <div className="mb-4">
                <Loading error={error} onRetry={reload} />
              </div>
            )}
            {view === "growth" && <GrowthView a={data} />}
            {view === "engagement" && <EngagementView a={data} />}
            {view === "community" && <CommunityView a={data} days={days} />}
            {view === "safety" && <SafetyView a={data} />}
          </div>
        )}
      </div>
    </div>
  );
}

/** What members did, by part of the app. Used on the overview too. */
export const EverythingChart = ({ a, className }: { a: Analytics; className?: string }) => (
  <OverTime
    a={a}
    title="What members are doing"
    note={`Actions in each part of the app, ${per(a)}`}
    type="bars"
    className={className}
    lines={[
      { label: "Matching and search", color: COLOR.gold, values: series(a, "matching.like", "matching.pass", "matching.match", "matching.search", "matching.suggestions") },
      { label: "Messages", color: COLOR.royal, values: series(a, "messages.sent", "messages.photo_request", "messages.photo_shared") },
      { label: "Moments", color: COLOR.ember, values: series(a, "moments.posted", "moments.liked", "moments.commented") },
      { label: "Sorevya AI", color: COLOR.violet, values: series(a, "ai.openers", "ai.reply", "ai.bio", "ai.coach") },
      { label: "Ads, communities and hosts", color: COLOR.teal, values: series(a, "board.posted", "board.replied", "communities.created", "communities.joined", "communities.message", "hosts.enabled", "hosts.chat_started") },
    ]}
  />
);

export const FUNNEL_STEPS = (f: Analytics["funnel"]) => [
  { label: "Joined", n: f.joined },
  { label: "Confirmed their email", n: f.email },
  { label: "Passed the age check", n: f.age },
  { label: "Finished setting up", n: f.setup },
  { label: "Liked someone", n: f.liked },
  { label: "Got a match", n: f.matched },
  { label: "Sent a message", n: f.messaged },
];

function GrowthView({ a }: { a: Analytics }) {
  return (
    <div className="space-y-5">
      <Tiles>
        <KindTile a={a} label="New members" kinds={["account.joined"]} />
        <StatTile label="Active members" value={compact(total(a, "active"))} now={total(a, "active")} before={totalBefore(a, "active")} trend={series(a, "active")} />
        <KindTile a={a} label="Sign-ins" kinds={["account.login"]} />
        <KindTile a={a} label="Accounts deleted" kinds={["account.deleted"]} upIsGood={false} />
      </Tiles>
      <div className="grid gap-5 lg:grid-cols-2">
        <OverTime a={a} title="New members" note={`People who created an account, ${per(a)}`} type="bars" lines={[{ label: "New members", color: COLOR.gold, values: series(a, "account.joined") }]} />
        <OverTime a={a} title="Active members" note={`Different people who used Sorevya, ${per(a)}`} type="lines" lines={[{ label: "Active members", color: COLOR.royal, values: series(a, "active") }]} />
        <ChartCard title="From joining to chatting" note="How far people who joined in this period have got">
          <Funnel steps={FUNNEL_STEPS(a.funnel)} />
        </ChartCard>
        <ChartCard title="Where new members join from" note="The country they chose when they joined">
          <BarList items={a.joinedByCountry.map((c) => ({ label: countryName(c.key), n: c.n }))} empty="Nobody joined in this period." />
        </ChartCard>
      </div>
    </div>
  );
}

function EngagementView({ a }: { a: Analytics }) {
  const likes = total(a, "matching.like");
  const swipes = likes + total(a, "matching.pass");
  const matches = total(a, "matching.match");
  const ai = ["ai.openers", "ai.reply", "ai.bio", "ai.coach"];
  // Sign-ins, payments and what staff or owners decide aren't things people come to Sorevya to do.
  const top = Object.keys(a.totals)
    .filter((k) => /^(profile|matching|messages|moments|ai|board|communities|hosts)\./.test(k) && !/limit|blocked|approved|rejected|taken_down|removed|closed|payout/.test(k))
    .map((k) => ({ label: eventLabel(k), n: total(a, k) }))
    .sort((x, y) => y.n - x.n)
    .slice(0, 10);
  return (
    <div className="space-y-5">
      <Tiles>
        <KindTile a={a} label="Matches" kinds={["matching.match"]} />
        <KindTile a={a} label="Messages sent" kinds={["messages.sent"]} />
        <KindTile a={a} label="Moments shared" kinds={["moments.posted"]} />
        <KindTile a={a} label="Sorevya AI uses" kinds={ai} />
      </Tiles>
      <EverythingChart a={a} />
      <div className="grid gap-5 lg:grid-cols-2">
        <ChartCard title="When members are active" note="Actions by day and hour, UK time" table={hourTable(a.hours)}>
          <HourMap hours={a.hours} />
        </ChartCard>
        <ChartCard title="How well matching works">
          <Meters
            items={[
              { label: "Profiles liked rather than passed", n: likes, of: swipes },
              { label: "Likes that became a match", n: matches * 2, of: likes, note: `${num(matches)} matches from ${num(likes)} likes. A match needs two likes.` },
              { label: "Private photo requests accepted", n: Math.min(total(a, "messages.photo_shared"), total(a, "messages.photo_request")), of: total(a, "messages.photo_request"), note: `${num(total(a, "messages.photo_shared"))} shared, ${num(total(a, "messages.photo_request"))} requested` },
            ]}
          />
        </ChartCard>
        <ChartCard title="Most-used features" note="How often each was used in this period">
          <BarList items={top} empty="No activity in this period." />
        </ChartCard>
        <ChartCard title="Finding people" note={`Free members reached the daily search limit ${num(total(a, "matching.search_limit"))} times`}>
          <BarList
            items={[
              { label: "Likes", n: likes },
              { label: "Searches", n: total(a, "matching.search") },
              { label: "AI suggestions viewed", n: total(a, "matching.suggestions") },
              { label: "Messages stopped: other country", n: total(a, "messages.country_blocked") },
            ]}
            color={COLOR.ember}
          />
        </ChartCard>
        <ChartCard title="Sorevya AI" note={`The free daily limit was reached ${num(total(a, "ai.limit_reached"))} times`}>
          <BarList items={ai.map((k) => ({ label: eventLabel(k), n: total(a, k) })).sort((x, y) => y.n - x.n)} color={COLOR.violet} empty="Nobody used the AI in this period." />
        </ChartCard>
      </div>
    </div>
  );
}

const ACCOUNT_TYPES: Record<string, string> = { single: "On their own", couple: "Couple", group: "Group" };

function MembersView() {
  const { data, error, reload } = useLoad(getAudience);
  if (!data) return <Loading error={error} onRetry={reload} />;
  const t = data.totals;
  const list = (rows: { key: string; n: number }[]) => rows.map((r) => ({ label: r.key, n: r.n }));
  return (
    <div className="space-y-5">
      <p className="text-xs text-cream-500">Everyone with an active account right now, so there&apos;s no date range here.</p>
      <Tiles>
        <StatTile label="Members" value={compact(t.members)} />
        <StatTile label="On Premium" value={`${compact(t.premium)} (${pct(share(t.premium, t.members))})`} />
        <StatTile label="Suspended" value={compact(t.suspended)} />
        <StatTile label="Banned" value={compact(t.banned)} />
      </Tiles>
      <ChartCard title="Do new members come back?" note="Share of each week's new members who used Sorevya again in the weeks after">
        <Cohorts cohorts={data.cohorts} />
      </ChartCard>
      <div className="grid gap-5 lg:grid-cols-2">
        <ChartCard title="Account health">
          <Meters
            items={[
              { label: "Email confirmed", n: t.emailVerified, of: t.members },
              { label: "Age-verified", n: t.ageVerified, of: t.members },
              { label: "Finished setting up", n: t.setupDone, of: t.members },
              { label: "Has a public photo", n: t.withPhoto, of: t.members },
              { label: "Notifications on", n: t.pushOn, of: t.members },
              { label: "On Premium", n: t.premium, of: t.members },
            ]}
          />
        </ChartCard>
        <ChartCard title="Age">
          <BarList items={list(data.ages)} />
        </ChartCard>
        <ChartCard title="Looking for" note="Members can pick more than one">
          <BarList items={list(data.lookingFor)} empty="No answers yet." />
        </ChartCard>
        <ChartCard title="Top interests">
          <BarList items={list(data.interests)} empty="No interests added yet." />
        </ChartCard>
        <ChartCard title="Type of account">
          <BarList items={data.accountTypes.map((c) => ({ label: ACCOUNT_TYPES[c.key] ?? c.key, n: c.n }))} />
        </ChartCard>
        <ChartCard title="Where members live" note="The country they chose at sign-up">
          <BarList items={data.countries.map((c) => ({ label: countryName(c.key), n: c.n }))} />
        </ChartCard>
        <ChartCard title="Top cities">
          <BarList items={list(data.cities)} empty="No cities added yet." />
        </ChartCard>
      </div>
    </div>
  );
}

const hoursText = (h: number | null) => (h === null ? "–" : h < 1 ? "Under 1 hr" : h < 48 ? `${Math.round(h)} hr` : `${Math.round(h / 24)} days`);

function SafetyView({ a }: { a: Analytics }) {
  const passed = total(a, "account.age_passed");
  const failed = total(a, "account.age_failed");
  return (
    <div className="space-y-5">
      <Tiles>
        <KindTile a={a} label="Reports" kinds={["safety.reported"]} upIsGood={false} />
        <KindTile a={a} label="Blocks" kinds={["safety.blocked"]} upIsGood={false} />
        <KindTile a={a} label="Failed sign-ins" kinds={["security.login_failed"]} upIsGood={false} />
        <KindTile a={a} label="App errors" kinds={["system.error"]} upIsGood={false} />
      </Tiles>
      <div className="grid gap-5 lg:grid-cols-2">
        <OverTime
          a={a}
          title="Reports and blocks"
          note={`Sent by members, ${per(a)}`}
          type="bars"
          lines={[
            { label: "Reports", color: COLOR.gold, values: series(a, "safety.reported") },
            { label: "Blocks", color: COLOR.royal, values: series(a, "safety.blocked") },
          ]}
        />
        <OverTime
          a={a}
          title="Sign-in problems"
          note="A sudden spike can mean someone is guessing passwords"
          type="lines"
          lines={[
            { label: "Failed sign-ins", color: COLOR.gold, values: series(a, "security.login_failed") },
            { label: "Lockouts", color: COLOR.royal, values: series(a, "security.login_locked") },
          ]}
        />
        <ChartCard title="Why members report">
          <BarList items={a.reports.reasons.map((r) => ({ label: REPORT_REASONS[r.key] ?? r.key, n: r.n }))} empty="No reports in this period." />
        </ChartCard>
        <ChartCard title="How reports were handled" note={a.reports.medianHours === null ? undefined : `Half were closed within ${hoursText(a.reports.medianHours).toLowerCase()}`}>
          <BarList items={a.reports.outcomes.map((r) => ({ label: REPORT_OUTCOMES[r.key] ?? r.key, n: r.n }))} empty="No reports were closed in this period." />
        </ChartCard>
        <OverTime
          a={a}
          title="Sorevya AI moderation"
          note={`${num(total(a, "safety.auto_suspended"))} accounts were suspended after three blocked posts`}
          type="bars"
          lines={[
            { label: "Blocked", color: COLOR.gold, values: series(a, "safety.ai_blocked") },
            { label: "Flagged for the team", color: COLOR.royal, values: series(a, "safety.ai_flagged") },
          ]}
        />
        <OverTime
          a={a}
          title="Payment problems"
          note={`${num(total(a, "payments.disputed"))} chargebacks and ${num(total(a, "payments.refunded"))} refunds in this period`}
          type="bars"
          lines={[
            { label: "Card payment failed", color: COLOR.gold, values: series(a, "payments.failed") },
            { label: "Stopped by fraud checks", color: COLOR.royal, values: series(a, "payments.blocked") },
          ]}
        />
        <ChartCard title="Where the AI stepped in">
          <BarList items={a.ai.where.map((c) => ({ label: AI_PLACES[c.key] ?? "Somewhere else", n: c.n }))} color={COLOR.violet} empty="The AI didn't block or flag anything in this period." />
        </ChartCard>
        <ChartCard title="Why the AI stepped in">
          <BarList items={a.ai.reasons.map((c) => ({ label: aiReason(c.key), n: c.n }))} color={COLOR.violet} empty="The AI didn't block or flag anything in this period." />
        </ChartCard>
        <ChartCard title="Visits blocked by country" note="Each visitor counts once an hour at most">
          <BarList items={a.blockedByCountry.map((c) => ({ label: countryName(c.key), n: c.n }))} empty="Nobody was turned away in this period." />
        </ChartCard>
        <ChartCard title="Age checks">
          <Meters items={[{ label: "Passed", n: passed, of: passed + failed, note: `${num(passed)} passed, ${num(failed)} didn't. ${num(total(a, "account.age_review"))} went to the team for review.` }]} />
        </ChartCard>
      </div>
    </div>
  );
}

function downloadCsv(a: Analytics) {
  const kinds = Object.keys(a.series).sort((x, y) => (x === "active" ? -1 : y === "active" ? 1 : x.localeCompare(y)));
  const head = [a.range.bucket === "week" ? "Week starting" : "Day", ...kinds.map((k) => (k === "active" ? "Active members" : eventLabel(k)))];
  const rows = a.buckets.map((b, i) => [b, ...kinds.map((k) => a.series[k][i])]);
  saveCsv([head, ...rows], `analytics-${a.range.from}-to-${a.range.to}`);
}

export { type Data as AnalyticsData };
