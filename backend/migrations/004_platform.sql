-- Sorevya phase 2: registration details, couples & groups, paid features, ads boards,
-- communities, chat hosts, AI moderation, fraud checks and push notifications.

-- ---------------------------------------------------------------------------
-- Registration (see "Chronological Registration Data Collection")
-- ---------------------------------------------------------------------------
ALTER TABLE users
  ADD COLUMN first_name text,
  ADD COLUMN country char(2),                                  -- country of residence (sign-up form)
  ADD COLUMN privacy_accepted_at timestamptz,
  ADD COLUMN guidelines_accepted_at timestamptz,
  ADD COLUMN account_type text NOT NULL DEFAULT 'single' CHECK (account_type IN ('single', 'couple', 'group')),
  ADD COLUMN onboarded_at timestamptz,                         -- finished (or skipped) the set-up screens
  ADD COLUMN premium_until timestamptz,
  ADD COLUMN stripe_customer_id text,
  ADD COLUMN stripe_subscription_id text,
  ADD COLUMN strikes int NOT NULL DEFAULT 0,                   -- AI moderation strikes (3 = suspended for review)
  ADD COLUMN spend_cap_credits int NOT NULL DEFAULT 500 CHECK (spend_cap_credits BETWEEN 0 AND 5000);
UPDATE users SET country = COALESCE(signup_country, 'GB'), first_name = split_part(display_name, ' ', 1),
  privacy_accepted_at = terms_accepted_at, guidelines_accepted_at = terms_accepted_at, onboarded_at = created_at;
ALTER TABLE users ALTER COLUMN country SET NOT NULL, ALTER COLUMN country SET DEFAULT 'GB';
ALTER TABLE users DROP CONSTRAINT users_plan_check;
ALTER TABLE users ADD CONSTRAINT users_plan_check CHECK (plan IN ('free', 'premium', 'premium_shared'));

ALTER TABLE profiles
  ADD COLUMN gender text,
  ADD COLUMN relationship_status text,
  ADD COLUMN languages text[] NOT NULL DEFAULT '{}',
  -- Special-category data (UK GDPR): optional, only saved with explicit consent, never shown publicly unless chosen.
  ADD COLUMN orientation text,
  ADD COLUMN orientation_consent_at timestamptz,
  ADD COLUMN show_orientation boolean NOT NULL DEFAULT false,
  ADD COLUMN interested_in text[] NOT NULL DEFAULT '{singles}',  -- singles / couples / groups
  ADD COLUMN age_min int NOT NULL DEFAULT 18 CHECK (age_min BETWEEN 18 AND 99),
  ADD COLUMN age_max int NOT NULL DEFAULT 99 CHECK (age_max BETWEEN 18 AND 99),
  ADD COLUMN max_km int NOT NULL DEFAULT 100 CHECK (max_km BETWEEN 1 AND 100),
  ADD COLUMN connection_types text[] NOT NULL DEFAULT '{}',
  ADD COLUMN relationship_prefs text[] NOT NULL DEFAULT '{}',
  ADD CONSTRAINT orientation_needs_consent CHECK (orientation IS NULL OR orientation_consent_at IS NOT NULL);

ALTER TABLE privacy
  ADD COLUMN profile_visibility text NOT NULL DEFAULT 'members' CHECK (profile_visibility IN ('everyone', 'members', 'restricted')),
  ADD COLUMN show_in_search boolean NOT NULL DEFAULT true,
  ADD COLUMN notify_email boolean NOT NULL DEFAULT true,
  ADD COLUMN notify_inapp boolean NOT NULL DEFAULT true,
  ADD COLUMN notify_push boolean NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS push_previews boolean NOT NULL DEFAULT false;

