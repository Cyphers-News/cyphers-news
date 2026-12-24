"use client";
import { previewNotice } from "@/lib/social/preview-notices";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { previewFeedback } from "@/lib/community/posts";
import { NotSetUp } from "@/lib/social/api";
import { streams, when, type Slot } from "@/lib/social/streams";
import { alertClass, fieldLabel, hintClass, inputClass, labelClass, primaryBtn } from "@/components/form-styles";
import s from "./social.module.css";

/**
 * Book a slot: a title and a few lines on the show. The slot is held for
 * this member until an admin approves or declines the pitch; declining frees
 * it again. Guests are invited afterwards, under Your streams.
 */
export function BookSheet({
  userId,
  slot,
  onClose,
  onSent,
}: {
  userId: string;
  slot: Slot;
  onClose: () => void;
  onSent: () => void;
}) {
  const [title, setTitle] = useState("");
  const [pitch, setPitch] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const first = useRef<HTMLInputElement>(null);

  useEffect(() => {
    first.current?.focus();
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    if (!title.trim()) return setError("Give your stream a title.");
    if (previewFeedback) {
      previewNotice(
        userId,
        "stream_submitted",
        title.trim(),
        undefined,
        [when(slot.starts_at, { end: slot.ends_at }), pitch.trim()].join("\n"),
      );
      onSent();
      return;
    }
    setBusy(true);
    try {
      await streams.book(slot.id, title.trim(), pitch.trim() || null);
      onSent();
    } catch (err) {
      setError(err instanceof NotSetUp ? "Booking opens soon: Livestream isn't switched on yet." : (err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <div className={s.scrim} aria-hidden="true" onClick={onClose} />
      <div role="dialog" aria-modal="true" aria-labelledby="book-sheet-title" className={`${s.page} ${s.glass} ${s.sheet}`}>
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className={s.eyebrow}>Livestream</p>
            <h2 id="book-sheet-title" className="display m-0 mt-2 text-[2.1rem] leading-none">
              Book this slot
            </h2>
            <p className="num m-0 mt-2 text-small text-ink-2">{when(slot.starts_at, { end: slot.ends_at })}</p>
            {slot.note && <p className="m-0 mt-1 text-tiny text-ink-3">{slot.note}</p>}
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

        <form className="flex flex-col gap-3" onSubmit={submit} noValidate>
          <label className={labelClass}>
            <span className={fieldLabel}>Title</span>
            <input
              ref={first}
              className={inputClass}
              maxLength={90}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="What the stream is called"
            />
          </label>
          <label className={labelClass}>
            <span className={fieldLabel}>Your pitch</span>
            <textarea
              className={`${inputClass} min-h-[110px] resize-y`}
              maxLength={600}
              value={pitch}
              onChange={(e) => setPitch(e.target.value)}
              placeholder="What you'll cover, and who it's for"
            />
          </label>
          {error && <p className={`${alertClass} m-0`}>{error}</p>}
          <p className={`${hintClass} m-0`}>
            An admin reads every pitch before a stream goes on the schedule. You can hold two bookings at a time.
          </p>
          <div className="flex flex-wrap items-center gap-3">
            <button type="submit" className={primaryBtn} disabled={busy}>
              {busy ? "Sending…" : previewFeedback ? "Test pitch locally" : "Send my pitch"}
            </button>
          </div>
        </form>
      </div>
    </>
  );
}
