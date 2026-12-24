"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState, useSyncExternalStore, type CSSProperties } from "react";
import { CYPHER_BY_NAME } from "@/lib/cyphers/engine";
import { phrases as api, tagsFor, talliesFor } from "@/lib/community/api";
import { emptyTally, REACTION_BY_KEY, type CypherTagRow, type PhraseRow, type Reaction, type ReactionTally, type TrendingRow } from "@/lib/community/types";
import { openInCalculator } from "@/lib/calculator";
import { AlmanacLink } from "@/components/almanac/AlmanacLink";
import { bumpCounts, When } from "@/components/community/ui";
import { Avatar } from "@/components/ui";
import { SavePhrase } from "@/components/community/SavePhrase";
import { SendToSync, ShareFind, type SharedFind } from "@/components/community/ShareFind";
import { NumberEmblems } from "@/components/almanac/NumberEmblems";
import s from "@/components/community/chart.module.css";

/** How long each strip holds before it dissolves into the next, and how long the dissolve takes. */
const HOLD_MS = 7000;
const FADE_MS = 450;
const SIZE = 8;

/** A card: the phrase, its value and any further cyphers, who published it, when (Just in only) and every reaction's count with which ones you gave. */
type Card = { id: string; phrase: string; value: number | null; cipher: string | null; tags?: CypherTagRow[]; userId: string; name: string; avatar?: string | null; when?: string | null; tally: ReactionTally };

function fromRow(r: PhraseRow, when = false): Card {
  return { id: r.submission_id, phrase: r.phrase, value: r.value, cipher: r.cipher, tags: r.tags, userId: r.user_id, name: r.contributor_name ?? "", avatar: r.contributor_avatar, when: when ? (r.created_at ?? r.published_at) : null, tally: emptyTally() };
}

/** Every card's counts and the viewer's own reactions, in one call, so the pill on each card toggles the right way. */
async function withTallies(cards: Card[]): Promise<Card[]> {
  const by = await talliesFor(cards.map((c) => c.id)).catch(() => null);
  return by ? cards.map((c) => ({ ...c, tally: by.get(c.id) ?? c.tally })) : cards;
}

/** The further cyphers of cards that come without them (Hot right now's rows do), for the societies' marks. */
async function withTags(cards: Card[]): Promise<Card[]> {
  const tags = await tagsFor(cards.map((c) => c.id));
  return cards.map((c) => ({ ...c, tags: tags.get(c.id) }));
}

/**
 * The strips the picture moves through, in order. Hot right now is the most
 * reactions of all time; the rest are what is happening now: the newest
 * phrases, then the latest laughs, hearts, CCRU backing and fires.
 */
/** "top": the card's own leading reaction (Hot right now ranks by every kind together). */
const FEEDS: { key: string; title: string; sub: string; badge: string; kind: Reaction | "top"; load: () => Promise<Card[]> }[] = [
  {
    key: "hot",
    title: "Hot right now",
    sub: "most reactions",
    badge: "Top",
    kind: "top",
    load: () =>
      api
        .trending(SIZE)
        .then((rows: TrendingRow[]) => rows.map((r) => ({ id: r.submission_id, phrase: r.phrase, value: r.value, cipher: r.cipher, userId: r.user_id, name: r.contributor_name, avatar: r.contributor_avatar, tally: emptyTally() })))
        .then((cards) => Promise.all([withTallies(cards), withTags(cards)]))
        .then(([cards, tagged]) => cards.map((c, i) => ({ ...c, tags: tagged[i].tags }))),
  },
  { key: "new", title: "Just in", sub: "newest right now", badge: "New", kind: "heart", load: () => api.newest(null, SIZE).then((p) => withTallies(p.rows.map((r) => fromRow(r, true)))) },
  { key: "funny", badge: "Top", title: "Funniest", sub: "latest laughs", kind: "laugh", load: () => api.byReaction("laugh", "recent", null, SIZE).then((p) => withTallies(p.rows.map((r) => fromRow(r)))) },
  { key: "loved", badge: "Top", title: "Most loved", sub: "latest hearts", kind: "heart", load: () => api.byReaction("heart", "recent", null, SIZE).then((p) => withTallies(p.rows.map((r) => fromRow(r)))) },
  { key: "ccru", badge: "Top", title: "CCRU picks", sub: "backed by the CCRU fans", kind: "ccru", load: () => api.byReaction("ccru", "recent", null, SIZE).then((p) => withTallies(p.rows.map((r) => fromRow(r)))) },
  { key: "trending", badge: "Top", title: "Trending", sub: "catching fire", kind: "like", load: () => api.byReaction("like", "recent", null, SIZE).then((p) => withTallies(p.rows.map((r) => fromRow(r)))) },
];

