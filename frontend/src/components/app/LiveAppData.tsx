"use client";

/**
 * Live app state: the same interface the screens use in demo mode (see AppData.tsx),
 * backed by the Sorevya API and its WebSocket for live chat and notifications.
 */
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { api, clock, HttpError, mediaUrl, timeAgo, wsUrl } from "@/lib/api/client";
import { writeSession, type Session } from "@/lib/auth/session";
import type { Member, Message } from "@/lib/mock/data";
import type { Audience, Comment, Post } from "@/lib/mock/posts";
import { seedForUrl } from "@/lib/photos";
import { useToast } from "../ui/Toast";
import {
  AI_DAILY_FREE,
  AppDataCtx,
  raisePaywall,
  type ChatInfo,
  type Ctx,
  type MyProfile,
  type Notification,
  type Photo,
  type Privacy,
  type SearchAllowance,
} from "./AppData";

// ---------------------------------------------------------------- API shapes
type ApiMember = {
  id: string;
  name: string;
  age: number;
  area: string | null;
  city: string | null;
  miles: number | null;
  verified: boolean;
  online: boolean;
  lastActive: string | null;
  bio: string;
  interests: string[];
  lookingFor: string[];
  prompts: { q: string; a: string }[];
  photoId: string | null;
  photoIds?: string[];
  privateCount: number;
  connection: "none" | "sent" | "incoming" | "connected";
  matchId: string | null;
  profileType?: "single" | "couple" | "group";
  gender?: string | null;
  relationshipStatus?: string | null;
  languages?: string[];
  orientation?: string | null;
  connectionTypes?: string[];
  sponsored?: boolean;
  isHost?: boolean;
  pricePerMessage?: number;
  headline?: string;
  shared?: Member["shared"];
};
type ApiComment = { id: string; momentId: string; authorId: string; authorName: string; body: string; createdAt: string };
type ApiMoment = {
  id: string;
  authorId: string;
  mediaId: string | null;
  status?: string;
  caption: string;
  audience: Audience;
  createdAt: string;
  likes?: number;
  liked?: boolean;
  commentCount?: number;
  mine?: boolean;
  author?: ApiMember | null;
  comments?: ApiComment[];
  locked?: boolean;
};
type ApiMessage = {
  id: string;
  matchId: string;
  senderId: string | null;
  kind: string;
  body: string;
  createdAt: string;
  readAt: string | null;
  credits?: number;
  settled?: "held" | "paid" | "refunded" | null;
};
type ApiConversation = {
  matchId: string;
  otherId: string;
  lastMessage: ApiMessage | null;
  unread: number;
  member: ApiMember;
  source?: "match" | "listing" | "host";
  startedBy?: string | null;
  listingTitle?: string | null;
  pricePerMessage?: number | null;
};
type ApiNotification = { id: string; kind: string; actorId: string | null; actorName?: string | null; refId: string | null; body: string; createdAt: string; readAt: string | null };

// ---------------------------------------------------------------- mapping
function toMember(a: ApiMember, known?: Member): Member {
  const ids = a.photoIds?.length ? a.photoIds : a.photoId ? [a.photoId] : [];
  const art = ids.length ? ids.map((id) => seedForUrl(mediaUrl(id))) : (known?.art ?? [a.name.length % 24]);
  return {
    id: a.id,
    name: a.name,
    age: a.age,
    area: a.area ?? "",
    city: a.city ?? "Location hidden",
    miles: a.miles ?? 0,
    verified: a.verified,
    online: a.online,
    lastActive: a.online ? "Online now" : a.lastActive ? `Active ${timeAgo(a.lastActive).toLowerCase()}` : "",
    bio: a.bio,
    interests: a.interests,
    lookingFor: a.lookingFor.length ? a.lookingFor : ["Just exploring"],
    prompts: a.prompts ?? [],
    art,
    privateCount: a.privateCount,
    profileType: a.profileType,
    gender: a.gender,
    relationshipStatus: a.relationshipStatus,
    languages: a.languages,
    orientation: a.orientation,
    connectionTypes: a.connectionTypes,
    sponsored: a.sponsored,
    isHost: a.isHost,
    hostPrice: a.pricePerMessage ?? known?.hostPrice,
    hostHeadline: a.headline ?? known?.hostHeadline,
    shared: a.shared ?? null,
  };
}

