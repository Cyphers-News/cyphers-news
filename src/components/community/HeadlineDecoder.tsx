"use client";

import { Fragment, useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode, type RefObject } from "react";
import { cyphersNamed, DEFAULT_SET, type Cypher } from "@/lib/cyphers/engine";
import { matchesIn, subsetContaining, type MatchRow } from "@/lib/cyphers/database";
import { CONSPIRACY_TERMS } from "@/lib/community/topics";
import { selectSlides } from "@/lib/news/reel";
import { fallbackPicture, type Headline, type Topic, type Wire } from "@/lib/news/headlines";
import { notes as notesApi, notesMissing } from "@/lib/news/notes";
import { extractTerms } from "@/lib/news/terms";
import { NOTABLE } from "@/lib/news/notable";
import { openInCalculator } from "@/lib/calculator";
import { useEnabledCyphers } from "@/components/decode/shared";
import { HeadlineNotes } from "@/components/news/HeadlineNotes";
import { initials, Readout } from "@/components/news/Readout";
import { Sigil } from "@/components/news/Sigil";
import { WordPick, type Decoded } from "@/components/news/WordPick";
import { Empty, Notice, When } from "./ui";
import n from "@/components/news/news.module.css";

/** A word of a headline, as written, and where it sits in the title. */
type Token = { text: string; start: number; end: number };
/** The words pressed in one headline, by their place in it. */
type Pick = { id: string; words: Set<number> };

/** Whether the notes table answered, once known: kept across topics, so a new wire shows no Notes buttons it then has to take back. */
let notesKnown: boolean | null = null;

/**
 * What the database said about one text: the loaded phrases sharing its
 * value (short ones, three words at most, from the few thousand that talk
 * conspiracy by the words in topics.ts, and in two cyphers at once where
 * two or more are on: one shared value with one of several thousand is no
 * find), then any phrase sharing it, most cyphers first, and how many of
 * those there are.
 */
type Coincidence = { loaded: MatchRow[] };

/** A value of the text that lands on a notable number, and in which cypher. */
type Ring = { n: number; cypher: Cypher; why: string };

const TERMS_SHOWN = 30;
/** The feed that stands, in the publication switcher, for the many small outlets it carries. */
const GOOGLE_NEWS = "Google News";
/** An outlet's picture is shown only at 1080p or more (1080 tall, or a full 1920 wide); a smaller one gives way to the sigil. */
const sharp = (img: HTMLImageElement) => img.naturalWidth >= 1900 || img.naturalHeight >= 1080;
const COINCIDENCES_SHOWN = 4;
const deskNames: Partial<Record<Topic, string>> = { movies: "movie", media: "media", music: "music" };

// Only a loaded publisher image qualifies for a slide. Let a slow host
// time out so it cannot hold up the other stories indefinitely.
function CheckPhoto({ url, done }: { url: string; done: (url: string, ok: boolean) => void }) {
  useEffect(() => {
    const img = new Image();
    img.referrerPolicy = "no-referrer";
    const timeout = window.setTimeout(() => finish(false), 6000);
    function cleanup() {
      window.clearTimeout(timeout);
      img.onload = img.onerror = null;
    }
    function finish(ok: boolean) {
      cleanup();
      done(url, ok);
    }
    img.onload = () => finish(sharp(img));
    img.onerror = () => finish(false);
    img.src = url;
    return cleanup;
  }, [url, done]);
  return null;
}

/*
 * Drawn pictures, for the headlines that come without one: a drawing for
 * the headline's lead name from /api/decode/image, when the host has a key
 * for an image API (see lib/news/pictures.ts). The first 404 means the
 * host has none, and a 401 that this visitor is no member; a 403 or 429
 * that this member may not ask (an account on hold, or the day's allowance
 * used): any of them, and nothing is asked again this visit. A name is
 * asked about once, and only
 * once its row has scrolled near the screen, so a visit costs the
 * pictures it looks at.
 */
let drawing: "unknown" | "on" | "off" = "unknown";
const drawn = new Map<string, Promise<string | null>>();
/** The first ask, which the others wait on until it has said whether the host draws at all. */
let first: Promise<unknown> | null = null;

function pictureOf(term: string, topic: Topic): Promise<string | null> {
  if (drawing === "off") return Promise.resolve(null);
  let p = drawn.get(term);
  if (!p) {
    const ask = () =>
      fetch(`/api/decode/image?term=${encodeURIComponent(term)}&topic=${encodeURIComponent(topic)}`, { headers: { accept: "application/json" } })
        .then(async (res) => {
          if (res.status === 404 || res.status === 401 || res.status === 403 || res.status === 429) {
            drawing = "off";
            return null;
          }
          if (!res.ok) return null;
          drawing = "on";
          return ((await res.json()) as { src?: string }).src ?? null;
        })
        .catch(() => null);
    p = drawing === "on" || !first ? ask() : first.then(() => (drawing === "off" ? null : ask()));
    first ??= p;
    drawn.set(term, p);
  }
  return p;
}

