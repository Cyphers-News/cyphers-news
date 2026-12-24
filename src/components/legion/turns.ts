"use client";

import { useCallback, useEffect, useRef, useState, type FocusEvent, type MouseEvent, type PointerEvent } from "react";
import { useReducedMotion } from "./rail";

/** How long each board holds before the next one comes, and how long the change takes. */
export const HOLD_MS = 6000;
const FADE_MS = 450;
/** How far across a swipe must go to change the board. */
const SWIPE_PX = 40;

/**
 * Boards that take turns: Top this week on the Log, the Leaderboard on Sync.
 * One shows at a time and the next comes by itself after a while; a swipe or
 * a dot goes to another at once. They hold still while pointed at, while
 * `held` or stopped, on a page nobody is looking at, and for whoever asked
 * for less motion.
 *
 * Spread `hold` on the whole strip and `swipe` on the part that swipes (with
 * touch-action: pan-y, or the browser takes the finger for itself).
 */
export function useTurns<K extends string>(keys: K[], { held = false, onTurn }: { held?: boolean; onTurn?: () => void } = {}) {
  const [at, setAt] = useState<K | null>(null);
  const [leaving, setLeaving] = useState(false);
  const [over, setOver] = useState(false);
  const [stopped, setStopped] = useState(false);
  // goes up with every change (and while the page is hidden), so the wait starts again
  const [tick, setTick] = useState(0);
  const reduce = useReducedMotion();
  /** The change under way. It is not called off when the page is left: the page stays alive behind the next one, and would come back with nothing on it. */
  const changing = useRef<number | undefined>(undefined);
  // left by a link on the board itself: when somebody comes back nobody is pointing at it
  useEffect(() => () => setOver(false), []);

  const on = at !== null && keys.includes(at) ? at : (keys[0] ?? null);

  const show = useCallback(
    (key: K) => {
      setLeaving(true);
      window.clearTimeout(changing.current);
      changing.current = window.setTimeout(() => {
        setAt(key);
        setLeaving(false);
        setTick((n) => n + 1);
        onTurn?.();
      }, FADE_MS);
    },
    [onTurn],
  );
  const step = useCallback(
    (dir: 1 | -1) => {
      if (on === null || keys.length < 2) return;
      show(keys[(keys.indexOf(on) + dir + keys.length) % keys.length]);
    },
    [on, keys, show],
  );

  const still = over || stopped || reduce || held || keys.length < 2;
  useEffect(() => {
    if (still) return;
    const t = setTimeout(() => {
      if (document.visibilityState !== "hidden") step(1);
      else setTick((n) => n + 1);
    }, HOLD_MS);
    return () => clearTimeout(t);
  }, [still, step, tick]);

  const from = useRef<{ x: number; y: number; id: number } | null>(null);
  const swiped = useRef(0);
  const swipe = {
    onPointerDown: (e: PointerEvent) => {
      from.current = { x: e.clientX, y: e.clientY, id: e.pointerId };
    },
    onPointerUp: (e: PointerEvent) => {
      const f = from.current;
      from.current = null;
      if (!f || f.id !== e.pointerId) return;
      const dx = e.clientX - f.x;
      if (Math.abs(dx) < SWIPE_PX || Math.abs(dx) <= Math.abs(e.clientY - f.y) * 1.5) return;
      swiped.current = e.timeStamp;
      step(dx < 0 ? 1 : -1);
    },
    onPointerCancel: () => {
      from.current = null;
    },
    onClickCapture: (e: MouseEvent) => {
      // the end of a swipe is not a press on what is under the finger
      if (e.timeStamp - swiped.current > 300) return;
      e.preventDefault();
      e.stopPropagation();
    },
  };
  const hold = {
    onPointerEnter: () => setOver(true),
    onPointerLeave: () => setOver(false),
    onFocus: () => setOver(true),
    onBlur: (e: FocusEvent) => {
      if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setOver(false);
    },
  };
  return { on, leaving, still, stopped, reduce, tick, show, step, toggle: () => setStopped((v) => !v), hold, swipe };
}
