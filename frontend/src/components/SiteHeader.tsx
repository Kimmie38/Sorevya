"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { Logo } from "./Logo";
import { Menu, X } from "./icons";
import { InstallButton } from "./pwa/InstallButton";
import { navLinks, site } from "@/lib/site";

export function SiteHeader() {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const isActive = (href: string) => !href.includes("#") && pathname === href;
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 12);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  // Close the mobile menu after navigating
  useEffect(() => setOpen(false), [pathname]);

  // Lock body scroll while the mobile menu is open
  useEffect(() => {
    document.body.style.overflow = open ? "hidden" : "";
    return () => {
      document.body.style.overflow = "";
    };
  }, [open]);

  return (
    <header
      className={`fixed inset-x-0 top-0 z-40 animate-fade-in transition-all duration-300 ${
        scrolled || open ? "border-b border-white/5 bg-plum-950/80 backdrop-blur-xl" : "bg-transparent"
      }`}
    >
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-5 sm:h-20 sm:px-8">
        <Logo />

        <nav aria-label="Main" className="hidden items-center gap-8 lg:flex">
          {navLinks.map((l) => (
            <Link
              key={l.href}
              href={l.href}
              aria-current={isActive(l.href) ? "page" : undefined}
              className={`group relative py-1 text-sm font-medium transition-colors hover:text-gold-300 ${
                isActive(l.href) ? "text-gold-300" : "text-cream-300"
              }`}
            >
              {l.label}
              <span
                aria-hidden="true"
                className={`absolute -bottom-0.5 left-0 h-px w-full origin-left bg-gold-300 transition-transform duration-300 group-hover:scale-x-100 ${
                  isActive(l.href) ? "scale-x-100" : "scale-x-0"
                }`}
              />
            </Link>
          ))}
        </nav>

        <div className="hidden items-center gap-3 lg:flex">
          <InstallButton variant="link" className="mr-1" />
          <Link
            href={site.routes.login}
            className="rounded-full px-4 py-2 text-sm font-semibold text-cream-100 transition-colors hover:text-gold-300"
          >
            Log in
          </Link>
          <Link
            href={site.routes.register}
            className="bg-gradient-gold btn-shine rounded-full px-5 py-2.5 text-sm font-bold text-plum-950 shadow-[0_8px_30px_-8px_rgba(252,156,12,0.6)] transition-transform hover:-translate-y-0.5"
          >
            Join free
          </Link>
        </div>

        <div className="flex items-center gap-1 lg:hidden">
          <InstallButton variant="pill" className="mr-1" />
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          className="inline-flex h-11 w-11 items-center justify-center rounded-full text-cream-100 hover:bg-white/5 lg:hidden"
          aria-expanded={open}
          aria-controls="mobile-menu"
          aria-label={open ? "Close menu" : "Open menu"}
        >
          {open ? <X /> : <Menu />}
        </button>
        </div>
      </div>

      {/* Mobile menu */}
      <div
        id="mobile-menu"
        className={`overflow-hidden transition-[max-height] duration-300 lg:hidden ${open ? "max-h-[32rem]" : "max-h-0"}`}
      >
        <nav aria-label="Mobile" className="flex flex-col gap-1 px-5 pb-6 pt-2">
          {navLinks.map((l) => (
            <Link
              key={l.href}
              href={l.href}
              onClick={() => setOpen(false)}
              className={`rounded-xl px-3 py-3 text-base font-medium hover:bg-white/5 ${isActive(l.href) ? "text-gold-300" : "text-cream-100"}`}
            >
              {l.label}
            </Link>
          ))}
          <div className="mt-3 grid grid-cols-2 gap-3">
            <Link
              href={site.routes.login}
              className="rounded-full border border-white/15 py-3 text-center text-sm font-semibold text-cream-100"
            >
              Log in
            </Link>
            <Link
              href={site.routes.register}
              className="bg-gradient-gold rounded-full py-3 text-center text-sm font-bold text-plum-950"
            >
              Join free
            </Link>
          </div>
        </nav>
      </div>
    </header>
  );
}
