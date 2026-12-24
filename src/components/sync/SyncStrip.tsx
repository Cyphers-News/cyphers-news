"use client";

import Link from "next/link";
import { useCallback, useState, type CSSProperties } from "react";
import { friends, members } from "@/lib/community/api";
import { useBadges } from "@/components/community/badges-store";
import { usePoll } from "@/components/community/use-poll";
import styles from "./sync.module.css";

const light = (a: string) => ({ "--a": a }) as CSSProperties;

/**
 * Sync at a glance, as one small line under the People you may know
 * heading: who is on now (it shows For you, where they come first), your
 * friends (a badge for requests waiting; it opens the Friends tab) and
 * unread chat (it goes to Chat).
 */
export function SyncStrip({ userId, onOnNow, onFriends }: { userId: string; onOnNow: () => void; onFriends: () => void }) {
  const b = useBadges();
  const [on, setOn] = useState<number | null>(null);
  const [count, setCount] = useState<number | null>(null);

  const load = useCallback(async () => {
    const [o, k] = await Promise.allSettled([members.online(), friends.counts()]);
    setOn(o.status === "fulfilled" ? o.value.filter((m) => m.id !== userId).length : 0);
    if (k.status === "fulfilled") setCount(k.value.friends);
  }, [userId]);
  usePoll(load, 60_000);

  return (
    <div role="group" aria-label="Sync at a glance" className={styles.counts}>
      <button type="button" onClick={onOnNow} className={styles.count} style={light("#a2ff57")} title="Everyone on now comes first in For you">
        <span aria-hidden="true" className={`${styles.dot} ${styles.live}`} />
        <b>{on ?? "…"}</b> on now
      </button>
      <button type="button" onClick={onFriends} className={styles.count} style={light("#7fe7ff")}>
        <span aria-hidden="true" className={styles.dot} />
        <b>{count ?? "…"}</b> friends
        {b.requests > 0 && <span className={styles.badge}>{b.requests} new</span>}
      </button>
      <Link href="/chat" className={styles.count} style={light("#8dffd2")}>
        <span aria-hidden="true" className={styles.dot} />
        <b>{b.chat}</b> {b.chat ? "unread" : "chat"}
      </Link>
    </div>
  );
}
