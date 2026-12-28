/**
 * Shared SQL for showing a member to someone else (the viewer is always $1).
 * Location is rounded and hidden according to the member's privacy settings.
 */

export const MEMBER_FROM = `
  FROM users u
  JOIN profiles p ON p.user_id = u.id
  JOIN privacy pv ON pv.user_id = u.id
  LEFT JOIN profiles mp ON mp.user_id = $1`;

/** Who the viewer may see at all. */
export const MEMBER_VISIBLE = `
  u.status = 'active'
  AND u.role = 'member'
  AND u.email_verified_at IS NOT NULL
  AND u.age_verified_at IS NOT NULL
  AND u.id <> $1
  AND NOT is_blocked(u.id, $1)
  AND (NOT pv.incognito OR EXISTS (SELECT 1 FROM swipes s WHERE s.from_id = u.id AND s.to_id = $1 AND s.decision = 'like'))
  AND (pv.profile_visibility <> 'restricted' OR EXISTS (
    SELECT 1 FROM matches mt WHERE mt.user_a = LEAST(u.id, $1) AND mt.user_b = GREATEST(u.id, $1) AND mt.unmatched_at IS NULL))`;

/**
 * Extra rules for lists (discover, deck, suggestions, sponsored): only people who show up in search,
 * and only people in the viewer's own country, since only they can chat with each other.
 */
export const MEMBER_LISTED = `
  pv.show_in_search
  AND pv.profile_visibility <> 'restricted'
  AND u.onboarded_at IS NOT NULL
  AND u.country = (SELECT vu.country FROM users vu WHERE vu.id = $1)`;

/** Has a live paid boost ("Sponsored"). */
export const MEMBER_SPONSORED = `EXISTS (SELECT 1 FROM boosts b WHERE b.user_id = u.id AND now() BETWEEN b.starts_at AND b.ends_at)`;

const RAW_MILES = `miles_between(p.lat, p.lng, mp.lat, mp.lng)`;

export const MEMBER_MILES = `
  (CASE
    WHEN pv.location = 'hidden' OR p.lat IS NULL OR mp.lat IS NULL THEN NULL
    WHEN pv.location = 'approximate' THEN GREATEST(5, round(${RAW_MILES} / 5) * 5)
    ELSE GREATEST(1, round(${RAW_MILES}))
  END)::int`;

export const MEMBER_COLS = `
  u.id,
  u.display_name AS name,
  age_years(u.dob) AS age,
  CASE WHEN pv.location = 'area' THEN p.area END AS area,
  CASE WHEN pv.location <> 'hidden' THEN p.city END AS city,
  ${MEMBER_MILES} AS miles,
  (u.age_verified_at IS NOT NULL) AS verified,
  (pv.show_online AND u.last_active_at > now() - interval '5 minutes') AS online,
  CASE WHEN pv.show_online THEN u.last_active_at END AS "lastActive",
  p.bio,
  p.interests,
  p.looking_for AS "lookingFor",
  p.prompts,
  (SELECT m.id FROM media m WHERE m.owner_id = u.id AND m.kind = 'profile' AND m.status = 'live' ORDER BY m.position, m.created_at LIMIT 1) AS "photoId",
  (SELECT count(*)::int FROM media m WHERE m.owner_id = u.id AND m.kind = 'private' AND m.status = 'live') AS "privateCount",
  CASE
    WHEN match_between(u.id, $1) IS NOT NULL THEN 'connected'
    WHEN EXISTS (SELECT 1 FROM swipes s WHERE s.from_id = $1 AND s.to_id = u.id AND s.decision = 'like') THEN 'sent'
    WHEN EXISTS (SELECT 1 FROM swipes s WHERE s.from_id = u.id AND s.to_id = $1 AND s.decision = 'like') THEN 'incoming'
    ELSE 'none'
  END AS connection,
  match_between(u.id, $1) AS "matchId",
  u.account_type AS "profileType",
  p.gender,
  p.relationship_status AS "relationshipStatus",
  p.languages,
  CASE WHEN p.show_orientation THEN p.orientation END AS orientation,
  p.connection_types AS "connectionTypes",
  ${MEMBER_SPONSORED} AS sponsored,
  EXISTS (SELECT 1 FROM hosts h WHERE h.user_id = u.id AND h.enabled AND h.status = 'active') AS "isHost",
  (SELECT json_build_object('id', sp.id, 'kind', sp.kind, 'name', sp.name, 'description', sp.description,
            'members', (SELECT json_agg(json_build_object('id', o.user_id, 'name', ou.display_name) ORDER BY o.consented_at)
                        FROM shared_profile_members o JOIN users ou ON ou.id = o.user_id
                        WHERE o.profile_id = sp.id AND o.status = 'active'))
     FROM shared_profile_members sm JOIN shared_profiles sp ON sp.id = sm.profile_id
    WHERE sm.user_id = u.id AND sm.status = 'active') AS shared`;

export type MemberCard = {
  id: string;
  name: string;
  age: number;
  area: string | null;
  city: string | null;
  miles: number | null;
  verified: boolean;
  online: boolean;
  lastActive: string | null;
  bio: string;
  interests: string[];
  lookingFor: string[];
  prompts: { q: string; a: string }[];
  photoId: string | null;
  privateCount: number;
  connection: "none" | "sent" | "incoming" | "connected";
  matchId: string | null;
  profileType: "single" | "couple" | "group";
  gender: string | null;
  relationshipStatus: string | null;
  languages: string[];
  orientation: string | null;
  connectionTypes: string[];
  sponsored: boolean;
  isHost: boolean;
  shared: { id: string; kind: string; name: string; description: string; members: { id: string; name: string }[] } | null;
};

/** Can viewer see this moment? (moment alias `mo`, viewer $1) */
export const MOMENT_VISIBLE = `
  mo.deleted_at IS NULL
  AND (mo.author_id = $1 OR (
    NOT is_blocked(mo.author_id, $1)
    AND EXISTS (SELECT 1 FROM users au WHERE au.id = mo.author_id AND au.status = 'active')
    AND (mo.audience = 'everyone' OR match_between(mo.author_id, $1) IS NOT NULL)
  ))
  AND EXISTS (SELECT 1 FROM media mm WHERE mm.id = mo.media_id AND (mm.status = 'live' OR mo.author_id = $1))`;

export const MOMENT_COLS = `
  mo.id,
  mo.author_id AS "authorId",
  mo.media_id AS "mediaId",
  (SELECT mm.status FROM media mm WHERE mm.id = mo.media_id) AS status,
  mo.caption,
  mo.audience,
  mo.created_at AS "createdAt",
  (SELECT count(*)::int FROM moment_likes l WHERE l.moment_id = mo.id) AS likes,
  EXISTS (SELECT 1 FROM moment_likes l WHERE l.moment_id = mo.id AND l.user_id = $1) AS liked,
  (SELECT count(*)::int FROM moment_comments c WHERE c.moment_id = mo.id AND c.deleted_at IS NULL) AS "commentCount"`;
