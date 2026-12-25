import { useCallback, useEffect, useRef, useState } from "react";
import { supabaseBrowser } from "@/lib/supabase/client";

type Entry = { id: number; phrase: string };
type Archive = { owner: string; entries: Entry[]; count: number };
const PAGE = 250;
/** capture_history_archive() keeps no more than this (20261223180000). */
export const ARCHIVE_FULL = 20000;

export function usePhraseArchive(userId: string, active: boolean) {
  const [data, setData] = useState<Archive | null>(null);
  const archive = data?.owner === userId ? data : null;
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  const revision = useRef({ token: 0 });
  const run = useCallback(
    async (
      action: "load" | "enable" | "erase" | "forget" | "more",
      id?: number,
      previous?: Archive,
    ) => {
      const token = ++revision.current.token;
      setBusy(true);
      setError(false);
      try {
        const db = supabaseBrowser();
        const options = db.from("history_archives");
        if (action === "enable") {
          // on already, from another device or a press whose answer got lost: that is what was asked for
          const { error: refused } = await options.insert({ user_id: userId });
          if (refused && refused.code !== "23505") throw refused;
        }
        if (action === "erase")
          await options.delete().eq("user_id", userId).throwOnError();
        if (action === "forget")
          await db
            .from("history_archive_entries")
            .delete()
            .eq("user_id", userId)
            .eq("id", id!)
            .throwOnError();
        if (action === "load" || action === "erase") {
          const { data: enabled } = await options
            .select("user_id")
            .eq("user_id", userId)
            .maybeSingle()
            .throwOnError();
          if (token !== revision.current.token) return;
          if (!enabled) {
            setData(null);
            return;
          }
        }
        const before = previous?.entries ?? [];
        const { data: entries, count } = await db
          .from("history_archive_entries")
          .select("id,phrase", { count: "exact" })
          .eq("user_id", userId)
          .order("saved_at", { ascending: false })
          .order("id", { ascending: false })
          .range(before.length, before.length + PAGE - 1)
          .throwOnError();
        if (token === revision.current.token)
          setData({
            owner: userId,
            entries: before.concat(entries),
            count: count ?? 0,
          });
      } catch {
        if (token === revision.current.token) setError(true);
      } finally {
        if (token === revision.current.token) setBusy(false);
      }
    },
    [userId],
  );
  useEffect(() => {
    if (!active) return;
    const reload = () => {
      if (!document.hidden) void run("load");
    };
    const generation = revision.current;
    const initial = setTimeout(() => void run("load"), 0);
    document.addEventListener("visibilitychange", reload);
    return () => {
      clearTimeout(initial);
      generation.token++;
      document.removeEventListener("visibilitychange", reload);
    };
  }, [active, run]);
  return { archive, busy, error, run };
}
