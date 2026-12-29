# Sorevya: Web Platform + PWA

Landing page for **Sorevya**, a verified adult social & dating community (UK launch).
Built with **Next.js (App Router) + TypeScript + Tailwind CSS v4**.

This app lives in `frontend/`; run all commands below from this folder. The
backend will live in `../backend` (see [`../backend/README.md`](../backend/README.md)).

## Getting started

```bash
npm install
npm run dev        # http://localhost:3000
npm run build && npm start
```

Requires Node.js 20+.

## Pages

| Route | What's on it |
|---|---|
| `/` `/membership` `/safety` `/ai` `/faq` | Marketing site (`app/(marketing)`, shared header/footer) |
| `/login` `/register` | One glowing card (`components/auth/AuthFlip.tsx`). "Sign up" / "Sign in" sweeps the colour panel across the card, blurs the old form out and slides the new one in, and updates the URL without a reload. Register: profile type, name, email, DOB (18+ check), password strength, consent. Login: lockout countdown, Caps Lock warning |
| `/verify-email` | 6-digit code boxes (paste, auto-advance, auto-submit), resend timer, confetti |
| `/forgot-password` `/reset-password` | Reset request + new password with strength meter |
| `/verify-age` | Age check: selfie (live camera, oval guide, countdown) or photo ID, processing, verified badge |
| `/app` | Home feed (Moments): share a photo from your day (Everyone / Matches only, safety-check state), "People for you" strip with match %, photo posts with interests + looking-for, likes (double-tap), comments, connect/message, hide/report; "Someone you might like" cards; setup progress; desktop side column |
| `/app/match` | Find your match: swipe **up = like**, **down = pass**, **left/right = browse** (never auto-advances). Buttons + arrow keys too, match % from shared interests / looking-for / distance, goal filter, "It's a match!" screen |
| `/app/discover` | (Grid view, linked from Match) Member grid with distance / age / verified / online / interest filters, search, likes, full profile sheet (connect, AI opener, report, block) |
| `/app/messages` | Inbox + requests tab; chat with typing indicator, read ticks, private-photo requests (accept/decline), blurred private photos with a 10-second watermarked viewer, in-chat Sorevya AI suggestions, "this might come across as pushy" check, mute/report/block. Full-screen on phones |
| `/app/ai` | Sorevya AI: openers, reply help, bio writer, message coach (score ring), 3-a-day free counter |
| `/app/profile` | Profile strength, Moments tab (your posts, change who sees each one), bio/prompts/interests/looking-for editor, public + private photo grids with safety-scan state, privacy settings (location precision, online status, read receipts, who can message, who can see my moments, incognito, blocked list, data export, delete account) |

Login/register live in `app/(entry)` on the full-screen `AuthStage`; the other auth pages live in `app/(auth)` with the split-screen `AuthShell`. Interests and partner invites are now collected after sign-up (invites on the app home). The app lives in `app/app` inside `AppShell`
(sidebar on desktop, bottom tabs on mobile).

## The mock API (important)

There's no backend yet, so `src/lib/auth/api.ts` **simulates** every call. Each function has the suggested
endpoint in a comment; replace the bodies with `fetch` calls and the pages keep working. `DEMO_MODE` shows the
demo hints on screen: set it to `false` when the API is live. The demo session lives in `localStorage`; in
production the session must be an httpOnly cookie set by the API.

Demo tips: any email logs in except password `wrong`; email code `246810`; age check always passes.

App data (members, chats, likes, requests) is sample data in `src/lib/mock/data.ts`, held in memory by
`components/app/AppData.tsx` (resets on reload). Sample moments live in `src/lib/mock/posts.ts`; the match score is in `src/lib/match.ts` (move it server-side). Sorevya AI suggestions come from templates in `src/lib/ai/mock.ts`.
Every action is commented with the API endpoint that will replace it.

## PWA (installable on phone and laptop)

- `public/sw.js`: service worker. Caches only public pages and static assets, shows `public/offline.html` when
  offline, handles push notifications. **Never** caches `/api`, `/media`, `/private`, `/app` or `/admin`, so
  private photos are never stored on devices. Bump `VERSION` on deploys that change cached files.
- `components/pwa/InstallProvider.tsx`: registers the service worker, captures the browser's install prompt,
  detects iPhone, and surfaces "update available".
- `InstallBanner` (slides up after 12s, snoozes 7 days), `InstallButton` (header, final CTA, app sidebar, app home)
  and an iPhone "Share → Add to Home Screen" steps sheet.
- `app/manifest.ts`: opens at `/app`, with Find your match / Messages / Safety shortcuts.
- Install needs **HTTPS** (or `localhost`). To test on your phone during development, use `npm run build && npm start`
  behind an HTTPS tunnel, or deploy to a preview URL.

## Structure

```
src/
  app/
    layout.tsx            # fonts, SEO, providers (install, toasts), age gate
    (marketing)/          # landing + membership, safety, spark, faq (header/footer layout)
    (auth)/               # login, register, verify-email, forgot/reset, verify-age, invite
    app/                  # signed-in app (AppShell)
    manifest.ts           # PWA manifest
    globals.css           # Tailwind v4 brand tokens + animation keyframes
  components/
    motion/
      Reveal.tsx          # scroll-reveal wrapper (up / left / right / zoom, stagger via delay)
      ScrollProgress.tsx  # gold reading-progress bar
      Particles.tsx       # rising hearts & sparkles (pure CSS)
      SpotlightCard.tsx   # card glow that follows the pointer
      useTypewriter.ts    # typing / erasing text hook
    HeroPhone.tsx         # auto-swiping profile cards + typing Spark chip
    SparkDemo.tsx         # interactive Spark chat (tones + suggestions)
    Faq.tsx               # Accordion, FaqTeaser, FaqBrowser (search + tabs), FaqJsonLd
    Membership.tsx        # PricingPlans (sliding toggle) + MembershipTeaser
    Safety.tsx            # pillars + SafetyTeaser
    Marquee.tsx, PageHero.tsx, SectionHeading.tsx, ...
  components/auth/        # AuthShell, fields (TextField, PasswordField, OtpInput, Stepper…), DemoHint
  components/app/         # AppShell, AppHome
  components/pwa/         # InstallProvider, InstallBanner, InstallButton
  components/ui/          # Toast, Confetti
  lib/auth/               # api.ts (mock), session.ts, useSession.ts, validation.ts
  lib/site.ts             # ALL copy, plans, prices, FAQs, routes: edit here
```

