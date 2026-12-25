"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { DetailedReading } from "@/lib/tarot/reading";
import { makeShareCard, type ReadingPicture } from "./share-card";

/** The cards are still turning over when a reading lands: the picture waits until they are down. */
const AFTER_MS = 1600;

/** Runs something when the browser has nothing better to do (Safari has no idle callback, so there it just waits a little longer). */
function whenIdle(run: () => void): () => void {
  let idle = 0;
  const t = window.setTimeout(() => {
    if ("requestIdleCallback" in window) idle = window.requestIdleCallback(run, { timeout: 3000 });
    else run();
  }, AFTER_MS);
  return () => {
    window.clearTimeout(t);
    if (idle) window.cancelIdleCallback(idle);
  };
}

/** What a picture was made of: another reading, or another line over its title, is another picture. */
type Of = { reading: DetailedReading; kicker: string };

/**
 * The picture of a reading, made once in the background so the download
 * button can show the real thing in small, and handed as it is to the pop-up that saves it.
 * `small` is null until it is ready. A press before that makes it at once.
 */
export function usePicture(reading: DetailedReading, kicker: string): { small: string | null; make: () => Promise<ReadingPicture> } {
  const kept = useRef<(Of & { file: Promise<ReadingPicture> }) | null>(null);
  const [ready, setReady] = useState<(Of & { small: string }) | null>(null);

  const make = useCallback(() => {
    const had = kept.current;
    if (had && had.reading === reading && had.kicker === kicker) return had.file;
    const file = makeShareCard(reading, kicker);
    kept.current = { reading, kicker, file };
    // one that failed is not kept, nor one with a card's art missing (a weak signal at that moment): the next press makes it again
    const settle = (made: ReadingPicture | null) => {
      if (kept.current?.file !== file) return;
      if (made?.whole) setReady({ reading, kicker, small: made.small });
      else kept.current = null;
    };
    file.then(settle, () => settle(null));
    return file;
  }, [reading, kicker]);

  // the button works without its little picture, and the pop-up says what went wrong
  useEffect(() => whenIdle(() => void make().catch(() => {})), [make]);

  return { small: ready && ready.reading === reading && ready.kicker === kicker ? ready.small : null, make };
}
