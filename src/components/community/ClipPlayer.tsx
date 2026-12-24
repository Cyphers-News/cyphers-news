"use client";

import { useEffect, useRef, useState, type CSSProperties } from "react";
import { miniBtn } from "@/components/form-styles";
import type { ClipCard } from "@/lib/community/extras";
import { clipLink } from "@/lib/uploads/clips";
import { PlayMark } from "./LinkCardView";
import s from "./post-extra.module.css";

/** 75 → "1:15". */
export function clipLength(seconds: number | null): string | null {
  if (!seconds) return null;
  const t = Math.max(1, Math.round(seconds));
  return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, "0")}`;
}

/**
 * A member's video on a post. Everybody plays it once a moderator has said
 * yes; until then its author can, and the others see its still picture and
 * why. `still` is the post's photo: the video's first good picture.
 */
export function ClipPlayer({ card, still, mine, compact = false }: { card: ClipCard | null; still: string | null; mine: boolean; compact?: boolean }) {
  if (!card || card.state === "refused") return <p className={s.gone}>This video was taken down.</p>;
  const waiting = card.state !== "up";
  // its own shape from the start, so that nothing jumps when it loads; a strange one is held within reason
  const shape = card.width && card.height ? Math.min(2.4, Math.max(0.42, card.width / card.height)) : 16 / 9;
  const box = { className: s.clip, "data-compact": compact || undefined, style: { "--r": shape } as CSSProperties };
  const length = clipLength(card.seconds);
  if (waiting && !mine)
    return (
      <div {...box}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {still && <img src={still} alt="" loading="lazy" data-dim="" />}
        {length && <span className={s.clipLength}>{length}</span>}
        <p className={s.clipNote}>This video is waiting for a moderator.</p>
      </div>
    );
  return (
    <>
      <div {...box}>
        <Player path={card.path} still={still} length={length} />
      </div>
      {waiting && <p className="m-0 text-tiny text-ink-3">Only you can watch this for now. Everybody else can once a moderator has had a look.</p>}
    </>
  );
}

/**
 * The player: its still with a play button, as a link's card has, and the
 * browser's own controls once it plays. The videos are private files: a link
 * to one is asked for as it comes into view and works for about an hour, so
 * when a link has run out by the time somebody presses play, another is
 * asked for and it goes on from the same moment. Nothing of the video itself
 * loads before the press.
 */
function Player({ path, still, length }: { path: string; still: string | null; length: string | null }) {
  const video = useRef<HTMLVideoElement>(null);
  const [src, setSrc] = useState<string | null>(null);
  const [played, setPlayed] = useState(false);
  const [failed, setFailed] = useState(false);
  /** Where to go on from, once a fresh link has loaded. */
  const from = useRef<number | null>(null);

  useEffect(() => {
    const el = video.current;
    if (!el) return;
    let alive = true;
    const seen = new IntersectionObserver(
      ([e]) => {
        if (!e.isIntersecting) return;
        seen.disconnect();
        void clipLink(path).then((link) => {
          if (!alive) return;
          setSrc(link);
          setFailed(!link);
        });
      },
      { rootMargin: "200px" },
    );
    seen.observe(el);
    return () => {
      alive = false;
      seen.disconnect();
    };
  }, [path]);

  // the button that was pressed, Play or Try again, is gone: the keyboard goes on in the player
  useEffect(() => {
    if (played && !failed) video.current?.focus({ preventScroll: true });
  }, [played, failed]);

  async function again() {
    const at = video.current?.currentTime ?? 0;
    const link = await clipLink(path);
    const el = video.current;
    if (!el) return;
    // the same link again: it is the video that will not play here, not the link that ran out
    if (!link || link === src) return setFailed(true);
    from.current = at;
    setSrc(link);
  }

  function retry() {
    setFailed(false);
    from.current = video.current?.currentTime ?? 0;
    if (src) video.current?.load();
    void clipLink(path).then((link) => (link ? setSrc(link) : setFailed(true)));
  }

  return (
    <>
      <video
        ref={video}
        src={src ?? undefined}
        poster={still ?? undefined}
        controls={played && !failed}
        playsInline
        preload="none"
        data-clip=""
        aria-label={length ? `Video, ${length} long` : "Video"}
        onPlay={(e) => {
          // one at a time
          for (const v of document.querySelectorAll<HTMLVideoElement>("video[data-clip]")) if (v !== e.currentTarget) v.pause();
        }}
        onLoadedMetadata={(e) => {
          if (from.current === null) return;
          e.currentTarget.currentTime = from.current;
          from.current = null;
        }}
        onError={() => src && void again()}
        // a press that came before the link, or found the old one dead, still counts when the new one is there
        autoPlay={played}
      />
      {!played && !failed && (
        <button
          type="button"
          className={s.start}
          aria-label={length ? `Play the video, ${length} long` : "Play the video"}
          title="Play"
          onClick={() => {
            setPlayed(true);
            if (src) void video.current?.play().catch(() => undefined);
          }}
        >
          <span className={s.play}>
            <PlayMark />
          </span>
          {length && <span className={s.clipLength}>{length}</span>}
        </button>
      )}
      {failed && (
        <div className={s.clipNote} role="status">
          <p className="m-0 mb-2">This video did not load. Try again, or open Cyphers in another browser.</p>
          {/* the player that had the focus has gone quiet; a video nobody pressed leaves it alone */}
          <button type="button" autoFocus={played} className={`${miniBtn} pointer-coarse:min-h-10`} onClick={retry}>
            Try again
          </button>
        </div>
      )}
    </>
  );
}
