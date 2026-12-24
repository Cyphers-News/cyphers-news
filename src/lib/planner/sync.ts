import { useEffect, useSyncExternalStore } from "react";
import { supabaseBrowser } from "@/lib/supabase/client";
import { useSession } from "@/components/session-store";
import { isMissingSchema } from "@/lib/legacy/birth-sync";
import { claimLocal, markLocalOwner } from "@/lib/local-owner";
import { planner, type Checkin, type Goal, type Plan } from "./store";

/**
 * Mirrors the planner to the member's own rows: the two texts to profiles
 * (planner_now, planner_aim), the goals to planner_goals, one row each under
 * the id the browser gave it. On sign-in the two copies are merged, the newer
 * goal winning by its updated_at; from then on every change is pushed after a
 * quiet moment, and a goal removed here is removed there. Until the columns
 * and the table exist in the database the planner works in this browser
 * and says so.
 */
export type PlannerSyncStatus = "off" | "loading" | "synced" | "saving" | "error" | "missing";
export type PlannerSyncState = { status: PlannerSyncStatus; message: string };

type GoalRow = { id: string; user_id: string; title: string; note: string; target_date: string | null; created_at: string; updated_at: string; done_at: string | null; checkins: Checkin[] };

const QUIET_MS = 900;
const SERVER: PlannerSyncState = { status: "off", message: "" };
let state: PlannerSyncState = SERVER;
const listeners = new Set<() => void>();
let userId: string | null = null;
let loaded = false;
let textRemote = false;
let goalsRemote = false;
let unsubscribe: (() => void) | null = null;
let timer: ReturnType<typeof setTimeout> | null = null;
let pushing = false;
let pending = false;
/** What the server is known to hold: goal id → updatedAt, and the two texts. */
const syncedGoals = new Map<string, string>();
let syncedText: { now: string; aim: string } | null = null;

function emit(patch: Partial<PlannerSyncState>) {
  state = { ...state, ...patch };
  listeners.forEach((l) => l());
}

const iso = (s: string) => new Date(s).toISOString();

function toGoal(r: GoalRow): Goal {
  return { id: r.id, title: r.title, note: r.note ?? "", targetDate: r.target_date, createdAt: iso(r.created_at), updatedAt: iso(r.updated_at), doneAt: r.done_at ? iso(r.done_at) : null, checkins: Array.isArray(r.checkins) ? r.checkins : [] };
}

function toRow(g: Goal, uid: string): GoalRow {
  return { id: g.id, user_id: uid, title: g.title, note: g.note, target_date: g.targetDate, created_at: g.createdAt, updated_at: g.updatedAt, done_at: g.doneAt, checkins: g.checkins };
}

function missingMessage(): string {
  const parts = [!textRemote && "the profile columns", !goalsRemote && "the planner_goals table"].filter(Boolean);
  return `Kept in this browser until ${parts.join(" and ")} exist.`;
}

async function load() {
  if (!userId) return;
  const uid = userId;
  emit({ status: "loading", message: "Loading your planner…" });
  const sb = supabaseBrowser();
  const [text, goals] = await Promise.all([sb.from("profiles").select("planner_now, planner_aim").eq("id", userId).maybeSingle(), sb.from("planner_goals").select("*").eq("user_id", userId)]);
  for (const r of [text, goals]) {
    if (r.error && !isMissingSchema(r.error)) return emit({ status: "error", message: `Not synced: ${r.error.message}` });
  }
  if (userId !== uid) return; // signed out or switched while this was loading
  textRemote = !text.error;
  goalsRemote = !goals.error;
  const held = planner.load();
  const hasLocal = !!(held.now.trim() || held.aim.trim() || held.goals.length);
  // another account's goals, or ones this browser did not sign in to adopt:
  // the profile's replace them and none of them are pushed
  const foreign = claimLocal("planner", uid, { hasLocal }) === "foreign";
  const local: Plan = foreign ? { now: "", aim: "", textAt: null, goals: [] } : held;
  const next: Plan = { ...local };
  syncedGoals.clear();

  if (goalsRemote) {
    const remote = ((goals.data as GoalRow[] | null) ?? []).map(toGoal);
    const byId = new Map(local.goals.map((g) => [g.id, g]));
    const merged: Goal[] = [];
    for (const r of remote) {
      const l = byId.get(r.id);
      merged.push(l && Date.parse(l.updatedAt) > Date.parse(r.updatedAt) ? l : r);
      byId.delete(r.id);
      syncedGoals.set(r.id, r.updatedAt);
    }
    for (const l of byId.values()) merged.push(l); // only here: pushed below
    merged.sort((a, b) => Date.parse(a.createdAt) - Date.parse(b.createdAt));
    next.goals = merged;
  }
  if (textRemote) {
    const row = (text.data as { planner_now: string | null; planner_aim: string | null } | null) ?? null;
    const remote = { now: row?.planner_now ?? "", aim: row?.planner_aim ?? "" };
    const localHas = !!(local.now.trim() || local.aim.trim());
    const remoteHas = !!(remote.now.trim() || remote.aim.trim());
    if (remoteHas && !localHas) {
      next.now = remote.now;
      next.aim = remote.aim;
    }
    syncedText = remote;
  }
  loaded = true;
  markLocalOwner("planner", uid);
  if (JSON.stringify(next) !== JSON.stringify(held)) planner.replace(next);
  if (!textRemote || !goalsRemote) emit({ status: "missing", message: missingMessage() });
  else emit({ status: "synced", message: "Saved to your profile." });
  await push();
}

