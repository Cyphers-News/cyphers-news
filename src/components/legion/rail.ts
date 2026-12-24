"use client";

import { useCallback, useEffect, useState, useSyncExternalStore, type CSSProperties } from "react";

/** Below this many pixels of travel a press is a press, not a drag. */
const DRAG_FROM = 6;

/** How far one slide goes: a width, less a little so the last thing seen stays in sight. */
const stepOf = (el: HTMLElement) => Math.max(el.clientWidth - 48, 160);

const REDUCE = "(prefers-reduced-motion: reduce)";
/** Whether this visitor asked for less motion: then nothing slides by itself. */
export function useReducedMotion() {
  return useSyncExternalStore(
    (cb) => {
      const m = window.matchMedia(REDUCE);
      m.addEventListener("change", cb);
      return () => m.removeEventListener("change", cb);
    },
    () => window.matchMedia(REDUCE).matches,
    () => false,
  );
}

/**
 * A row that swipes and slides (Top this week, and the Log's sections). Fingers
 * swipe it natively; a mouse can drag it, and a press that was really a drag
 * does not open what it ends on; ‹ › slide it most of a width at a time.
 * `edges` says which ends have more beyond them, so the arrows and the
 * fades show only where there is something to slide to. `page` of `pages`
 * says where it is, a width at a time, and `goTo` slides to one (for dots,
 * and for a row that slides on by itself).
 *
 * Give `attach` as the ref of the scrolling element (a callback ref, so a row that mounts
 * late still gets wired) and `style` to the same element: it carries the
 * fade widths the CSS mask reads (--fl, --fr).
 */
export function useRail<T extends HTMLElement>() {
  const [el, setEl] = useState<T | null>(null);
  const [edges, setEdges] = useState({ left: false, right: false });
  const [pos, setPos] = useState({ page: 0, pages: 1 });

  useEffect(() => {
    if (!el) return;
    const update = () => {
      const max = el.scrollWidth - el.clientWidth;
      const left = el.scrollLeft > 2;
      const right = el.scrollLeft < max - 2;
      setEdges((p) => (p.left === left && p.right === right ? p : { left, right }));
      const step = stepOf(el);
      const pages = max > 2 ? 1 + Math.ceil((max - 2) / step) : 1;
      const page = !right ? pages - 1 : Math.min(pages - 1, Math.round(el.scrollLeft / step));
      setPos((p) => (p.page === page && p.pages === pages ? p : { page, pages }));
    };
    update();
    el.addEventListener("scroll", update, { passive: true });
    const sizes = new ResizeObserver(update);
    sizes.observe(el);
    const kids = new MutationObserver(update);
    kids.observe(el, { childList: true, subtree: true });
    // what comes flying in from the side makes the row look too wide until it has landed
    el.addEventListener("animationend", update);

    // drag to slide, for a mouse only (touch already swipes)
    let start: { x: number; left: number; id: number } | null = null;
    let dragged = false;
    const down = (e: PointerEvent) => {
      if (e.pointerType !== "mouse" || e.button !== 0 || el.scrollWidth <= el.clientWidth) return;
      start = { x: e.clientX, left: el.scrollLeft, id: e.pointerId };
      dragged = false;
    };
    const move = (e: PointerEvent) => {
      if (!start || e.pointerId !== start.id) return;
      const dx = e.clientX - start.x;
      if (!dragged && Math.abs(dx) < DRAG_FROM) return;
      if (!dragged) {
        dragged = true;
        el.setPointerCapture(e.pointerId);
        el.dataset.dragging = "";
      }
      el.scrollLeft = start.left - dx;
    };
    const up = (e: PointerEvent) => {
      if (!start || e.pointerId !== start.id) return;
      start = null;
      if (el.hasPointerCapture(e.pointerId)) el.releasePointerCapture(e.pointerId);
      delete el.dataset.dragging;
    };
    // a drag ends in a click on whatever is under it: swallow that one
    const click = (e: MouseEvent) => {
      if (!dragged) return;
      dragged = false;
      e.preventDefault();
      e.stopPropagation();
    };
    el.addEventListener("pointerdown", down);
    el.addEventListener("pointermove", move);
    el.addEventListener("pointerup", up);
    el.addEventListener("pointercancel", up);
    el.addEventListener("click", click, true);
    return () => {
      el.removeEventListener("scroll", update);
      sizes.disconnect();
      kids.disconnect();
      el.removeEventListener("animationend", update);
      el.removeEventListener("pointerdown", down);
      el.removeEventListener("pointermove", move);
      el.removeEventListener("pointerup", up);
      el.removeEventListener("pointercancel", up);
      el.removeEventListener("click", click, true);
    };
  }, [el]);

  /** Slide most of a width left (-1) or right (1). */
  const slide = useCallback(
    (dir: -1 | 1) => {
      if (!el) return;
      el.scrollBy({ left: dir * stepOf(el), behavior: window.matchMedia(REDUCE).matches ? "auto" : "smooth" });
    },
    [el],
  );

  /** Slide to one page of the row: the last is the very end. */
  const goTo = useCallback(
    (page: number) => {
      if (!el) return;
      const max = el.scrollWidth - el.clientWidth;
      const step = stepOf(el);
      const last = max > 2 ? Math.ceil((max - 2) / step) : 0;
      el.scrollTo({ left: page >= last ? max : Math.max(0, page) * step, behavior: window.matchMedia(REDUCE).matches ? "auto" : "smooth" });
    },
    [el],
  );

  /** Bring a child into sight sideways only (the page itself does not move), with room for the fade. */
  const reveal = useCallback(
    (child: Element | null) => {
      if (!el || !child) return;
      const r = el.getBoundingClientRect();
      const c = child.getBoundingClientRect();
      const room = 36;
      if (c.left < r.left + room) el.scrollBy({ left: c.left - r.left - room });
      else if (c.right > r.right - room) el.scrollBy({ left: c.right - r.right + room });
    },
    [el],
  );

  const style = { "--fl": edges.left ? "28px" : "0px", "--fr": edges.right ? "28px" : "0px" } as CSSProperties;
  return { attach: setEl, el, edges, page: pos.page, pages: pos.pages, slide, goTo, reveal, style };
}
