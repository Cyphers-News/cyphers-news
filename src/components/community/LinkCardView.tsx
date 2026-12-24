"use client";

import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { miniBtn } from "@/components/form-styles";
import { linkPicture, type LinkCard, type LinkKind } from "@/lib/community/extras";
import s from "./post-extra.module.css";

/*
 * A link on a post, as a card of what the page says about itself (the
 * site's server read it). A video on YouTube and a post on X or Instagram can
 * also open in the card's place, but only when somebody presses: until then
 * nothing at all is asked of them, and the picture is the site's own copy. A
 * player's address is built from the kind and the ref alone, and the ref has
 * to have the shape the database holds it to (link_cards_ref in
 * 20261223210000_social_round.sql).
 */

/** How big a player is: a film's shape, a phone's, or so many pixels high and at most so many wide. */
type Shape = "wide" | "tall" | { high: number; most: number };
type Kind = {
  name: string;
  ref: RegExp;
  src: (ref: string) => string;
  shape: (url: string) => Shape;
  /** The picture's own shape, and how wide the card is with it. */
  picture?: { shape: string; most: number };
  /** Where the player says from how tall it turned out. */
  tells?: string;
};

const PLAYERS: Record<Exclude<LinkKind, "page">, Kind> = {
  youtube: {
    name: "YouTube",
    ref: /^[A-Za-z0-9_-]{11}$/,
    src: (r) => `https://www.youtube-nocookie.com/embed/${r}?autoplay=1&rel=0`,
    // a Short keeps its own address (lib/links/known.ts), and stands upright
    shape: (url) => (/^https:\/\/www\.youtube\.com\/shorts\//.test(url) ? "tall" : "wide"),
  },
  instagram: {
    name: "Instagram",
    ref: /^(p|reel)\/[A-Za-z0-9_-]{5,20}$/,
    src: (r) => `https://www.instagram.com/${r}/embed`,
    shape: () => ({ high: 640, most: 400 }),
    picture: { shape: "1 / 1", most: 400 },
    tells: "https://www.instagram.com",
  },
  tweet: {
    name: "X",
    ref: /^[0-9]{1,20}$/,
    src: (r) => `https://platform.twitter.com/embed/Tweet.html?id=${r}&theme=dark&dnt=true`,
    shape: () => ({ high: 320, most: 550 }),
    tells: "https://platform.twitter.com",
  },
};

type Player = Omit<Kind, "ref" | "src" | "shape"> & { src: string; shape: Shape };

/** The player a card may open, or null: a page, a site that is not taken any more, or a ref that is not in the shape it must be. */
function playerOf(card: LinkCard): Player | null {
  const k = (PLAYERS as Partial<Record<LinkKind, Kind>>)[card.kind];
  return k && card.ref && k.ref.test(card.ref) ? { ...k, src: k.src(card.ref), shape: k.shape(card.url) } : null;
}

/** Where the card goes, and whose address that really is. Null for anything but https. */
function whereTo(url: string): { href: string; host: string } | null {
  try {
    const u = new URL(url);
    return u.protocol === "https:" ? { href: u.href, host: u.hostname.replace(/^www\./, "") } : null;
  } catch {
    return null;
  }
}

const AWAY = { target: "_blank", rel: "noopener noreferrer nofollow ugc" } as const;

/** A link's card. `compact`: the small one, in a quoted post. */
export function LinkCardView({ card, compact = false }: { card: LinkCard; compact?: boolean }) {
  const [playing, setPlaying] = useState(false);
  const to = whereTo(card.url);
  if (!to) return null;
  const player = playerOf(card);
  const picture = linkPicture(card);
  if (!player) return <Page card={card} to={to} picture={picture} compact={compact} />;
  if (card.kind === "tweet") return <Tweet card={card} href={to.href} picture={picture} player={player} compact={compact} />;

  // a site that told us nothing leaves a card with its name, once
  const called = card.title || card.author;
  const title = called || `On ${player.name}`;
  const row = !playing && (compact || !picture);
  const wide = player.shape === "wide" ? 560 : player.shape === "tall" ? 340 : player.shape.most;
  const most = playing ? wide : row ? 560 : (player.picture?.most ?? 560);
  return (
    <div
      className={s.link}
      data-row={row || undefined}
      data-compact={compact || undefined}
      style={{ "--most": `${most}px`, "--shape": player.picture?.shape } as CSSProperties}
    >
      {playing ? (
        <Frame player={player} title={called ? `${called}, on ${player.name}` : title} />
      ) : (
        <button type="button" className={s.shot} aria-label={called ? `Play here: ${called}, from ${player.name}` : `Play here, from ${player.name}`} title="Play here" onClick={() => setPlaying(true)}>
          {picture && <Picture src={picture} />}
          <span className={s.play}>
            <PlayMark />
          </span>
        </button>
      )}
      <div className={s.facts}>
        <span className={s.title}>{title}</span>
        <span className={s.from}>
          {card.title && <span className={s.by}>{[card.author, player.name].filter(Boolean).join(" · ")}</span>}
          <a className={s.open} href={to.href} {...AWAY}>
            Open on {player.name} ↗
          </a>
        </span>
      </div>
    </div>
  );
}

/** A playlist, a channel, a profile, or a video that plays on YouTube only: the whole card is the link, and the real host is always on it. */
function Page({ card, to, picture, compact }: { card: LinkCard; to: { href: string; host: string }; picture: string | null; compact: boolean }) {
  // a channel's or a member's picture is a small square one: it stands at the side
  const row = compact || !/\/(?:watch|playlist)\?|\/(?:shorts|clip|post)\//.test(card.url);
  return (
    <a className={s.link} data-row={row || undefined} data-compact={compact || undefined} href={to.href} {...AWAY}>
      {picture && (
        <span className={s.shot} style={{ "--shape": "1.91" } as CSSProperties}>
          <Picture src={picture} />
        </span>
      )}
      <span className={s.facts}>
        <span className={s.title}>{card.title || to.host}</span>
        {card.words && !compact && <span className={s.words}>{card.words}</span>}
        <span className={s.from} data-near="">
          <span className={s.host}>{card.title ? to.host : "Open the page"} ↗</span>
          {card.author && <span className={s.by}>{card.author}</span>}
        </span>
      </span>
    </a>
  );
}

/** A post from X: its words set as a quote, and the real thing in their place when it is asked for. */
function Tweet({ card, href, picture, player, compact }: { card: LinkCard; href: string; picture: string | null; player: Player; compact: boolean }) {
  const [shown, setShown] = useState(false);
  const handle = card.handle ? `@${card.handle.replace(/^@/, "")}` : null;
  const words = card.words || card.title;
  const open: ReactNode = (
    <a className={s.open} href={href} {...AWAY}>
      Open on X ↗
    </a>
  );
  if (shown)
    return (
      <div className={s.link} style={{ "--most": "550px" } as CSSProperties}>
        <Frame player={player} title={`A post on X by ${card.author || handle || "somebody"}`} />
        <div className={s.facts}>
          <span className={s.from}>{open}</span>
        </div>
      </div>
    );
  return (
    <figure className={`${s.link} ${s.tweet}`} data-compact={compact || undefined} style={{ "--most": "550px" } as CSSProperties}>
      <figcaption className={s.tweetWho}>
        <strong>{card.author || handle || "A post on X"}</strong>
        {card.author && handle && <span>{handle}</span>}
      </figcaption>
      {words && <blockquote className={s.tweetWords}>{words}</blockquote>}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {picture && !compact && <img src={picture} alt="" loading="lazy" className={s.tweetPicture} />}
      <div className={s.tweetEnd}>
        {!compact && (
          <button type="button" className={`${miniBtn} pointer-coarse:min-h-10`} onClick={() => setShown(true)}>
            Show it from X
          </button>
        )}
        {open}
      </div>
    </figure>
  );
}

/** The height a player says it has: X's way of saying it, and Instagram's. */
function heightIn(data: unknown): number | null {
  try {
    const d = typeof data === "string" ? JSON.parse(data) : data;
    const x = d?.["twttr.embed"];
    const h = x?.method === "twttr.private.resize" ? x.params?.[0]?.height : d?.type === "MEASURE" ? d.details?.height : null;
    return typeof h === "number" && Number.isFinite(h) && h > 0 ? h : null;
  } catch {
    return null;
  }
}

/** The player itself. One that says how tall it is is believed only from its own address and from this very frame, and only within reason. */
function Frame({ player, title }: { player: Player; title: string }) {
  const frame = useRef<HTMLIFrameElement>(null);
  const [high, setHigh] = useState<number | null>(null);
  const { tells, shape } = player;
  // the button that was pressed is gone: the keyboard goes on in the player
  useEffect(() => {
    frame.current?.focus({ preventScroll: true });
  }, []);
  useEffect(() => {
    if (!tells) return;
    const heard = (e: MessageEvent) => {
      if (e.origin !== tells || e.source !== frame.current?.contentWindow) return;
      const h = heightIn(e.data);
      if (h) setHigh(Math.round(Math.min(1200, Math.max(140, h))));
    };
    window.addEventListener("message", heard);
    return () => window.removeEventListener("message", heard);
  }, [tells]);
  return (
    // YouTube refuses to play for a page that does not say where it is: the referrer policy stays
    <iframe
      ref={frame}
      className={s.frame}
      style={typeof shape === "string" ? { aspectRatio: shape === "wide" ? "16 / 9" : "9 / 16" } : { height: high ?? shape.high }}
      src={player.src}
      title={title}
      allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
      allowFullScreen
      referrerPolicy="strict-origin-when-cross-origin"
    />
  );
}

/** A copy of the page's picture. One that is gone leaves its dark place, not a torn corner. */
function Picture({ src }: { src: string }) {
  const [gone, setGone] = useState(false);
  if (gone) return null;
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={src} alt="" loading="lazy" onError={() => setGone(true)} />;
}

export function PlayMark({ size = 22 }: { size?: number }) {
  return (
    <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" fill="currentColor">
      <path d="M8 4.8v14.4a.8.8 0 0 0 1.2.7l11.6-7.2a.8.8 0 0 0 0-1.4L9.2 4.1A.8.8 0 0 0 8 4.8Z" />
    </svg>
  );
}
