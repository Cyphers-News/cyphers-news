import { useSyncExternalStore } from "react";
import { savedHistory } from "@/lib/community/api";
import { calc, subscribeCalc, getCalc } from "@/components/calc/store";
import { markLocalOwner } from "@/lib/local-owner";
import { carry, type HistoryRow } from "./history-carry";

/**
 * Shows the member's calculator history on the site's other pages, and saves
 * what is pressed there: Take out and Undo in Saved.
 *
 * The calculator writes public.history_entries (public/auth/history-sync.js),
 * often in another tab or on another device while a page is open here. So the
 * list a page shows can be old at any moment, and is never sent. A page only
 * changes the rows of the phrases pressed on it, and then reads the list
 * again. What was pressed is remembered until the account has it, so a failed
 * request, or one whose answer got lost, is simply made again.
 */
export type SyncStatus = "off" | "loading" | "synced" | "saving" | "error" | "paused";
export type SyncState = {
  status: SyncStatus;
  message: string;
  auto: boolean;
  savedCount: number | null;
  lastAt: number | null;
  restored: number;
};

const KEY = "cyphers.sync.v1";
/** A change on these pages is a press, not typing: it goes at once, so that leaving soon after does not lose it. */
const SOON_MS = 50;
const RETRIES = [5000, 30000, 120000];

/* what the server renders, and what the first client render must agree with: the real state comes in right after hydration */
const SERVER: SyncState = { status: "off", message: "", auto: true, savedCount: null, lastAt: null, restored: 0 };
let state: SyncState = SERVER;
const listeners = new Set<() => void>();
let userId: string | null = null;
let unsubscribe: (() => void) | null = null;

/** The account's rows as last read. */
let rows: HistoryRow[] = [];
/** The list as this page last had it, to tell what a press changed in it. */
let seen: readonly string[] = [];
/** Pressed here, and not known to be in the account yet: false for a phrase taken out, true for one put back. */
let pressed = new Map<string, boolean>();

/** The next round: soon after a press, later after one that failed. */
let timer: ReturnType<typeof setTimeout> | null = null;
let failures = 0;
/** The round under way, 0 for none: one at a time. */
let busy = 0;
let rounds = 0;
/** Goes up when what is under way no longer counts: the history was cleared, or the member left. */
let revision = 0;

// Same key and Web Lock as the calculator in public/auth/history-sync.js.
// A pending clear takes priority over old rows returned by the network.
const clearKey = (uid: string) => "cyphers.history.clear.v1." + uid;
function marker(uid: string) {
  try {
    return localStorage.getItem(clearKey(uid)) ?? "";
  } catch {
    return "";
  }
}
let observed = "";
/** Cleared in the calculator, and the account has not heard of it yet. */
const clearing = () => observed.startsWith("!");
function onClear(event: StorageEvent) {
  if (!userId || event.key !== clearKey(userId)) return;
  observeClear(userId);
}
function observeClear(uid: string) {
  const next = marker(uid);
  if (observed === next) return;
  const changed = next.replace(/^!/, "") !== observed.replace(/^!/, "");
  observed = next;
  if (!changed) return onPress(); // the account has heard of it now, so what was pressed since can go
  revision++;
  stopTimer();
  pressed.clear();
  show([]);
  emit({ savedCount: 0, restored: 0, status: "synced", message: "History cleared" });
}

function emit(patch: Partial<SyncState>) {
  state = { ...state, ...patch };
  listeners.forEach((l) => l());
}

function readAuto(): boolean {
  try {
    return window.localStorage.getItem(KEY) !== "0";
  } catch {
    return true;
  }
}

/** The page shows the account's rows, with what was pressed since. That is no press itself. */
function show(from: HistoryRow[]) {
  rows = from;
  const here = getCalc().history;
  const list = carry(rows, pressed, here).map((r) => r.phrase);
  if (list.length === here.length && list.every((p, i) => p === here[i])) return;
  seen = list;
  calc.replaceHistory(list);
}

/** Something changed in the calculator's store: if it was the list, a phrase was taken out or put back here. */
function onCalcChange() {
  const now = getCalc().history;
  if (now === seen) return;
  const had = new Set(seen);
  const has = new Set(now);
  had.forEach((p) => !has.has(p) && pressed.set(p, false));
  has.forEach((p) => !had.has(p) && pressed.set(p, true));
  seen = now;
  onPress();
}

function onPress() {
  // while a clear is still on its way it waits: that says so itself when it has got there (observeClear)
  if (state.auto && pressed.size > 0 && !busy) schedule(clearing() ? RETRIES[0] : SOON_MS);
}

function stopTimer() {
  if (timer) clearTimeout(timer);
  timer = null;
}

function schedule(ms: number) {
  stopTimer();
  timer = setTimeout(() => {
    timer = null;
    void round();
  }, ms);
}

/** One at a time in this browser, the calculator's own writes included. */
async function locked<T>(uid: string, work: () => Promise<T>): Promise<T> {
  return navigator.locks ? await navigator.locks.request(clearKey(uid), work) : work();
}

