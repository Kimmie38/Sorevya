import Image from "next/image";
import Link from "next/link";

type LogoProps = {
  size?: "sm" | "md";
  className?: string;
};

/** Brand lock-up: the "S" mark + SOREVYA wordmark (heart in the O, as in the logo). */
export function Logo({ size = "md", className = "" }: LogoProps) {
  const markH = size === "sm" ? 30 : 38;
  const text = size === "sm" ? "text-lg" : "text-xl sm:text-2xl";

  return (
    <Link href="/" aria-label="Sorevya home" className={`group inline-flex items-center gap-2.5 ${className}`}>
      <Image
        src="/brand/sorevya-mark.png"
        alt=""
        width={Math.round(markH * 1.24)}
        height={markH}
        priority
        className="drop-shadow-[0_0_14px_rgba(252,180,12,0.35)] transition-transform duration-300 group-hover:scale-105"
      />
      <span className={`whitespace-nowrap font-display font-semibold tracking-[0.08em] text-cream-50 ${text}`}>
        S
        <span className="relative inline-block">
          O
          <svg
            viewBox="0 0 24 24"
            className="absolute left-1/2 top-1/2 h-[0.34em] w-[0.34em] -translate-x-1/2 -translate-y-[42%] fill-gold-300"
            aria-hidden="true"
          >
            <path d="M12 21s-8-4.9-8-11a4.6 4.6 0 0 1 8-3 4.6 4.6 0 0 1 8 3c0 6.1-8 11-8 11Z" />
          </svg>
        </span>
        REVYA
      </span>
    </Link>
  );
}
