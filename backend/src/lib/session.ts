import { one, type Db, pool } from "../db.js";

/** The session object the frontend uses (mirrors frontend/src/lib/auth/session.ts). */
export type SessionPayload = {
  id: string;
  email: string;
  displayName: string;
  profileType: "single";
  role: string;
  plan: string;
  status: string;
  emailVerified: boolean;
  ageVerified: boolean;
  profileComplete: boolean;
  privacySet: boolean;
  photoId: string | null;
};

export async function sessionPayload(userId: string, db: Db = pool): Promise<SessionPayload> {
  const row = await one<SessionPayload>(
    `SELECT u.id, u.email, u.display_name AS "displayName", 'single' AS "profileType",
            u.role, u.plan, u.status,
            (u.email_verified_at IS NOT NULL) AS "emailVerified",
            (u.age_verified_at IS NOT NULL) AS "ageVerified",
            (char_length(p.bio) >= 20 AND cardinality(p.interests) >= 3 AND p.city IS NOT NULL
              AND EXISTS (SELECT 1 FROM media m WHERE m.owner_id = u.id AND m.kind = 'profile' AND m.status = 'live')) AS "profileComplete",
            (pv.reviewed_at IS NOT NULL) AS "privacySet",
            (SELECT m.id FROM media m WHERE m.owner_id = u.id AND m.kind = 'profile' AND m.status = 'live' ORDER BY m.position, m.created_at LIMIT 1) AS "photoId"
     FROM users u JOIN profiles p ON p.user_id = u.id JOIN privacy pv ON pv.user_id = u.id
     WHERE u.id = $1`,
    [userId],
    db,
  );
  if (!row) throw new Error("user missing");
  return row;
}
