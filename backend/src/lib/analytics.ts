import { config } from "../config.js";
import { many, one } from "../db.js";
import { NOT_BY_MEMBER, type Kind } from "./activity.js";

/** Date ranges the admin console offers. A year is shown week by week, the rest day by day. */
export const RANGES = [7, 30, 90, 365] as const;
export type Range = (typeof RANGES)[number];

const LONDON = `AT TIME ZONE 'Europe/London'`;
const DAY = 24 * 60 * 60 * 1000;

/** Every bucket start from `from` to `to` (YYYY-MM-DD), so quiet days show as 0 instead of going missing. */
export function bucketStarts(from: string, to: string, bucket: "day" | "week") {
  const out: string[] = [];
  const end = Date.parse(`${to}T00:00:00Z`);
  for (let t = Date.parse(`${from}T00:00:00Z`); t <= end; t += bucket === "day" ? DAY : 7 * DAY) out.push(new Date(t).toISOString().slice(0, 10));
  return out;
}

/** Turn (bucket, kind, n) rows into one zero-filled list per kind. */
export function toSeries(buckets: string[], rows: { bucket: string; kind: string; n: number }[]) {
  const at = new Map(buckets.map((b, i) => [b, i]));
  const out: Record<string, number[]> = {};
  for (const r of rows) {
    const i = at.get(r.bucket);
    if (i === undefined) continue;
    (out[r.kind] ??= buckets.map(() => 0))[i] = r.n;
  }
  return out;
}

/** The dates a range covers, and the same length of time just before it to compare with. */
async function period(days: Range) {
  const bucket: "day" | "week" = days > 90 ? "week" : "day";
  const span = await one<{ from: string; to: string; start: Date; prevStart: Date; since: Date | null }>(
    `WITH d AS (SELECT (now() ${LONDON})::date AS today),
          f AS (SELECT today, CASE WHEN $2 = 'week' THEN date_trunc('week', today - $1::int + 7)::date ELSE today - $1::int + 1 END AS first FROM d),
          s AS (SELECT today, first, first::timestamp ${LONDON} AS start FROM f)
     SELECT first::text AS from, today::text AS to, start, start - (now() - start) AS "prevStart",
            (SELECT min(at) FROM activity_events) AS since
     FROM s`,
    [days, bucket],
  );
  const { from, to, start, prevStart, since } = span!;
  return {
    range: { days, from, to, bucket },
    buckets: bucketStarts(from, to, bucket),
    start,
    prevStart,
    // Only compare with the previous period if we were already recording for all of it.
    comparable: !!since && since <= prevStart,
    B: (expr: string) => `date_trunc('${bucket}', ${expr})::date::text`,
  };
}

/**
 * Everything the Analytics tab shows for a date range. Totals only: nothing here identifies a member.
 * Staff are left out: these numbers are about members.
 */
