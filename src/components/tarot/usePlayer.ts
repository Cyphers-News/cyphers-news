"use client";

import { useCallback, useEffect, useMemo, useState } from "react";

/**
 * Where the player stands (Player.tsx): the card in front, whether it is
 * turned over, and whether the reading is playing. It lives above the player
 * because the table, the hero and the names in the down low bring cards
 * forward too (ReadingSheet.tsx).
 */
export type At = {
  /** the card in front, from 0 */
  i: number;
  /** its back is showing */
  back: boolean;
  playing: boolean;
  /** played to the end: play starts from the first card again */
  over: boolean;
  /** goes up with every move, so the progress bar of the card in front starts afresh */
  run: number;
  /** the person moved it (not the playing): only then is the card read out */
  yours: boolean;
};

export type PlayerControls = {
  at: At;
  /** Brings a card forward, face up. Touching the player always pauses it. */
  show: (i: number) => void;
  /** So many cards on, or back (-1). They stand in a ring: after the last comes the first. */
  step: (dir: number) => void;
  /** Turns the card in front over, or back. */
  turn: () => void;
  /** Its face again (Escape). */
  face: () => void;
  pause: () => void;
  /** Play, pause, or play again from the first card. */
  toggle: () => void;
  /** The card in front has had its time: the next one, or the end. */
  next: () => void;
};

export function usePlayer(count: number): PlayerControls {
  // a card on its own lies on its face to begin with: its picture is already on the table and in the hero, its back says something new
  const [at, set] = useState<At>({ i: 0, back: count === 1, playing: false, over: false, run: 0, yours: false });

  const show = useCallback((i: number) => set((a) => ({ i, back: false, playing: false, over: false, run: a.run + 1, yours: true })), []);
  const step = useCallback(
    (dir: number) =>
      set((a) => {
        const i = (((a.i + dir) % count) + count) % count;
        return i === a.i ? { ...a, playing: false } : { i, back: false, playing: false, over: false, run: a.run + 1, yours: true };
      }),
    [count],
  );
  const turn = useCallback(() => set((a) => ({ ...a, back: !a.back, playing: false, yours: true })), []);
  const face = useCallback(() => set((a) => (a.back ? { ...a, back: false } : a)), []);
  const pause = useCallback(() => set((a) => (a.playing ? { ...a, playing: false } : a)), []);
  const toggle = useCallback(
    () =>
      set((a) => {
        if (a.playing) return { ...a, playing: false };
        const again = a.over && a.i === count - 1;
        return { i: again ? 0 : a.i, back: false, playing: true, over: false, run: again ? a.run + 1 : a.run, yours: false };
      }),
    [count],
  );
  const next = useCallback(() => set((a) => (a.i < count - 1 ? { ...a, i: a.i + 1, back: false, run: a.run + 1, yours: false } : { ...a, playing: false, over: true })), [count]);

  // nobody is looking: it waits. The same when the page is left (it stays alive behind the next one)
  useEffect(() => {
    const away = () => {
      if (document.visibilityState === "hidden") pause();
    };
    document.addEventListener("visibilitychange", away);
    return () => {
      document.removeEventListener("visibilitychange", away);
      pause();
    };
  }, [pause]);

  return useMemo(() => ({ at, show, step, turn, face, pause, toggle, next }), [at, show, step, turn, face, pause, toggle, next]);
}