/** The drawn picture for a name, asked for once `wanted`; null until it comes, or for good when there is none. */
function useDrawn(term: string | null, wanted: boolean, topic: Topic): string | null {
  const [got, setGot] = useState<{ term: string; src: string } | null>(null);
  useEffect(() => {
    if (!term || !wanted) return;
    let alive = true;
    pictureOf(term, topic).then((src) => {
      if (alive && src) setGot({ term, src });
    });
    return () => {
      alive = false;
    };
  }, [term, wanted, topic]);
  return got && got.term === term ? got.src : null;
}

/** True once the element has come within a screen's height of view; stays true. */
function useNearScreen<T extends Element>(): [RefObject<T | null>, boolean] {
  const ref = useRef<T>(null);
  const [near, setNear] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el || near) return;
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) setNear(true);
      },
      { rootMargin: "100% 0px" },
    );
    io.observe(el);
    return () => io.disconnect();
  }, [near]);
  return [ref, near];
}

/**
 * News: the day's headlines, read by the bot. Each headline is
 * valued in every cypher that is on (the calculator's own set, as it was
 * left; the four base cyphers when none is), and so is every name in it.
 * Two things light a text up: a value on one of the notable numbers, and a
 * short loaded phrase (one of the few thousand in the database that talk
 * conspiracy) sharing its value in two cyphers at once. Any phrase sharing
 * a value is nothing, in a database this size, so those are listed small,
 * for the curious. The names the headlines keep coming back to are up top; pressing
 * one keeps only its headlines. The page's search filters here too:
 * words find headlines, a number finds the headlines carrying that value.
 *
 * Every word of a headline is a thing to press: the pressed words, in the
 * headline's order, are valued in every cypher (WordPick), from where they
 * go to the calculator, to Legion as the member's phrase, or into a note on
 * the story (HeadlineNotes; only while the notes table answers). The topic
 * picks the feeds; the page mounts a fresh decoder per topic, so nothing
 * here has to be reset.
 *
 * Drawn as a transmission (news.module.css): a live bar with the read and
 * the database check as a beam; the names as a constellation in a rail
 * beside the key to the cyphers; the bot's pick as the lead, the next two
 * under arches, the rest as numbered tracks, and the ones that land on
 * something lit. One primary action per context, the rest runes.
 */