async function push() {
  if (!userId || !loaded) return;
  if (pushing) {
    pending = true;
    return;
  }
  const plan = planner.load();
  const uid = userId;
  const sb = supabaseBrowser();
  const upserts = goalsRemote ? plan.goals.filter((g) => syncedGoals.get(g.id) !== g.updatedAt) : [];
  const gone = goalsRemote ? [...syncedGoals.keys()].filter((id) => !plan.goals.some((g) => g.id === id)) : [];
  const textChanged = textRemote && syncedText !== null && (syncedText.now !== plan.now || syncedText.aim !== plan.aim);
  if (upserts.length === 0 && gone.length === 0 && !textChanged) return;
  pushing = true;
  emit({ status: "saving", message: "Saving…" });
  try {
    if (upserts.length) {
      const { error } = await sb.from("planner_goals").upsert(upserts.map((g) => toRow(g, uid)), { onConflict: "id" });
      if (error) throw error;
      for (const g of upserts) syncedGoals.set(g.id, g.updatedAt);
    }
    if (gone.length) {
      const { error } = await sb.from("planner_goals").delete().in("id", gone).eq("user_id", uid);
      if (error) throw error;
      for (const id of gone) syncedGoals.delete(id);
    }
    if (textChanged) {
      const { error } = await sb.from("profiles").update({ planner_now: plan.now || null, planner_aim: plan.aim || null }).eq("id", uid);
      if (error) throw error;
      syncedText = { now: plan.now, aim: plan.aim };
    }
    emit({ status: textRemote && goalsRemote ? "synced" : "missing", message: textRemote && goalsRemote ? "Saved to your profile." : missingMessage() });
  } catch (e) {
    const err = e as { code?: string; message?: string };
    if (isMissingSchema(err)) emit({ status: "missing", message: missingMessage() });
    else emit({ status: "error", message: `Not saved: ${err.message ?? "unknown error"}` });
  } finally {
    pushing = false;
    if (pending) {
      pending = false;
      schedule();
    }
  }
}

function schedule() {
  if (timer) clearTimeout(timer);
  timer = setTimeout(() => {
    timer = null;
    void push();
  }, QUIET_MS);
}

function onChange() {
  if (!userId || !loaded) return;
  schedule();
}

export const plannerSync = {
  start(uid: string) {
    if (userId === uid) return;
    plannerSync.stop();
    userId = uid;
    unsubscribe = planner.subscribe(onChange);
    void load();
  },
  stop() {
    userId = null;
    loaded = false;
    textRemote = goalsRemote = false;
    syncedGoals.clear();
    syncedText = null;
    unsubscribe?.();
    unsubscribe = null;
    if (timer) clearTimeout(timer);
    timer = null;
    pushing = pending = false;
    emit({ status: "off", message: "" });
  },
};

/** Start the sync for the signed-in member and read its state. Safe to call from several components at once. */
export function usePlannerSync(): PlannerSyncState {
  const { status, userId: uid } = useSession();
  useEffect(() => {
    if (status === "in" && uid) plannerSync.start(uid);
    else if (status === "out") plannerSync.stop();
  }, [status, uid]);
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
