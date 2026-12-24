"use client";

import { useCallback, useEffect, useEffectEvent, useLayoutEffect, useRef, useState, type CSSProperties } from "react";
import { miniBtn } from "@/components/form-styles";
import { findGifs, gifFile, gifName, isFound, splitGif, type Found, type Gif } from "@/lib/community/gifs";
import { GIF_SEARCH, searchGifs, type Offer } from "@/lib/community/klipy";
import { LoadMore } from "./LoadMore";
import { usePaged } from "./use-paged";
import s from "./gif.module.css";
import m from "./message.module.css";

/*
 * GIFs, the site's own (lib/community/gifs.ts) and the ones people know from
 * everywhere (klipy.ts, once the site has a key for that): the button that
 * offers them, the one chosen before it goes, and one in a post, a comment or
 * a message. Whoever asked their device for less movement gets them at rest.
 */

const LESS = "(prefers-reduced-motion: reduce)";

/** "+ GIF" beside the other things a post takes; in a chat (`icon`) a square like the photo's. */
export function GifButton({ gif = null, icon = false, disabled, onChoose }: { gif?: Gif | null; icon?: boolean; disabled?: boolean; onChoose: (gif: Gif) => void }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        type="button"
        disabled={disabled}
        aria-haspopup="dialog"
        aria-label={icon ? "Add a GIF" : undefined}
        title={icon ? "Add a GIF" : undefined}
        className={icon ? `${m.pick} ${s.letters}` : `${miniBtn} whitespace-nowrap pointer-coarse:min-h-10`}
        onClick={() => setOpen(true)}
      >
        {icon ? "GIF" : gif ? "Change GIF" : "+ GIF"}
      </button>
      {open && <GifPicker chosen={gif} onChoose={onChoose} onClose={() => setOpen(false)} />}
    </>
  );
}

/** The tab somebody was on last, for as long as they are here. */
let lastTab: "search" | "ours" = "search";