-- ---------------------------------------------------------------------------
-- Couples & groups: every adult has their own verified login, linked to a shared profile
-- ---------------------------------------------------------------------------
CREATE TABLE shared_profiles (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  kind        text NOT NULL CHECK (kind IN ('couple', 'group')),
  name        text NOT NULL CHECK (char_length(name) BETWEEN 2 AND 40),
  description text NOT NULL DEFAULT '' CHECK (char_length(description) <= 500),
  created_by  uuid REFERENCES users(id) ON DELETE SET NULL,
  created_at  timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE shared_profile_members (
  id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  profile_id     uuid NOT NULL REFERENCES shared_profiles(id) ON DELETE CASCADE,
  user_id        uuid REFERENCES users(id) ON DELETE CASCADE,       -- null until the invitee accepts
  invited_email  citext,
  invite_hash    bytea UNIQUE,
  role           text NOT NULL DEFAULT 'member' CHECK (role IN ('owner', 'member')),
  status         text NOT NULL DEFAULT 'invited' CHECK (status IN ('invited', 'active', 'declined', 'left')),
  invited_at     timestamptz NOT NULL DEFAULT now(),
  consented_at   timestamptz,                                       -- the member's own consent to join
  UNIQUE (profile_id, user_id)
);
CREATE INDEX shared_profile_members_user ON shared_profile_members(user_id) WHERE status = 'active';

-- ---------------------------------------------------------------------------
-- Daily limits (free searches etc.)
-- ---------------------------------------------------------------------------
CREATE TABLE usage_counters (
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  day     date NOT NULL,
  kind    text NOT NULL,
  used    int NOT NULL DEFAULT 0,
  PRIMARY KEY (user_id, day, kind)
);

-- ---------------------------------------------------------------------------
-- Conversations can start from a match, an ad, or a paid chat host
-- ---------------------------------------------------------------------------
ALTER TABLE matches
  ADD COLUMN source text NOT NULL DEFAULT 'match' CHECK (source IN ('match', 'listing', 'host')),
  ADD COLUMN started_by uuid REFERENCES users(id) ON DELETE SET NULL,
  ADD COLUMN listing_id uuid;

-- "Matched" (moments for matches, private photos) only means a real two-way match.
CREATE OR REPLACE FUNCTION match_between(a uuid, b uuid) RETURNS uuid LANGUAGE sql STABLE AS $$
  SELECT id FROM matches
  WHERE user_a = LEAST(a, b) AND user_b = GREATEST(a, b) AND unmatched_at IS NULL AND source = 'match'
$$;

-- Paid chat messages hold credits until the host answers (or are refunded)
ALTER TABLE messages
  ADD COLUMN credits int NOT NULL DEFAULT 0 CHECK (credits >= 0),
  ADD COLUMN settled text CHECK (settled IN ('held', 'paid', 'refunded'));
CREATE INDEX messages_held ON messages(created_at) WHERE settled = 'held';

-- ---------------------------------------------------------------------------
-- Payments, credits, chat hosts, payouts, fraud
-- ---------------------------------------------------------------------------
CREATE TABLE payments (
  id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id           uuid REFERENCES users(id) ON DELETE SET NULL,
  product           text NOT NULL,             -- premium / premium_shared / credits_100 / boost_24h / listing_7d ...
  ref_id            uuid,                      -- listing being promoted, etc.
  amount_pence      int NOT NULL CHECK (amount_pence >= 0),
  currency          char(3) NOT NULL DEFAULT 'GBP',
  status            text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'paid', 'failed', 'refunded', 'disputed', 'blocked')),
  provider          text NOT NULL DEFAULT 'stripe',
  provider_session  text UNIQUE,
  provider_payment  text,
  card_country      char(2),
  risk_score        int NOT NULL DEFAULT 0,
  risk_flags        text[] NOT NULL DEFAULT '{}',
  created_at        timestamptz NOT NULL DEFAULT now(),
  paid_at           timestamptz
);
CREATE INDEX payments_user ON payments(user_id, created_at DESC);
CREATE INDEX payments_status ON payments(status, created_at DESC);

