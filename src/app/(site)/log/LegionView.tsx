"use client";

import { MemberHead } from "@/components/nav/MemberHead";
import { useOwnParams } from "@/components/own-params";
import design from "@/components/nav/member.module.css";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { phrases as api } from "@/lib/community/api";
import { CONSPIRACY_TERMS } from "@/lib/community/topics";
import { REACTION_BY_KEY, type PhraseRow } from "@/lib/community/types";
import { Contributors, Leaders } from "@/components/community/Boards";
import { PhraseChart } from "@/components/community/PhraseChart";
import { SearchPill } from "@/components/community/SearchPill";
import { usePaged } from "@/components/community/use-paged";
import { Notice, PageHead } from "@/components/community/ui";
import { HotStrip } from "@/components/legion/HotStrip";
import { TopThisWeek } from "@/components/legion/TopThisWeek";
import { DatabaseRow, EVERY, useDatabaseRows } from "@/components/legion/DatabaseRows";
import { Publish, SECTIONS, type Order, type Section } from "@/components/legion/shared";
import { SaveIcon } from "@/components/community/SavePhrase";
import { useRail } from "@/components/legion/rail";
import { RailArrows } from "@/components/legion/RailArrows";
import s from "@/components/community/chart.module.css";

type Tab = Section | "hottest" | "leaderboard";
/** The first page is what a screen or two holds, and quick; the ones after it, fetched while scrolling, are as large as the database gives. */
const FIRST = 40;
const NEXT = 100;
const idOf = (row: PhraseRow) => row.submission_id;
/** How much of a phrase the link on Sync carries (community/FindCardView.tsx): one as long as this may have been cut. */
const LINKED = 120;
const OPEN_ON: readonly Tab[] = [...SECTIONS.map((x) => x.key), "leaderboard", "hottest"];

/**
 * Legion: the members' published phrases, as one chart. The publish box is
 * open under the section pills; a phrase published there lands in Just in
 * (New) as the big spotlight. The day's headlines live on News.
 */
export function LegionView({ userId }: { userId: string | null }) {
  if (!userId) {
    return (
      <div className={`${s.log} flex flex-col gap-4 max-w-[760px]`}>
        <PageHead title="Log your finds" />
        <Notice>
          The Log is the members&apos; finds: every phrase published, charted by the reactions it gets, the leaders and the contributors, and what happened to yours. <Link href="/login?next=/log">Log in</Link> or <Link href="/signup">join free</Link>.
        </Notice>
      </div>
    );
  }
  return <LegionChart userId={userId} />;
}

/**
 * The chart: a search over every published phrase (words, or a value), then
 * New, Trending, Loved, Conspiracy, CCRU and Funny, each with the publish
 * box, its first phrase in the spotlight and the rest numbered; then
 * Best, the phrases with the most of each reaction. Publishing switches
 * to New, where the phrase is the spotlight.
 */
