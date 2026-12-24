"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { cyphersNamed, DEFAULT_SET } from "@/lib/cyphers/engine";
import { DESK_SHELVES, STORY_SHELVES, type Chart, type ChartItem, type Shelf } from "@/lib/news/charts";
import type { Desk } from "@/lib/news/headlines";
import { NOTABLE } from "@/lib/news/notable";
import { openInCalculator } from "@/lib/calculator";
import { useEnabledCyphers } from "@/components/decode/shared";
import { When } from "@/components/community/ui";
import { initials } from "./Readout";
import n from "./news.module.css";

/** A desk's rows, each read once on arrival: a row is null while it loads, an empty list when its chart did not answer. */
export function useCharts(desk: Desk | undefined): Partial<Record<Shelf, ChartItem[]>> {
  const [rows, setRows] = useState<{ desk: Desk; got: Partial<Record<Shelf, ChartItem[]>> } | null>(null);
  useEffect(() => {
    if (!desk) return;
    let alive = true;
    for (const shelf of DESK_SHELVES[desk]) {
      fetch(`/api/charts?shelf=${shelf}`, { headers: { accept: "application/json" } })
        .then((res) => (res.ok ? (res.json() as Promise<Chart>) : null))
        .catch(() => null)
        .then((c) => {
          if (alive) setRows((r) => ({ desk, got: { ...(r?.desk === desk ? r.got : {}), [shelf]: c?.items ?? [] } }));
        });
    }
    return () => {
      alive = false;
    };
  }, [desk]);
  return desk && rows?.desk === desk ? rows.got : {};
}

const SHAPE: Record<Shelf, "poster" | "square" | "wide"> = { trailers: "wide", movies: "poster", actors: "wide", videos: "wide", music: "square", musicians: "wide", tv: "poster", streamers: "wide", games: "wide" };
const HEAD: Record<Shelf, { title: string; from: string; href?: string }> = {
  trailers: { title: "Coming soon", from: "The newest trailers · Rotten Tomatoes Trailers on YouTube", href: "https://www.youtube.com/channel/UCi8e0iOVk1fEOogdfu4YgfA" },
  movies: { title: "Trending movies", from: "iTunes top movies, US" },
  actors: { title: "Actor news", from: "The Hollywood Reporter, Deadline, Just Jared" },
  videos: { title: "New music videos", from: "iTunes top music videos, US" },
  music: { title: "Trending songs", from: "iTunes top songs, US" },
  musicians: { title: "Musician news", from: "Billboard, NME" },
  tv: { title: "Trending TV", from: "On today and tomorrow · TV data from TVmaze", href: "https://www.tvmaze.com/" },
  streamers: { title: "Streamers", from: "Twitch, YouTube, Kick and TikTok news from Dexerto" },
  games: { title: "Trending games", from: "Steam: fastest climbers, top sellers, new releases" },
};

/**
 * One of a desk's rows as a swipeable, screen-wide row of cards (Movies,
 * Music; TV, Streamers and Games on Media): what is new and trending now,
 * each with its picture, its place, its value in the cyphers that are on (a
 * notable number lit), a press away from the calculator, and a link out.
 * `spot` is a title picked in the trending strip: the row that holds it
 * slides to it and it glows.
 */
