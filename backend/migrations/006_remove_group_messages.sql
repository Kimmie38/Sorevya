-- Removing a group message clears its text (as it does for private messages), but the old check refused empty text,
-- so "Delete" in a community and "Remove content" in admin both failed.
ALTER TABLE community_messages DROP CONSTRAINT community_messages_body_check;
ALTER TABLE community_messages ADD CONSTRAINT community_messages_body_check
  CHECK (char_length(body) <= 2000 AND (deleted_at IS NOT NULL OR char_length(body) >= 1));
