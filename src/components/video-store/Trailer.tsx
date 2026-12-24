"use client";

import { useCallback, useEffect, useRef, useState, type ReactNode, type RefObject } from "react";
import { isVideoId } from "@/lib/movies/video-id";
import { askFor, type Tape } from "./tapes";
import x from "./tape.module.css";

/**
 * The television in an open tape: its trailer, or the whole film when that is
 * what the video is (an old public-domain reel). In the shop it is laid over
 * the open case itself, exactly where the engine says the picture is (the
 * stage holds the place, see VideoStore.tsx). Without 3D there is no case,
 * and it stands at the top of the panel.
 *
 * Nothing comes from YouTube until the case is open: this is only drawn
 * then, and taken away with it, which is also what stops the sound the
 * moment the tape is shut or put back. The player is the one that sets no
 * cookies until something plays.
 */

const PLAYER = "https://www.youtube-nocookie.com";

/** Whether a film may start on its own, with its sound: not for somebody who asked for less movement or less data, nor on a page nobody has pressed anything on. */
function mayStart(): boolean {
  const { connection, userActivation } = navigator as Navigator & { connection?: { saveData?: boolean } };
  return !connection?.saveData && userActivation?.hasBeenActive !== false && !matchMedia("(prefers-reduced-motion: reduce), (prefers-reduced-data: reduce)").matches;
}

/** `failed`: nobody could say whether it has one. */
export type Found = { id: string | null; looking: boolean; failed: boolean };

/** `keys` are the case's own buttons, along the foot of the set. */
export function Television({ tape: t, trailer: { id, looking, failed }, onCase, keys }: { tape: Tape; trailer: Found; onCase: boolean; keys: ReactNode }) {
  const [on, setOn] = useState(() => !!id && mayStart());
  // found while the case is open: the set stays, and with it the button the keyboard is on
  const [was, setWas] = useState(id);
  if (was !== id) {
    setWas(id);
    setOn(!!id && mayStart());
  }
  const box = useRef<HTMLDivElement>(null);
  const frame = useRef<HTMLIFrameElement>(null);
  const { here, late, gone, hushed, speak, held } = usePlayer(frame, on ? id : null);
  const plays = on && !gone;
  const name = !id ? "Trailer" : t.whole ? "Whole film" : "Trailer";
  return (
    <div className={onCase ? `${x.set} ${x.tv}` : x.set} data-on={(plays && here) || undefined} ref={box} tabIndex={-1} role="group" aria-label={id ? `${name}: ${t.title}` : `${t.title}, the open case`}>
      {/* nothing may lie over a film that plays: the pop-up for Thanks goes round it (EarnedPop.tsx) */}
      <div className={x.screen} data-keep-clear={(plays && here) || undefined}>
        {!id || (on && gone) ? (
          <NoTrailer tape={t} says={looking ? "Finding its trailer" : failed ? "Couldn’t look for its trailer" : !id ? "No trailer yet" : `${name} not available`} looking={looking} onCase={onCase} />
        ) : on ? (
          // YouTube refuses to play for a page that does not say where it is: the referrer policy stays
          <iframe
            key={id}
            ref={frame}
            src={`${PLAYER}/embed/${id}?autoplay=1&playsinline=1&rel=0&enablejsapi=1&origin=${encodeURIComponent(window.location.origin)}`}
            title={t.whole ? `${t.title}, the whole film, on YouTube` : `${t.title}, the trailer, on YouTube`}
            allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
            allowFullScreen
            referrerPolicy="strict-origin-when-cross-origin"
            data-here={here || undefined}
          />
        ) : (
          <Still
            id={id}
            says={t.whole ? "Watch the film" : "Play the trailer"}
            onPlay={() => {
              setOn(true);
              // the button goes; the keyboard waits beside the player, where Esc still puts the tape back
              box.current?.focus({ preventScroll: true });
            }}
          />
        )}
        {/* the player may still come: it goes on loading underneath */}
        {plays && late && !here && <NoTrailer tape={t} says="YouTube isn’t answering" looking={false} onCase={onCase} />}
      </div>
      <div className={x.deck}>
        {hushed ? (
          <button type="button" className={x.loud} onClick={speak}>
            <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M4 9.5v5h3.5L12 18.5v-13L7.5 9.5zM16 9a4.2 4.2 0 0 1 0 6M18.6 6.4a8 8 0 0 1 0 11.2" />
            </svg>
            Sound on
          </button>
        ) : (
          <p className={x.name}>{held ? "Press play" : name}</p>
        )}
        {keys}
      </div>
    </div>
  );
}

