"use client";

import { useCallback, useEffect, useRef, useState, type CSSProperties } from "react";
import { CYPHER_BY_NAME } from "@/lib/cyphers/engine";
import { openInCalculator } from "@/lib/calculator";
import { AlmanacLink } from "@/components/almanac/AlmanacLink";
import { likesFor, sampleFinds, setLike, type DatabaseFind, type DbLikes } from "./database";
import { SavePhrase } from "@/components/community/SavePhrase";
import { SendToSync, ShareFind } from "@/components/community/ShareFind";
import { NumberEmblems } from "@/components/almanac/NumberEmblems";
import s from "@/components/community/chart.module.css";

/** One database phrase after every EVERY members' phrases. */
export const EVERY = 5;
/** Asked for at a time: at least a few, and at most what one answer of the server holds. */
const BATCH = 6;
const MOST = 24;

/**
 * Angel-number finds from the phrase database for Legion's New chart,
 * enough for the rows loaded so far: one after every EVERY members'
 * phrases. Fetched a batch at a time as the chart grows; the likes come
 * with each batch.
 */
export function useDatabaseRows(memberRows: number, userId: string) {
  const [finds, setFinds] = useState<DatabaseFind[]>([]);
  const [likes, setLikes] = useState<DbLikes | null>(new Map());
  const [note, setNote] = useState<string | null>(null);
  const loading = useRef(false);
  // a batch that fails or brings nothing new counts against the page; after three it stops asking
  const misses = useRef(0);
  const want = Math.floor(memberRows / EVERY);

  useEffect(() => {
    if (want <= finds.length || loading.current || misses.current >= 3) return;
    loading.current = true;
    sampleFinds(Math.min(MOST, Math.max(BATCH, want - finds.length)))
      .then(async (got) => {
        const fresh = got.filter((f) => !finds.some((x) => x.phrase === f.phrase));
        if (fresh.length === 0) {
          misses.current += 1;
          return;
        }
        const counts = await likesFor(fresh.map((f) => f.phrase));
        setLikes((m) => (counts === null || m === null ? null : new Map([...m, ...counts])));
        setFinds((fs) => [...fs, ...fresh]);
      })
      .catch(() => {
        misses.current += 1;
      })
      .finally(() => {
        loading.current = false;
      });
  }, [want, finds]);

  const like = useCallback(
    async (phrase: string) => {
      if (likes === null) return;
      const cur = likes.get(phrase) ?? { likes: 0, mine: false };
      const on = !cur.mine;
      const bump = (m: DbLikes | null, d: boolean) => {
        if (m === null) return m;
        const c = m.get(phrase) ?? { likes: 0, mine: false };
        return new Map(m).set(phrase, { likes: Math.max(0, c.likes + (d ? 1 : -1)), mine: d });
      };
      setLikes((m) => bump(m, on));
      try {
        await setLike(phrase, userId, on);
        setNote(null);
      } catch (e) {
        setLikes((m) => bump(m, !on));
        setNote((e as Error).message);
      }
    },
    [likes, userId],
  );

  return { finds, likes, like, note };
}

/**
 * A phrase from the database in the chart: no rank, no name, no time, its
 * angel number on an outlined tile in the cypher that makes it, and set
 * apart by its own look. The words put it in the calculator, the number
 * opens the Index, the heart likes it, Save puts it in your saved history
 * (the calculator's history table, kept on your account) and takes it out
 * again, and it can be sent to Sync as a card, nobody's name being on it.
 */
export function DatabaseRow({ find, likes, onLike }: { find: DatabaseFind; likes: { likes: number; mine: boolean } | null; onLike: () => void }) {
  const { phrase, value } = find;
  const [sending, setSending] = useState(false);
  const cypher = CYPHER_BY_NAME.get(find.cipher) ?? null;
  const digits = String(value).length;
  const tint = cypher?.colour ? ({ "--c": cypher.colour } as CSSProperties) : undefined;

  return (
    <li className={`${s.row} ${s.dbRow}`} style={tint}>
      <span className={s.rank} aria-hidden="true">
        ◇
      </span>
      <span className={`${s.tile} ${s.dbTile} ${digits >= 5 ? s.tileXs : digits === 4 ? s.tileSm : ""}`} style={tint} title={find.cipher}>
        <AlmanacLink value={value} cipher={find.cipher} className="text-inherit">
          {value}
        </AlmanacLink>
      </span>
      <span className={s.body}>
        <button type="button" onClick={() => openInCalculator(phrase)} title="Put this phrase in the calculator" className={`${s.phrase} ${s.dbPhrase}`}>
          {phrase}
        </button>
        <span className={s.sub}>
          <span style={{ color: cypher?.colour }}>{find.cipher}</span>
          <span className={s.dot}>·</span>
          <span className={s.dbTag}>Angel number from the database</span>
        </span>
      </span>
      <NumberEmblems value={value} phrase={phrase} className={s.rowMarks} />
      <span className={s.side}>
        <SavePhrase phrase={phrase} by="Phrase database" compact />
        <SendToSync phrase={phrase} onPress={() => setSending(true)} />
        {likes && (
          <button type="button" onClick={onLike} aria-pressed={likes.mine} title={likes.mine ? "Take back your like" : "Like it"} className={`${s.cardReact} ${likes.mine ? s.cardReactOn : ""}`}>
            <span aria-hidden="true">♥</span>
            <span className={s.mono}>{likes.likes}</span>
          </button>
        )}
      </span>
      {sending && <ShareFind find={{ id: null, phrase, cipher: find.cipher, value }} onClose={() => setSending(false)} />}
    </li>
  );
}
