"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState, type ComponentType, type ReactNode, type SVGProps } from "react";
import { logout, refreshSession } from "@/lib/auth/api";
import { DEMO } from "@/lib/api/client";
import { isPremium, isStaff } from "@/lib/auth/session";
import { useSession } from "@/lib/auth/useSession";
import { BadgeCheck, Bell, Compass, Flame, Home, ImageLock, Lock, LogOut, MessageCircle, ShieldCheck, Sparkles, User, Users, Wallet } from "../icons";
import { Logo } from "../Logo";
import { InstallButton } from "../pwa/InstallButton";
import { useToast } from "../ui/Toast";
import { AppDataProvider, useAppData } from "./AppData";
import { MemberArt } from "./MemberArt";
import { Paywall } from "./Paywall";

type Item = { label: string; short?: string; href: string; icon: ComponentType<SVGProps<SVGSVGElement> & { size?: number }> };

export const appNav: Item[] = [
  { label: "Home", href: "/app", icon: Home },
  { label: "Match", href: "/app/match", icon: Flame },
  { label: "Explore", href: "/app/explore", icon: Compass },
  { label: "Messages", href: "/app/messages", icon: MessageCircle },
  { label: "Profile", href: "/app/profile", icon: User },
];

/** Everything under Explore (shown as tabs on those pages). */
export const exploreNav = [
  { label: "Board", href: "/app/board" },
  { label: "Communities", href: "/app/communities" },
  { label: "Chat hosts", href: "/app/hosts" },
  { label: "Sorevya AI", href: "/app/ai" },
  { label: "Wallet", href: "/app/wallet" },
];

/** Signed-in frame: top navigation bar on desktop, top bar + bottom tabs on phones. */
export function AppShell({ children }: { children: ReactNode }) {
  const session = useSession();
  const router = useRouter();
  const pathname = usePathname();
  // Live mode: ask the API who's signed in before deciding to send them to the login page.
  const [checked, setChecked] = useState(DEMO);

  useEffect(() => {
    if (DEMO) return;
    refreshSession().finally(() => setChecked(true));
  }, []);

  // Staff accounts belong in the admin area. For members, email and age checks are required before the app opens.
  // Then the set-up screens (account type, display name, city) before the app opens.
  const blockedStep = isStaff(session)
    ? "/admin"
    : session && !session.emailVerified
      ? "/verify-email"
      : session && !session.ageVerified
        ? "/verify-age"
        : session && session.onboarded === false
          ? "/setup"
          : null;

  useEffect(() => {
    if (checked && session === null) router.replace(`/login?next=${encodeURIComponent(pathname || "/app")}`);
    else if (checked && blockedStep) router.replace(blockedStep);
  }, [checked, session, router, pathname, blockedStep]);

  if (!session || blockedStep) {
    return (
      <div className="flex min-h-dvh items-center justify-center">
        <Image src="/brand/sorevya-mark.png" alt="Loading" width={90} height={72} className="animate-pulse" />
      </div>
    );
  }

  return (
    <AppDataProvider>
      <Frame>{children}</Frame>
    </AppDataProvider>
  );
}

