/**
 * Central landing-page content. Edit copy, plans and FAQs here
 * rather than inside components.
 *
 * Items marked TODO(client) are still open in PRD §20 and must be
 * confirmed with the client before launch.
 */

export const site = {
  name: "Sorevya",
  tagline: "Connect freely · Explore together",
  description:
    "Sorevya is a verified, members-only social and dating community for UK adults aged 18+: singles, couples and groups. Private by design, consent first.",
  url: process.env.NEXT_PUBLIC_SITE_URL ?? "https://www.sorevya.com", // TODO(client): confirm domain
  market: "United Kingdom",
  minAge: 18,
  supportEmail: "support@sorevya.com", // TODO(client)
  company: {
    legalName: "Sorevya Ltd", // TODO(client): registered company name
    registeredIn: "England & Wales",
    companyNumber: "[TBC]", // TODO(client)
    icoNumber: "[TBC]", // TODO(client): ICO data protection registration
  },
  routes: {
    register: "/register",
    login: "/login",
    terms: "/legal/terms",
    privacy: "/legal/privacy",
    cookies: "/legal/cookies",
    guidelines: "/community-guidelines",
    safety: "/safety",
    membership: "/membership",
    spark: "/spark",
    faq: "/faq",
    report: "/safety/report",
    ageAssurance: "/safety#age-verification",
  },
} as const;

export const navLinks = [
  { label: "Features", href: "/#features" },
  { label: "Spark AI", href: "/spark" },
  { label: "Safety", href: "/safety" },
  { label: "Membership", href: "/membership" },
  { label: "FAQ", href: "/faq" },
];

export type BillingCycle = "monthly" | "quarterly" | "annual";

export const billingCycles: { id: BillingCycle; label: string; months: number; note?: string }[] = [
  { id: "monthly", label: "Monthly", months: 1 },
  { id: "quarterly", label: "3 months", months: 3 },
  { id: "annual", label: "Annual", months: 12, note: "Best value" },
];

/**
 * Premium prices in GBP, VAT inclusive, per billing period.
 * TODO(client): set real prices. While null, the page shows
 * "Pricing announced at launch" instead of a figure.
 */
export const premiumPricing: Record<BillingCycle, number | null> = {
  monthly: null,
  quarterly: null,
  annual: null,
};

/** TODO(client): premium feature list is still to be confirmed (PRD §6.12, §20). */
export const plans = {
  free: {
    name: "Free",
    blurb: "Everything you need to get started and meet people.",
    features: [
      "Single, couple or group profile",
      "Age verification & verified badge",
      "Search and distance-based discovery",
      "Join communities, posts & listings",
      "Private messaging with your connections",
      "3 Spark AI suggestions a day",
    ],
  },
  premium: {
    name: "Premium",
    blurb: "More reach, more control and unlimited Spark.",
    features: [
      "Everything in Free",
      "Unlimited Spark AI wingman",
      "Advanced filters & saved searches",
      "Unlimited connection requests",
      "See who viewed your profile",
      "Incognito browsing",
      "Priority placement in discovery",
    ],
  },
};

export type FaqCategory = "General" | "Safety & privacy" | "Membership & billing" | "Spark AI" | "App & account";

export const faqCategories: FaqCategory[] = ["General", "Safety & privacy", "Membership & billing", "Spark AI", "App & account"];

