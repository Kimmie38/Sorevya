-- Sorevya is open worldwide. The country rules stay in the admin area (Countries), but the default is no longer
-- "UK only". Only changes the setting if it is still the original default, so an admin's own choice is kept.
UPDATE geo_settings SET mode = 'off'
WHERE id = 1 AND mode = 'allowlist' AND countries = ARRAY['GB']::text[];
