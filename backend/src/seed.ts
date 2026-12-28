/**
 * Seed data.
 *   npm run seed                 → creates/updates the admin from ADMIN_EMAIL + ADMIN_PASSWORD
 *   npm run seed -- --demo       → also adds 12 fictional, verified demo members (dev/staging only)
 */
import { exec, one, pool, tx } from "./db.js";
import { hashPassword } from "./lib/crypto.js";

const demo = [
  ["Jordan", "1992-04-12", "Clifton", "Bristol", 51.46, -2.62, ["Live music", "Sunday roasts", "Festivals", "Travel"], ["Dating", "Socials & events"]],
  ["Maya", "1997-08-02", "Northern Quarter", "Manchester", 53.48, -2.24, ["Cocktails", "Art & galleries", "Karaoke", "Brunch"], ["Dating", "Friendship"]],
  ["Aisha", "1996-01-20", "Jewellery Quarter", "Birmingham", 52.49, -1.91, ["Book clubs", "Dancing", "Live music"], ["Dating"]],
  ["Priya", "1999-06-15", "Hyde Park", "Leeds", 53.81, -1.57, ["Comedy", "Cocktails", "Travel"], ["Dating"]],
  ["Kai", "1994-11-30", "Baltic Triangle", "Liverpool", 53.39, -2.98, ["Festivals", "Live music", "Dancing"], ["Socials & events"]],
  ["Sam", "1991-03-08", "Stokes Croft", "Bristol", 51.46, -2.59, ["Hiking", "Foodie", "Travel"], ["Dating", "Friendship"]],
  ["Ellie", "1995-09-09", "Jesmond", "Newcastle", 54.99, -1.6, ["Beaches", "Wellness & spa", "Foodie"], ["Dating"]],
  ["Leo", "1990-12-01", "Roath", "Cardiff", 51.49, -3.16, ["Coffee", "Gaming", "Comedy"], ["Casual connections"]],
  ["Zara", "1998-02-14", "Shoreditch", "London", 51.53, -0.08, ["Art & galleries", "Brunch", "Travel"], ["Dating", "Socials & events"]],
  ["Ollie", "1993-07-22", "Leith", "Edinburgh", 55.97, -3.17, ["Hiking", "Whisky", "Live music"], ["Friendship"]],
  ["Nia", "1996-05-05", "Hockley", "Nottingham", 52.95, -1.14, ["Dancing", "Karaoke", "Cocktails"], ["Dating"]],
  ["Theo", "1989-10-10", "Clifton", "Bristol", 51.46, -2.61, ["Sunday roasts", "Comedy", "Live music"], ["Dating"]],
] as const;

async function main() {
  const email = process.env.ADMIN_EMAIL;
  const password = process.env.ADMIN_PASSWORD;
  if (email && password) {
    if (password.length < 12) throw new Error("ADMIN_PASSWORD must be at least 12 characters");
    const hash = await hashPassword(password);
    await tx(async (db) => {
      const u = await one<{ id: string }>(
        `INSERT INTO users (email, password_hash, display_name, dob, role, email_verified_at, age_verified_at, age_method, onboarded_at)
         VALUES ($1, $2, 'Sorevya Admin', '1990-01-01', 'admin', now(), now(), 'admin', now())
         ON CONFLICT (email) DO UPDATE SET password_hash = $2, role = 'admin', status = 'active'
         RETURNING id`,
        [email.toLowerCase(), hash],
        db,
      );
      await exec(`INSERT INTO profiles (user_id) VALUES ($1) ON CONFLICT DO NOTHING`, [u!.id], db);
      await exec(`INSERT INTO privacy (user_id, incognito) VALUES ($1, true) ON CONFLICT DO NOTHING`, [u!.id], db);
    });
    console.log("admin ready:", email);
  } else {
    console.log("ADMIN_EMAIL / ADMIN_PASSWORD not set: skipping admin");
  }

  if (process.argv.includes("--demo")) {
    if (process.env.NODE_ENV === "production") throw new Error("Refusing to add demo members in production");
    const hash = await hashPassword("DemoPass123!");
    for (const [name, dob, area, city, lat, lng, interests, lookingFor] of demo) {
      await tx(async (db) => {
        const u = await one<{ id: string }>(
          `INSERT INTO users (email, password_hash, first_name, display_name, dob, email_verified_at, age_verified_at, age_method, onboarded_at)
           VALUES ($1, $2, $3, $3, $4, now(), now(), 'demo', now())
           ON CONFLICT (email) DO UPDATE SET display_name = $3 RETURNING id`,
          [`${name.toLowerCase()}@demo.sorevya.test`, hash, name, dob],
          db,
        );
        await exec(
          `INSERT INTO profiles (user_id, bio, interests, looking_for, area, city, lat, lng)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
           ON CONFLICT (user_id) DO UPDATE SET interests = $3, looking_for = $4`,
          [u!.id, `Demo member from ${city}. Into ${interests.slice(0, 2).join(" and ").toLowerCase()}.`, interests, lookingFor, area, city, lat, lng],
          db,
        );
        await exec(`INSERT INTO privacy (user_id, reviewed_at) VALUES ($1, now()) ON CONFLICT DO NOTHING`, [u!.id], db);
      });
    }
    console.log(`demo members ready (${demo.length}); password for all: DemoPass123!`);
  }
  await pool.end();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
