"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { inputClass, miniBtn } from "@/components/form-styles";
import type { LinkCard, NewExtra } from "@/lib/community/extras";
import { lookUpLink } from "@/lib/links/client";
import { addressesIn, asAddress } from "@/lib/links/in-words";
import { whyNot } from "@/lib/links/known";
import { CLIP_ACCEPT, uploadClip, type ReadyClip } from "@/lib/uploads/clips";
import { clipLength } from "./ClipPlayer";
import { LinkCardView } from "./LinkCardView";
import s from "./post-extra.module.css";

/*
 * What the post box (UpdatesSection.tsx) holds besides the words and the
 * picture: a link from YouTube, X or Instagram, or a video, one at a time. A
 * web address in the words is taken out of them and becomes the card, since
 * the chat rules refuse addresses in words.
 */

export type Held =
  /** The one-line field for an address; `says` is what went wrong with it, and `never` that trying the same again can't help. */
  | { kind: "field"; address: string; says: string | null; never?: boolean }
  | { kind: "looking"; address: string }
  | { kind: "link"; card: LinkCard }
  /** A video on its way; `part` is how much has gone, null while it is still being read. */
  | { kind: "sending"; part: number | null }
  | { kind: "clip"; clip: ReadyClip; still: string };

/** Why an address can't be shared, and what to do then; null when it can. */
const refusal = (address: string) => {
  const no = whyNot(new URL(address));
  return no && `${no} Press Cancel to go on without a link.`;
};

/* -------------------------------------------------------------- what is held */

/** What goes with the post, once it is ready to go. */
export const asExtra = (h: Held | null): NewExtra | null => (h?.kind === "link" ? { link: h.card.url } : h?.kind === "clip" ? { clip: h.clip.id } : null);
/** Whether the post has to wait for it. */
export const onItsWay = (h: Held | null) => h?.kind === "looking" || h?.kind === "sending";

export function useHeld() {
  const [held, setHeld] = useState<Held | null>(null);
  /** That a video did not go up. It stays news when a link in the words comes instead; another video, the field for a link and the post going end it. */
  const [problem, setProblem] = useState<string | null>(null);
  const work = useRef<AbortController | null>(null);
  const still = held?.kind === "clip" ? held.still : null;
  useEffect(() => {
    if (still) return () => URL.revokeObjectURL(still);
  }, [still]);
  // a box that goes away stops what it was sending
  useEffect(() => () => work.current?.abort(), []);

  /** Whatever was under way stops: this comes instead. */
  function begin(): AbortSignal {
    work.current?.abort();
    work.current = new AbortController();
    return work.current.signal;
  }

  /** Look at an address. One that can't be shared goes into the field, which says so at once: nobody is asked about it. */
  async function look(address: string) {
    const signal = begin();
    const no = refusal(address);
    if (no) return setHeld({ kind: "field", address, says: no, never: true });
    setHeld({ kind: "looking", address });
    try {
      const card = await lookUpLink(address, signal);
      if (!signal.aborted) setHeld({ kind: "link", card });
    } catch (e) {
      // back in the field, where it can be put right
      if (!signal.aborted) setHeld({ kind: "field", address, says: (e as Error).message });
    }
  }

  async function film(file: File) {
    const signal = begin();
    setProblem(null);
    setHeld({ kind: "sending", part: null });
    try {
      const clip = await uploadClip(file, (part) => !signal.aborted && setHeld({ kind: "sending", part }), signal);
      if (!signal.aborted) setHeld({ kind: "clip", clip, still: URL.createObjectURL(clip.poster) });
    } catch (e) {
      if (signal.aborted) return;
      setHeld(null);
      setProblem((e as Error).message);
    }
  }

  /** The field for an address, opened or typed in. */
  function field(address = "", says: string | null = null, never = false) {
    setProblem(null);
    setHeld({ kind: "field", address, says, never });
  }
  /** What is in the field, looked at if it can be shared. If not, all of it stays there with what is wrong, marked, so that the next one takes its place. */
  const add = (typed: string): boolean => {
    const whole = asAddress(typed);
    const all = addressesIn(typed);
    // as it stands, or the one that can be shared among what came along with it
    const good = whole && !refusal(whole) ? [whole] : all.filter((a) => !refusal(a));
    if (good.length === 1) {
      void look(good[0]);
      return true;
    }
    const first = all[0] ?? whole;
    field(typed, good.length ? "One link in a post. Leave only one of them here." : ((first && refusal(first)) ?? "That is not a link. Copy the address of a video, post or profile and paste it here."), true);
    const input = document.getElementById("post-address") as HTMLInputElement | null;
    input?.focus();
    input?.select();
    return false;
  };
  const drop = () => {
    begin();
    setProblem(null);
    setHeld(null);
  };
  return { held, problem, look, film, field, add, drop };
}
export type HeldExtra = ReturnType<typeof useHeld>;

/** "+ Video". */
export function VideoButton({ extra, disabled }: { extra: HeldExtra; disabled?: boolean }) {
  const input = useRef<HTMLInputElement>(null);
  return (
    <>
      <input
        ref={input}
        type="file"
        accept={CLIP_ACCEPT}
        className="hidden"
        aria-label="Choose a video"
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = "";
          if (file) void extra.film(file);
        }}
      />
      <button type="button" disabled={disabled} title="Up to 3 minutes and 50 MB" onClick={() => input.current?.click()} className={`${miniBtn} pointer-coarse:min-h-10`}>
        + Video
      </button>
    </>
  );
}