const REDUCE = "(prefers-reduced-motion: reduce)";
function useReducedMotion(): boolean {
  return useSyncExternalStore(
    (cb) => {
      const m = window.matchMedia(REDUCE);
      m.addEventListener("change", cb);
      return () => m.removeEventListener("change", cb);
    },
    () => window.matchMedia(REDUCE).matches,
    () => false,
  );
}

/**
 * The strip above New, a moving picture: it holds one set of phrases, then
 * dissolves into the next (Hot right now, Just in, Funniest, Most loved,
 * CCRU picks, Trending) and round again. Pointing at it or tabbing into it
 * holds the picture still; the dots pick a set; the pause button stops it.
 * With reduced motion it never moves on by itself. A set with nothing in it
 * is skipped. Each card does what is pressed on it: the words put the
 * phrase in the calculator, the number opens it in the Index, a society's
 * emblem beside the number opens its card, the box sends the find to Sync
 * (the picture holds while that is open), and the reaction pill gives (or
 * takes back) that set's reaction.
 */
export function HotStrip({ userId, preview = false }: { userId: string; preview?: boolean }) {
  const [cache, setCache] = useState<Record<string, Card[] | undefined>>(() => {
    if (!preview) return {};
    const cipher = CYPHER_BY_NAME.get("Ordinal")!;
    return { hot: ["Digital Gnosis", "Cybernetic Diagrams", "Numerical Encoding", "The Method Of Mu"].map(phrase => ({
      id: phrase, phrase, value: cipher.value(phrase), cipher: cipher.name, userId: "preview", name: "Cyphers", tally: emptyTally(),
    })) };
  });
  const [at, setAt] = useState(0);
  const [leaving, setLeaving] = useState(false);
  const [hover, setHover] = useState(false);
  const [stopped, setStopped] = useState(false);
  const reduce = useReducedMotion();
  const strip = useRef<HTMLUListElement>(null);
  const asked = useRef(new Set<string>());
  const [note, setNote] = useState<string | null>(null);
  const [sending, setSending] = useState<SharedFind | null>(null);

  // the same phrase can be in several sets: a reaction changes it in all of them
  const patchCard = useCallback((id: string, fn: (t: ReactionTally) => ReactionTally) => {
    setCache((c) => {
      const next: Record<string, Card[] | undefined> = {};
      for (const [k, cards] of Object.entries(c)) next[k] = cards?.map((x) => (x.id === id ? { ...x, tally: fn(x.tally) } : x));
      return next;
    });
  }, []);
  const react = async (card: Card, kind: Reaction) => {
    const on = !card.tally.mine[kind];
    patchCard(card.id, (t) => bumpCounts(t, kind, on));
    try {
      await api.react(card.id, userId, kind, on);
      setNote(null);
    } catch (e) {
      patchCard(card.id, (t) => bumpCounts(t, kind, !on));
      setNote((e as Error).message);
    }
  };

  const load = useCallback((k: number, force = false) => {
    if (preview) return;
    const f = FEEDS[k];
    if (!force && asked.current.has(f.key)) return;
    asked.current.add(f.key);
    f.load()
      .then((cards) => setCache((c) => ({ ...c, [f.key]: cards })))
      .catch(() => setCache((c) => ({ ...c, [f.key]: [] })));
  }, [preview]);

  // a phrase just published: Just in again
  useEffect(() => {
    const k = FEEDS.findIndex((f) => f.key === "new");
    const fresh = () => load(k, true);
    window.addEventListener("cyphers:published", fresh);
    return () => window.removeEventListener("cyphers:published", fresh);
  }, [load]);

  const show = useCallback((next: number) => {
    setLeaving(true);
    setTimeout(() => {
      setAt(next);
      setLeaving(false);
      strip.current?.scrollTo({ left: 0 });
    }, FADE_MS);
  }, []);

  // the next set that has phrases (or is still loading), after `from`
  const nextAfter = useCallback(
    (from: number) => {
      for (let step = 1; step <= FEEDS.length; step++) {
        const j = (from + step) % FEEDS.length;
        const rows = cache[FEEDS[j].key];
        if (rows === undefined || rows.length > 0) return j;
      }
      return from;
    },
    [cache],
  );

  // a set that turned out empty is passed over: the one after it shows
  const view = cache[FEEDS[at].key]?.length === 0 ? nextAfter(at) : at;
  const rows = cache[FEEDS[view].key];

  // the set on show and the one after it, ahead of time
  useEffect(() => {
    load(at);
    load(view);
    load((view + 1) % FEEDS.length);
  }, [at, view, load]);

  const still = preview || hover || stopped || reduce || sending !== null;
  useEffect(() => {
    if (still) return;
    const t = setTimeout(() => {
      if (document.visibilityState === "hidden") return;
      const j = nextAfter(view);
      if (j !== view) show(j);
    }, HOLD_MS);
    return () => clearTimeout(t);
  }, [view, still, nextAfter, show]);

  // the pill's reaction: the set's own, or on Hot right now the card's biggest
  const kindFor = (c: Card): Reaction => {
    const k = FEEDS[view].kind;
    if (k !== "top") return k;
    let best: Reaction = "heart";
    for (const x of REACTION_BY_KEY.keys()) if (c.tally[x] > c.tally[best]) best = x;
    return best;
  };

  if (rows === undefined && Object.keys(cache).length === 0) return null;
  if (FEEDS.every((f) => cache[f.key]?.length === 0)) return null;
  const feed = FEEDS[view];

  return (
    <section
      className="flex flex-col gap-2"
      aria-roledescription="carousel"
      aria-label="Phrases right now"
      onPointerEnter={() => setHover(true)}
      onPointerLeave={() => setHover(false)}
      onFocus={() => setHover(true)}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setHover(false);
      }}
    >
      <div className="flex items-center gap-3 min-w-0">
        {/* a big title and a small caption beside it */}
        <p className={`${s.cycleTitle} ${leaving ? s.cycleOut : ""} m-0 min-w-0 flex-1 flex flex-wrap items-baseline gap-x-3 gap-y-1`} aria-live={still ? "polite" : "off"}>
          <span className={`display ${s.sectTitle}`}>{preview ? "From the database" : feed.title}</span>
          <span className="microcap text-ink-4">{preview ? "Ordinal" : feed.sub}</span>
        </p>
        <span className="flex items-center gap-[6px] flex-none" role="group" aria-label="Pick a set">
          {FEEDS.map((f, j) =>
            cache[f.key]?.length === 0 ? null : (
              <button key={f.key} type="button" onClick={() => j !== view && show(j)} aria-pressed={j === view} aria-label={`Show ${f.title}`} title={f.title} className={`${s.cycleDot} ${j === view ? s.cycleDotOn : ""}`}>
                {j === view && !still && <span key={`${view}`} className={s.cycleBar} style={{ animationDuration: `${HOLD_MS}ms` }} />}
              </button>
            ),
          )}
          <button type="button" onClick={() => setStopped((v) => !v)} aria-pressed={stopped} aria-label={stopped ? "Play the strip" : "Pause the strip"} title={stopped ? "Play" : "Pause"} className={`${s.tab} ${s.tabSm} ml-1`}>
            {stopped ? "▶" : "❚❚"}
          </button>
        </span>
      </div>
      <ul ref={strip} key={feed.key} className={`${s.strip} ${s.cycle} ${leaving ? s.cycleOut : ""}`}>
        {(rows ?? []).map((r, i) => {
          const colour = (r.cipher && CYPHER_BY_NAME.get(r.cipher)?.colour) || undefined;
          return (
            <li key={r.id} className={s.cycleIn} style={{ animationDelay: `${i * 70}ms` }}>
              <article className={`${s.card} ${s.cardSplit}`} style={colour ? ({ "--c": colour } as CSSProperties) : undefined}>
                <span className={s.cardTop}>
                  <span className={s.cardLead}>
                    {i === 0 ? <span className={s.badge}>{feed.badge}</span> : <span className={s.cardRank}>#{i + 1}</span>}
                    {r.when ? <When iso={r.when} /> : null}
                  </span>
                  <span className={s.cardNum}>
                    <NumberEmblems value={r.value} also={r.tags?.map((t) => t.value)} phrase={r.phrase} />
                    <b className={s.cardValue}>
                      <AlmanacLink value={r.value} cipher={r.cipher} className="text-inherit">
                        {r.value ?? ""}
                      </AlmanacLink>
                    </b>
                  </span>
                </span>
                <button type="button" onClick={() => openInCalculator(r.phrase)} title="Put this phrase in the calculator" className={`${s.cardPhrase} ${s.cardPhraseBtn}`}>
                  {r.phrase}
                </button>
                <span className={s.cardFoot}>
                  <span className={s.who}>
                    <Avatar src={r.avatar} name={r.name} size={16} />
                    {r.userId && r.name ? (
                      <Link href={`/members/${r.userId}` as never} prefetch={false} className="truncate text-inherit hover:text-primary hover:underline focus-visible:underline">
                        {r.name}
                      </Link>
                    ) : <span>{r.name}</span>}
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <SavePhrase phrase={r.phrase} by={r.name} mine={r.userId === userId} compact />
                    {!preview && <SendToSync phrase={r.phrase} onPress={() => setSending({ id: r.id, phrase: r.phrase, cipher: r.cipher, value: r.value, tags: r.tags, by: r.name, mine: r.userId === userId })} />}
                    <ReactPill card={r} kind={kindFor(r)} onPress={() => react(r, kindFor(r))} />
                  </span>
                </span>
              </article>
            </li>
          );
        })}
      </ul>
      {note && (
        <p role="status" className="m-0 text-tiny text-danger-text">
          {note}
        </p>
      )}
      {sending && <ShareFind find={sending} onClose={() => setSending(null)} />}
    </section>
  );
}

/** The set's reaction on a card: its count, lit when it is yours; pressing it gives or takes it back. The other counts are in its title. */
function ReactPill({ card, kind, onPress }: { card: Card; kind: Reaction; onPress: () => void }) {
  const meta = REACTION_BY_KEY.get(kind);
  const mine = !!card.tally.mine[kind];
  const all = [...REACTION_BY_KEY.values()]
    .filter((x) => card.tally[x.key] > 0)
    .map((x) => `${x.glyph} ${card.tally[x.key]}`)
    .join("  ");
  const label = `${mine ? "Take back your" : "Give it a"} ${meta?.label ?? kind}`;
  return (
    <button type="button" onClick={onPress} aria-pressed={mine} aria-label={`${label} (${card.tally[kind]})`} title={all ? `${label} · ${all}` : label} className={`${s.cardReact} ${mine ? s.cardReactOn : ""}`}>
      <span aria-hidden="true">{meta?.glyph ?? "♥"}</span>
      <span className={s.mono}>{card.tally[kind]}</span>
    </button>
  );
}
