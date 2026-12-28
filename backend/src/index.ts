import { buildApp } from "./app.js";
import { config } from "./config.js";
import { pool } from "./db.js";
import { refundUnanswered } from "./lib/payments.js";
import { expireReviews } from "./routes/ageCheck.js";

const app = await buildApp();

// Housekeeping every hour: expired sessions/codes/tokens and old activity.
const cleanup = setInterval(
  () => {
    pool
      .query(
        `WITH a AS (DELETE FROM sessions WHERE expires_at < now()),
              b AS (DELETE FROM email_codes WHERE expires_at < now() - interval '1 day'),
              c AS (DELETE FROM auth_tokens WHERE expires_at < now() - interval '1 day'),
              d AS (DELETE FROM activity_events WHERE at < now() - make_interval(days => $1)),
              e AS (DELETE FROM user_days WHERE day < current_date - $1::int),
              f AS (UPDATE listings SET status = 'expired' WHERE status = 'live' AND expires_at < now()),
              g AS (DELETE FROM usage_counters WHERE day < current_date - 7)
         SELECT 1`,
        [config.ACTIVITY_DAYS],
      )
      .catch((e) => app.log.error(e));
    expireReviews(app.log).catch((e) => app.log.error(e));
    // Paid chat messages nobody answered in time go back to the sender.
    refundUnanswered().catch((e) => app.log.error(e));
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
