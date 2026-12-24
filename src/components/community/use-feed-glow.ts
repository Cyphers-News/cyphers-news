"use client";
import { useEffect } from "react";
import { useSession } from "../session-store";
import { supabaseBrowser } from "@/lib/supabase/client";

export function useFeedGlow(path: string) {
  const { userId } = useSession();
  useEffect(() => {
    if (!userId || window.self !== window.top) return;
    let active = true,
      busy = false;
    const root = document.documentElement;
    const feeds = ["sync", "log"] as const;
    const latest = { sync: 0, log: 0 };
    const paint = () => {
      for (const feed of feeds) {
        const key = "cyphers.seen." + userId + "." + feed;
        const stamp = latest[feed];
        const seen = localStorage.getItem(key);
        if (seen === null || (path === "/" + feed && stamp > Number(seen))) localStorage.setItem(key, String(stamp));
        root.toggleAttribute("data-new-" + feed, path !== "/" + feed && seen !== null && stamp > Number(seen));
      }
    };
    const check = async () => {
      if (busy || document.hidden) return;
      busy = true;
      try {
        const { data, error } = await supabaseBrowser()
          .rpc("feed_activity")
          .single();
        if (!active || error || !data || document.hidden) return;
        latest.sync = Date.parse(data.sync_at ?? "") || 0;
        latest.log = Date.parse(data.log_at ?? "") || 0;
        paint();
      } catch {
        /* Optional indicators can wait for the next check. */
      } finally {
        busy = false;
      }
    };
    const sync = (e: StorageEvent) => {
      if (e.key?.startsWith("cyphers.seen." + userId + ".")) paint();
    };
    void check();
    const timer = window.setInterval(check, 30000);
    document.addEventListener("visibilitychange", check);
    window.addEventListener("storage", sync);
    return () => {
      active = false;
      clearInterval(timer);
      document.removeEventListener("visibilitychange", check);
      window.removeEventListener("storage", sync);
      for (const feed of feeds) root.removeAttribute("data-new-" + feed);
    };
  }, [path, userId]);
}
