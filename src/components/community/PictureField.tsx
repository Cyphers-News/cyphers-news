"use client";

import { useEffect, useRef, useState } from "react";
import { miniBtn } from "@/components/form-styles";
import { framePhoto } from "@/lib/uploads/frame-photo";
import { PICTURE_RULE } from "@/lib/uploads/rules";
import s from "./post-extra.module.css";

const IMAGE_TYPES = "image/png,image/jpeg,image/webp,image/gif";

/*
 * One picture for something a member writes on Sync: a post
 * (UpdatesSection.tsx) or a comment (PostFeedback.tsx). Chosen, framed, and
 * shown small with the picture rule before it goes. PhotoPress is how a
 * comment's photo looks once it is there.
 */

export type Picture = ReturnType<typeof usePicture>;

export function usePicture() {
  const [held, setHeld] = useState<{ file: File; url: string } | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const turn = useRef(0);
  // the small copy goes when another takes its place, and with the box
  useEffect(() => {
    if (held) return () => URL.revokeObjectURL(held.url);
  }, [held]);

  async function pick(file: File) {
    const mine = ++turn.current;
    try {
      const framed = await framePhoto(file, "post");
      if (!framed || mine !== turn.current) return;
      setHeld({ file: framed, url: URL.createObjectURL(framed) });
      setProblem(null);
    } catch (e) {
      if (mine !== turn.current) return;
      setHeld(null);
      setProblem((e as Error).message);
    }
  }
  function drop() {
    turn.current++;
    setHeld(null);
    setProblem(null);
  }
  return { file: held?.file ?? null, url: held?.url ?? null, problem, pick, drop };
}

/** "+ Picture", or another word where it is a photo. */
export function PictureButton({ picture, what = "picture", disabled }: { picture: Picture; what?: "picture" | "photo"; disabled?: boolean }) {
  const input = useRef<HTMLInputElement>(null);
  return (
    <>
      <input
        ref={input}
        type="file"
        accept={IMAGE_TYPES}
        className="hidden"
        aria-label={`Choose a ${what}`}
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = "";
          if (file) void picture.pick(file);
        }}
      />
      <button type="button" disabled={disabled} onClick={() => input.current?.click()} className={`${miniBtn} pointer-coarse:min-h-10`}>
        {picture.file ? `Change ${what}` : `+ ${what[0].toUpperCase()}${what.slice(1)}`}
      </button>
    </>
  );
}

/** The picture that is about to go, with an × to take it off and the rule for pictures under it. Nothing while there is none. */
export function PicturePreview({ picture, what = "picture", small = false }: { picture: Picture; what?: "picture" | "photo"; small?: boolean }) {
  if (!picture.url) return null;
  return (
    <div className="flex flex-col gap-2 min-w-0">
      <div className={s.held}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={picture.url} alt={`The ${what} you are about to send`} className={s.heldStill} style={small ? { maxHeight: 160 } : undefined} />
        <button type="button" onClick={picture.drop} aria-label={`Remove the ${what}`} title={`Remove the ${what}`} className={s.off}>
          ×
        </button>
      </div>
      <p className="m-0 text-tiny text-ink-3">{PICTURE_RULE}</p>
    </div>
  );
}

/** A photo in a comment: small in the talk, and large over the page when it is pressed. */
export function PhotoPress({ src, by }: { src: string; by: string }) {
  const large = useRef<HTMLDialogElement>(null);
  const [open, setOpen] = useState(false);
  const [gone, setGone] = useState(false);
  const alt = `Photo from ${by}`;
  useEffect(() => {
    if (open) large.current?.showModal();
  }, [open]);
  if (gone) return <p className="m-0 mt-2 text-small text-ink-3">This photo is no longer here.</p>;
  return (
    <>
      <button type="button" className={s.photo} aria-label={`${alt}. See it large`} title="See it large" aria-haspopup="dialog" onClick={() => setOpen(true)}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={src} alt={alt} loading="lazy" onError={() => setGone(true)} />
      </button>
      {open && (
        // Escape, the × and a press anywhere close it, and the focus goes back to the small one
        <dialog ref={large} className={s.large} aria-label={alt} onClose={() => setOpen(false)} onClick={(e) => e.currentTarget.close()}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={src} alt={alt} />
          <button type="button" aria-label="Close the photo">
            ×
          </button>
        </dialog>
      )}
    </>
  );
}
