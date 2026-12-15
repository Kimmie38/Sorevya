"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { faqCategories, faqs, type FaqCategory } from "@/lib/site";
import { SectionHeading } from "./SectionHeading";
import { ArrowRight, ChevronDown } from "./icons";
import { Reveal } from "./motion/Reveal";

type Item = (typeof faqs)[number];

/** Smoothly animated accordion (grid-rows 0fr → 1fr). */
export function Accordion({ items, defaultOpen = 0 }: { items: Item[]; defaultOpen?: number | null }) {
  const [open, setOpen] = useState<number | null>(defaultOpen);

  return (
    <div className="divide-y divide-white/[0.07] rounded-3xl border border-white/[0.07] bg-plum-900/60">
      {items.map((f, i) => {
        const isOpen = open === i;
        const id = `faq-${i}-${f.q.length}`;
        return (
          <div key={f.q} className={`px-6 transition-colors duration-300 sm:px-8 ${isOpen ? "bg-white/[0.02]" : ""}`}>
            <h3>
              <button
                type="button"
                aria-expanded={isOpen}
                aria-controls={id}
                onClick={() => setOpen(isOpen ? null : i)}
                className="flex w-full items-center justify-between gap-6 py-5 text-left font-semibold text-cream-50 transition-colors hover:text-gold-200"
              >
                {f.q}
                <span
                  className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full border transition-all duration-500 ${
                    isOpen ? "rotate-180 border-gold-300 bg-gold-300 text-plum-950" : "border-white/10 text-gold-300"
                  }`}
                >
                  <ChevronDown size={18} />
                </span>
              </button>
            </h3>
            <div
              id={id}
              role="region"
              className={`grid transition-[grid-template-rows,opacity] duration-500 ease-out ${isOpen ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0"}`}
            >
              <div className="overflow-hidden">
                <p className="pb-6 pr-10 text-[15px] leading-relaxed text-cream-300">{f.a}</p>
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}

/** Landing-page FAQ teaser: featured questions + link to /faq. */
export function FaqTeaser() {
  const featured = faqs.filter((f) => f.featured);
  return (
    <section id="faq" className="relative py-20 sm:py-24">
      <div className="mx-auto max-w-3xl px-5 sm:px-8">
        <Reveal>
          <SectionHeading eyebrow="FAQ" title="Questions, answered" />
        </Reveal>
        <Reveal delay={150} className="mt-14">
          <Accordion items={featured} />
        </Reveal>
        <Reveal delay={250} className="mt-8 text-center">
          <Link href="/faq" className="group inline-flex items-center gap-2 text-sm font-semibold text-gold-200 hover:text-gold-100">
            See all questions
            <ArrowRight size={16} className="transition-transform group-hover:translate-x-1" />
          </Link>
        </Reveal>
      </div>
    </section>
  );
}

/** Full FAQ with category tabs and search (used on /faq). */
export function FaqBrowser() {
  const [cat, setCat] = useState<FaqCategory | "All">("All");
  const [query, setQuery] = useState("");

  const results = useMemo(() => {
    const q = query.trim().toLowerCase();
    return faqs.filter(
      (f) => (cat === "All" || f.category === cat) && (!q || f.q.toLowerCase().includes(q) || f.a.toLowerCase().includes(q)),
    );
  }, [cat, query]);

  return (
    <div>
      <div className="relative">
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search questions…"
          aria-label="Search questions"
          className="w-full rounded-full border border-white/10 bg-plum-900/80 px-6 py-4 text-cream-50 placeholder:text-cream-500 focus:border-gold-300/60 focus:outline-none"
        />
      </div>

      <div role="tablist" aria-label="FAQ categories" className="mt-6 flex flex-wrap justify-center gap-2">
        {(["All", ...faqCategories] as const).map((c) => (
          <button
            key={c}
            role="tab"
            type="button"
            aria-selected={cat === c}
            onClick={() => setCat(c)}
            className={`rounded-full px-4 py-2 text-sm font-semibold transition-all duration-300 ${
              cat === c ? "bg-gradient-gold scale-105 text-plum-950" : "border border-white/10 text-cream-300 hover:border-gold-300/40 hover:text-cream-50"
            }`}
          >
            {c}
          </button>
        ))}
      </div>

      <div key={`${cat}-${query}`} className="mt-10 animate-fade-up">
        {results.length ? (
          <Accordion items={results} defaultOpen={null} />
        ) : (
          <p className="rounded-3xl border border-white/[0.07] bg-plum-900/60 p-10 text-center text-cream-300">
            No questions match that. Try another word, or contact us from the Safety Centre.
          </p>
        )}
      </div>
    </div>
  );
}

/** FAQPage structured data for search engines. */
export function FaqJsonLd() {
  return (
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{
        __html: JSON.stringify({
          "@context": "https://schema.org",
          "@type": "FAQPage",
          mainEntity: faqs.map((f) => ({
            "@type": "Question",
            name: f.q,
            acceptedAnswer: { "@type": "Answer", text: f.a },
          })),
        }),
      }}
    />
  );
}