export const faqs: { q: string; a: string; category: FaqCategory; featured?: boolean }[] = [
  {
    category: "General",
    featured: true,
    q: "Who can join Sorevya?",
    a: "Sorevya is for adults aged 18 and over in the United Kingdom. Singles, couples and groups are all welcome. Everyone on a couple or group profile must verify their age and agree to be listed.",
  },
  {
    category: "General",
    featured: true,
    q: "Can I join as a couple?",
    a: "Absolutely. One partner creates the profile and invites the other. The joint profile goes live once both of you have verified and agreed, and either of you can withdraw consent at any time.",
  },
  {
    category: "General",
    q: "How do group profiles work?",
    a: "A group profile is created by one member who invites the others. Every participant must verify their age and accept the invitation before the group appears in discovery, and anyone can leave the group at any time.",
  },
  {
    category: "General",
    q: "What are communities and listings?",
    a: "Communities are spaces built around shared interests, from socials and travel to live music. Members can post and create listings for meet-ups and events, all subject to our community guidelines and moderation. Commercial or paid sexual services are not allowed.",
  },
  {
    category: "Safety & privacy",
    featured: true,
    q: "Why do I need to verify my age?",
    a: "Ticking an 18+ box isn't enough to keep a community like ours safe. We use a certified third-party age-assurance provider, typically a quick selfie age estimate or an ID check, and we only keep the result (passed or not), not copies of your documents.",
  },
  {
    category: "Safety & privacy",
    featured: true,
    q: "Are my private photos really private?",
    a: "Yes. Private photos are never shown on public profiles and never sit on a public link. They can only be shared between two verified adults, and only after the other person accepts your request. Every image is scanned before it is delivered, and blocking someone removes their access to anything you've shared.",
  },
  {
    category: "Safety & privacy",
    q: "Will other members see where I live?",
    a: "No. Discovery shows an approximate distance in miles, never your exact location. You can make your location less precise or hide it completely.",
  },
  {
    category: "Safety & privacy",
    q: "What if someone shares an image of me without my consent?",
    a: "Report it straight away using the report button on the image or from our Safety Centre. Non-consensual image reports get urgent review: the image is removed, the account is suspended, evidence is kept securely and we escalate to the authorities where required. You can also contact the UK Revenge Porn Helpline or use StopNCII.org for support.",
  },
  {
    category: "Safety & privacy",
    q: "Can I stop someone from seeing me?",
    a: "Yes. Blocking someone hides your profile from them and stops all contact. You can also hide from specific members, hide your profile in certain areas, or browse incognito with Premium.",
  },
  {
    category: "Membership & billing",
    featured: true,
    q: "Is it free?",
    a: "Yes. Creating a profile, verifying and meeting people is free. Premium adds extras such as unlimited Spark, advanced filters and incognito browsing, billed monthly, every three months or annually.",
  },
  {
    category: "Membership & billing",
    q: "How do I cancel Premium?",
    a: "Cancel any time from your dashboard under Subscription. You keep Premium until the end of the period you've paid for, and you won't be charged again.",
  },
  {
    category: "Membership & billing",
    q: "Is my payment information safe?",
    a: "Payments are processed by a secure, regulated payment provider. Sorevya never sees or stores your full card details.",
  },
  {
    category: "Spark AI",
    q: "What is Spark?",
    a: "Spark is your built-in AI wingman. It suggests openers based on someone's public profile, helps you reply when you're stuck, and polishes your bio. It never sends anything for you, and it never sees your photos.",
  },
  {
    category: "Spark AI",
    q: "What does Spark see?",
    a: "Only what it needs: the other member's public profile and, if you ask for reply ideas, the last few messages in that chat with names, numbers and locations removed. Spark never sees photos, and nothing is used to train public AI models.",
  },
  {
    category: "Spark AI",
    q: "How many Spark suggestions do I get?",
    a: "Free members get a daily allowance of suggestions. Premium members get unlimited Spark.",
  },
  {
    category: "App & account",
    q: "Is there an app?",
    a: "Sorevya works as an installable web app. On iPhone, open the site in Safari, tap Share, then 'Add to Home Screen'. On Android, tap 'Install app' in Chrome. You get the full app experience, including notifications, with no app store needed.",
  },
  {
    category: "App & account",
    q: "How do I delete my account?",
    a: "You can delete your account from your dashboard at any time. Your profile disappears immediately and your data is deleted in line with our Privacy Policy.",
  },
];
