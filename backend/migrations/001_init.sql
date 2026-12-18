-- Sorevya: initial schema
-- Run with `npm run migrate`. Each migration runs once, inside a transaction.

CREATE EXTENSION IF NOT EXISTS citext;

-- ---------------------------------------------------------------------------
-- Accounts
-- ---------------------------------------------------------------------------

CREATE TABLE users (
  id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email            citext NOT NULL UNIQUE,
  password_hash    text,                                   -- null = magic-link only
  display_name     text NOT NULL CHECK (char_length(display_name) BETWEEN 2 AND 30),
  dob              date NOT NULL,
  role             text NOT NULL DEFAULT 'member' CHECK (role IN ('member', 'moderator', 'admin')),
  status           text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'suspended', 'banned', 'deleted')),
  plan             text NOT NULL DEFAULT 'free' CHECK (plan IN ('free', 'premium')),
  email_verified_at timestamptz,
  age_verified_at  timestamptz,
  age_method       text,
  failed_logins    int NOT NULL DEFAULT 0,
  locked_until     timestamptz,
  signup_country   char(2),
  marketing_opt_in boolean NOT NULL DEFAULT false,
  terms_accepted_at timestamptz NOT NULL DEFAULT now(),
  created_at       timestamptz NOT NULL DEFAULT now(),
  last_active_at   timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT adult CHECK (dob <= (created_at AT TIME ZONE 'Europe/London')::date - interval '18 years')
);

CREATE TABLE profiles (
  user_id     uuid PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  bio         text NOT NULL DEFAULT '' CHECK (char_length(bio) <= 500),
  interests   text[] NOT NULL DEFAULT '{}',
  looking_for text[] NOT NULL DEFAULT '{}',
  prompts     jsonb NOT NULL DEFAULT '[]',
  area        text,
  city        text,
  -- Stored rounded to ~1 km. Exact location is never kept.
  lat         double precision CHECK (lat BETWEEN -90 AND 90),
  lng         double precision CHECK (lng BETWEEN -180 AND 180),
  updated_at  timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE privacy (
  user_id          uuid PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  location         text NOT NULL DEFAULT 'area' CHECK (location IN ('area', 'approximate', 'hidden')),
  show_online      boolean NOT NULL DEFAULT true,
  read_receipts    boolean NOT NULL DEFAULT true,
  who_can_message  text NOT NULL DEFAULT 'verified' CHECK (who_can_message IN ('verified', 'connections')),
  incognito        boolean NOT NULL DEFAULT false,
  moments_audience text NOT NULL DEFAULT 'everyone' CHECK (moments_audience IN ('everyone', 'matches')),
  reviewed_at      timestamptz          -- set the first time the member saves their privacy choices
);

CREATE TABLE sessions (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id      uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token_hash   bytea NOT NULL UNIQUE,
  user_agent   text,
  created_at   timestamptz NOT NULL DEFAULT now(),
  last_seen_at timestamptz NOT NULL DEFAULT now(),
  expires_at   timestamptz NOT NULL
);
CREATE INDEX sessions_user ON sessions(user_id);

-- 6-digit codes (email verification). Only a hash is stored.
CREATE TABLE email_codes (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id    uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  purpose    text NOT NULL CHECK (purpose IN ('verify_email')),
  code_hash  bytea NOT NULL,
  attempts   int NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL,
  used_at    timestamptz
);
CREATE INDEX email_codes_user ON email_codes(user_id, purpose);

-- One-time links (password reset, magic sign-in). Only a hash is stored.
CREATE TABLE auth_tokens (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id    uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  kind       text NOT NULL CHECK (kind IN ('reset', 'magic')),
  token_hash bytea NOT NULL UNIQUE,
  created_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL,
  used_at    timestamptz
);

-- Result of an age-assurance check. No ID images or selfies are stored.
CREATE TABLE age_checks (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id      uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  provider     text NOT NULL,
  provider_ref text,
  method       text,
  status       text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'passed', 'failed')),
  created_at   timestamptz NOT NULL DEFAULT now(),
  completed_at timestamptz
);
CREATE UNIQUE INDEX age_checks_ref ON age_checks(provider, provider_ref);

