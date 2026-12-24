"use client";

import { useCallback, useEffect, useState } from "react";
import { phrases as api } from "@/lib/community/api";
import { standingsBy, type Standing } from "@/lib/community/standings";
import { REACTIONS, type LeaderRow, type PhraseRow, type Reaction } from "@/lib/community/types";
import { HOW_EARNED, HOW_MANY } from "@/lib/movies/points";
import { PhraseList } from "@/components/community/PhraseList";
import { usePaged } from "@/components/community/use-paged";
import { LoadMore } from "@/components/community/LoadMore";
import { Empty, MemberLink, Notice, Skeleton, Tabs, When } from "@/components/community/ui";
import { miniBtn } from "@/components/form-styles";
import { useOwnParams } from "@/components/own-params";
import s from "./chart.module.css";

type Order = "recent" | "top" | "az" | "value";

/** The leaders: the phrases with the most of each reaction, in the order picked. Shown under Legion. */
export function Leaders({ userId }: { userId: string }) {
  const [reaction, setReaction] = useState<Reaction>("heart");
  const [order, setOrder] = useState<Order>("top");
  const fetcher = useCallback((cursor: unknown) => api.byReaction(reaction, order, cursor), [reaction, order]);
  const list = usePaged<PhraseRow>(fetcher);
  return (
    <section className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
        <span className="inline-flex flex-wrap gap-1 max-w-full" role="group" aria-label="Reaction">
          {REACTIONS.map((r) => (
            <button key={r.key} type="button" onClick={() => setReaction(r.key)} aria-pressed={reaction === r.key} className={`${miniBtn} ${reaction === r.key ? "bg-btn-active text-ink-1" : ""}`}>
              <span aria-hidden="true">{r.glyph}</span>&nbsp;{r.leaders}
            </button>
          ))}
        </span>
        <Tabs<Order>
          label="Order"
          value={order}
          onChange={setOrder}
          items={[
            { key: "top", label: "Most" },
            { key: "recent", label: "Recent" },
            { key: "az", label: "A to Z" },
            { key: "value", label: "By value" },
          ]}
        />
      </div>
      {list.error && <Notice tone="bad">{list.error}</Notice>}
      <PhraseList ranked rows={list.rows} userId={userId} patch={list.patch} hasMore={list.hasMore} busy={list.busy} more={list.more} failed={list.error !== null} empty={`No ${REACTIONS.find((r) => r.key === reaction)?.label} reactions yet.`} />
    </section>
  );
}

/** The metal for each place on the podium. */
const MEDAL = [s.medal1, s.medal2, s.medal3];

/** What a contributor is ranked by: their Thanks with the star, or a plain count (of one kind, or of the phrases they have published where the database does not count Thanks yet). */
function Score({ r }: { r: LeaderRow & { count?: number } }) {
  if (r.count !== undefined) return r.count.toLocaleString("en-GB");
  if (r.points === undefined) return r.submissions.toLocaleString("en-GB");
  return (
    <>
      {/* a colour of its own: a count on the podium is cut out of the metal, and the star would go with it */}
      <span role="img" aria-label="Thanks" className="text-ink-1">
        ⭐
      </span>
      &nbsp;{r.points.toLocaleString("en-GB")}
    </>
  );
}

/** What a member's Thanks are made of, each kind they have, in a quiet line. Nothing where the database does not count Thanks yet. */
function MadeOf({ r, className = "" }: { r: LeaderRow; className?: string }) {
  if (r.points === undefined) return null;
  const kinds: [number | undefined, string, string][] = [
    [r.posts, "post", "posts"],
    [r.comments, "comment", "comments"],
    [r.tapes, "film", "films"],
    [r.segments, "segment", "segments"],
    [r.submissions, "phrase", "phrases"],
  ];
  const said = kinds.flatMap(([n, one, many]) => (n ? [`${n.toLocaleString("en-GB")} ${n === 1 ? one : many}`] : []));
  return said.length ? <span className={`min-w-0 truncate text-micro text-ink-3 ${className}`}>{said.join(" · ")}</span> : null;
}

/** How many days ago a time is that stands for its whole day (midnight, UTC), or null for any other. */
const daysAgo = (iso: string | null) => (iso && /T00:00:00(?:\.0+)?(?:Z|\+00:?00)$/.test(iso) ? Math.floor((Date.now() - Date.parse(iso)) / 86_400_000) : null);

/** When a member last did something. Of posts and comments the board tells only the day. */
function Last({ iso }: { iso: string | null }) {
  const days = daysAgo(iso);
  if (days === 0 || days === 1) return days ? "yesterday" : "today";
  return (
    <>
      last <When iso={iso} />
    </>
  );
}

/** The orders the Leaderboard can be read in: all their Thanks, or one kind of what earns them (the same boards swipe by on Sync). */
const STANDINGS: { key: Standing; label: string; who: string; what?: string }[] = [
  { key: "thanks", label: "All Thanks", who: "Who has the most Thanks." },
  { key: "posts", label: "Posters", who: "Who posts the most.", what: "Counts the Sync posts and stories that earned Thanks, since 24 December." },
  { key: "comments", label: "Commenters", who: "Who comments the most.", what: "Counts the comments that earned Thanks, since 24 December." },
  { key: "entries", label: "Entries", who: "Who publishes the most.", what: "Phrases published in the Log." },
];

