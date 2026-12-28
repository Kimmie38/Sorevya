import type { FastifyInstance, FastifyRequest } from "fastify";
import { config } from "../config.js";
import { one } from "../db.js";
import { track } from "../lib/activity.js";
import { isAllowed, type GeoSettings } from "../lib/geo.js";
import { HttpError } from "../lib/http.js";

/**
 * Country access control (admin-managed).
 * Country comes from Cloudflare's CF-IPCountry header, so the API must only be reachable
 * through Cloudflare (lock the VPS firewall to Cloudflare IPs) for this to be trustworthy.
 *  - mode 'allowlist': only listed countries (e.g. GB, NG)
 *  - mode 'blocklist': everyone except listed countries (e.g. NG)
 *  - mode 'off': no restriction (the default: Sorevya is open worldwide)
 */

let cache: { at: number; value: GeoSettings } | null = null;

export async function geoSettings(fresh = false): Promise<GeoSettings> {
  if (!fresh && cache && Date.now() - cache.at < 30_000) return cache.value;
  const row = await one<GeoSettings>(`SELECT mode, countries, block_unknown AS "blockUnknown" FROM geo_settings WHERE id = 1`);
  const value = row ?? { mode: "off", countries: [], blockUnknown: false };
  cache = { at: Date.now(), value };
  return value;
}
export const clearGeoCache = () => {
  cache = null;
};

export function countryOf(req: FastifyRequest): string | null {
  if (config.DEV_COUNTRY) return config.DEV_COUNTRY.toUpperCase();
  if (!config.TRUST_CLOUDFLARE) return null;
  const c = String(req.headers["cf-ipcountry"] ?? "").toUpperCase();
  // XX = unknown, T1 = Tor
  return /^[A-Z]{2}$/.test(c) && c !== "XX" ? c : null;
}

// Routes that work from anywhere: health, region status, admin, sign-in/out for admins, and Stripe's webhook
// (it comes from Stripe's servers, and is checked by its signature instead).
const OPEN = [/^\/api\/health/, /^\/api\/geo\/status/, /^\/api\/admin\//, /^\/api\/auth\/(login|logout|session)/, /^\/api\/payments\/webhook$/];

export async function geoPlugin(app: FastifyInstance) {
  app.addHook("onRequest", async (req) => {
    const url = req.url.split("?")[0];
    if (!url.startsWith("/api/") && !url.startsWith("/media/")) return;
    if (OPEN.some((r) => r.test(url))) return;
    const country = countryOf(req);
    if (!isAllowed(await geoSettings(), country)) {
      track(req, "security.region_blocked");
      throw new HttpError(451, "region_blocked", "Sorevya isn't available in your region yet.", { country });
    }
  });

  app.get("/api/geo/status", async (req) => {
    const country = countryOf(req);
    return { country, allowed: isAllowed(await geoSettings(), country) };
  });
}