const toComment = (c: ApiComment, me: string): Comment => ({ id: c.id, by: c.authorId === me ? "me" : c.authorId, text: c.body, at: timeAgo(c.createdAt) });

function toPost(m: ApiMoment, me: string): Post {
  return {
    id: m.id,
    by: m.mine || m.authorId === me ? "me" : m.authorId,
    url: m.mediaId ? mediaUrl(m.mediaId) : undefined,
    scene: m.mediaId ? undefined : "sunset",
    caption: m.caption,
    at: timeAgo(m.createdAt),
    audience: m.audience,
    likes: m.likes ?? 0,
    comments: (m.comments ?? []).map((c) => toComment(c, me)),
    commentCount: m.commentCount,
    status: m.status === "live" || !m.status ? "live" : "scanning",
    locked: m.locked,
  };
}

function toMessage(x: ApiMessage, me: string, receipts = true): Message {
  const mine = x.senderId === me;
  const at = timeAgo(x.createdAt) === "Just now" ? clock(x.createdAt) : `${timeAgo(x.createdAt)} ${clock(x.createdAt)}`;
  if (x.kind === "photo_request") return { id: x.id, from: mine ? "me" : "them", kind: "photo-request", at, request: "pending" };
  if (x.kind === "photo_shared" || x.kind === "system" || !x.senderId)
    return { id: x.id, from: "them", kind: "system", text: mine ? "You shared your private photos" : x.body, at };
  return {
    id: x.id,
    from: mine ? "me" : "them",
    kind: "text",
    text: x.body,
    at,
    status: mine ? (x.readAt && receipts ? "read" : "delivered") : undefined,
    ...(x.credits ? { credits: x.credits, settled: x.settled ?? undefined } : {}),
  };
}

function toNotification(n: ApiNotification): Notification {
  const name = n.actorName ?? "";
  const text = name && n.body.startsWith(name + " ") ? n.body.slice(name.length + 1) : n.body;
  const kind = n.kind === "message" ? "message" : n.kind.startsWith("photo") ? "photo" : n.kind === "like" || n.kind === "match" ? "request" : n.kind;
  return { id: n.id, kind, memberId: n.actorId ?? "", text, at: timeAgo(n.createdAt), read: !!n.readAt };
}

const tmpId = () => `tmp-${Math.random().toString(36).slice(2, 10)}`;

