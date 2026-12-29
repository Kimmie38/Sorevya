import { clearSession } from "../auth/session";

/**
 * Talks to the Sorevya API (../backend).
 *
 * NEXT_PUBLIC_DEMO_MODE  "false" = use the real API. Anything else (or unset) = demo data, no backend needed.
 * NEXT_PUBLIC_API_URL    where the API is. Leave empty to use this site's own /api and /media paths,
 *                        which next.config.ts forwards to API_ORIGIN (recommended: the login cookie stays first-party).
 * NEXT_PUBLIC_WS_URL     WebSocket URL for live chat, e.g. wss://api.sorevya.co.uk/api/ws (default: same host).
 */
export const DEMO = process.env.NEXT_PUBLIC_DEMO_MODE !== "false";
export const API_BASE = (process.env.NEXT_PUBLIC_API_URL ?? "").replace(/\/$/, "");

export class HttpError extends Error {
  constructor(
    message: string,
    public status: number,
    public code: string,
    public data: Record<string, unknown> = {},
  ) {
    super(message);
  }
}

type Opts = {
  method?: string;
  body?: unknown;
  form?: FormData;
  query?: Record<string, string | number | boolean | undefined | null>;
  /** Made by the page itself, not the person: doesn't count as activity, so it won't keep staff signed in */
  background?: boolean;
};

export async function api<T = Record<string, unknown>>(path: string, o: Opts = {}): Promise<T> {
  let url = API_BASE + path;
  if (o.query) {
    const q = new URLSearchParams();
    for (const [k, v] of Object.entries(o.query)) if (v !== undefined && v !== null && v !== "") q.set(k, String(v));
    const s = q.toString();
    if (s) url += (url.includes("?") ? "&" : "?") + s;
  }
  let res: Response;
  try {
    res = await fetch(url, {
      method: o.method ?? (o.body !== undefined || o.form ? "POST" : "GET"),
      credentials: "include",
      headers: { ...(o.body !== undefined && { "Content-Type": "application/json" }), ...(o.background && { "X-Background": "1" }) },
      body: o.form ?? (o.body !== undefined ? JSON.stringify(o.body) : undefined),
    });
  } catch {
    throw new HttpError("You seem to be offline. Check your connection and try again.", 0, "network");
  }
  const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  if (!res.ok) {
    // Staff session ended on the server: AdminShell sees this and goes to the login page.
    if (res.status === 401 && path.startsWith("/api/admin/")) clearSession();
    throw new HttpError(String(data.message ?? "Something went wrong. Please try again."), res.status, String(data.error ?? "unknown"), data);
  }
  return data as T;
}

/** URL of an uploaded photo (served after a permission check). */
export const mediaUrl = (id: string) => `${API_BASE}/media/${id}`;

export function wsUrl() {
  if (process.env.NEXT_PUBLIC_WS_URL) return process.env.NEXT_PUBLIC_WS_URL;
  const base = API_BASE || (typeof window !== "undefined" ? window.location.origin : "");
  return base.replace(/^http/, "ws") + "/api/ws";
}

/** "3 min ago", "Yesterday", "Mon", "12 Dec" */
export function timeAgo(iso: string | Date) {
  const d = typeof iso === "string" ? new Date(iso) : iso;
  const s = Math.max(0, (Date.now() - d.getTime()) / 1000);
  if (s < 60) return "Just now";
  if (s < 3600) return `${Math.floor(s / 60)} min ago`;
  if (s < 86400) return `${Math.floor(s / 3600)} hr ago`;
  if (s < 172800) return "Yesterday";
  if (s < 604800) return d.toLocaleDateString("en-GB", { weekday: "short" });
  return d.toLocaleDateString("en-GB", { day: "numeric", month: "short" });
}

export const clock = (iso: string | Date) =>
  (typeof iso === "string" ? new Date(iso) : iso).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });
