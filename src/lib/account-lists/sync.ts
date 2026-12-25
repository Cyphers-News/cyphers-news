import { useSyncExternalStore } from "react";
import { supabaseBrowser } from "@/lib/supabase/client";
import { isMissingSchema } from "@/lib/legacy/birth-sync";
import { claimLocal, markLocalOwner, type LocalStore } from "@/lib/local-owner";

/**
 * Mirrors a list kept in the browser (caught numbers, kept dates, saved reports) to
 * the member's own rows in a table, one row per entry under the key the
 * browser gave it. The planner's sync (src/lib/planner/sync.ts) does the
 * same for goals; this is that pattern made once for any list.
 *
 * On sign-in the two copies are merged: an entry in both keeps the newer
 * one by its stamp, an entry only in the account comes down, and an entry
 * only in the browser goes up, which is how a list kept before sign-in (or
 * before the tables existed) is imported, once. A copy that belongs to
 * another account on a shared device is never pushed: the account's copy
 * replaces it (src/lib/local-owner.ts). From then on every change is pushed
 * after a quiet moment, and an entry removed here is removed there. Until
 * the table exists in the database the list works in the browser and
 * says so; the member's own copy is claimed for them meanwhile, so it is
 * merged and pushed, never taken for someone else's, once the table appears.
 * When the account holds all it can (the table's cap), removals and changes
 * still go through and the new entries that do not fit stay in the browser,
 * counted in the status line, until room is made.
 */
export type ListSyncStatus = "off" | "loading" | "synced" | "saving" | "error" | "missing";
export type ListSyncState = { status: ListSyncStatus; message: string };

export type ListSource<T> = {
  all(): T[];
  /** The same, read from the browser's storage again. */
  reread(): T[];
  subscribe(onChange: () => void): () => void;
  replace(next: T[]): void;
};

export type ListAdapter<T, Row extends Record<string, unknown>> = {
  /** Which owner record guards this list on a shared device. */
  store: LocalStore;
  table: string;
  /** The column that, with user_id, names a row. */
  keyColumn: string;
  key(item: T): string;
  /** When the entry last changed, as an ISO time: the newer side wins the merge. */
  stamp(item: T): string;
  /** An entry changed here that the account has too, for a list where the newer side alone would lose something; `from` is how it was here before the change, when that is known. */
  merge?(here: T, there: T, from?: T): T;
  /** The entry once the account has it, for a list whose stamp says "changed here since". */
  sent?(item: T): T;
  toRow(item: T, uid: string): Row;
  /** null for a row the browser cannot use. */
  fromRow(row: Row): T | null;
  source: ListSource<T>;
  /** For messages: "your caught numbers", "your kept dates". */
  noun: string;
  /** Whether an entry can go to the table at all (its checks would refuse it otherwise); it stays in the browser. */
  pushable?(item: T): boolean;
};

const QUIET_MS = 900;
/** Rows asked for per request; the server may answer fewer, so pages run until one comes back empty. */
const PAGE = 1000;
const BATCH = 200;
const OFF: ListSyncState = { status: "off", message: "" };

/** The cap trigger's refusal: account_list_cap raises with this text (other check constraints are not the cap). */
const isFull = (e: { code?: string; message?: string }) => /at most \d+ of these/i.test(e.message ?? "");

/** A time as the merge compares it: one format whichever side it came from. */
export function stampOf(value: string | null | undefined): string {
  const t = value ? Date.parse(value) : NaN;
  return Number.isFinite(t) ? new Date(t).toISOString() : "";
}