-- Members' credits. Balance = sum(delta). Never edited, only appended.
CREATE TABLE credit_ledger (
  id         bigserial PRIMARY KEY,
  user_id    uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  delta      int NOT NULL,
  reason     text NOT NULL CHECK (reason IN ('purchase', 'chat_hold', 'chat_refund', 'adjust', 'chargeback', 'welcome')),
  ref_id     uuid,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX credit_ledger_user ON credit_ledger(user_id, created_at DESC);

CREATE TABLE hosts (
  user_id            uuid PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  enabled            boolean NOT NULL DEFAULT false,
  price_credits      int NOT NULL DEFAULT 10 CHECK (price_credits BETWEEN 2 AND 100),
  headline           text NOT NULL DEFAULT '' CHECK (char_length(headline) <= 80),
  topics             text[] NOT NULL DEFAULT '{}',
  stripe_account_id  text,
  payouts_enabled    boolean NOT NULL DEFAULT false,
  status             text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'paused', 'suspended')),
  created_at         timestamptz NOT NULL DEFAULT now()
);

-- Host earnings in pence. Each earning becomes withdrawable after a hold (fraud/chargeback window).
CREATE TABLE host_ledger (
  id            bigserial PRIMARY KEY,
  host_id       uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  amount_pence  int NOT NULL,
  reason        text NOT NULL CHECK (reason IN ('earning', 'payout', 'reversal', 'adjust')),
  ref_id        uuid,
  available_at  timestamptz NOT NULL DEFAULT now(),
  created_at    timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX host_ledger_host ON host_ledger(host_id, created_at DESC);

CREATE TABLE payouts (
  id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  host_id        uuid REFERENCES users(id) ON DELETE SET NULL,
  amount_pence   int NOT NULL CHECK (amount_pence > 0),
  status         text NOT NULL DEFAULT 'review' CHECK (status IN ('review', 'approved', 'paid', 'rejected', 'failed')),
  risk_flags     text[] NOT NULL DEFAULT '{}',
  provider_ref   text,
  reviewed_by    uuid REFERENCES users(id) ON DELETE SET NULL,
  note           text,
  created_at     timestamptz NOT NULL DEFAULT now(),
  decided_at     timestamptz
);

CREATE TABLE fraud_flags (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id     uuid REFERENCES users(id) ON DELETE CASCADE,
  kind        text NOT NULL,
  severity    text NOT NULL DEFAULT 'medium' CHECK (severity IN ('low', 'medium', 'high')),
  detail      jsonb NOT NULL DEFAULT '{}',
  status      text NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'cleared', 'actioned')),
  created_at  timestamptz NOT NULL DEFAULT now(),
  resolved_by uuid REFERENCES users(id) ON DELETE SET NULL,
  resolved_at timestamptz
);
CREATE INDEX fraud_flags_open ON fraud_flags(status, created_at DESC);

-- Paid profile boosts ("Sponsored")
CREATE TABLE boosts (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id    uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  payment_id uuid REFERENCES payments(id) ON DELETE SET NULL,
  starts_at  timestamptz NOT NULL DEFAULT now(),
  ends_at    timestamptz NOT NULL
);
CREATE INDEX boosts_live ON boosts(ends_at);

-- ---------------------------------------------------------------------------
-- Ads boards: Services and Casual connections, each "seeking" or "offering"
-- ---------------------------------------------------------------------------
CREATE TABLE listings (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  author_id       uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  area            text NOT NULL CHECK (area IN ('services', 'casual')),
  mode            text NOT NULL CHECK (mode IN ('seeking', 'offering')),
  category        text NOT NULL,
  title           text NOT NULL CHECK (char_length(title) BETWEEN 4 AND 80),
  body            text NOT NULL CHECK (char_length(body) BETWEEN 10 AND 1500),
  city            text,
  country         char(2) NOT NULL,
  price_text      text CHECK (char_length(price_text) <= 40),
  media_id        uuid REFERENCES media(id) ON DELETE SET NULL,
  status          text NOT NULL DEFAULT 'review' CHECK (status IN ('review', 'live', 'rejected', 'removed', 'expired')),
  moderation      jsonb NOT NULL DEFAULT '{}',
  promoted_until  timestamptz,
  created_at      timestamptz NOT NULL DEFAULT now(),
  expires_at      timestamptz NOT NULL DEFAULT now() + interval '30 days'
);
CREATE INDEX listings_board ON listings(country, area, mode, status, created_at DESC);
CREATE INDEX listings_author ON listings(author_id, created_at DESC);
ALTER TABLE media DROP CONSTRAINT media_kind_check;
ALTER TABLE media ADD CONSTRAINT media_kind_check CHECK (kind IN ('profile', 'private', 'moment', 'listing', 'group'));