export async function analytics(days: Range) {
  const { range, buckets, start, prevStart, comparable, B } = await period(days);

  const [counts, series, active, activeSeries, hours, funnel, joinedBy, blockedBy, aiWhere, aiReasons, reasons, reportStats, outcomes] = await Promise.all([
    many<{ kind: Kind; now: number; before: number }>(
      `SELECT kind, count(*) FILTER (WHERE at >= $1)::int AS now, count(*) FILTER (WHERE at < $1)::int AS before
       FROM activity_events WHERE at >= $2 GROUP BY kind`,
      [start, prevStart],
    ),
    many<{ bucket: string; kind: string; n: number }>(
      `SELECT ${B(`at ${LONDON}`)} AS bucket, kind, count(*)::int AS n FROM activity_events WHERE at >= $1 GROUP BY 1, 2`,
      [start],
    ),
    one<{ now: number; before: number }>(
      `SELECT count(DISTINCT d.user_id) FILTER (WHERE d.day >= ($1::timestamptz ${LONDON})::date)::int AS now,
              count(DISTINCT d.user_id) FILTER (WHERE d.day < ($1::timestamptz ${LONDON})::date)::int AS before
       FROM user_days d JOIN users u ON u.id = d.user_id AND u.role = 'member' WHERE d.day >= ($2::timestamptz ${LONDON})::date`,
      [start, prevStart],
    ),
    many<{ bucket: string; kind: string; n: number }>(
      `SELECT ${B("d.day::timestamp")} AS bucket, 'active' AS kind, count(DISTINCT d.user_id)::int AS n
       FROM user_days d JOIN users u ON u.id = d.user_id AND u.role = 'member' WHERE d.day >= ($1::timestamptz ${LONDON})::date GROUP BY 1`,
      [start],
    ),
    many<{ dow: number; hour: number; n: number }>(
      `SELECT extract(isodow FROM at ${LONDON})::int AS dow, extract(hour FROM at ${LONDON})::int AS hour, count(*)::int AS n
       FROM activity_events WHERE at >= $1 AND area NOT IN ('security', 'system') AND kind <> ALL ($2::text[]) GROUP BY 1, 2`,
      [start, NOT_BY_MEMBER],
    ),
    // Each step only counts people who did every step before it.
    one<Record<"joined" | "email" | "age" | "setup" | "liked" | "matched" | "messaged", number>>(
      `WITH u AS (
         SELECT u.id, u.email_verified_at IS NOT NULL AS email, u.age_verified_at IS NOT NULL AS age, u.onboarded_at IS NOT NULL AS setup,
                EXISTS (SELECT 1 FROM activity_events e WHERE e.user_id = u.id AND e.kind = 'matching.like') AS liked,
                EXISTS (SELECT 1 FROM matches m WHERE m.source = 'match' AND (m.user_a = u.id OR m.user_b = u.id)) AS matched,
                EXISTS (SELECT 1 FROM activity_events e WHERE e.user_id = u.id AND e.kind = 'messages.sent') AS messaged
         FROM users u WHERE u.created_at >= $1 AND u.role = 'member')
       SELECT count(*)::int AS joined,
              count(*) FILTER (WHERE email)::int AS email,
              count(*) FILTER (WHERE email AND age)::int AS age,
              count(*) FILTER (WHERE email AND age AND setup)::int AS setup,
              count(*) FILTER (WHERE email AND age AND setup AND liked)::int AS liked,
              count(*) FILTER (WHERE email AND age AND setup AND liked AND matched)::int AS matched,
              count(*) FILTER (WHERE email AND age AND setup AND liked AND matched AND messaged)::int AS messaged
       FROM u`,
      [start],
    ),
    byCountry("account.joined", start),
    byCountry("security.region_blocked", start),
    byAi("where", start),
    byAi("reason", start),
    many<{ key: string; n: number }>(`SELECT reason AS key, count(*)::int AS n FROM reports WHERE created_at >= $1 GROUP BY 1 ORDER BY 2 DESC, 1`, [start]),
    one<{ open: number; urgentOpen: number; medianHours: number | null }>(
      `SELECT count(*) FILTER (WHERE status = 'open')::int AS open,
              count(*) FILTER (WHERE status = 'open' AND urgent)::int AS "urgentOpen",
              percentile_cont(0.5) WITHIN GROUP (ORDER BY extract(epoch FROM resolved_at - created_at) / 3600)
                FILTER (WHERE resolved_at >= $1)::float AS "medianHours"
       FROM reports`,
      [start],
    ),
    many<{ key: string; n: number }>(
      `SELECT action AS key, count(*)::int AS n FROM reports WHERE resolved_at >= $1 AND action IS NOT NULL GROUP BY 1 ORDER BY 2 DESC, 1`,
      [start],
    ),
  ]);

  const totals: Record<string, { now: number; before: number | null }> = {
    active: { now: active!.now, before: comparable ? active!.before : null },
  };
  for (const c of counts) totals[c.kind] = { now: c.now, before: comparable ? c.before : null };

  return {
    range,
    buckets,
    totals,
    series: { ...toSeries(buckets, series), ...toSeries(buckets, activeSeries) },
    hours,
    funnel: funnel!,
    joinedByCountry: joinedBy,
    blockedByCountry: blockedBy,
    ai: { where: aiWhere, reasons: aiReasons },
    reports: { ...reportStats!, reasons, outcomes },
  };
}