export function createListSync<T, Row extends Record<string, unknown>>(a: ListAdapter<T, Row>) {
  let state: ListSyncState = OFF;
  const listeners = new Set<() => void>();
  let userId: string | null = null;
  let loaded = false;
  let remote = false;
  let unsubscribe: (() => void) | null = null;
  let timer: ReturnType<typeof setTimeout> | null = null;
  let pushing = false;
  let pending = false;
  /** What the account is known to hold: key → stamp. */
  const synced = new Map<string, string>();
  /** Entries the account's cap refused, key → the stamp refused, so they are not sent again until room is made or they change. */
  const refused = new Map<string, string>();

  const emit = (next: ListSyncState) => {
    state = next;
    listeners.forEach((l) => l());
  };
  const missing = () => emit({ status: "missing", message: `Kept in this browser for now: saving ${a.noun} to your account isn't switched on yet.` });
  const saved = () => emit({ status: "synced", message: `Saved to your account: you'll find ${a.noun} on any device you log in on.` });
  /** Synced, or full: what the line under the list says once a push has settled. */
  const report = () => (refused.size ? emit({ status: "error", message: `Your account holds all it can of ${a.noun}: ${refused.size === 1 ? "1 entry stays" : `${refused.size} entries stay`} in this browser only until you remove some.` }) : saved());

  /**
   * The table could not be read (not there yet, or an error): the copy here
   * stays as it is. An empty copy is this account's from now on, whoever was
   * marked before (nothing of anyone's is in it); a copy with something in
   * it is marked only if the guard says it is this member's own, so what one
   * person writes on a shared device is never handed to the next.
   */
  const claimUnsynced = (uid: string) => {
    if (a.source.all().length === 0 || claimLocal(a.store, uid, { hasLocal: true }) === "own") markLocalOwner(a.store, uid);
  };

  async function load() {
    if (!userId) return;
    const uid = userId;
    emit({ status: "loading", message: `Loading ${a.noun}…` });
    const sb = supabaseBrowser();
    // in pages by key, each starting after the last key of the one before,
    // until one comes back empty: the server answers at most its own page
    // size per request, which can be below a list's cap, and a row added or
    // removed meanwhile cannot shift another row into or out of a page
    const byRowKey = new Map<string, Row>();
    let after: string | number | null = null;
    for (;;) {
      let q = sb.from(a.table).select("*").eq("user_id", uid);
      if (after !== null) q = q.gt(a.keyColumn, after);
      const { data, error } = await q.order(a.keyColumn).limit(PAGE);
      if (userId !== uid) return; // signed out or switched while this was loading
      if (error) {
        if (isMissingSchema(error)) {
          remote = false;
          loaded = true;
          claimUnsynced(uid);
          return missing();
        }
        claimUnsynced(uid);
        return emit({ status: "error", message: `Not synced: ${error.message}` });
      }
      const page = (data as Row[] | null) ?? [];
      if (page.length === 0) break;
      for (const row of page) byRowKey.set(String(row[a.keyColumn]), row);
      const last = page[page.length - 1][a.keyColumn];
      // the key columns are primary keys, so never empty; this only keeps a broken row from re-reading page one forever
      if (last === null || last === undefined) break;
      after = last as string | number;
    }
    const rows = [...byRowKey.values()];
    remote = true;
    refused.clear();
    // read from the storage with the mark that says whose it is: this page's own copy can be from before someone logged out in another tab
    const held = a.source.reread();
    // another account's list, or one this browser did not sign in to adopt:
    // the account's copy replaces it and none of it is pushed
    const foreign = claimLocal(a.store, uid, { hasLocal: held.length > 0 }) === "foreign";
    const local = foreign ? [] : held;
    const byKey = new Map(local.map((x) => [a.key(x), x]));
    const merged: T[] = [];
    synced.clear();
    for (const row of rows) {
      const r = a.fromRow(row);
      if (!r) continue;
      const k = a.key(r);
      const l = byKey.get(k);
      merged.push(l && a.merge ? a.merge(l, r) : l && stampOf(a.stamp(l)) > stampOf(a.stamp(r)) ? l : r);
      byKey.delete(k);
      synced.set(k, stampOf(a.stamp(r)));
    }
    for (const l of byKey.values()) merged.push(l); // only in the browser: pushed below
    loaded = true;
    // the list before the mark: another tab must never find the last member's list marked as this one's
    a.source.replace(merged);
    markLocalOwner(a.store, uid);
    saved();
    await push();
  }

  async function push() {
    if (!userId || !loaded || !remote) return;
    if (pushing) {
      pending = true;
      return;
    }
    const uid = userId;
    const list = a.source.all();
    const keys = new Set(list.map(a.key));
    const gone = [...synced.keys()].filter((k) => !keys.has(k));
    // a waiting entry removed here is not waiting any more
    for (const k of [...refused.keys()]) if (!keys.has(k)) refused.delete(k);
    // room is being made: as many waiting entries as are being removed may fit now
    let room = gone.length;
    for (const k of [...refused.keys()]) {
      if (room-- <= 0) break;
      refused.delete(k);
    }
    // what differs from the account, one entry per key (a key twice in one
    // statement would fail it whole)
    const seen = new Set<string>();
    const upserts = list.filter((x) => {
      const k = a.key(x);
      if (seen.has(k)) return false;
      seen.add(k);
      const s = stampOf(a.stamp(x));
      return synced.get(k) !== s && refused.get(k) !== s && (a.pushable?.(x) ?? true);
    });
    if (upserts.length === 0 && gone.length === 0) {
      // nothing to send: the account holds everything it can, so the line says so (or that all is saved)
      if (state.status !== "synced") report();
      return;
    }
    pushing = true;
    emit({ status: "saving", message: "Saving…" });
    const sb = supabaseBrowser();
    const conflict = { onConflict: `user_id,${a.keyColumn}` };
    const send = (items: T[]) => sb.from(a.table).upsert(items.map((x) => a.toRow(x, uid)), conflict);
    const settled = (items: T[]) => {
      const { sent, merge } = a;
      for (const x of items) synced.set(a.key(x), stampOf(a.stamp(sent?.(x) ?? x)));
      if (!sent) return;
      const went = new Map(items.map((x) => [a.key(x), sent(x)]));
      const before = new Map(upserts.map((x) => [a.key(x), x]));
      const now = a.source.all();
      const next = now.map((x) => {
        const [there, from] = [went.get(a.key(x)), before.get(a.key(x))];
        if (!there || !from) return x;
        // changed again meanwhile: that goes with the next push, on top of what went now
        return a.stamp(x) === a.stamp(from) ? there : (merge?.(x, there, from) ?? x);
      });
      if (next.some((x, i) => x !== now[i])) a.source.replace(next);
    };
    try {
      // removals first: they only shrink the account's copy, and make room
      for (let i = 0; i < gone.length; i += BATCH) {
        const batch = gone.slice(i, i + BATCH);
        const { error } = await sb.from(a.table).delete().eq("user_id", uid).in(a.keyColumn, batch);
        if (userId !== uid) return; // signed out or switched meanwhile: nothing more of this account's
        if (error) throw error;
        for (const k of batch) synced.delete(k);
      }
      // changed here, and perhaps on another device too since this page read the list: what goes is both changes
      const theirs = new Map<string, T>();
      const known = a.merge ? upserts.map(a.key).filter((k) => synced.has(k)) : [];
      for (let i = 0; i < known.length; i += BATCH) {
        const { data, error } = await sb.from(a.table).select("*").eq("user_id", uid).in(a.keyColumn, known.slice(i, i + BATCH));
        if (userId !== uid) return;
        if (error) throw error;
        for (const row of (data as Row[] | null) ?? []) {
          const there = a.fromRow(row);
          if (there) theirs.set(a.key(there), there);
        }
      }
      const going = upserts.map((x) => {
        const there = theirs.get(a.key(x));
        return there && a.merge ? a.merge(x, there) : x;
      });
      let full = false;
      const wait = (x: T) => refused.set(a.key(x), stampOf(a.stamp(x)));
      // the cap refused these together: one by one, a changed entry still
      // goes through, a new one takes what room is left, and after the first
      // refusal the other new ones wait. False when the account changed
      // under it.
      const probe = async (items: T[]) => {
        for (const x of items) {
          if (full && !synced.has(a.key(x))) {
            wait(x);
            continue;
          }
          const { error } = await send([x]);
          if (userId !== uid) return false;
          if (!error) {
            settled([x]);
            continue;
          }
          if (!isFull(error)) throw error;
          full = true;
          wait(x);
        }
        return true;
      };
      for (let i = 0; i < going.length; i += BATCH) {
        const batch = going.slice(i, i + BATCH);
        if (!full) {
          const { error } = await send(batch);
          if (userId !== uid) return;
          if (!error) {
            settled(batch);
            continue;
          }
          if (!isFull(error)) throw error;
          // a batch of one was its own probe; a bigger one is tried row by
          // row, since the cap refused the statement whole and some may fit
          if (batch.length === 1) {
            full = true;
            wait(batch[0]);
          } else if (!(await probe(batch))) return;
          continue;
        }
        // known full: the new entries wait without being tried, and the
        // changed ones go in one request; the cap can still refuse those (a
        // changed entry is an insert again when its row was removed on
        // another device), and then they are probed one by one too
        const changed = batch.filter((x) => synced.has(a.key(x)));
        for (const x of batch) if (!synced.has(a.key(x))) wait(x);
        if (changed.length === 0) continue;
        const { error } = await send(changed);
        if (userId !== uid) return;
        if (!error) {
          settled(changed);
          continue;
        }
        if (!isFull(error)) throw error;
        if (!(await probe(changed))) return;
      }
      report();
    } catch (e) {
      if (userId !== uid) return;
      const err = e as { code?: string; message?: string };
      if (isMissingSchema(err)) {
        remote = false;
        missing();
      } else emit({ status: "error", message: `Not saved: ${err.message ?? "unknown error"}` });
    } finally {
      // after a sign-out or switch, stop() has already reset these for the next account
      if (userId === uid) {
        pushing = false;
        if (pending) {
          pending = false;
          schedule();
        }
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
    if (userId && loaded) schedule();
  }

  const sync = {
    start(uid: string) {
      if (userId === uid) return;
      sync.stop();
      userId = uid;
      unsubscribe = a.source.subscribe(onChange);
      void load();
    },
    stop() {
      userId = null;
      loaded = remote = false;
      synced.clear();
      refused.clear();
      unsubscribe?.();
      unsubscribe = null;
      if (timer) clearTimeout(timer);
      timer = null;
      pushing = pending = false;
      if (state !== OFF) emit(OFF);
    },
    /** Push what is waiting now (the page is being left). */
    flush() {
      if (timer) {
        clearTimeout(timer);
        timer = null;
        void push();
      }
    },
    /** Whether something still waits to be sent, or is on its way. */
    unsaved: () => userId !== null && (timer !== null || pushing || pending),
    subscribe(l: () => void) {
      listeners.add(l);
      return () => {
        listeners.delete(l);
      };
    },
    state: () => state,
  };
  return sync;
}

export type ListSync = ReturnType<typeof createListSync>;

/** The sync's state, for a line under the list. The sync itself is started by MemberRuntime. */
export function useListSync(sync: ListSync): ListSyncState {
  return useSyncExternalStore(sync.subscribe, sync.state, () => OFF);
}