/** Does what was pressed to the account's rows, as far as it is not so already. Says whether anything was left to do. */
async function save(uid: string, from: HistoryRow[], asked: Map<string, boolean>) {
  const next = carry(from, asked, getCalc().history);
  const out = from.flatMap((r) => (r.id && asked.get(r.phrase) === false ? [r.id] : []));
  const back = next.filter((r) => !r.id);
  if (out.length) await savedHistory.remove(out);
  if (back.length) await savedHistory.put(uid, back);
  return out.length + back.length > 0;
}

/** What was pressed here goes to the account, and the account's list comes back. */
async function round(write = true) {
  const uid = userId;
  if (!uid || busy) return;
  observeClear(uid);
  stopTimer();
  const mine = (busy = ++rounds);
  const version = revision;
  const current = () => {
    if (uid === userId) observeClear(uid);
    return uid === userId && version === revision;
  };
  const saves = write && pressed.size > 0 && !clearing();
  let asked = new Map<string, boolean>();
  const work = async () => {
    if (!current()) return null;
    if (clearing()) return [];
    if (!saves) return savedHistory.rows();
    asked = new Map(pressed);
    // by the rows as last read, so that the press itself is the first request to leave
    await save(uid, rows, asked);
    const now = await savedHistory.rows();
    // those may have been old: the calculator can have saved the phrase anew
    return current() && (await save(uid, now, asked)) ? savedHistory.rows() : now;
  };
  emit(saves ? { status: "saving", message: "Saving…" } : { status: "loading", message: "Loading your saved history…" });
  try {
    const now = await (saves ? locked(uid, work) : work());
    if (now === null || !current()) return;
    const had = new Set(getCalc().history);
    const restored = saves ? 0 : now.filter((r) => !had.has(r.phrase)).length;
    markLocalOwner("history", uid);
    asked.forEach((into, p) => pressed.get(p) === into && pressed.delete(p));
    show(now);
    failures = 0;
    emit({
      status: "synced",
      message: saves ? "Saved" : restored > 0 ? `Restored ${restored} saved ${restored === 1 ? "phrase" : "phrases"}` : "Synced",
      savedCount: now.length,
      lastAt: Date.now(),
      restored,
    });
  } catch (e) {
    if (uid !== userId || version !== revision) return;
    const again = RETRIES[failures++];
    if (again !== undefined && state.auto) schedule(again);
    if (!saves) emit({ status: "error", message: `Sync unavailable: ${(e as Error).message}` });
    else if (again !== undefined) emit({ status: "error", message: `Not saved, retrying: ${(e as Error).message}` });
    else emit({ status: "paused", message: "Not saved. Sync paused until the next change." });
  } finally {
    if (busy === mine) {
      busy = 0;
      if (!timer && state.status === "synced") onPress(); // pressed meanwhile
    }
  }
}

/** The net is back: no need to wait for the next try. */
function onNet() {
  failures = 0;
  if (state.auto && state.status !== "synced") void round();
}

export const historySync = {
  start(uid: string) {
    if (userId === uid) return;
    historySync.stop();
    userId = uid;
    seen = getCalc().history;
    observed = marker(uid);
    window.addEventListener("storage", onClear);
    window.addEventListener("online", onNet);
    emit({ auto: readAuto() });
    unsubscribe = subscribeCalc(onCalcChange);
    void round(false);
  },
  stop() {
    revision++;
    window.removeEventListener("storage", onClear);
    window.removeEventListener("online", onNet);
    userId = null;
    unsubscribe?.();
    unsubscribe = null;
    stopTimer();
    rows = [];
    seen = [];
    pressed = new Map();
    busy = 0;
    failures = 0;
    emit({ status: "off", message: "", savedCount: null, lastAt: null, restored: 0 });
  },
  /** What was pressed is saved and the list read again, whatever the auto setting. */
  now: () => round(),
  /** The page is looked at again: the calculator may have been used in another tab since. Kept by hand, it waits to be asked. */
  back() {
    if (state.auto) void round();
  },
  setAuto(on: boolean) {
    try {
      window.localStorage.setItem(KEY, on ? "1" : "0");
    } catch {
      // the page still follows the in-memory flag
    }
    emit({ auto: on });
    if (on) void round();
    else stopTimer();
  },
  async clearSaved() {
    const uid = userId;
    if (!uid) return;
    revision++; // a round under way no longer counts
    const mine = (busy = ++rounds);
    stopTimer();
    const before = pressed;
    pressed = new Map();
    emit({ status: "saving", message: "Clearing…" });
    try {
      await locked(uid, () => savedHistory.clear(uid));
      if (uid !== userId) return;
      show([]);
      emit({ savedCount: 0, restored: 0, message: "Saved copy cleared", status: "synced" });
    } catch (e) {
      if (uid !== userId) return;
      pressed = new Map([...before, ...pressed]);
      emit({ status: "error", message: `Not cleared: ${(e as Error).message}` });
    } finally {
      if (busy === mine) {
        busy = 0;
        onPress();
      }
    }
  },
  /** Whether something pressed here is still on its way to the account. */
  unsaved: () => userId !== null && state.auto && pressed.size > 0,
  /** The page is going: a last press leaves without waiting. */
  flush() {
    if (timer) void round();
  },
};

export function useHistorySync(): SyncState {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => state,
    () => SERVER,
  );
}