/** What is said aloud as it changes; the bar's every step is not. */
function aloud(h: Held | null): string {
  switch (h?.kind) {
    case "looking":
      return "Looking at the link.";
    case "link":
      return `Link added: ${h.card.title || h.card.site}`;
    case "sending":
      return h.part === null ? "Getting your video ready." : "Sending your video.";
    case "clip":
      return "Your video is ready to post.";
    default:
      return "";
  }
}

/** The link or the video under the words, from the field for an address to the card. `done` hands the focus back to the words. */
export function HeldView({ extra, disabled, done }: { extra: HeldExtra; disabled: boolean; done: () => void }) {
  const { held } = extra;
  const kind = held?.kind;
  const panel = useRef<HTMLDivElement>(null);
  // the button that chose the video goes, and so does the Cancel beside the bar: the keyboard goes on from what came instead
  useEffect(() => {
    if ((kind === "sending" || kind === "clip") && (!document.activeElement || document.activeElement === document.body)) panel.current?.focus({ preventScroll: true });
  }, [kind]);
  const off = () => {
    extra.drop();
    done();
  };
  const cancel = (
    <button type="button" className={`${miniBtn} pointer-coarse:min-h-10`} onClick={off}>
      Cancel
    </button>
  );
  return (
    <>
      <span role="status" className="sr-only">
        {aloud(held)}
      </span>
      {held?.kind === "field" && <AddressField extra={extra} held={held} disabled={disabled} done={done} cancel={cancel} />}
      {held?.kind === "looking" && <OnItsWay words={`Looking at ${new URL(held.address).hostname.replace(/^www\./, "")}…`} label="Looking at the link" part={null} cancel={cancel} />}
      {held?.kind === "link" && (
        <div className={s.held}>
          <LinkCardView card={held.card} compact />
          <button type="button" className={s.off} aria-label="Take off the link" title="Take off the link" disabled={disabled} onClick={off}>
            ×
          </button>
        </div>
      )}
      {(held?.kind === "sending" || held?.kind === "clip") && (
        <div ref={panel} tabIndex={-1} role="group" aria-label="Your video" className="flex flex-col gap-2 min-w-0 outline-none">
          {held.kind === "sending" ? (
            <OnItsWay
              words={held.part === null ? "Getting your video ready…" : held.part < 0.99 ? `Sending your video… ${Math.round(held.part * 100)}%` : "Nearly there…"}
              label="Sending your video"
              part={held.part !== null && held.part < 0.99 ? held.part : null}
              cancel={cancel}
            />
          ) : (
            <>
              <div className={s.held}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={held.still} alt="A picture from your video" className={s.heldStill} />
                <span className={s.clipLength} style={{ right: "auto", left: 8 }}>
                  ▶ {clipLength(held.clip.seconds)}
                </span>
                <button type="button" className={s.off} aria-label="Take off the video" title="Take off the video" disabled={disabled} onClick={off}>
                  ×
                </button>
              </div>
              {held.clip.state === "waiting" && <p className="m-0 text-tiny text-ink-3">A moderator has a look before everybody else can watch it.</p>}
            </>
          )}
        </div>
      )}
    </>
  );
}

/** What is being done, how far it is (null while nothing can be counted), and a way to stop it. */
function OnItsWay({ words, label, part, cancel }: { words: string; label: string; part: number | null; cancel: ReactNode }) {
  return (
    <div className="flex flex-col gap-2 max-w-[560px]">
      <div className="flex items-center justify-between gap-3">
        <span className="text-small text-ink-2 min-w-0 truncate">{words}</span>
        {cancel}
      </div>
      <div
        className={s.bar}
        role="progressbar"
        aria-label={label}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={part === null ? undefined : Math.round(part * 100)}
        data-busy={part === null || undefined}
      >
        <i style={part === null ? undefined : { transform: `scaleX(${part})` }} />
      </div>
    </div>
  );
}

/** The one-line field for an address, with what went wrong under it. While a post is on its way nothing new goes in: the field leaves with the post. */
function AddressField({ extra, held: { address, says, never }, disabled, done, cancel }: { extra: HeldExtra; held: Extract<Held, { kind: "field" }>; disabled: boolean; done: () => void; cancel: ReactNode }) {
  return (
    <form
      className="flex flex-col gap-2 max-w-[560px]"
      onSubmit={(e) => {
        e.preventDefault();
        if (address.trim() && extra.add(address)) done();
      }}
      onKeyDown={(e) => {
        if (e.key !== "Escape") return;
        e.stopPropagation();
        extra.drop();
        done();
      }}
    >
      <div className="flex flex-wrap items-center gap-2">
        <input
          id="post-address"
          // opened by its button it is what comes next; one that came back with a problem leaves the typing alone
          autoFocus={!says}
          type="text"
          inputMode="url"
          enterKeyHint="go"
          autoCapitalize="none"
          autoCorrect="off"
          autoComplete="off"
          spellCheck={false}
          maxLength={2000}
          aria-label="YouTube, X or Instagram link"
          aria-invalid={!!says}
          aria-describedby={says ? "post-address-problem" : undefined}
          placeholder="YouTube, X or Instagram"
          value={address}
          readOnly={disabled}
          onChange={(e) => extra.field(e.target.value)}
          className={`${inputClass} flex-1 basis-64 min-w-0`}
        />
        <button className={`${miniBtn} pointer-coarse:min-h-10`} disabled={disabled || !address.trim()}>
          {says && !never ? "Try again" : "Add"}
        </button>
        {cancel}
      </div>
      {says && (
        <p id="post-address-problem" role="alert" className="m-0 text-small text-danger-text">
          {says}
        </p>
      )}
    </form>
  );
}