-- ---------------------------------------------------------------------------
-- Media (profile photos, private photos, moment photos)
-- ---------------------------------------------------------------------------

CREATE TABLE media (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id    uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  kind        text NOT NULL CHECK (kind IN ('profile', 'private', 'moment')),
  storage_key text NOT NULL,
  mime        text NOT NULL DEFAULT 'image/webp',
  width       int,
  height      int,
  status      text NOT NULL DEFAULT 'scanning' CHECK (status IN ('scanning', 'live', 'review', 'rejected')),
  position    int NOT NULL DEFAULT 0,
  created_at  timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX media_owner ON media(owner_id, kind, position);

-- Consent for private photos: viewer asks, owner decides, owner can revoke.
CREATE TABLE photo_grants (
  owner_id   uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  viewer_id  uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  status     text NOT NULL CHECK (status IN ('requested', 'granted', 'declined', 'revoked')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (owner_id, viewer_id),
  CHECK (owner_id <> viewer_id)
);

-- ---------------------------------------------------------------------------
-- Moments (photo posts)
-- ---------------------------------------------------------------------------

CREATE TABLE moments (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  author_id  uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  media_id   uuid NOT NULL REFERENCES media(id) ON DELETE CASCADE,
  caption    text NOT NULL DEFAULT '' CHECK (char_length(caption) <= 280),
  audience   text NOT NULL CHECK (audience IN ('everyone', 'matches')),
  created_at timestamptz NOT NULL DEFAULT now(),
  deleted_at timestamptz
);
CREATE INDEX moments_feed ON moments(created_at DESC) WHERE deleted_at IS NULL;
CREATE INDEX moments_author ON moments(author_id, created_at DESC) WHERE deleted_at IS NULL;

CREATE TABLE moment_likes (
  moment_id  uuid NOT NULL REFERENCES moments(id) ON DELETE CASCADE,
  user_id    uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (moment_id, user_id)
);

CREATE TABLE moment_comments (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  moment_id  uuid NOT NULL REFERENCES moments(id) ON DELETE CASCADE,
  author_id  uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  body       text NOT NULL CHECK (char_length(body) BETWEEN 1 AND 300),
  created_at timestamptz NOT NULL DEFAULT now(),
  deleted_at timestamptz
);
CREATE INDEX moment_comments_moment ON moment_comments(moment_id, created_at);

-- ---------------------------------------------------------------------------
-- Likes, passes, matches, messages
-- ---------------------------------------------------------------------------

-- One decision per pair. 'like' from both sides = a match.
CREATE TABLE swipes (
  from_id    uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  to_id      uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  decision   text NOT NULL CHECK (decision IN ('like', 'pass')),
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (from_id, to_id),
  CHECK (from_id <> to_id)
);
CREATE INDEX swipes_to ON swipes(to_id, decision);

CREATE TABLE matches (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_a       uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  user_b       uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at   timestamptz NOT NULL DEFAULT now(),
  unmatched_at timestamptz,
  CHECK (user_a < user_b),
  UNIQUE (user_a, user_b)
);
CREATE INDEX matches_b ON matches(user_b);

CREATE TABLE messages (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  match_id   uuid NOT NULL REFERENCES matches(id) ON DELETE CASCADE,
  sender_id  uuid REFERENCES users(id) ON DELETE SET NULL,
  kind       text NOT NULL DEFAULT 'text' CHECK (kind IN ('text', 'photo_request', 'photo_shared', 'system')),
  body       text NOT NULL DEFAULT '' CHECK (char_length(body) <= 2000),
  created_at timestamptz NOT NULL DEFAULT now(),
  read_at    timestamptz,
  deleted_at timestamptz
);
CREATE INDEX messages_match ON messages(match_id, created_at DESC);

-- ---------------------------------------------------------------------------
-- Safety
-- ---------------------------------------------------------------------------

CREATE TABLE blocks (
  blocker_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  blocked_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (blocker_id, blocked_id),
  CHECK (blocker_id <> blocked_id)
);
CREATE INDEX blocks_blocked ON blocks(blocked_id);

CREATE TABLE reports (
  id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  reporter_id    uuid REFERENCES users(id) ON DELETE SET NULL,
  target_user_id uuid REFERENCES users(id) ON DELETE SET NULL,
  target_kind    text NOT NULL CHECK (target_kind IN ('profile', 'message', 'photo', 'moment', 'comment')),
  target_id      uuid,
  reason         text NOT NULL,
  details        text NOT NULL DEFAULT '' CHECK (char_length(details) <= 1000),
  urgent         boolean NOT NULL DEFAULT false,      -- image abuse / under-18 jump the queue
  status         text NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'actioned', 'dismissed')),
  action         text,
  action_note    text,
  resolved_by    uuid REFERENCES users(id) ON DELETE SET NULL,
  resolved_at    timestamptz,
  created_at     timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX reports_queue ON reports(status, urgent DESC, created_at);

CREATE TABLE notifications (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id    uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  kind       text NOT NULL,
  actor_id   uuid REFERENCES users(id) ON DELETE CASCADE,
  ref_id     uuid,
  body       text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  read_at    timestamptz
);
CREATE INDEX notifications_user ON notifications(user_id, created_at DESC);

CREATE TABLE ai_usage (
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  day     date NOT NULL,
  used    int NOT NULL DEFAULT 0,
  PRIMARY KEY (user_id, day)
);

-- ---------------------------------------------------------------------------
-- Admin
-- ---------------------------------------------------------------------------

-- Country access by IP (from Cloudflare's CF-IPCountry header).
CREATE TABLE geo_settings (
  id            int PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  mode          text NOT NULL DEFAULT 'off' CHECK (mode IN ('off', 'allowlist', 'blocklist')),
  countries     text[] NOT NULL DEFAULT '{}',
  block_unknown boolean NOT NULL DEFAULT false,
  updated_at    timestamptz NOT NULL DEFAULT now(),
  updated_by    uuid REFERENCES users(id) ON DELETE SET NULL
);
INSERT INTO geo_settings (id, mode, countries) VALUES (1, 'allowlist', ARRAY['GB']);

CREATE TABLE admin_audit (
  id         bigserial PRIMARY KEY,
  admin_id   uuid REFERENCES users(id) ON DELETE SET NULL,
  action     text NOT NULL,
  target_id  uuid,
  detail     jsonb NOT NULL DEFAULT '{}',
  created_at timestamptz NOT NULL DEFAULT now()
);

-- ---------------------------------------------------------------------------
-- Helpers
-- ---------------------------------------------------------------------------

-- Great-circle distance in miles.
CREATE FUNCTION miles_between(lat1 double precision, lng1 double precision, lat2 double precision, lng2 double precision)
RETURNS double precision LANGUAGE sql IMMUTABLE AS $$
  SELECT 3958.8 * 2 * asin(sqrt(
    power(sin(radians(lat2 - lat1) / 2), 2) +
    cos(radians(lat1)) * cos(radians(lat2)) * power(sin(radians(lng2 - lng1) / 2), 2)
  ))
$$;

-- True if either user has blocked the other.
CREATE FUNCTION is_blocked(a uuid, b uuid) RETURNS boolean LANGUAGE sql STABLE AS $$
  SELECT EXISTS (
    SELECT 1 FROM blocks WHERE (blocker_id = a AND blocked_id = b) OR (blocker_id = b AND blocked_id = a)
  )
$$;

-- The active match between two users, if any.
CREATE FUNCTION match_between(a uuid, b uuid) RETURNS uuid LANGUAGE sql STABLE AS $$
  SELECT id FROM matches
  WHERE user_a = LEAST(a, b) AND user_b = GREATEST(a, b) AND unmatched_at IS NULL
$$;

-- Age in whole years today (UK time).
CREATE FUNCTION age_years(d date) RETURNS int LANGUAGE sql STABLE AS $$
  SELECT date_part('year', age((now() AT TIME ZONE 'Europe/London')::date, d))::int
$$;
