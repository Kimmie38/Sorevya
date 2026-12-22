import { buildApp } from "./app.js";
import { config } from "./config.js";
import { pool } from "./db.js";
import { expireReviews } from "./routes/ageCheck.js";

const app = await buildApp();

// Housekeeping every hour: expired sessions/codes/tokens.
const cleanup = setInterval(
  () => {
    pool
      .query(
        `WITH a AS (DELETE FROM sessions WHERE expires_at < now()),
              b AS (DELETE FROM email_codes WHERE expires_at < now() - interval '1 day'),
              c AS (DELETE FROM auth_tokens WHERE expires_at < now() - interval '1 day')
         SELECT 1`,
      )
      .catch((e) => app.log.error(e));
    expireReviews().catch((e) => app.log.error(e));
  },
  60 * 60 * 1000,
);

const close = async () => {
  clearInterval(cleanup);
  await app.close();
  await pool.end();
  process.exit(0);
};
process.on("SIGTERM", close);
process.on("SIGINT", close);

await app.listen({ port: config.PORT, host: config.HOST });