const POSTED = `l.created_at >= $1`;

/** Ads boards, communities, chat hosts, and couples & groups. Totals only, apart from the names of the busiest communities. */
export async function communityAnalytics(days: Range) {
  const { range, start } = await period(days);
  const [ads, categories, types, groups, topics, busiest, hosts, chats, shared] = await Promise.all([
    one<Record<"live" | "waiting" | "sponsored" | "posted" | "answered" | "refused", number>>(
      `SELECT count(*) FILTER (WHERE l.status = 'live' AND l.expires_at > now())::int AS live,
              count(*) FILTER (WHERE l.status = 'review')::int AS waiting,
              count(*) FILTER (WHERE l.status = 'live' AND l.promoted_until > now())::int AS sponsored,
              count(*) FILTER (WHERE ${POSTED})::int AS posted,
              count(*) FILTER (WHERE ${POSTED} AND EXISTS (SELECT 1 FROM matches m WHERE m.listing_id = l.id))::int AS answered,
              count(*) FILTER (WHERE ${POSTED} AND l.status = 'rejected')::int AS refused
       FROM listings l`,
      [start],
    ),
    many<{ key: string; n: number }>(`SELECT l.category AS key, count(*)::int AS n FROM listings l WHERE ${POSTED} GROUP BY 1 ORDER BY 2 DESC, 1 LIMIT 10`, [start]),
    many<{ key: string; n: number }>(`SELECT l.area || '.' || l.mode AS key, count(*)::int AS n FROM listings l WHERE ${POSTED} GROUP BY 1 ORDER BY 2 DESC, 1`, [start]),
    one<Record<"active" | "private" | "people", number>>(
      `SELECT count(*)::int AS active, count(*) FILTER (WHERE privacy = 'private')::int AS private,
              (SELECT count(DISTINCT cm.user_id)::int FROM community_members cm JOIN communities c2 ON c2.id = cm.community_id AND c2.status = 'active' WHERE cm.status = 'member') AS people
       FROM communities WHERE status = 'active'`,
    ),
    many<{ key: string; n: number }>(`SELECT topic AS key, count(*)::int AS n FROM communities WHERE status = 'active' GROUP BY 1 ORDER BY 2 DESC, 1 LIMIT 10`),
    many<{ key: string; n: number }>(
      `SELECT c.name AS key, count(*)::int AS n FROM community_messages m JOIN communities c ON c.id = m.community_id
       WHERE m.created_at >= $1 AND m.sender_id IS NOT NULL AND c.status = 'active' GROUP BY c.id, c.name ORDER BY 2 DESC, 1 LIMIT 8`,
      [start],
    ),
    one<Record<"active" | "paused" | "suspended", number>>(
      `SELECT count(*) FILTER (WHERE enabled AND status = 'active')::int AS active,
              count(*) FILTER (WHERE NOT enabled AND status <> 'suspended')::int AS paused,
              count(*) FILTER (WHERE status = 'suspended')::int AS suspended FROM hosts`,
    ),
    one<Record<"sent" | "answered" | "refunded" | "waiting", number>>(
      `SELECT count(*)::int AS sent, count(*) FILTER (WHERE settled = 'paid')::int AS answered,
              count(*) FILTER (WHERE settled = 'refunded')::int AS refunded, count(*) FILTER (WHERE settled = 'held')::int AS waiting
       FROM messages WHERE settled IS NOT NULL AND created_at >= $1`,
      [start],
    ),
    one<Record<"couples" | "groups" | "people" | "pending", number>>(
      `SELECT count(DISTINCT sp.id) FILTER (WHERE sp.kind = 'couple')::int AS couples, count(DISTINCT sp.id) FILTER (WHERE sp.kind = 'group')::int AS groups,
              count(*) FILTER (WHERE sm.status = 'active')::int AS people, count(*) FILTER (WHERE sm.status = 'invited')::int AS pending
       FROM shared_profiles sp LEFT JOIN shared_profile_members sm ON sm.profile_id = sp.id`,
    ),
  ]);
  return { range, ads: { ...ads!, categories, types }, communities: { ...groups!, topics, busiest }, hosts: { ...hosts!, chats: chats! }, shared: shared! };
}