export function ChartReel({ shelf, items, spot }: { shelf: Shelf; items: ChartItem[] | null; spot: { title: string; at: number } | null }) {
  const base = useEnabledCyphers();
  const cyphers = useMemo(() => (base.cyphers.length ? base.cyphers : cyphersNamed(DEFAULT_SET)).slice(0, 2), [base.cyphers]);
  const track = useRef<HTMLOListElement>(null);
  const [lit, setLit] = useState<string | null>(null);

  // a title picked in the trending strip: slide to its card and light it a moment
  useEffect(() => {
    if (!spot) return;
    const card = track.current?.querySelector<HTMLElement>(`[data-title="${CSS.escape(spot.title)}"]`);
    if (!card || !track.current) return;
    track.current.closest("section")?.scrollIntoView({ block: "nearest", behavior: "smooth" });
    track.current.scrollTo({ left: card.offsetLeft - track.current.offsetLeft - 8, behavior: "smooth" });
    const on = setTimeout(() => setLit(spot.title), 0);
    const off = setTimeout(() => setLit(null), 1800);
    return () => {
      clearTimeout(on);
      clearTimeout(off);
    };
  }, [spot]);

  const step = (dir: 1 | -1) => {
    const t = track.current;
    if (t) t.scrollBy({ left: dir * t.clientWidth * 0.8, behavior: "smooth" });
  };
  const head = HEAD[shelf];
  const story = STORY_SHELVES.includes(shelf);

  return (
    <section aria-label={head.title} className={n.chart}>
      <div className={n.chartHead}>
        <h2 className={n.chartTitle}>{head.title}</h2>
        <small className={n.chartFrom}>
          {head.href ? (
            <a href={head.href} target="_blank" rel="noopener noreferrer" className="text-inherit">
              {head.from}
            </a>
          ) : (
            head.from
          )}
        </small>
        <span className={n.chartArrows}>
          <button type="button" aria-label="Back" onClick={() => step(-1)} className={n.reelArrow}>
            ‹
          </button>
          <button type="button" aria-label="More" onClick={() => step(1)} className={n.reelArrow}>
            ›
          </button>
        </span>
      </div>
      {items === null ? (
        <div aria-hidden="true" className={n.chartGhost} />
      ) : items.length === 0 ? (
        <p className="m-0 text-small text-ink-3">The chart did not answer just now. The stories are below.</p>
      ) : (
        <ol ref={track} data-shape={SHAPE[shelf]} data-story={story ? "" : undefined} className={n.chartTrack}>
          {items.map((x) => {
            const vals = cyphers.map((c) => ({ c, v: c.value(x.title, base.mode) }));
            return (
              <li key={x.id} data-title={x.title} data-lit={lit === x.title ? "" : undefined} className={n.chartCard}>
                <div className={n.chartArt}>
                  {x.art ? (
                    // eslint-disable-next-line @next/next/no-img-element -- the charts' own pictures, any host
                    <img src={x.art} alt="" loading="lazy" decoding="async" referrerPolicy="no-referrer" />
                  ) : (
                    <span aria-hidden="true">{x.title.slice(0, 1)}</span>
                  )}
                  {story ? x.by && <em className={n.chartTag}>{x.by}</em> : <b className={n.chartRank}>{x.rank}</b>}
                  {x.isNew && <em className={n.chartNew}>New</em>}
                </div>
                <div className={n.chartBody}>
                  <h3 className={n.chartName}>{x.title}</h3>
                  {story ? (
                    <p className={n.chartMeta}>
                      <When iso={x.at} />
                    </p>
                  ) : (
                    <p className={n.chartMeta}>{[x.by, x.kind, x.released ? new Date(x.released).getFullYear() : null].filter(Boolean).join(" · ")}</p>
                  )}
                  <p className={n.chartVals}>
                    {vals.map(({ c, v }) => (
                      <span key={c.name} data-hot={NOTABLE.has(v) ? "" : undefined} title={NOTABLE.has(v) ? `${v} in ${c.name}: ${NOTABLE.get(v)}` : `${c.name}`}>
                        {v}
                        <small>{initials(c.name)}</small>
                      </span>
                    ))}
                  </p>
                  <div className={n.chartActions}>
                    <button type="button" onClick={() => openInCalculator(x.title)} className={n.chartDecode}>
                      ◆ Decode
                    </button>
                    <a href={x.href} target="_blank" rel="noopener noreferrer" className={n.chartOut} aria-label={`${x.title} (opens a new tab)`}>
                      ↗
                    </a>
                  </div>
                </div>
              </li>
            );
          })}
        </ol>
      )}
    </section>
  );
}
