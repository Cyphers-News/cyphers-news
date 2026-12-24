import { useEffect, useSyncExternalStore } from "react";
import { supabaseBrowser } from "@/lib/supabase/client";
import { birth, type Birth } from "@/components/astro/birth-store";
import { useSession } from "@/components/session-store";
import { claimLocal, markLocalOwner } from "@/lib/local-owner";

/**
 * Keeps the member's birth details on their own profiles row (birth_* columns)
 * in step with the browser's copy, so a chart drawn on one device is the same
 * chart on the next. Nothing about a birth leaves the browser for a visitor
 * who is not signed in.
 *
 * On sign-in the profile's copy is loaded; a browser that has nothing takes
 * it, a browser whose copy has moved on since it was last synced pushes it.
 * From then on every edit is pushed after a quiet moment. Until the columns
 * exist in the database the page works as before and says so.
 */
export type BirthSyncStatus = "off" | "loading" | "synced" | "saving" | "error" | "missing";
export type BirthSyncState = { status: BirthSyncStatus; message: string };

export const BIRTH_COLUMNS = "birth_name, birth_date, birth_time, birth_time_known, birth_zone, birth_place, birth_lat, birth_lon";

type Row = {
  birth_name: string | null;
  birth_date: string | null;
  birth_time: string | null;
  birth_time_known: boolean | null;
  birth_zone: string | null;
  birth_place: string | null;
  birth_lat: number | null;
  birth_lon: number | null;
};

const KEY = "cyphers.birth.synced.v1";
const QUIET_MS = 900;
const SERVER: BirthSyncState = { status: "off", message: "" };
let state: BirthSyncState = SERVER;
const listeners = new Set<() => void>();
let userId: string | null = null;
let loaded = false;
let unsubscribe: (() => void) | null = null;
let timer: ReturnType<typeof setTimeout> | null = null;

function emit(patch: Partial<BirthSyncState>) {
  state = { ...state, ...patch };
  listeners.forEach((l) => l());
}

/** A missing column or table: the migration has not run yet. */
export function isMissingSchema(e: { code?: string; message?: string } | null | undefined): boolean {
  if (!e) return false;
  return e.code === "42703" || e.code === "42P01" || e.code === "PGRST204" || e.code === "PGRST205" || /does not exist|could not find the/i.test(e.message ?? "");
}

function toBirth(r: Row): Partial<Birth> {
  return {
    name: r.birth_name ?? "",
    date: r.birth_date ?? "",
    time: r.birth_time ? r.birth_time.slice(0, 5) : "12:00",
    timeKnown: r.birth_time_known ?? true,
    zone: r.birth_zone ?? "Europe/London",
    place: r.birth_place ?? "",
    lat: r.birth_lat,
    lon: r.birth_lon,
  };
}

function toRow(b: Birth): Row {
  return {
    birth_name: b.name.trim() || null,
    birth_date: /^\d{4}-\d{2}-\d{2}$/.test(b.date) ? b.date : null,
    birth_time: /^\d{2}:\d{2}$/.test(b.time) ? b.time : null,
    birth_time_known: b.timeKnown,
    birth_zone: b.zone || null,
    birth_place: b.place.trim() || null,
    birth_lat: b.lat,
    birth_lon: b.lon,
  };
}

const serialise = (b: Birth) => JSON.stringify(toRow(b));

function readSynced(): string | null {
  try {
    return window.localStorage.getItem(KEY);
  } catch {
    return null;
  }
}

function remember(b: Birth) {
  try {
    window.localStorage.setItem(KEY, serialise(b));
  } catch {
    // the next load falls back to the profile's copy
  }
}

function forget() {
  try {
    window.localStorage.removeItem(KEY);
  } catch {
    // nothing was kept
  }
}

async function load() {
  if (!userId) return;
  const uid = userId;
  emit({ status: "loading", message: "Loading from your profile…" });
  const { data, error } = await supabaseBrowser().from("profiles").select(BIRTH_COLUMNS).eq("id", userId).maybeSingle();
  if (error) {
    if (isMissingSchema(error)) return emit({ status: "missing", message: "Kept in this browser until the profile's birth columns exist." });
    return emit({ status: "error", message: `Not synced: ${error.message}` });
  }
  if (userId !== uid) return; // signed out or switched while this was loading
  const row = (data as Row | null) ?? null;
  const remote = row?.birth_date ? toBirth(row) : null;
  const held = birth.load();
  if (claimLocal("birth", uid, { hasLocal: !!held.date, syncedBefore: readSynced() !== null }) === "foreign") {
    // another account's copy, or one this browser did not sign in to adopt:
    // the profile's copy replaces it and none of it is pushed
    birth.clear();
    if (remote) birth.set(remote);
    forget();
    loaded = true;
    if (remote) remember(birth.load());
    markLocalOwner("birth", uid);
    return emit({ status: "synced", message: remote ? "Loaded from your profile." : "Saved to your profile once you fill it in." });
  }
  markLocalOwner("birth", uid);
  const local = birth.load();
  const lastSynced = readSynced();
  loaded = true;
  if (remote && (!local.date || lastSynced === null || serialise(local) === lastSynced)) {
    // the saved copy wins: this browser has nothing, or has not moved on since it last matched the profile
    const next = { ...local, ...remote };
    if (serialise(next) !== serialise(local)) birth.set(remote);
    remember(next);
    emit({ status: "synced", message: "Saved to your profile." });
  } else if (local.date) {
    await push();
  } else {
    emit({ status: "synced", message: "Saved to your profile once you fill it in." });
  }
}

async function push() {
  if (!userId || !loaded) return;
  const local = birth.load();
  emit({ status: "saving", message: "Saving to your profile…" });
  const { error } = await supabaseBrowser().from("profiles").update(toRow(local)).eq("id", userId);
  if (error) {
    if (isMissingSchema(error)) return emit({ status: "missing", message: "Kept in this browser until the profile's birth columns exist." });
    return emit({ status: "error", message: `Not saved to your profile: ${error.message}` });
  }
  remember(local);
  emit({ status: "synced", message: "Saved to your profile." });
}

function onChange() {
  if (!userId || !loaded) return;
  if (serialise(birth.load()) === readSynced()) return;
  if (timer) clearTimeout(timer);
  timer = setTimeout(() => {
    timer = null;
    void push();
  }, QUIET_MS);
}

export const birthSync = {
  start(uid: string) {
    if (userId === uid) return;
    birthSync.stop();
    userId = uid;
    unsubscribe = birth.subscribe(onChange);
    void load();
  },
  stop() {
    userId = null;
    loaded = false;
    unsubscribe?.();
    unsubscribe = null;
    if (timer) clearTimeout(timer);
    timer = null;
    emit({ status: "off", message: "" });
  },
};

/** Start the sync for the signed-in member (when `on`), and read its state. Safe to call from several components at once. */
export function useBirthSync(on = true): BirthSyncState {
  const { status, userId: uid } = useSession();
  useEffect(() => {
    if (!on) return;
    if (status === "in" && uid) birthSync.start(uid);
    else if (status === "out") birthSync.stop();
  }, [on, status, uid]);
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => {
        listeners.delete(l);
      };
    },
    () => state,
    () => SERVER,
  );
}
