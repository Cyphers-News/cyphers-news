"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { CYPHER_BY_NAME } from "@/lib/cyphers/engine";
import { emptyTally, CORE_REACTIONS, type Reaction, type ReactionCounts } from "@/lib/community/types";
import { isOnline, timeAgo } from "@/lib/community/time";
import { checkPhoto } from "@/lib/uploads/photo-header";
import { Avatar } from "@/components/ui";
import { miniBtn } from "@/components/form-styles";
import { AlmanacLink } from "@/components/almanac/AlmanacLink";
import { roomBeside, type Gif } from "@/lib/community/gifs";
import { ChosenGif, GifButton } from "./GifPick";
import { ChosenPhoto, pastedPhoto, PhotoButton } from "./PhotoPick";

/** A rail of pills on glass: the one on is filled lime with a ◆ before it, the rest are plain words. */
export function Tabs<T extends string>({ value, onChange, items, label }: { value: T; onChange: (v: T) => void; items: { key: T; label: string; count?: number; tint?: string }[]; label: string }) {
  return (
    <div role="tablist" aria-label={label} className="inline-flex w-fit max-w-full self-start flex-wrap items-center gap-1 p-[5px] rounded-full bg-well border border-line-soft glass">
      {items.map((it) => {
        const on = value === it.key;
        return (
          <button
            key={it.key}
            role="tab"
            type="button"
            aria-selected={on}
            onClick={() => onChange(it.key)}
            className={`inline-flex items-center gap-[0.5em] h-9 px-[1.1em] rounded-full border-0 text-small leading-none whitespace-nowrap cursor-pointer ${
              on ? "bg-primary text-on-primary font-semibold shadow-glow" : "bg-transparent text-ink-2 hover:text-ink-1 hover:bg-raised"
            }`}
            style={it.tint && on ? { background: `linear-gradient(180deg, color-mix(in srgb, ${it.tint} 55%, white), ${it.tint})`, boxShadow: `0 0 22px -4px ${it.tint}` } : undefined}
          >
            {!on && it.tint && <span aria-hidden="true" className="w-1.5 h-1.5 rounded-full" style={{ background: it.tint, boxShadow: `0 0 6px ${it.tint}` }} />}
            {on && (
              <span aria-hidden="true" className="text-[0.7em]">
                ◆
              </span>
            )}
            {it.label}
            {it.count ? <span className={`num text-[0.8em] ${on ? "text-on-primary/70" : "text-ink-3"}`}>{it.count}</span> : null}
          </button>
        );
      })}
    </div>
  );
}

/** The head of a page: a mono eyebrow with the ◆, then the title in Bebas Neue, with a soft lime glow so it reads over the rain. */
/** `beside`: a short line set next to the title rather than under it (Dex). `kicker`: the small line over the title, left out where a page needs none. */
export function PageHead({ kicker, title, beside, children }: { kicker?: string; title: string; beside?: ReactNode; children?: ReactNode }) {
  const h1 = <h1 className="display m-0 text-[clamp(2.75rem,6vw,4.5rem)] leading-[0.9] [text-shadow:var(--glow-text)] [text-wrap:balance]">{title}</h1>;
  return (
    <div className="flex flex-wrap items-end justify-between gap-4">
      <div className="min-w-0">
        {kicker ? (
          <p className="eyebrow m-0 mb-3 flex items-center gap-[0.7em]">
            <span aria-hidden="true" className="text-primary">
              ◆
            </span>
            {kicker}
          </p>
        ) : null}
        {beside ? (
          <div className="flex flex-wrap items-end gap-x-5 gap-y-2">
            {h1}
            <div className="min-w-0 max-w-[24em] pb-[0.35em] text-small text-ink-3 leading-[1.4]">{beside}</div>
          </div>
        ) : (
          h1
        )}
      </div>
      {children}
    </div>
  );
}

export function Notice({ tone = "info", children }: { tone?: "info" | "bad" | "ok"; children: ReactNode }) {
  const cls = tone === "bad" ? "border-danger-border bg-danger-bg text-danger-text" : tone === "ok" ? "border-ok-border bg-ok-bg text-ok-text" : "border-line-lime bg-panel text-ink-2";
  return (
    <p role={tone === "bad" ? "alert" : undefined} className={`m-0 rounded-tile border text-small px-4 py-3 leading-[1.45] ${cls}`}>
      {children}
    </p>
  );
}

export function Empty({ children }: { children: ReactNode }) {
  return <p className="m-0 rounded-tile border border-dashed border-line-lime px-4 py-7 text-center text-small text-ink-3">{children}</p>;
}

