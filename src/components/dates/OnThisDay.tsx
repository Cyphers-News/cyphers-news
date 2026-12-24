"use client";

import { useEffect, useState } from "react";
import type { Happening, OnThisDay as Day, Picture } from "@/lib/dates/on-this-day";
import { MONTHS } from "@/lib/dates/numerology";
import s from "./dates.module.css";

/**
 * On this day, from Wikipedia (board 04): the day's three biggest stories
 * (the most read, lib/dates/on-this-day.ts), each with a free picture from
 * Wikimedia Commons and its credit, and the other big ones in words under
 * them; nothing small. Read through the site's
 * own route (/api/dates/on-this-day), which keeps each day a day; kept here
 * too while the page is open, so stepping back and forth asks once.
 */

type Got = { key: string; day: Day | null };

const seen = new Map<string, Day | null>();

/** The day's history for the month and day: undefined while it loads, null when Wikipedia could not be read. */
export function useOnThisDay(month: number, day: number): { day: Day | null | undefined; retry: () => void } {
  const key = `${month}-${day}`;
  const [got, setGot] = useState<Got | null>(null);
  const [tries, setTries] = useState(0);
  const known = seen.has(key) ? seen.get(key) : got?.key === key ? got.day : undefined;

  useEffect(() => {
    if (seen.has(key)) return;
    let live = true;
    fetch(`/api/dates/on-this-day?m=${month}&d=${day}`)
      .then((r) => (r.ok ? (r.json() as Promise<Day>) : null))
      .catch(() => null)
      .then((d) => {
        if (d) seen.set(key, d);
        if (live) setGot({ key, day: d });
      });
    return () => {
      live = false;
    };
  }, [key, month, day, tries]);

  return {
    day: known,
    retry: () => {
      setGot(null);
      setTries((n) => n + 1);
    },
  };
}

const KIND: Record<Happening["kind"], string> = { selected: "Event", event: "Event", birth: "Born", death: "Died" };

/** The year as Wikipedia gives it: 835, or 44 BC. */
export function yearLabel(y: number): string {
  return y < 1 ? `${1 - y} BC` : String(y);
}

export function OnThisDay({ month, day, data, onRetry }: { month: number; day: number; data: Day | null | undefined; onRetry: () => void }) {
  return (
    <section aria-labelledby="otd-title" className="flex flex-col gap-3">
      <div className={s.otdHead}>
        <h3 id="otd-title" className="eyebrow m-0 flex items-center gap-[0.7em]">
          <span aria-hidden="true" className="text-primary">
            ◆
          </span>
          On this day · {day} {MONTHS[month - 1]} · the biggest stories
        </h3>
        <span className={s.otdNote}>Pictures from Wikimedia Commons · free licences only · credit on every image</span>
      </div>

      {data === undefined ? (
        <div className={s.otdCards} role="status" aria-label="Loading the day's history">
          {[0, 1, 2].map((i) => (
            <div key={i} className={`${s.otdCard} animate-pulse`}>
              <div className={s.otdPic} />
              <div className="h-[0.7em] w-[40%] rounded-full bg-raised" />
              <div className="h-[0.7em] w-[90%] rounded-full bg-raised" />
            </div>
          ))}
        </div>
      ) : data === null ? (
        <p className="m-0 text-small text-ink-3">
          Wikipedia could not be read just now.{" "}
          <button type="button" onClick={onRetry} className={s.wordsLink}>
            Try again
          </button>
        </p>
      ) : data.cards.length === 0 ? (
        <p className="m-0 text-small text-ink-3">Nothing big listed for this day.</p>
      ) : (
        <>
          <div className={s.otdCards}>
            {data.cards.map((h, i) => (
              <Card key={i} h={h} />
            ))}
          </div>
          {data.more.length > 0 && (
            <details className="group">
              <summary className="cursor-pointer text-small text-ink-3 hover:text-primary w-fit">More big stories from {day} {MONTHS[month - 1]}</summary>
              <ul className={`${s.otdMore} mt-2`}>
                {data.more.map((h, i) => (
                  <li key={i}>
                    <b>{yearLabel(h.year)}</b>
                    <span>{h.link ? <a href={h.link.url} target="_blank" rel="noopener noreferrer">{h.text}</a> : h.text}</span>
                  </li>
                ))}
              </ul>
            </details>
          )}
          <p className="m-0 text-tiny text-ink-4">
            From Wikipedia&apos;s On this day, under{" "}
            <a href="https://creativecommons.org/licenses/by-sa/4.0/" target="_blank" rel="noopener noreferrer">
              CC BY-SA 4.0
            </a>
            , the biggest by how many read them there. History, as Wikipedia&apos;s editors write it: the numbers on this page are ours, not theirs.
          </p>
        </>
      )}
    </section>
  );
}

function Card({ h }: { h: Happening }) {
  return (
    <figure className={s.otdCard}>
      <div className={s.otdPic}>
        {h.picture ? (
          // eslint-disable-next-line @next/next/no-img-element -- a Commons thumbnail, credited under it; next/image would re-host it
          <img src={h.picture.src} alt="" loading="lazy" decoding="async" crossOrigin="anonymous" referrerPolicy="no-referrer" />
        ) : (
          <span className={s.otdNoPic} aria-hidden="true">
            {yearLabel(h.year)}
          </span>
        )}
      </div>
      <span className={s.otdMeta}>
        <b>{yearLabel(h.year)}</b> · {KIND[h.kind]}
      </span>
      <figcaption className="flex flex-col gap-1.5">
        <p className={s.otdText}>{h.link ? <a href={h.link.url} target="_blank" rel="noopener noreferrer">{h.text}</a> : h.text}</p>
        {h.picture && <Credit p={h.picture} />}
      </figcaption>
    </figure>
  );
}

/** Photo: author · licence · Wikimedia Commons, each part linked to where it is set out. */
export function Credit({ p }: { p: Picture }) {
  return (
    <span className={s.credit}>
      Photo: {p.author} ·{" "}
      {p.licenceUrl ? (
        <a href={p.licenceUrl} target="_blank" rel="noopener noreferrer license">
          {p.licence}
        </a>
      ) : (
        p.licence
      )}{" "}
      ·{" "}
      <a href={p.page} target="_blank" rel="noopener noreferrer">
        Wikimedia Commons
      </a>
    </span>
  );
}
