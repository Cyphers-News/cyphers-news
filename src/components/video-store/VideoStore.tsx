"use client";

import Link from "next/link";
import { useCallback, useEffect, useEffectEvent, useMemo, useRef, useState } from "react";
import { useEnabledCyphers } from "@/components/decode/shared";
import { useSession } from "@/components/session-store";
import { useIsAdmin } from "@/lib/admin-client";
import { cyphersNamed } from "@/lib/cyphers/engine";
import { parseFilmLink, slugOf } from "@/lib/movies/link";
import { mine, useMine } from "@/lib/movies/mine";
import { POINTS, shared, sharedMissing, type SegmentDraft, type SharedSegment, type SharedTape, type Who } from "@/lib/movies/shared";
import type { Film, LookupAnswer } from "@/lib/movies/types";
import type { ChartItem } from "@/lib/news/charts";
import type { Quality, Shop, Stage } from "@/lib/store3d/engine";
import { FilmBox, type FilmPick } from "./FilmBox";
import { FindPanel, Neon } from "./FindPanel";
import { TapePanel } from "./TapePanel";
import { archName, askFor, factsOf, gather, keyed, onChart, printOf, racksOf, shelved, type Part, type Records, type Tape } from "./tapes";
import s from "./store.module.css";

/** The foil number on every tape: the title in Ordinal, the plainest cypher, with numbers counted the way the visitor has set them. */
const [ORDINAL] = cyphersNamed(["Ordinal"]);

const FINDING = "Finding the film";
const NOBODY = new Map<string, Who>();
const NO_COUNTS = new Map<string, number>();

/** A film's cover, on hand before the wrapper is printed. A slow picture host does not hold the wrap up. */
function picture(url: string | null | undefined): Promise<HTMLImageElement | null> {
  if (!url) return Promise.resolve(null);
  return new Promise((done) => {
    const i = new Image();
    const end = (ok: boolean) => done(ok ? i : null);
    i.crossOrigin = "anonymous";
    i.referrerPolicy = "no-referrer";
    i.onload = () => end(true);
    i.onerror = () => end(false);
    i.fetchPriority = "high";
    setTimeout(() => end(i.complete && i.naturalWidth > 0), 3500);
    i.src = url;
  });
}

const WALK =
  "A video store in the sky, a ring of arches, one for the films of each decade, with a shelf for each type of film. Arrow keys move and turn, Enter goes up to the arch in front. At an arch the arrows move along its shelves and Enter picks a tape up, then opens it, and its trailer plays inside: Space stops and starts it. T turns it over. Escape takes you back to the middle from anywhere. All tapes lists every film as buttons.";

/**
 * Movies: a video store out in the open sky. Search for any film, or paste
 * its Wikipedia or IMDb link, and it comes to you as a tape; open the case
 * and its trailer plays inside, with the parts of the film that work as
 * propaganda and what people say about it below. The shop itself is drawn by
 * lib/store3d/engine.ts; this page fills its shelves (tapes.ts), holds the
 * search (FilmBox), and shows the panel beside the tape in your hand (TapePanel).
 * Members' tapes, segments and comments are on the shelves for everyone;
 * a visitor's stay in their own browser.
 */
