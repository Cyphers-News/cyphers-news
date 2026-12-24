import { useSyncExternalStore } from "react";
import { savedHistory } from "@/lib/community/api";
import { calc, subscribeCalc, getCalc } from "@/components/calc/store";
import { markLocalOwner } from "@/lib/local-owner";

/**
 * Keeps the calculator's history in step with the member's saved copy, the
 * same public.history_entries the original calculator writes, so a phrase
 * typed on either site is there on the other.
 *
 * The calculator writes the account history. Other pages cache it for
 * display. A cached row is never evidence of a new calculator entry.
 */
export type SyncStatus = "off" | "loading" | "synced" | "saving" | "error" | "paused" | "toolarge";
export type SyncState = {
  status: SyncStatus;
  message: string;
  auto: boolean;
  savedCount: number | null;
  lastAt: number | null;
  restored: number;
};

const KEY = "cyphers.sync.v1";
const MAX = 2000;
const QUIET_MS = 900;
const RETRIES = [5000, 30000, 120000];

/* what the server renders, and what the first client render must agree with: the real state comes in right after hydration */
const SERVER: SyncState = { status: "off", message: "", auto: true, savedCount: null, lastAt: null, restored: 0 };
let state: SyncState = SERVER;
const listeners = new Set<() => void>();
let userId: string | null = null;
let unsubscribe: (() => void) | null = null;
let timer: ReturnType<typeof setTimeout> | null = null;
let lastHash: string | null = null;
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
let revision = 0;
function onClear(event: StorageEvent) {
  if (!userId || event.key !== clearKey(userId)) return;
  observeClear(userId);
}
function observeClear(uid: string) {
  const next = marker(uid);
  if (observed === next) return;
  const changed = next.replace(/^!/, "") !== observed.replace(/^!/, "");
  observed = next;
  if (!changed) return;
  revision++;
  if (timer) clearTimeout(timer);
  if (retryTimer) clearTimeout(retryTimer);
  timer = retryTimer = null;
  pending = false;
  lastHash = hash([]);
  if (getCalc().history.length) calc.replaceHistory([]);
  emit({ savedCount: 0, restored: 0, status: "synced", message: "History cleared" });
}
let saving = false;
let pending = false;
let failures = 0;
let retryTimer: ReturnType<typeof setTimeout> | null = null;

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

function hash(list: string[]): string {
  let h = 5381;
  const s = list.join("\u0000");
  for (let i = 0; i < s.length; i++) h = ((h * 33) ^ s.charCodeAt(i)) >>> 0;
  return `${list.length}:${h.toString(36)}`;
}

function snapshot(): string[] {
  return getCalc()
    .history.map((p) => p.trim())
    .filter((p) => p.length > 0 && p.length <= 2000);
}

async function load() {
  const uid = userId;
  if (!uid) return;
  observeClear(uid);
  const version = revision;
  emit({ status: "loading", message: "Loading your saved history…" });
  try {
    const saved = observed.startsWith("!") ? [] : await savedHistory.load();
    if (userId !== uid) return;
    observeClear(uid);
    if (version !== revision) return;

    const held = getCalc().history;
    const cached = new Set(held);
    const restored = saved.filter((p) => !cached.has(p)).length;
    markLocalOwner("history", uid);
    lastHash = null;
    if (hash(held) !== hash(saved)) calc.replaceHistory(saved);
    lastHash = hash(snapshot());
    failures = 0;
    emit({
      status: "synced",
      message: restored > 0 ? `Restored ${restored} saved ${restored === 1 ? "phrase" : "phrases"}` : "Synced",
      savedCount: saved.length,
      lastAt: Date.now(),
      restored,
    });
  } catch (e) {
    if (userId !== uid || revision !== version) return;
    lastHash = null;
    emit({ status: "error", message: `Sync unavailable: ${(e as Error).message}` });
  }
}

async function save(): Promise<boolean> {
  if (!userId || lastHash === null) return false;
  const uid = userId;
  observeClear(uid);
  if (observed.startsWith("!")) return false;
  const version = revision;
  if (saving) {
    pending = true;
    return false;
  }
  const list = snapshot();
  const h = hash(list);
  if (list.length > MAX) {
    emit({ status: "toolarge", message: `Too many phrases to sync: keep it under ${MAX.toLocaleString("en-GB")}` });
    return false;
  }
  if (h === lastHash) {
    emit({ status: "synced", message: "Synced" });
    return true;
  }
  saving = true;
  emit({ status: "saving", message: "Saving…" });
  try {
    const write = async () => {
      if (uid !== userId) return null;
      observeClear(uid);
      return revision === version ? savedHistory.sync(list) : null;
    };
    const n = navigator.locks ? await navigator.locks.request(clearKey(uid), write) : await write();
    if (uid !== userId || revision !== version || n === null) return false;
    lastHash = h;
    failures = 0;
    emit({ status: "synced", message: "Saved", savedCount: n, lastAt: Date.now() });
    return true;
  } catch (e) {
    if (userId !== uid || revision !== version) return false;
    failures += 1;
    if (failures <= RETRIES.length) {
      emit({ status: "error", message: `Not saved, retrying: ${(e as Error).message}` });
      retryTimer = setTimeout(() => void save(), RETRIES[failures - 1]);
    } else {
      emit({ status: "paused", message: "Not saved. Sync paused until the next change." });
    }
    return false;
  } finally {
    if (userId === uid) {
      saving = false;
      if (pending) {
        pending = false;
        schedule(QUIET_MS);
      }
    }
  }
}

function schedule(ms: number) {
  if (timer) clearTimeout(timer);
  timer = setTimeout(() => {
    timer = null;
    void save();
  }, ms);
}

function onCalcChange() {
  if (!state.auto || lastHash === null) return;
  if (hash(snapshot()) === lastHash) return;
  failures = Math.min(failures, RETRIES.length); // a new change gets a fresh go after a pause
  schedule(QUIET_MS);
}

export const historySync = {
  start(uid: string) {
    if (userId === uid) return;
    historySync.stop();
    userId = uid;
    observed = marker(uid);
    window.addEventListener("storage", onClear);
    emit({ auto: readAuto() });
    unsubscribe = subscribeCalc(onCalcChange);
    void load();
  },
  stop() {
    revision++;
    window.removeEventListener("storage", onClear);
    userId = null;
    lastHash = null;
    unsubscribe?.();
    unsubscribe = null;
    if (timer) clearTimeout(timer);
    if (retryTimer) clearTimeout(retryTimer);
    timer = retryTimer = null;
    saving = pending = false;
    failures = 0;
    emit({ status: "off", message: "", savedCount: null, lastAt: null, restored: 0 });
  },
  /** Save pending edits before refreshing, whatever the auto setting. */
  async now() {
    if (!userId) return;
    if (lastHash !== null && hash(snapshot()) !== lastHash && !(await save())) return;
    await load();
  },
  setAuto(on: boolean) {
    try {
      window.localStorage.setItem(KEY, on ? "1" : "0");
    } catch {
      // the page still follows the in-memory flag
    }
    emit({ auto: on });
    if (on) onCalcChange();
  },
  async clearSaved() {
    if (!userId) return;
    const uid = userId;
    await savedHistory.clear(uid);
    if (uid !== userId) return;
    lastHash = hash(snapshot());
    emit({ savedCount: 0, message: "Saved copy cleared", status: "synced" });
  },
  /** The page is going: push a last edit without waiting for the quiet period. */
  flush() {
    if (timer) {
      clearTimeout(timer);
      timer = null;
      void save();
    }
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
