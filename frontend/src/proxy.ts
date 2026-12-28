import { NextResponse, type NextRequest } from "next/server";

/**
 * Guards every /admin page before anything is sent to the browser: only signed-in staff get through.
 * The role comes from the API each time, so removing someone's access works straight away.
 * This is the front door. The data has its own lock: every /api/admin route checks the role again.
 *
 * Demo mode has no server session to check (its data is made up), so there AdminShell does the redirecting.
 */
const DEMO = process.env.NEXT_PUBLIC_DEMO_MODE !== "false";
const API = (process.env.API_ORIGIN || process.env.NEXT_PUBLIC_API_URL || "").replace(/\/$/, "");
const ADMINS_ONLY = /^\/admin\/(activity|countries|staff-log|payments)(\/|$)/;

async function roleOf(req: NextRequest): Promise<string | null> {
  const cookie = req.headers.get("cookie");
  if (!cookie || !API) return null;
  try {
    const res = await fetch(`${API}/api/auth/session`, { headers: { cookie }, cache: "no-store", signal: AbortSignal.timeout(8000) });
    if (!res.ok) return null;
    const { session } = (await res.json()) as { session: { role: string; status: string } | null };
    return session?.status === "active" ? session.role : null;
  } catch {
    return null; // can't check, so don't let anyone in
  }
}

export async function proxy(req: NextRequest) {
  if (DEMO) return NextResponse.next();
  const { pathname } = req.nextUrl;
  const go = (to: string) => NextResponse.redirect(new URL(to, req.url));

  const role = await roleOf(req);
  if (!role) return go(`/login?next=${encodeURIComponent(pathname)}`);
  if (role !== "admin" && role !== "moderator") return go("/app");
  if (role === "moderator" && ADMINS_ONLY.test(pathname)) return go("/admin");

  const res = NextResponse.next();
  res.headers.set("Cache-Control", "private, no-store");
  return res;
}

export const config = { matcher: ["/admin", "/admin/:path*"] };