/** The video's own picture, with a button to start it. */
function Still({ id, says, onPlay }: { id: string; says: string; onPlay: () => void }) {
  const [still, setStill] = useState(true);
  return (
    <button type="button" className={x.still} onClick={onPlay}>
      {/* eslint-disable-next-line @next/next/no-img-element -- the video's own picture, from YouTube */}
      {still && <img src={`https://i.ytimg.com/vi/${id}/hqdefault.jpg`} alt="" decoding="async" onError={() => setStill(false)} />}
      <span className={x.play}>
        <svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor" aria-hidden="true">
          <path d="M7 4.6v14.8a.9.9 0 0 0 1.4.75l11.3-7.4a.9.9 0 0 0 0-1.5L8.4 3.85A.9.9 0 0 0 7 4.6z" />
        </svg>
        {says}
      </span>
    </button>
  );
}

/** Nothing on the screen: its cover in the snow, why (`says`), and where to look for a trailer. */
function NoTrailer({ tape: t, says, looking, onCase }: { tape: Tape; says: string; looking: boolean; onCase: boolean }) {
  const words = [t.title, t.year, "trailer"].filter(Boolean).join(" ");
  return (
    <div className={x.blank} role="status">
      {/* on the case the snow behind it is the shop's own */}
      {/* eslint-disable-next-line @next/next/no-img-element -- a film's cover, from Wikipedia or the chart */}
      {!onCase && t.poster && <img className={x.far} src={t.poster} alt="" referrerPolicy="no-referrer" decoding="async" />}
      {/* eslint-disable-next-line @next/next/no-img-element -- as above */}
      {!looking && t.poster && <img className={x.cover} src={t.poster} alt="" referrerPolicy="no-referrer" decoding="async" />}
      <p>
        <b>{says}</b>
        {!looking && (
          <a href={`https://www.youtube.com/results?search_query=${encodeURIComponent(words)}`} target="_blank" rel="noopener noreferrer">
            Look on YouTube
          </a>
        )}
      </p>
    </div>
  );
}

/** How long the player may be silent before the page says something. */
const PATIENCE = 6000;
const FRESH = { here: false, late: false, gone: false, hushed: false, held: false };

/**
 * Listens to the player, which understands these notes without a script of
 * YouTube's on the page. It is shown once it has said something (`here`):
 * where YouTube is blocked the frame holds the browser's own page about
 * that, which never does, and is `late`. A video that has been taken down,
 * or may only be watched on YouTube, is `gone`.
 *
 * Safari, and every browser on an iPhone, will not start a film with its
 * sound on unless the press was on the player itself. When nothing plays
 * there, it is started again without its sound: `hushed` says so, and `speak`
 * turns it up. For that the browser may stop the film until it is pressed
 * itself: that is `held`.
 */
