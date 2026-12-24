"use client";

import { useEffect } from "react";

/** Call `fn` now and again every `ms`, skipping ticks while the tab is hidden. `fn` should be stable (useCallback). */
export function usePoll(fn: () => unknown, ms: number) {
  useEffect(() => {
    void fn();
    const t = setInterval(() => {
      if (document.visibilityState === "visible") void fn();
    }, ms);
    return () => clearInterval(t);
  }, [fn, ms]);
}
