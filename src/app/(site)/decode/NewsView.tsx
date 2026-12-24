"use client";

import Link from "next/link";
import { useEffect, useState, type CSSProperties, type PointerEvent, type ReactNode } from "react";
import { DESKS, TOPICS, topicLight, type Desk, type Topic } from "@/lib/news/headlines";
import { HeadlineDecoder } from "@/components/community/HeadlineDecoder";
import { ChartReel, useCharts } from "@/components/news/ChartReel";
import { DESK_SHELVES, STORY_SHELVES } from "@/lib/news/charts";
import { NotesFeed } from "@/components/news/NotesFeed";
import { notes as notesApi } from "@/lib/news/notes";
import { OnNow } from "@/components/news/OnNow";
import { Scry } from "@/components/news/Scry";
import { TopicRail } from "@/components/news/TopicRail";
import n from "@/components/news/news.module.css";
import { useSession } from "@/components/session-store";

const icon = (d: ReactNode) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
    {d}
  </svg>
);
const WIRE_ICON: Record<string, ReactNode> = {
  news: icon(
    <>
      <path d="M4 5h13v14H6a2 2 0 0 1-2-2V5z" />
      <path d="M17 9h3v8a2 2 0 0 1-2 2M8 9h5M8 13h5M8 16h3" />
    </>,
  ),
  movies: icon(
    <>
      <rect x="3" y="8" width="18" height="12" rx="2" />
      <path d="M3 8l3-4 4 3 4-3 4 3 3-1" />
    </>,
  ),
  music: icon(
    <>
      <path d="M9 18V6l11-2v12" />
      <circle cx="6.5" cy="18" r="2.5" />
      <circle cx="17.5" cy="16" r="2.5" />
    </>,
  ),
  media: icon(
    <>
      <rect x="3" y="5" width="18" height="13" rx="2.5" />
      <path d="M10 9l5 2.5-5 2.5z" />
    </>,
  ),
};
/** The Decoder's wires, side by side at the top of each: News and the desks, each a lit card in its own light. */
const WIRES = [{ key: "news", label: "News", href: "/decode", light: TOPICS[0].light }, ...DESKS.map((d) => ({ key: d.key, label: d.label, href: `/${d.key}`, light: d.light }))];

/** The pointer's place on a card, for its glow. */
function follow(e: PointerEvent<HTMLElement>) {
  const r = e.currentTarget.getBoundingClientRect();
  e.currentTarget.style.setProperty("--mx", `${e.clientX - r.left}px`);
  e.currentTarget.style.setProperty("--my", `${e.clientY - r.top}px`);
}

/**
 * News, and the desks that share its layout (Movies, Music, Games): the
 * day's headlines, read through the cyphers. A desk leads with what is
 * trending on its chart (new movies, songs, games) as a row of cards, and
 * its trending strip runs the chart, with the desk's headlines folded shut
 * under them (charts instead of headlines); News leads with its top
 * five stories.
 * The bot reads the outlets' feeds for the topic picked (News has topics,
 * All being the front pages; a desk is its own set of feeds); every headline and every name in it is
 * valued in the cyphers that are on, and whatever lands on a notable
 * number or on a loaded phrase lights up (HeadlineDecoder). The top five
 * swipe. The search filters the headlines: words, or a number. Press the
 * words of a headline for their number, and from there the calculator,
 * Legion, or a note on the story. Notes (the pill by the search) is every
 * note on every story, newest first, open to everyone, and Mine, a
 * member's own, kept after the story has gone. Open to everyone; publishing
 * and leaving notes are for members. Each topic and desk has its own light (lib/news/headlines.ts),
 * and the page is drawn in the one that is on.
 */