function usePlayer(frame: RefObject<HTMLIFrameElement | null>, id: string | null) {
  const [got, setGot] = useState({ id, ...FRESH });
  const set = useCallback(
    (now: Partial<typeof FRESH>) =>
      setGot((g) => {
        const was = g.id === id ? g : { id, ...FRESH };
        // it has a good deal to say, and most of it changes nothing here
        return Object.entries(now).every(([k, v]) => was[k as keyof typeof FRESH] === v) ? g : { ...was, ...now };
      }),
    [id],
  );
  /** When the sound was asked for: a stop right after it is the browser's, not the visitor's. */
  const asked = useRef(-Infinity);
  useEffect(() => {
    const el = frame.current;
    if (!id || !el) return;
    let state = -1;
    let came = false;
    let played = false;
    let quiet = false;
    let over = false;
    let look: ReturnType<typeof setTimeout> | undefined;
    let ask: ReturnType<typeof setInterval> | undefined;
    const silent = setTimeout(() => set({ late: true }), PATIENCE);
    const hear = (e: MessageEvent) => {
      if (e.origin !== PLAYER || e.source !== el.contentWindow || typeof e.data !== "string") return;
      let m: { event?: string; info?: number | { playerState?: number; muted?: boolean } | null } | null;
      try {
        m = JSON.parse(e.data);
      } catch {
        return; // not one of the player's notes
      }
      if (!m || typeof m !== "object") return;
      if (!came) {
        came = true;
        clearTimeout(silent);
        clearInterval(ask);
        set({ here: true });
      }
      if (m.event === "onError") {
        over = true;
        clearTimeout(look);
        return set({ gone: true });
      }
      const info = typeof m.info === "object" ? m.info : null;
      if (info?.muted === true) quiet = true;
      else if (info?.muted === false && quiet) {
        // turned up in the player itself
        quiet = false;
        set({ hushed: false });
      }
      const now = m.event === "onStateChange" ? m.info : info?.playerState;
      if (typeof now !== "number") return;
      state = now;
      if (now === 1) {
        played = true;
        set({ held: false });
      } else if (now === 2 && e.timeStamp - asked.current < 1500) set({ held: true });
    };
    /** Still nothing: on its way (3) it gets a little longer, and otherwise it goes on without its sound. */
    const check = (more: number) => {
      if (played || over) return;
      if (state === 3 && more > 0) {
        look = setTimeout(() => check(more - 1), 1500);
        return;
      }
      tell(el, "mute");
      tell(el, "playVideo");
      set({ hushed: true });
    };
    const start = () => {
      const hello = () => el.contentWindow?.postMessage(JSON.stringify({ event: "listening", id: 1, channel: "widget" }), PLAYER);
      hello();
      clearInterval(ask);
      if (!came) ask = setInterval(hello, 500);
      clearTimeout(look);
      if (navigator.vendor.startsWith("Apple")) look = setTimeout(() => check(2), 2000);
    };
    // Space stops the film and starts it, as on YouTube, unless it is meant for a button or a box
    const key = (e: KeyboardEvent) => {
      if (e.key !== " " || over || !came || e.defaultPrevented || e.metaKey || e.ctrlKey || e.altKey) return;
      if ((e.target as Element | null)?.closest?.("a, button, input, select, textarea, summary")) return;
      e.preventDefault();
      if (!e.repeat) tell(el, state === 1 || state === 3 ? "pauseVideo" : "playVideo");
    };
    window.addEventListener("message", hear);
    window.addEventListener("keydown", key);
    el.addEventListener("load", start);
    return () => {
      clearTimeout(look);
      clearTimeout(silent);
      clearInterval(ask);
      window.removeEventListener("message", hear);
      window.removeEventListener("keydown", key);
      el.removeEventListener("load", start);
    };
  }, [frame, id, set]);
  const speak = () => {
    if (!frame.current) return;
    asked.current = performance.now();
    tell(frame.current, "unMute");
    tell(frame.current, "setVolume", 100);
    set({ hushed: false });
  };
  return { ...(got.id === id ? got : FRESH), speak };
}
const tell = (el: HTMLIFrameElement, func: string, ...args: unknown[]) => el.contentWindow?.postMessage(JSON.stringify({ event: "command", func, args, id: 1, channel: "widget" }), PLAYER);

/** What the site answered for sure, this visit, by what was asked. */
const answers = new Map<string, string | null>();

/**
 * The trailer of the tape in your hand. The shop's own have theirs written
 * down, or have none. For the rest the site looks for one as soon as the
 * tape is picked up, so that it is there by the time the case is open. When
 * nobody could say, it is asked again each time the case is opened.
 */
export function useTrailer(t: Tape, open: boolean): Found {
  const written = isVideoId(t.trailer) ? t.trailer : null;
  const ask = written || t.from === "stock" ? "" : askFor(t);
  const byName = !t.wiki;
  /** `id` is undefined until there is an answer. */
  const [got, setGot] = useState<{ ask: string; id?: string | null; failed?: boolean }>(() => ({ ask, id: answers.get(ask) }));
  const [round, setRound] = useState(0);
  const [was, setWas] = useState(open);
  if (was !== open) {
    setWas(open);
    if (open && got.failed) {
      setGot({ ask });
      setRound(round + 1);
    }
  }
  useEffect(() => {
    if (!ask) return;
    const stop = new AbortController();
    const go = setTimeout(
      () => {
        const had = answers.get(ask);
        if (had !== undefined) return setGot({ ask, id: had });
        fetch(`/api/movies/trailer?${byName ? "link" : "wiki"}=${encodeURIComponent(ask)}`, { signal: stop.signal })
          .then((r) => r.json())
          .then(({ trailer, sure }: { trailer?: unknown; sure?: boolean }) => {
            const id = isVideoId(trailer) ? trailer : null;
            if (sure) answers.set(ask, id);
            return { ask, id, failed: !id && !sure };
          })
          .catch(() => ({ ask, id: null, failed: true }))
          .then((now) => {
            if (!stop.signal.aborted) setGot(now);
          });
      },
      answers.has(ask) || round ? 0 : 350,
    );
    return () => {
      clearTimeout(go);
      stop.abort();
    };
  }, [ask, byName, round]);
  const now = got.ask === ask ? got : null;
  return { id: written ?? now?.id ?? null, looking: !!ask && now?.id === undefined, failed: !!now?.failed };
}
