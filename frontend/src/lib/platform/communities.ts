/** Communities: groups with a shared chat. Same-country only, like every chat on Sorevya. */
import { api, DEMO, HttpError, mediaUrl } from "../api/client";
import { isPremium, readSession } from "../auth/session";
import { memberById } from "../mock/data";
import { photoForSeed } from "../photos";
import { demoId, demoStore, saveDemo, wait, type DemoCommunity } from "./demo";
import { demoModerate } from "./moderation";

export const TOPICS = ["Social", "Nights out", "Fitness", "Food & drink", "Music", "Books & film", "Travel", "Gaming", "LGBTQ+", "Couples", "Wellbeing", "Local"];

export type Community = {
  id: string;
  name: string;
  description: string;
  topic: string;
  privacy: "public" | "private";
  city: string | null;
  members: number;
  myRole: "owner" | "moderator" | "member" | null;
  myStatus: "member" | "requested" | "banned" | null;
  unread: number | null;
  lastMessage: { body: string; createdAt: string; senderName: string | null } | null;
};
export type GroupMessage = { id: string; communityId: string; senderId: string | null; senderName: string | null; photoUrl: string | null; body: string; createdAt: string; mine: boolean };
export type GroupMember = { id: string; name: string; role: string; status: string; photoUrl: string | null };

function fromDemo(c: DemoCommunity): Community {
  const last = c.messages[c.messages.length - 1];
  return {
    id: c.id,
    name: c.name,
    description: c.description,
    topic: c.topic,
    privacy: c.privacy,
    city: c.city,
    members: c.members.length,
    myRole: c.myRole,
    myStatus: c.myStatus,
    unread: c.myStatus === "member" ? c.messages.filter((m) => m.senderId !== "me" && m.createdAt > c.lastRead).length : null,
    lastMessage: c.myStatus === "member" && last ? { body: last.body, createdAt: last.createdAt, senderName: last.senderName } : null,
  };
}
const demoPhoto = (id: string | null) => {
  const m = id ? memberById(id) : null;
  return m ? (photoForSeed(m.art[0]) ?? null) : null;
};

export async function listCommunities(q: { q?: string; topic?: string } = {}): Promise<{ mine: Community[]; discover: Community[] }> {
  if (!DEMO) return api("/api/communities", { query: q });
  await wait(300);
  const all = demoStore().communities;
  const term = q.q?.toLowerCase();
  return {
    mine: all.filter((c) => c.myStatus).map(fromDemo),
    discover: all
      .filter((c) => !c.myStatus && (!q.topic || c.topic === q.topic) && (!term || `${c.name} ${c.description} ${c.city ?? ""}`.toLowerCase().includes(term)))
      .map(fromDemo)
      .sort((a, b) => b.members - a.members),
  };
}

export async function getCommunity(id: string): Promise<Community> {
  if (!DEMO) return (await api<{ community: Community }>(`/api/communities/${id}`)).community;
  await wait(150);
  const c = demoStore().communities.find((x) => x.id === id);
  if (!c) throw new HttpError("This community isn't available", 404, "not_found");
  return fromDemo(c);
}

export async function createCommunity(input: { name: string; description: string; topic: string; privacy: "public" | "private"; city?: string | null }): Promise<{ id: string }> {
  if (!DEMO) return api("/api/communities", { body: input });
  await wait(600);
  const owned = demoStore().communities.filter((c) => c.myRole === "owner").length;
  const limit = isPremium(readSession()) ? 5 : 1;
  if (owned >= limit) throw new HttpError(limit === 1 ? "Free members can run 1 community. Go Premium to run up to 5." : `You can run ${limit} communities.`, 400, "create_limit");
  demoModerate(`${input.name}\n${input.description}`, "community");
  const me = readSession()?.displayName ?? "You";
  const id = demoId();
  const now = new Date().toISOString();
  saveDemo((s) =>
    s.communities.unshift({
      id,
      ...input,
      city: input.city ?? null,
      members: [{ id: "me", name: me, role: "owner" }],
      myStatus: "member",
      myRole: "owner",
      messages: [{ id: demoId(), senderId: null, senderName: "", body: `${me} started ${input.name}. Say hello!`, createdAt: now }],
      lastRead: now,
      createdAt: now,
    }),
  );
  return { id };
}