/**
 * The shape of a list that is on its way: a few rows the size of the ones
 * that will replace them, pulsing. A reader sees where things will land
 * instead of a word, and the page does not jump when the rows arrive.
 * `lines` is the bars in a row: two for a card with a name and a body, one
 * for a plain list.
 */
export function Skeleton({ rows = 3, lines = 2, bare }: { rows?: number; lines?: number; bare?: boolean }) {
  return (
    <div role="status" aria-label="Loading" className="flex flex-col gap-2 animate-pulse">
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className={`flex flex-col gap-2 ${bare ? "py-1" : "surface-tile px-4 py-3"}`}>
          <div className="h-[0.75em] w-[34%] rounded-full bg-raised" />
          {lines > 1 && <div className="h-[0.75em] w-[72%] rounded-full bg-raised" />}
          {lines > 2 && <div className="h-[0.75em] w-[55%] rounded-full bg-raised" />}
        </div>
      ))}
      <span className="sr-only">Loading…</span>
    </div>
  );
}

/** The name and picture of a member, linking to their page. */
export function MemberLink({ id, name, avatar, size = 22, online, muted, children }: { id: string; name: string; avatar?: string | null; size?: number; online?: string | null | boolean; muted?: boolean; children?: ReactNode }) {
  const on = typeof online === "boolean" ? online : isOnline(online);
  return (
    <Link href={`/members/${id}` as never} className={`inline-flex items-center gap-[0.5em] no-underline ${muted ? "text-ink-2" : "text-ink-1"} hover:text-primary min-w-0`}>
      <span className="relative shrink-0">
        <Avatar src={avatar} name={name} size={size} />
        {on && <span aria-label="Online" title="Online" className="absolute -right-[1px] -bottom-[1px] w-[8px] h-[8px] rounded-full bg-primary border border-page-base shadow-glow" />}
      </span>
      <span className="truncate">{name}</span>
      {children}
    </Link>
  );
}

/** A cypher's name in its own colour, with the value when there is one. The value links into the Almanac when the book has the number. */
export function CypherTag({ name, value }: { name: string | null; value?: number | null }) {
  if (!name) return null;
  const colour = CYPHER_BY_NAME.get(name)?.colour;
  return (
    <span className="inline-flex items-baseline gap-[0.35em] whitespace-nowrap text-tiny" style={{ color: colour }}>
      {value !== null && value !== undefined && (
        <AlmanacLink value={value} cipher={name} className="text-inherit">
          <b className="num text-small">{value}</b>
        </AlmanacLink>
      )}
      <span className={colour ? "" : "text-ink-3"}>{name}</span>
    </span>
  );
}

export function When({ iso, className = "" }: { iso: string | null | undefined; className?: string }) {
  if (!iso) return null;
  return (
    <time dateTime={iso} title={new Date(iso).toLocaleString("en-GB")} suppressHydrationWarning className={`text-tiny text-ink-4 whitespace-nowrap ${className}`}>
      {timeAgo(iso)}
    </time>
  );
}

/**
 * The four reactions with their counts, as chips. The ones the viewer gave
 * are lit; pressing toggles, with the count moving at once and put back if
 * the database says no.
 */
export function ReactionBar({ counts, onToggle, compact, disabled }: { counts: ReactionCounts[string] | undefined; onToggle: (r: Reaction, on: boolean) => Promise<void>; compact?: boolean; disabled?: boolean }) {
  const [busy, setBusy] = useState<Reaction | null>(null);
  const c = counts ?? emptyTally();
  return (
    <span className={`inline-flex items-center ${compact ? "gap-[3px]" : "gap-1"}`} role="group" aria-label="Reactions">
      {CORE_REACTIONS.map((r) => {
        const mine = !!c.mine[r.key];
        const n = c[r.key];
        return (
          <button
            key={r.key}
            type="button"
            disabled={disabled || busy !== null}
            aria-pressed={mine}
            title={`${r.label}${n ? ` · ${n}` : ""}`}
            onClick={async () => {
              setBusy(r.key);
              try {
                await onToggle(r.key, !mine);
              } finally {
                setBusy(null);
              }
            }}
            className={`inline-flex items-center gap-[0.35em] rounded-full border px-[0.7em] py-[0.25em] text-tiny leading-control cursor-pointer disabled:cursor-default ${
              mine ? "border-line-lime-strong bg-lime-soft text-ink-1" : n ? "border-line-ctrl bg-raised text-ink-2 hover:bg-raised-hover" : "border-transparent bg-transparent text-ink-4 hover:text-ink-2 hover:bg-raised"
            }`}
          >
            <span aria-hidden="true">{r.glyph}</span>
            {n ? <span className="num">{n}</span> : null}
          </button>
        );
      })}
    </span>
  );
}

