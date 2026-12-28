"use client";

import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from "react";
import {
  cannedReplies,
  connectedSeed,
  incomingRequests,
  initialThreads,
  memberById as demoMemberById,
  members as demoMembers,
  notificationsSeed,
  unreadSeed,
  type Member,
  type Message,
} from "@/lib/mock/data";
import { DEMO, HttpError } from "@/lib/api/client";
import { isPremium, readSession } from "@/lib/auth/session";
import { demoStore, saveDemo } from "@/lib/platform/demo";
import { demoModerate } from "@/lib/platform/moderation";
import { demoSpendCredits } from "@/lib/platform/payments";
import { useToast } from "../ui/Toast";
import { readOnboarding } from "@/lib/onboarding";
import { LiveAppDataProvider } from "./LiveAppData";
import type { Scene } from "./MomentArt";
import { likesYou, postsSeed, type Audience, type Post } from "@/lib/mock/posts";

/**
 * In-memory app state for the frontend demo (resets on reload).
 * Each action names the API call that will replace it.
 */

export type Photo = { id: string; url?: string; file?: File; seed: number; private: boolean; status: "scanning" | "live" };

export type MyProfile = {
  bio: string;
  interests: string[];
  lookingFor: string[];
  prompts: { q: string; a: string }[];
  city: string;
  photos: Photo[];
};

export type Privacy = {
  location: "area" | "approximate" | "hidden";
  showOnline: boolean;
  readReceipts: boolean;
  whoCanMessage: "verified" | "connections";
  incognito: boolean;
  /** Default audience for new Moments, and who may see them on your profile */
  moments: Audience;
  /** Show names and message text in phone notifications (off = discreet) */
  pushPreviews?: boolean;
};

export type Notification = { id: string; kind: string; memberId: string; text: string; at: string; read: boolean };

/** How a conversation started: a match, a reply to an ad, or a paid chat with a host. */
export type ChatInfo = { source: "match" | "listing" | "host"; pricePerMessage?: number | null; listingTitle?: string | null; payer?: boolean };
export type SearchAllowance = { unlimited: boolean; remaining: number | null; daily: number };

/** Paid chats and limits raise this event so any screen can offer a top-up / upgrade. */
export const PAYWALL_EVENT = "sorevya:paywall";
export function raisePaywall(code: string, message: string) {
  window.dispatchEvent(new CustomEvent(PAYWALL_EVENT, { detail: { code, message } }));
}

export type Ctx = {
  /** true when talking to the real API */
  live: boolean;
  members: Member[];
  memberById: (id: string) => Member | undefined;
  sendTyping: (memberId: string) => void;
  loadComments: (postId: string) => void;
  loadMemberMoments: (memberId: string) => void;
  liked: Set<string>;
  toggleLike: (id: string) => void;
  connection: (id: string) => "none" | "sent" | "incoming" | "connected";
  connect: (id: string) => void;
  acceptRequest: (id: string) => void;
  declineRequest: (id: string) => void;
  blocked: Set<string>;
  block: (id: string) => void;
  unblock: (id: string) => void;
  threads: Record<string, Message[]>;
  unread: Record<string, number>;
  markRead: (id: string) => void;
  send: (id: string, msg: Omit<Message, "id" | "from" | "at">) => void;
  updateMessage: (threadId: string, msgId: string, patch: Partial<Message>) => void;
  typing: Record<string, boolean>;
  incoming: string[];
  notifications: Notification[];
  markAllNotificationsRead: () => void;
  aiCredits: number;
  spendAiCredit: () => boolean;
  profile: MyProfile;
  setProfile: (p: MyProfile) => void;
  privacy: Privacy;
  setPrivacy: (p: Privacy) => void;
  // Moments (photo posts)
  posts: Post[];
  addPost: (p: { url?: string; file?: File; scene?: Scene; caption: string; audience: Audience }) => void;
  deletePost: (id: string) => void;
  setPostAudience: (id: string, a: Audience) => void;
  likedPosts: Set<string>;
  togglePostLike: (id: string) => void;
  addComment: (postId: string, text: string) => void;
  canSee: (post: Post) => boolean;
  // Conversations that didn't start from a match (ads, paid chats)
  chatInfo: Record<string, ChatInfo>;
  /** Show a conversation started elsewhere (an ad reply or a paid chat). Live: pass the matchId the API returned. */
  openChat: (m: Member, info: ChatInfo, opts?: { matchId?: string; firstMessage?: string }) => void;
  /** Count a search (free: 3 a day). Live: runs it on the server and adds the people it finds. Throws 402 search_limit. */
  searchMembers: (q: Record<string, string | number | boolean | undefined>) => Promise<SearchAllowance>;
  /** Live: fetch a list of member cards from the API (e.g. /api/hosts → "hosts") and add them to the cache. */
  loadMembers: (path: string, key: string) => Promise<(Member & { reasons?: string[]; score?: number })[]>;
  // Find your match
  decisions: Record<string, "liked" | "passed">;
  likeMember: (id: string) => Promise<boolean>; // true = it's a match
  passMember: (id: string) => void;
  resetDecisions: () => void;
};

