"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { createContext, useCallback, useContext, useEffect, useState, type ComponentType, type ReactNode, type SVGProps } from "react";
import { getAnalytics, type Days } from "@/lib/admin/analytics";
import { adminPath, adminsOnly, SECTIONS, type SectionId } from "@/lib/admin/sections";
import { logout, refreshSession } from "@/lib/auth/api";
import { isStaff } from "@/lib/auth/session";
import { useSession } from "@/lib/auth/useSession";
import { BarChart, Camera, Coins, Flag, Flame, Globe, Home, IdCard, Lock, LogOut, Megaphone, MessageCircle, Users } from "../icons";
import type { AnalyticsData, View } from "./Analytics";
import { IdleSignOut } from "./IdleSignOut";
import { useLoad } from "./ui";

const ICONS: Record<SectionId, ComponentType<SVGProps<SVGSVGElement> & { size?: number }>> = {
  overview: Home,
  analytics: BarChart,
  activity: Flame,
  reports: Flag,
  "age-checks": IdCard,
  members: Users,
  countries: Globe,
  "staff-log": Lock,
  photos: Camera,
  ads: Megaphone,
  payments: Coins,
  community: MessageCircle,
};

type Admin = {
  isAdmin: boolean;
  /** Shared by Overview and Analytics, so both always show the same period and the numbers agree. */
  analytics: AnalyticsData;
  days: Days;
  setDays: (d: Days) => void;
  view: View;
  setView: (v: View) => void;
};
const AdminContext = createContext<Admin | null>(null);
export function useAdmin() {
  const a = useContext(AdminContext);
  if (!a) throw new Error("useAdmin is only for pages inside /admin");
  return a;
}

/**
 * Lets staff in and sends everyone else away. In live mode proxy.ts has already checked before the page was sent;
 * this catches a session that ends, or a role that changes, while the page is open.
 */
export function AdminShell({ children }: { children: ReactNode }) {
  const session = useSession();
  const router = useRouter();
  const pathname = usePathname() ?? "/admin";
  const [checked, setChecked] = useState(false);
  const [timedOut, setTimedOut] = useState(false);
  const onTimeout = useCallback(() => {
    setTimedOut(true); // hides the page at once, before the request below finishes
    void logout();
  }, []);

  useEffect(() => {
    refreshSession().finally(() => setChecked(true));
  }, [pathname]);

  const section = SECTIONS.find((s) => adminPath(s.id) === pathname)?.id;
  const isAdmin = session?.role === "admin";
  const away =
    !checked || session === undefined
      ? null
      : session === null
        ? `/login?next=${encodeURIComponent(pathname)}${timedOut ? "&timeout=1" : ""}`
        : !isStaff(session)
          ? "/app"
          : section && adminsOnly(section) && !isAdmin
            ? "/admin"
            : null;
  useEffect(() => {
    if (away) router.replace(away);
  }, [away, router]);

  if (!checked || !session || away || timedOut) {
    return (
      <div className="flex min-h-dvh items-center justify-center">
        <Image src="/brand/sorevya-mark.png" alt="Loading" width={90} height={72} className="animate-pulse" />
      </div>
    );
  }
  return (
    <Frame name={session.displayName} email={session.email} isAdmin={isAdmin} current={section}>
      {children}
      <IdleSignOut minutes={session.idleMinutes ?? 5} onTimeout={onTimeout} onSignOut={() => void logout()} />
    </Frame>
  );
}