/** Apply a toggle to a counts record locally, so the page does not wait on the round trip. */
export function bumpCounts(counts: ReactionCounts[string] | undefined, r: Reaction, on: boolean): ReactionCounts[string] {
  const c = counts ?? emptyTally();
  const had = !!c.mine[r];
  if (had === on) return c;
  return { ...c, [r]: Math.max(0, c[r] + (on ? 1 : -1)), mine: { ...c.mine, [r]: on } };
}

/**
 * A textarea with a counter and the pre-check's verdict, for chat and forum.
 * With `onPhoto` it takes a photo as well, chosen or pasted; `photo` is the
 * one chosen, and words are then the sender's choice (the caller's `problem`
 * lets an empty box through). `onGif` and `gif` are the same for one of the
 * site's moving reactions: a message has a photo or a GIF, the last one
 * chosen. `earns` is for what sending it earns, an EarnsChip: it stands over
 * Send.
 */
export function Composer({
  value,
  onChange,
  onSend,
  max,
  placeholder,
  problem,
  busy,
  sendLabel = "Send",
  replyTo,
  onCancelReply,
  multiline = false,
  rows = 2,
  photo = null,
  onPhoto,
  gif = null,
  onGif,
  earns,
}: {
  value: string;
  onChange: (v: string) => void;
  onSend: () => void;
  max: number;
  placeholder: string;
  problem: string | null;
  busy: boolean;
  sendLabel?: string;
  replyTo?: { name: string; body: string } | null;
  onCancelReply?: () => void;
  multiline?: boolean;
  rows?: number;
  photo?: File | null;
  onPhoto?: (photo: File | null) => void;
  gif?: Gif | null;
  onGif?: (gif: Gif | null) => void;
  earns?: ReactNode;
}) {
  const root = useRef<HTMLDivElement>(null);
  const area = useRef<HTMLTextAreaElement>(null);
  /** The words with the buttons beside them. */
  const line = useRef<HTMLDivElement>(null);
  const [badPhoto, setBadPhoto] = useState<string | null>(null);
  // Send goes off while it sends, and the keyboard with it: back to the words, but on a phone that would throw its keys up
  const sent = useRef(false);
  useEffect(() => {
    if (busy || !sent.current) return;
    sent.current = false;
    if (document.activeElement === document.body && matchMedia("(pointer: fine)").matches) area.current?.focus({ preventScroll: true });
  }, [busy]);
  // a chosen photo or GIF makes this taller: keep the words and Send on the screen, above all where there is not room for everything
  useEffect(() => {
    if (!photo && !gif) return;
    root.current?.scrollIntoView({ block: "nearest" });
    line.current?.scrollIntoView({ block: "nearest" });
  }, [photo, gif]);
  const choose = async (file: File) => {
    try {
      await checkPhoto(file, true);
      setBadPhoto(null);
      onGif?.(null);
      onPhoto?.(file);
      // on to the words; on a phone that would throw the keyboard up over the photo just chosen
      if (matchMedia("(pointer: fine)").matches) area.current?.focus({ preventScroll: true });
    } catch (e) {
      setBadPhoto((e as Error).message);
    }
  };
  const chooseGif = (next: Gif) => {
    setBadPhoto(null);
    onPhoto?.(null);
    onGif?.(next);
    if (matchMedia("(pointer: fine)").matches) area.current?.focus({ preventScroll: true });
  };
  const typed = value.trim().length > 0;
  // a GIF goes as a few words of its own, which count
  const room = roomBeside(gif, max);
  const wrong = badPhoto ?? (gif && value.length > room ? `Too long with the GIF: ${room} characters at most` : typed || gif ? problem : null);
  return (
    <div ref={root} className="flex flex-col gap-1 scroll-mb-24 desk:scroll-mb-4">
      {replyTo && (
        <p className="m-0 flex items-center gap-2 text-tiny text-ink-3 border-l-2 border-line-lime-strong pl-2">
          <span className="truncate">
            Replying to <b className="text-ink-2">{replyTo.name}</b>: {replyTo.body}
          </span>
          <button type="button" aria-label="Cancel reply" onClick={onCancelReply} className="ml-auto bg-transparent border-0 p-0 text-ink-3 hover:text-ink-1 cursor-pointer pointer-coarse:min-w-10 pointer-coarse:min-h-10">
            ×
          </button>
        </p>
      )}
      {photo && (
        <ChosenPhoto
          file={photo}
          busy={busy}
          onDrop={() => {
            onPhoto?.(null);
            area.current?.focus({ preventScroll: true });
          }}
        />
      )}
      {gif && (
        <ChosenGif
          gif={gif}
          busy={busy}
          onDrop={() => {
            onGif?.(null);
            area.current?.focus({ preventScroll: true });
          }}
        />
      )}
      {/* on a phone the words get a row of their own: beside all the buttons there is hardly room for one */}
      <div ref={line} className={`flex items-end gap-2 scroll-mb-5 ${onGif ? "max-[420px]:flex-wrap" : ""}`}>
        {onPhoto && <PhotoButton disabled={busy} onChoose={(file) => void choose(file)} />}
        {onGif && <GifButton icon gif={gif} disabled={busy} onChoose={chooseGif} />}
        <textarea
          ref={area}
          value={value}
          onChange={(e) => {
            setBadPhoto(null);
            onChange(e.target.value);
          }}
          onPaste={(e) => {
            const file = onPhoto && !busy ? pastedPhoto(e.clipboardData) : null;
            if (!file) return;
            e.preventDefault();
            void choose(file);
          }}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing && (!multiline || e.metaKey || e.ctrlKey)) {
              e.preventDefault();
              if (!busy && !problem) onSend();
            }
          }}
          rows={rows}
          maxLength={max + 50}
          placeholder={photo || gif ? "Add a few words…" : placeholder}
          aria-invalid={!!problem && typed}
          className={`flex-1 min-w-0 rounded-tile bg-well border border-line-ctrl text-ink-1 font-medium text-small pointer-coarse:text-[16px] px-[0.9em] py-[0.6em] leading-[1.4] outline-none hover:border-line-ctrl-strong focus:border-primary focus:shadow-focus aria-invalid:border-danger-border resize-y ${onGif ? "max-[420px]:order-first max-[420px]:basis-full" : ""}`}
        />
        <span className={`shrink-0 flex flex-col items-center gap-1.5 ${onGif ? "max-[420px]:flex-row max-[420px]:ml-auto" : ""}`}>
          {earns}
          <button
            type="button"
            onClick={() => {
              sent.current = true;
              onSend();
            }}
            disabled={busy || !!problem}
            className={`${miniBtn} h-[2.4em] pointer-coarse:min-h-10 px-[1.1em] text-small`}
          >
            {busy ? "…" : sendLabel}
          </button>
        </span>
      </div>
      <p className="m-0 flex justify-between text-micro text-ink-4">
        <span className={wrong && !(busy && photo) ? "text-danger-text" : ""}>
          {busy && photo ? "Sending your photo…" : wrong ?? (typed ? (multiline ? "Enter for a new line · ⌘/Ctrl + Enter to send" : "Enter sends, Shift+Enter for a new line") : "Plain text only: no links, emails or phone numbers")}
        </span>
        <span className={`num ${value.length > room ? "text-danger-text" : ""}`}>
          {value.length}/{room}
        </span>
      </p>
      {onPhoto && (
        <span role="status" className="sr-only">
          {busy && photo ? "Sending your photo…" : badPhoto}
        </span>
      )}
    </div>
  );
}

/** A yes/no that takes two presses, in place. */
export function Confirm({
  label,
  confirm,
  onConfirm,
  danger,
  className,
  title,
}: {
  label: string;
  confirm: string;
  onConfirm: () => void | Promise<void>;
  danger?: boolean;
  className?: string;
  /** What the button does, for a label that is only a symbol (it is read out and shown on hover). */
  title?: string;
}) {
  const [armed, setArmed] = useState(false);
  const [busy, setBusy] = useState(false);
  return (
    <button
      type="button"
      disabled={busy}
      title={title}
      aria-label={title && !armed && !busy ? title : undefined}
      onBlur={() => setArmed(false)}
      onClick={async () => {
        if (!armed) return setArmed(true);
        setBusy(true);
        try {
          await onConfirm();
        } finally {
          setBusy(false);
          setArmed(false);
        }
      }}
      className={className ?? `${miniBtn} ${danger ? "text-danger-text hover:text-danger-text" : ""}`}
    >
      {busy ? "…" : armed ? confirm : label}
    </button>
  );
}

/** The quorum rule, in a sentence, for anywhere reactions are explained. */
export const QUORUM_NOTE = "A phrase that three other members react to (or two, when one is the CCRU 📖) is put forward for the phrase database.";
