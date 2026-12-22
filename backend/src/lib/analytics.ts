import { many, one } from "../db.js";
import type { Kind } from "./activity.js";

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

/**
 * Everything the Analytics tab shows for a date range. Totals only: nothing here identifies a member.
 * Staff are left out: these numbers are about members.
 */
export async function analytics(days: Range) {
  const bucket = days > 90 ? "week" : "day";
  const span = await one<{ from: string; to: string; start: Date; prevStart: Date; prevEnd: Date; since: Date | null }>(
    `WITH d AS (SELECT (now() ${LONDON})::date AS today),
          f AS (SELECT today, CASE WHEN $2 = 'week' THEN date_trunc('week', today - $1::int + 7)::date ELSE today - $1::int + 1 END AS first FROM d),
          s AS (SELECT today, first, first::timestamp ${LONDON} AS start FROM f)
     SELECT first::text AS from, today::text AS to, start,
            start - (now() - start) AS "prevStart", start AS "prevEnd",
            (SELECT min(at) FROM activity_events) AS since
     FROM s`,
    [days, bucket],
  );
  const { from, to, start, prevStart, prevEnd, since } = span!;
  const buckets = bucketStarts(from, to, bucket);
  const B = (expr: string) => `date_trunc('${bucket}', ${expr})::date::text`;

  const [counts, series, active, activeSeries, hours, funnel, joinedBy, blockedBy, reasons, reportStats, outcomes] = await Promise.all([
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
       FROM activity_events WHERE at >= $1 AND area NOT IN ('security', 'system') GROUP BY 1, 2`,
      [start],
    ),
    // Each step only counts people who did every step before it.
    one<Record<"joined" | "email" | "age" | "liked" | "matched" | "messaged", number>>(
      `WITH u AS (
         SELECT u.id, u.email_verified_at IS NOT NULL AS email, u.age_verified_at IS NOT NULL AS age,
                EXISTS (SELECT 1 FROM activity_events e WHERE e.user_id = u.id AND e.kind = 'matching.like') AS liked,
                EXISTS (SELECT 1 FROM matches m WHERE m.user_a = u.id OR m.user_b = u.id) AS matched,
                EXISTS (SELECT 1 FROM activity_events e WHERE e.user_id = u.id AND e.kind = 'messages.sent') AS messaged
         FROM users u WHERE u.created_at >= $1 AND u.role = 'member')
       SELECT count(*)::int AS joined,
              count(*) FILTER (WHERE email)::int AS email,
              count(*) FILTER (WHERE email AND age)::int AS age,
              count(*) FILTER (WHERE email AND age AND liked)::int AS liked,
              count(*) FILTER (WHERE email AND age AND liked AND matched)::int AS matched,
              count(*) FILTER (WHERE email AND age AND liked AND matched AND messaged)::int AS messaged
       FROM u`,
      [start],
    ),
    byCountry("account.joined", start),
    byCountry("security.region_blocked", start),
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

  // Only compare with the previous period if we were already recording for all of it.
  const comparable = !!since && since <= prevStart && prevStart < prevEnd;
  const totals: Record<string, { now: number; before: number | null }> = {
    active: { now: active!.now, before: comparable ? active!.before : null },
  };
  for (const c of counts) totals[c.kind] = { now: c.now, before: comparable ? c.before : null };

  return {
    range: { days, from, to, bucket },
    buckets,
    totals,
    series: { ...toSeries(buckets, series), ...toSeries(buckets, activeSeries) },
    hours,
    funnel: funnel!,
    joinedByCountry: joinedBy,
    blockedByCountry: blockedBy,
    reports: { ...reportStats!, reasons, outcomes },
  };
}

const byCountry = (kind: Kind, start: Date) =>
  many<{ key: string; n: number }>(
    `SELECT COALESCE(country, '??') AS key, count(*)::int AS n FROM activity_events WHERE kind = $1 AND at >= $2 GROUP BY 1 ORDER BY 2 DESC, 1 LIMIT 10`,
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
  const [totals, ages, cities, interests, lookingFor, cohorts] = await Promise.all([
    one<{ members: number; premium: number; emailVerified: number; ageVerified: number; withPhoto: number; suspended: number; banned: number }>(
      `SELECT count(*) FILTER (WHERE ${LIVE})::int AS members,
              count(*) FILTER (WHERE ${LIVE} AND u.plan = 'premium')::int AS premium,
              count(*) FILTER (WHERE ${LIVE} AND u.email_verified_at IS NOT NULL)::int AS "emailVerified",
              count(*) FILTER (WHERE ${LIVE} AND u.age_verified_at IS NOT NULL)::int AS "ageVerified",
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
  return { totals: totals!, ages, cities, interests, lookingFor, cohorts: weeks };
}