export function NewsView({ desk }: { desk?: Desk }) {
  const { userId } = useSession();
  const [chosen, setTopic] = useState<Topic>("all");
  const topic: Topic = desk ?? chosen;
  const [typed, setTyped] = useState("");
  const [q, setQ] = useState("");
  // the notes feed in place of the headlines, and how many notes there are (null until known, or when notes are not there)
  const [reading, setReading] = useState(false);
  // the notes' own search, kept apart from the headlines' so each is as it was left
  const [noteQ, setNoteQ] = useState("");
  const [noteTotal, setNoteTotal] = useState<number | null>(null);
  const rows = useCharts(desk);
  // the trending strip runs the rows' titles (not the streamer stories: they are headlines)
  const chartNames = desk ? DESK_SHELVES[desk].filter((s) => !STORY_SHELVES.includes(s)).flatMap((s) => (rows[s] ?? []).map((x) => x.title)) : [];
  const [spot, setSpot] = useState<{ title: string; at: number } | null>(null);
  const here = desk ?? "news";
  const title = WIRES.find((w) => w.key === here)?.label ?? "News";

  // the search runs a beat after the last keystroke
  useEffect(() => {
    const t = setTimeout(() => setQ(typed.trim()), 250);
    return () => clearTimeout(t);
  }, [typed]);

  useEffect(() => {
    let alive = true;
    notesApi
      .total()
      .then((n) => alive && setNoteTotal(n))
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [reading]);

  const wide = !!desk && !reading;
  const charts = wide && (
        <div className={n.chartBand}>
          {DESK_SHELVES[desk].map((s) => (
            <ChartReel key={s} shelf={s} items={rows[s] ?? null} spot={spot} />
          ))}
        </div>
      );
  // the page is drawn in the light of the topic or desk that is on (news.module.css reads --cyphers-primary)
  const lit = { "--cyphers-primary": topicLight(topic) } as CSSProperties;
  return (
    <div className="flex flex-col gap-5">
    <div className={n.news} style={lit}>
      <nav aria-label="Decoder wires" className={n.wires}>
        {WIRES.map((w) => (
          <Link
            key={w.key}
            href={w.href as never}
            aria-current={w.key === here ? "page" : undefined}
            onPointerMove={follow}
            style={{ "--light": w.light } as CSSProperties}
            className={n.wireCard}
          >
            <span aria-hidden="true" className={n.wireIcon}>
              {WIRE_ICON[w.key]}
            </span>
            <span className={n.wireName}>{w.label}</span>
          </Link>
        ))}
      </nav>
      {/* the title, the search in the middle (the headlines, or the notes when they are open) and Notes to its right */}
      <header className={n.masthead}>
        <div className={n.mast}>
          <span aria-hidden="true" className={n.halo} />
          <h1 className={n.wordmark}>{reading ? "Notes" : title}</h1>
        </div>
        <div className={n.mastSide}>
          {reading ? (
            <Scry value={noteQ} onChange={setNoteQ} placeholder="Search the notes: words, a name or a number" label="Search the notes" />
          ) : (
            <Scry value={typed} onChange={setTyped} placeholder="Search the headlines, or a number like 666" label="Search the headlines" />
          )}
        </div>
        <button
          type="button"
          aria-pressed={reading}
          onClick={() => setReading((r) => !r)}
          className={n.notesPill}
          title={reading ? "Back to the headlines" : "What members decoded in the headlines, all together"}
        >
          {reading ? (
            <>
              <b aria-hidden="true">←</b> Headlines
            </>
          ) : (
            <>
              <b aria-hidden="true">💬</b> Notes
              {noteTotal ? <i>{noteTotal.toLocaleString("en-GB")}</i> : null}
            </>
          )}
        </button>
      </header>
    </div>
    <div className={n.news} style={lit}>
      {reading ? (
        <NotesFeed userId={userId} q={noteQ} />
      ) : (
        <>
          {!desk && <TopicRail value={topic} onChange={setTopic} />}
          {topic === "pop-culture" && (
            <p className="m-0 -mt-2 text-sm text-ink-2">Movies, music, games and creators in one feed.</p>
          )}
          {/* a fresh decoder per topic: its picks, open notes and database checks start over with the new wire */}
          <HeadlineDecoder
            key={topic}
            q={q}
            topic={topic}
            userId={userId}
            names={desk !== "movies" && chartNames.length ? chartNames : undefined}
            onName={(title) => setSpot({ title, at: Date.now() })}
            aside={userId ? <OnNow userId={userId} /> : undefined}
          />
        </>
      )}
    </div>
    {charts}
    </div>
  );
}
