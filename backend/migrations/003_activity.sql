-- Activity tracking for the admin console.
-- What is stored: what happened, when, who did it, and from which country.
-- What is never stored: message text, photos, IP addresses, or who someone liked, messaged or unlocked photos for.

CREATE TABLE activity_events (
  id       bigserial PRIMARY KEY,
  at       timestamptz NOT NULL DEFAULT now(),
  area     text NOT NULL CHECK (area IN ('account', 'profile', 'matching', 'messages', 'moments', 'ai', 'safety', 'security', 'system')),
  kind     text NOT NULL,
  user_id  uuid REFERENCES users(id) ON DELETE SET NULL,   -- account deleted: the count stays, the person doesn't
  country  char(2),
  detail   jsonb NOT NULL DEFAULT '{}'
);
CREATE INDEX activity_events_at ON activity_events(at);
CREATE INDEX activity_events_kind ON activity_events(kind, at);
CREATE INDEX activity_events_user ON activity_events(user_id, id DESC);

-- One row per member per UK day they used the app (daily active members, retention).
CREATE TABLE user_days (
  day     date NOT NULL,
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  PRIMARY KEY (day, user_id)
);
CREATE INDEX user_days_user ON user_days(user_id, day);

-- ---------------------------------------------------------------------------
-- Backfill from what the other tables already know, so charts start with history.
-- Sign-ins, AI use and blocked visits were not recorded before this and start from today.
-- ---------------------------------------------------------------------------

INSERT INTO activity_events (at, area, kind, user_id, country, detail)
SELECT at, area, kind, user_id, country, detail FROM (
  SELECT created_at AS at, 'account' AS area, 'account.joined' AS kind, id AS user_id, signup_country AS country, '{}'::jsonb AS detail FROM users
  UNION ALL SELECT email_verified_at, 'account', 'account.email_verified', id, NULL, '{}' FROM users WHERE email_verified_at IS NOT NULL
  UNION ALL SELECT completed_at, 'account', CASE status WHEN 'passed' THEN 'account.age_passed' ELSE 'account.age_failed' END, user_id, NULL, '{}'
            FROM age_checks WHERE completed_at IS NOT NULL AND status IN ('passed', 'failed')
  UNION ALL SELECT created_at, 'profile', 'profile.photo_added', owner_id, NULL, jsonb_build_object('private', kind = 'private') FROM media WHERE kind IN ('profile', 'private')
  UNION ALL SELECT created_at, 'matching', CASE decision WHEN 'like' THEN 'matching.like' ELSE 'matching.pass' END, from_id, NULL, '{}' FROM swipes
  UNION ALL SELECT created_at, 'matching', 'matching.match', NULL, NULL, '{}' FROM matches
  UNION ALL SELECT created_at, 'messages', 'messages.sent', sender_id, NULL, '{}' FROM messages WHERE kind = 'text'
  UNION ALL SELECT created_at, 'messages', 'messages.photo_request', sender_id, NULL, '{}' FROM messages WHERE kind = 'photo_request'
  UNION ALL SELECT created_at, 'messages', 'messages.photo_shared', sender_id, NULL, '{}' FROM messages WHERE kind = 'photo_shared'
  UNION ALL SELECT created_at, 'moments', 'moments.posted', author_id, NULL, jsonb_build_object('audience', audience) FROM moments
  UNION ALL SELECT created_at, 'moments', 'moments.liked', user_id, NULL, '{}' FROM moment_likes
  UNION ALL SELECT created_at, 'moments', 'moments.commented', author_id, NULL, '{}' FROM moment_comments
  UNION ALL SELECT created_at, 'safety', 'safety.reported', reporter_id, NULL, jsonb_build_object('reason', reason, 'urgent', urgent) FROM reports
  UNION ALL SELECT created_at, 'safety', 'safety.blocked', blocker_id, NULL, '{}' FROM blocks
) old
ORDER BY at;

INSERT INTO user_days (day, user_id)
SELECT DISTINCT (at AT TIME ZONE 'Europe/London')::date, user_id FROM activity_events WHERE user_id IS NOT NULL
UNION
SELECT (last_active_at AT TIME ZONE 'Europe/London')::date, id FROM users;
