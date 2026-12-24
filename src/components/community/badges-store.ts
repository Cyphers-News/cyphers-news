import { inbox, noticeEvent } from "@/lib/social/preview-notices";
import { useSession } from "../session-store";
import { useSyncExternalStore } from "react";
import { chat, friends, notifications } from "@/lib/community/api";
import { socialNotices } from "@/lib/social/api";

/** The unread counts in the top menu's dock: messages on the Chat bubble; friend requests, lodge notifications, reactions to your phrases and Social news (Sync, stories, Thanks earned, Discover) on the bell. */
export type Badges = { chat: number; requests: number; forum: number; phrase: number; social: number };

const ZERO: Badges = { chat: 0, requests: 0, forum: 0, phrase: 0, social: 0 };
let current: Badges = ZERO;
const listeners = new Set<() => void>();
let timer: ReturnType<typeof setInterval> | null = null;
let running = false;
let owner = "";
const viewed = new Map<string, number>();
export function requestsSeenAt(user: string) {
  try { return Math.max(viewed.get(user) ?? 0, Number(localStorage.getItem("cyphers.seen." + user + ".requests")) || 0); }
  catch { return viewed.get(user) ?? 0; }
}
export function seeRequests(user: string, timestamps: string[]) {
  const stamp = timestamps.reduce((max, at) => Math.max(max, Date.parse(at) || 0), requestsSeenAt(user));
  if (!stamp) return;
  viewed.set(user, stamp);
  try { localStorage.setItem("cyphers.seen." + user + ".requests", String(stamp)); } catch { /* session only */ }
}
let revision = 0;
const refreshEvent = "cyphers:refresh-unread";
/** A find or a post was passed on to Sync (ShareFind, Repost): that earns Thanks, and the bell says so. */
const sharedEvent = "cyphers:sync-shared";

async function poll() {
  if (!running || document.visibilityState === "hidden") return;
  const ticket = ++revision;
  const [c, f, fo, p, so] = await Promise.allSettled([
    chat.unread(),
    friends.requests("incoming"),
    notifications.forum.unread(),
    notifications.phrase.unread(),
    socialNotices.unread(),
  ]);
  if (ticket !== revision) return;
  const next: Badges = {
    chat: c.status === "fulfilled" ? Number(c.value) || 0 : current.chat,
    requests: f.status === "fulfilled" ? (f.value ?? []).filter(row => Date.parse(row.asked_at) > requestsSeenAt(owner)).length : current.requests,
    forum: fo.status === "fulfilled" ? Number(fo.value) || 0 : current.forum,
    phrase: p.status === "fulfilled" ? Number(p.value) || 0 : current.phrase,
    social: so.status === "fulfilled" ? Number(so.value) || 0 : current.social,
  };
  if (same(next, current)) return;
  current = next;
  listeners.forEach((l) => l());
}

function same(a: Badges, b: Badges): boolean {
  return (
    a.chat === b.chat && a.requests === b.requests && a.forum === b.forum && a.phrase === b.phrase && a.social === b.social
  );
}

export const badges = {
  start(userId: string) {
    owner = userId;
    if (running) return;
    running = true;
    void poll();
    document.addEventListener("visibilitychange", poll);
    window.addEventListener(refreshEvent, poll);
    window.addEventListener(sharedEvent, poll);
    timer = setInterval(() => void poll(), 30_000);
  },
  stop() {
    running = false;
    revision++;
    document.removeEventListener("visibilitychange", poll);
    window.removeEventListener(refreshEvent, poll);
    window.removeEventListener(sharedEvent, poll);
    if (timer) clearInterval(timer);
    timer = null;
    current = ZERO;
    listeners.forEach((l) => l());
  },
  refresh() {
    void poll();
    // A read or friend action inside a panel also affects the outer bell.
    if (window.parent !== window) {
      try { window.parent.dispatchEvent(new Event(refreshEvent)); } catch { /* foreign frame */ }
    }
  },
};

export function useBadges(): Badges {
  const { userId } = useSession();
  const extra = useSyncExternalStore(
    (l) => {
      window.addEventListener(noticeEvent, l);
      window.addEventListener("storage", l);
      return () => {
        window.removeEventListener(noticeEvent, l);
        window.removeEventListener("storage", l);
      };
    },
    () => inbox(userId).filter((n) => !n.read_at).length,
    () => 0,
  );
  const counts = useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => current,
    () => ZERO,
  );
  return extra ? { ...counts, social: counts.social + extra } : counts;
}
