/** Every page of the admin area. `admin`: admins only, not moderators (keep in step with ADMINS_ONLY in proxy.ts). */
export const SECTIONS = [
  { id: "overview", label: "Overview" },
  { id: "analytics", label: "Analytics" },
  { id: "activity", label: "Activity", admin: true },
  { id: "reports", label: "Reports" },
  { id: "age-checks", label: "Age checks" },
  { id: "photos", label: "Photo checks" },
  { id: "ads", label: "Ads review" },
  { id: "payments", label: "Payments & fraud", admin: true },
  { id: "community", label: "Communities & hosts" },
  { id: "members", label: "Members" },
  { id: "countries", label: "Countries", admin: true },
  { id: "staff-log", label: "Staff log", admin: true },
] as const satisfies readonly { id: string; label: string; admin?: boolean }[];

export type SectionId = (typeof SECTIONS)[number]["id"];

export const adminPath = (id: SectionId) => (id === "overview" ? "/admin" : `/admin/${id}`);
export const adminsOnly = (id: SectionId) => SECTIONS.some((s) => s.id === id && "admin" in s);