-- ---------------------------------------------------------------------------
-- Communities (groups with a shared chat)
-- ---------------------------------------------------------------------------
CREATE TABLE communities (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name        text NOT NULL CHECK (char_length(name) BETWEEN 3 AND 60),
  description text NOT NULL DEFAULT '' CHECK (char_length(description) <= 600),
  topic       text NOT NULL DEFAULT 'Social',
  privacy     text NOT NULL DEFAULT 'public' CHECK (privacy IN ('public', 'private')),
  country     char(2) NOT NULL,
  city        text,
  owner_id    uuid REFERENCES users(id) ON DELETE SET NULL,
  media_id    uuid REFERENCES media(id) ON DELETE SET NULL,
  status      text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'removed')),
  created_at  timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX communities_country ON communities(country, status, created_at DESC);

CREATE TABLE community_members (
  community_id uuid NOT NULL REFERENCES communities(id) ON DELETE CASCADE,
  user_id      uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  role         text NOT NULL DEFAULT 'member' CHECK (role IN ('owner', 'moderator', 'member')),
  status       text NOT NULL DEFAULT 'member' CHECK (status IN ('member', 'requested', 'banned')),
  joined_at    timestamptz NOT NULL DEFAULT now(),
  last_read_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (community_id, user_id)
);
CREATE INDEX community_members_user ON community_members(user_id) WHERE status = 'member';

CREATE TABLE community_messages (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  community_id uuid NOT NULL REFERENCES communities(id) ON DELETE CASCADE,
  sender_id    uuid REFERENCES users(id) ON DELETE SET NULL,
  body         text NOT NULL CHECK (char_length(body) BETWEEN 1 AND 2000),
  created_at   timestamptz NOT NULL DEFAULT now(),
  deleted_at   timestamptz
);
CREATE INDEX community_messages_feed ON community_messages(community_id, created_at DESC);

-- ---------------------------------------------------------------------------
-- AI moderation: flagged items go into the normal reports queue (reporter = NULL means "Sorevya AI")
-- ---------------------------------------------------------------------------
ALTER TABLE reports DROP CONSTRAINT reports_target_kind_check;
ALTER TABLE reports ADD CONSTRAINT reports_target_kind_check
  CHECK (target_kind IN ('profile', 'message', 'photo', 'moment', 'comment', 'listing', 'community', 'community_message'));
ALTER TABLE reports ADD COLUMN source text NOT NULL DEFAULT 'member' CHECK (source IN ('member', 'ai', 'system'));

-- ---------------------------------------------------------------------------
-- Web push
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS push_subscriptions (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id    uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  endpoint   text NOT NULL UNIQUE,
  p256dh     text NOT NULL,
  auth       text NOT NULL,
  user_agent text,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS push_subscriptions_user ON push_subscriptions(user_id);

-- ---------------------------------------------------------------------------
-- Activity tracking: new areas
-- ---------------------------------------------------------------------------
ALTER TABLE activity_events DROP CONSTRAINT activity_events_area_check;
ALTER TABLE activity_events ADD CONSTRAINT activity_events_area_check
  CHECK (area IN ('account', 'profile', 'matching', 'messages', 'moments', 'ai', 'safety', 'security', 'system', 'payments', 'board', 'communities', 'hosts'));
