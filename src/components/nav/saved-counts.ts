"use client";

import { useEffect, useSyncExternalStore } from "react";
import { useCalc } from "@/components/calc/store";
import { useSavedPhrases } from "@/components/community/saved-store";
import { useDex } from "@/components/dex/dex-store";
import { supabaseBrowser } from "@/lib/supabase/client";
import type { SavedTabId } from "./saved-tabs";

/**
 * How many phrases the all-time history holds, once this browser has been
 * told: null for a member who has not turned it on. It is in the account and
 * not in this browser, so it is kept here between the tabs: History would
 * otherwise say one number on its own tab and another on the next.
 */
let archive: { owner: string; count: number | null } | null = null;
const listeners = new Set<() => void>();
const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => void listeners.delete(l);
};

/** History says what it found (legion/SavedList.tsx), so the bar has the same number as the list under it. */
export function tellArchive(owner: string, count: number | null) {
  if (archive?.owner === owner && archive.count === count) return;
  archive = { owner, count };
  listeners.forEach((l) => l());
}

/** How many the all-time history holds: null when the member has none, undefined until this browser has been told. */
export function useArchiveCount(userId: string | null): number | null | undefined {
  const told = useSyncExternalStore(subscribe, () => archive, () => null);
  return told && told.owner === userId ? told.count : undefined;
}

/**
 * Asked on the first tab opened that is not History (which reads it all
 * anyway): whether it is on, and the number only, never the phrases. An
 * archive that is on and empty holds none, which is not the same as no
 * archive; and an answer that did not come is neither, so nothing is said
 * then and the next tab opened asks again.
 */
async function askArchive(owner: string) {
  const db = supabaseBrowser();
  try {
    const [on, entries] = await Promise.all([
      db.from("history_archives").select("user_id").eq("user_id", owner).maybeSingle(),
      db.from("history_archive_entries").select("id", { count: "exact", head: true }).eq("user_id", owner),
    ]);
    if (on.error || entries.error || entries.count === null) return;
    // History may have been opened and have said it while this was on its way
    if (archive?.owner !== owner) tellArchive(owner, on.data ? entries.count : null);
  } catch {
    // no connection: the same as no answer
  }
}

const never = () => () => {};

/**
 * The numbers on the bar: History, Bookmarks and My numbers (the ones you have
 * caught). None until this browser's lists are read, and none on History until
 * the account has said whether there is an all-time one, so no number is shown
 * and then changed.
 */
export function useSavedCounts(userId: string | null, tab: SavedTabId | null): Partial<Record<SavedTabId, number>> {
  const history = useCalc().history;
  const bookmarks = useSavedPhrases();
  const caught = useDex();
  const kept = useArchiveCount(userId);
  const read = useSyncExternalStore(never, () => true, () => false);
  useEffect(() => {
    if (userId !== null && tab !== null && tab !== "history" && archive?.owner !== userId) void askArchive(userId);
  }, [tab, userId]);
  if (!read) return {};
  const all = kept === null ? history.filter((h) => h.trim()).length : kept;
  return { history: all, bookmarks: bookmarks.length, numbers: caught.length };
}
