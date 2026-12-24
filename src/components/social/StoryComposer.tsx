"use client";
import {framePhoto} from "@/lib/uploads/frame-photo";


import { useEffect, useRef, useState } from "react";
import { EarnsChip } from "@/components/community/EarnsChip";
import { alertClass, fieldLabel, hintClass, inputClass, labelClass, primaryBtn } from "@/components/form-styles";
import { NotSetUp } from "@/lib/social/api";
import { sayEarned } from "@/lib/social/earned";
import { BACKGROUNDS, MAX_WORDS, stories, takesComments, type Background } from "@/lib/social/stories";
import { PICTURE_RULE } from "@/lib/uploads/rules";
import s from "./social.module.css";
import st from "./stories.module.css";

const PHOTO_TYPES = "image/png,image/jpeg,image/webp";

/**
 * Share a story: a photo (with a line under it, if you like) or a few words
 * on a ground. It stays up for 24 hours, for every member or for your
 * friends only. The preview is the story as others will see it.
 */
export function StoryComposer({ onClose, onPosted }: { onClose: () => void; onPosted: () => void }) {
  const [mode, setMode] = useState<"photo" | "words">("photo");
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [words, setWords] = useState("");
  const [bg, setBg] = useState<Background>("night");
  const [audience, setAudience] = useState<"members" | "friends">("members");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const input = useRef<HTMLInputElement>(null);
  const shown = useRef<string | null>(null);

  // that members can comment on a story, and what one earns, is only said once the database has both
  const [round, setRound] = useState(false);
  useEffect(() => {
    let alive = true;
    void takesComments().then((yes) => alive && setRound(yes));
    return () => {
      alive = false;
    };
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);
  // the preview's object address is let go when the sheet closes
  useEffect(
    () => () => {
      if (shown.current) URL.revokeObjectURL(shown.current);
    },
    [],
  );

  const selection = useRef(0);
  async function pick(f: File | undefined) {
    const ticket = ++selection.current;
    if (f)
      try {
        const framed=await framePhoto(f,"story");if(!framed)return;f=framed;
      } catch (e) {
        if (ticket === selection.current) {
          void pick(undefined);
          setError((e as Error).message);
        }
        return;
      }
    if (ticket !== selection.current) return;
    if (shown.current) URL.revokeObjectURL(shown.current);
    shown.current = f ? URL.createObjectURL(f) : null;
    setFile(f ?? null);
    setPreview(shown.current);
    setError(null);
  }

  async function post() {
    setError(null);
    setBusy(true);
    try {
      const id = await stories.post({ words, file: mode === "photo" ? file : null, bg, audience });
      onPosted();
      sayEarned(stories.timeOf(id));
    } catch (e) {
      setError(e instanceof NotSetUp ? "Stories aren't switched on yet." : (e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  const over = words.length > MAX_WORDS;
  const empty = mode === "photo" ? !file : !words.trim();

  return (
    <>
      <div className={s.scrim} aria-hidden="true" onClick={onClose} />
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="story-sheet-title"
        className={`${s.page} ${st.wrap} ${s.glass} ${s.sheet}`}
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className={s.eyebrow}>Up for 24 hours</p>
            <h2 id="story-sheet-title" className="display m-0 mt-2 text-[2.1rem] leading-none">
              New story
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="bg-transparent border-0 text-ink-3 hover:text-ink-1 text-[1.4rem] leading-none cursor-pointer p-1"
          >
            ×
          </button>
        </div>

        <div role="radiogroup" aria-label="Kind of story" className={`${st.seg} self-start`}>
          <button type="button" role="radio" aria-checked={mode === "photo"} onClick={() => setMode("photo")}>
            Photo
          </button>
          <button type="button" role="radio" aria-checked={mode === "words"} onClick={() => setMode("words")}>
            Words
          </button>
        </div>

        <div className={`${st.preview} ${mode === "words" ? st.ground : ""}`} data-bg={mode === "words" ? bg : undefined}>
          {mode === "photo" ? (
            preview ? (
              <>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={preview} alt="" aria-hidden="true" className={st.photoBack} />
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={preview} alt="Your photo" className={st.photo} />
                {words.trim() && <p className={`${st.caption} m-0`}>{words.trim()}</p>}
              </>
            ) : (
              <button type="button" className={st.pick} onClick={() => input.current?.click()}>
                <span>
                  <span className="block text-[2rem] leading-none mb-2" aria-hidden="true">
                    +
                  </span>
                  Choose a photo
                </span>
              </button>
            )
          ) : (
            <p className={`${st.words} m-0`}>{words.trim() || "Say something"}</p>
          )}
        </div>

        <input ref={input} type="file" accept={PHOTO_TYPES} className="hidden" onChange={(e) => {const file=e.target.files?.[0];e.target.value="";if(file)void pick(file)}} />
        {mode === "photo" && preview && (
          <button
            type="button"
            className="self-center bg-transparent border-0 p-0 text-small text-ink-2 hover:text-ink-1 underline cursor-pointer"
            onClick={() => input.current?.click()}
          >
            Change photo
          </button>
        )}

        {mode === "words" && (
          <div role="radiogroup" aria-label="Background" className={st.swatches}>
            {BACKGROUNDS.map((b) => (
              <button
                key={b.key}
                type="button"
                role="radio"
                aria-checked={bg === b.key}
                aria-label={b.label}
                title={b.label}
                data-bg={b.key}
                className={`${st.swatch} ${st.ground} ${bg === b.key ? st.swatchOn : ""}`}
                onClick={() => setBg(b.key)}
              />
            ))}
          </div>
        )}

        <label className={labelClass}>
          <span className={fieldLabel}>{mode === "photo" ? "A line under it (optional)" : "Your words"}</span>
          <textarea
            className={`${inputClass} min-h-[70px] resize-y`}
            maxLength={MAX_WORDS + 20}
            value={words}
            onChange={(e) => setWords(e.target.value)}
            placeholder={mode === "photo" ? "What's going on" : "What's on your mind"}
          />
          <span className={`num text-micro ${over ? "text-danger-text" : "text-ink-4"}`}>
            {words.length}/{MAX_WORDS}
          </span>
        </label>

        <div className="flex flex-wrap items-center gap-3">
          <span className={fieldLabel}>Who sees it</span>
          <div role="radiogroup" aria-label="Who sees it" className={st.seg}>
            <button type="button" role="radio" aria-checked={audience === "members"} onClick={() => setAudience("members")}>
              Members
            </button>
            <button type="button" role="radio" aria-checked={audience === "friends"} onClick={() => setAudience("friends")}>
              Friends only
            </button>
          </div>
        </div>

        {mode === "photo" && <p className={`${hintClass} m-0`}>Photos resize automatically. {PICTURE_RULE}</p>}
        <p className={`${hintClass} m-0`}>
          {audience === "friends"
            ? "Only your friends see it in Stories."
            : "Every signed-in member sees it, unless your profile is private: then only your friends do."}{" "}
          {round && "Everybody who sees it can comment on it, and sees the comments. "}
          You can see who watched while your story is live. It comes down after 24 hours, and its photo is deleted within a day after that. Like any picture online, a photo can
          be saved or passed on by anyone who sees it.
        </p>
        {error && <p className={`${alertClass} m-0`}>{error}</p>}
        <div className="flex flex-wrap items-center gap-3">
          <button type="button" className={primaryBtn} onClick={() => void post()} disabled={busy || empty || over}>
            {busy ? "Sharing…" : "Share story"}
          </button>
          {round && <EarnsChip what="story" />}
        </div>
      </div>
    </>
  );
}
