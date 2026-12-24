"use client";

import { useState } from "react";
import { phrases as api } from "@/lib/community/api";
import { emptyTally, type PhraseRow, type Reaction, type ReactionTally } from "@/lib/community/types";
import { openInCalculator } from "@/lib/calculator";
import { ReactionPills } from "./Reactions";
import { LoadMore } from "./LoadMore";
import { Confirm, CypherTag, Empty, MemberLink, Skeleton, When, bumpCounts } from "./ui";
import { ReportContent } from "./ReportContent";
import { findOf, SendToSync, ShareFind, type SharedFind } from "./ShareFind";
import { NumberEmblems } from "@/components/almanac/NumberEmblems";

type Props = {
  rows: PhraseRow[];
  userId: string;
  patch: (fn: (rows: PhraseRow[]) => PhraseRow[]) => void;
  hasMore: boolean;
  busy: boolean;
  more: () => void;
  /** The list did not come, as is said above it: then `empty` would not be true. */
  failed?: boolean;
  /** Hide the contributor (on their own page). */
  noContributor?: boolean;
  /** Whose page it is, for a find sent to Sync from it. */
  owner?: string | null;
  /** Number the rows (the leaders). */
  ranked?: boolean;
  empty?: string;
  onError?: (message: string) => void;
};

/** A row's reactions, every kind: the tally when the row has one (see talliesFor), the four fixed columns otherwise. Shared with the chart on Legion. */
export function rowCounts(r: PhraseRow): ReactionTally {
  if (r.tally) return r.tally;
  const t = emptyTally();
  t.heart = r.heart_count;
  t.like = r.like_count;
  t.laugh = r.laugh_count;
  t.ccru = r.ccru_count;
  t.mine = { heart: r.heart_mine, like: r.like_mine, laugh: r.laugh_mine, ccru: r.ccru_mine };
  return t;
}
const counts = rowCounts;

/**
 * Published phrases, one to a row: the phrase (press it to put it in the
 * calculator), its cypher and value, the emblem of any society whose number
 * it lands on, who published it and when, a way to send it to Sync, and the
 * reactions. Your own can be withdrawn.
 */
export function PhraseList({ rows, userId, patch, hasMore, busy, more, failed, noContributor, owner, ranked, empty = "Nothing here yet.", onError }: Props) {
  const [note, setNote] = useState<string | null>(null);
  const [reporting, setReporting] = useState<string | null>(null);
  const [sending, setSending] = useState<SharedFind | null>(null);

  const toggle = async (row: PhraseRow, r: Reaction, on: boolean) => {
    patch((rs) => rs.map((x) => (x.submission_id === row.submission_id ? apply(x, r, on) : x)));
    try {
      await api.react(row.submission_id, userId, r, on);
    } catch (e) {
      patch((rs) => rs.map((x) => (x.submission_id === row.submission_id ? apply(x, r, !on) : x)));
      (onError ?? setNote)((e as Error).message);
    }
  };

  const open = (phrase: string) => openInCalculator(phrase);

  if (!busy && rows.length === 0) return failed ? null : <Empty>{empty}</Empty>;

  return (
    <div>
      {note && <p className="m-0 mb-2 text-tiny text-danger-text">{note}</p>}
      <ul className="m-0 p-0 list-none">
        {rows.map((row) => (
          <li key={row.submission_id} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-[0.55em] border-b border-line">
            {ranked && <span className="font-mono text-tiny text-ink-4 w-[2.2em] shrink-0 text-right">{row.rank}</span>}
            <button type="button" onClick={() => open(row.phrase)} title="Put this phrase in the calculator" className="bg-transparent border-0 p-0 text-left text-ink-1 font-medium cursor-pointer hover:text-primary break-words min-w-0 max-w-full">
              {row.phrase}
            </button>
            {/* a number and its emblem go to the next line together */}
            <span className="inline-flex items-center gap-2 empty:hidden">
              <CypherTag name={row.cipher} value={row.value} />
              <NumberEmblems value={row.value} also={row.tags?.map((t) => t.value)} phrase={row.phrase} />
            </span>
            <span className="ml-auto flex items-center gap-2 desk:gap-3 min-w-0">
              {/* on a phone a long name is what gives way, not the reactions */}
              {!noContributor && row.contributor_name && (
                <span className="flex min-w-[3em] shrink-[50]">
                  <MemberLink id={row.user_id} name={row.contributor_name} avatar={row.contributor_avatar} size={18} muted />
                </span>
              )}
              <When iso={row.created_at ?? row.published_at} />
              <SendToSync phrase={row.phrase} onPress={() => setSending(findOf(row, userId, owner))} />
              <ReactionPills compact counts={counts(row)} onToggle={(r, on) => toggle(row, r, on)} />
              {row.user_id === userId && (
                <Confirm
                  label="Withdraw"
                  confirm="Withdraw?"
                  danger
                  className="bg-transparent border-0 p-0 text-tiny text-ink-4 hover:text-danger-text cursor-pointer"
                  onConfirm={async () => {
                    try {
                      await api.withdraw(row.submission_id);
                      patch((rs) => rs.filter((x) => x.submission_id !== row.submission_id));
                    } catch (e) {
                      (onError ?? setNote)((e as Error).message);
                    }
                  }}
                />
              )}
              {row.user_id && row.user_id !== userId && (
                <button
                  type="button"
                  onClick={() => setReporting((r) => (r === row.submission_id ? null : row.submission_id))}
                  className="bg-transparent border-0 p-0 text-tiny text-ink-4 hover:text-danger-text cursor-pointer"
                >
                  Report
                </button>
              )}
            </span>
            {reporting === row.submission_id && (
              <div className="basis-full">
                <ReportContent kind="phrase" target={row.submission_id} onDone={() => setReporting(null)} />
              </div>
            )}
          </li>
        ))}
      </ul>
      {busy && rows.length === 0 && <Skeleton rows={3} />}
      <LoadMore onClick={more} busy={busy} hasMore={hasMore} />
      {sending && <ShareFind find={sending} onClose={() => setSending(null)} />}
    </div>
  );
}

/** The row after a reaction is given or taken back, before the database answers. Shared with the chart on Legion. */
export function applyReaction(row: PhraseRow, r: Reaction, on: boolean): PhraseRow {
  const c = bumpCounts(counts(row), r, on);
  return { ...row, heart_count: c.heart, like_count: c.like, laugh_count: c.laugh, ccru_count: c.ccru, heart_mine: !!c.mine.heart, like_mine: !!c.mine.like, laugh_mine: !!c.mine.laugh, ccru_mine: !!c.mine.ccru, tally: c };
}
const apply = applyReaction;
