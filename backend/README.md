# Sorevya — Backend

This folder is the home for the Sorevya API and services. It is intentionally
empty for now: the frontend in `../frontend` still runs on mocks, and each mock
call is annotated with the endpoint it expects.

## Planned API surface

The frontend currently simulates these calls. Suggested contract:

### Auth (`frontend/src/lib/auth/api.ts`)

| Method | Endpoint | Purpose |
|---|---|---|
| POST | `/api/auth/register` | Create account, send verification email |
| POST | `/api/auth/login` | Email + password, returns session (httpOnly cookie) |
| POST | `/api/auth/magic-link` | Email a one-time sign-in link |
| POST | `/api/auth/verify-email` | Submit the 6-digit email code |
| POST | `/api/auth/resend-code` | Resend the email code |
| POST | `/api/auth/forgot-password` | Always succeeds (no account probing) |
| POST | `/api/auth/reset-password` | Consume reset token, set new password |
| POST | `/api/auth/logout` | Clear the session cookie |

### Age assurance

| Method | Endpoint | Purpose |
|---|---|---|
| POST | `/api/age-assurance/session` | Start a provider session, return SDK token |
| POST | `/api/age-assurance/webhook` | Provider callback; store only the result |

### Members & discovery

| Method | Endpoint | Purpose |
|---|---|---|
| GET | `/api/discover` | Member grid with distance/age/verified filters |
| GET | `/api/me` | Current profile + setup progress |
| PATCH | `/api/me/profile` | Bio, prompts, interests, looking-for |
| PATCH | `/api/me/privacy` | Location precision, online status, read receipts, incognito |
| DELETE | `/api/me` | Delete account and private media |
| POST | `/api/me/photos` | Upload to private bucket → safety scan → live |
| POST | `/api/likes/:id` | Like a member |
| POST | `/api/connections/:id` | Send a connection request |
| POST | `/api/blocks/:id` | Block; revoke shared media everywhere |
| POST | `/api/reports` | Report a member/message |

### Messaging & AI

| Method | Endpoint | Purpose |
|---|---|---|
| GET | `/api/threads` | Inbox + requests |
| POST | `/api/threads/:id/messages` | Send a message (realtime via WebSocket) |
| POST | `/api/ai/*` | Openers, reply help, bio writer, coach; returns remaining credits |

## Notes

- Sessions must be httpOnly, `Secure`, `SameSite=Lax` cookies in production.
- Private photos live in a private bucket behind signed, short-lived URLs; the
  service worker must never cache them.
- CORS: allow the frontend origin(s) only, with credentials.
