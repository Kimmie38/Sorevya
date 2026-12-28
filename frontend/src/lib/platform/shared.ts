/**
 * Couple and group profiles. Every adult has their own login and passes the age check themselves.
 * They join a shared profile by invite and explicit consent; nobody can add someone else.
 */
import { api, DEMO, HttpError } from "../api/client";
import { readSession, writeSession, type Session } from "../auth/session";
import { demoId, demoStore, saveDemo, wait } from "./demo";
import { demoModerate } from "./moderation";

export type SharedMember = { id: string; userId: string | null; name: string | null; email: string | null; role: "owner" | "member"; status: "active" | "invited"; verified: boolean };
export type SharedProfile = { id: string; kind: "couple" | "group"; name: string; description: string; members: SharedMember[] };
export type Invite = { kind: "couple" | "group"; name: string; invitedBy: string | null; status: string };

export const MAX_MEMBERS = { couple: 2, group: 6 } as const;

function syncSession(p: SharedProfile | null) {
  const s = readSession();
  if (!s) return;
  writeSession({ ...s, profileType: p?.kind ?? "single", shared: p ? { id: p.id, kind: p.kind, name: p.name, status: "active", role: "owner" } : null });
}

export async function getShared(): Promise<SharedProfile | null> {
  if (!DEMO) return (await api<{ profile: SharedProfile | null }>("/api/shared")).profile;
  await wait(150);
  const p = demoStore().shared;
  return p ? structuredClone(p) : null;
}

export async function createShared(kind: "couple" | "group", name: string, description: string): Promise<SharedProfile> {
  if (!DEMO) {
    const r = await api<{ profile: SharedProfile; session: Session }>("/api/shared", { body: { kind, name, description } });
    writeSession(r.session);
    return r.profile;
  }
  await wait(450);
  demoModerate(`${name}\n${description}`, "profile");
  const me = readSession();
  const p: SharedProfile = {
    id: demoId(),
    kind,
    name,
    description,
    members: [{ id: demoId(), userId: "me", name: me?.displayName ?? "You", email: me?.email ?? null, role: "owner", status: "active", verified: true }],
  };
  saveDemo((s) => (s.shared = p));
  syncSession(p);
  return p;
}

export async function updateShared(name: string, description: string) {
  if (!DEMO) return (await api<{ profile: SharedProfile }>("/api/shared", { method: "PATCH", body: { name, description } })).profile;
  await wait(300);
  demoModerate(`${name}\n${description}`, "profile");
  saveDemo((s) => s.shared && Object.assign(s.shared, { name, description }));
  return demoStore().shared!;
}

/** Send an invite by email. In the demo the invitee "joins" after a few seconds so you can see it happen. */
export async function inviteToShared(email: string): Promise<SharedProfile> {
  if (!DEMO) return (await api<{ profile: SharedProfile }>("/api/shared/invite", { body: { email } })).profile;
  await wait(500);
  const s = demoStore();
  if (!s.shared) throw new HttpError("Create your shared profile first.", 400, "no_profile");
  if (s.shared.members.length >= MAX_MEMBERS[s.shared.kind]) throw new HttpError(s.shared.kind === "couple" ? "A couple profile has two people." : "Groups can have up to 6 people.", 400, "full");
  if (s.shared.members.some((m) => m.email === email)) throw new HttpError("You've already invited that email.", 409, "already_invited");
  const id = demoId();
  saveDemo((x) => x.shared!.members.push({ id, userId: null, name: null, email, role: "member", status: "invited", verified: false }));
  setTimeout(() => {
    saveDemo((x) => {
      const m = x.shared?.members.find((y) => y.id === id);
      if (m) Object.assign(m, { status: "active", userId: id, name: email.split("@")[0].replace(/^\w/, (c) => c.toUpperCase()), verified: true });
    });
  }, 6000);
  return structuredClone(demoStore().shared!);
}

export async function removeSharedMember(id: string) {
  if (!DEMO) return (await api<{ profile: SharedProfile }>(`/api/shared/members/${id}`, { method: "DELETE" })).profile;
  await wait(250);
  saveDemo((s) => s.shared && (s.shared.members = s.shared.members.filter((m) => m.id !== id)));
  const p = demoStore().shared;
  return p ? structuredClone(p) : null;
}

export async function leaveShared() {
  if (!DEMO) {
    const r = await api<{ session: Session }>("/api/shared/leave", { method: "POST" });
    writeSession(r.session);
    return;
  }
  await wait(300);
  saveDemo((s) => (s.shared = null));
  syncSession(null);
}

export async function previewInvite(token: string): Promise<Invite> {
  if (!DEMO) return (await api<{ invite: Invite }>(`/api/shared/invite/${encodeURIComponent(token)}`)).invite;
  await wait(300);
  return { kind: "couple", name: "Sam & Alex", invitedBy: "Sam", status: "invited" };
}

export async function answerInvite(token: string, accept: boolean, consent: boolean) {
  if (!DEMO) {
    const r = await api<{ session: Session; profile: SharedProfile | null }>(`/api/shared/invite/${encodeURIComponent(token)}/${accept ? "accept" : "decline"}`, { body: { consent } });
    writeSession(r.session);
    return r.profile;
  }
  await wait(500);
  if (accept && !consent) throw new HttpError("Please confirm you agree to join.", 400, "consent_needed");
  if (!accept) return null;
  const me = readSession();
  const p: SharedProfile = {
    id: demoId(),
    kind: "couple",
    name: "Sam & Alex",
    description: "",
    members: [
      { id: demoId(), userId: "sam", name: "Sam", email: null, role: "owner", status: "active", verified: true },
      { id: demoId(), userId: "me", name: me?.displayName ?? "You", email: me?.email ?? null, role: "member", status: "active", verified: true },
    ],
  };
  saveDemo((s) => (s.shared = p));
  if (me) writeSession({ ...me, profileType: "couple", shared: { id: p.id, kind: "couple", name: p.name, status: "active", role: "member" } });
  return p;
}