export const AppDataCtx = createContext<Ctx | null>(null);

export function useAppData() {
  const c = useContext(AppDataCtx);
  if (!c) throw new Error("useAppData must be used inside <AppDataProvider>");
  return c;
}

const now = () => new Date().toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });
const uid = () => Math.random().toString(36).slice(2, 10);

export const AI_DAILY_FREE = 3;

/** Demo data (default) or the real API (NEXT_PUBLIC_DEMO_MODE=false). */
export function AppDataProvider({ children }: { children: ReactNode }) {
  return DEMO ? <DemoAppDataProvider>{children}</DemoAppDataProvider> : <LiveAppDataProvider>{children}</LiveAppDataProvider>;
}

function DemoAppDataProvider({ children }: { children: ReactNode }) {
  const [liked, setLiked] = useState<Set<string>>(new Set(["m2"]));
  const [conn, setConn] = useState<Record<string, "sent" | "incoming" | "connected">>(() => {
    const c: Record<string, "sent" | "incoming" | "connected"> = {};
    connectedSeed.forEach((id) => (c[id] = "connected"));
    incomingRequests.forEach((id) => (c[id] = "incoming"));
    return c;
  });
  const [blocked, setBlocked] = useState<Set<string>>(new Set());
  const [threads, setThreads] = useState<Record<string, Message[]>>(initialThreads);
  const [unread, setUnread] = useState<Record<string, number>>(unreadSeed);
  const [typing, setTyping] = useState<Record<string, boolean>>({});
  const [notifications, setNotifications] = useState<Notification[]>(notificationsSeed.map((n) => ({ ...n })));
  const [aiCredits, setAiCredits] = useState(AI_DAILY_FREE);
  // Starts from whatever they filled in on the "Set up your profile" screen after sign-up
  const [profile, setProfile] = useState<MyProfile>(() => {
    const o = typeof window !== "undefined" ? readOnboarding() : null;
    return {
      bio: o?.bio ?? "",
      interests: o?.interests ?? [],
      lookingFor: o?.lookingFor ?? [],
      prompts: o?.prompt?.a ? [o.prompt] : [{ q: "My ideal Sunday", a: "" }],
      city: o?.city ?? "",
      photos: o?.photo ? [{ id: "onboarding", url: o.photo, seed: 0, private: false, status: "live" }] : [],
    };
  });
  const [privacy, setPrivacy] = useState<Privacy>({
    location: "approximate",
    showOnline: true,
    readReceipts: true,
    whoCanMessage: "verified",
    incognito: false,
    moments: "everyone",
  });
  const [posts, setPosts] = useState<Post[]>(postsSeed);
  const [likedPosts, setLikedPosts] = useState<Set<string>>(new Set(["p4"]));
  const [decisions, setDecisions] = useState<Record<string, "liked" | "passed">>({});
  const [chatInfo, setChatInfo] = useState<Record<string, ChatInfo>>({});
  const toast = useToast();

  // POST /api/likes/:id
  const toggleLike = useCallback((id: string) => {
    setLiked((s) => {
      const n = new Set(s);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });
  }, []);

  // POST /api/connections/:id
  const connect = useCallback((id: string) => setConn((c) => ({ ...c, [id]: "sent" })), []);
  const acceptRequest = useCallback((id: string) => {
    setConn((c) => ({ ...c, [id]: "connected" }));
    setThreads((t) => (t[id] ? t : { ...t, [id]: [{ id: uid(), from: "them", kind: "system", text: "You're now connected. Say hello!", at: now() }] }));
  }, []);
  const declineRequest = useCallback((id: string) => {
    setConn((c) => {
      const n = { ...c };
      delete n[id];
      return n;
    });
  }, []);

  // POST /api/blocks/:id: hides them everywhere and revokes shared media
  const block = useCallback((id: string) => {
    setBlocked((s) => new Set(s).add(id));
    setConn((c) => {
      const n = { ...c };
      delete n[id];
      return n;
    });
  }, []);
  const unblock = useCallback((id: string) => {
    setBlocked((s) => {
      const n = new Set(s);
      n.delete(id);
      return n;
    });
  }, []);

  const markRead = useCallback((id: string) => setUnread((u) => (u[id] ? { ...u, [id]: 0 } : u)), []);

  const updateMessage = useCallback((threadId: string, msgId: string, patch: Partial<Message>) => {
    setThreads((t) => ({ ...t, [threadId]: (t[threadId] ?? []).map((m) => (m.id === msgId ? { ...m, ...patch } : m)) }));
  }, []);

  // POST /api/conversations/:id/messages (realtime via WebSocket)
  const send = useCallback(
    (id: string, msg: Omit<Message, "id" | "from" | "at">) => {
      const info = chatInfo[id];
      let paid: number | undefined;
      if (msg.kind === "text" && msg.text) {
        try {
          // Sorevya AI moderation (same rules as the server), then paid chats hold credits until the host replies
          demoModerate(msg.text, info?.source === "host" ? "paid_chat" : "message");
          if (info?.source === "host" && info.payer && info.pricePerMessage) {
            demoSpendCredits(info.pricePerMessage);
            paid = info.pricePerMessage;
          }
        } catch (e) {
          if (e instanceof HttpError && (e.code === "no_credits" || e.code === "spend_cap")) raisePaywall(e.code, e.message);
          else toast({ tone: "error", title: e instanceof HttpError ? e.message : "Couldn't send that." });
          return;
        }
      }
      const mine: Message = { ...msg, id: uid(), from: "me", at: now(), status: "sent", ...(paid ? { credits: paid, settled: "held" as const } : {}) };
      setThreads((t) => ({ ...t, [id]: [...(t[id] ?? []), mine] }));
      // Simulated delivery, read receipt and reply
      setTimeout(() => setThreads((t) => ({ ...t, [id]: (t[id] ?? []).map((m) => (m.id === mine.id ? { ...m, status: "delivered" } : m)) })), 700);
      if (msg.kind === "text" || msg.kind === "photo") {
        setTimeout(() => {
          setThreads((t) => ({ ...t, [id]: (t[id] ?? []).map((m) => (m.id === mine.id ? { ...m, status: "read" } : m)) }));
          setTyping((ty) => ({ ...ty, [id]: true }));
        }, 1500);
        setTimeout(() => {
          setTyping((ty) => ({ ...ty, [id]: false }));
          const text = cannedReplies[Math.floor(Math.random() * cannedReplies.length)];
          // The host answered: held credits are now paid to them
          setThreads((t) => ({
            ...t,
            [id]: [...(t[id] ?? []).map((m) => (m.settled === "held" ? { ...m, settled: "paid" as const } : m)), { id: uid(), from: "them", kind: "text", text, at: now() }],
          }));
        }, 3800);
      }
    },
    [chatInfo, toast],
  );

  const openChat = useCallback((m: Member, info: ChatInfo, opts: { firstMessage?: string } = {}) => {
    setChatInfo((c) => ({ ...c, [m.id]: info }));
    setThreads((t) => {
      const intro: Message[] = t[m.id]?.length
        ? []
        : [
            {
              id: uid(),
              from: "them",
              kind: "system",
              text:
                info.source === "host"
                  ? `Paid chat with ${m.name}: each message you send costs ${info.pricePerMessage} credits. Unanswered messages are refunded after 48 hours.`
                  : `About the ad "${info.listingTitle}"`,
              at: now(),
            },
          ];
      const first: Message[] = opts.firstMessage ? [{ id: uid(), from: "me", kind: "text", text: opts.firstMessage, at: now(), status: "delivered" }] : [];
      return { ...t, [m.id]: [...(t[m.id] ?? []), ...intro, ...first] };
    });
  }, []);

  const searchMembers = useCallback(async (): Promise<SearchAllowance> => {
    const daily = 3;
    if (isPremium(readSession())) return { unlimited: true, remaining: null, daily };
    const s = demoStore();
    if (s.searches.used >= daily) throw new HttpError(`Free members get ${daily} searches a day. Go Premium for unlimited searches, or try again tomorrow.`, 402, "search_limit");
    saveDemo((x) => (x.searches.used += 1));
    return { unlimited: false, remaining: daily - demoStore().searches.used, daily };
  }, []);

  const markAllNotificationsRead = useCallback(() => setNotifications((n) => n.map((x) => ({ ...x, read: true }))), []);

  // Server-side in production: POST /api/ai/* returns remaining credits
  const spendAiCredit = useCallback(() => {
    if (aiCredits <= 0) return false;
    setAiCredits((c) => Math.max(0, c - 1));
    return true;
  }, [aiCredits]);

  // POST /api/moments (upload → private storage → safety scan → live)
  const addPost = useCallback((p: { url?: string; scene?: Scene; caption: string; audience: Audience }) => {
    const id = uid();
    setPosts((all) => [{ id, by: "me", url: p.url, scene: p.scene, caption: p.caption, audience: p.audience, at: "Just now", likes: 0, comments: [], status: "scanning" }, ...all]);
    setTimeout(() => setPosts((all) => all.map((x) => (x.id === id ? { ...x, status: "live" } : x))), 2200);
  }, []);
  const deletePost = useCallback((id: string) => setPosts((all) => all.filter((x) => x.id !== id)), []);
  // PATCH /api/moments/:id { audience }
  const setPostAudience = useCallback((id: string, a: Audience) => setPosts((all) => all.map((x) => (x.id === id ? { ...x, audience: a } : x))), []);
  // POST /api/moments/:id/like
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
    },
    [likedPosts],
  );
  // POST /api/moments/:id/comments
  const addComment = useCallback((postId: string, text: string) => {
    setPosts((all) => all.map((x) => (x.id === postId ? { ...x, comments: [...x.comments, { id: uid(), by: "me", text, at: "Just now" }] } : x)));
  }, []);
  const canSee = useCallback((post: Post) => post.audience === "everyone" || post.by === "me" || conn[post.by] === "connected", [conn]);

  // POST /api/match/:id/like → { matched }
  const likeMember = useCallback(
    (id: string) => {
      setDecisions((d) => ({ ...d, [id]: "liked" }));
      setLiked((s) => new Set(s).add(id));
      const matched = likesYou.includes(id) || conn[id] === "incoming";
      if (matched) {
        setConn((c) => ({ ...c, [id]: "connected" }));
        setThreads((t) => (t[id] ? t : { ...t, [id]: [{ id: uid(), from: "them", kind: "system", text: "It's a match! Say hello 👋", at: now() }] }));
      } else if (!conn[id]) {
        setConn((c) => ({ ...c, [id]: "sent" }));
      }
      return Promise.resolve(matched);
    },
    [conn],
  );
  const passMember = useCallback((id: string) => setDecisions((d) => ({ ...d, [id]: "passed" })), []);
  const resetDecisions = useCallback(() => setDecisions({}), []);

  const value = useMemo<Ctx>(
    () => ({
      live: false,
      members: demoMembers,
      memberById: demoMemberById,
      sendTyping: () => {},
      loadComments: () => {},
      loadMemberMoments: () => {},
      liked,
      toggleLike,
      connection: (id) => conn[id] ?? "none",
      connect,
      acceptRequest,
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
      incoming: Object.entries(conn)
        .filter(([, v]) => v === "incoming")
        .map(([k]) => k),
      notifications,
      markAllNotificationsRead,
      aiCredits,
      spendAiCredit,
      profile,
      setProfile,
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
      loadMembers: async () => [],
      decisions,
      likeMember,
      passMember,
      resetDecisions,
    }),
    [liked, toggleLike, conn, connect, acceptRequest, declineRequest, blocked, block, unblock, threads, unread, markRead, send, updateMessage, typing, notifications, markAllNotificationsRead, aiCredits, spendAiCredit, profile, privacy, posts, addPost, deletePost, setPostAudience, likedPosts, togglePostLike, addComment, canSee, chatInfo, openChat, searchMembers, decisions, likeMember, passMember, resetDecisions],
  );

  return <AppDataCtx.Provider value={value}>{children}</AppDataCtx.Provider>;
}