function Frame({ name, email, isAdmin, current, children }: { name: string; email: string; isAdmin: boolean; current?: SectionId; children: ReactNode }) {
  const router = useRouter();
  const [days, setDays] = useState<Days>(30);
  const [view, setView] = useState<View>("growth");
  const analytics = useLoad(() => getAnalytics(days), [days]);
  const sections = SECTIONS.filter((s) => isAdmin || !adminsOnly(s.id));
  const title = SECTIONS.find((s) => s.id === current)?.label ?? "Admin";

  const signOut = async () => {
    await logout();
    router.replace("/login");
  };

  const links = (className: string, on: string, off: string) =>
    sections.map((s) => {
      const Icon = ICONS[s.id];
      const active = s.id === current;
      return (
        <Link key={s.id} href={adminPath(s.id)} prefetch={false} aria-current={active ? "page" : undefined} className={`flex shrink-0 items-center font-semibold transition-colors ${className} ${active ? on : off}`}>
          <Icon size={17} /> {s.label}
        </Link>
      );
    });

  return (
    <div className="relative min-h-dvh lg:pl-64">
      <div aria-hidden="true" className="pointer-events-none fixed inset-0 -z-10 overflow-hidden">
        <div className="absolute -left-40 -top-40 h-[30rem] w-[30rem] rounded-full bg-royal-600/25 blur-[140px]" />
        <div className="absolute -right-40 top-1/3 h-[26rem] w-[26rem] rounded-full bg-gold-500/10 blur-[140px]" />
      </div>

      {/* Desktop: sidebar */}
      <aside className="fixed inset-y-0 left-0 z-40 hidden w-64 flex-col overflow-y-auto border-r border-white/[0.06] bg-plum-950/75 p-4 backdrop-blur-xl lg:flex">
        <Brand />
        <nav aria-label="Admin" className="mt-8 space-y-1">
          {links("h-11 gap-3 rounded-2xl px-4 text-sm", "bg-gradient-gold text-plum-950", "text-cream-300 hover:bg-white/5 hover:text-cream-50")}
        </nav>
        <div className="mt-auto border-t border-white/[0.07] px-2 pt-4">
          <p className="truncate text-sm font-semibold text-cream-50">{name}</p>
          <p className="truncate text-xs text-cream-500">{email}</p>
          <button type="button" onClick={signOut} className="mt-3 flex h-10 w-full items-center gap-2 rounded-full border border-white/10 px-4 text-sm font-semibold text-cream-300 hover:text-cream-50">
            <LogOut size={16} /> Sign out
          </button>
        </div>
      </aside>

      {/* Phones and tablets: top bar + scrolling tabs */}
      <header className="sticky top-0 z-40 border-b border-white/[0.06] bg-plum-950/75 pt-[env(safe-area-inset-top)] backdrop-blur-xl lg:hidden">
        <div className="flex h-16 items-center justify-between px-4 sm:px-6">
          <Brand />
          <button type="button" onClick={signOut} aria-label="Sign out" className="flex h-10 w-10 items-center justify-center rounded-full text-cream-300 hover:bg-white/5 hover:text-cream-50">
            <LogOut size={18} />
          </button>
        </div>
        <nav aria-label="Admin" className="flex gap-1.5 overflow-x-auto px-4 pb-3 [scrollbar-width:none] sm:px-6">
          {links("h-10 gap-2 rounded-full px-4 text-sm", "bg-gradient-gold text-plum-950", "border border-white/10 text-cream-300")}
        </nav>
      </header>

      <main id="main" className="mx-auto max-w-6xl px-4 pb-16 pt-6 sm:px-6 lg:px-8 lg:pt-8">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h1 className="font-display text-2xl font-semibold text-cream-50 sm:text-3xl">{title}</h1>
        </div>
        <AdminContext value={{ isAdmin, analytics, days, setDays, view, setView }}>
          <div key={current} className="mt-6 animate-fade-up">
            {children}
          </div>
        </AdminContext>
      </main>
    </div>
  );
}

/** Not a link: nothing in here leads to the public site or the member app. */
const Brand = () => (
  <span className="flex items-center gap-2.5 px-2">
    <Image src="/brand/sorevya-mark.png" alt="" width={42} height={34} priority />
    <span className="font-display text-lg font-semibold tracking-[0.08em] text-cream-50">SOREVYA</span>
    <span className="rounded-full bg-gold-300/15 px-2 py-0.5 text-[10px] font-bold uppercase text-gold-200">Admin</span>
  </span>
);