export function VideoStore() {
  const { userId: me, status } = useSession();
  const admin = useIsAdmin();
  const own = useMine();
  const { mode } = useEnabledCyphers();
  const value = useCallback((text: string) => ORDINAL.value(text, mode), [mode]);
  const valueNow = useRef(value);
  useEffect(() => {
    valueNow.current = value;
  }, [value]);
  const stage = useRef<HTMLDivElement>(null);
  const room = useRef<HTMLDivElement>(null);
  const shop = useRef<Shop | null>(null);

  const [state, setState] = useState<"opening" | "open" | "flat">("opening");
  const [stock, setStock] = useState<Film[]>([]);
  const [chart, setChart] = useState<ChartItem[]>([]);
  const [tapes, setTapes] = useState<SharedTape[]>([]);
  const [segments, setSegments] = useState<SharedSegment[]>([]);
  const [counts, setCounts] = useState(NO_COUNTS);
  const [who, setWho] = useState(NOBODY);
  /** The shared shelf answered: tapes, segments and comments can go on it. */
  const [open, setOpen] = useState(false);
  /** The shared shelf has answered, or is not going to: what is not on the shelves by now is not in the shop. */
  const [settled, setSettled] = useState(false);
  /** A film you were sent the address of that is on nobody's shelf. */
  const [sent, setSent] = useState<Film | null>(null);

  const [bay, setBay] = useState<string | null>(null);
  const [label, setLabel] = useState<{ id: string; x: number; y: number } | null>(null);
  const [held, setHeld] = useState<{ id: string; stage: Stage; open: boolean } | null>(null);
  /** The case is open and at rest, and the stage knows where the picture of its television is. */
  const [tuned, setTuned] = useState(false);
  const [row, setRow] = useState(-1);
  const [records, setRecords] = useState<Records>({});
  const [finding, setFinding] = useState(false);
  const [full, setFull] = useState(false);
  const [narrow, setNarrow] = useState(false);
  const [quality, setQuality] = useState<Quality | null>(null);
  const [moved, setMoved] = useState(false);
  const [earned, setEarned] = useState<{ n: number; key: number } | null>(null);

  /** Words handed to the search from somewhere else on the page. */
  const [words, setWords] = useState<{ text: string } | null>(null);
  /** Picked before the store was open: fetched as soon as it is. */
  const [early, setEarly] = useState<FilmPick | null>(null);
  const [wrapping, setWrapping] = useState<string | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  /** Something to know that is not a problem: the film you asked for was on a shelf already. */
  const [said, setSaid] = useState<string | null>(null);
  /** The film being found, so that it can be called off. */
  const asking = useRef<AbortController | null>(null);
  /** Counts the times an article was asked for again. */
  const [retried, setRetried] = useState(0);
  const search = useRef<HTMLInputElement>(null);
  const [panel, setPanel] = useState<HTMLElement | null>(null);
  /** The film in your hand, for what is called back later. */
  const heldId = useRef<string | null>(null);
  /** Its address has a step of its own in the browser's history (on a phone). */
  const stepped = useRef(false);
  /** The address you came in by has been looked at. */
  const arrived = useRef(false);
  /** The film in it that was on no shelf, so was looked up. */
  const looked = useRef("");
  const lookAgain = useRef<{ times: number; timer?: ReturnType<typeof setTimeout> }>({ times: 0 });

  // ---- what is on the shelves ------------------------------------------------------

  /** Who is writing on the shared shelf: nobody, until there is one to write on. */
  const userId = open ? me : null;

  const all = useMemo(() => gather(stock, tapes, segments, own, chart, sent), [stock, tapes, segments, own, chart, sent]);
  const shelves = useMemo(() => [...all.values()], [all]);
  /** The shop is there to be filled. */
  const [built, setBuilt] = useState(false);
  const racks = useMemo(() => racksOf(all), [all]);
  const byId = useRef(all);
  useEffect(() => {
    byId.current = all;
  }, [all]);

  useEffect(() => {
    let live = true;
    void import("@/content/movies/stock.json").then((m) => live && setStock((m.default as { films: Film[] }).films));
    fetch("/api/charts?shelf=movies")
      .then((r) => (r.ok ? r.json() : null))
      .then((a: { items?: ChartItem[] } | null) => live && a?.items?.length && setChart(a.items))
      .catch(() => {
        // no chart today: New releases has blank cases on it
      });
    return () => {
      live = false;
    };
  }, []);

  const learn = useCallback((ids: (string | null)[]) => {
    const want = [...new Set(ids.filter((x): x is string => !!x))];
    if (!want.length) return;
    shared
      .names(want)
      .then((m) => setWho((w) => new Map([...w, ...m])))
      .catch(() => {});
  }, []);

  // members' tapes and what they wrote, once it is known who is asking (names are for members)
  useEffect(() => {
    if (status === "loading") return;
    let live = true;
    (async () => {
      const t = await shared.tapes();
      if (!live) return;
      setOpen(true);
      setTapes(t);
      // one of them may fail and the other still be worth having
      const [marked, said] = await Promise.allSettled([shared.segments(), shared.commentCounts()]);
      if (!live) return;
      const parts = marked.status === "fulfilled" ? marked.value : [];
      setSegments(parts);
      if (said.status === "fulfilled") setCounts(said.value);
      learn([...t.map((x) => x.added_by), ...parts.map((x) => x.user_id)]);
    })()
      .catch(() => {
        // not there yet, or out of reach: the store opens with its own stock
      })
      .finally(() => live && setSettled(true));
    return () => {
      live = false;
    };
  }, [status, me, learn]);

  // ---- the shop -----------------------------------------------------------------------

  /** What an empty case does when it is pressed. */
  const onBlank = useRef(() => {});
  useEffect(() => {
    let dead = false;
    let made: Shop | null = null;
    /** When the browser took the graphics away, of late. */
    let fell: number[] = [];
    const quietly = window.matchMedia("(prefers-reduced-motion: reduce)");
    const calm = () => made?.setStill(quietly.matches);

    /** Everything as you first find it. The address keeps the tape that was in your hand, so it comes back to it. */
    const fresh = () => {
      shop.current = null;
      setBuilt(false);
      arrived.current = false;
      looked.current = "";
      setHeld(null);
      setTuned(false);
      setBay(null);
      setRow(-1);
      setLabel(null);
      setMoved(false);
    };

    async function start() {
      const box = room.current;
      if (!box) return;
      const { Shop } = await import("@/lib/store3d/engine");
      const css = getComputedStyle(box);
      const fonts = { display: css.getPropertyValue("--font-bebas"), sans: css.getPropertyValue("--font-montserrat"), mono: css.getPropertyValue("--font-roboto-mono") };
      // the signs and wrappers are drawn with the site's own fonts, so they come first
      await Promise.all([`400 40px ${fonts.display}`, `500 20px ${fonts.sans}`, `600 20px ${fonts.sans}`, `500 20px ${fonts.mono}`].map((f) => document.fonts.load(f).catch(() => [])));
      if (dead) return;
      // a new canvas each time: the page is kept when you go elsewhere on the site, and the old one's graphics are not
      const el = document.createElement("canvas");
      el.className = s.canvas;
      el.tabIndex = 0;
      el.setAttribute("role", "application");
      el.setAttribute("aria-label", WALK);
      box.replaceChildren(el);
      made = new Shop(el, {
        fonts,
        value: (t) => valueNow.current(t),
        still: quietly.matches,
        phone: window.matchMedia("(max-width: 720px), (pointer: coarse)").matches,
        on: {
          ready: () => !dead && setState("open"),
          lost: () => {
            if (dead) return;
            made?.dispose();
            made = null;
            const now = performance.now();
            fell = [...fell.filter((t) => now - t < 60_000), now];
            // too many times in a minute: this machine would rather not
            if (fell.length > 2) {
              shop.current = null;
              return setState("flat");
            }
            fresh();
            setState("opening");
            const reopen = () => {
              if (dead) return;
              if (document.hidden) document.addEventListener("visibilitychange", reopen, { once: true });
              else start().catch(() => !dead && setState("flat"));
            };
            setTimeout(reopen, 400);
          },
          place: (b) => {
            setBay(b);
            setMoved(true);
          },
          hover: (p, x, y) => setLabel(p ? { id: p.id, x, y } : null),
          held: (id, st, open) => {
            setHeld(id === null ? null : { id, stage: st, open });
            if (id === null) setRow(-1);
          },
          screen: (at) => {
            const el = stage.current;
            if (at && el) {
              // whole pixels, and never a line short of the picture under it
              const [x, y] = [Math.floor(at.x), Math.floor(at.y)];
              const place = { x, y, w: Math.ceil(at.x + at.w) - x, h: Math.ceil(at.y + at.h) - y };
              for (const [k, v] of Object.entries(place)) el.style.setProperty(`--tv-${k}`, `${v}px`);
            }
            setTuned(!!at);
          },
          blank: () => onBlank.current(),
        },
      });
      shop.current = made;
      if (process.env.NODE_ENV !== "production") (window as unknown as { __shop?: Shop }).__shop = made;
      setBuilt(true);
      setQuality(made.getQuality());
    }
    start().catch(() => !dead && setState("flat"));
    quietly.addEventListener("change", calm);
    const again = lookAgain.current;
    return () => {
      dead = true;
      quietly.removeEventListener("change", calm);
      asking.current?.abort("stop");
      clearTimeout(again.timer);
      again.times = 0;
      made?.dispose();
      shop.current?.dispose();
      fresh();
      stepped.current = false;
      setSent(null);
      setState("opening");
      setFinding(false);
      setFull(false);
      setProblem(null);
      setSaid(null);
      setWrapping(null);
      setEarly(null);
    };
  }, []);

  useEffect(() => {
    if (!shop.current || !built) return;
    const prints = new Map([...all.values()].map((t) => [t.id, printOf(t, value, who, records[askFor(t)])]));
    const left = new Set(prints.keys());
    const stands = Object.fromEntries(
      Object.entries(racks).map(([id, shelves]) => [
        id,
        shelves.map(({ name, films }) => ({
          name,
          films: films.map((t) => {
            left.delete(t.id);
            return prints.get(t.id)!;
          }),
        })),
      ]),
    );
    shop.current.stock(stands, [...left].map((id) => prints.get(id)!));
  }, [all, racks, who, built, records, value]);

  // out of sight, it stops drawing
  useEffect(() => {
    const el = stage.current;
    if (!el) return;
    let seen = true;
    const set = () => shop.current?.pause(!seen || document.hidden);
    const io = new IntersectionObserver((e) => {
      seen = e[e.length - 1].isIntersecting;
      set();
    });
    io.observe(el);
    document.addEventListener("visibilitychange", set);
    return () => {
      io.disconnect();
      document.removeEventListener("visibilitychange", set);
    };
  }, []);

  // ---- the tape in your hand -------------------------------------------------------------

  const tape: Tape | null = held?.id ? (all.get(held.id) ?? null) : null;
  const showing = !!tape && held?.stage !== "leaving" && held?.stage !== "wrapping";

  // on a phone the tape in your hand gets the whole screen
  useEffect(() => {
    const q = window.matchMedia("(max-width: 899px), (max-height: 540px)");
    const set = () => setNarrow(q.matches);
    set();
    q.addEventListener("change", set);
    return () => q.removeEventListener("change", set);
  }, []);
  const whole = full || (narrow && (showing || !!wrapping));

  // the panel covers part of the picture: the tape moves over into what is left
  useEffect(() => {
    const el = stage.current;
    if (!el) return;
    const fit = () => {
      if (!panel) return shop.current?.cover(0, 0);
      // beside the tape, with a little air between them, or under it: the free part is the larger one
      const [x, y] = [(panel.offsetLeft - 8) / el.clientWidth, panel.offsetTop / el.clientHeight];
      if (x > y) shop.current?.cover(1 - x, 0);
      else shop.current?.cover(0, 1 - y);
    };
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(el);
    if (panel) ro.observe(panel);
    return () => ro.disconnect();
  }, [panel]);

  // what its article says: read when the case is opened, or straight away for a film nobody has marked
  const recordKey = tape ? askFor(tape) : "";
  const byName = !!tape && !tape.wiki;
  const asked = useRef(new Set<string>());
  const wanted = showing && (!!held?.open || !tape?.parts.length);
  useEffect(() => {
    if (!wanted || !recordKey || asked.current.has(recordKey)) return;
    const t = setTimeout(() => {
      asked.current.add(recordKey);
      setRecords((r) => ({ ...r, [recordKey]: "loading" }));
      fetch(`/api/movies?${byName ? "link" : "wiki"}=${encodeURIComponent(recordKey)}`)
        .then((r) => r.json())
        .then((a: LookupAnswer) => {
          // busy: it may be asked again the next time the case is opened
          if (!("film" in a) && (a.code === "busy" || a.code === "upstream")) asked.current.delete(recordKey);
          setRecords((r) => ({ ...r, [recordKey]: "film" in a ? a.film.record : { error: a.error } }));
        })
        .catch(() => {
          asked.current.delete(recordKey);
          setRecords((r) => ({ ...r, [recordKey]: { error: "Wikipedia did not answer. Try again in a moment." } }));
        });
    }, 350);
    return () => clearTimeout(t);
  }, [wanted, recordKey, byName, retried]);
  const wiki = tape?.wiki;

  // its address: a tape in your hand can be sent to somebody. On a phone, where it takes the
  // whole screen, Back puts it down rather than leaving the store
  const inHand = !!tape;
  useEffect(() => {
    if (state === "opening" || held?.stage === "wrapping") return;
    const u = new URL(window.location.href);
    const there = u.searchParams.get("tape") ?? "";
    if (!inHand) {
      if (held) return;
      if (stepped.current) {
        stepped.current = false;
        window.history.back();
      } else if (there && arrived.current) {
        u.searchParams.delete("tape");
        window.history.replaceState(null, "", u);
      }
      return;
    }
    arrived.current = true;
    // one off the chart has no address of its own, but on a phone Back still has to put it down
    if (there === (wiki ?? "") && (wiki || stepped.current || !narrow)) return;
    if (wiki) u.searchParams.set("tape", wiki);
    else u.searchParams.delete("tape");
    if (narrow && !there && !stepped.current) {
      stepped.current = true;
      window.history.pushState(null, "", u);
    } else window.history.replaceState(null, "", u);
  }, [inHand, wiki, held, state, narrow]);
  useEffect(() => {
    // Back and Forward: the address says what is in your hand
    const back = () => {
      const u = new URL(window.location.href);
      const want = u.searchParams.get("tape");
      if (u.pathname !== "/video-store" || (want ? want === heldId.current : !heldId.current)) return;
      stepped.current = false;
      if (want && !byId.current.has(want)) return;
      if (!shop.current) setHeld(want ? { id: want, stage: "held", open: true } : null);
      else if (want) shop.current.pick(want);
      else shop.current.putBack();
    };
    window.addEventListener("popstate", back);
    return () => window.removeEventListener("popstate", back);
  }, []);

  // ...and opening that address puts it in theirs
  useEffect(() => {
    if (arrived.current || state === "opening" || !stock.length) return;
    const want = slugOf(new URL(window.location.href).searchParams.get("tape") ?? "");
    if (!want) {
      arrived.current = true;
      return;
    }
    const id = all.has(want) ? want : (sent?.wiki ?? "");
    if (id) {
      const t = setTimeout(() => {
        arrived.current = true;
        if (shop.current) shop.current.pick(id);
        else setHeld({ id, stage: "held", open: true });
      }, 500);
      return () => clearTimeout(t);
    }
    if (!settled || looked.current === want) return;
    // on nobody's shelf: whoever sent it has it in their own browser, or it has been taken down since
    looked.current = want;
    const again = lookAgain.current;
    /** Its address stays, and it is asked for again on its own a few times. */
    const later = (why: string) => {
      if (arrived.current || looked.current !== want) return;
      setProblem(why);
      if (again.times++ < 3)
        again.timer = setTimeout(() => {
          looked.current = "";
          setRetried((n) => n + 1);
        }, 6000 * again.times);
    };
    fetch(`/api/movies?wiki=${encodeURIComponent(want)}`)
      .then((r) => r.json())
      .then((a: LookupAnswer) => {
        if (arrived.current || looked.current !== want) return;
        if ("film" in a) {
          const film = keyed(a.film);
          asked.current.add(film.wiki);
          setRecords((r) => ({ ...r, [film.wiki]: film.record }));
          setProblem(null);
          setSent(film);
        } else if (a.code === "busy" || a.code === "upstream") later(a.error);
        else {
          arrived.current = true;
          setProblem("That tape is not on the shelves any more.");
          const u = new URL(window.location.href);
          u.searchParams.delete("tape");
          window.history.replaceState(null, "", u);
        }
      })
      .catch(() => later("The tape you were sent could not be looked up just now."));
  }, [state, stock, all, sent, settled, retried]);

  useEffect(() => {
    heldId.current = held?.id ?? null;
  }, [held?.id]);
  useEffect(() => {
    onBlank.current = () => {
      setFull(false);
      search.current?.focus();
      search.current?.scrollIntoView({ block: "center", behavior: "smooth" });
    };
  }, []);

  const times = useRef(0);
  const earn = (n: number) => {
    if (n <= 0) return;
    const key = ++times.current;
    setEarned({ n, key });
    setTimeout(() => setEarned((e) => (e?.key === key ? null : e)), 4200);
  };

  // ---- a film somebody asks for -------------------------------------------------------------

  /** It stands on a shelf for whoever is asking, so there is nothing to add: a visitor's own counts for them, and not yet for a member who could share it. */
  const standing = (t: Tape) => t.from === "stock" || t.from === "members" || t.from === "chart" || (t.from === "mine" && !userId);

  /** Brings a tape that is in the shop straight to hand, from wherever it stands. */
  function bring(id: string, why: string | null = null) {
    setFinding(false);
    setRow(-1);
    setProblem(null);
    setSaid(why);
    // whatever was pressed to ask for it lets go of the keyboard: the next Esc is for the tape
    (document.activeElement as HTMLElement | null)?.blur();
    stage.current?.scrollIntoView({ block: "nearest", behavior: "smooth" });
    if (shop.current) shop.current.pick(id, -1, true);
    else setHeld({ id, stage: "held", open: true });
  }
  const already = () => (userId ? "Already on the shelves, so no ⭐ for that one. Here it is." : "Already on the shelves. Here it is.");

  /** A film by its link, its article or its tape: the tape itself when it is in the shop, a fresh one wrapped when it is not. */
  function ask(for_: FilmPick) {
    if (wrapping) return;
    if (state === "opening") {
      // rather this one than the tape in the address
      arrived.current = true;
      return setEarly(for_);
    }
    if ("tape" in for_) return bring(for_.tape);
    const ref = "link" in for_ ? parseFilmLink(for_.link) : null;
    const slug = "film" in for_ ? slugOf(for_.film) : ref?.kind === "wiki" && ref.lang === "en" ? slugOf(ref.title) : "";
    const here = (slug && all.get(slug)) || (ref?.kind === "imdb" && [...all.values()].find((t) => t.imdb === ref.id)) || null;
    if (here && standing(here)) return bring(here.id, already());
    void wrap("film" in for_ ? `wiki=${encodeURIComponent(for_.film)}` : `link=${encodeURIComponent(for_.link)}`);
  }

  /** Called off while the film is still being found. Once it is printing it is on the shelves. */
  const callOff = useRef(() => {
    if (!asking.current) return;
    asking.current.abort("stop");
    asking.current = null;
    shop.current?.cancelWrap();
    setWrapping(null);
    search.current?.focus({ preventScroll: true });
  });

  /** Looks a film up and wraps it. `keeping` is for one off the chart, which is in the shop only while it is new. */
  async function wrap(query: string, keeping = false) {
    if (wrapping) return;
    const here = shop.current;
    const c = (asking.current = new AbortController());
    setProblem(null);
    setSaid(null);
    setFinding(false);
    setWrapping(FINDING);
    search.current?.blur();
    stage.current?.scrollIntoView({ block: "nearest", behavior: "smooth" });
    shop.current?.startWrap();
    const stop = (why: string) => {
      shop.current?.cancelWrap();
      setProblem(why);
      setWrapping(null);
    };
    const slow = setTimeout(() => c.abort("slow"), 30_000);
    const a = await fetch(`/api/movies?${query}`, { signal: c.signal })
      .then((r) => r.json() as Promise<LookupAnswer>)
      .catch(() => ({ error: "The film could not be looked up just now. Try again in a moment." }));
    clearTimeout(slow);
    if (c.signal.reason === "stop") return;
    if (!("film" in a)) return stop(a.error);
    asking.current = null;
    const film = keyed(a.film);
    asked.current.add(film.wiki);
    setRecords((r) => ({ ...r, [film.wiki]: film.record }));
    const known = byId.current.get(film.wiki) ?? [...byId.current.values()].find((t) => film.imdb && t.imdb === film.imdb) ?? onChart(byId.current, film);
    // only now is it plain which film was meant, and it is in the shop
    if (known && !keeping && standing(known)) {
      shop.current?.cancelWrap();
      setWrapping(null);
      return bring(known.id, already());
    }
    setWrapping(`Printing ${film.title}`);
    const cover = shop.current?.imageOf(known?.id ?? film.wiki) ?? picture(film.poster);
    let points = 0;
    let added: SharedTape | null = null;
    if (userId) {
      try {
        const made = await shared.addTape(`https://en.wikipedia.org/wiki/${encodeURIComponent(film.wiki)}`);
        added = made.tape;
        points = made.points;
        if (!made.isNew) setSaid("Somebody got there first, so no ⭐ for this one.");
        if (known?.from === "mine") mine.drop(film.wiki);
        setTapes((t) => [made.tape, ...t.filter((x) => x.wiki !== made.tape.wiki)]);
        learn([made.tape.added_by]);
      } catch (x) {
        // it is wrapped all the same, and stays with whoever asked for it
        const why = (x as Error).message;
        if (!sharedMissing(why)) setProblem(why);
        keepHere(film);
      }
    } else keepHere(film);
    const img = await cover;
    // the shelves take it in first, so it has a place to go back to
    await new Promise((r) => setTimeout(r, 60));
    // a film that was there already may be there under the name Wikipedia had for it then
    const id = added?.wiki ?? film.wiki;
    const t: Tape = byId.current.get(id) ?? { ...film, id, wiki: id, parts: [], from: added ? "members" : "mine", by: added?.added_by, addedAt: new Date().toISOString() };
    setRow(-1);
    // gone from the page and back while it was printing: it is waiting on its shelf
    if (shop.current !== here) return setWrapping(null);
    if (here) await here.finishWrap(printOf(t, value, who, film.record), img);
    else setHeld({ id, stage: "held", open: true });
    setWrapping(null);
    earn(points);
  }

  const NOT_KEPT = "Your browser would not save that, so it goes when you close this page.";
  function keepHere(film: Film) {
    if (!mine.keep(film)) setSaid(NOT_KEPT);
  }

  // the doors have just opened, and somebody had asked for a film already
  const askNow = useEffectEvent(ask);
  useEffect(() => {
    if (state === "opening" || !early) return;
    const t = setTimeout(() => {
      setEarly(null);
      askNow(early);
    }, 500);
    return () => clearTimeout(t);
  }, [state, early]);

  /** Words that are on no shelf, taken from the list to the search at the top. */
  function lookFor(text: string) {
    setFinding(false);
    setWords({ text });
    search.current?.scrollIntoView({ block: "nearest", behavior: "smooth" });
    search.current?.focus();
  }

  // ---- what somebody writes --------------------------------------------------------------------

  /** On a shelf everybody shares: the only films a member can write about for everybody. */
  const onShelf = !!tape && (tape.from === "stock" || tape.from === "members");

  async function addPart(d: SegmentDraft) {
    if (!tape) return;
    if (userId) {
      try {
        const made = await shared.addSegment(userId, tape.wiki, d);
        setSegments((x) => [...x, made]);
        learn([userId]);
        earn(POINTS.segment);
        return;
      } catch (e) {
        if (!sharedMissing((e as Error).message)) throw e;
      }
    }
    if (!mine.addPart(tape.wiki, { title: d.title, scene: d.scene, at: d.at, kind: d.kind, what: d.what, message: d.message, sourceUrl: d.source_url ?? undefined })) setSaid(NOT_KEPT);
  }
  /** One written in this browser before logging in, or before the shelves were shared: on to everybody's. */
  async function sharePart(p: Part) {
    if (!tape || !userId || p.mineAt === undefined) return;
    const made = await shared.addSegment(userId, tape.wiki, { title: p.title, scene: p.scene, at: p.at, kind: p.kind, what: p.what, message: p.message, source_url: p.sourceUrl ?? null });
    mine.dropPart(tape.wiki, p.mineAt);
    setSegments((x) => [...x, made]);
    learn([userId]);
    earn(POINTS.segment);
  }
  async function dropPart(p: Part) {
    if (p.id) await shared.removeSegment(p.id);
    setRow(-1);
    if (p.id) setSegments((x) => x.filter((y) => y.id !== p.id));
    else if (tape && p.mineAt !== undefined) mine.dropPart(tape.wiki, p.mineAt);
  }
  async function dropTape() {
    if (!tape) return;
    if (tape.from === "mine") {
      if (shop.current) shop.current.putBack();
      else setHeld(null);
      setTimeout(() => mine.drop(tape.wiki), 1300);
    } else if (tape.tapeId) {
      await shared.removeTape(tape.tapeId);
      if (shop.current) shop.current.putBack();
      else setHeld(null);
      setTimeout(() => {
        setTapes((t) => t.filter((x) => x.id !== tape.tapeId));
        // what was written about it went with it
        setSegments((x) => x.filter((y) => y.wiki !== tape.wiki));
        setCounts((c) => new Map([...c].filter(([k]) => k !== tape.wiki)));
      }, 1300);
    }
  }
  /** A film off the chart, one you were sent, or one kept in this browser can be put on the shelves from here. */
  const found = !!tape && Array.isArray(records[recordKey]);
  const keep = !tape || !found || (shelved(tape) && !(tape.from === "mine" && userId)) ? null : { shared: !!userId, points: tape.from === "chart" ? 0 : POINTS.tape, go: () => void wrap(tape.wiki ? `wiki=${encodeURIComponent(tape.wiki)}` : `link=${encodeURIComponent(askFor(tape))}`, true) };
  const mayDrop = !tape ? null : tape.from === "mine" ? "own" : tape.from !== "members" ? null : userId && tape.by === userId ? (admin ? "own-admin" : "own") : admin ? "admin" : null;
  const count = useCallback((film: string, n: (was: number) => number) => {
    setCounts((c) => {
      const was = c.get(film) ?? 0;
      return n(was) === was ? c : new Map(c).set(film, n(was));
    });
  }, []);

  // ---- the page ------------------------------------------------------------------------------------

  // the whole window: the page behind stays put, and Esc in the middle of the shop comes back out
  useEffect(() => {
    if (!whole) return;
    const was = document.documentElement.style.overflow;
    document.documentElement.style.overflow = "hidden";
    // what it covers is not there for the Tab key either
    const under = [...document.querySelectorAll<HTMLElement>("[data-site-chrome]")];
    under.forEach((x) => (x.inert = true));
    return () => {
      document.documentElement.style.overflow = was;
      under.forEach((x) => (x.inert = false));
    };
  }, [whole]);
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key !== "Escape" || e.defaultPrevented) return;
      if (wrapping) return callOff.current();
      // half way through writing something, one press leaves the box and the next one is for the tape
      const box = (e.target as Element | null)?.closest?.<HTMLElement>("input, textarea, select");
      if (showing && box) return box.blur();
      // one press puts everything away and takes you back to the middle; from there it leaves the whole window
      const away = finding || showing;
      setFinding(false);
      if (!shop.current) setHeld(null);
      else if (!shop.current.middle() && !away) setFull(false);
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [finding, showing, wrapping]);
  // the ring round the shop is for whoever is finding their way by the keys
  useEffect(() => {
    const keys = (e: KeyboardEvent) => {
      if (stage.current && (e.key === "Tab" || (e.key.startsWith("Arrow") && e.target instanceof HTMLCanvasElement))) stage.current.dataset.keys = "";
    };
    const press = () => delete stage.current?.dataset.keys;
    window.addEventListener("keydown", keys);
    window.addEventListener("pointerdown", press);
    return () => {
      window.removeEventListener("keydown", keys);
      window.removeEventListener("pointerdown", press);
    };
  }, []);
  // what had the keyboard has gone: it goes back to the shop
  const wasBusy = useRef(false);
  useEffect(() => {
    if (showing || finding || wrapping) wasBusy.current = true;
    else if (wasBusy.current) {
      wasBusy.current = false;
      if (document.activeElement === document.body) room.current?.querySelector("canvas")?.focus({ preventScroll: true });
    }
  }, [showing, finding, wrapping]);

  const over = label ? all.get(label.id) : null;
  const shelfNames = bay ? (racks[bay] ?? []).flatMap((r) => r.name || []) : [];
  const stocked = shelves.filter(shelved).length;
  const flat = state === "flat";
  const pick = (id: string) => {
    setFinding(false);
    if (flat) setHeld({ id, stage: "held", open: true });
    else shop.current?.pick(id);
  };

  return (
    <section className={s.store} data-full={whole || undefined} data-open={(showing && !flat && held?.open) || undefined}>
      <header className={s.mast}>
        <h1 className={s.title}>Movies</h1>
        <FilmBox
          tapes={shelves}
          who={who}
          busy={wrapping ?? (early ? "Opening the store" : null)}
          onPick={ask}
          onType={() => {
            setProblem(null);
            setSaid(null);
          }}
          inputRef={search}
          describedBy="wrap-note"
          words={words}
          worth={userId ? POINTS.tape : null}
        />
        <p className={s.note} id="wrap-note" data-bad={problem ? "" : undefined} role={problem ? "alert" : undefined}>
          {problem ??
            said ??
            (userId ? (
              `A film nobody has brought in yet earns you ⭐ ${POINTS.tape} on the leaderboard.`
            ) : open && status === "out" ? (
              <>
                <Link href={"/login?next=%2Fvideo-store" as never}>Log in</Link> and a film nobody has brought in yet earns you ⭐ {POINTS.tape} on the leaderboard.
              </>
            ) : (
              "It comes back as a tape with the propaganda inside."
            ))}
        </p>
      </header>

      {/* what just happened in the picture, for whoever cannot see it */}
      <p className="sr-only" role="status">
        {wrapping ?? (tape && showing ? `${tape.title} is in your hand${held?.open ? ", its case open" : ""}.` : bay ? `At ${archName(bay)}.${shelfNames.length ? ` The shelves, from the top: ${shelfNames.join("; ")}.` : ""}` : "")}
      </p>

      <div className={s.stage} ref={stage} data-held={showing || undefined} data-flat={flat || undefined}>
        <div ref={room} className={s.room} hidden={flat} />

        {state === "opening" && (
          <p className={s.opening}>
            Opening the store
          </p>
        )}
        {flat && <FindPanel flat beside={showing} all={all} racks={racks} userId={userId} who={who} quality={null} onQuality={() => {}} onArch={() => {}} onTape={pick} onWords={lookFor} />}

        {state === "open" && (
          <>
            {!showing && !wrapping && (
              <div className={s.tools}>
                <button type="button" className={s.btn} aria-expanded={finding} onClick={() => setFinding((f) => !f)}>
                  <svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
                    <path d="M5 4v16M9.5 4v16M14 4v16M17.6 4.6l3 15" />
                  </svg>
                  <span>All tapes</span>
                </button>
                <button type="button" className={s.btn} onClick={() => setFull((f) => !f)}>
                  <svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <path d={full ? "M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5" : "M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"} />
                  </svg>
                  <span>{full ? "Leave full screen" : "Full screen"}</span>
                </button>
              </div>
            )}
            {finding && !showing && (
              <FindPanel
                all={all}
                racks={racks}
                userId={userId}
                who={who}
                quality={quality}
                onQuality={(q) => {
                  shop.current?.setQuality(q);
                  setQuality(q);
                }}
                onArch={(a) => shop.current?.go(a)}
                onTape={pick}
                onWords={lookFor}
                onClose={() => setFinding(false)}
              />
            )}
            {!showing && !wrapping && !finding && (
              <div className={s.where}>
                {bay ? (
                  <>
                    <button type="button" className={s.iconBtn} onClick={() => shop.current?.beside(-1)} aria-label="The arch to the left">
                      ‹
                    </button>
                    <span className={s.sign}>
                      <Neon name={archName(bay)} />
                    </span>
                    <button type="button" className={s.iconBtn} onClick={() => shop.current?.beside(1)} aria-label="The arch to the right">
                      ›
                    </button>
                    <button type="button" className={`${s.btn} ${s.middle}`} onClick={() => shop.current?.middle()} title="Back to the middle (Esc)">
                      <svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                        <circle cx="12" cy="12" r="8.5" />
                        <circle cx="12" cy="12" r="2.2" fill="currentColor" stroke="none" />
                      </svg>
                      <span>Back to the middle</span>
                    </button>
                  </>
                ) : !moved ? (
                  <span className={s.tip}>{narrow ? "Drag to look round the decades. Tap an arch to go up to it, a tape to pick it up." : "Drag or use the arrow keys to look round the decades. Press an arch to go up to it, a tape to pick it up."}</span>
                ) : (
                  <span className={s.tip}>{stocked} tapes on the shelves</span>
                )}
              </div>
            )}
            {wrapping && (
              <div className={s.where}>
                <span className={s.tip}>
                  {wrapping}
                  <i className={s.dots} aria-hidden="true" />
                </span>
                {wrapping === FINDING && (
                  <button type="button" className={s.btn} onClick={() => callOff.current()}>
                    Cancel
                  </button>
                )}
              </div>
            )}
            {over && !showing && !wrapping && !finding && (
              <div className={s.label} style={label!.x >= 0 ? { left: label!.x, top: label!.y } : undefined} data-key={label!.x < 0 || undefined} aria-live={label!.x < 0 ? "polite" : undefined}>
                <b>{over.title}</b>
                <span>{factsOf(over, who)}</span>
              </div>
            )}
          </>
        )}

        {earned && earned.n >= 50 && (
          <p key={earned.key} className={s.burst} aria-hidden="true">
            <b>+{earned.n}</b>
            {[0, 1, 2, 3, 4, 5, 6, 7].map((i) => (
              <i key={i}>⭐</i>
            ))}
          </p>
        )}
        {tape && showing && (
          <TapePanel
            tape={tape}
            open={!!held?.open}
            tuned={flat ? null : tuned}
            row={row}
            record={records[recordKey]}
            box={setPanel}
            who={who}
            userId={userId}
            signedOut={status === "out"}
            comments={counts.get(tape.wiki) ?? 0}
            earned={earned}
            note={whole ? (problem ?? said) : null}
            bad={!!problem}
            onOpen={(o) => {
              if (flat) setHeld({ id: tape.id, stage: "held", open: o });
              else shop.current?.open(o);
            }}
            onTurn={flat ? null : () => shop.current?.turnOver()}
            onBack={() => {
              if (flat) setHeld(null);
              else shop.current?.putBack();
            }}
            onRow={setRow}
            keep={keep}
            live={open}
            onShelf={onShelf}
            onAddPart={addPart}
            onDropPart={dropPart}
            onSharePart={userId && onShelf ? sharePart : null}
            onAgain={() => {
              asked.current.delete(recordKey);
              setRetried((n) => n + 1);
            }}
            mayDrop={mayDrop}
            onDropTape={dropTape}
            onNames={learn}
            onCount={count}
          />
        )}
      </div>
    </section>
  );
}
