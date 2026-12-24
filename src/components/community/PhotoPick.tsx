"use client";

import { useCallback, useRef } from "react";
import { PICTURE_RULE } from "@/lib/uploads/rules";
import s from "./message.module.css";

/* The two halves of sending a photo with a message, for the Composer: the button that chooses one, and the one chosen. */

export function PhotoButton({ disabled, onChoose }: { disabled?: boolean; onChoose: (file: File) => void }) {
  const input = useRef<HTMLInputElement>(null);
  return (
    <>
      <button type="button" className={s.pick} disabled={disabled} aria-label="Add a photo" title="Add a photo" onClick={() => input.current?.click()}>
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <rect x="3" y="4.5" width="18" height="15" rx="3" />
          <circle cx="8.6" cy="9.8" r="1.6" />
          <path d="m3.6 17.2 4.6-4 3.1 2.6 4.2-4.3 5 4.6" />
        </svg>
      </button>
      <input
        ref={input}
        type="file"
        accept="image/jpeg,image/png,image/webp,image/gif"
        hidden
        onChange={(e) => {
          const file = e.target.files?.[0];
          // the same photo can be chosen again after it was taken away
          e.target.value = "";
          if (file) onChoose(file);
        }}
      />
    </>
  );
}

/** The photo chosen, small, with the picture rule beside it and an × to take it away. */
export function ChosenPhoto({ file, busy, onDrop }: { file: File; busy: boolean; onDrop: () => void }) {
  const show = useCallback(
    (el: HTMLImageElement | null) => {
      if (!el) return;
      const url = URL.createObjectURL(file);
      el.src = url;
      return () => URL.revokeObjectURL(url);
    },
    [file],
  );
  return (
    <div className={s.chosen}>
      {/* eslint-disable-next-line @next/next/no-img-element -- a file on this device, not one the site serves */}
      <img ref={show} alt="The photo you chose" />
      <span>{PICTURE_RULE}</span>
      <button type="button" className={s.drop} disabled={busy} aria-label="Take the photo away" title="Take the photo away" onClick={onDrop}>
        ×
      </button>
    </div>
  );
}

/** The picture somebody pasted, when it is what they meant to paste: text copied from a document can carry a picture of itself along. */
export function pastedPhoto(data: DataTransfer): File | null {
  const file = [...data.files].find((f) => f.type.startsWith("image/"));
  const text = data.getData("text/plain").trim();
  return file && (!text || text === file.name) ? file : null;
}
