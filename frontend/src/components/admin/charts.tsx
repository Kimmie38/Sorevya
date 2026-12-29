"use client";

import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent, type ReactNode } from "react";

/**
 * Charts for the admin console: plain SVG and HTML, no chart library.
 *
 * Colours come from the brand (gold, royal purple, ember, plus a violet and a teal), with gold darkened a little so five series
 * stay easy to tell apart, including for colour-blind readers, on the plum background. Keep the order: neighbours in it
 * were checked against each other. A series keeps its colour wherever it appears.
 */
export const COLOR = { gold: "#c98f04", royal: "#c026d3", ember: "#e46c0c", violet: "#8f7cf0", teal: "#16a37f" } as const;
/** More than five things belong in a BarList, not in more colours. */
/** Low → high, one hue */
const RAMP = ["#6c1a86", "#8a27a6", "#a93cc4", "#c65cdb", "#e07af0"] as const;
const SURFACE = "#110418";
const GRID = "rgb(255 255 255 / 0.07)";
const AXIS = "rgb(255 255 255 / 0.18)";

export const num = (n: number) => n.toLocaleString("en-GB");
export const compact = (n: number) => (n < 10_000 ? num(n) : new Intl.NumberFormat("en-GB", { notation: "compact", maximumFractionDigits: 1 }).format(n));
/** Pence as pounds: £8.50, £1,240 */
export const pounds = (pence: number) => `£${(pence / 100).toLocaleString("en-GB", pence % 100 && pence < 100_000 ? { minimumFractionDigits: 2 } : { maximumFractionDigits: 0 })}`;
export const pct = (n: number | null) => (n === null ? "–" : `${n > 0 && n < 1 ? "<1" : Math.round(n)}%`);

const day = (isoDay: string, long = false) =>
  new Date(`${isoDay}T00:00:00Z`).toLocaleDateString("en-GB", { timeZone: "UTC", day: "numeric", month: "short", ...(long ? { weekday: "short" } : {}) });
export const bucketLabel = (isoDay: string, bucket: "day" | "week") => (bucket === "week" ? `Week of ${day(isoDay)}` : day(isoDay, true));

function useWidth<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const [width, setWidth] = useState(0);
  useEffect(() => {
    if (!ref.current) return;
    const ro = new ResizeObserver(([e]) => setWidth(Math.floor(e.contentRect.width)));
    ro.observe(ref.current);
    return () => ro.disconnect();
  }, []);
  return [ref, width] as const;
}

/** Round axis numbers: 0 / 20 / 40, never 0 / 17 / 34. */
function ticks(max: number) {
  const top = Math.max(max, 4);
  const raw = top / 4;
  const mag = 10 ** Math.floor(Math.log10(raw));
  const step = Math.max(1, [1, 2, 5, 10].map((m) => m * mag).find((s) => s >= raw)!);
  const out = [0];
  while (out[out.length - 1] < top) out.push(out[out.length - 1] + step);
  return out;
}

// ------------------------------------------------------------------ card
export type Table = { head: string[]; rows: (string | number)[][] };

/** Chart frame: title, one-line explanation, legend, and a switch to see the same numbers as a table. */
export function ChartCard({ title, note, legend, table, children, className = "" }: { title: string; note?: string; legend?: { label: string; color: string }[]; table?: Table; children: ReactNode; className?: string }) {
  const [asTable, setAsTable] = useState(false);
  return (
    <section className={`min-w-0 rounded-[1.75rem] border border-white/[0.07] bg-plum-900/70 p-5 ${className}`}>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="font-bold text-cream-50">{title}</h3>
          {note && <p className="mt-0.5 text-xs text-cream-500">{note}</p>}
        </div>
        {table && (
          <button type="button" onClick={() => setAsTable((t) => !t)} className="shrink-0 rounded-full border border-white/10 px-3 py-1 text-[11px] font-semibold text-cream-300 hover:text-cream-50">
            {asTable ? "Chart" : "Table"}
          </button>
        )}
      </div>
      {legend && legend.length > 1 && !asTable && (
        <ul className="mt-3 flex flex-wrap gap-x-4 gap-y-1.5">
          {legend.map((l) => (
            <li key={l.label} className="flex items-center gap-1.5 text-xs text-cream-300">
              <span className="h-2.5 w-2.5 rounded-[3px]" style={{ background: l.color }} /> {l.label}
            </li>
          ))}
        </ul>
      )}
      <div className="mt-4">{asTable && table ? <DataTable {...table} /> : children}</div>
    </section>
  );
}

