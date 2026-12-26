"use client";

import { useEffect } from "react";
import { members } from "@/lib/community/api";
import { useSession } from "@/components/session-store";
import { badges } from "./badges-store";
import { EarnedPop } from "./EarnedPop";
import { historySync } from "./history-sync";
import { accountLists } from "@/lib/account-lists/lists";

/**
 * What runs in the background for a signed-in member: the history sync, the
 * caught numbers, sightings, kept dates and saved reports saved to the account, the presence
 * heartbeat (so friends see them online) and the menu badges. All there is
 * to see of it is the pop-up when they earn Thanks. Everything stops on
 * sign-out.
 */
export function MemberRuntime() {
  const { status, userId } = useSession();

  useEffect(() => {
    if (status !== "in" || !userId) {
      historySync.stop();
      for (const list of accountLists) list.stop();
      badges.stop();
      return;
    }
    historySync.start(userId);
    for (const list of accountLists) list.start(userId);
    badges.start(userId);

    const beat = () => {
      if (document.visibilityState === "visible") void members.touch().catch(() => undefined);
    };
    beat();
    const heartbeat = setInterval(beat, 150_000);
    const onVisible = () => {
      if (document.visibilityState === "visible") {
        beat();
        historySync.back();
      } else historySync.leave();
    };
    const flushLists = () => {
      for (const list of accountLists) list.flush();
    };
    const onLeave = () => {
      historySync.leave();
      flushLists();
    };
    window.cyphersUnsaved = (leaving) => {
      if (leaving) {
        historySync.flush();
        flushLists();
      }
      return historySync.unsaved() || accountLists.some((list) => list.unsaved());
    };
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("pagehide", onLeave);
    return () => {
      delete window.cyphersUnsaved;
      badges.stop();
      clearInterval(heartbeat);
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("pagehide", onLeave);
    };
  }, [status, userId]);

  return status === "in" && userId ? <EarnedPop key={userId} /> : null;
}
