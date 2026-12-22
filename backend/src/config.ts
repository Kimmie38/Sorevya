import { z } from "zod";

const bool = z
  .enum(["true", "false", "1", "0"])
  .transform((v) => v === "true" || v === "1");

const schema = z.object({
  NODE_ENV: z.enum(["development", "production", "test"]).default("development"),
  PORT: z.coerce.number().default(4000),
  HOST: z.string().default("0.0.0.0"),

  DATABASE_URL: z.string().url(),

  /** Public URL of the frontend, used in emails and for CORS, e.g. https://sorevya.co.uk */
  APP_URL: z.string().url().default("http://localhost:3000"),
  /** Extra allowed browser origins (comma separated), e.g. Netlify preview URLs */
  EXTRA_ORIGINS: z.string().default(""),
  /** Cookie domain, e.g. .sorevya.co.uk so app + api subdomains share the session */
  COOKIE_DOMAIN: z.string().optional(),
  SESSION_DAYS: z.coerce.number().default(30),

  /** Only trust CF-IPCountry when the API sits behind Cloudflare */
  TRUST_CLOUDFLARE: bool.default("false"),
  /** Dev only: pretend every request comes from this country */
  DEV_COUNTRY: z.string().length(2).optional(),

  MAIL_DRIVER: z.enum(["console", "resend"]).default("console"),
  MAIL_FROM: z.string().default("Sorevya <hello@sorevya.co.uk>"),
  RESEND_API_KEY: z.string().optional(),

  STORAGE_DIR: z.string().default("./uploads"),
  MAX_UPLOAD_MB: z.coerce.number().default(15),

  /** Age assurance: 'inhouse' = our own ID + live selfie checker (verifier service); 'dev' auto-passes (never in production). */
  AGE_PROVIDER: z.enum(["inhouse", "dev"]).default("dev"),
  VERIFIER_URL: z.string().url().default("http://localhost:8000"),
  VERIFIER_SECRET: z.string().default(""),
  /** 32-byte key (base64) used to encrypt ID images while a moderator reviews them */
  AGE_REVIEW_KEY: z.string().optional(),

  /** Sorevya AI: 'templates' works offline; 'anthropic' calls the Claude API */
  AI_PROVIDER: z.enum(["templates", "anthropic"]).default("templates"),
  ANTHROPIC_API_KEY: z.string().optional(),
  ANTHROPIC_MODEL: z.string().default("claude-haiku-5-5"),
  AI_DAILY_FREE: z.coerce.number().default(3),

  /** How long the admin console keeps activity before it is deleted (default: 2 years, so a year can be compared with the one before) */
  ACTIVITY_DAYS: z.coerce.number().int().min(30).default(740),
});

const parsed = schema.safeParse(process.env);
if (!parsed.success) {
  console.error("Invalid environment:", parsed.error.flatten().fieldErrors);
  process.exit(1);
}
export const config = parsed.data;

if (config.NODE_ENV === "production") {
  if (config.AGE_PROVIDER === "dev") throw new Error("AGE_PROVIDER=dev is not allowed in production");
  if (config.AGE_PROVIDER === "inhouse" && (!config.VERIFIER_SECRET || !config.AGE_REVIEW_KEY)) throw new Error("Set VERIFIER_SECRET and AGE_REVIEW_KEY");
  if (config.MAIL_DRIVER === "console") console.warn("MAIL_DRIVER=console: emails are only logged");
  if (config.DEV_COUNTRY) throw new Error("DEV_COUNTRY must not be set in production");
}

export const isProd = config.NODE_ENV === "production";
export const allowedOrigins = [config.APP_URL, ...config.EXTRA_ORIGINS.split(",").map((s) => s.trim()).filter(Boolean)].map((o) =>
  o.replace(/\/$/, ""),
);
