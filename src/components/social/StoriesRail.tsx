"use client";

import { useCallback, useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { useSearchParams } from "next/navigation";
import { members } from "@/lib/community/api";
import { usePoll } from "@/components/community/use-poll";
import { overPage } from "@/components/over-page";
import { Avatar } from "@/components/ui";
import { NotSetUp } from "@/lib/social/api";
import { groupStories, seenIds, seenServerSnapshot, seenSnapshot, stories, subscribeSeen, type Story, type StoryGroup } from "@/lib/social/stories";
import { StoryComposer } from "./StoryComposer";
import { StoryViewer } from "./StoryViewer";
import st from "./stories.module.css";

/**
 * Stories: everyone's 24-hour posts as a rail of rings, yours first with a
 * + to add one. A ring is lit until you have seen all of that member's
 * stories (remembered on this device only). Tap a ring to play them. The
 * rail lives in the Sync heading (`inHead`: smaller rings, the label on the left); it looks again
 * each minute. The viewer and composer open over the whole page, outside
 * the heading, so nothing on the page can sit on top of them. A link to one
 * story (/sync?story=<id>, from the bell) opens it here, or says it has ended.
 */
export function StoriesRail({ userId, inHead = false, preview = false }: { userId: string; inHead?: boolean; preview?: boolean }) {
  const [rows, setRows] = useState<Story[] | null>(preview ? [] : null);
  const [off, setOff] = useState(false);
  const [me, setMe] = useState<{ name: string; avatar: string | null } | null>(null);
  const [viewing, setViewing] = useState<{ groups: StoryGroup[]; start: number; story?: string } | null>(null);
  const [composing, setComposing] = useState(false);

  const load = useCallback(async () => {
    if (preview) return;
    try {
      setRows(await stories.feed());
    } catch (e) {
      if (e instanceof NotSetUp) setOff(true);
      setRows((cur) => cur ?? []);
    }
  }, [preview]);
  usePoll(load, 60_000);

  // ?story=<id>: ask afresh, as the story may be newer than the rail, then take it out of the address, so that the same
  // link works again and a reload doesn't open it twice
  const wanted = useSearchParams().get("story");
  const [gone, setGone] = useState<string | null>(null);
  useEffect(() => {
    if (!wanted || preview) return;
    let alive = true;
    stories
      .feed()
      .then((fresh) => {
        if (!alive) return;
        setRows(fresh);
        const all = groupStories(fresh, seenIds());
        const start = all.findIndex((g) => g.stories.some((x) => x.id === wanted));
        setGone(start < 0 ? "That story has ended. Stories stay up for 24 hours." : null);
        if (start >= 0) setViewing({ groups: all, start, story: wanted });
      })
      .catch(() => alive && setGone("That story didn’t load. Try the link again in a moment."))
      .finally(() => {
        if (!alive) return;
        const rest = new URLSearchParams(window.location.search);
        rest.delete("story");
        window.history.replaceState(null, "", `${window.location.pathname}${rest.size ? `?${rest}` : ""}`);
      });
    return () => {
      alive = false;
    };
  }, [wanted, preview]);
  useEffect(() => {
    if (!gone) return;
    const t = setTimeout(() => setGone(null), 12_000);
    return () => clearTimeout(t);
  }, [gone]);
  // steady handlers, so the composer and viewer don't reset when the rail redraws
  const closeViewer = useCallback(() => setViewing(null), []);
  const closeComposer = useCallback(() => setComposing(false), []);
  const posted = useCallback(() => {
    setComposing(false);
    void load();
  }, [load]);
  const changed = useCallback(() => void load(), [load]);

  useEffect(() => {
    if (preview) return;
    let alive = true;
    members
      .profile(userId)
      .then((p) => alive && p && setMe({ name: p.display_name, avatar: p.avatar }))
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, [userId, preview]);

  const version = useSyncExternalStore(subscribeSeen, seenSnapshot, seenServerSnapshot);
  const seen = useMemo(() => (version < 0 ? new Set<string>() : seenIds()), [version]);
  const groups = useMemo(() => groupStories(rows ?? [], seen), [rows, seen]);
  const mine = groups.find((g) => g.mine) ?? null;
  const others = groups.filter((g) => !g.mine);

  // the viewer plays a copy of the rail as it was when opened, so rings going quiet don't reorder it mid-play
  const open = (g: StoryGroup) => setViewing({ groups, start: groups.indexOf(g) });
  const fresh = (g: StoryGroup) => g.stories.some((x) => !seen.has(x.id));
  const ring = inHead ? 44 : 58;

  if (off) {
    return <p className="m-0 text-small text-ink-3">Stories aren&apos;t switched on yet.</p>;
  }

  return (
    <section aria-labelledby="stories-title" className={inHead ? `${st.wrap} ${st.inHead}` : `${st.wrap} flex flex-col gap-1`}>
      {/* in the heading the label is a column on the left, so the strip is no taller than the name beside it */}
      <div className={inHead ? st.label : "flex items-center justify-between gap-3"}>
        <h2 id="stories-title" className={st.eyebrow}>
          Stories
        </h2>
        <span className="text-tiny text-ink-3">24h · Authors see viewers</span>
      </div>
      {gone && (
        <p role="status" className={st.gone}>
          {gone}
          <button type="button" onClick={() => setGone(null)} aria-label="Hide this">
            ×
          </button>
        </p>
      )}
      <div className={st.rail}>
        {/* you: play yours, or add one */}
        <div className={`${st.person} cursor-default`}>
          <span className="relative">
            <button
              type="button"
              className={`${st.ring} ${mine?.stories.some(x => !x.held) ? st.live : st.empty} block border-0 cursor-pointer`}
              onClick={() => (mine ? open(mine) : setComposing(true))}
              aria-label={mine ? `Your story, ${mine.stories.length} up` : "Add a story"}
            >
              <Avatar src={me?.avatar ?? mine?.avatar ?? null} name={me?.name ?? "You"} size={ring} />
            </button>
            {/* with nothing up, the ring itself adds one, so the + is only a mouse target */}
            <button
              type="button"
              className={`${st.plus} cursor-pointer`}
              onClick={() => setComposing(true)}
              aria-label={mine ? "Add another story" : undefined}
              aria-hidden={mine ? undefined : true}
              tabIndex={mine ? undefined : -1}
            >
              +
            </button>
          </span>
          <span className={st.name}>Your story</span>
        </div>

        {rows === null &&
          Array.from({ length: 5 }, (_, i) => (
            <span key={i} className={st.person} aria-hidden="true">
              <span className={st.ghost} />
            </span>
          ))}

        {others.map((g) => (
          <button key={g.userId} type="button" className={st.person} onClick={() => open(g)} aria-label={`${g.name}'s story${fresh(g) ? ", new" : ""}`}>
            <span className={`${st.ring} ${fresh(g) ? st.fresh : st.seen}`}>
              <Avatar src={g.avatar} name={g.name} size={ring} />
            </span>
            <span className={st.name}>{g.name}</span>
          </button>
        ))}

        {rows !== null && others.length === 0 && (
          <p className="m-0 self-center pl-2 max-w-[34ch] text-small text-ink-3">No stories from anyone else right now. Share a photo or a few words: it stays up for a day.</p>
        )}
      </div>

      {viewing && overPage(<StoryViewer groups={viewing.groups} start={viewing.start} story={viewing.story} onClose={closeViewer} onChanged={changed} />)}
      {composing && overPage(<StoryComposer onClose={closeComposer} onPosted={posted} />)}
    </section>
  );
}