export async function joinCommunity(id: string): Promise<{ status: "member" | "requested" }> {
  if (!DEMO) return api(`/api/communities/${id}/join`, { method: "POST" });
  await wait(400);
  let status: "member" | "requested" = "member";
  saveDemo((s) => {
    const c = s.communities.find((x) => x.id === id)!;
    status = c.privacy === "private" ? "requested" : "member";
    c.myStatus = status;
    c.myRole = "member";
    if (status === "member") c.members.push({ id: "me", name: readSession()?.displayName ?? "You", role: "member" });
  });
  return { status };
}

export async function leaveCommunity(id: string) {
  if (!DEMO) return api(`/api/communities/${id}/leave`, { method: "POST" });
  await wait(300);
  saveDemo((s) => {
    const c = s.communities.find((x) => x.id === id)!;
    c.myStatus = null;
    c.myRole = null;
    c.members = c.members.filter((m) => m.id !== "me");
    if (!c.members.length) s.communities = s.communities.filter((x) => x.id !== id);
  });
}

type ApiGroupMessage = Omit<GroupMessage, "photoUrl" | "mine"> & { senderPhotoId: string | null };

export async function groupMessages(id: string): Promise<GroupMessage[]> {
  const me = readSession()?.id;
  if (!DEMO) {
    const r = await api<{ messages: ApiGroupMessage[] }>(`/api/communities/${id}/messages`);
    return r.messages.map((m) => toGroupMessage(m, me));
  }
  await wait(250);
  const c = demoStore().communities.find((x) => x.id === id);
  return (c?.messages ?? []).map((m) => ({ ...m, communityId: id, photoUrl: demoPhoto(m.senderId), mine: m.senderId === "me" }));
}

export const toGroupMessage = (m: ApiGroupMessage, me?: string): GroupMessage => ({
  ...m,
  photoUrl: m.senderPhotoId ? mediaUrl(m.senderPhotoId) : null,
  mine: !!me && m.senderId === me,
});

/** Send to the group. Sorevya AI blocks threats, hate and explicit content. */
export async function sendGroupMessage(id: string, body: string): Promise<GroupMessage> {
  if (!DEMO) {
    const r = await api<{ message: ApiGroupMessage }>(`/api/communities/${id}/messages`, { body: { body } });
    return toGroupMessage(r.message, readSession()?.id);
  }
  await wait(200);
  demoModerate(body, "group");
  const msg = { id: demoId(), senderId: "me", senderName: readSession()?.displayName ?? "You", body, createdAt: new Date().toISOString() };
  saveDemo((s) => {
    const c = s.communities.find((x) => x.id === id)!;
    c.messages.push(msg);
    c.lastRead = msg.createdAt;
  });
  return { ...msg, communityId: id, photoUrl: null, mine: true };
}

/** Demo only: someone in the group answers now and then, so the chat feels alive. */
export function demoGroupReply(id: string): GroupMessage | null {
  const c = demoStore().communities.find((x) => x.id === id);
  const who = c?.members.find((m) => m.id.startsWith("m") && m.id !== "me");
  if (!c || !who) return null;
  const lines = ["Love that idea!", "I'm in 🙌", "Ha, same here", "What time works for everyone?", "Count me in for next time"];
  const msg = { id: demoId(), senderId: who.id, senderName: who.name, body: lines[Math.floor(Math.random() * lines.length)], createdAt: new Date().toISOString() };
  saveDemo(() => {
    c.messages.push(msg);
    c.lastRead = msg.createdAt;
  });
  return { ...msg, communityId: id, photoUrl: demoPhoto(who.id), mine: false };
}

export async function markGroupRead(id: string) {
  if (!DEMO) return api(`/api/communities/${id}/read`, { method: "POST" }).catch(() => {});
  saveDemo((s) => {
    const c = s.communities.find((x) => x.id === id);
    if (c) c.lastRead = new Date().toISOString();
  });
}

export async function groupMembers(id: string): Promise<GroupMember[]> {
  if (!DEMO) {
    const r = await api<{ members: (Omit<GroupMember, "photoUrl"> & { photoId: string | null })[] }>(`/api/communities/${id}/members`);
    return r.members.map((m) => ({ ...m, photoUrl: m.photoId ? mediaUrl(m.photoId) : null }));
  }
  await wait(200);
  const c = demoStore().communities.find((x) => x.id === id);
  return (c?.members ?? [])
    .filter((m) => !m.id.startsWith("x"))
    .map((m) => ({ id: m.id, name: m.name, role: m.role, status: "member", photoUrl: demoPhoto(m.id) }));
}