function DataTable({ head, rows }: Table) {
  return (
    <div className="max-h-72 overflow-auto rounded-2xl border border-white/[0.06]">
      <table className="w-full text-left text-xs">
        <thead className="sticky top-0 bg-plum-850 text-cream-300">
          <tr>
            {head.map((h, i) => (
              <th key={h} scope="col" className={`whitespace-nowrap px-3 py-2 font-semibold ${i ? "text-right" : ""}`}>
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-white/[0.05] text-cream-100">
          {rows.map((r, i) => (
            <tr key={i}>
              {r.map((c, j) =>
                j === 0 ? (
                  <th key={j} scope="row" className="whitespace-nowrap px-3 py-1.5 font-medium">
                    {c}
                  </th>
                ) : (
                  <td key={j} className="px-3 py-1.5 text-right tabular-nums">
                    {typeof c === "number" ? num(c) : c}
                  </td>
                ),
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

const NoData = ({ children = "Nothing recorded in this period yet." }: { children?: ReactNode }) => (
  <p className="flex h-40 items-center justify-center rounded-2xl border border-dashed border-white/10 px-6 text-center text-sm text-cream-500">{children}</p>
);

// ------------------------------------------------------------------ over time
export type Series = { label: string; color: string; values: number[] };

const H = 200;
const PAD = { top: 10, right: 8, bottom: 24, left: 40 };

/** Bars (stacked when there are several series) or lines over time, with a readout that follows the pointer or arrow keys. */
export function TimeChart({ buckets, bucket, series, type, label, money = false }: { buckets: string[]; bucket: "day" | "week"; series: Series[]; type: "bars" | "lines"; label: string; money?: boolean }) {
  const [ref, width] = useWidth<HTMLDivElement>();
  const [at, setAt] = useState<number | null>(null);
  const n = buckets.length;
  const sums = buckets.map((_, i) => series.reduce((s, x) => s + x.values[i], 0));
  if (!sums.some(Boolean)) return <NoData />;

  const max = type === "bars" ? Math.max(...sums) : Math.max(...series.flatMap((s) => s.values));
  const yTicks = ticks(money ? max / 100 : max).map((t) => (money ? t * 100 : t));
  const top = yTicks[yTicks.length - 1];
  const plotW = Math.max(0, width - PAD.left - PAD.right);
  const plotH = H - PAD.top - PAD.bottom;
  const band = plotW / n;
  const x = (i: number) => PAD.left + band * (i + 0.5);
  const y = (v: number) => PAD.top + plotH - (v / top) * plotH;
  const barW = Math.max(1, Math.min(24, band - Math.max(1, Math.min(6, band * 0.3))));

  // As many dates along the bottom as fit, always including the latest one.
  const every = Math.max(1, Math.ceil(n / Math.max(2, Math.floor(plotW / 64))));
  const i = at === null ? null : Math.min(at, n - 1);

  const move = (e: PointerEvent<SVGSVGElement>) => {
    const px = e.clientX - e.currentTarget.getBoundingClientRect().left - PAD.left;
    setAt(Math.max(0, Math.min(n - 1, Math.floor(px / band))));
  };
  const key = (e: KeyboardEvent) => {
    const to = { ArrowLeft: (i ?? n) - 1, ArrowRight: (i ?? -1) + 1, Home: 0, End: n - 1 }[e.key];
    if (e.key === "Escape") setAt(null);
    if (to === undefined) return;
    e.preventDefault();
    setAt(Math.max(0, Math.min(n - 1, to)));
  };

  return (
    <div ref={ref} className="relative" style={{ height: H }}>
      {width > 0 && (
        <svg
          width={width}
          height={H}
          role="img"
          aria-label={`${label}. Use the arrow keys to read each ${bucket}, or switch to the table.`}
          tabIndex={0}
          className="block touch-pan-y"
          onPointerMove={move}
          onPointerDown={move}
          onPointerLeave={(e) => e.pointerType === "mouse" && setAt(null)}
          onKeyDown={key}
          onBlur={() => setAt(null)}
        >
          {yTicks.map((t) => (
            <g key={t}>
              <line x1={PAD.left} x2={width - PAD.right} y1={y(t)} y2={y(t)} stroke={t === 0 ? AXIS : GRID} />
              <text x={PAD.left - 8} y={y(t) + 3.5} textAnchor="end" className="fill-cream-500 text-[10px] tabular-nums">
                {money ? `£${compact(t / 100)}` : compact(t)}
              </text>
            </g>
          ))}
          {buckets.map((b, k) =>
            (n - 1 - k) % every === 0 ? (
              <text key={b} x={Math.min(x(k), width - PAD.right - 16)} y={H - 6} textAnchor="middle" className="fill-cream-500 text-[10px]">
                {day(b)}
              </text>
            ) : null,
          )}
          {i !== null && type === "lines" && <line x1={x(i)} x2={x(i)} y1={PAD.top} y2={PAD.top + plotH} stroke="rgb(255 255 255 / 0.3)" />}

          {type === "bars"
            ? buckets.map((b, k) => {
                let base = 0;
                const last = series.reduce((l, s, j) => (s.values[k] > 0 ? j : l), -1);
                return (
                  <g key={b} opacity={i === null || i === k ? 1 : 0.45}>
                    {series.map((s, j) => {
                      const v = s.values[k];
                      if (!v) return null;
                      const y0 = y(base);
                      base += v;
                      const gap = j === last || barW < 4 ? 0 : 2; // sliver of background between stacked parts (just noise on very thin bars)
                      const h = Math.max(1, y0 - y(base) - gap);
                      const r = j === last ? Math.min(4, h, barW / 2) : 0;
                      const left = x(k) - barW / 2;
                      return <path key={s.label} fill={s.color} d={`M${left},${y0} v${-(h - r)} q0,${-r} ${r},${-r} h${barW - 2 * r} q${r},0 ${r},${r} v${h - r} z`} />;
                    })}
                  </g>
                );
              })
            : series.map((s) => {
                const line = s.values.map((v, k) => `${k ? "L" : "M"}${x(k)},${y(v)}`).join("");
                return (
                  <g key={s.label}>
                    {series.length === 1 && <path d={`${line}L${x(n - 1)},${y(0)}L${x(0)},${y(0)}Z`} fill={s.color} opacity={0.12} />}
                    <path d={line} fill="none" stroke={s.color} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
                    <circle cx={x(i ?? n - 1)} cy={y(s.values[i ?? n - 1])} r={4.5} fill={s.color} stroke={SURFACE} strokeWidth={2} />
                  </g>
                );
              })}
        </svg>
      )}
      {i !== null && width > 0 && (
        <Tip x={x(i)} width={width}>
          <p className="text-cream-500">
            {bucketLabel(buckets[i], bucket)}
            {i === n - 1 && " (so far)"}
          </p>
          {series.map((s) => (
            <p key={s.label} className="mt-1 flex items-center gap-2 whitespace-nowrap">
              <span className="h-0.5 w-3 rounded-full" style={{ background: s.color }} />
              <b className="tabular-nums text-cream-50">{money ? pounds(s.values[i]) : num(s.values[i])}</b>
              <span className="text-cream-300">{s.label}</span>
            </p>
          ))}
        </Tip>
      )}
    </div>
  );
}

/** Floating readout. Sits beside the point and flips sides near the edge. */
function Tip({ x, width, top = 4, children }: { x: number; width: number; top?: number; children: ReactNode }) {
  const right = x > width / 2;
  return (
    <div
      aria-live="polite"
      className="pointer-events-none absolute z-10 rounded-2xl border border-white/10 bg-plum-850/95 px-3 py-2 text-xs shadow-xl"
      style={{ top, ...(right ? { right: width - x + 12 } : { left: x + 12 }) }}
    >
      {children}
    </div>
  );
}

/** The numbers behind a TimeChart. Newest first, because that's what people look for. */
export const timeTable = (buckets: string[], bucket: "day" | "week", series: Series[], money = false): Table => ({
  head: [bucket === "week" ? "Week" : "Day", ...series.map((s) => s.label)],
  rows: buckets.map((b, i) => [bucketLabel(b, bucket), ...series.map((s) => (money ? pounds(s.values[i]) : s.values[i]))]).reverse(),
});

// ------------------------------------------------------------------ headline numbers
export function StatTile({ label, value, before, now, upIsGood = true, trend, onClick }: { label: string; value: string; now?: number; before?: number | null; upIsGood?: boolean | null; trend?: number[]; onClick?: () => void }) {
  // Tiny starting numbers give silly percentages (1 → 4 is "up 300%"), so those show no change.
  const change = now === undefined || before == null || before < 5 ? null : Math.round(((now - before) / before) * 100);
  const good = change === null || change === 0 || upIsGood === null ? null : change > 0 === upIsGood;
  const Tag = onClick ? "button" : "div";
  return (
    <Tag {...(onClick ? { type: "button" as const, onClick } : {})} className={`flex min-w-0 flex-col rounded-3xl border border-white/[0.07] bg-plum-900/70 p-4 text-left ${onClick ? "transition-colors hover:border-gold-300/40" : ""}`}>
      <p className="text-xs text-cream-300">{label}</p>
      <p className="mt-1 text-2xl font-bold text-cream-50 sm:text-[1.7rem]">{value}</p>
      <p className={`mt-0.5 text-[11px] font-semibold ${good === null ? "text-cream-500" : good ? "text-gold-200" : "text-heart-400"}`}>
        {change === null ? <span className="font-normal">{before === null ? "No earlier period yet" : "\u00a0"}</span> : change === 0 ? "No change" : <>{`${change > 0 ? "▲" : "▼"} ${Math.abs(change)}%`}<span className="sr-only sm:not-sr-only"> on the period before</span></>}
      </p>
      {trend && <Sparkline values={trend} />}
    </Tag>
  );
}

function Sparkline({ values }: { values: number[] }) {
  // Long ranges are averaged down so the little line stays readable.
  const size = Math.ceil(values.length / 24);
  const v = size === 1 ? values : Array.from({ length: Math.ceil(values.length / size) }, (_, i) => values.slice(i * size, (i + 1) * size)).map((c) => c.reduce((a, b) => a + b, 0) / c.length);
  const max = Math.max(...v, 1);
  const d = v.map((n, i) => `${i ? "L" : "M"}${(i / Math.max(1, v.length - 1)) * 100},${27 - (n / max) * 25}`).join("");
  return (
    <svg viewBox="0 0 100 28" preserveAspectRatio="none" className="mt-auto h-8 w-full pt-1" aria-hidden="true">
      <path d={d} fill="none" stroke={COLOR.gold} strokeWidth={1.75} strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
    </svg>
  );
}

// ------------------------------------------------------------------ comparing things
/** Ranked bars. Every bar carries its own number, so there's nothing to hover for. */
export function BarList({ items, color = COLOR.gold, empty, format = num }: { items: { label: string; n: number; note?: string }[]; color?: string; empty?: string; format?: (n: number) => string }) {
  if (!items.some((i) => i.n > 0)) return <NoData>{empty}</NoData>;
  const max = Math.max(...items.map((i) => i.n));
  return (
    <ul className="space-y-3">
      {items.map((i) => (
        <li key={i.label} className="text-sm">
          <div className="flex items-baseline justify-between gap-3">
            <span className="min-w-0 truncate text-cream-100">{i.label}</span>
            <span className="shrink-0 tabular-nums font-semibold text-cream-50">
              {i.note && <span className="mr-2 text-xs font-normal text-cream-500">{i.note}</span>}
              {format(i.n)}
            </span>
          </div>
          <div className="mt-1 h-2">
            {i.n > 0 && <div className="h-full min-w-1 rounded-r-[4px]" style={{ width: `${(i.n / max) * 100}%`, background: color }} />}
          </div>
        </li>
      ))}
    </ul>
  );
}

/** Shares of a whole, one per row: "Age-verified 88%". */
export function Meters({ items }: { items: { label: string; n: number; of: number; note?: string }[] }) {
  return (
    <ul className="space-y-4">
      {items.map((i) => {
        const p = i.of > 0 ? (i.n / i.of) * 100 : null;
        return (
          <li key={i.label} className="text-sm">
            <div className="flex items-baseline justify-between gap-3">
              <span className="text-cream-100">{i.label}</span>
              <span className="font-semibold tabular-nums text-cream-50">{pct(p)}</span>
            </div>
            <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-gold-300/15">
              <div className="h-full rounded-full" style={{ width: `${p ?? 0}%`, background: COLOR.gold }} />
            </div>
            <p className="mt-1 text-xs text-cream-500">{i.note ?? `${num(i.n)} of ${num(i.of)}`}</p>
          </li>
        );
      })}
    </ul>
  );
}

/** Steps people go through in order, with how many are lost at each. */
export function Funnel({ steps }: { steps: { label: string; n: number }[] }) {
  const first = steps[0].n;
  if (!first) return <NoData>Nobody joined in this period.</NoData>;
  const lost = steps.map((s, i) => (i ? steps[i - 1].n - s.n : 0));
  const worst = lost.indexOf(Math.max(...lost));
  return (
    <ol className="space-y-3">
      {steps.map((s, i) => (
        <li key={s.label} className="text-sm">
          <div className="flex items-baseline justify-between gap-3">
            <span className="text-cream-100">{s.label}</span>
            <span className="tabular-nums text-cream-300">
              <b className="text-cream-50">{num(s.n)}</b> · {pct((s.n / first) * 100)}
            </span>
          </div>
          <div className="mt-1 h-3">{s.n > 0 && <div className="h-full min-w-1 rounded-r-[4px]" style={{ width: `${(s.n / first) * 100}%`, background: COLOR.gold }} />}</div>
          {lost[i] > 0 && (
            <p className={`mt-1 text-xs ${i === worst ? "font-semibold text-gold-200" : "text-cream-500"}`}>
              {i === worst ? "Biggest drop: " : ""}
              {num(lost[i])} stopped before this step
            </p>
          )}
        </li>
      ))}
    </ol>
  );
}

// ------------------------------------------------------------------ grids
const DOW = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const hh = (h: number) => `${String(h).padStart(2, "0")}:00`;
const shade = (n: number, max: number) => (n <= 0 ? "rgb(255 255 255 / 0.04)" : RAMP[Math.min(RAMP.length - 1, Math.floor((n / max) * RAMP.length))]);

/** Day of the week × hour of the day. */
export function HourMap({ hours }: { hours: { dow: number; hour: number; n: number }[] }) {
  const [ref, width] = useWidth<HTMLDivElement>();
  const [at, setAt] = useState<{ d: number; h: number } | null>(null);
  if (!hours.length) return <NoData />;
  const grid = DOW.map((_, d) => Array.from({ length: 24 }, (_, h) => hours.find((x) => x.dow === d + 1 && x.hour === h)?.n ?? 0));
  const max = Math.max(...grid.flat());
  const LEFT = 32;
  const cell = Math.max(0, (width - LEFT) / 24);
  const ROW = 22;

  const key = (e: KeyboardEvent) => {
    const { d, h } = at ?? { d: 0, h: 0 };
    const to = { ArrowLeft: { d, h: h - 1 }, ArrowRight: { d, h: h + 1 }, ArrowUp: { d: d - 1, h }, ArrowDown: { d: d + 1, h } }[e.key];
    if (e.key === "Escape") setAt(null);
    if (!to) return;
    e.preventDefault();
    if (to.d >= 0 && to.d < 7 && to.h >= 0 && to.h < 24) setAt(to);
  };

  return (
    <div>
      <div ref={ref} className="relative" role="img" aria-label="When members are active, by day and hour. Use the arrow keys to read each hour, or switch to the table." tabIndex={0} onKeyDown={key} onBlur={() => setAt(null)} onPointerLeave={() => setAt(null)}>
        {grid.map((row, d) => (
          <div key={d} className="flex items-center" style={{ height: ROW }}>
            <span className="shrink-0 text-[10px] text-cream-500" style={{ width: LEFT }}>
              {DOW[d]}
            </span>
            {row.map((n, h) => (
              <span key={h} className="h-full p-px" style={{ width: cell }} onPointerEnter={() => setAt({ d, h })} onPointerDown={() => setAt({ d, h })}>
                <span className={`block h-full rounded-[3px] ${at?.d === d && at.h === h ? "outline outline-2 outline-cream-50" : ""}`} style={{ background: shade(n, max) }} />
              </span>
            ))}
          </div>
        ))}
        <div className="flex pt-1" style={{ paddingLeft: LEFT }}>
          {[0, 6, 12, 18].map((h) => (
            <span key={h} className="text-[10px] text-cream-500" style={{ width: cell * 6 }}>
              {hh(h)}
            </span>
          ))}
        </div>
        {at && (
          <Tip x={LEFT + cell * (at.h + 0.5)} width={width} top={at.d < 4 ? at.d * ROW + ROW + 4 : at.d * ROW - 52}>
            <p className="whitespace-nowrap text-cream-500">
              {DOW[at.d]} {hh(at.h)}–{hh((at.h + 1) % 24)}
            </p>
            <p className="mt-0.5 whitespace-nowrap text-cream-300">
              <b className="text-cream-50">{num(grid[at.d][at.h])}</b> actions
            </p>
          </Tip>
        )}
      </div>
      <p className="mt-3 flex items-center gap-1.5 text-[11px] text-cream-500">
        Quiet
        {RAMP.map((c) => (
          <span key={c} className="h-2.5 w-4 rounded-[3px]" style={{ background: c }} />
        ))}
        Busy
      </p>
    </div>
  );
}

export const hourTable = (hours: { dow: number; hour: number; n: number }[]): Table => ({
  head: ["Hour", ...DOW],
  rows: Array.from({ length: 24 }, (_, h) => [hh(h), ...DOW.map((_, d) => hours.find((x) => x.dow === d + 1 && x.hour === h)?.n ?? 0)]),
});

/** Of everyone who joined in a week, the share who came back each week after. */
export function Cohorts({ cohorts }: { cohorts: { week: string; size: number; kept: number[] }[] }) {
  const rows = cohorts.filter((c) => c.size > 0);
  const weeks = Math.max(0, ...rows.map((c) => c.kept.length - 1));
  if (!weeks) return <NoData>This fills in once members have been around for more than a week.</NoData>;
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[34rem] border-separate border-spacing-0.5 text-xs">
        <thead className="text-cream-500">
          <tr>
            <th scope="col" className="pb-1 text-left font-medium">Joined in the week of</th>
            <th scope="col" className="px-2 pb-1 text-right font-medium">Members</th>
            {Array.from({ length: weeks }, (_, i) => (
              <th key={i} scope="col" className="pb-1 text-center font-medium">
                {i + 1} wk
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((c) => (
            <tr key={c.week}>
              <th scope="row" className="whitespace-nowrap text-left font-medium text-cream-100">{day(c.week)}</th>
              <td className="px-2 text-right tabular-nums text-cream-300">{num(c.size)}</td>
              {Array.from({ length: weeks }, (_, i) => {
                const n = c.kept[i + 1];
                if (n === undefined) return <td key={i} />;
                const p = (n / c.size) * 100;
                const step = Math.min(RAMP.length - 1, Math.floor(p / 20));
                const unfinished = i + 1 === c.kept.length - 1;
                return (
                  <td key={i} title={`${num(n)} of ${num(c.size)}${unfinished ? ", week not finished" : ""}`} className="h-8 rounded-md text-center font-semibold tabular-nums" style={{ background: n ? RAMP[step] : "rgb(255 255 255 / 0.04)", color: n && step >= 3 ? "#0b0310" : "#fffdf8" }}>
                    {pct(p)}
                    {unfinished && "*"}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
      <p className="mt-2 text-[11px] text-cream-500">* This week isn&apos;t finished, so the number can still go up.</p>
    </div>
  );
}
