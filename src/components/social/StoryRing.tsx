"use client";

import dynamic from "next/dynamic";
import { useCallback, useEffect, useState, type ReactNode } from "react";
import { overPage } from "@/components/over-page";
import { stories, STORY_CHANGE, groupStories, seenIds, type StoryGroup } from "@/lib/social/stories";
import st from "./stories.module.css";

const StoryViewer = dynamic(() => import("./StoryViewer").then(m => m.StoryViewer));

/** A private or friends-only story lights up only for its permitted audience. */
export function StoryRing({
  author = null,
  name,
  children,
}: {
  author?: string | null;
  name?: string;
  children: ReactNode;
}) {
  const [live, setLive] = useState<{ author: string | null } | null>(null);
  useEffect(() => {
    let revision = 0;
    let timer: ReturnType<typeof setTimeout>;
    const refresh = async () => {
      const token = ++revision;
      try {
        const until = await stories.liveUntil(author);
        if (token !== revision) return;
        clearTimeout(timer);
        const left = until ? Date.parse(until) - Date.now() : 0;
        setLive(left > 0 ? { author } : null);
        if (left > 0) timer = setTimeout(() => setLive(null), left);
      } catch {
        if (token === revision) setLive(null);
      }
    };
    const storage = (e: StorageEvent) => {
      if (e.key === STORY_CHANGE) void refresh();
    };
    const visible = () => {
      if (!document.hidden) void refresh();
    };
    void refresh();
    window.addEventListener(STORY_CHANGE, refresh);
    window.addEventListener("storage", storage);
    document.addEventListener("visibilitychange", visible);
    return () => {
      revision++;
      clearTimeout(timer);
      window.removeEventListener(STORY_CHANGE, refresh);
      window.removeEventListener("storage", storage);
      document.removeEventListener("visibilitychange", visible);
    };
  }, [author]);
  const [view, setView] = useState<StoryGroup[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const close = useCallback(() => setView(null), []);
  const refresh = useCallback(() => window.dispatchEvent(new Event(STORY_CHANGE)), []);
  const glowing = live?.author === author;
  async function play() {
    if (!author || busy) return;
    setBusy(true);
    setError("");
    try {
      const rows = (await stories.feed()).filter(row =>
        row.user_id === author && Date.parse(row.expires_at) > Date.now() && (!row.held || row.mine));
      if (rows.length) setView(groupStories(rows, seenIds()));
      else {
        setError("Story unavailable");
        refresh();
      }
    } catch {
      setError("Couldn’t load story. Tap to retry.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <span className={glowing ? st.profileLive : "inline-flex"}>
      {children}
      {glowing && author && (
        <button type="button" className={st.watchProfile} disabled={busy}
          aria-label={`View ${name ?? "member"}’s story`} title="View story" onClick={play}>
          <span>{busy ? "Loading…" : "View story"}</span>
        </button>
      )}
      {error && <span role="status" className={st.watchError}>{error}</span>}
      {view && view[0].userId === author && overPage(<StoryViewer groups={view} start={0} onClose={close} onChanged={refresh} />)}
    </span>
  );
}
