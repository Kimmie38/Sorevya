import type { WebSocket } from "ws";

/**
 * Live events over WebSocket (/api/ws). One process keeps a map of userId → sockets.
 * If you run more than one API instance later, publish through Redis or Postgres LISTEN/NOTIFY instead.
 */
const sockets = new Map<string, Set<WebSocket>>();

export function addSocket(userId: string, ws: WebSocket) {
  let set = sockets.get(userId);
  if (!set) sockets.set(userId, (set = new Set()));
  set.add(ws);
  ws.on("close", () => {
    set!.delete(ws);
    if (!set!.size) sockets.delete(userId);
  });
}

export type LiveEvent =
  | { type: "message"; matchId: string; message: unknown }
  | { type: "read"; matchId: string; by: string; at: string }
  | { type: "typing"; matchId: string; from: string }
  | { type: "match"; matchId: string; member: unknown }
  | { type: "notification"; notification: unknown }
  | { type: "photo_grant"; ownerId: string; status: string }
  | { type: "community_message"; communityId: string; message: unknown }
  | { type: "community_deleted"; communityId: string; messageId: string };

export function emit(userId: string, event: LiveEvent) {
  const set = sockets.get(userId);
  if (!set) return;
  const data = JSON.stringify(event);
  for (const ws of set) if (ws.readyState === 1) ws.send(data);
}

export const isConnected = (userId: string) => sockets.has(userId);

export function disconnectUser(userId: string) {
  for (const ws of sockets.get(userId) ?? []) ws.close(4001, "signed out");
}