export function LegionChart({ userId, preview = false }: { userId: string; preview?: boolean }) {
  const params = useOwnParams();
  const asked = params.get("tab");
  const tab = OPEN_ON.find((t) => t === asked) ?? "new";
  // "In the Log" on Sync comes with the phrase in the address: ?q=. The page stays alive behind the one that comes after it, so the next
  // such link finds it here with the words of the last: it follows the address
  const words = (params.get("q") ?? "").slice(0, LINKED);
  const [came, setCame] = useState(words);
  const [typed, setTyped] = useState(came);
  const [q, setQ] = useState(() => came.trim());
  if (words !== came) {
    setCame(words);
    // none in it any more is no news to somebody who is typing others
    if (words || typed === came) {
      setTyped(words);
      setQ(words.trim());
    }
  }

  // the search runs a beat after the last keystroke
  useEffect(() => {
    const t = setTimeout(() => {
      setQ(typed.trim());
      const url = new URL(window.location.href);
      if (typed === came || !url.searchParams.has("q")) return;
      url.searchParams.delete("q");
      window.history.replaceState(null, "", url);
    }, 250);
    return () => clearTimeout(t);
  }, [typed, came]);
  const searching = q.length > 0;

  const pick = (t: Tab) => {
    const url = new URL(window.location.href);
    url.searchParams.delete("saved");
    url.searchParams.delete("draft");
    url.searchParams.delete("q");
    url.searchParams.delete("rank");
    if (t === "new") url.searchParams.delete("tab");
    else url.searchParams.set("tab", t);
    window.history.replaceState(null, "", url);
    setTyped("");
    setQ("");
  };
  // a phrase just published: over to Just in, where it is the spotlight
  useEffect(() => {
    const toNew = () => pick("new");
    window.addEventListener("cyphers:published", toNew);
    return () => window.removeEventListener("cyphers:published", toNew);
  }, []);
  const isSection = (t: Tab): t is Section => SECTIONS.some((x) => x.key === t);
  // ten sections and Best: one row that swipes and slides, the picked one kept in sight
  const { attach, el: railEl, reveal, style: railStyle, edges, slide } = useRail<HTMLDivElement>();
  useEffect(() => {
    reveal(railEl?.querySelector('[aria-pressed="true"]') ?? null);
  }, [tab, railEl, reveal]);

  return (
    <div className={`${s.log} ${design.workspace}`}>
      <MemberHead page="log">
        <SearchPill value={typed} onChange={setTyped} placeholder="Search a phrase or a number" label="Search published phrases" className={s.headSearch} />
      </MemberHead>
      <nav aria-label="Log sections" className={`${s.tabs} ${searching ? s.tabsDim : ""}`}>
        <div className={s.railWrap}>
          <div ref={attach} style={railStyle} className={`${s.rail} ${s.tabsRail}`}>
            {SECTIONS.map((x) => {
              const on = tab === x.key && !searching;
              return (
                <button key={x.key} type="button" aria-pressed={on} onClick={() => pick(x.key)} className={`${s.tab} ${on ? s.tabOn : ""}`}>
                  <span aria-hidden="true">{x.glyph}</span>
                  {x.label}
                </button>
              );
            })}
            {/* the phrases with the most of each reaction: not the leaderboard (that is the people, /leaders) */}
            <button type="button" aria-pressed={tab === "hottest" && !searching} onClick={() => pick("hottest")} className={`${s.tab} ${tab === "hottest" && !searching ? s.tabOn : ""}`}>
              <span aria-hidden="true">💎</span>
              Best
            </button>
          </div>
          <RailArrows edges={edges} slide={slide} label="sections" />
        </div>
        <span className={s.tabsEnd}>
          <Link href="/saved" className={s.tab}>
            <SaveIcon />
            Saved
          </Link>
          <button type="button" aria-pressed={tab === "leaderboard" && !searching} onClick={() => pick("leaderboard")} className={`${s.tabBoard} ${tab === "leaderboard" && !searching ? s.tabBoardOn : ""}`}>
            <span aria-hidden="true">🏆</span>
            Leaderboard
          </button>
        </span>
      </nav>
      {!searching && isSection(tab) && <Publish userId={userId} />}
      {!searching && tab === "new" && <HotStrip userId={userId} preview={preview} />}
      {!preview && <>
      {!searching && tab === "new" && <TopThisWeek userId={userId} />}
      {(searching || isSection(tab)) && <Board tab={isSection(tab) ? tab : "new"} userId={userId} q={q} linked={q === came.trim()} />}
      {!searching && tab === "hottest" && (
        <section className="flex flex-col gap-3">
          <div className={s.meta}>
            <span>The phrases with the most of each reaction</span>
          </div>
          <Leaders userId={userId} />
        </section>
      )}
      {!searching && tab === "leaderboard" && (
        <section className="flex flex-col gap-3">
          <Contributors />
        </section>
      )}
      </>}
    </div>
  );
}

