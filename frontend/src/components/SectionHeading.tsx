import type { ReactNode } from "react";

export function SectionHeading({
  eyebrow,
  title,
  body,
  align = "center",
}: {
  eyebrow: string;
  title: ReactNode;
  body?: string;
  align?: "center" | "left";
}) {
  const a = align === "center" ? "mx-auto text-center" : "text-left";
  return (
    <div className={`max-w-2xl ${a}`}>
      <p className="text-xs font-bold uppercase tracking-[0.25em] text-gold-300">{eyebrow}</p>
      <h2 className="mt-4 font-display text-3xl font-semibold leading-tight tracking-wide text-cream-50 sm:text-4xl lg:text-[2.75rem]">
        {title}
      </h2>
      {body && <p className="mt-5 text-base leading-relaxed text-cream-300 sm:text-lg">{body}</p>}
    </div>
  );
}