export function HeadlineDecoder({
  q,
  topic,
  userId,
  names,
  onName,
  aside,
}: {
  q: string;
  topic: Topic;
  userId: string | null;
  /** What the trending strip runs instead of the names in the headlines: a desk's chart. */
  names?: string[];
  /** A name pressed in the strip, when the strip runs `names`. */
  onName?: (name: string) => void;
  /** Shown at the start of the wire bar's console (News: who is on Cyphers now). */
  aside?: ReactNode;
}) {
  const base = useEnabledCyphers();
  const cyphers = useMemo(() => (base.cyphers.length ? base.cyphers : cyphersNamed(DEFAULT_SET)), [base.cyphers]);
  const primary = cyphers[0];
  const mode = base.mode;

  const [wire, setWire] = useState<Wire | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(true);
  const [tick, setTick] = useState(0);
  const [picked, setPicked] = useState<string | null>(null);
  /** The publication the stories are narrowed to, or null for every one. */
  const [outlet, setOutlet] = useState<string | null>(null);
  const [pressOpen, setPressOpen] = useState(false);
  const pressId = useId();
  const pressBtn = useRef<HTMLButtonElement>(null);
  const board = useRef<HTMLDivElement>(null);
  /** The names ticker held still by its own button (it also stops under the pointer or the keyboard). */
  const [held, setHeld] = useState(false);
  const [coincidences, setCoincidences] = useState<Map<string, Coincidence>>(new Map());
  // the words pressed in one headline; which story's notes are open; the decoded words a note starts with
  const [pick, setPick] = useState<Pick | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const [draft, setDraft] = useState<Decoded | null>(null);
  // how many notes each story has; null until the notes table has answered, false when it is not there
  const [counts, setCounts] = useState<Map<string, number>>(new Map());
  const [notesOn, setNotesOn] = useState<boolean | null>(notesKnown);

  // the wires are read once on arrival and again on Refresh (tick)
  useEffect(() => {
    let alive = true;
    fetch(`/api/headlines?topic=${encodeURIComponent(topic)}`, { headers: { accept: "application/json" } })
      .then((res) => {
        if (!res.ok) throw new Error(`The wires did not answer (${res.status}).`);
        return res.json() as Promise<Wire>;
      })
      .then((w) => {
        if (alive) setWire(w);
      })
      .catch((e: Error) => {
        if (alive) setError(e.message);
      })
      .finally(() => {
        if (alive) setBusy(false);
      });
    return () => {
      alive = false;
    };
  }, [tick, topic]);
  const reload = () => {
    setBusy(true);
    setError(null);
    setTick((t) => t + 1);
  };

  const headlines = useMemo(() => wire?.headlines ?? [], [wire]);
  const { perTitle, terms } = useMemo(() => extractTerms(headlines.map((h) => h.title)), [headlines]);
  const tokensOf = useMemo(() => new Map(headlines.map((h) => [h.id, tokens(h.title)])), [headlines]);

  // how many notes each story has, asked once per wire; a host without the table shows no notes at all
  useEffect(() => {
    if (!headlines.length) return;
    let alive = true;
    notesApi
      .counts(headlines.map((h) => h.id))
      .then((m) => {
        notesKnown = true;
        if (!alive) return;
        setCounts(m);
        setNotesOn(true);
      })
      .catch((e: Error) => {
        if (!notesMissing(e.message)) return;
        notesKnown = false;
        if (alive) setNotesOn(false);
      });
    return () => {
      alive = false;
    };
  }, [headlines]);

  /** Press a word: in, or out again, of the pick on its headline; a word on another headline starts a new pick there. */
  const pressWord = useCallback((id: string, i: number) => {
    setPick((cur) => {
      const words = new Set(cur?.id === id ? cur.words : []);
      if (words.has(i)) words.delete(i);
      else words.add(i);
      return words.size ? { id, words } : null;
    });
  }, []);
  /** The pressed words as a phrase, in the headline's order, their outer punctuation dropped. */
  const pickPhrase = useMemo(() => {
    if (!pick) return "";
    const ts = tokensOf.get(pick.id) ?? [];
    return ts
      .filter((_, i) => pick.words.has(i))
      .map((t) => t.text.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, ""))
      .filter(Boolean)
      .join(" ");
  }, [pick, tokensOf]);
  const noteCount = useCallback((id: string, k: number) => {
    setCounts((m) => {
      if (m.get(id) === k) return m;
      const next = new Map(m);
      next.set(id, k);
      return next;
    });
  }, []);

  // every text in play, valued in every cypher: cheap, so all at once
  const values = useMemo(() => {
    const m = new Map<string, number[]>();
    for (const h of headlines) m.set(h.title, cyphers.map((c) => c.value(h.title, mode)));
    for (const t of terms) m.set(t.text, cyphers.map((c) => c.value(t.text, mode)));
    return m;
  }, [headlines, terms, cyphers, mode]);

  const ringsOf = useCallback(
    (text: string): Ring[] => (values.get(text) ?? []).flatMap((v, i) => (NOTABLE.has(v) ? [{ n: v, cypher: cyphers[i], why: NOTABLE.get(v)! }] : [])),
    [values, cyphers],
  );

  // the database, asked about every term and headline, a dozen at a time so the page stays live
  useEffect(() => {
    if (!headlines.length) return;
    let alive = true;
    const texts = [...terms.map((t) => t.text), ...headlines.map((h) => h.title)];
    const found = new Map<string, Coincidence>();
    (async () => {
      const loaded = await subsetContaining(CONSPIRACY_TERMS);
      const need = Math.min(2, cyphers.length);
      for (let i = 0; i < texts.length; i++) {
        const l = (await matchesIn(loaded, texts[i], cyphers, mode)).filter((m) => m.hits.length >= need && m.phrase.split(/\s+/).length <= 3);
        found.set(texts[i], { loaded: l });
        if (i % 12 === 11) {
          if (!alive) return;
          setCoincidences(new Map(found));
          await new Promise((done) => setTimeout(done, 0));
        }
      }
      if (alive) setCoincidences(new Map(found));
    })().catch((e: Error) => alive && setError(e.message));
    return () => {
      alive = false;
    };
  }, [headlines, terms, cyphers, mode]);

  /** The loaded phrases sharing the text's value, if the database has been asked yet. */
  const loadedOf = useCallback((text: string): MatchRow[] => coincidences.get(text)?.loaded ?? [], [coincidences]);
  const hot = useCallback((text: string) => ringsOf(text).length > 0 || loadedOf(text).length > 0, [ringsOf, loadedOf]);
  /** The name a headline's drawn picture is for: its first hot name, else its first name. */
  const leadTerm = useCallback((i: number): string | null => perTitle[i].find(hot) ?? perTitle[i][0] ?? null, [perTitle, hot]);
  /** Which words of each headline fall inside a hot name, for the marks. */
  const hotWords = useMemo(() => {
    const out = new Map<string, boolean[]>();
    headlines.forEach((h, i) => {
      const ranges = hotRanges(h.title, perTitle[i].filter(hot));
      out.set(h.id, (tokensOf.get(h.id) ?? []).map((t) => ranges.some(([a, b]) => t.start < b && t.end > a)));
    });
    return out;
  }, [headlines, perTitle, hot, tokensOf]);

  // the publications the switcher offers: each outlet the bot read, with its
  // count on the list; Google News stands for the small outlets it carries
  const publications = useMemo(() => {
    const named = new Set((wire?.sources ?? []).map((x) => x.name).filter((x) => x !== GOOGLE_NEWS));
    const of = (h: Headline) => (named.has(h.source) ? h.source : GOOGLE_NEWS);
    const count = new Map<string, number>();
    for (const h of headlines) count.set(of(h), (count.get(of(h)) ?? 0) + 1);
    const list = (wire?.sources ?? []).filter((x) => x.ok && count.get(x.name)).map((x) => ({ name: x.name, n: count.get(x.name) ?? 0 }));
    return { list, of };
  }, [wire, headlines]);

  // the publication board closes on Escape, on a press outside it, or once one is chosen
  useEffect(() => {
    if (!pressOpen) return;
    const key = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      setPressOpen(false);
      pressBtn.current?.focus();
    };
    const away = (e: PointerEvent) => {
      const t = e.target as Node;
      if (!board.current?.contains(t) && !pressBtn.current?.contains(t)) setPressOpen(false);
    };
    document.addEventListener("keydown", key);
    document.addEventListener("pointerdown", away);
    return () => {
      document.removeEventListener("keydown", key);
      document.removeEventListener("pointerdown", away);
    };
  }, [pressOpen]);
  const choose = (name: string | null) => {
    setOutlet(name);
    setPressOpen(false);
    pressBtn.current?.focus();
  };

  // the filter: a publication, a picked term, then the search
  const shown = useMemo(() => {
    let list = headlines.map((h, i) => ({ h, i }));
    if (outlet) list = list.filter(({ h }) => publications.of(h) === outlet);
    if (picked) list = list.filter(({ i }) => perTitle[i].includes(picked));
    const query = q.trim();
    if (/^\d+$/.test(query)) {
      const n = Number(query);
      list = list.filter(({ h }) => values.get(h.title)?.includes(n));
    } else if (query) {
      const words = query.toLowerCase().split(/\s+/).filter(Boolean);
      list = list.filter(({ h }) => {
        const t = h.title.toLowerCase();
        return words.every((w) => t.includes(w));
      });
    }
    return list;
  }, [headlines, perTitle, picked, q, values, outlet, publications]);

  // the bot's pick leads: the headline with the most going on, else the newest
  const ordered = useMemo(() => {
    const score = (h: Headline, i: number) => ringsOf(h.title).length * 2 + Math.min(3, loadedOf(h.title).length) * 2 + perTitle[i].filter(hot).length;
    const best = shown.reduce<{ at: number; score: number }>((acc, x, k) => {
      const sc = score(x.h, x.i);
      return sc > acc.score ? { at: k, score: sc } : acc;
    }, { at: 0, score: 0 });
    if (best.score === 0 || best.at === 0) return shown;
    return [shown[best.at], ...shown.filter((_, k) => k !== best.at)];
  }, [shown, ringsOf, loadedOf, perTitle, hot]);

  const topTerms = useMemo(() => {
    return [...terms]
      .sort((a, b) => b.n - a.n || Number(hot(b.text)) - Number(hot(a.text)) || a.text.localeCompare(b.text))
      .slice(0, TERMS_SHOWN);
  }, [terms, hot]);

  const asked = coincidences.size;
  const toAsk = terms.length + headlines.length;
  const checking = asked < toAsk;
  const pi = Math.max(0, cyphers.indexOf(primary));

  /** What the strip runs: the desk's chart when it has one, else the names in the headlines. */
  const run = useMemo(() => (names ? [...new Set(names)].map((text) => ({ text, n: 0 })) : topTerms), [names, topTerms]);
  /** The names, as the ticker runs them: twice over, the second copy out of reach, so the loop has no seam. */
  const nameRun = (copy: boolean) =>
    run.map((t) => {
      const v = values.get(t.text) ?? cyphers.map((c) => c.value(t.text, mode));
      const rings = ringsOf(t.text);
      const c = coincidences.get(t.text);
      const title = [
        cyphers.map((cy, i) => `${cy.name} ${v[i]}`).join(" · "),
        rings.length ? `Lands on ${rings.map((r) => `${r.n} (${r.why}) in ${r.cypher.name}`).join(", ")}.` : "",
        c?.loaded.length ? `Same value as ${c.loaded.slice(0, 3).map((r) => `“${r.phrase}” (${r.hits.map(initials).join(", ")})`).join(", ")}.` : "",
      ]
        .filter(Boolean)
        .join("\n");
      const on = !names && picked === t.text;
      return (
        <button
          key={t.text}
          type="button"
          aria-pressed={copy || names ? undefined : on}
          title={title}
          onClick={() => (names ? onName?.(t.text) : setPicked(on ? null : t.text))}
          className={`${n.zipName} ${hot(t.text) ? n.zipHot : ""} ${on ? n.zipOn : ""}`}
        >
          {t.text}
        </button>
      );
    });

  // the top five (fewer when the filter leaves fewer) swipe; the rest list underneath
  const [photos, setPhotos] = useState(() => new Map<string, boolean>());
  const remember = useCallback((url: string, ok: boolean) => {
    setPhotos(previous => new Map(previous).set(url, ok));
  }, []);
  const { reel, rest, pending } = selectSlides(ordered, photos);
  const desk = deskNames[topic];

  /** One story: its picture, outlet, pressable title, values, omens, word pick, echoes, actions and notes. */
  const story = (h: Headline, i: number, k: number, kind: "lead" | "sat" | "track", number: number) => {
              const picking = pick?.id === h.id;
              const notesOpen = open === h.id;
              const count = counts.get(h.id) ?? 0;
              const vals = values.get(h.title) ?? [];
              const rings = ringsOf(h.title);
              const charged = rings.length > 0 || loadedOf(h.title).length > 0;
              return (
                <li key={h.id} className={`${n.story} ${n[kind]} ${charged ? n.charged : ""}`} style={{ "--i": Math.min(k, 12) } as CSSProperties}>
                  {kind === "track" && (
                    <span aria-hidden="true" className={n.index}>
                      {String(number).padStart(2, "0")}
                    </span>
                  )}
                  <div className={n.media}>
                    {kind === "sat" && <Sigil value={vals[pi] ?? 0} className={n.mediaSigil} />}
                    {kind === "lead" && h.image ? (
                      // eslint-disable-next-line @next/next/no-img-element -- checked publisher image
                      <img src={h.image} className={n.thumb} alt="" referrerPolicy="no-referrer"
                        onError={() => remember(h.image!, false)}
                        onLoad={e => { if (!sharp(e.currentTarget)) remember(h.image!, false); }} />
                    ) : <Thumb h={h} term={leadTerm(i)} topic={topic} />}
                  </div>
                  <div className={n.body}>
                    <div className={n.sub}>
                      {kind === "lead" && <span className={n.flag}>{k === 0 ? (charged ? "◆ The bot’s pick" : "◆ Latest") : `◆ Top story ${k + 1}`}</span>}
                      <a href={h.link} target="_blank" rel="noopener noreferrer" title={`Read it at ${h.source}`}>
                        {h.source} ↗
                      </a>
                      <When iso={h.at} />
                    </div>
                    <Title tokens={tokensOf.get(h.id) ?? []} hot={hotWords.get(h.id) ?? []} on={picking && pick ? pick.words : null} onWord={(j) => pressWord(h.id, j)} />
                    <div className={n.reading}>
                      <Readout cyphers={cyphers} values={vals} big={kind === "lead"} />
                      {rings.length > 0 && (
                        <p className={n.omens}>
                          {rings.map((r) => (
                            <span key={`${r.cypher.name}${r.n}`} className={n.omen} style={{ "--c": r.cypher.colour } as CSSProperties} title={`${r.cypher.name}: ${r.why}`}>
                              <b>{r.n}</b> {r.why} <small>{initials(r.cypher.name)}</small>
                            </span>
                          ))}
                        </p>
                      )}
                    </div>
                    {picking && pickPhrase && (
                      <WordPick
                        phrase={pickPhrase}
                        cyphers={cyphers}
                        primary={primary}
                        mode={mode}
                        userId={userId}
                        canNote={notesOn === true}
                        onDecoded={(d) => {
                          setDraft(d);
                          setOpen(h.id);
                          setPick(null);
                        }}
                        onClose={() => setPick(null)}
                      />
                    )}
                    <Coincidences c={coincidences.get(h.title)} />
                    <div className={n.actions}>
                      {kind === "lead" && (
                        <button type="button" onClick={() => openInCalculator(h.title)} className={n.sigilBtn}>
                          <span aria-hidden="true">◆</span>
                          Open in calculator
                        </button>
                      )}
                      <span className={n.runes}>
                        {notesOn && (
                          <button
                            type="button"
                            aria-expanded={notesOpen}
                            onClick={() => {
                              setOpen(notesOpen ? null : h.id);
                              if (notesOpen) setDraft(null);
                            }}
                            className={`${n.rune} ${n.noteRune}`}
                            aria-label={`Notes on this story: ${count}`}
                            title={userId ? "What members decoded in this story; leave your own" : "What members decoded in this story"}
                          >
                            <b aria-hidden="true">💬</b>
                            {count > 0 ? <i>{count}</i> : null}
                            {count === 0 ? (userId ? "Leave a note" : "Notes") : count === 1 ? "Note" : "Notes"}
                          </button>
                        )}
                        {kind !== "lead" && (
                          <button type="button" onClick={() => openInCalculator(h.title)} className={n.rune}>
                            Calculator
                          </button>
                        )}
                      </span>
                    </div>
                  </div>
                  {notesOn && notesOpen && <HeadlineNotes h={h} userId={userId} draft={draft} onDraftUsed={() => setDraft(null)} onCount={(c) => noteCount(h.id, c)} />}
                </li>
              );
  };

  const remaining = <ol className={n.stories}>{rest.map(({ h, i }, k) => story(h, i, k, k < 2 && rest.length > 3 ? "sat" : "track", k + 1 + reel.length))}</ol>;

  const feed = (
    <div className={n.feed}>
      {picked && (
        <div className={n.pickedBar}>
          <PickedPicture term={picked} topic={topic} />
          <span>
            <b>{shown.length}</b> {shown.length === 1 ? "headline names" : "headlines name"} <span className={n.pickedName}>{picked}</span>
          </span>
          <button type="button" onClick={() => setPicked(null)} className={n.rune}>
            Show all
          </button>
        </div>
      )}

      {!wire && busy && <div aria-hidden="true" className={n.ghost} />}
      {wire && ordered.length === 0 && <Empty>{headlines.length ? "No headline matches." : "The wires are quiet: no feed answered."}</Empty>}

      {ordered.length > 0 && (
        <>
          {pending.map(url => <CheckPhoto key={url} url={url} done={remember} />)}
          {!reel.length && pending.length > 0 && <div aria-hidden="true" className={n.ghost} />}
          {/* the top stories as a swipeable reel of big slides; the rest as a list underneath */}
          {reel.length > 0 && (
            <Reel count={reel.length} order={reel[0].h.id}>
              {reel.map(({ h, i }, k) => story(h, i, k, "lead", k + 1))}
            </Reel>
          )}
          {rest.length > 0 && (desk && (reel.length || pending.length) && !q && !picked && !outlet ? (
            <details className="surface-card px-4 py-3">
              <summary className="cursor-pointer text-small text-ink-2">More {desk} headlines · {rest.length}</summary>
              {remaining}
            </details>
          ) : remaining)}
        </>
      )}
    </div>
  );

  return (
    <section className={n.deck}>
      <div className={n.wire} title={wire ? `The bot read ${headlines.length} headlines from ${publications.list.length} publications${checking ? ", checking the database" : ""}` : undefined} style={{ "--p": wire && checking ? asked / Math.max(1, toAsk) : 1 } as CSSProperties}>
        <span className={n.live} data-on={!!wire && !busy}>
          <i aria-hidden="true" />
          {wire && !busy ? "Live" : "Tuning"}
        </span>
        {/* one tight row: live, who is on now (News), the publication and Refresh; the beam under it shows the database check */}
        <span className={n.wireWho}>{aside}</span>
        {publications.list.length > 0 && (
          <button
            ref={pressBtn}
            type="button"
            aria-expanded={pressOpen}
            aria-controls={pressId}
            onClick={() => setPressOpen((o) => !o)}
            data-on={outlet ? "" : undefined}
            className={n.press}
          >
            <small>Publication</small>
            <b>{outlet ?? "All"}</b>
            <i aria-hidden="true">▾</i>
          </button>
        )}
        <span className={n.console}>
          <button type="button" onClick={reload} disabled={busy} className={n.rune}>
            <span aria-hidden="true" className={n.spin}>
              ↻
            </span>
            Refresh
          </button>
        </span>
        <span aria-hidden="true" className={n.beam} data-done={wire && !checking ? "" : undefined} />
      </div>

      {pressOpen && (
        <div id={pressId} ref={board} role="group" aria-label="Publications" className={n.board}>
          <button type="button" aria-pressed={!outlet} onClick={() => choose(null)} className={n.plate}>
            <b>All</b>
            <small>{headlines.length}</small>
            <em>every publication</em>
          </button>
          {publications.list.map((x) => (
            <button key={x.name} type="button" aria-pressed={outlet === x.name} onClick={() => choose(x.name)} className={n.plate}>
              <b>{x.name}</b>
              <small>{x.n}</small>
              {x.name === GOOGLE_NEWS && <em>and the outlets it carries</em>}
            </button>
          ))}
        </div>
      )}

      {error && <Notice tone="bad">{error}</Notice>}

      {run.length > 0 && (
        <div
          data-held={held ? "" : undefined}
          style={{ "--dur": `${Math.max(40, run.length * 3)}s` } as CSSProperties}
          className={n.zipper}
        >
          <span aria-hidden="true" className={n.zipPlate}>
            <b>Trending</b>
            <small>{names ? "on the charts" : "in the wires"}</small>
          </span>
          <div className={n.zipWindow}>
            <div className={n.zipTrack}>
              <div role="group" aria-label={names ? "Trending on the charts" : "Trending in the news"} className={n.zipRun}>
                {nameRun(false)}
              </div>
              <div aria-hidden="true" inert className={n.zipRun}>
                {nameRun(true)}
              </div>
            </div>
          </div>
          <button type="button" aria-pressed={held} aria-label="Hold the trending names still" title={held ? "Run them again" : "Hold them still"} onClick={() => setHeld((x) => !x)} className={n.zipHold}>
            <span aria-hidden="true">{held ? "▶" : "❚❚"}</span>
          </button>
        </div>
      )}

      {feed}
    </section>
  );
}

