import type { ReactNode } from "react";
import { ScrollProgress } from "@/components/motion/ScrollProgress";
import { SiteFooter } from "@/components/SiteFooter";
import { SiteHeader } from "@/components/SiteHeader";

/** Public marketing pages: shared header, footer and reading-progress bar. */
export default function MarketingLayout({ children }: { children: ReactNode }) {
  return (
    <>
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[60] focus:rounded-full focus:bg-gold-300 focus:px-4 focus:py-2 focus:text-plum-950"
      >
        Skip to content
      </a>
      <ScrollProgress />
      <SiteHeader />
      <main id="main" className="overflow-x-hidden">
        {children}
      </main>
      <SiteFooter />
    </>
  );
}
