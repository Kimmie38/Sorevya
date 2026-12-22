"use client";

import Link from "next/link";
import { useCallback, useEffect, useState, type ReactNode } from "react";
import { DEMO, timeAgo } from "@/lib/api/client";
import * as A from "@/lib/admin/api";
import { useSession } from "@/lib/auth/useSession";
import { AlertTriangle, ArrowLeft, BadgeCheck, Ban, Check, Flag, Globe, IdCard, RefreshCw, ShieldCheck, Users, X } from "../icons";
import { Modal } from "../ui/Modal";
import { useToast } from "../ui/Toast";

type Tab = "overview" | "reports" | "age" | "members" | "countries" | "activity";

const TABS: { id: Tab; label: string; admin?: boolean }[] = [
  { id: "overview", label: "Overview" },
  { id: "reports", label: "Reports" },
  { id: "age", label: "Age checks" },
  { id: "members", label: "Members" },
  { id: "countries", label: "Countries", admin: true },
  { id: "activity", label: "Activity log", admin: true },
];

const REASONS: Record<string, string> = {
  fake: "Fake profile or scam",
  under_18: "Under 18",
  harassment: "Harassment or hate",
  explicit_public: "Explicit image on public profile",
  image_abuse: "Shared my image without consent",
  spam: "Spam or selling",
  other: "Something else",
};

const CHECK_REASONS: Record<string, string> = {
  face_mismatch: "Face doesn't clearly match the ID photo",
  face_no_face_on_document: "No face found on the ID",
  face_no_face_in_selfie: "No face in the live frames",
  dob_mismatch: "Date of birth on ID ≠ date given at sign-up",
  document_checks_failed: "ID code / licence number checks failed",
  engine_unavailable: "Face matching was offline",
};

/** Safety & admin console (moderators: reports, age checks, members; admins: also countries + activity). */
export function AdminConsole() {
  const session = useSession();
  const [tab, setTab] = useState<Tab>("overview");
  const role = session?.role ?? (DEMO ? "admin" : "member");

  if (session === undefined) return null;
  if (role !== "admin" && role !== "moderator") {
    return (
      <div className="mx-auto max-w-md py-20 text-center">
        <ShieldCheck size={40} className="mx-auto text-gold-300" />
        <h1 className="mt-4 font-display text-2xl font-semibold text-cream-50">Staff only</h1>
        <p className="mt-2 text-sm text-cream-300">This area is for the Sorevya safety team.</p>
        <Link href="/app" className="mt-6 inline-block text-sm font-semibold text-gold-300">
          Back to Sorevya
        </Link>
      </div>
    );
  }
  const tabs = TABS.filter((t) => !t.admin || role === "admin");

  return (
    <div className="mx-auto max-w-6xl">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <Link href="/app" className="inline-flex items-center gap-1.5 text-xs font-semibold text-cream-500 hover:text-gold-200">
            <ArrowLeft size={14} /> Back to app
          </Link>
          <h1 className="mt-2 flex items-center gap-2 font-display text-2xl font-semibold text-cream-50 sm:text-3xl">
            <ShieldCheck size={26} className="text-gold-300" /> Safety console
          </h1>
        </div>
        {DEMO && <span className="rounded-full border border-royal-300/40 bg-royal-500/15 px-3 py-1 text-xs font-semibold text-royal-200">Demo data</span>}
      </div>

      <div className="-mx-4 mt-5 flex gap-1.5 overflow-x-auto px-4 pb-1 [scrollbar-width:none] sm:mx-0 sm:px-0" role="tablist">
        {tabs.map((t) => (
          <button
            key={t.id}
            type="button"
            role="tab"
            aria-selected={tab === t.id}
            onClick={() => setTab(t.id)}
            className={`h-10 shrink-0 rounded-full px-4 text-sm font-semibold transition-all ${tab === t.id ? "bg-gradient-gold text-plum-950" : "border border-white/10 text-cream-300 hover:text-cream-50"}`}
          >
            {t.label}
          </button>
        ))}
      </div>

      <div key={tab} className="mt-6 animate-fade-up">
        {tab === "overview" && <Overview go={setTab} />}
        {tab === "reports" && <Reports isAdmin={role === "admin"} />}
        {tab === "age" && <AgeChecks />}
        {tab === "members" && <Members isAdmin={role === "admin"} />}
        {tab === "countries" && <Countries />}
        {tab === "activity" && <Activity />}
      </div>
    </div>
  );
}

