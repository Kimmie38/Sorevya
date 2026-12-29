import { one, type Db, pool } from "../db.js";
import { config } from "../config.js";
import { EFFECTIVE_PLAN } from "../plugins/auth.js";

/** The session object the frontend uses (mirrors frontend/src/lib/auth/session.ts). */
export type SessionPayload = {
  id: string;
  email: string;
  firstName: string | null;
  displayName: string;
  profileType: "single" | "couple" | "group";
  country: string;
  role: string;
  plan: string;
  premiumUntil: string | null;
  status: string;
  emailVerified: boolean;
  ageVerified: boolean;
  /** Finished the set-up screens (account type, display name, city …) */
  onboarded: boolean;
  profileComplete: boolean;
  privacySet: boolean;
  photoId: string | null;
  credits: number;
  isHost: boolean;
  shared: { id: string; kind: string; name: string; status: string; role: string } | null;
  /** Staff only: minutes without activity before they're signed out */
  idleMinutes?: number;
};

export async function sessionPayload(userId: string, db: Db = pool): Promise<SessionPayload> {
  const row = await one<SessionPayload>(
    `SELECT u.id, u.email, u.first_name AS "firstName", u.display_name AS "displayName", u.account_type AS "profileType",
            u.country, u.role, ${EFFECTIVE_PLAN} AS plan, u.premium_until AS "premiumUntil", u.status,
            (u.email_verified_at IS NOT NULL) AS "emailVerified",
            (u.age_verified_at IS NOT NULL) AS "ageVerified",
            (u.onboarded_at IS NOT NULL) AS onboarded,
            (char_length(p.bio) >= 20 AND cardinality(p.interests) >= 3 AND p.city IS NOT NULL
              AND EXISTS (SELECT 1 FROM media m WHERE m.owner_id = u.id AND m.kind = 'profile' AND m.status = 'live')) AS "profileComplete",
            (pv.reviewed_at IS NOT NULL) AS "privacySet",
            (SELECT m.id FROM media m WHERE m.owner_id = u.id AND m.kind = 'profile' AND m.status = 'live' ORDER BY m.position, m.created_at LIMIT 1) AS "photoId",
            (SELECT COALESCE(sum(delta), 0)::int FROM credit_ledger c WHERE c.user_id = u.id) AS credits,
            EXISTS (SELECT 1 FROM hosts h WHERE h.user_id = u.id AND h.enabled AND h.status = 'active') AS "isHost",
            (SELECT json_build_object('id', sp.id, 'kind', sp.kind, 'name', sp.name, 'status', sm.status, 'role', sm.role)
               FROM shared_profile_members sm JOIN shared_profiles sp ON sp.id = sm.profile_id
              WHERE sm.user_id = u.id AND sm.status IN ('active', 'invited') ORDER BY sm.status = 'active' DESC LIMIT 1) AS shared
     FROM users u JOIN profiles p ON p.user_id = u.id JOIN privacy pv ON pv.user_id = u.id
     WHERE u.id = $1`,
    [userId],
    db,
  );
  if (!row) throw new Error("user missing");
  return row.role === "member" ? row : { ...row, idleMinutes: config.STAFF_IDLE_MINUTES };
}