## Animation

- Entrance: hero text fades up in sequence; the "Explore together." gold shimmer travels continuously.
- Scroll: sections and cards reveal as you scroll (`<Reveal>`), with staggered delays; step connector lines draw themselves.
- Ambient: orbiting glows, rising hearts/sparkles, infinite interest marquee (pauses on hover).
- Interaction: button shine sweep, card spotlight + lift, animated accordion, sliding billing pill, nav underline.
- Live demos: the hero phone swipes through single / couple / group profiles with a "LIKE" stamp; Spark types suggestions.
- Accessibility: every animation switches off under `prefers-reduced-motion`, and reveal styles only apply once JS has
  loaded (`<html class="js">`), so content is never hidden from crawlers or no-JS visitors.

## Brand palette (from the logo)

| Token | Hex | Use |
|---|---|---|
| `plum-950` | `#0b0310` | page background |
| `plum-900` / `plum-850` | `#13051b` / `#1a0824` | cards, surfaces |
| `royal-600` / `royal-400` | `#6c0c84` / `#9c0cb4` | purple ribbon, secondary buttons |
| `gold-300` / `gold-400` / `gold-500` | `#fccc0c` / `#fcb40c` / `#fc9c0c` | primary accent, CTAs |
| `ember-500` | `#e46c0c` | gradient tail |
| `heart-500` | `#f80c23` | heart, 18+ notices |
| `cream-100` | `#fbf7f0` | body text |

Utilities: `text-gradient-gold`, `text-gradient-royal`, `bg-gradient-gold`, `bg-gradient-royal`, `glass`, `ring-gold-soft`.
Fonts: **Cinzel** (display, matches the wordmark) and **Montserrat** (body, matches the tagline).

## Open items (TODO(client) in `src/lib/site.ts`)

- Premium prices (page shows "Launch pricing soon" until set) and final premium feature list
- Domain, support email, registered company name/number, ICO registration number
- Pages linked but not yet built: `/register`, `/login`, `/safety`, `/legal/*`, `/community-guidelines`

## Notes

- **Age gate ≠ age assurance.** `AgeGate` is only the 18+ confirmation (PRD §6.1). Real age assurance
  runs after sign-up via the third-party provider. The gate stores a `sorevya_age_ok` cookie so
  middleware can enforce it server-side later.
- **PWA:** manifest, icons and theme colour are in place. The service worker (offline + push) comes with the
  app shell. Private media must **never** be cached by the service worker.
- Profile art in the hero is abstract SVG: no real people's photos are used.

## Photo credits

Demo photos (members, moments, landing page) are from [Unsplash](https://unsplash.com) under the [Unsplash License](https://unsplash.com/license), loaded from `images.unsplash.com`. The list is in `src/lib/photos.ts`. If a photo fails to load, the brand illustration shows instead. Swap these for real member uploads before launch.

## Demo mode vs the real API

The site runs on demo data until you switch it to the API (`../backend`):

| Variable (Netlify → Site configuration → Environment variables) | Value |
|---|---|
| `NEXT_PUBLIC_DEMO_MODE` | `false` to use the real API (leave unset for demo data in the member app) |
| `API_ORIGIN` | Where the API runs, e.g. `https://api.sorevya.co.uk` (local: `http://localhost:4000`). `/api/*` and `/media/*` on this site are forwarded there, so the login cookie stays first-party. |
| `NEXT_PUBLIC_WS_URL` | Live chat socket, e.g. `wss://api.sorevya.co.uk/api/ws` (needed on Netlify: its forwarding can't carry WebSockets) |
| `NEXT_PUBLIC_API_URL` | Leave empty (only set it if you call the API directly instead of forwarding) |

Local: put these in `frontend/.env.local` (not committed) and run `npm run dev`, or in one line: `NEXT_PUBLIC_DEMO_MODE=false API_ORIGIN=http://localhost:4000 NEXT_PUBLIC_WS_URL=ws://localhost:4000/api/ws npm run dev` with the backend running.

**Admin area (`/admin`).** Separate from the member app, with nothing linking the two. Staff (role `moderator` or `admin`) log in on the normal `/login` page and land there; members who try the address are sent to `/app`, and anyone signed out to `/login`. `src/proxy.ts` checks the role with the API before any admin page is served (it needs `API_ORIGIN`), and every `/api/admin` route checks it again. Staff never see the email check, age check or set-up screens, and can't use the member app. They're signed out after 5 minutes without activity (one-minute warning first), after 8 hours at most, and when the browser closes; the API enforces this (`STAFF_IDLE_MINUTES`, `STAFF_SESSION_HOURS` in `backend/.env`). Make your first admin with the backend seed script (`ADMIN_EMAIL` and `ADMIN_PASSWORD` in `backend/.env`, then `npm run seed`). The admin area always shows the live database: it has no demo version, so it needs the backend running.