/** The three things members pay for. */
const REVENUE = `CASE WHEN p.product LIKE 'premium%' THEN 'premium' WHEN p.product LIKE 'credits%' THEN 'credits' ELSE 'sponsored' END`;

/** Money, in pence. Refunded and disputed payments don't count as revenue, the same as on the payments page. */
export async function moneyAnalytics(days: Range) {
  const { range, buckets, start, prevStart, comparable, B } = await period(days);
  const PAID = `p.status = 'paid' AND p.paid_at >= $1`;
  const [totals, series, products, countries, checkouts, premium, credits, chats, owed, payouts] = await Promise.all([
    one<Record<"revenue" | "revenueBefore" | "orders" | "ordersBefore" | "buyers" | "refunded" | "disputed", number>>(
      `SELECT COALESCE(sum(amount_pence) FILTER (WHERE status = 'paid' AND paid_at >= $1), 0)::int AS revenue,
              COALESCE(sum(amount_pence) FILTER (WHERE status = 'paid' AND paid_at < $1), 0)::int AS "revenueBefore",
              count(*) FILTER (WHERE status = 'paid' AND paid_at >= $1)::int AS orders,
              count(*) FILTER (WHERE status = 'paid' AND paid_at < $1)::int AS "ordersBefore",
              count(DISTINCT user_id) FILTER (WHERE status = 'paid' AND paid_at >= $1)::int AS buyers,
              COALESCE(sum(amount_pence) FILTER (WHERE status = 'refunded' AND paid_at >= $1), 0)::int AS refunded,
              COALESCE(sum(amount_pence) FILTER (WHERE status = 'disputed' AND paid_at >= $1), 0)::int AS disputed
       FROM payments WHERE paid_at >= $2`,
      [start, prevStart],
    ),
    many<{ bucket: string; kind: string; n: number }>(
      `SELECT ${B(`p.paid_at ${LONDON}`)} AS bucket, ${REVENUE} AS kind, sum(p.amount_pence)::int AS n FROM payments p WHERE ${PAID} GROUP BY 1, 2`,
      [start],
    ),
    many<{ key: string; n: number; pence: number }>(
      `SELECT p.product AS key, count(*)::int AS n, sum(p.amount_pence)::int AS pence FROM payments p WHERE ${PAID} GROUP BY 1 ORDER BY 3 DESC, 1`,
      [start],
    ),
    many<{ key: string; n: number }>(
      `SELECT COALESCE(u.country, '??') AS key, sum(p.amount_pence)::int AS n FROM payments p LEFT JOIN users u ON u.id = p.user_id WHERE ${PAID} GROUP BY 1 ORDER BY 2 DESC, 1 LIMIT 10`,
      [start],
    ),
    // What became of every checkout started in the period (a renewal isn't a checkout, but it can't be unfinished either).
    many<{ key: string; n: number }>(`SELECT status AS key, count(*)::int AS n FROM payments WHERE created_at >= $1 GROUP BY 1 ORDER BY 2 DESC, 1`, [start]),
    one<{ single: number; shared: number }>(
      `SELECT count(*) FILTER (WHERE plan = 'premium')::int AS single, count(*) FILTER (WHERE plan = 'premium_shared')::int AS shared
       FROM users WHERE role = 'member' AND status = 'active' AND (premium_until IS NULL OR premium_until > now())`,
    ),
    one<{ bought: number; spent: number; refunded: number; held: number }>(
      `SELECT COALESCE(sum(delta) FILTER (WHERE reason = 'purchase' AND created_at >= $1), 0)::int AS bought,
              COALESCE(-sum(delta) FILTER (WHERE reason = 'chat_hold' AND created_at >= $1), 0)::int AS spent,
              COALESCE(sum(delta) FILTER (WHERE reason = 'chat_refund' AND created_at >= $1), 0)::int AS refunded,
              COALESCE(sum(delta), 0)::int AS held
       FROM credit_ledger`,
      [start],
    ),
    one<{ credits: number; earned: number }>(
      `SELECT COALESCE(sum(m.credits), 0)::int AS credits, COALESCE(sum(h.amount_pence), 0)::int AS earned
       FROM host_ledger h JOIN messages m ON m.id = h.ref_id WHERE h.reason = 'earning' AND h.created_at >= $1`,
      [start],
    ),
    one<{ pence: number }>(`SELECT COALESCE(sum(amount_pence), 0)::int AS pence FROM host_ledger`),
    one<{ paid: number; waiting: number }>(
      `SELECT COALESCE(sum(amount_pence) FILTER (WHERE status = 'paid' AND decided_at >= $1), 0)::int AS paid,
              COALESCE(sum(amount_pence) FILTER (WHERE status = 'review'), 0)::int AS waiting FROM payouts`,
      [start],
    ),
  ]);
  const t = totals!;
  const byKind = toSeries(buckets, series);
  const none = buckets.map(() => 0);
  return {
    range,
    buckets,
    revenue: { now: t.revenue, before: comparable ? t.revenueBefore : null },
    orders: { now: t.orders, before: comparable ? t.ordersBefore : null },
    buyers: t.buyers,
    refunded: t.refunded,
    disputed: t.disputed,
    series: { premium: byKind.premium ?? none, credits: byKind.credits ?? none, sponsored: byKind.sponsored ?? none },
    products,
    countries,
    checkouts,
    premium: premium!,
    credits: credits!,
    hosts: {
      earned: chats!.earned,
      commission: chats!.credits * config.CREDIT_PENCE - chats!.earned,
      owed: owed!.pence,
      paidOut: payouts!.paid,
      payoutsWaiting: payouts!.waiting,
    },
  };
}