// ------------------------------------------------------------------ helpers
function useLoad<T>(fn: () => Promise<T>, deps: unknown[] = []) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  const load = useCallback(() => {
    setError(null);
    fn()
      .then(setData)
      .catch((e) => setError(e instanceof Error ? e.message : "Couldn't load"));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
  useEffect(load, [load]);
  return { data, error, reload: load };
}

function Panel({ title, aside, children }: { title?: string; aside?: ReactNode; children: ReactNode }) {
  return (
    <section className="rounded-[1.75rem] border border-white/[0.07] bg-plum-900/70 p-5">
      {(title || aside) && (
        <div className="mb-4 flex items-center justify-between gap-3">
          {title && <h2 className="font-bold text-cream-50">{title}</h2>}
          {aside}
        </div>
      )}
      {children}
    </section>
  );
}

function Loading({ error, onRetry }: { error: string | null; onRetry: () => void }) {
  if (error)
    return (
      <div className="rounded-2xl border border-heart-400/30 bg-heart-500/10 p-4 text-sm text-heart-400">
        {error}{" "}
        <button type="button" onClick={onRetry} className="font-semibold underline">
          Try again
        </button>
      </div>
    );
  return (
    <div className="space-y-3">
      {[0, 1, 2].map((i) => (
        <div key={i} className="h-20 animate-pulse rounded-2xl bg-white/[0.04]" />
      ))}
    </div>
  );
}

const Empty = ({ children }: { children: ReactNode }) => <p className="rounded-2xl border border-dashed border-white/10 p-8 text-center text-sm text-cream-500">{children}</p>;

// ------------------------------------------------------------------ overview
function Overview({ go }: { go: (t: Tab) => void }) {
  const { data, error, reload } = useLoad(A.getStats);
  if (!data) return <Loading error={error} onRetry={reload} />;
  const s = data.stats;
  const tiles: { label: string; value: number; tone?: "alert"; to?: Tab }[] = [
    { label: "Urgent reports", value: s.urgentReports, tone: s.urgentReports ? "alert" : undefined, to: "reports" },
    { label: "Open reports", value: s.openReports, to: "reports" },
    { label: "Age checks to review", value: s.photosToReview, to: "age" },
    { label: "Active members", value: s.members, to: "members" },
    { label: "Age-verified", value: s.verified },
    { label: "Joined this week", value: s.newThisWeek },
    { label: "Active today", value: s.activeToday },
    { label: "Matches this week", value: s.matchesThisWeek },
    { label: "Moments today", value: s.momentsToday },
  ];
  const max = Math.max(1, ...data.signupsByCountry.map((c) => c.n));
  return (
    <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_20rem]">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        {tiles.map((t) => (
          <button
            key={t.label}
            type="button"
            disabled={!t.to}
            onClick={() => t.to && go(t.to)}
            className={`rounded-3xl border p-4 text-left transition-colors enabled:hover:border-gold-300/40 ${t.tone === "alert" ? "border-heart-400/40 bg-heart-500/10" : "border-white/[0.07] bg-plum-900/70"}`}
          >
            <p className={`font-display text-3xl font-semibold ${t.tone === "alert" ? "text-heart-400" : "text-cream-50"}`}>{t.value.toLocaleString("en-GB")}</p>
            <p className="mt-1 text-xs text-cream-300">{t.label}</p>
          </button>
        ))}
      </div>
      <Panel title="Sign-ups by country (30 days)">
        <ul className="space-y-2.5">
          {data.signupsByCountry.map((c) => (
            <li key={c.country} className="flex items-center gap-3 text-sm">
              <span className="w-8 font-semibold text-cream-100">{c.country}</span>
              <span className="h-2 flex-1 overflow-hidden rounded-full bg-white/[0.06]">
                <span className="bg-gradient-gold block h-full rounded-full" style={{ width: `${(c.n / max) * 100}%` }} />
              </span>
              <span className="w-10 text-right tabular-nums text-cream-300">{c.n}</span>
            </li>
          ))}
        </ul>
        <button type="button" onClick={() => go("countries")} className="mt-4 text-xs font-semibold text-gold-300 hover:text-gold-200">
          Manage country access →
        </button>
      </Panel>
    </div>
  );
}