/**
 * The loaded conspiracy phrases at the text's value, lit, each with the
 * cyphers it shares the value in, a press away from the calculator. (The
 * count of every phrase in the database sharing the value is gone: noise.)
 */
function Coincidences({ c }: { c: Coincidence | undefined }) {
  if (!c || !c.loaded.length) return null;
  const phrase = (r: MatchRow) => (
    <button key={r.phrase} type="button" onClick={() => openInCalculator(r.phrase)} title={r.hits.join(", ")}>
      {r.phrase}
      <small>{r.hits.map(initials).join(" ")}</small>
    </button>
  );
  return (
    <div className={n.echoes}>
      {c.loaded.length > 0 && (
        <p className={`${n.echo} ${n.echoHot}`}>
          <span className={n.echoLabel}>
            <span aria-hidden="true">🛸</span> Same value as
          </span>
          {c.loaded.slice(0, COINCIDENCES_SHOWN).map(phrase)}
          {c.loaded.length > COINCIDENCES_SHOWN && <small>+{c.loaded.length - COINCIDENCES_SHOWN} more</small>}
        </p>
      )}
    </div>
  );
}

/**
 * The outlet's picture; failing that, a drawing for the headline's lead
 * name once the row is near the screen and the host draws; failing that, a
 * tile with the outlet's initials (on the lead and the arches it stays
 * clear, so the sigil underneath shows). The outlet's picture comes at
 * 1080p or more (headlines.ts); if that rendition is missing or still
 * comes in under 1080p, the feed's own is tried once before giving up. A drawing wears a small mark, so it
 * is never taken for the outlet's photograph.
 */