function Frame({ children }: { children: ReactNode }) {
  const pathname = usePathname() ?? "/app";
  const { unread, incoming } = useAppData();
  const unreadTotal = Object.values(unread).reduce((a, b) => a + b, 0) + incoming.length;
  const isActive = (href: string) =>
    href === "/app"
      ? pathname === "/app"
      : href === "/app/match"
        ? pathname.startsWith("/app/match") || pathname.startsWith("/app/discover")
        : href === "/app/explore"
          ? pathname.startsWith("/app/explore") || exploreNav.some((x) => pathname.startsWith(x.href))
          : pathname.startsWith(href);
  const inThread = pathname.startsWith("/app/messages");

  return (
    <div className="relative min-h-dvh">
      {/* Ambient background */}
      <div aria-hidden="true" className="pointer-events-none fixed inset-0 -z-10 overflow-hidden">
        <div className="absolute -left-40 -top-40 h-[30rem] w-[30rem] rounded-full bg-royal-600/25 blur-[140px]" />
        <div className="absolute -right-40 top-1/3 h-[26rem] w-[26rem] rounded-full bg-gold-500/10 blur-[140px]" />
      </div>

      {/* Top bar (desktop: full navigation; phones: logo + actions) */}
      <header className="sticky top-0 z-40 border-b border-white/[0.06] bg-plum-950/75 pt-[env(safe-area-inset-top)] backdrop-blur-xl">
        <div className="mx-auto flex h-16 max-w-7xl items-center gap-4 px-4 sm:px-6 lg:h-[4.5rem]">
          <span className="lg:hidden">
            <Logo size="sm" />
          </span>
          <span className="hidden lg:block">
            <Logo />
          </span>

          <nav aria-label="App" className="mx-auto hidden items-center gap-1 rounded-full border border-white/[0.07] bg-plum-900/70 p-1 lg:flex">
            {appNav.map((item) => {
              const active = isActive(item.href);
              const badge = item.href === "/app/messages" ? unreadTotal : 0;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  aria-current={active ? "page" : undefined}
                  className={`relative flex items-center gap-2 rounded-full px-4 py-2 text-sm font-semibold transition-all duration-300 ${
                    active ? "bg-gradient-gold text-plum-950 shadow-[0_0_20px_rgba(252,180,12,0.45)]" : "text-cream-300 hover:bg-white/5 hover:text-cream-50"
                  }`}
                >
                  <item.icon size={17} />
                  {item.label}
                  {badge > 0 && (
                    <span className={`flex h-5 min-w-5 items-center justify-center rounded-full px-1 text-[10px] font-bold ${active ? "bg-plum-950 text-gold-200" : "bg-heart-500 text-cream-50"}`}>
                      {badge}
                    </span>
                  )}
                </Link>
              );
            })}
          </nav>

          <div className="ml-auto flex items-center gap-1 lg:ml-0">
            <span className="mr-2 hidden xl:inline-flex">
              <InstallButton variant="link" />
            </span>
            <span className="hidden lg:inline-flex xl:hidden">
              <InstallButton variant="icon" />
            </span>
            <span className="lg:hidden">
              <InstallButton variant="icon" />
            </span>
            <Notifications />
            <AccountMenu />
          </div>
        </div>
      </header>

      <main id="main" className={`mx-auto max-w-7xl overflow-x-clip px-4 pt-6 sm:px-6 lg:pb-16 lg:pt-8 ${inThread ? "pb-24" : "pb-32"}`}>
        {children}
      </main>
      <Paywall />

      {/* Phone bottom tabs */}
      <nav
        aria-label="App"
        className="glass fixed inset-x-3 bottom-[max(0.75rem,env(safe-area-inset-bottom))] z-40 flex rounded-3xl px-1.5 shadow-[0_20px_50px_-15px_rgba(0,0,0,0.85)] lg:hidden"
      >
        {appNav.map((item) => {
          const active = isActive(item.href);
          const badge = item.href === "/app/messages" ? unreadTotal : 0;
          return (
            <Link
              key={item.href}
              href={item.href}
              aria-current={active ? "page" : undefined}
              className={`relative flex flex-1 flex-col items-center gap-1 py-2.5 text-[10.5px] font-semibold transition-colors ${active ? "text-gold-300" : "text-cream-500"}`}
            >
              {active && <span className="absolute -top-px left-1/2 h-0.5 w-8 -translate-x-1/2 rounded-full bg-gold-300 shadow-[0_0_12px_rgba(252,204,12,0.9)]" />}
              <span className={`relative transition-transform duration-300 ${active ? "-translate-y-0.5 scale-110" : ""}`}>
                <item.icon size={22} />
                {badge > 0 && (
                  <span className="absolute -right-2.5 -top-1.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-heart-500 px-1 text-[9px] font-bold text-cream-50">
                    {badge}
                  </span>
                )}
              </span>
              {item.short ?? item.label}
            </Link>
          );
        })}
      </nav>
    </div>
  );
}

function useOutsideClose(open: boolean, close: () => void) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => !ref.current?.contains(e.target as Node) && close();
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && close();
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open, close]);
  return ref;
}

const notifIcon = { request: Users, photo: ImageLock, message: MessageCircle, view: User } as Record<string, typeof User>;