// ------------------------------------------------------------------ reports
function Reports({ isAdmin }: { isAdmin: boolean }) {
  const toast = useToast();
  const [status, setStatus] = useState<A.Report["status"]>("open");
  const { data, error, reload } = useLoad(() => A.getReports(status), [status]);
  const [acting, setActing] = useState<{ r: A.Report; action: "dismiss" | "warn" | "remove_content" | "suspend" | "ban" } | null>(null);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);

  type Act = "dismiss" | "warn" | "remove_content" | "suspend" | "ban";
  const actions: [Act, string, string][] = [
    ["dismiss", "Dismiss", "border border-white/10 text-cream-200"],
    ["warn", "Warn", "border border-gold-300/40 text-gold-200"],
    ["remove_content", "Remove content", "border border-gold-300/40 text-gold-200"],
    ["suspend", "Suspend", "bg-heart-500/15 text-heart-400"],
    ...(isAdmin ? ([["ban", "Ban", "bg-heart-500 text-cream-50"]] as [Act, string, string][]) : []),
  ];

  return (
    <div>
      <div className="mb-4 flex gap-1.5">
        {(["open", "actioned", "dismissed"] as const).map((s) => (
          <button
            key={s}
            type="button"
            aria-pressed={status === s}
            onClick={() => setStatus(s)}
            className={`h-8 rounded-full px-3 text-xs font-semibold capitalize ${status === s ? "bg-white/10 text-cream-50" : "text-cream-500 hover:text-cream-200"}`}
          >
            {s}
          </button>
        ))}
        <button type="button" onClick={reload} aria-label="Refresh" className="ml-auto flex h-8 w-8 items-center justify-center rounded-full text-cream-500 hover:text-cream-100">
          <RefreshCw size={15} />
        </button>
      </div>
      {!data ? (
        <Loading error={error} onRetry={reload} />
      ) : data.length === 0 ? (
        <Empty>Nothing here. 🎉</Empty>
      ) : (
        <ul className="space-y-3">
          {data.map((r) => (
            <li key={r.id} className={`rounded-3xl border p-4 sm:p-5 ${r.urgent ? "border-heart-400/40 bg-heart-500/[0.07]" : "border-white/[0.07] bg-plum-900/70"}`}>
              <div className="flex flex-wrap items-center gap-2">
                {r.urgent && (
                  <span className="flex items-center gap-1 rounded-full bg-heart-500 px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wide text-cream-50">
                    <AlertTriangle size={12} /> Urgent
                  </span>
                )}
                <span className="rounded-full bg-white/[0.06] px-2.5 py-0.5 text-[11px] font-semibold text-cream-200">{REASONS[r.reason] ?? r.reason}</span>
                <span className="rounded-full bg-white/[0.06] px-2.5 py-0.5 text-[11px] capitalize text-cream-300">{r.kind}</span>
                <span className="ml-auto text-xs text-cream-500">{timeAgo(r.createdAt)}</span>
              </div>
              <p className="mt-3 text-sm text-cream-100">
                <b>{r.reporterName ?? "A member"}</b> reported <b>{r.userName ?? "a deleted account"}</b>
                {r.userEmail && <span className="text-cream-500"> · {r.userEmail}</span>}
                {r.reportsAgainstUser > 1 && <span className="ml-2 rounded-full bg-gold-300/15 px-2 py-0.5 text-[11px] font-semibold text-gold-200">{r.reportsAgainstUser} reports total</span>}
              </p>
              {r.details && <p className="mt-2 text-sm text-cream-300">“{r.details}”</p>}
              {r.excerpt && <p className="mt-2 rounded-2xl bg-plum-950/60 px-3.5 py-2.5 text-sm text-cream-200">Reported {r.kind}: {r.excerpt}</p>}
              {r.mediaId && !DEMO && (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={`/media/${r.mediaId}`} alt="Reported content" className="mt-3 h-40 rounded-2xl object-cover" />
              )}
              {r.status === "open" ? (
                <div className="mt-4 flex flex-wrap gap-2">
                  {actions.map(([a, label, cls]) => (
                    <button
                      key={a}
                      type="button"
                      onClick={() => {
                        setNote("");
                        setActing({ r, action: a });
                      }}
                      className={`h-9 rounded-full px-3.5 text-xs font-bold ${cls}`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              ) : (
                <p className="mt-3 text-xs text-cream-500">
                  {r.action?.replace("_", " ")}
                  {r.note ? ` · ${r.note}` : ""}
                </p>
              )}
            </li>
          ))}
        </ul>
      )}

      <Modal open={!!acting} onClose={() => setActing(null)} title="Confirm action" size="sm">
        {acting && (
          <div className="space-y-4">
            <p className="pr-6 text-sm text-cream-200">
              {acting.action === "dismiss" && "Close this report without action."}
              {acting.action === "warn" && `Record a warning against ${acting.r.userName}.`}
              {acting.action === "remove_content" && "Take down the reported message, comment, moment or photo."}
              {acting.action === "suspend" && `Suspend ${acting.r.userName}. They're signed out everywhere and can't use Sorevya until reinstated.`}
              {acting.action === "ban" && `Permanently ban ${acting.r.userName}.`}
            </p>
            <textarea
              value={note}
              onChange={(e) => setNote(e.target.value)}
              rows={3}
              maxLength={1000}
              placeholder="Note for the log (optional)"
              className="w-full resize-none rounded-2xl border border-white/10 bg-plum-950/60 p-3.5 text-sm text-cream-50 placeholder:text-cream-500 focus:border-gold-300/50 focus:outline-none"
            />
            <button
              type="button"
              disabled={busy}
              onClick={async () => {
                setBusy(true);
                try {
                  await A.resolveReport(acting.r.id, acting.action, note);
                  toast({ tone: "success", title: "Done" });
                  setActing(null);
                  reload();
                } catch (e) {
                  toast({ tone: "error", title: e instanceof Error ? e.message : "Failed" });
                } finally {
                  setBusy(false);
                }
              }}
              className={`h-11 w-full rounded-full text-sm font-bold disabled:opacity-60 ${acting.action === "ban" || acting.action === "suspend" ? "bg-heart-500 text-cream-50" : "bg-gradient-gold text-plum-950"}`}
            >
              Confirm
            </button>
          </div>
        )}
      </Modal>
    </div>
  );
}

// ------------------------------------------------------------------ age checks
function AgeChecks() {
  const toast = useToast();
  const { data, error, reload } = useLoad(A.getAgeChecks);
  const [open, setOpen] = useState<A.AgeCheck | null>(null);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);

  const decide = async (decision: "approve" | "reject") => {
    if (!open) return;
    setBusy(true);
    try {
      await A.decideAgeCheck(open.id, decision, note);
      toast({ tone: "success", title: decision === "approve" ? `${open.name} is verified` : "Check rejected", body: "The ID images have been deleted." });
      setOpen(null);
      reload();
    } catch (e) {
      toast({ tone: "error", title: e instanceof Error ? e.message : "Failed" });
    } finally {
      setBusy(false);
    }
  };

  if (!data) return <Loading error={error} onRetry={reload} />;
  return (
    <div>
      <p className="mb-4 flex items-start gap-2 text-xs text-cream-500">
        <IdCard size={14} className="mt-px shrink-0 text-gold-300" />
        Checks our system wasn&apos;t sure about. Images are encrypted, every view is logged, and they&apos;re deleted when you decide (or after 7 days).
      </p>
      {data.length === 0 ? (
        <Empty>No age checks waiting.</Empty>
      ) : (
        <ul className="grid gap-3 sm:grid-cols-2">
          {data.map((c) => (
            <li key={c.id} className="rounded-3xl border border-white/[0.07] bg-plum-900/70 p-5">
              <div className="flex items-center justify-between gap-2">
                <p className="font-semibold text-cream-50">{c.name}</p>
                <span className="text-xs text-cream-500">{timeAgo(c.createdAt)}</span>
              </div>
              <p className="text-xs text-cream-500">{c.email}</p>
              <dl className="mt-3 grid grid-cols-2 gap-2 text-xs">
                <div className="rounded-xl bg-plum-950/60 p-2.5">
                  <dt className="text-cream-500">Document</dt>
                  <dd className="font-semibold capitalize text-cream-100">{c.documentKind?.replace("_", " ") ?? "unknown"}</dd>
                </div>
                <div className="rounded-xl bg-plum-950/60 p-2.5">
                  <dt className="text-cream-500">Face match</dt>
                  <dd className="font-semibold text-cream-100">{c.faceScore != null ? c.faceScore.toFixed(2) : "–"}</dd>
                </div>
              </dl>
              <ul className="mt-3 space-y-1">
                {c.reasons.map((r) => (
                  <li key={r} className="flex items-start gap-1.5 text-xs text-gold-200">
                    <AlertTriangle size={12} className="mt-0.5 shrink-0" /> {CHECK_REASONS[r] ?? r}
                  </li>
                ))}
              </ul>
              <button
                type="button"
                onClick={() => {
                  setNote("");
                  setOpen(c);
                }}
                className="bg-gradient-gold mt-4 h-10 w-full rounded-full text-sm font-bold text-plum-950"
              >
                Review
              </button>
            </li>
          ))}
        </ul>
      )}

      <Modal open={!!open} onClose={() => setOpen(null)} title={open ? `Review: ${open.name}` : "Review"}>
        {open && (
          <div className="space-y-4">
            <p className="text-sm text-cream-300">
              Date of birth given at sign-up: <b className="text-cream-50">{new Date(open.claimedDob).toLocaleDateString("en-GB")}</b>. Compare it with the ID, and
              the ID photo with the live frames.
            </p>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {[0, 1, 2, 3].map((n) => {
                const src = A.ageCheckImage(open.id, n);
                return (
                  <div key={n} className={`relative overflow-hidden rounded-2xl bg-plum-950 ${n === 0 ? "col-span-2 aspect-[1.58]" : "aspect-[3/4]"}`}>
                    {src ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={src} alt={n === 0 ? "ID document" : `Live frame ${n}`} className="absolute inset-0 h-full w-full object-cover" />
                    ) : (
                      <span className="absolute inset-0 flex items-center justify-center text-xs text-cream-500">{n === 0 ? "ID photo" : `Live frame ${n}`}</span>
                    )}
                  </div>
                );
              })}
            </div>
            <textarea
              value={note}
              onChange={(e) => setNote(e.target.value)}
              rows={2}
              maxLength={500}
              placeholder="Note (optional)"
              className="w-full resize-none rounded-2xl border border-white/10 bg-plum-950/60 p-3.5 text-sm text-cream-50 placeholder:text-cream-500 focus:border-gold-300/50 focus:outline-none"
            />
            <div className="grid grid-cols-2 gap-2">
              <button type="button" disabled={busy} onClick={() => decide("reject")} className="flex h-11 items-center justify-center gap-1.5 rounded-full bg-heart-500/15 text-sm font-bold text-heart-400 disabled:opacity-60">
                <X size={16} /> Reject
              </button>
              <button type="button" disabled={busy} onClick={() => decide("approve")} className="bg-gradient-gold flex h-11 items-center justify-center gap-1.5 rounded-full text-sm font-bold text-plum-950 disabled:opacity-60">
                <Check size={16} /> Approve 18+
              </button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}

// ------------------------------------------------------------------ members
function Members({ isAdmin }: { isAdmin: boolean }) {
  const toast = useToast();
  const [q, setQ] = useState("");
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState<A.AdminUser["status"] | undefined>();
  const { data, error, reload } = useLoad(() => A.getUsers(query, status), [query, status]);

  useEffect(() => {
    const t = setTimeout(() => setQuery(q.trim()), 350);
    return () => clearTimeout(t);
  }, [q]);

  const act = async (fn: () => Promise<void>, msg: string) => {
    try {
      await fn();
      toast({ tone: "success", title: msg });
      reload();
    } catch (e) {
      toast({ tone: "error", title: e instanceof Error ? e.message : "Failed" });
    }
  };

  return (
    <div>
      <div className="mb-4 flex flex-wrap gap-2">
        <input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Search name or email"
          aria-label="Search members"
          className="h-10 min-w-0 flex-1 rounded-full border border-white/10 bg-plum-950/60 px-4 text-base text-cream-50 placeholder:text-cream-500 focus:border-gold-300/50 focus:outline-none sm:text-sm"
        />
        {(["active", "suspended", "banned"] as const).map((s) => (
          <button
            key={s}
            type="button"
            aria-pressed={status === s}
            onClick={() => setStatus(status === s ? undefined : s)}
            className={`h-10 rounded-full px-3.5 text-xs font-semibold capitalize ${status === s ? "bg-white/10 text-cream-50" : "border border-white/10 text-cream-300"}`}
          >
            {s}
          </button>
        ))}
      </div>
      {!data ? (
        <Loading error={error} onRetry={reload} />
      ) : data.length === 0 ? (
        <Empty>No members found.</Empty>
      ) : (
        <ul className="space-y-2">
          {data.map((u) => (
            <li key={u.id} className="flex flex-wrap items-center gap-3 rounded-2xl border border-white/[0.07] bg-plum-900/70 p-4">
              <div className="min-w-0 flex-1 basis-full sm:basis-0">
                <p className="flex flex-wrap items-center gap-1.5 font-semibold text-cream-50">
                  {u.name}, {u.age}
                  {u.ageVerified && <BadgeCheck size={15} className="text-gold-300" aria-label="Age verified" />}
                  {u.role !== "member" && <span className="rounded-full bg-royal-500/25 px-2 py-0.5 text-[10px] font-bold uppercase text-royal-200">{u.role}</span>}
                  {u.status !== "active" && <span className="rounded-full bg-heart-500/20 px-2 py-0.5 text-[10px] font-bold uppercase text-heart-400">{u.status}</span>}
                  {u.reports > 0 && (
                    <span className="flex items-center gap-1 rounded-full bg-gold-300/15 px-2 py-0.5 text-[10px] font-semibold text-gold-200">
                      <Flag size={10} /> {u.reports}
                    </span>
                  )}
                </p>
                <p className="truncate text-xs text-cream-500">
                  {u.email} · {u.country ?? "??"} · joined {timeAgo(u.createdAt)} · active {timeAgo(u.lastActive).toLowerCase()}
                </p>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {u.status === "active" ? (
                  <button type="button" onClick={() => act(() => A.setUserStatus(u.id, "suspended"), `${u.name} suspended`)} className="h-8 rounded-full bg-heart-500/15 px-3 text-xs font-bold text-heart-400">
                    Suspend
                  </button>
                ) : (
                  <button type="button" onClick={() => act(() => A.setUserStatus(u.id, "active"), `${u.name} reinstated`)} className="h-8 rounded-full border border-white/10 px-3 text-xs font-bold text-cream-200">
                    Reinstate
                  </button>
                )}
                {isAdmin && u.status !== "banned" && (
                  <button type="button" onClick={() => act(() => A.setUserStatus(u.id, "banned"), `${u.name} banned`)} className="flex h-8 items-center gap-1 rounded-full bg-heart-500 px-3 text-xs font-bold text-cream-50">
                    <Ban size={12} /> Ban
                  </button>
                )}
                {isAdmin && (
                  <select
                    value={u.role}
                    aria-label={`Role for ${u.name}`}
                    onChange={(e) => act(() => A.setUserRole(u.id, e.target.value as A.AdminUser["role"]), "Role updated")}
                    className="h-8 rounded-full border border-white/10 bg-plum-950 px-2 text-xs text-cream-200"
                  >
                    <option value="member">Member</option>
                    <option value="moderator">Moderator</option>
                    <option value="admin">Admin</option>
                  </select>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

// ------------------------------------------------------------------ countries
const COUNTRY_NAMES: Record<string, string> = {
  GB: "United Kingdom", IE: "Ireland", NG: "Nigeria", US: "United States", FR: "France", DE: "Germany", ES: "Spain", NL: "Netherlands", GH: "Ghana", ZA: "South Africa", IN: "India", CA: "Canada",
};

function Countries() {
  const toast = useToast();
  const { data, error, reload } = useLoad(A.getGeo);
  const [geo, setGeo] = useState<A.Geo | null>(null);
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => setGeo(data), [data]);
  if (!geo) return <Loading error={error} onRetry={reload} />;

  const add = () => {
    const c = code.trim().toUpperCase();
    if (!/^[A-Z]{2}$/.test(c)) return toast({ tone: "error", title: "Use a 2-letter country code, like GB or NG" });
    if (!geo.countries.includes(c)) setGeo({ ...geo, countries: [...geo.countries, c].sort() });
    setCode("");
  };

  return (
    <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_20rem]">
      <Panel title="Who can use Sorevya">
        <div className="grid gap-2 sm:grid-cols-3" role="radiogroup" aria-label="Country rule">
          {(
            [
              ["allowlist", "Only these countries", "Everyone else is blocked"],
              ["blocklist", "Everyone except these", "Block specific countries"],
              ["off", "No restriction", "Open to every country"],
            ] as const
          ).map(([m, t, b]) => (
            <button
              key={m}
              type="button"
              role="radio"
              aria-checked={geo.mode === m}
              onClick={() => {
                if (m === geo.mode) return;
                // Switching between "only these" and "everyone except" means a different list: start it fresh.
                const countries = m === "allowlist" ? ["GB"] : m === "blocklist" ? [] : geo.countries;
                setGeo({ ...geo, mode: m, countries });
              }}
              className={`rounded-2xl border p-3.5 text-left ${geo.mode === m ? "border-gold-300/60 bg-gold-300/10" : "border-white/10 hover:border-white/25"}`}
            >
              <span className="block text-sm font-semibold text-cream-50">{t}</span>
              <span className="block text-xs text-cream-500">{b}</span>
            </button>
          ))}
        </div>

        {geo.mode !== "off" && (
          <>
            <p className="mt-5 text-xs font-bold uppercase tracking-wider text-cream-500">{geo.mode === "allowlist" ? "Allowed countries" : "Blocked countries"}</p>
            <div className="mt-2 flex flex-wrap gap-2">
              {geo.countries.map((c) => (
                <span key={c} className="flex items-center gap-1.5 rounded-full border border-white/10 bg-plum-950/60 py-1 pl-3 pr-1.5 text-sm text-cream-100">
                  <Globe size={13} className="text-gold-300" /> {COUNTRY_NAMES[c] ?? c} <span className="text-cream-500">{c}</span>
                  <button type="button" aria-label={`Remove ${c}`} onClick={() => setGeo({ ...geo, countries: geo.countries.filter((x) => x !== c) })} className="flex h-6 w-6 items-center justify-center rounded-full hover:bg-white/10">
                    <X size={12} />
                  </button>
                </span>
              ))}
              {geo.countries.length === 0 && <span className="text-sm text-cream-500">None yet</span>}
            </div>
            <div className="mt-3 flex gap-2">
              <input
                value={code}
                onChange={(e) => setCode(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && add()}
                maxLength={2}
                placeholder="NG"
                aria-label="Country code"
                className="h-10 w-20 rounded-full border border-white/10 bg-plum-950/60 px-4 text-center text-base uppercase text-cream-50 focus:border-gold-300/50 focus:outline-none sm:text-sm"
              />
              <button type="button" onClick={add} className="h-10 rounded-full border border-white/10 px-4 text-sm font-semibold text-cream-100 hover:bg-white/5">
                Add
              </button>
            </div>
          </>
        )}

        <label className="mt-5 flex items-start gap-3 text-sm text-cream-200">
          <input type="checkbox" checked={geo.blockUnknown} onChange={(e) => setGeo({ ...geo, blockUnknown: e.target.checked })} className="mt-1 h-4 w-4 accent-[#fccc0c]" />
          <span>
            Also block visitors whose country can&apos;t be detected
            <span className="block text-xs text-cream-500">E.g. Tor and some VPNs. Can lock out genuine users, so use with care.</span>
          </span>
        </label>

        <button
          type="button"
          disabled={busy}
          onClick={async () => {
            if (geo.mode === "allowlist" && geo.countries.length === 0) return toast({ tone: "error", title: "Add at least one allowed country (e.g. GB)" });
            setBusy(true);
            try {
              setGeo(await A.saveGeo(geo));
              toast({ tone: "success", title: "Country access saved", body: "Takes effect within 30 seconds." });
            } catch (e) {
              toast({ tone: "error", title: e instanceof Error ? e.message : "Failed" });
            } finally {
              setBusy(false);
            }
          }}
          className="bg-gradient-gold mt-6 h-11 w-full rounded-full text-sm font-bold text-plum-950 disabled:opacity-60 sm:w-auto sm:px-8"
        >
          Save
        </button>
      </Panel>
      <Panel title="How it works">
        <ul className="space-y-2.5 text-sm text-cream-300">
          <li>• The country comes from Cloudflare (CF-IPCountry), from the visitor&apos;s IP address.</li>
          <li>• Blocked visitors see &ldquo;not available in your region&rdquo;.</li>
          <li>• Staff sign-in and this console always work, so you can&apos;t lock yourself out.</li>
          <li>• VPNs can get around IP checks. Age checks and reports still apply.</li>
        </ul>
      </Panel>
    </div>
  );
}

// ------------------------------------------------------------------ activity
function Activity() {
  const { data, error, reload } = useLoad(A.getAudit);
  if (!data) return <Loading error={error} onRetry={reload} />;
  if (!data.length) return <Empty>No staff activity yet.</Empty>;
  return (
    <Panel title="Staff activity" aside={<Users size={16} className="text-cream-500" />}>
      <ul className="divide-y divide-white/[0.06]">
        {data.map((e) => (
          <li key={e.id} className="flex flex-wrap items-baseline gap-x-3 gap-y-1 py-3 text-sm">
            <span className="font-semibold text-cream-50">{e.adminName ?? "Staff"}</span>
            <span className="rounded-full bg-white/[0.06] px-2 py-0.5 font-mono text-[11px] text-gold-200">{e.action}</span>
            {typeof e.detail.note === "string" && e.detail.note && <span className="text-cream-300">“{e.detail.note}”</span>}
            <span className="ml-auto text-xs text-cream-500">{timeAgo(e.createdAt)}</span>
          </li>
        ))}
      </ul>
    </Panel>
  );
}