function Thumb({ h, term, topic }: { h: Headline; term: string | null; topic: Topic }) {
  // 0: the large rendition, 1: the feed's own, 2: none works
  const [tries, setTries] = useState(0);
  const [ref, near] = useNearScreen<HTMLSpanElement>();
  const outlet = !h.image ? null : tries === 0 ? h.image : tries === 1 ? fallbackPicture(h.image) : null;
  const drawing = useDrawn(outlet ? null : term, near, topic);
  if (outlet) {
    return (
      // eslint-disable-next-line @next/next/no-img-element -- the outlets' own pictures, from a dozen hosts; next/image would want each host listed
      <img
        src={outlet}
        alt=""
        loading="lazy"
        decoding="async"
        referrerPolicy="no-referrer"
        onError={() => setTries((t) => t + 1)}
        onLoad={(e) => {
          if (!sharp(e.currentTarget)) setTries((t) => t + 1);
        }}
        className={n.thumb}
      />
    );
  }
  if (drawing) {
    return (
      <span className={n.thumbWrap} title={`A drawing for “${term}”, made by the image model`}>
        {/* eslint-disable-next-line @next/next/no-img-element -- a link the image provider keeps, or inline bytes */}
        <img src={drawing} alt="" loading="lazy" decoding="async" referrerPolicy="no-referrer" className={n.thumb} />
        <span className={n.thumbTag} aria-label="Drawn by the image model">
          ✦ AI
        </span>
      </span>
    );
  }
  return (
    <span ref={ref} aria-hidden="true" className={n.thumbNone}>
      {initials(h.source)}
    </span>
  );
}

