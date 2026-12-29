/** Turns the numbers into a few plain sentences: what changed, where people drop off, when they're around. */
import { total, totalBefore, type Analytics } from "./analytics";
import { countryName } from "./events";

export type Insight = { id: string; tone: "good" | "alert" | "info"; title: string; body: string; view: "growth" | "engagement" | "community" | "safety" };

const DAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
const num = (n: number) => n.toLocaleString("en-GB");
const times = (n: number) => (n === 1 ? "once" : `${num(n)} times`);
export const hourLabel = (h: number) => (h === 0 ? "midnight" : h === 12 ? "noon" : h < 12 ? `${h}am` : `${h - 12}pm`);

/** Percent change, or null when the numbers are too small for one to mean anything. */
const change = (now: number, before: number | null, min = 10) => (before === null || before < min ? null : Math.round(((now - before) / before) * 100));

const STEPS = [
  ["email", "confirming their email"],
  ["age", "the age check"],
  ["liked", "liking someone for the first time"],
  ["matched", "getting a first match"],
  ["messaged", "sending a first message"],
] as const;

export function insights(a: Analytics): Insight[] {
  const out: Insight[] = [];
  const period = a.range.days === 365 ? "12 months" : `${a.range.days} days`;

  if (a.reports.urgentOpen)
    out.push({ id: "urgent", tone: "alert", view: "safety", title: a.reports.urgentOpen === 1 ? "1 urgent report is waiting" : `${num(a.reports.urgentOpen)} urgent reports are waiting`, body: "Image abuse and under-18 reports should be handled first." });

  const failed = total(a, "security.login_failed");
  const failedChange = change(failed, totalBefore(a, "security.login_failed"), 20);
  if (failedChange !== null && failedChange >= 50)
    out.push({ id: "logins", tone: "alert", view: "safety", title: `Failed sign-ins are up ${failedChange}%`, body: `${num(failed)} in the last ${period}. A sudden jump can mean someone is guessing passwords.` });

  const disputes = total(a, "payments.disputed");
  if (disputes) out.push({ id: "disputes", tone: "alert", view: "safety", title: disputes === 1 ? "1 payment was disputed" : `${num(disputes)} payments were disputed`, body: `In the last ${period}. A chargeback pauses that member's payments until you've looked at the fraud flag.` });

  const ai = total(a, "safety.ai_blocked");
  const aiChange = change(ai, totalBefore(a, "safety.ai_blocked"));
  if (aiChange !== null && aiChange >= 50) out.push({ id: "blocked", tone: "alert", view: "safety", title: `Posts blocked by the AI are up ${aiChange}%`, body: `${num(ai)} in the last ${period}. Check where they come from in case it's one group of accounts.` });

  const joined = total(a, "account.joined");
  const before = totalBefore(a, "account.joined");
  const joinedChange = change(joined, before);
  if (joinedChange !== null && Math.abs(joinedChange) >= 5)
    out.push({ id: "joined", tone: joinedChange > 0 ? "good" : "alert", view: "growth", title: `New members are ${joinedChange > 0 ? "up" : "down"} ${Math.abs(joinedChange)}%`, body: `${num(joined)} joined in the last ${period}, compared with ${num(before!)} in the ${period} before.` });

  if (a.funnel.joined >= 20) {
    let prev = a.funnel.joined;
    let worst = { lost: 0, of: 0, name: "" };
    for (const [key, name] of STEPS) {
      if (prev - a.funnel[key] > worst.lost) worst = { lost: prev - a.funnel[key], of: prev, name };
      prev = a.funnel[key];
    }
    if (worst.lost) out.push({ id: "funnel", tone: "info", view: "growth", title: `Biggest drop-off: ${worst.name}`, body: `${num(worst.lost)} of the ${num(worst.of)} who got that far haven't done it yet.` });
  }

  const events = a.hours.reduce((s, h) => s + h.n, 0);
  if (events >= 100) {
    const peak = a.hours.reduce((m, h) => (h.n > m.n ? h : m));
    out.push({ id: "peak", tone: "info", view: "engagement", title: `Busiest time: ${DAYS[peak.dow - 1]} around ${hourLabel(peak.hour)}`, body: "UK time. A good moment for announcements, and a bad one for maintenance." });
  }

  const limit = total(a, "ai.limit_reached", "matching.search_limit");
  if (limit >= 5) out.push({ id: "ai", tone: "good", view: "engagement", title: `Free members hit a daily limit ${times(limit)}`, body: `${times(total(a, "matching.search_limit"))} for searches, ${times(total(a, "ai.limit_reached"))} for the AI. They're the likeliest to want Premium.` });

  const paid = total(a, "hosts.paid_message");
  const paidChange = change(paid, totalBefore(a, "hosts.paid_message"));
  if (paidChange !== null && paidChange <= -20) out.push({ id: "paid", tone: "alert", view: "community", title: `Paid messages are down ${-paidChange}%`, body: `${num(paid)} in the last ${period}. Fewer hosts online is a common reason.` });

  const top = a.blockedByCountry.find((c) => c.key !== "??");
  if (top && top.n >= 5) out.push({ id: "geo", tone: "info", view: "safety", title: `Most blocked visits come from ${countryName(top.key)}`, body: `${num(top.n)} in the last ${period}. Worth knowing when you choose the next country to open.` });

  // Problems first; the rest stay in the order above.
  return out.sort((x, y) => Number(y.tone === "alert") - Number(x.tone === "alert")).slice(0, 4);
}
