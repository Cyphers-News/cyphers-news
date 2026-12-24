"use client";

import { useEffect, useState } from "react";
import { profile } from "@/lib/community/api";
import { useSession } from "@/components/session-store";

/** One load per member per page: the hero and the people rail ask for it together. */
const loads = new Map<string, Promise<string | null>>();

/**
 * The signed-in member's own picture (the one they uploaded, else their
 * Discord one), for the "(you)" person in the astrology views. Null when
 * signed out or when they have none, so the initials show instead.
 */
export function useMyAvatar(): string | null {
  const s = useSession();
  const [got, setGot] = useState<{ id: string; url: string | null } | null>(null);
  useEffect(() => {
    const id = s.status === "in" ? s.userId : null;
    if (!id) return;
    let live = true;
    let load = loads.get(id);
    if (!load) {
      load = profile.load(id).then(
        (p) => p?.avatar_url ?? p?.discord_avatar ?? null,
        () => null,
      );
      loads.set(id, load);
    }
    load.then((url) => {
      if (live) setGot({ id, url });
    });
    return () => {
      live = false;
    };
  }, [s.status, s.userId]);
  return got && s.status === "in" && got.id === s.userId ? got.url : null;
}