export function GifPicker({ chosen, onChoose, onClose }: { chosen: Gif | null; onChoose: (gif: Gif) => void; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const search = useRef<HTMLInputElement>(null);
  /** The press began beside the sheet: words marked in the search field with a mouse that lets go out there shut nothing. */
  const downOutside = useRef(false);
  const [tab, setTab] = useState(GIF_SEARCH ? lastTab : "ours");
  const [query, setQuery] = useState("");
  /** The words the search was asked for last: it waits until the typing stops. */
  const [asked, setAsked] = useState("");
  const [calm] = useState(() => matchMedia(LESS).matches || !!(navigator as { connection?: { saveData?: boolean } }).connection?.saveData);
  const ours = findGifs(query);

  useEffect(() => {
    const soon = setTimeout(() => setAsked(query.trim()), 400);
    return () => clearTimeout(soon);
  }, [query]);

  // shut first: while it is open nothing behind it can take the focus the caller hands on
  const leave = () => {
    dialog.current?.close();
    onClose();
  };
  // a button that was pressed in here can go away or be switched off, and the focus is then on the page behind: the keys are still meant for this
  const stray = useEffectEvent((e: KeyboardEvent) => {
    if (dialog.current?.contains(e.target as Node)) return;
    e.stopPropagation();
    if (e.key !== "Escape" || e.isComposing) return;
    e.preventDefault();
    leave();
  });

  // a layout effect: closed before it leaves the page, so the focus goes back to what opened it
  useLayoutEffect(() => {
    const el = dialog.current!;
    const keys = (e: KeyboardEvent) => stray(e);
    el.showModal();
    // the page behind stays where it is: a finger on the tabs or beside the sheet would carry it along. Only for fingers:
    // at a desk the page's scrollbar would go with it, and everything jump aside
    const page = document.documentElement.style;
    const was = page.overflow;
    if (matchMedia("(pointer: coarse)").matches) page.overflow = "hidden";
    // on a phone the keyboard would cover what there is to choose from
    if (matchMedia("(pointer: fine)").matches) search.current?.focus();
    window.addEventListener("keydown", keys, true);
    return () => {
      window.removeEventListener("keydown", keys, true);
      page.overflow = was;
      el.close();
    };
  }, []);
  const choose = (gif: Gif) => {
    leave();
    onChoose(gif);
  };

  return (
    <dialog
      ref={dialog}
      className={s.picker}
      aria-label="Choose a GIF"
      onCancel={leave}
      onPointerDown={(e) => {
        downOutside.current = e.target === e.currentTarget;
      }}
      onClick={(e) => e.target === e.currentTarget && downOutside.current && leave()}
      // the page behind listens for keys as well: Escape closes this alone, and typing is only typing
      onKeyDown={(e) => {
        e.stopPropagation();
        if (e.key === "Escape" && !e.nativeEvent.isComposing) {
          e.preventDefault();
          leave();
        }
      }}
    >
      <div className={s.sheet}>
        <header>
          <h2>Choose a GIF</h2>
          <button type="button" aria-label="Close" onClick={leave}>
            ×
          </button>
        </header>
        {GIF_SEARCH && (
          <div role="tablist" aria-label="Which GIFs" className={s.tabs}>
            {(["search", "ours"] as const).map((k) => (
              <button
                key={k}
                type="button"
                role="tab"
                aria-selected={tab === k}
                onClick={() => {
                  lastTab = k;
                  setTab(k);
                }}
              >
                {k === "search" ? "GIFs" : "Cyphers GIFs"}
              </button>
            ))}
          </div>
        )}
        <input
          ref={search}
          type="search"
          enterKeyHint="search"
          aria-label="Search the GIFs"
          placeholder={tab === "search" ? "Search KLIPY" : "Search: wow, sus, good morning…"}
          maxLength={40}
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={(e) => {
            if (e.key !== "Enter" || e.nativeEvent.isComposing) return;
            // it stands in a form of its own page: Enter must not send that
            e.preventDefault();
            if (tab === "search") setAsked(query.trim());
            else if (query.trim() && ours.length) choose(ours[0]);
          }}
        />
        {tab === "search" ? (
          <Search words={asked} calm={calm} chosen={chosen} onChoose={choose} />
        ) : (
          <>
            <p role="status" className={ours.length ? "sr-only" : s.none}>
              {ours.length ? (query.trim() ? `${ours.length} found` : "") : "Nothing for that. Try wow, sus or proof."}
            </p>
            <ul className={s.grid}>
              {ours.map((g) => (
                <li key={g.id}>
                  <button type="button" aria-label={g.says} aria-pressed={!!chosen && !isFound(chosen) && chosen.id === g.id} onClick={() => choose(g)}>
                    {/* eslint-disable-next-line @next/next/no-img-element -- it moves: next/image would stop it */}
                    <img src={gifFile(g, calm ? "-still" : "-small")} alt="" width={200} height={125} loading="lazy" decoding="async" />
                  </button>
                </li>
              ))}
            </ul>
          </>
        )}
      </div>
    </dialog>
  );
}

const urlOf = (o: Offer) => o.url;

/** What the GIF search has for some words, or what is popular today: all of it, in its order, in rows as wide as the sheet, with more as the end nears. */
function Search({ words, calm, chosen, onChoose }: { words: string; calm: boolean; chosen: Gif | null; onChoose: (gif: Gif) => void }) {
  const list = usePaged<Offer>(
    useCallback((cursor: unknown) => searchGifs(words, Number(cursor ?? 1)), [words]),
    urlOf,
  );
  const first = list.busy && !list.rows.length;
  const rows = useRef<HTMLDivElement>(null);
  return (
    <>
      <p role="status" className={first || list.rows.length ? "sr-only" : s.none}>
        {first ? "Looking…" : list.rows.length ? "" : (list.error ?? "Nothing for that. Try another word.")}
      </p>
      {list.error && !list.rows.length && (
        <button
          type="button"
          className={`${miniBtn} self-start pointer-coarse:min-h-10`}
          onClick={() => {
            // this button goes at once: the next Tab is for the first of what comes
            rows.current?.focus({ preventScroll: true });
            list.reload();
          }}
        >
          Try again
        </button>
      )}
      {/* a new search starts at its top */}
      <div key={words} ref={rows} tabIndex={-1} className={s.scroll} data-scrolls="">
        <ul className={s.rows} aria-busy={first}>
          {first
            ? WAITING.map((r, i) => <li key={i} style={{ "--r": r } as CSSProperties} aria-hidden="true" />)
            : list.rows.map(({ small, still, first: blur, ...gif }) => (
                <li key={gif.url} style={{ "--r": ratio(gif) } as CSSProperties}>
                  <button type="button" aria-label={gifName(gif)} aria-pressed={!!chosen && isFound(chosen) && chosen.url === gif.url} onClick={() => onChoose(gif)} style={blur ? { backgroundImage: `url(${blur})` } : undefined}>
                    {/* eslint-disable-next-line @next/next/no-img-element -- it moves, and stays with the GIF search */}
                    <img src={(calm && still) || small} alt="" width={gif.wide} height={gif.high} loading="lazy" decoding="async" />
                  </button>
                </li>
              ))}
        </ul>
        <LoadMore onClick={list.more} busy={list.busy} hasMore={list.hasMore} stuck={list.stuck} endless />
      </div>
      <p className={s.credit}>Powered by KLIPY</p>
    </>
  );
}

/** Boxes in the shapes GIFs mostly have, while the first ones are on their way. */
const WAITING = [1.78, 1, 1.33, 1, 1.78, 1.33, 0.8, 1.78, 1.33, 1.78, 1, 1.33];
/** Its shape, width by height. A strangely long or tall one is cut to fit a row or a phone. */
const ratio = (g: Found) => Math.round(Math.min(3, Math.max(0.5, g.wide / g.high)) * 1000) / 1000;
/** The box one is shown in: `wide` across and `high` high at the most. Ours are all of one shape, which the styles know. */
const box = (g: Gif, wide: number, high = wide * 1.1): CSSProperties | undefined => (isFound(g) ? { aspectRatio: ratio(g), width: Math.round(Math.min(wide, high * ratio(g))) } : undefined);

/** The one chosen, before it goes, with an × to take it off. */
export function ChosenGif({ gif, busy, onDrop }: { gif: Gif; busy?: boolean; onDrop: () => void }) {
  return (
    <div className={s.chosen} style={box(gif, 200, 130)}>
      <Picture gif={gif} />
      <button type="button" disabled={busy} aria-label="Take off the GIF" title="Take off the GIF" onClick={onDrop}>
        ×
      </button>
    </div>
  );
}

/** What a message says: its words as the caller shows them, and its GIF under them. */
export function WordsAndGif({ body, className }: { body: string; className: string }) {
  const { words, gif } = splitGif(body);
  return (
    <>
      {words && <div className={className}>{words}</div>}
      {gif && <GifView gif={gif} />}
    </>
  );
}

/** One in a post, a comment or a message. A press stops it, or starts it again. */
export function GifView({ gif }: { gif: Gif }) {
  /** null until it is pressed: until then the device's own setting decides. */
  const [moving, setMoving] = useState<boolean | null>(null);
  return (
    <button type="button" className={s.gif} data-stopped={moving === false || undefined} data-moving={moving || undefined} style={box(gif, 280)} aria-label={gifName(gif)} title="Stop or start it" onClick={() => setMoving(!(moving ?? !matchMedia(LESS).matches))}>
      <Picture gif={gif} moving={moving} />
      <i aria-hidden="true" />
    </button>
  );
}

/** One in a line about a message: small, and no button. */
export function GifThumb({ gif, className }: { gif: Gif; className?: string }) {
  return isFound(gif) ? (
    <span className={`${s.thumb} ${className ?? ""}`} style={box(gif, 128)}>
      <Picture gif={gif} />
    </span>
  ) : (
    <picture>
      <source media={LESS} srcSet={gifFile(gif, "-still")} />
      <img src={gifFile(gif, "-small")} alt={`GIF: ${gif.says}`} width={200} height={125} loading="lazy" decoding="async" className={className} />
    </picture>
  );
}

function Picture({ gif, moving = null }: { gif: Gif; moving?: boolean | null }) {
  // no key, no GIF search: then nothing is fetched from there either, not even for a code written by hand
  if (isFound(gif) && !GIF_SEARCH) return <span className={s.gone}>GIF</span>;
  return isFound(gif) ? (
    // by its address: that one did not load says nothing about the one chosen after it
    <Theirs key={gif.url} gif={gif} moving={moving} />
  ) : (
    <picture>
      {moving === null && <source media={LESS} srcSet={gifFile(gif, "-still")} />}
      <img src={gifFile(gif, moving === false ? "-still" : "")} alt={`GIF: ${gif.says}`} width={400} height={250} loading="lazy" decoding="async" />
    </picture>
  );
}

/** One from the GIF search, straight from where it is kept. There is no picture of it at rest: its first moment is drawn over it, for when it is stopped and for whoever asked for less movement. */
function Theirs({ gif, moving }: { gif: Found; moving: boolean | null }) {
  const img = useRef<HTMLImageElement>(null);
  const rest = useRef<HTMLCanvasElement>(null);
  const [gone, setGone] = useState(false);
  const draw = () => {
    const from = img.current;
    const to = rest.current;
    if (!from?.naturalWidth || !to) return;
    to.width = from.naturalWidth;
    to.height = from.naturalHeight;
    to.getContext("2d")?.drawImage(from, 0, 0);
  };
  // it may have come before the page was listening
  useEffect(draw, [moving]);
  if (gone) return <span className={s.gone}>This GIF didn’t load</span>;
  return (
    <span className={s.theirs} data-moving={moving || undefined} data-stopped={moving === false || undefined}>
      {/* eslint-disable-next-line @next/next/no-img-element -- it moves, and is theirs to keep */}
      <img ref={img} src={gif.url} alt={gifName(gif)} width={gif.wide} height={gif.high} loading="lazy" decoding="async" onLoad={draw} onError={() => setGone(true)} />
      <canvas ref={rest} aria-hidden="true" />
      <small aria-hidden="true">KLIPY</small>
    </span>
  );
}
