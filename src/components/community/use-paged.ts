"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { Page } from "@/lib/community/types";

type Fetcher<T> = (cursor: unknown) => Promise<Page<T>>;
type State<T> = { key: Fetcher<T> | null; rows: T[]; total: number | null; cursor: unknown; hasMore: boolean; dry: number; going: boolean; error: string | null; stuck: string | null };

/** So many pages in a row with nothing new in them, and the list is at its end, whatever they say: the next would be asked for at once, and the one after that. One or two can be: so much has come in on top, or what came was all left out. */
const DRY = 3;

/** The first page as it is now, and after it what had been read further down. Null where the two no longer meet: too much has come in between. */
function joined<T>(first: T[], had: T[], idOf: (row: T) => string): T[] | null {
  const last = first.at(-1);
  const at = last ? had.findIndex((r) => idOf(r) === idOf(last)) : -1;
  if (at < 0) return null;
  const now = new Set(first.map(idOf));
  return [...first, ...had.slice(at + 1).filter((r) => !now.has(idOf(r)))];
}

/**
 * A keyset-paginated list: the first page loads when the fetcher changes (the
 * rows of the old fetcher drop out at once), "more" appends the next, "reload"
 * fetches the first page again behind the rows on screen, and the rows can be
 * patched in place (a reaction toggled, a phrase withdrawn) without a reload.
 *
 * With `idOf`, no row comes twice, and what was read stays when the page is
 * left and come back to (cacheComponents keeps a page behind the next one and
 * runs its effects again): the newest are put in on top, so somebody far down
 * the list is still there. `stuck` says why the next page did not come; the
 * rows before it are all there, and "more" asks again.
 */
export function usePaged<T>(fetcher: Fetcher<T> | null, idOf?: (row: T) => string) {
  const [s, setS] = useState<State<T>>({ key: null, rows: [], total: null, cursor: null, hasMore: false, dry: 0, going: false, error: null, stuck: null });
  const [tick, setTick] = useState(0);
  const asked = useRef<{ fetcher: Fetcher<T>; tick: number } | null>(null);
  /** The fetcher whose next page is on its way: a list that has taken its place does not wait for it. */
  const going = useRef<Fetcher<T> | null>(null);

  useEffect(() => {
    if (!fetcher) return;
    let alive = true;
    const back = asked.current?.fetcher === fetcher && asked.current.tick === tick;
    asked.current = { fetcher, tick };
    const there = (prev: State<T>) => back && !!idOf && prev.key === fetcher && prev.rows.length > 0;
    fetcher(null)
      .then((page) => {
        if (!alive) return;
        const still = going.current === fetcher;
        setS((prev) => {
          const rows = there(prev) ? joined(page.rows, prev.rows, idOf!) : null;
          if (rows) return { ...prev, rows, total: page.total_count, error: null };
          return { key: fetcher, rows: page.rows, total: page.total_count, cursor: page.next_cursor, hasMore: page.has_more, dry: page.rows.length ? 0 : 1, going: still, error: null, stuck: null };
        });
      })
      .catch((e: Error) => {
        if (!alive) return;
        setS((prev) => {
          if (there(prev)) return prev;
          // a refresh that did not come takes nothing away
          if (prev.key === fetcher && prev.rows.length > 0) return { ...prev, error: e.message };
          return { key: fetcher, rows: [], total: null, cursor: null, hasMore: false, dry: 0, going: false, error: e.message, stuck: null };
        });
      });
    return () => {
      alive = false;
    };
  }, [fetcher, tick, idOf]);

  const current = s.key === fetcher;
  const rows = current ? s.rows : [];

  const more = useCallback(async () => {
    if (!fetcher || !current || !s.hasMore || going.current === fetcher) return;
    going.current = fetcher;
    // whatever comes of it is only for the list that asked, and only while that still ends where this page was asked for: after a
    // refresh it is short again, and the page would stand there with everything between left out. The end of the list then asks anew.
    const here = (now: (prev: State<T>) => Partial<State<T>>) => setS((prev) => (prev.key !== fetcher ? prev : { ...prev, ...(prev.cursor === s.cursor ? now(prev) : { going: false }) }));
    here(() => ({ going: true, stuck: null }));
    try {
      const page = await fetcher(s.cursor);
      here((prev) => {
        const had = idOf && new Set(prev.rows.map(idOf));
        const fresh = had ? page.rows.filter((r) => !had.has(idOf!(r))) : page.rows;
        const dry = fresh.length ? 0 : prev.dry + 1;
        return { rows: [...prev.rows, ...fresh], total: page.total_count, cursor: page.next_cursor, hasMore: page.has_more && dry < DRY, dry, going: false };
      });
    } catch (e) {
      here(() => ({ stuck: (e as Error).message, going: false }));
    } finally {
      if (going.current === fetcher) going.current = null;
    }
  }, [fetcher, current, s.hasMore, s.cursor, idOf]);

  const reload = useCallback(() => {
    // where nothing came there is nothing to keep on screen: it shows that it is trying again
    setS((prev) => (prev.error !== null && !prev.rows.length ? { ...prev, key: null, error: null } : prev));
    setTick((t) => t + 1);
  }, []);
  const patch = useCallback((fn: (rows: T[]) => T[]) => setS((prev) => ({ ...prev, rows: fn(prev.rows) })), []);

  return {
    rows,
    total: current ? s.total : null,
    hasMore: current && s.hasMore,
    busy: !!fetcher && (!current || s.going),
    /** Why the list, or its next page, did not come. */
    error: current ? (s.error ?? s.stuck) : null,
    /** Why the next page did not come, and only that: the way to try again is at the end of the list. */
    stuck: current ? s.stuck : null,
    more: () => void more(),
    reload,
    patch,
  };
}
