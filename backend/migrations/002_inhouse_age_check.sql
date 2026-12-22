-- In-house age check: ID scan + live selfie challenge + face match.

-- A challenge is a random order of head poses, valid for one try within 5 minutes.
CREATE TABLE age_challenges (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id    uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  poses      text[] NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL,
  used_at    timestamptz
);
CREATE INDEX age_challenges_user ON age_challenges(user_id, created_at DESC);

ALTER TABLE age_checks DROP CONSTRAINT age_checks_status_check;
ALTER TABLE age_checks ADD CONSTRAINT age_checks_status_check CHECK (status IN ('pending', 'passed', 'failed', 'review'));
ALTER TABLE age_checks
  ADD COLUMN document_kind text,
  ADD COLUMN document_country text,
  ADD COLUMN face_score real,
  ADD COLUMN reasons text[] NOT NULL DEFAULT '{}',
  -- Encrypted images kept ONLY while a moderator needs to review the check (deleted on decision or after 7 days).
  ADD COLUMN review_key text,
  ADD COLUMN review_expires_at timestamptz,
  ADD COLUMN reviewed_by uuid REFERENCES users(id) ON DELETE SET NULL;
CREATE INDEX age_checks_review ON age_checks(status, created_at) WHERE status = 'review';
