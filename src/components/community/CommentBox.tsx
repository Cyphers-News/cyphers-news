"use client";

import { useEffect, useRef, useState, type FormEvent, type RefObject } from "react";
import { inputClass, miniBtn, primaryBtn } from "@/components/form-styles";
import { Avatar } from "@/components/ui";
import { roomBeside, withGif, type Gif } from "@/lib/community/gifs";
import { EarnsChip } from "./EarnsChip";
import { ChosenGif, GifPicker } from "./GifPick";
import { PictureButton, PicturePreview, type Picture } from "./PictureField";
import type { Me } from "./UpdatesSection";
import { useAboveKeyboard } from "./use-above-keyboard";

/** What the database takes, a GIF's words with them. */
const MOST = 500;

/**
 * Where a comment is written, under a post. It is one line until somebody
 * goes into it, by a press or by the keyboard: then it is the whole box, with
 * the cursor in it already, since it is the same field all along. Left empty,
 * it folds again. An answer to a comment (`onCancel`) has the same box, whole
 * from the start. The words and what goes with them, a photo or a GIF, are
 * kept by the caller.
 */
export function CommentBox({
  id,
  field,
  label,
  placeholder,
  words,
  setWords,
  picture,
  photos,
  gif,
  setGif,
  me = null,
  earns = null,
  sendLabel,
  busy,
  sending,
  refused,
  onSend,
  onCancel,
}: {
  id?: string;
  field?: RefObject<HTMLTextAreaElement | null>;
  label: string;
  placeholder: string;
  words: string;
  setWords: (words: string) => void;
  picture: Picture;
  /** A photo can go with it. */
  photos: boolean;
  gif: Gif | null;
  setGif: (gif: Gif | null) => void;
  /** The member's own picture beside it, where the page has it. */
  me?: Me | null;
  /** What it earns, when it earns anything. */
  earns?: "comment" | "reply" | null;
  sendLabel: string;
  busy: boolean;
  /** This one is on its way. */
  sending: boolean;
  /** Why it was not taken. */
  refused: string | null;
  /** Sends it, and calls `taken` as the words leave the box. */
  onSend: (taken: () => void) => Promise<unknown>;
  onCancel?: () => void;
}) {
  const answer = !!onCancel;
  const [inside, setInside] = useState(false);
  const [picking, setPicking] = useState(false);
  const own = useRef<HTMLTextAreaElement>(null);
  const area = field ?? own;
  const go = useRef<HTMLButtonElement>(null);
  const empty = !words.trim() && !picture.file && !gif;
  const whole = answer || inside || !empty;
  const over = withGif(words, gif).length - MOST;
  const wrong = refused ?? picture.problem ?? (over > 0 ? `Too long with the GIF, by ${over}.` : null);
  const box = useAboveKeyboard<HTMLFormElement>(wrong, whole);

  // left empty it folds, but never while something else is being pressed: that would move away from under the finger
  useEffect(() => {
    if (!inside || answer) return;
    const form = box.current;
    let pressing = false;
    // a press on + Photo takes the cursor out of the words in some browsers, and nobody has left
    let within = false;
    const look = () => {
      if (pressing || within || form?.contains(document.activeElement) || document.querySelector("dialog[open]")) return;
      setInside(false);
    };
    const soon = () => void setTimeout(look);
    const down = (e: PointerEvent) => {
      pressing = true;
      within = !!form?.contains(e.target as Node);
    };
    const up = () => {
      pressing = false;
      soon();
    };
    const typed = () => {
      within = false;
    };
    window.addEventListener("pointerdown", down, true);
    window.addEventListener("pointerup", up, true);
    window.addEventListener("pointercancel", up, true);
    window.addEventListener("keydown", typed, true);
    form?.addEventListener("focusout", soon);
    return () => {
      window.removeEventListener("pointerdown", down, true);
      window.removeEventListener("pointerup", up, true);
      window.removeEventListener("pointercancel", up, true);
      window.removeEventListener("keydown", typed, true);
      form?.removeEventListener("focusout", soon);
    };
  }, [inside, answer, box]);

  // a chosen photo makes it taller: Send stays on the screen
  const chosen = picture.url;
  useEffect(() => {
    const still = chosen ? box.current?.querySelector<HTMLImageElement>('img[src^="blob:"]') : null;
    void still
      ?.decode()
      .catch(() => undefined)
      .then(() => box.current?.scrollIntoView({ block: "nearest" }));
  }, [chosen, box]);
  useEffect(() => {
    if (gif) box.current?.scrollIntoView({ block: "nearest" });
  }, [gif, box]);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (busy || empty || over > 0) return;
    // Send is off while it goes, and the browser then forgets the keyboard was on it: it goes on in the words
    const keyed = !!(e.nativeEvent as SubmitEvent).submitter?.matches(":focus-visible");
    await onSend(() => {
      if (keyed) return;
      // said: a phone's keyboard goes down, and what was just written is there to see
      area.current?.blur();
      setInside(false);
    });
    if (keyed) requestAnimationFrame(() => document.activeElement === document.body && area.current?.focus({ preventScroll: true }));
  }

  return (
    <form ref={box} id={id} className="flex items-start gap-2.5 scroll-mb-24 desk:scroll-mb-4" onFocus={(e) => !e.target.closest("[data-quick], dialog") && setInside(true)} onSubmit={(e) => void submit(e)}>
      {me && (
        // on the narrowest phones the line needs the room
        <span className="shrink-0 pt-[6px] max-[374px]:hidden">
          <Avatar src={me.avatar} name={me.name} size={30} />
        </span>
      )}
      <div className="flex-1 min-w-0 flex flex-col gap-2">
        <div className="relative flex">
          <textarea
            ref={area}
            autoFocus={answer}
            rows={1}
            aria-label={label}
            placeholder={placeholder}
            maxLength={roomBeside(gif, MOST)}
            readOnly={sending}
            // folded there are no words in it, at the most some empty lines
            value={whole ? words : ""}
            onChange={(e) => setWords(e.target.value)}
            className={`${inputClass} pointer-coarse:text-[16px] ${whole ? "resize-y [field-sizing:content] min-h-20 max-h-64" : `h-[42px]! resize-none overflow-hidden whitespace-nowrap ${earns ? "pr-[128px] max-[340px]:placeholder:text-[14px]" : "pr-[60px]"}`}`}
          />
          {!whole && (
            <span className="absolute inset-y-0 right-2 flex items-center gap-1.5 pointer-events-none">
              {/* a GIF without a word: this press, and the picker it opens, leave the line folded until there is something in it */}
              <button
                type="button"
                data-quick
                aria-haspopup="dialog"
                aria-label="Comment with a GIF"
                title="Comment with a GIF"
                disabled={busy}
                onClick={() => setPicking(true)}
                className="pointer-events-auto relative h-7 px-2 rounded-ctrl border border-line-ctrl bg-raised font-display text-[0.95rem] leading-none tracking-[0.04em] text-ink-2 hover:text-primary hover:border-line-lime-strong cursor-pointer after:absolute after:-inset-y-2 after:-inset-x-1 after:content-['']"
              >
                GIF
              </button>
              {earns && <EarnsChip what={earns} />}
            </span>
          )}
        </div>
        <PicturePreview picture={picture} what="photo" small />
        {gif && (
          <ChosenGif
            gif={gif}
            busy={busy}
            onDrop={() => {
              setGif(null);
              // back to the words; on a phone that would throw the keyboard up
              if (matchMedia("(pointer: fine)").matches) area.current?.focus({ preventScroll: true });
            }}
          />
        )}
        {/* only out of sight while it is folded: a photo is still being chosen when the box has lost the cursor */}
        <div className={whole ? "flex flex-wrap items-center gap-2" : "hidden"}>
          {photos && !gif && <PictureButton picture={picture} what="photo" disabled={busy} />}
          {!picture.file && (
            <button type="button" aria-haspopup="dialog" className={`${miniBtn} pointer-coarse:min-h-10`} disabled={busy} onClick={() => setPicking(true)}>
              {gif ? "Change GIF" : "+ GIF"}
            </button>
          )}
          {wrong && (
            <span role="alert" className="flex-1 basis-40 min-w-0 text-tiny text-danger-text leading-[1.4]">
              {wrong}
            </span>
          )}
          {answer && (
            <button type="button" className={`${miniBtn} ml-auto pointer-coarse:min-h-10`} disabled={busy} onClick={onCancel}>
              Cancel
            </button>
          )}
          {/* with Cancel there too, a phone has no room for all of it in one row: Send gets the whole of the next */}
          <span className={`flex items-center gap-2 ${answer ? "max-[440px]:w-full" : "ml-auto"}`}>
            {earns && <EarnsChip what={earns} />}
            <button ref={go} className={`${primaryBtn} min-h-10 ${answer ? "max-[440px]:flex-1" : ""}`} disabled={busy || empty || over > 0}>
              {sending ? "Sending…" : sendLabel}
            </button>
          </span>
        </div>
      </div>
      {picking && (
        <GifPicker
          chosen={gif}
          onClose={() => setPicking(false)}
          onChoose={(g) => {
            setGif(g);
            // it can go as it is: the next press sends it
            requestAnimationFrame(() => go.current?.focus({ preventScroll: true }));
          }}
        />
      )}
    </form>
  );
}
