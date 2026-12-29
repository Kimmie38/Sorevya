import type { ReactNode } from "react";
import { series, total, totalBefore, type Analytics } from "@/lib/admin/analytics";
import { ChartCard, compact, StatTile, TimeChart, timeTable, type Series } from "./charts";

export const Tiles = ({ children }: { children: ReactNode }) => <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">{children}</div>;
export const per = (a: Analytics) => (a.range.bucket === "week" ? "each week" : "each day");

/** Tile for one or more event kinds added together. */
export function KindTile({ a, label, kinds, upIsGood }: { a: Analytics; label: string; kinds: string[]; upIsGood?: boolean | null }) {
  const now = total(a, ...kinds);
  return <StatTile label={label} value={compact(now)} now={now} before={totalBefore(a, ...kinds)} upIsGood={upIsGood} trend={series(a, ...kinds)} />;
}

export function OverTime({ a, title, note, type, lines, className }: { a: Analytics; title: string; note?: string; type: "bars" | "lines"; lines: Series[]; className?: string }) {
  return (
    <ChartCard title={title} note={note} legend={lines} table={timeTable(a.buckets, a.range.bucket, lines)} className={className}>
      <TimeChart buckets={a.buckets} bucket={a.range.bucket} series={lines} type={type} label={title} />
    </ChartCard>
  );
}
