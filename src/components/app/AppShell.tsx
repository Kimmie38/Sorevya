"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, type ComponentType, type ReactNode, type SVGProps } from "react";
import { logout } from "@/lib/auth/api";
import { useSession } from "@/lib/auth/useSession";
import { BadgeCheck, Bell, Compass, Home, LogOut, MessageCircle, ShieldCheck, Sparkles, User } from "../icons";
import { Logo } from "../Logo";
import { InstallButton } from "../pwa/InstallButton";
import { useToast } from "../ui/Toast";

type Item = { label: string; href: string; icon: ComponentType<SVGProps<SVGSVGElement> & { size?: number }>; soon?: boolean };

const nav: Item[] = [
  { label: "Home", href: "/app", icon: Home },
  { label: "Discover", href: "/app/discover", icon: Compass, soon: true },
  { label: "Messages", href: "/app/messages", icon: MessageCircle, soon: true },
  { label: "Spark", href: "/app/spark", icon: Sparkles, soon: true },
  { label: "Profile", href: "/app/profile", icon: User, soon: true },
];

/** Signed-in frame: sidebar on desktop, top bar + bottom tabs on mobile. */
export function AppShell({ children }: { children: ReactNode }) {
  const session = useSession();
  const router = useRouter();
  const pathname = usePathname();
  const toast = useToast();

  useEffect(() => {
    if (session === null) router.replace(`/login?next=${encodeURIComponent(pathname || "/app")}`);
  }, [session, router, pathname]);

  const soon = (label: string) => toast({ tone: "info", title: `${label} is coming in the next build`, body: "We're building the app screens next." });

  const signOut = async () => {
    await logout();
    navigator.serviceWorker?.controller?.postMessage("CLEAR_CACHES");
    toast({ tone: "success", title: "Signed out", body: "See you soon." });
    router.replace("/login");
  };

  if (!session) {
    return (
      <div className="flex min-h-dvh items-center justify-center">
        <Image src="/brand/sorevya-mark.png" alt="Loading" width={90} height={72} className="animate-pulse" />
      </div>
    );
  }

  const NavLink = ({ item, compact = false }: { item: Item; compact?: boolean }) => {
    const active = pathname === item.href;
    const cls = compact
      ? `relative flex flex-1 flex-col items-center gap-1 py-2 text-[11px] font-semibold transition-colors ${active ? "text-gold-300" : "text-cream-500"}`
      : `group relative flex items-center gap-3 rounded-2xl px-4 py-3 text-sm font-semibold transition-all ${
          active ? "bg-gold-300/10 text-gold-200" : "text-cream-300 hover:bg-white/5 hover:text-cream-50"
        }`;
    const inner = (
      <>
        {compact && active && <span className="absolute -top-px left-1/2 h-0.5 w-8 -translate-x-1/2 rounded-full bg-gold-300 shadow-[0_0_12px_rgba(252,204,12,0.9)]" />}
        <item.icon size={compact ? 22 : 20} className={active ? "text-gold-300" : ""} />
        <span>{item.label}</span>
        {!compact && item.soon && <span className="ml-auto rounded-full bg-white/5 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-cream-500">Soon</span>}
        {!compact && active && <span className="absolute left-0 top-1/2 h-6 w-1 -translate-y-1/2 rounded-r-full bg-gold-300" />}
      </>
    );
    return item.soon ? (
      <button type="button" onClick={() => soon(item.label)} className={cls}>
        {inner}
      </button>
    ) : (
      <Link href={item.href} aria-current={active ? "page" : undefined} className={cls}>
        {inner}
      </Link>
    );
  };

  return (
    <div className="min-h-dvh lg:grid lg:grid-cols-[17rem_1fr]">
      {/* Desktop sidebar */}
      <aside className="sticky top-0 hidden h-dvh flex-col border-r border-white/[0.06] bg-plum-900/60 p-5 backdrop-blur-xl lg:flex">
        <Logo className="px-2 pt-2" />
        <nav aria-label="App" className="mt-10 space-y-1">
          {nav.map((item) => (
            <NavLink key={item.href} item={item} />
          ))}
        </nav>
        <div className="mt-auto space-y-3">
          <InstallButton variant="outline" className="w-full" />
          <Link href="/safety" className="flex items-center gap-3 rounded-2xl px-4 py-3 text-sm font-semibold text-cream-300 hover:bg-white/5">
            <ShieldCheck size={20} /> Safety Centre
          </Link>
          <div className="flex items-center gap-3 rounded-2xl border border-white/[0.07] bg-plum-950/50 p-3">
            <Avatar name={session.displayName} />
            <div className="min-w-0 flex-1">
              <p className="flex items-center gap-1 truncate text-sm font-semibold text-cream-50">
                {session.displayName}
                {session.ageVerified && <BadgeCheck size={15} className="shrink-0 text-gold-300" aria-label="Verified" />}
              </p>
              <p className="truncate text-xs capitalize text-cream-500">{session.profileType} · Free</p>
            </div>
            <button type="button" onClick={signOut} aria-label="Sign out" className="rounded-full p-2 text-cream-500 hover:bg-white/5 hover:text-heart-400">
              <LogOut size={18} />
            </button>
          </div>
        </div>
      </aside>

      <div className="flex min-h-dvh flex-col">
        {/* Mobile top bar */}
        <header className="sticky top-0 z-30 flex items-center justify-between border-b border-white/[0.06] bg-plum-950/80 px-4 pb-3 pt-[max(0.75rem,env(safe-area-inset-top))] backdrop-blur-xl lg:hidden">
          <Logo size="sm" />
          <div className="flex items-center gap-1">
            <button type="button" onClick={() => soon("Notifications")} aria-label="Notifications" className="relative rounded-full p-2.5 text-cream-300 hover:bg-white/5">
              <Bell size={22} />
              <span className="absolute right-2 top-2 h-2 w-2 rounded-full bg-heart-500" />
            </button>
            <button type="button" onClick={signOut} aria-label="Sign out" className="rounded-full p-2.5 text-cream-300 hover:bg-white/5">
              <LogOut size={20} />
            </button>
          </div>
        </header>

        <main id="main" className="flex-1 px-4 pb-32 pt-6 sm:px-8 lg:pb-12 lg:pt-10">
          {children}
        </main>

        {/* Mobile bottom tabs */}
        <nav
          aria-label="App"
          className="glass fixed inset-x-3 bottom-[max(0.75rem,env(safe-area-inset-bottom))] z-30 flex rounded-3xl px-2 shadow-[0_20px_50px_-15px_rgba(0,0,0,0.8)] lg:hidden"
        >
          {nav.map((item) => (
            <NavLink key={item.href} item={item} compact />
          ))}
        </nav>
      </div>
    </div>
  );
}

export function Avatar({ name, size = 40 }: { name: string; size?: number }) {
  return (
    <span
      className="bg-gradient-gold flex shrink-0 items-center justify-center rounded-full font-display font-bold text-plum-950"
      style={{ width: size, height: size, fontSize: size * 0.42 }}
    >
      {name.trim().charAt(0).toUpperCase() || "S"}
    </span>
  );
}
