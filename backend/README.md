# Sorevya API

Node.js 22 + TypeScript (Fastify), PostgreSQL 16, Docker. It serves the Next.js app in `../frontend`.

## Run it locally

```bash
cd backend
cp .env.example .env                              # defaults work for local dev
docker compose -f docker-compose.dev.yml up -d    # Postgres on localhost:5432
npm install
npm run migrate                                   # creates the tables
npm run seed -- --demo                            # optional: admin (from .env) + 12 fictional members
npm run dev                                       # http://localhost:4000/api/health
```

- **Email codes** are printed in this terminal while `MAIL_DRIVER=console`.
- **Age checks** pass straight away while `AGE_PROVIDER=dev` (the server refuses to start like that in production).
- **Demo members** all use the password `DemoPass123!`.
- `npm test` runs the unit tests (passwords, age, country rules, AI fallback, photo processing). `npm run typecheck` checks types.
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
| Country access | Admin sets **allow list** (default: GB only), **block list** (e.g. NG) or **off**. Blocked regions get `451 region_blocked`. Admin and sign-in routes stay reachable. |
| Realtime | WebSocket at `/api/ws` with the same cookie: new messages, read receipts, typing, matches, notifications. |
| Sorevya AI | `AI_PROVIDER=templates` works offline. `anthropic` calls Claude with emails, numbers, links and postcodes stripped. It never sends photos. 3 free uses a day (UK midnight reset); Premium is unlimited. |

## API

All responses are JSON. Errors look like `{ "error": "code", "message": "Human message" }`.

**Auth**

| | |
|---|---|
| `POST /api/auth/register` | `{displayName, email, password, dob: "YYYY-MM-DD", interests[], lookingFor[], marketing, consent: true}` → `{session}` + email code |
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
| `PATCH /api/me/profile` | `{displayName?, bio?, interests?, lookingFor?, prompts?, area?, city?, location?: {lat, lng}}` |
| `PATCH /api/me/privacy` | `{location?, showOnline?, readReceipts?, whoCanMessage?, incognito?, moments?: "everyone" \| "matches"}` |
| `POST /api/me/photos` | multipart `file` (+ `private=true`) · `DELETE /api/me/photos/:id` · `PATCH /api/me/photos/order` `{ids}` |
| `GET /api/me/export` | download my data |
| `DELETE /api/me` | `{password, confirm: "DELETE"}` deletes everything, photos included |

**People**

| | |
|---|---|
| `GET /api/discover` | `?minAge&maxAge&maxMiles&online&interest&lookingFor&q&offset` |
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
| `GET /api/admin/media/review` · `POST /api/admin/media/:id` `{decision}` | |
| `GET /api/admin/age-checks` · `GET /api/admin/age-checks/:id/image/:n` · `POST /api/admin/age-checks/:id` `{decision: approve\|reject, note}` | age-check review queue (every image view is audited) |
| `GET /api/admin/audit` | What staff did |
| `GET /api/admin/analytics?days=7\|30\|90\|365` | Totals and chart series (moderator or admin) |
| `GET /api/admin/audience` | Who the members are, and weekly retention (moderator or admin) |
| `GET /api/admin/activity?area&kind&userId&before&after` | Everything that happened, newest first (admin only). Opening one member's history is written to the audit log. |

**Activity tracking.** Routes call `track(req, "area.what_happened")` and it is saved to `activity_events` once the request has finished. Message text, photos, IP addresses and who someone liked or messaged are never stored, and deleting an account removes the member from its events. Events are kept for `ACTIVITY_DAYS` (default 740). To track something new, add its kind to `KINDS` in `src/lib/activity.ts`, call `track()` in the route, and add its wording to `frontend/src/lib/admin/events.ts`.

## Not wired yet (next steps)

- **Payments** (Stripe subscriptions → `users.plan`).
- **Real-ID testing of the in-house age check** (see `verifier/README.md`) before launch.
- **An image-safety provider** in `src/lib/media.ts → scanImage`. Without one, photos go live and rely on reports.
- **Push notifications.** Notifications are stored and sent live; web push is next.
- **Switching the frontend from mocks to this API.** Each mock function in `frontend/src/lib` maps to an endpoint above.