/** The drawing for the picked name, beside the count of its headlines, when the host draws. */
function PickedPicture({ term, topic }: { term: string; topic: Topic }) {
  const src = useDrawn(term, true, topic);
  if (!src) return null;
  // eslint-disable-next-line @next/next/no-img-element -- see Thumb
  return <img src={src} alt="" decoding="async" referrerPolicy="no-referrer" title={`A drawing for “${term}”, made by the image model`} className={n.pickPic} />;
}

/**
 * The headline, word by word: each a button that puts the word in, or
 * takes it out of, the pick. A word inside a hot name is underlined in
 * light; a pressed word is lit. The words keep their punctuation as
 * written. The lead's is set large by its story's look, not here.
 */
function Title({ tokens, hot, on, onWord }: { tokens: Token[]; hot: boolean[]; on: Set<number> | null; onWord: (i: number) => void }) {
  return (
    <h3 className={n.title}>
      {tokens.map((t, j) => (
        <Fragment key={t.start}>
          {j > 0 && " "}
          <button type="button" onClick={() => onWord(j)} aria-pressed={!!on?.has(j)} className={`${n.word} ${hot[j] ? n.wordHot : ""} ${on?.has(j) ? n.wordOn : ""}`} title="Press for this word's number">
            {t.text}
          </button>
        </Fragment>
      ))}
    </h3>
  );
}

