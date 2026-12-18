export type GeoSettings = { mode: "off" | "allowlist" | "blocklist"; countries: string[]; blockUnknown: boolean };

export function isAllowed(s: GeoSettings, country: string | null) {
  if (s.mode === "off") return true;
  // Unknown country (no Cloudflare header, Tor, etc.): allowed unless the admin blocks unknowns.
  if (!country) return !s.blockUnknown;
  return s.mode === "allowlist" ? s.countries.includes(country) : !s.countries.includes(country);
}
