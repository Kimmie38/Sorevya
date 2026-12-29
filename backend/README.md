# Sorevya API

Node.js 22 + TypeScript (Fastify), PostgreSQL 16, Docker. It serves the Next.js app in `../frontend`.

## Run it locally

```bash
cd backend
cp .env.example .env                              # defaults work for local dev
docker compose -f docker-compose.dev.yml up -d    # Postgres on localhost:5432
# no Docker? with PostgreSQL installed, use  npm run db:start  and port 5433 in DATABASE_URL
npm install
npm run migrate                                   # creates the tables
npm run seed -- --demo                            # optional: admin (from .env) + 12 fictional members
npm run dev                                       # http://localhost:4000/api/health
```

- **Email codes** are printed in this terminal while `MAIL_DRIVER=console`.
- **Age checks** pass straight away while `AGE_PROVIDER=dev` (the server refuses to start like that in production).
- **Demo members** all use the password `DemoPass123!`.
- **A full set of dummy data** (240 members and a year of activity, for the site and the admin charts): `npm run demo:add`. `npm run demo:clear` removes all of it and keeps real accounts. Both only work on a database on your own computer.
- `npm test` runs the unit tests (passwords, age, country rules, AI fallback, photo processing). `npm run typecheck` checks types. Set `TEST_DATABASE_URL` to a migrated, throwaway database to also run the money and admin tests (`*.db.test.ts`).
- Commit the `package-lock.json` that `npm install` creates. The Docker build uses it.

## Deploy (UK VPS)

1. **Server.** Get a VPS in a UK region (e.g. Hetzner/DigitalOcean London). Install Docker, then clone the repo.
2. **Settings.** In `backend/`, run `cp .env.example .env` and set at least:
   - `POSTGRES_PASSWORD`
   - `API_DOMAIN=api.sorevya.co.uk`
   - `APP_URL=https://sorevya.co.uk`
   - `COOKIE_DOMAIN=.sorevya.co.uk`
   - `MAIL_DRIVER=resend` and `RESEND_API_KEY`
   - `VERIFIER_SECRET` and `AGE_REVIEW_KEY` (`openssl rand -base64 32` for each)
   - `ADMIN_EMAIL` and `ADMIN_PASSWORD`