/** A headline's words, as written, with where each sits in the title. */
function tokens(title: string): Token[] {
  return [...title.matchAll(/\S+/g)].map((m) => ({ text: m[0], start: m.index, end: m.index + m[0].length }));
}

/** Where the hot names fall in the title, as character ranges: whole words only. */
function hotRanges(title: string, hotTerms: string[]): [number, number][] {
  const isWord = (ch: string | undefined) => !!ch && /[\p{L}\p{N}]/u.test(ch);
  const out: [number, number][] = [];
  for (const t of new Set(hotTerms)) {
    let at = title.indexOf(t);
    while (at >= 0) {
      if (!isWord(title[at - 1]) && !isWord(title[at + t.length])) out.push([at, at + t.length]);
      at = title.indexOf(t, at + 1);
    }
  }
  return out;
}

/**
 * The top stories as a reel: one big slide at a time, swiped on a phone or
 * stepped with the arrows and dots. Each slide is the full story, so its
 * words still press and its notes still open.
 */
function Reel({ count, order, children }: { count: number; order: string; children: ReactNode }) {
  const track = useRef<HTMLOListElement>(null);
  const [at, setAt] = useState(0);
  // the bot's pick can change while the database is checked; the browser keeps
  // a snapped slide in view as it moves, so the reel goes back to the front instead
  useLayoutEffect(() => {
    track.current?.scrollTo({ left: 0 });
  }, [order]);
  const go = (i: number) => {
    const el = track.current;
    if (!el || !count) return;
    const k = (i + count) % count;
    el.scrollTo({ left: k * el.clientWidth, behavior: "smooth" });
  };
  return (
    <div className={n.reel} aria-roledescription="carousel" aria-label="Top stories">
      <ol ref={track} className={n.reelTrack} onScroll={(e) => setAt(Math.round(e.currentTarget.scrollLeft / Math.max(1, e.currentTarget.clientWidth)))}>
        {children}
      </ol>
      {count > 1 && (
        <div className={n.reelBar}>
          <button type="button" onClick={() => go(at - 1)} aria-label="Previous story" className={n.reelArrow}>
            ‹
          </button>
          <span className={n.reelDots}>
            {Array.from({ length: count }, (_, i) => (
              <button key={i} type="button" onClick={() => go(i)} aria-label={`Story ${i + 1}`} aria-current={at === i ? "true" : undefined} className={n.reelDot} />
            ))}
          </span>
          <span className={n.reelCount}>
            {Math.min(at + 1, count)} / {count}
          </span>
          <button type="button" onClick={() => go(at + 1)} aria-label="Next story" className={n.reelArrow}>
            ›
          </button>
        </div>
      )}
    </div>
  );
}