function Notifications() {
  const { notifications, markAllNotificationsRead, memberById } = useAppData();
  const [open, setOpen] = useState(false);
  const ref = useOutsideClose(open, () => setOpen(false));
  const count = notifications.filter((n) => !n.read).length;

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-label={`Notifications${count ? `, ${count} unread` : ""}`}
        aria-expanded={open}
        className="relative rounded-full p-2.5 text-cream-300 transition-colors hover:bg-white/5 hover:text-cream-50"
      >
        <Bell size={21} className={count ? "origin-top animate-[bell_2.4s_ease-in-out_infinite]" : ""} />
        {count > 0 && <span className="absolute right-2 top-2 h-2.5 w-2.5 rounded-full border-2 border-plum-950 bg-heart-500" />}
      </button>
      {open && (
        <div className="absolute right-0 top-full mt-2 w-[min(22rem,calc(100vw-2rem))] border border-white/10 bg-plum-900/95 backdrop-blur-xl animate-[toast-in_0.35s_both] overflow-hidden rounded-3xl shadow-2xl">
          <div className="flex items-center justify-between border-b border-white/[0.06] px-5 py-4">
            <p className="font-bold text-cream-50">Notifications</p>
            {count > 0 && (
              <button type="button" onClick={markAllNotificationsRead} className="text-xs font-semibold text-gold-300 hover:text-gold-200">
                Mark all read
              </button>
            )}
          </div>
          <ul className="max-h-96 overflow-y-auto p-2">
            {notifications.map((n) => {
              const m = memberById(n.memberId);
              const Icon = notifIcon[n.kind] ?? Bell;
              return (
                <li key={n.id}>
                  <Link
                    href={n.kind === "message" || n.kind === "photo" ? `/app/messages?c=${n.memberId}` : n.kind === "request" ? "/app/messages?tab=requests" : "/app/discover"}
                    onClick={() => setOpen(false)}
                    className="flex items-center gap-3 rounded-2xl p-3 transition-colors hover:bg-white/5"
                  >
                    <span className="relative h-11 w-11 shrink-0 overflow-hidden rounded-full">
                      {m && <MemberArt seed={m.art[0]} />}
                      <span className="absolute -bottom-0.5 -right-0.5 flex h-5 w-5 items-center justify-center rounded-full border-2 border-plum-900 bg-gold-300 text-plum-950">
                        <Icon size={10} />
                      </span>
                    </span>
                    <span className="min-w-0 flex-1 text-sm leading-snug text-cream-300">
                      <strong className="text-cream-50">{m?.name}</strong> {n.text}
                      <span className="mt-0.5 block text-xs text-cream-500">{n.at}</span>
                    </span>
                    {!n.read && <span className="h-2 w-2 shrink-0 rounded-full bg-gold-300" />}
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </div>
  );
}

function AccountMenu() {
  const session = useSession();
  const router = useRouter();
  const toast = useToast();
  const { profile } = useAppData();
  const [open, setOpen] = useState(false);
  const ref = useOutsideClose(open, () => setOpen(false));
  if (!session) return null;

  const signOut = async () => {
    setOpen(false);
    await logout();
    navigator.serviceWorker?.controller?.postMessage("CLEAR_CACHES");
    toast({ tone: "success", title: "Signed out", body: "See you soon." });
    router.replace("/login");
  };

  const photo = profile.photos.find((p) => !p.private && p.status === "live");

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-label="Account menu"
        aria-expanded={open}
        className="flex items-center gap-2 rounded-full p-1 pr-1 transition-colors hover:bg-white/5 xl:pr-3"
      >
        <Avatar name={session.displayName} url={photo?.url} />
        <span className="hidden max-w-28 truncate text-sm font-semibold text-cream-50 xl:inline">{session.displayName}</span>
        {session.ageVerified && <BadgeCheck size={16} className="hidden text-gold-300 xl:inline" aria-label="Verified" />}
      </button>
      {open && (
        <div className="absolute right-0 top-full mt-2 w-64 border border-white/10 bg-plum-900/95 backdrop-blur-xl animate-[toast-in_0.35s_both] overflow-hidden rounded-3xl p-2 shadow-2xl">
          <div className="px-3 pb-3 pt-2">
            <p className="truncate font-semibold text-cream-50">{session.displayName}</p>
            <p className="truncate text-xs text-cream-500">
              {session.email} · {isPremium(session) ? "Premium" : "Free plan"}
            </p>
            {session.shared?.status === "active" && <p className="mt-0.5 truncate text-xs text-gold-300">{session.shared.kind === "couple" ? "Couple" : "Group"}: {session.shared.name}</p>}
          </div>
          {[
            { href: "/app/profile", label: "My profile", icon: User },
            { href: "/app/profile?tab=privacy", label: "Privacy & settings", icon: Lock },
            { href: "/app/wallet", label: `Wallet · ${session.credits ?? 0} credits`, icon: Wallet },
            ...(isPremium(session) ? [] : [{ href: "/app/wallet#premium", label: "Go Premium", icon: Sparkles }]),
            { href: "/safety", label: "Safety Centre", icon: ShieldCheck },
          ].map((l) => (
            <Link key={l.href} href={l.href} onClick={() => setOpen(false)} className="flex items-center gap-3 rounded-2xl px-3 py-2.5 text-sm font-medium text-cream-100 hover:bg-white/5">
              <l.icon size={18} className="text-gold-300" /> {l.label}
            </Link>
          ))}
          <button type="button" onClick={signOut} className="mt-1 flex w-full items-center gap-3 rounded-2xl px-3 py-2.5 text-sm font-medium text-heart-400 hover:bg-heart-500/10">
            <LogOut size={18} /> Sign out
          </button>
        </div>
      )}
    </div>
  );
}

export function Avatar({ name, size = 36, url }: { name: string; size?: number; url?: string }) {
  if (url)
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={url} alt="" className="shrink-0 rounded-full object-cover ring-2 ring-gold-300/60" style={{ width: size, height: size }} />;
  return (
    <span
      className="bg-gradient-gold flex shrink-0 items-center justify-center rounded-full font-display font-bold text-plum-950 ring-2 ring-gold-300/30"
      style={{ width: size, height: size, fontSize: size * 0.42 }}
    >
      {name.trim().charAt(0).toUpperCase() || "S"}
    </span>
  );
}
