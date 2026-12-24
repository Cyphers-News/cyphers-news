"use client";

import { useEffect, useEffectEvent, useRef } from "react";
import { miniBtn } from "@/components/form-styles";

/** How far under the screen the end of a list may be when the next page is asked for: two or three phones, so that nobody scrolling catches up with it. In a sheet with a scroller of its own (data-scrolls) it is that scroller's end, and less: most people choose from the first page. */
const AHEAD = "0px 0px 1800px 0px";
const AHEAD_IN_SHEET = "0px 0px 500px 0px";

/**
 * The way to the next page of a list. With `endless` it comes by itself as the
 * end nears, for as long as there is more. The button stays: for whoever goes
 * by keyboard, and for when a page did not come. `stuck` says why, and then
 * nothing is asked for until it is pressed.
 */
export function LoadMore({ onClick, busy, hasMore, endless = false, stuck }: { onClick: () => void; busy: boolean; hasMore: boolean; endless?: boolean; stuck?: string | null }) {
  const end = useRef<HTMLDivElement>(null);
  const next = useEffectEvent(onClick);
  const watching = endless && hasMore && !busy && !stuck;
  useEffect(() => {
    if (!watching || !end.current) return;
    const root = end.current.closest("[data-scrolls]");
    // it answers once when it starts to watch, so a page too short to fill the screen brings the one after it. The document is named
    // for the panel over the calculator: that is a frame, and there nothing is seen ahead unless the frame's own is asked
    const near = new IntersectionObserver((seen) => seen.some((e) => e.isIntersecting) && next(), { root: root ?? document, rootMargin: root ? AHEAD_IN_SHEET : AHEAD });
    near.observe(end.current);
    return () => near.disconnect();
  }, [watching]);
  if (!hasMore) return null;
  return (
    <div ref={end} className="flex flex-col items-center gap-2 pt-3">
      {stuck && (
        <p role="alert" className="m-0 text-small text-danger-text">
          {stuck}
        </p>
      )}
      <button type="button" onClick={onClick} disabled={busy} className={`${miniBtn} h-[2.6em] px-[1.4em] text-small`}>
        {busy ? "Loading…" : stuck ? "Try again" : "More"}
      </button>
    </div>
  );
}