3. **Start it.** Run `docker compose up -d --build`. Migrations run automatically when the API container starts.
4. **First admin.** Run `docker compose exec api node dist/seed.js`. It uses `ADMIN_EMAIL` + `ADMIN_PASSWORD` from `.env`. Remove the password from `.env` afterwards.
5. **Cloudflare.** Add an `api` DNS record pointing at the VPS, with the orange cloud (proxied) on. Set SSL mode to **Full (strict)**.
6. **Firewall.** Lock ports 80/443 to [Cloudflare's IP ranges](https://www.cloudflare.com/ips/) only. Country blocking trusts Cloudflare's `CF-IPCountry` header, so nobody may reach the server directly.
7. **Frontend.** Put the frontend on `sorevya.co.uk` (Netlify custom domain) and the API on `api.sorevya.co.uk`. Being on the same site lets the login cookie work. `*.netlify.app` preview URLs can't share it.
8. **Backups.** Back up the `pgdata` and `uploads` volumes every night. For example, run `pg_dump` and rsync it to storage in another UK location.

## How it works

| Area | What it does |
|---|---|
| Sessions | Random token in an httpOnly, `Secure`, `SameSite=Lax` cookie. Only a SHA-256 hash is stored. 30 days, or 1 day without "remember me". |
| Passwords | scrypt. Login locks for 1 minute after 5 misses, doubling up to 15 minutes. Same response for unknown emails. |
| CSRF | Every POST/PATCH/PUT/DELETE must come from an allowed `Origin` (`APP_URL` + `EXTRA_ORIGINS`). |
| Age | 18+ is checked at sign-up (UK date) and enforced by a database constraint. Then our **own age check** (`verifier/`): photo ID + live selfie with random head turns + face match, and the ID's date of birth must equal the sign-up one. Unsure results go to a moderator review queue (images encrypted, deleted on decision or after 7 days). Otherwise no ID images are stored. |
| Photos | Re-encoded to WebP, max 2048px, with **all metadata stripped (including GPS)**. Stored privately on the server and served only through `GET /media/:id` after a permission check. Private photos are sent with `no-store`. |
| Consent | Private photos need a match and the owner's yes. The owner can revoke at any time. Unmatching or blocking revokes it both ways. |
| Location | Rounded to about 1 km when saved. Other people see miles rounded to 1 (area), to 5 (approximate) or nothing (hidden). |
| Safety | Blocks hide both people from each other everywhere. Reports for image abuse and under-18 go to the top of the queue. |
| Country access | Open worldwide by default (**off**). Admin can switch to an **allow list** (e.g. GB, NG) or a **block list** at any time. Blocked regions get `451 region_blocked`. Admin and sign-in routes stay reachable. |
| Realtime | WebSocket at `/api/ws` with the same cookie: new messages, read receipts, typing, matches, notifications. |
| Registration | First name, email, password ×2, country of residence, date of birth and the three policies (Terms, Privacy, Community Guidelines). Then email code → age check → set-up (account type, display name, city required; everything else optional) → welcome. |
| Couples & groups | Every adult has their own login and age check. A couple/group is a shared profile they join by email invite and explicit consent; nobody can add someone else. Couple / Group Premium covers everyone on it. |
| Special-category data | Sexual orientation is optional, only saved with explicit consent, hidden unless the member chooses to show it, used for match suggestions, and deleted when consent is withdrawn. |
| Country rule | Members can only chat with, reply to ads from, hire hosts in and join communities in **their own country of residence**. Discovery, the deck, suggestions, ads and communities only list people and posts from that country. |
| Search limit | Free members get `FREE_SEARCHES_PER_DAY` (default 3) searches a day: any filter or name search on `/api/discover`. Browsing without filters isn't a search. Premium: unlimited. `402 search_limit` when used up. |
| Match suggestions | `lib/matching.ts`: within `MATCH_RADIUS_KM` (100) and the member's own distance, both people's age ranges, who they want to meet (singles / couples / groups), orientation and gender if both shared them (not for friendship-only), then shared interests, connection types, languages and distance. Every suggestion says why. Sponsored profiles get a lift but are never shown to someone they don't fit. |
| Sorevya AI moderator | `lib/moderation.ts` checks messages, group chats, comments, captions, bios, ads and community pages. Threats/violent language, hate, telling someone to self-harm, explicit sexual content (private messages included), selling sex/escorting, scams and asking for money off the app are **blocked** with a reason; borderline text is posted but **flagged** to the reports queue (reporter "Sorevya AI"). With `AI_PROVIDER=anthropic` Claude double-checks borderline text and every ad. 3 blocked posts in 30 days suspends the account for review. |
| Photos | Nudity and sexual images aren't allowed anywhere, private photos included. Until an automatic detector is plugged into `scanImage`, `PHOTO_REVIEW=private` holds private photos and ad photos for a moderator. |
| The Board | Two areas, **Services** and **Casual connections**, each with **Seeking / Offering**. Clean ads go live, borderline ones wait for review, anything selling sex is refused. Free: 2 ads at once, Premium: 10. Replies open a chat. Ads can be sponsored. |
| Communities | Groups with a shared chat (WebSocket `community_message`), public or private (ask to join), owner + moderators, up to 500 members. Free members run 1 and join 10; Premium 5 / 50. |
| Payments | Stripe Checkout (cards are never on Sorevya). Premium £14.99/month, Couple/Group Premium £19.99/month, sponsored profile 24 h £4.99 / 7 days £14.99, sponsored ad 7 days £6.99, credits 100/300/1000. Webhook verified by signature; fulfilment is idempotent. `PAYMENTS_DRIVER=dev` gives a test checkout that moves no money (refused in production). |
| Fraud checks | Before checkout: past chargeback, open high-risk flag, 3 failed payments today, 6 purchases today, £200/day, or a first-day account spending over £25 → refused. Scored and flagged: new account, IP country ≠ country of residence, many purchases. After payment: card country ≠ country of residence. Chargebacks take back credits/Premium, reverse host earnings still on hold, and pause payments. |
| Chat hosts | Members (accounts older than `HOST_MIN_ACCOUNT_DAYS`) can be paid to chat. Clearly labelled; price 2–100 credits a message; the payer's message holds credits until the host replies (then the host earns, less `HOST_COMMISSION_PCT`), or is refunded after `HOST_REPLY_HOURS`. Daily spending cap (members can lower it any time; raising it waits 24 h). Sexual content and off-app payment or contact are blocked in paid chats. Earnings are held `HOST_HOLD_DAYS`, and every payout is checked by an admin (flags: first payout, large, one payer, new payers, host flagged) before Stripe Connect sends it. |
| Web push | Built on Node's own crypto (VAPID + aes128gcm, no extra package). Set `VAPID_PUBLIC_KEY` / `VAPID_PRIVATE_KEY` (generate them once with `npx web-push generate-vapid-keys`). Lock-screen text is discreet unless the member turns previews on. |
| Sorevya AI | `AI_PROVIDER=templates` works offline. `anthropic` calls Claude with emails, numbers, links and postcodes stripped. It never sends photos. 3 free uses a day (UK midnight reset); Premium is unlimited. |

## API

All responses are JSON. Errors look like `{ "error": "code", "message": "Human message" }`.

**Auth**

| | |
|---|---|
| `POST /api/auth/register` | `{firstName, email, password, confirmPassword, country: "GB", dob: "YYYY-MM-DD", acceptTerms, acceptPrivacy, acceptGuidelines: true, marketing}` → `{session}` + email code |
| `POST /api/auth/login` | `{email, password, remember}` → `{session}` · 401 `invalid_credentials` · 429 `rate_limited` + `retryAfter` |
| `GET /api/auth/session` | `{session}` or `{session: null}` |
| `POST /api/auth/logout` · `/logout-all` | |
| `POST /api/auth/verify-email` | `{code}` · `POST /api/auth/resend-code` |
| `POST /api/auth/magic-link` | `{email}` → email with `APP_URL/login?magic=TOKEN` · `POST /api/auth/magic-link/consume` `{token}` |
| `POST /api/auth/forgot-password` | `{email}` → email with `APP_URL/reset-password?token=TOKEN` · `POST /api/auth/reset-password` `{token, password}` |
| `POST /api/auth/change-password` | `{current, password}` |
| `POST /api/age-check/challenge` | → `{challengeId, poses}` (random head-turn order, valid 5 min) |
| `POST /api/age-check/submit` | multipart `challengeId`, `document` (ID photo), `frame` × poses → `{status: passed \| review \| failed, message, retry, session}` |
| `GET /api/age-assurance/status` | latest check status · `POST /api/age-assurance/session` passes instantly in dev only |

**Me**

| | |
|---|---|
| `GET /api/me` | session, profile, photos, privacy |
| `PATCH /api/me/profile` | `{displayName?, bio?, interests?, lookingFor?, prompts?, area?, city?, location?: {lat, lng}, gender?, relationshipStatus?, languages?, orientation?, orientationConsent?, showOrientation?, interestedIn?: ["singles","couples","groups"], ageMin?, ageMax?, maxKm? (≤100), connectionTypes?, relationshipPrefs?}` |
| `PATCH /api/me/privacy` | `{location?, showOnline?, readReceipts?, whoCanMessage?, incognito?, moments?, visibility?: "everyone" \| "members" \| "restricted", showInSearch?, notifyEmail?, notifyInApp?, notifyPush?, pushPreviews?}` |
| `POST /api/me/account-type` | `{type: "single" \| "couple" \| "group"}` · `POST /api/me/setup-done` (needs a city) · `PATCH /api/me/spend-cap` `{credits}` |
| `POST /api/me/photos` | multipart `file` (+ `private=true`) · `DELETE /api/me/photos/:id` · `PATCH /api/me/photos/order` `{ids}` |
| `GET /api/me/export` | download my data |
| `DELETE /api/me` | `{password, confirm: "DELETE"}` deletes everything, photos included |

**People**

| | |
|---|---|
| `GET /api/discover` | `?minAge&maxAge&maxKm&online&interest&lookingFor&profileType&connectionType&q&offset` → `{members, searches: {remaining, daily, unlimited}}` · `GET /api/discover/allowance` |
| `GET /api/match/suggestions` | Sorevya AI suggestions within 100 km, each with `score` and `reasons` |
| `GET /api/sponsored` | sponsored members and ads for the in-app ad slots |
| `GET /api/members/:id` | profile, photo ids, private-photo access state |
| `GET /api/members/:id/moments` | their moments. Matches-only ones come back `locked` with no photo. |
| `GET /api/match/deck` | Find your match deck, best match first, with `score` + `sharedInterests` |
| `POST /api/match/:id` | `{decision: "like" \| "pass"}` → `{matched, matchId, member}` |
| `GET /api/likes/incoming` | who liked you (count on Free, people on Premium) |
| `DELETE /api/matches/:id` | unmatch · `DELETE /api/match/passes` to start over |

**Moments**

| | |
|---|---|
| `GET /api/feed` | `?tab=all\|matches&before=ISO` |
| `POST /api/moments` | multipart `file`, `caption`, `audience` |
| `GET /api/moments/:id` · `PATCH` `{audience?, caption?}` · `DELETE` | |
| `POST` / `DELETE /api/moments/:id/like` | |
| `GET` / `POST /api/moments/:id/comments` `{body}` · `DELETE /api/comments/:id` | |
| `GET /media/:id` | the image, if you're allowed to see it |

**Messages**

| | |
|---|---|
| `GET /api/conversations` | inbox |
| `GET /api/conversations/:id/messages` | `?before=ISO` |
| `POST /api/conversations/:id/messages` | `{body}` |
| `POST /api/conversations/:id/read` · `DELETE /api/messages/:id` | |
| `POST /api/photo-requests/:ownerId` | ask to see private photos |
| `POST /api/photo-requests/:viewerId/respond` | `{grant}` |
| `DELETE /api/photo-grants/:viewerId` · `GET /api/photo-grants` | |
| `GET /api/ws` | WebSocket |

**Couples & groups**

| | |
|---|---|
| `GET /api/shared` | my shared profile + invites to me · `POST /api/shared` `{kind, name, description}` · `PATCH /api/shared` |
| `POST /api/shared/invite` | `{email}` (creator only; couple = 2, group ≤ 6) → email with `APP_URL/join/TOKEN` |
| `GET /api/shared/invite/:token` | what the link shows · `POST /api/shared/invite/:token/accept` `{consent: true}` · `/decline` |
| `DELETE /api/shared/members/:id` · `POST /api/shared/leave` | |

**Board, communities, hosts, payments**

| | |
|---|---|
| `GET /api/board?area=services\|casual&mode=seeking\|offering&category&q` · `GET /api/board/mine` · `GET /api/board/categories` | |
| `POST /api/board` `{area, mode, category, title, body, city?, priceText?}` → `{id, status: live \| review}` · `PATCH` / `DELETE /api/board/:id` · `POST /api/board/:id/photo` | |
| `POST /api/board/:id/reply` `{body}` | opens a chat with the advertiser → `{matchId, message}` |
| `GET /api/communities` → `{mine, discover, topics}` · `POST /api/communities` · `GET` / `PATCH /api/communities/:id` | |
| `POST /api/communities/:id/join` · `/leave` · `GET /members` · `POST /members/:userId` `{action: approve\|remove\|ban\|make_moderator\|remove_moderator}` | |
| `GET` / `POST /api/communities/:id/messages` · `POST /read` · `DELETE /messages/:messageId` | |
| `GET /api/hosts` · `GET` / `PUT /api/hosts/me` `{enabled, pricePerMessage, headline, topics, acceptHostTerms}` | |
| `POST /api/hosts/:id/chat` → `{matchId}` (paid conversation) · `POST /api/hosts/me/connect` · `POST /api/hosts/me/payouts` | |
| `GET /api/payments/products` · `GET /api/wallet` · `POST /api/payments/checkout` `{product, refId?}` → `{url}` · `POST /api/payments/subscription/cancel` | |
| `POST /api/payments/webhook` | Stripe (signature checked). Events: `checkout.session.completed`, `async_payment_succeeded/failed`, `expired`, `invoice.paid`, `customer.subscription.deleted`, `charge.dispute.created`, `charge.refunded` |
| `POST /api/push/subscribe` · `DELETE` · `GET /api/push/key` | web push |

Paid conversations come back from `GET /api/conversations` with `source: "host"` and `pricePerMessage`; ad replies with `source: "listing"` and `listingTitle`. Messages carry `credits` and `settled: held \| paid \| refunded`. Errors: `402 no_credits`, `402 spend_cap`, `403 other_country`, `422 content_blocked` (with `categories`).

**Safety & other**

| | |
|---|---|
| `POST /api/blocks/:id` · `DELETE` · `GET /api/blocks` | |
| `POST /api/reports` | `{userId, kind, targetId?, reason: fake\|under_18\|harassment\|explicit_public\|image_abuse\|spam\|other, details, alsoBlock}` |
| `GET /api/notifications` · `POST /api/notifications/read-all` | |
| `GET /api/ai/credits` · `POST /api/ai/openers` `{memberId, tone}` · `/reply` `{conversationId \| text, tone}` · `/bio` `{keywords, tone}` · `/coach` `{text}` | |
| `GET /api/geo/status` | `{country, allowed}`, for a "not available in your region" page |

**Admin** (moderator = reports & review, admin = everything)

Staff accounts are separate from member accounts: they're refused by the member routes (`403 staff_account`), hidden from discovery and matching, and left out of member numbers. Changing someone's role signs them out. Staff sign-ins go to the audit log, member sign-ins to the activity feed.

| | |
|---|---|
| `GET /api/admin/stats` | |
| `GET` / `PUT /api/admin/geo` | `{mode: "off" \| "allowlist" \| "blocklist", countries: ["GB"], blockUnknown}` |
| `GET /api/admin/reports?status=open` | |
| `POST /api/admin/reports/:id/resolve` | `{action: dismiss\|warn\|remove_content\|suspend\|ban, note}` |
| `GET /api/admin/users?q&status` · `POST /api/admin/users/:id/status` · `/role` | |
| `GET /api/admin/media/review` · `POST /api/admin/media/:id` `{decision: approve\|reject}` | photos held back until someone has looked (private photos and ad photos) |
| `GET /api/admin/age-checks` · `GET /api/admin/age-checks/:id/image/:n` · `POST /api/admin/age-checks/:id` `{decision: approve\|reject, note}` | age-check review queue (every image view is audited) |
| `GET /api/admin/audit` | What staff did |
| `GET /api/admin/listings?status=review` · `POST /api/admin/listings/:id` `{action: approve\|reject\|remove, note}` | ads queue |
| `GET /api/admin/fraud?status=open` · `POST /api/admin/fraud/:id` `{action: clear\|pause_host\|suspend}` | fraud flags |
| `GET /api/admin/payments?status` · `POST /api/admin/payments/:id/refund` | payments and revenue (admin) |
| `GET /api/admin/payouts?status=review` · `POST /api/admin/payouts/:id` `{action: approve\|reject}` | host payouts (admin) |
| `GET /api/admin/hosts` · `POST /api/admin/hosts/:id` · `GET /api/admin/communities` · `POST /api/admin/communities/:id` | |
| `GET /api/admin/analytics?days=7\|30\|90\|365` | Totals and chart series (moderator or admin) |
| `GET /api/admin/analytics/community?days=` | Ads, communities, chat hosts, couples and groups (moderator or admin) |
| `GET /api/admin/analytics/money?days=` | Revenue by product, Premium, credits, host earnings and payouts, in pence (admin only) |
| `GET /api/admin/shared-profiles` | Couple and group profiles |
| `GET /api/admin/audience` | Who the members are, and weekly retention (moderator or admin) |
| `GET /api/admin/activity?area&kind&userId&before&after` | Everything that happened, newest first (admin only). Opening one member's history is written to the audit log. |

**Activity tracking.** Routes call `track(req, "area.what_happened")` and it is saved to `activity_events` once the request has finished. Message text, photos, IP addresses and who someone liked or messaged are never stored, and deleting an account removes the member from its events. Events are kept for `ACTIVITY_DAYS` (default 740). To track something new, add its kind to `KINDS` in `src/lib/activity.ts`, call `track()` in the route, and add its wording to `frontend/src/lib/admin/events.ts`. Payments are recorded when Stripe's webhook confirms them, against the member who paid. If staff, Stripe or a community's owner did it rather than the member, pass that member's id to `track()` and add the kind to `NOT_BY_MEMBER`.

## Not wired yet (next steps)

- **Stripe account set-up**: create the webhook endpoint (`/api/payments/webhook`) with the events above, and turn on Connect (Express) for host payouts.
- **Phone number + OTP** (registration stage 2, optional).
- **Real-ID testing of the in-house age check** (see `verifier/README.md`) before launch.
- **An automatic nudity detector** in `src/lib/media.ts → scanImage`. Until then `PHOTO_REVIEW` holds private and ad photos for a moderator.
- **Legal review** of the chat host feature and the Terms before launch (paid chat is regulated as a marketplace; hosts may need to be told about tax on earnings).
