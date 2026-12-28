const rowA = [
  "Socials & meet-ups",
  "Speed-dating nights",
  "Live music",
  "Dinner dates",
  "Weekend getaways",
  "Festivals",
  "Wellness & spa",
  "Dance & clubbing",
  "Travel buddies",
  "Board-game nights",
];

const rowB = [
  "Verified singles",
  "Couples & groups",
  "Like-minded locals",
  "Lagos",
  "London",
  "Abuja",
  "Accra",
  "New York",
  "Johannesburg",
  "Toronto",
  "Nairobi",
  "Manchester",
  "Dubai",
];

function Row({ items, reverse = false, accent }: { items: string[]; reverse?: boolean; accent: "gold" | "royal" }) {
  const doubled = [...items, ...items];
  return (
    <div className="marquee relative flex overflow-hidden [mask-image:linear-gradient(90deg,transparent,black_12%,black_88%,transparent)]">
      <ul className={`marquee-track flex shrink-0 gap-3 pr-3 ${reverse ? "animate-marquee-reverse" : "animate-marquee"}`}>
        {doubled.map((t, i) => (
          <li
            key={i}
            aria-hidden={i >= items.length}
            className={`flex shrink-0 items-center gap-2 whitespace-nowrap rounded-full border px-5 py-2.5 text-sm font-medium ${
              accent === "gold"
                ? "border-gold-300/20 bg-gold-300/[0.06] text-gold-100"
                : "border-royal-300/25 bg-royal-500/10 text-royal-200"
            }`}
          >
            <span className={`h-1.5 w-1.5 rounded-full ${accent === "gold" ? "bg-gold-300" : "bg-royal-300"}`} />
            {t}
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Two infinitely scrolling rows of interests and cities around the world. */
export function Marquee() {
  return (
    <section aria-label="Interests and places on Sorevya" className="relative space-y-3 py-10">
      <Row items={rowA} accent="gold" />
      <Row items={rowB} accent="royal" reverse />
    </section>
  );
}
