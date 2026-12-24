import { useCallback, useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import { sameDayIn } from "@/lib/year/types";

/*
 * Dragging a note or a plan to another day, with Pointer Events and no
 * library: a mouse drag starts after 4px of movement; a finger has to hold
 * still for 350ms first (a ring fills while it holds), so scrolling and
 * swiping the month still work. The ghost follows the pointer; the day
 * under it is found with elementFromPoint and the nearest [data-day].
 * Holding over ‹, › or a month tile for 600ms turns the month; dropping on
 * a tile keeps the day of the month. Escape cancels.
 */

export type Carry = { key: string; title: string; colour: string; source: { type: "kept" | "goal"; id: string }; day: string | null };
export type DragState = { item: Carry; over: string | null } | null;

const MOUSE_SLOP = 4;
const TOUCH_SLOP = 8;
const LONG_PRESS = 350;
const TURN_HOLD = 600;

type Gesture = {
  item: Carry;
  pointerId: number;
  mouse: boolean;
  sx: number;
  sy: number;
  x: number;
  y: number;
  active: boolean;
  el: HTMLElement;
  timer: number;
  turnTimer: number;
  turnAt: string | null;
  over: string | null;
};

/** What is under a point: a day, a month tile, or a month-turning arrow. */
function targetAt(x: number, y: number): string | null {
  const el = document.elementFromPoint(x, y);
  const t = el instanceof HTMLElement ? el.closest<HTMLElement>("[data-day],[data-month],[data-turn]") : null;
  if (!t) return null;
  if (t.dataset.turn) return `turn:${t.dataset.turn}`;
  if (t.dataset.month) return `month:${t.dataset.month}`;
  return t.dataset.day ? `day:${t.dataset.day}` : null;
}

export function useDragMove(opts: { onDrop: (item: Carry, day: string) => void; onTurn: (to: string) => void; onBegin?: () => void }) {
  const [drag, setDrag] = useState<DragState>(null);
  const [holding, setHolding] = useState<string | null>(null);
  const gesture = useRef<Gesture | null>(null);
  const ghost = useRef<HTMLDivElement | null>(null);
  const latest = useRef(opts);
  const cleanup = useRef<() => void>(() => {});

  useEffect(() => {
    latest.current = opts;
  });
  useEffect(() => () => cleanup.current(), []);

  const place = useCallback((x: number, y: number) => {
    if (ghost.current) ghost.current.style.transform = `translate(${x + 14}px, ${y + 10}px)`;
  }, []);

  const ghostRef = useCallback(
    (el: HTMLDivElement | null) => {
      ghost.current = el;
      const g = gesture.current;
      if (el && g) place(g.x, g.y);
    },
    [place],
  );

  const onPointerDown = useCallback(
    (e: ReactPointerEvent<HTMLElement>, item: Carry) => {
      if (e.button !== 0 || gesture.current) return;
      e.stopPropagation();
      const g: Gesture = { item, pointerId: e.pointerId, mouse: e.pointerType === "mouse", sx: e.clientX, sy: e.clientY, x: e.clientX, y: e.clientY, active: false, el: e.currentTarget, timer: 0, turnTimer: 0, turnAt: null, over: null };
      gesture.current = g;

      const end = () => {
        window.clearTimeout(g.timer);
        window.clearTimeout(g.turnTimer);
        window.removeEventListener("pointermove", move);
        window.removeEventListener("pointerup", up);
        window.removeEventListener("pointercancel", end);
        window.removeEventListener("keydown", key, true);
        window.removeEventListener("touchmove", noScroll);
        g.el.removeEventListener("touchmove", noScroll);
        try {
          if (g.el.hasPointerCapture(g.pointerId)) g.el.releasePointerCapture(g.pointerId);
        } catch {
          // already released
        }
        gesture.current = null;
        cleanup.current = () => {};
        setHolding(null);
        setDrag(null);
      };
      const begin = () => {
        g.active = true;
        try {
          g.el.setPointerCapture(g.pointerId);
        } catch {
          // the element went away; the window listeners still follow the pointer
        }
        latest.current.onBegin?.();
        g.over = targetAt(g.x, g.y);
        setHolding(null);
        setDrag({ item, over: g.over });
        place(g.x, g.y);
        if (!g.mouse && "vibrate" in navigator) navigator.vibrate?.(8);
      };
      const move = (ev: PointerEvent) => {
        if (ev.pointerId !== g.pointerId) return;
        g.x = ev.clientX;
        g.y = ev.clientY;
        if (!g.active) {
          const d = Math.hypot(g.x - g.sx, g.y - g.sy);
          if (g.mouse && d > MOUSE_SLOP) begin();
          else if (!g.mouse && d > TOUCH_SLOP) end(); // a scroll or a swipe, not a hold
          return;
        }
        place(g.x, g.y);
        const over = targetAt(g.x, g.y);
        const turning = over && !over.startsWith("day:") ? over : null;
        if (turning !== g.turnAt) {
          window.clearTimeout(g.turnTimer);
          g.turnAt = turning;
          if (turning) g.turnTimer = window.setTimeout(() => latest.current.onTurn(turning.replace(/^(turn|month):/, "")), TURN_HOLD);
        }
        if (over !== g.over) {
          g.over = over;
          setDrag({ item, over });
        }
      };
      const up = (ev: PointerEvent) => {
        if (ev.pointerId !== g.pointerId) return;
        if (g.active) {
          const over = targetAt(ev.clientX, ev.clientY);
          if (over?.startsWith("day:")) latest.current.onDrop(item, over.slice(4));
          else if (over?.startsWith("month:")) {
            const month = over.slice(6);
            latest.current.onDrop(item, sameDayIn(item.day ?? `${month}-01`, month));
          }
          // the click that follows the drop is not a click on what was under it
          const swallow = (c: Event) => {
            c.stopPropagation();
            c.preventDefault();
          };
          window.addEventListener("click", swallow, { capture: true, once: true });
          window.setTimeout(() => window.removeEventListener("click", swallow, { capture: true }), 0);
        }
        end();
      };
      const key = (ev: KeyboardEvent) => {
        if (ev.key === "Escape" && g.active) {
          ev.preventDefault();
          ev.stopPropagation();
          end();
        }
      };
      const noScroll = (ev: TouchEvent) => {
        if (g.active) ev.preventDefault();
      };

      window.addEventListener("pointermove", move);
      window.addEventListener("pointerup", up);
      window.addEventListener("pointercancel", end);
      window.addEventListener("keydown", key, true);
      window.addEventListener("touchmove", noScroll, { passive: false });
      // a touch keeps firing on the element it began on, even once that element has left the page (the month turned, the sheet closed), so it is held still there too
      g.el.addEventListener("touchmove", noScroll, { passive: false });
      cleanup.current = end;
      if (!g.mouse) {
        setHolding(item.key);
        g.timer = window.setTimeout(begin, LONG_PRESS);
      }
    },
    [place],
  );

  return { drag, holding, ghostRef, onPointerDown };
}
