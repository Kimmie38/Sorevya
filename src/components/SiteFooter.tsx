import Link from "next/link";
import { site } from "@/lib/site";
import { Logo } from "./Logo";

const columns = [
  {
    title: "Sorevya",
    links: [
      { label: "Features", href: "/#features" },
      { label: "Spark AI", href: "/spark" },
      { label: "Membership", href: "/membership" },
      { label: "FAQ", href: "/faq" },
    ],
  },
  {
    title: "Safety",
    links: [
      { label: "Safety Centre", href: site.routes.safety },
      { label: "Meeting safely", href: "/safety#meeting-safely" },
      { label: "Age verification", href: site.routes.ageAssurance },
      { label: "Report content", href: site.routes.report },
      { label: "Community guidelines", href: site.routes.guidelines },
    ],
  },
  {
    title: "Legal",
    links: [
      { label: "Terms of Service", href: site.routes.terms },
      { label: "Privacy Policy", href: site.routes.privacy },
      { label: "Cookie Policy", href: site.routes.cookies },
    ],
  },
];

export function SiteFooter() {
  const year = new Date().getFullYear();

  return (
    <footer className="border-t border-white/[0.06] bg-plum-950">
      <div className="mx-auto max-w-7xl px-5 py-16 sm:px-8">
        <div className="grid gap-12 lg:grid-cols-[1.3fr_2fr]">
          <div>
            <Logo />
            <p className="mt-5 max-w-sm text-sm leading-relaxed text-cream-500">{site.description}</p>
            <p className="mt-6 inline-flex items-center gap-2 rounded-full border border-heart-500/40 bg-heart-500/10 px-3.5 py-1.5 text-xs font-bold text-heart-400">
              18+ ONLY
            </p>
          </div>

          <div className="grid grid-cols-2 gap-10 sm:grid-cols-3">
            {columns.map((col) => (
              <div key={col.title}>
                <h3 className="text-xs font-bold uppercase tracking-[0.2em] text-gold-300">{col.title}</h3>
                <ul className="mt-5 space-y-3">
                  {col.links.map((l) => (
                    <li key={l.label}>
                      <Link href={l.href} className="text-sm text-cream-300 transition-colors hover:text-cream-50">
                        {l.label}
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </div>

        <div className="mt-14 space-y-3 border-t border-white/[0.06] pt-8 text-xs leading-relaxed text-cream-500">
          <p>
            Sorevya is a members-only community for adults aged {site.minAge} and over. All members must complete age
            verification before accessing private features. If you see something that worries you,{" "}
            <Link href={site.routes.report} className="text-gold-300 underline-offset-2 hover:underline">
              report it
            </Link>
            .
          </p>
          <p>
            © {year} {site.company.legalName}. Registered in {site.company.registeredIn}, company no.{" "}
            {site.company.companyNumber}. ICO registration {site.company.icoNumber}.
          </p>
        </div>
      </div>
    </footer>
  );
}