// ---------------------------------------------------------------- provider
export function LiveAppDataProvider({ children }: { children: ReactNode }) {
  const toast = useToast();
  const [me, setMe] = useState<string>("");
  const [memberMap, setMemberMap] = useState<Record<string, Member>>({});
  const [conn, setConn] = useState<Record<string, "sent" | "incoming" | "connected">>({});
  const [matchIds, setMatchIds] = useState<Record<string, string>>({}); // memberId → matchId
  const [blocked, setBlocked] = useState<Set<string>>(new Set());
  const [liked, setLiked] = useState<Set<string>>(new Set());
  const [threads, setThreads] = useState<Record<string, Message[]>>({});
  const [unread, setUnread] = useState<Record<string, number>>({});
  const [typing, setTyping] = useState<Record<string, boolean>>({});
  const [incoming, setIncoming] = useState<string[]>([]);
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [aiCredits, setAiCredits] = useState(AI_DAILY_FREE);
  const [profile, setProfileState] = useState<MyProfile>({ bio: "", interests: [], lookingFor: [], prompts: [], city: "", photos: [] });
  const [privacy, setPrivacyState] = useState<Privacy>({
    location: "approximate",
    showOnline: true,
    readReceipts: true,
    whoCanMessage: "verified",
    incognito: false,
    moments: "everyone",
  });
  const [posts, setPosts] = useState<Post[]>([]);
  const [likedPosts, setLikedPosts] = useState<Set<string>>(new Set());
  const [decisions, setDecisions] = useState<Record<string, "liked" | "passed">>({});
  const [chatInfo, setChatInfo] = useState<Record<string, ChatInfo>>({});
  const loadedThreads = useRef(new Set<string>());
  const meRef = useRef("");
  const matchToMember = useRef<Record<string, string>>({});
  const membersRef = useRef<Record<string, Member>>({});
  membersRef.current = memberMap;

  const oops = useCallback(
    (e: unknown) => {
      const msg = e instanceof HttpError ? e.message : "Something went wrong. Please try again.";
      // Out of credits / daily cap / search limit: offer the top-up or upgrade instead of a plain error
      if (e instanceof HttpError && ["no_credits", "spend_cap", "search_limit"].includes(e.code)) return raisePaywall(e.code, msg);
      toast({ tone: "error", title: msg });
    },
    [toast],
  );

  /** A conversation's id, and how it started (match, ad reply, paid chat). */
  const rememberConversation = useCallback((memberId: string, matchId: string, info?: ChatInfo) => {
    matchToMember.current[matchId] = memberId;
    setMatchIds((m) => (m[memberId] === matchId ? m : { ...m, [memberId]: matchId }));
    if (info && info.source !== "match") setChatInfo((c) => ({ ...c, [memberId]: info }));
  }, []);

  /** Merge API members into the cache, and their connection state. */
  const absorb = useCallback((list: ApiMember[]) => {
    if (!list.length) return;
    setMemberMap((m) => {
      const n = { ...m };
      for (const a of list) n[a.id] = toMember(a, m[a.id]);
      return n;
    });
    setConn((c) => {
      const n = { ...c };
      for (const a of list) {
        if (a.connection === "none") delete n[a.id];
        else n[a.id] = a.connection;
      }
      return n;
    });
    const ids: Record<string, string> = {};
    for (const a of list) if (a.matchId) ids[a.id] = a.matchId;
    if (Object.keys(ids).length) {
      setMatchIds((m) => ({ ...m, ...ids }));
      for (const [memberId, matchId] of Object.entries(ids)) matchToMember.current[matchId] = memberId;
    }
  }, []);

  const loadMe = useCallback(async () => {
    const r = await api<{
      session: Session & { id: string };
      profile: { bio: string; interests: string[]; lookingFor: string[]; prompts: { q: string; a: string }[]; city: string | null; photos: { id: string; private: boolean; status: string }[] };
      privacy: Privacy;
    }>("/api/me");
    meRef.current = r.session.id;
    setMe(r.session.id);
    writeSession(r.session);
    setProfileState({
      bio: r.profile.bio,
      interests: r.profile.interests,
      lookingFor: r.profile.lookingFor,
      prompts: r.profile.prompts.length ? r.profile.prompts : [{ q: "My ideal Sunday", a: "" }],
      city: r.profile.city ?? "",
      photos: r.profile.photos.map((p) => ({ id: p.id, url: mediaUrl(p.id), seed: 0, private: p.private, status: p.status === "live" ? "live" : "scanning" })),
    });
    setPrivacyState(r.privacy);
    return r.session;
  }, []);

  // ------------------------------------------------------------ initial load
  useEffect(() => {
    let stop = false;
    (async () => {
      let session: Session;
      try {
        session = await loadMe();
      } catch {
        return;
      }
      if (stop) return;
      const me = meRef.current;
      const verified = session.emailVerified && session.ageVerified;
      const tasks: Promise<unknown>[] = [
        api<{ notifications: ApiNotification[] }>("/api/notifications").then((r) => !stop && setNotifications(r.notifications.map(toNotification))),
        api<{ blocks: { id: string }[] }>("/api/blocks").then((r) => !stop && setBlocked(new Set(r.blocks.map((b) => b.id)))),
      ];
      if (verified) {
        tasks.push(
          api<{ deck: ApiMember[] }>("/api/match/deck").then((r) => !stop && absorb(r.deck)),
          api<{ members: ApiMember[] }>("/api/discover").then((r) => !stop && absorb(r.members)),
          api<{ moments: ApiMoment[] }>("/api/feed").then((r) => {
            if (stop) return;
            absorb(r.moments.map((m) => m.author).filter((a): a is ApiMember => !!a));
            setPosts(r.moments.map((m) => toPost(m, me)));
            setLikedPosts(new Set(r.moments.filter((m) => m.liked).map((m) => m.id)));
          }),
          api<{ conversations: ApiConversation[] }>("/api/conversations").then((r) => {
            if (stop) return;
            absorb(r.conversations.map((c) => c.member));
            for (const c of r.conversations)
              rememberConversation(c.otherId, c.matchId, {
                source: c.source ?? "match",
                pricePerMessage: c.pricePerMessage,
                listingTitle: c.listingTitle,
                payer: c.startedBy === me,
              });
            setThreads((t) => {
              const n = { ...t };
              for (const c of r.conversations) if (!n[c.otherId]) n[c.otherId] = c.lastMessage ? [toMessage(c.lastMessage, me)] : [];
              return n;
            });
            setUnread(Object.fromEntries(r.conversations.map((c) => [c.otherId, c.unread])));
          }),
          api<{ members: ApiMember[] }>("/api/likes/incoming").then((r) => {
            if (stop) return;
            absorb(r.members);
            setIncoming(r.members.map((m) => m.id));
          }),
          api<{ remaining: number | null }>("/api/ai/credits").then((r) => !stop && setAiCredits(r.remaining ?? 999)),
        );
      }
      await Promise.allSettled(tasks);
    })();
    return () => {
      stop = true;
    };
  }, [loadMe, absorb, rememberConversation]);

  // ------------------------------------------------------------ live socket
  const socket = useRef<WebSocket | null>(null);
  useEffect(() => {
    if (!me) return;
    let closed = false;
    let retry = 1000;
    let ping: ReturnType<typeof setInterval>;
    const typingTimers: Record<string, ReturnType<typeof setTimeout>> = {};

    const connect = () => {
      const ws = new WebSocket(wsUrl());
      socket.current = ws;
      ws.onopen = () => {
        retry = 1000;
        ping = setInterval(() => ws.readyState === 1 && ws.send(JSON.stringify({ type: "ping" })), 25_000);
      };
      ws.onmessage = (ev) => {
        let e: { type: string; [k: string]: unknown };
        try {
          e = JSON.parse(String(ev.data));
        } catch {
          return;
        }
        if (e.type === "message") {
          const msg = e.message as ApiMessage;
          const memberId = matchToMember.current[msg.matchId];
          if (!memberId) return;
          setThreads((t) => {
            const list = t[memberId] ?? [];
            if (list.some((x) => x.id === msg.id)) return t;
            // Replace our optimistic copy if this is our own message coming back
            const withoutTmp = msg.senderId === meRef.current ? list.filter((x) => !(x.id.startsWith("tmp-") && x.text === msg.body)) : list;
            // In a paid chat, the host replying settles what was waiting
            const settled = msg.senderId && msg.senderId !== meRef.current ? withoutTmp.map((x) => (x.settled === "held" ? { ...x, settled: "paid" as const } : x)) : withoutTmp;
            return { ...t, [memberId]: [...settled, toMessage(msg, meRef.current)] };
          });
          if (msg.senderId && msg.senderId !== meRef.current) {
            setUnread((u) => ({ ...u, [memberId]: (u[memberId] ?? 0) + 1 }));
            setTyping((ty) => ({ ...ty, [memberId]: false }));
          }
        } else if (e.type === "read") {
          const memberId = matchToMember.current[String(e.matchId)];
          if (memberId) setThreads((t) => ({ ...t, [memberId]: (t[memberId] ?? []).map((m) => (m.from === "me" ? { ...m, status: "read" } : m)) }));
        } else if (e.type === "typing") {
          const memberId = matchToMember.current[String(e.matchId)];
          if (!memberId) return;
          setTyping((ty) => ({ ...ty, [memberId]: true }));
          clearTimeout(typingTimers[memberId]);
          typingTimers[memberId] = setTimeout(() => setTyping((ty) => ({ ...ty, [memberId]: false })), 3500);
        } else if (e.type === "match") {
          const member = e.member as ApiMember;
          absorb([member]);
          setThreads((t) => (t[member.id] ? t : { ...t, [member.id]: [] }));
        } else if (e.type === "notification") {
          const n = toNotification(e.notification as ApiNotification);
          setNotifications((all) => [n, ...all.filter((x) => x.id !== n.id)]);
          if (n.kind === "request" && n.memberId) setIncoming((ids) => (ids.includes(n.memberId) ? ids : [n.memberId, ...ids]));
        }
      };
      ws.onclose = () => {
        clearInterval(ping);
        if (closed) return;
        setTimeout(connect, retry);
        retry = Math.min(retry * 2, 30_000);
      };
    };
    connect();
    return () => {
      closed = true;
      clearInterval(ping);
      socket.current?.close();
    };
  }, [me, absorb]);

  // ------------------------------------------------------------ actions
  const likeMember = useCallback(
    async (id: string) => {
      setDecisions((d) => ({ ...d, [id]: "liked" }));
      setLiked((s) => new Set(s).add(id));
      try {
        const r = await api<{ matched: boolean; matchId: string | null; member?: ApiMember }>(`/api/match/${id}`, { body: { decision: "like" } });
        if (r.matched && r.matchId) {
          matchToMember.current[r.matchId] = id;
          setMatchIds((m) => ({ ...m, [id]: r.matchId! }));
          setConn((c) => ({ ...c, [id]: "connected" }));
          setThreads((t) => (t[id] ? t : { ...t, [id]: [{ id: tmpId(), from: "them", kind: "system", text: "You matched! Say hello 👋", at: "Just now" }] }));
          setIncoming((ids) => ids.filter((x) => x !== id));
        } else {
          setConn((c) => (c[id] ? c : { ...c, [id]: "sent" }));
        }
        return r.matched;
      } catch (e) {
        oops(e);
        return false;
      }
    },
    [oops],
  );

  const passMember = useCallback(
    (id: string) => {
      setDecisions((d) => ({ ...d, [id]: "passed" }));
      api(`/api/match/${id}`, { body: { decision: "pass" } }).catch(oops);
    },
    [oops],
  );

  const resetDecisions = useCallback(() => {
    setDecisions((d) => Object.fromEntries(Object.entries(d).filter(([, v]) => v === "liked")));
    api("/api/match/passes", { method: "DELETE" })
      .then(() => api<{ deck: ApiMember[] }>("/api/match/deck"))
      .then((r) => absorb(r.deck))
      .catch(oops);
  }, [absorb, oops]);

  const toggleLike = useCallback(
    (id: string) => {
      if (liked.has(id)) {
        setLiked((s) => {
          const n = new Set(s);
          n.delete(id);
          return n;
        });
        return;
      }
      void likeMember(id);
    },
    [liked, likeMember],
  );

  const declineRequest = useCallback(
    (id: string) => {
      setIncoming((ids) => ids.filter((x) => x !== id));
      passMember(id);
    },
    [passMember],
  );

  const block = useCallback(
    (id: string) => {
      setBlocked((s) => new Set(s).add(id));
      setConn((c) => {
        const n = { ...c };
        delete n[id];
        return n;
      });
      api(`/api/blocks/${id}`, { method: "POST" }).catch(oops);
    },
    [oops],
  );
  const unblock = useCallback(
    (id: string) => {
      setBlocked((s) => {
        const n = new Set(s);
        n.delete(id);
        return n;
      });
      api(`/api/blocks/${id}`, { method: "DELETE" }).catch(oops);
    },
    [oops],
  );

  /** Opening a thread: load its messages (once) and mark them read. */
  const markRead = useCallback(
    (memberId: string) => {
      const matchId = matchIds[memberId];
      if (!matchId) return;
      setUnread((u) => (u[memberId] ? { ...u, [memberId]: 0 } : u));
      api(`/api/conversations/${matchId}/read`, { method: "POST" }).catch(() => {});
      if (loadedThreads.current.has(memberId)) return;
      loadedThreads.current.add(memberId);
      api<{ messages: ApiMessage[] }>(`/api/conversations/${matchId}/messages`)
        .then((r) => setThreads((t) => ({ ...t, [memberId]: r.messages.map((m) => toMessage(m, meRef.current, privacy.readReceipts)) })))
        .catch(oops);
    },
    [matchIds, oops, privacy.readReceipts],
  );

  const send = useCallback(
    (memberId: string, msg: Omit<Message, "id" | "from" | "at">) => {
      const matchId = matchIds[memberId];
      if (msg.kind === "text" && msg.text) {
        if (!matchId) return;
        const tmp: Message = { ...msg, id: tmpId(), from: "me", at: clock(new Date()), status: "sent" };
        setThreads((t) => ({ ...t, [memberId]: [...(t[memberId] ?? []), tmp] }));
        api<{ message: ApiMessage }>(`/api/conversations/${matchId}/messages`, { body: { body: msg.text } })
          .then(({ message }) =>
            setThreads((t) => {
              const list = (t[memberId] ?? []).filter((x) => x.id !== tmp.id && x.id !== message.id);
              return { ...t, [memberId]: [...list, toMessage(message, meRef.current)] };
            }),
          )
          .catch((e) => {
            setThreads((t) => ({ ...t, [memberId]: (t[memberId] ?? []).filter((x) => x.id !== tmp.id) }));
            oops(e);
          });
      } else if (msg.kind === "photo-request") {
        // Ask to see their private photos (server posts the request into the chat)
        api(`/api/photo-requests/${memberId}`, { method: "POST" }).catch(oops);
      } else if (msg.kind === "photo") {
        // Share my private photos with them
        api(`/api/photo-requests/${memberId}/respond`, { body: { grant: true } })
          .then(() => toast({ tone: "success", title: "Private photos shared", body: "You can stop sharing any time from their profile." }))
          .catch(oops);
      } else if (msg.kind === "system") {
        setThreads((t) => ({ ...t, [memberId]: [...(t[memberId] ?? []), { ...msg, id: tmpId(), from: "them", at: clock(new Date()) }] }));
      }
    },
    [matchIds, oops, toast],
  );

  const updateMessage = useCallback(
    (memberId: string, msgId: string, patch: Partial<Message>) => {
      setThreads((t) => ({ ...t, [memberId]: (t[memberId] ?? []).map((m) => (m.id === msgId ? { ...m, ...patch } : m)) }));
      if (patch.request === "accepted" || patch.request === "declined") {
        api(`/api/photo-requests/${memberId}/respond`, { body: { grant: patch.request === "accepted" } }).catch(oops);
      }
    },
    [oops],
  );

  const lastTypingSent = useRef(0);
  const sendTyping = useCallback(
    (memberId: string) => {
      const matchId = matchIds[memberId];
      if (!matchId || Date.now() - lastTypingSent.current < 2000) return;
      lastTypingSent.current = Date.now();
      if (socket.current?.readyState === 1) socket.current.send(JSON.stringify({ type: "typing", matchId }));
    },
    [matchIds],
  );

  const markAllNotificationsRead = useCallback(() => {
    setNotifications((n) => n.map((x) => ({ ...x, read: true })));
    api("/api/notifications/read-all", { method: "POST" }).catch(() => {});
  }, []);

  // The server enforces the real limit; this keeps the counter on screen in step.
  const spendAiCredit = useCallback(() => {
    if (aiCredits <= 0) return false;
    setAiCredits((c) => Math.max(0, c - 1));
    return true;
  }, [aiCredits]);

  const setProfile = useCallback(
    async (next: MyProfile) => {
      const prev = profile;
      setProfileState(next);
      try {
        const fieldsChanged =
          next.bio !== prev.bio ||
          next.city !== prev.city ||
          JSON.stringify(next.interests) !== JSON.stringify(prev.interests) ||
          JSON.stringify(next.lookingFor) !== JSON.stringify(prev.lookingFor) ||
          JSON.stringify(next.prompts) !== JSON.stringify(prev.prompts);
        if (fieldsChanged) {
          const r = await api<{ session: Session }>("/api/me/profile", {
            method: "PATCH",
            body: {
              bio: next.bio,
              city: next.city || null,
              interests: next.interests,
              lookingFor: next.lookingFor,
              prompts: next.prompts.filter((p) => p.a.trim()),
            },
          });
          writeSession(r.session);
        }
        // New photos (picked on this device) → upload; removed photos → delete
        const added = next.photos.filter((p) => p.file && !prev.photos.some((x) => x.id === p.id));
        const removed = prev.photos.filter((p) => !p.file && !next.photos.some((x) => x.id === p.id));
        for (const p of removed) await api(`/api/me/photos/${p.id}`, { method: "DELETE" });
        for (const p of added) {
          const form = new FormData();
          form.append("file", p.file!);
          if (p.private) form.append("private", "true");
          await api("/api/me/photos", { form });
        }
        if (added.length || removed.length) await loadMe();
      } catch (e) {
        oops(e);
        await loadMe().catch(() => {});
      }
    },
    [profile, loadMe, oops],
  );

  const setPrivacy = useCallback(
    (p: Privacy) => {
      setPrivacyState(p);
      api<{ privacy: Privacy; session: Session }>("/api/me/privacy", { method: "PATCH", body: p })
        .then((r) => {
          setPrivacyState(r.privacy);
          writeSession(r.session);
        })
        .catch((e) => {
          oops(e);
          loadMe().catch(() => {});
        });
    },
    [loadMe, oops],
  );

  // ------------------------------------------------------------ moments
  const addPost = useCallback(
    (p: { url?: string; file?: File; caption: string; audience: Audience }) => {
      if (!p.file) {
        toast({ tone: "info", title: "Choose a photo from your device to share" });
        return;
      }
      const tmp: Post = { id: tmpId(), by: "me", url: p.url, caption: p.caption, audience: p.audience, at: "Just now", likes: 0, comments: [], status: "scanning" };
      setPosts((all) => [tmp, ...all]);
      const form = new FormData();
      form.append("file", p.file);
      form.append("caption", p.caption);
      form.append("audience", p.audience);
      api<{ moment: ApiMoment }>("/api/moments", { form })
        .then(({ moment }) => setPosts((all) => all.map((x) => (x.id === tmp.id ? toPost(moment, meRef.current) : x))))
        .catch((e) => {
          setPosts((all) => all.filter((x) => x.id !== tmp.id));
          oops(e);
        });
    },
    [oops, toast],
  );

  const deletePost = useCallback(
    (id: string) => {
      setPosts((all) => all.filter((x) => x.id !== id));
      api(`/api/moments/${id}`, { method: "DELETE" }).catch(oops);
    },
    [oops],
  );

  const setPostAudience = useCallback(
    (id: string, a: Audience) => {
      setPosts((all) => all.map((x) => (x.id === id ? { ...x, audience: a } : x)));
      api(`/api/moments/${id}`, { method: "PATCH", body: { audience: a } }).catch(oops);
    },
    [oops],
  );

  const togglePostLike = useCallback(
    (id: string) => {
      const on = likedPosts.has(id);
      setLikedPosts((prev) => {
        const n = new Set(prev);
        if (on) n.delete(id);
        else n.add(id);
        return n;
      });
      setPosts((all) => all.map((x) => (x.id === id ? { ...x, likes: x.likes + (on ? -1 : 1) } : x)));
      api(`/api/moments/${id}/like`, { method: on ? "DELETE" : "POST" }).catch(oops);
    },
    [likedPosts, oops],
  );

  const addComment = useCallback(
    (postId: string, text: string) => {
      api<{ comment: ApiComment }>(`/api/moments/${postId}/comments`, { body: { body: text } })
        .then(({ comment }) =>
          setPosts((all) =>
            all.map((x) =>
              x.id === postId ? { ...x, comments: [...x.comments, toComment(comment, meRef.current)], commentCount: (x.commentCount ?? x.comments.length) + 1 } : x,
            ),
          ),
        )
        .catch(oops);
    },
    [oops],
  );

  const loadComments = useCallback((postId: string) => {
    api<{ comments: ApiComment[] }>(`/api/moments/${postId}/comments`)
      .then(({ comments }) =>
        setPosts((all) => all.map((x) => (x.id === postId ? { ...x, comments: comments.map((c) => toComment(c, meRef.current)), commentCount: comments.length } : x))),
      )
      .catch(() => {});
  }, []);

  const loadMemberMoments = useCallback((memberId: string) => {
    api<{ moments: ApiMoment[] }>(`/api/members/${memberId}/moments`)
      .then(({ moments }) =>
        setPosts((all) => {
          const have = new Set(all.map((p) => p.id));
          const extra = moments.filter((m) => !have.has(m.id)).map((m) => toPost({ ...m, authorId: memberId }, meRef.current));
          return [...all, ...extra];
        }),
      )
      .catch(() => {});
  }, []);

  const canSee = useCallback((post: Post) => !post.locked, []);

  /** A conversation the API just opened (ad reply or paid chat): show it and load its messages. */
  const openChat = useCallback(
    (m: Member, info: ChatInfo, opts: { matchId?: string; firstMessage?: string } = {}) => {
      setMemberMap((x) => (x[m.id] ? x : { ...x, [m.id]: m }));
      if (!opts.matchId) return;
      rememberConversation(m.id, opts.matchId, info);
      setThreads((t) => ({ ...t, [m.id]: t[m.id] ?? [] }));
      api<{ messages: ApiMessage[] }>(`/api/conversations/${opts.matchId}/messages`)
        .then((r) => setThreads((t) => ({ ...t, [m.id]: r.messages.map((x) => toMessage(x, meRef.current, privacy.readReceipts)) })))
        .catch(() => {});
    },
    [rememberConversation, privacy.readReceipts],
  );

  const loadMembers = useCallback(
    async (path: string, key: string) => {
      const r = await api<Record<string, (ApiMember & { reasons?: string[]; score?: number })[]>>(path);
      const list = r[key] ?? [];
      absorb(list);
      return list.map((a) => ({ ...toMember(a, membersRef.current[a.id]), reasons: a.reasons, score: a.score }));
    },
    [absorb],
  );

  /** A search on the server (it counts against the free daily allowance). The people found join the list. */
  const searchMembers = useCallback(
    async (q: Record<string, string | number | boolean | undefined>): Promise<SearchAllowance> => {
      const r = await api<{ members: ApiMember[]; searches: SearchAllowance }>("/api/discover", { query: q });
      absorb(r.members);
      return r.searches;
    },
    [absorb],
  );

  const members = useMemo(() => Object.values(memberMap), [memberMap]);
  const memberById = useCallback((id: string) => membersRef.current[id] ?? memberMap[id], [memberMap]);

  const value = useMemo<Ctx>(
    () => ({
      live: true,
      members,
      memberById,
      sendTyping,
      loadComments,
      loadMemberMoments,
      liked,
      toggleLike,
      connection: (id) => conn[id] ?? "none",
      connect: (id) => void likeMember(id),
      acceptRequest: (id) => void likeMember(id),
      declineRequest,
      blocked,
      block,
      unblock,
      threads,
      unread,
      markRead,
      send,
      updateMessage,
      typing,
      incoming,
      notifications,
      markAllNotificationsRead,
      aiCredits,
      spendAiCredit,
      profile,
      setProfile: (p) => void setProfile(p),
      privacy,
      setPrivacy,
      posts,
      addPost,
      deletePost,
      setPostAudience,
      likedPosts,
      togglePostLike,
      addComment,
      canSee,
      chatInfo,
      openChat,
      searchMembers,
      loadMembers,
      decisions,
      likeMember,
      passMember,
      resetDecisions,
    }),
    [
      members, memberById, sendTyping, loadComments, loadMemberMoments, liked, toggleLike, conn, likeMember, declineRequest, blocked, block, unblock,
      threads, unread, markRead, send, updateMessage, typing, incoming, notifications, markAllNotificationsRead, aiCredits, spendAiCredit,
      profile, setProfile, privacy, setPrivacy, posts, addPost, deletePost, setPostAudience, likedPosts, togglePostLike, addComment, canSee,
      chatInfo, openChat, searchMembers, loadMembers, decisions, passMember, resetDecisions,
    ],
  );

  return <AppDataCtx.Provider value={value}>{children}</AppDataCtx.Provider>;
}

export type { Photo };