/** What Sorevya AI blocked or flagged, by place in the app or by reason. */
const byAi = (what: "where" | "reason", start: Date) =>
  many<{ key: string; n: number }>(
    `SELECT COALESCE(detail->>'${what}', 'other') AS key, count(*)::int AS n FROM activity_events
     WHERE kind IN ('safety.ai_blocked', 'safety.ai_flagged') AND at >= $1 GROUP BY 1 ORDER BY 2 DESC, 1 LIMIT 10`,
    [start],
  );

/** The country the member chose when they joined; otherwise where the request came from (only known behind Cloudflare). */
const byCountry = (kind: Kind, start: Date) =>
  many<{ key: string; n: number }>(
    `SELECT COALESCE(detail->>'country', country, '??') AS key, count(*)::int AS n FROM activity_events WHERE kind = $1 AND at >= $2 GROUP BY 1 ORDER BY 2 DESC, 1 LIMIT 10`,
    [kind, start],
  );

/** Who the members are right now, and whether they come back. Not tied to a date range. */
export async function audience() {
  const LIVE = `u.status = 'active' AND u.role = 'member'`;
  const top = (expr: string) =>
    many<{ key: string; n: number }>(
      `SELECT key, count(*)::int AS n FROM (SELECT ${expr} AS key FROM users u JOIN profiles p ON p.user_id = u.id WHERE ${LIVE}) x
       WHERE key IS NOT NULL AND key <> '' GROUP BY 1 ORDER BY 2 DESC, 1 LIMIT 10`,
    );
  const [totals, ages, cities, interests, lookingFor, countries, accountTypes, cohorts] = await Promise.all([
    one<{ members: number; premium: number; emailVerified: number; ageVerified: number; setupDone: number; withPhoto: number; pushOn: number; suspended: number; banned: number }>(
      `SELECT count(*) FILTER (WHERE ${LIVE})::int AS members,
              count(*) FILTER (WHERE ${LIVE} AND u.plan <> 'free' AND (u.premium_until IS NULL OR u.premium_until > now()))::int AS premium,
              count(*) FILTER (WHERE ${LIVE} AND u.email_verified_at IS NOT NULL)::int AS "emailVerified",
              count(*) FILTER (WHERE ${LIVE} AND u.age_verified_at IS NOT NULL)::int AS "ageVerified",
              count(*) FILTER (WHERE ${LIVE} AND u.onboarded_at IS NOT NULL)::int AS "setupDone",
              count(*) FILTER (WHERE ${LIVE} AND EXISTS (SELECT 1 FROM push_subscriptions s WHERE s.user_id = u.id))::int AS "pushOn",
              count(*) FILTER (WHERE ${LIVE} AND EXISTS (SELECT 1 FROM media m WHERE m.owner_id = u.id AND m.kind = 'profile' AND m.status = 'live'))::int AS "withPhoto",
              count(*) FILTER (WHERE u.role = 'member' AND u.status = 'suspended')::int AS suspended,
              count(*) FILTER (WHERE u.role = 'member' AND u.status = 'banned')::int AS banned
       FROM users u`,
    ),
    many<{ key: string; n: number }>(
      `SELECT b.key, count(u.id)::int AS n
       FROM (VALUES (1, '18–24', 18, 24), (2, '25–34', 25, 34), (3, '35–44', 35, 44), (4, '45–54', 45, 54), (5, '55+', 55, 200)) b(ord, key, lo, hi)
       LEFT JOIN users u ON ${LIVE} AND age_years(u.dob) BETWEEN b.lo AND b.hi
       GROUP BY b.ord, b.key ORDER BY b.ord`,
    ),
    top("p.city"),
    top("unnest(p.interests)"),
    top("unnest(p.looking_for)"),
    top("u.country::text"),
    top("u.account_type"),
    // Of everyone who joined in a week, how many used the app 1, 2, 3… weeks later.
    many<{ week: string; age: number; size: number; n: number }>(
      `WITH now_week AS (SELECT date_trunc('week', now() ${LONDON})::date AS w),
            joined AS (SELECT u.id, date_trunc('week', u.created_at ${LONDON})::date AS week FROM users u, now_week
                       WHERE u.role = 'member' AND date_trunc('week', u.created_at ${LONDON})::date > now_week.w - 56),
            sizes AS (SELECT week, count(*)::int AS size FROM joined GROUP BY 1),
            seen AS (SELECT j.week, (date_trunc('week', d.day::timestamp)::date - j.week) / 7 AS age, count(DISTINCT j.id)::int AS n
                     FROM joined j JOIN user_days d ON d.user_id = j.id GROUP BY 1, 2)
       SELECT s.week::text, a.age, s.size, COALESCE(seen.n, 0) AS n
       FROM sizes s CROSS JOIN now_week CROSS JOIN LATERAL generate_series(0, (now_week.w - s.week) / 7) a(age)
       LEFT JOIN seen ON seen.week = s.week AND seen.age = a.age
       ORDER BY s.week, a.age`,
    ),
  ]);

  const weeks: { week: string; size: number; kept: number[] }[] = [];
  for (const c of cohorts) {
    if (weeks.at(-1)?.week !== c.week) weeks.push({ week: c.week, size: c.size, kept: [] });
    weeks.at(-1)!.kept.push(c.n);
  }
  return { totals: totals!, ages, cities, interests, lookingFor, countries, accountTypes, cohorts: weeks };
}