/** One section's chart, or the search's matches, with Now / All time where a reaction sorts them. */
/** One section, or what a search finds. `linked`: the words came in the address, from a find on Sync, so it is that very phrase that is wanted, and a search only when there is no such one. */
function Board({ tab, userId, q, linked }: { tab: Section; userId: string; q: string; linked: boolean }) {
  const section = SECTIONS.find((x) => x.key === tab) ?? SECTIONS[0];
  const [orders, setOrders] = useState<Partial<Record<Section, Order>>>({});
  const order = orders[tab] ?? section.order;
  const reaction = section.reaction;
  const searching = q.length > 0;
  /** The words from the address that are somebody's phrase as they stand, as the first page showed: only then are the pages after it such phrases too. */
  const exact = useRef<string | null>(null);

  const fetcher = useCallback(
    async (cursor: unknown) => {
      const size = cursor ? NEXT : FIRST;
      if (searching && linked && (!cursor || exact.current === q)) {
        const found = await api.written(q, q.length >= LINKED, cursor, size);
        if (!cursor) exact.current = found.rows.length ? q : null;
        if (cursor || found.rows.length) return found;
      }
      if (searching) return api.search(q, cursor, size);
      if (tab === "new") return api.newest(cursor, size);
      if (tab === "ufo") return api.outThere(CONSPIRACY_TERMS, cursor, size);
      return api.byReaction(reaction ?? "like", order, cursor, size);
    },
    [searching, q, linked, tab, reaction, order],
  );
  const list = usePaged<PhraseRow>(fetcher, idOf);
  const reload = list.reload;
  // the database's own phrases, uncredited, one after every few on New
  const withDb = tab === "new" && !searching;
  const db = useDatabaseRows(withDb ? list.rows.length : 0, userId);
  useEffect(() => {
    window.addEventListener("cyphers:published", reload);
    return () => window.removeEventListener("cyphers:published", reload);
  }, [reload]);

  const total = list.total !== null ? ` · ${list.total.toLocaleString("en-GB")}` : "";

  return (
    <section className="flex flex-col gap-3">
      <div className={s.meta}>
        <span>
          {searching ? (
            <>
              Matches for <b>“{q}”</b>
            </>
          ) : (
            section.blurb
          )}
          {total}
        </span>
        <span className="inline-flex items-center gap-1">
          {!searching && reaction && (
            <span role="tablist" aria-label="Order" className="inline-flex gap-1">
              {(["recent", "top"] as Order[]).map((o) => (
                <button key={o} type="button" role="tab" aria-selected={order === o} onClick={() => setOrders((p) => ({ ...p, [tab]: o }))} className={`${s.tab} ${s.tabSm} ${order === o ? s.tabOn : ""}`}>
                  {o === "recent" ? "Now" : "All time"}
                </button>
              ))}
            </span>
          )}
          <button type="button" onClick={reload} className={`${s.tab} ${s.tabSm}`}>
            Refresh
          </button>
        </span>
      </div>
      {list.error && !list.stuck && <Notice tone="bad">{list.error}</Notice>}
      {withDb && db.note && <Notice tone="bad">{db.note}</Notice>}
      <PhraseChart
        rows={list.rows}
        userId={userId}
        patch={list.patch}
        hasMore={list.hasMore}
        busy={list.busy}
        more={list.more}
        stuck={list.stuck}
        failed={list.error !== null}
        end={tab === "new" && !searching && list.rows.length > FIRST ? "That is every phrase there is, all the way back to the first. 🏁" : undefined}
        spotlight={searching ? undefined : section.eyebrow}
        between={
          withDb
            ? (i) => {
                const f = (i + 1) % EVERY === 0 ? db.finds[(i + 1) / EVERY - 1] : undefined;
                return f ? <DatabaseRow key={`db:${f.phrase}`} find={f} likes={db.likes === null ? null : (db.likes.get(f.phrase) ?? { likes: 0, mine: false })} onLike={() => db.like(f.phrase)} /> : null;
              }
            : undefined
        }
        empty={
          searching
            ? `Nothing published matches “${q}”.`
            : tab === "new"
              ? "No phrase has been published yet. Be the first."
              : tab === "ufo"
                ? "Nothing out there yet: no phrase marked 🛸 or talking conspiracy."
                : `No ${REACTION_BY_KEY.get(reaction ?? "like")?.label ?? ""} reactions yet.`
        }
      />
    </section>
  );
}