/** Everybody in the order of one kind; null while they are being counted. Nothing is read until a kind is picked, and picking another counts again. */
function useStandings(by: Standing) {
  const [all, setAll] = useState<LeaderRow[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const wanted = by !== "thanks";
  useEffect(() => {
    if (!wanted) return;
    let live = true;
    api
      .standings()
      .then((rows) => {
        if (!live) return;
        setAll(rows);
        setError(null);
      })
      .catch((e: Error) => live && setError(e.message));
    return () => {
      live = false;
    };
  }, [wanted, by]);
  return { rows: wanted && all ? standingsBy(all, by) : null, error: wanted && !all ? error : null };
}

const idOf = (row: LeaderRow) => row.user_id;

/** The contributors: members by Thanks (or by phrases published, see Score), or by one kind of what earns them; the top three on a gold, silver and bronze podium. Shown under Legion's Leaderboard; ?rank= picks the order. */
export function Contributors() {
  const fetcher = useCallback((cursor: unknown) => api.leaderboard(cursor), []);
  const list = usePaged<LeaderRow>(fetcher, idOf);
  const thanks = list.rows.some((r) => r.points !== undefined);
  const asked = useOwnParams().get("rank");
  const by = STANDINGS.find((x) => x.key === asked) ?? STANDINGS[0];
  const one = by.key !== "thanks";
  const kind = useStandings(by.key);
  const rows: (LeaderRow & { count?: number })[] = one ? (kind.rows ?? []) : list.rows;
  const busy = one ? kind.rows === null && !kind.error : list.busy;
  const error = one ? kind.error : list.error;
  const total = one ? (kind.rows?.length ?? null) : list.total;
  const pick = (key: Standing) => {
    const url = new URL(window.location.href);
    if (key === "thanks") url.searchParams.delete("rank");
    else url.searchParams.set("rank", key);
    window.history.replaceState(null, "", url);
  };
  return (
    <>
      {(thanks || one) && (
        <div className="flex flex-wrap gap-1" role="group" aria-label="Rank by">
          {STANDINGS.map((x) => (
            <button key={x.key} type="button" onClick={() => pick(x.key)} aria-pressed={by.key === x.key} className={`${s.tab} ${s.tabSm} ${by.key === x.key ? s.tabOn : ""}`}>
              {x.label}
            </button>
          ))}
        </div>
      )}
      <div className={s.meta}>
        <span>
          {thanks || one ? by.who : "Who publishes the most."} The top three wear gold, silver and bronze.{total !== null ? ` ${total.toLocaleString("en-GB")} ${one ? "on this board" : "contributors"} so far.` : ""}
        </span>
      </div>
      <section className="flex flex-col gap-2">
        <p className="m-0 text-tiny text-ink-3">
          {by.what ? (
            by.what
          ) : thanks ? (
            <>
              <span role="img" aria-label="Thanks:">
                ⭐
              </span>{" "}
              {HOW_EARNED}. {HOW_MANY}
            </>
          ) : (
            "Members by phrases published"
          )}
        </p>
        {error && <Notice tone="bad">{error}</Notice>}
        {busy && rows.length === 0 && <Skeleton rows={5} lines={1} />}
        {!busy && !error && rows.length === 0 ? (
          <Empty>Nobody is on this board yet. Post on Sync or publish a phrase to be the first.</Empty>
        ) : (
          <ol className="m-0 p-0 list-none">
            {rows.map((r) =>
              r.rank <= 3 ? (
                // the podium: gold, silver and bronze
                <li key={r.user_id} className={`${s.podium} ${MEDAL[r.rank - 1]} flex-wrap`} style={{ rowGap: "0.35em" }}>
                  <span className="basis-full min-w-0 flex items-center gap-[0.9em]">
                    <span className={`${s.medal} font-mono`} aria-label={`${["Gold", "Silver", "Bronze"][r.rank - 1]}, number ${r.rank}`}>
                      {r.rank}
                    </span>
                    <MemberLink id={r.user_id} name={r.display_name} avatar={r.avatar} size={34} />
                    <MadeOf r={r} className="max-desk:hidden" />
                    <span className={`${s.podiumCount} font-mono whitespace-nowrap`}>
                      <Score r={r} />
                    </span>
                    <span className="relative max-desk:hidden text-tiny text-ink-3 w-[6em] text-right">
                      <Last iso={r.last_submission} />
                    </span>
                  </span>
                  {/* on a phone the name and the count need the first line to themselves */}
                  <span className="desk:hidden relative basis-full min-w-0 flex items-baseline gap-[0.9em]">
                    <MadeOf r={r} />
                    <span className="ml-auto shrink-0 text-tiny text-ink-3">
                      <Last iso={r.last_submission} />
                    </span>
                  </span>
                </li>
              ) : (
                <li key={r.user_id} className="flex items-center gap-3 py-[0.5em] border-b border-line">
                  <span className="font-mono text-tiny text-ink-4 w-[2.2em] text-right shrink-0">{r.rank}</span>
                  <MemberLink id={r.user_id} name={r.display_name} avatar={r.avatar} size={26} />
                  <MadeOf r={r} className="max-desk:hidden" />
                  <span className="ml-auto font-mono text-small text-ink-1">
                    <Score r={r} />
                  </span>
                  <span className="text-tiny text-ink-4 w-[6em] text-right">
                    <Last iso={r.last_submission} />
                  </span>
                </li>
              ),
            )}
          </ol>
        )}
        <LoadMore onClick={list.more} busy={list.busy} hasMore={!one && list.hasMore} />
      </section>
    </>
  );
}
