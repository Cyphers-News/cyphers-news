"use client";

import { useEffect, useRef } from "react";

/** Scrolls the page until the foot of the box is clear of the keyboard and the section tabs. */
function clear(el: HTMLElement) {
  const view = window.visualViewport;
  const tabs = document.querySelector('nav[aria-label="Sections"]')?.getBoundingClientRect();
  const floor = Math.min(view ? view.offsetTop + view.height : window.innerHeight, tabs?.height ? tabs.top : Infinity);
  const hidden = el.getBoundingClientRect().bottom - floor;
  if (hidden > 0) window.scrollBy(0, hidden);
}

/** The box the room was made for last. A page can have many, one under every post: only that one takes the room away again. */
let holder: object | null = null;

/**
 * A phone's keyboard covers the foot of the page without telling the page.
 * While somebody types in the box this ref is on, the whole box stays above
 * the keyboard and the section tabs are put away, as in a Lodge
 * (data-room-keyboard in globals.css). `note` is the refusal shown in the box;
 * `on` is false while there is nobody in a box that folds away.
 */
export function useAboveKeyboard<T extends HTMLElement>(note: string | null, on = true) {
  const box = useRef<T>(null);
  useEffect(() => {
    const view = window.visualViewport;
    if (!view || !on) return;
    const root = document.documentElement;
    const me = {};
    const make = (room: number) => {
      if (room > 0) holder = me;
      else if (holder === me) holder = null;
      else return;
      root.toggleAttribute("data-room-keyboard", room > 0);
      // the page often ends at this box: without more of it below there is nothing to scroll
      document.body.style.paddingBottom = room > 0 ? `${room}px` : "";
    };
    const lift = () => {
      const el = box.current;
      if (!el || view.scale !== 1) return;
      const typing = el.contains(document.activeElement);
      const covered = window.innerHeight - view.height;
      make(typing && covered > 100 ? covered : 0);
      if (typing) clear(el);
    };
    // the keyboard can be up already, for the box somebody was in before
    lift();
    view.addEventListener("resize", lift);
    // a chosen photo or a reply line makes the box taller and pushes Send down
    const grows = new MutationObserver(lift);
    if (box.current) grows.observe(box.current, { childList: true, subtree: true });
    return () => {
      view.removeEventListener("resize", lift);
      grows.disconnect();
      make(0);
    };
  }, [on]);
  // so does a refusal, but by then the press on Send has taken the focus out of the box
  useEffect(() => {
    if (note && box.current) clear(box.current);
  }, [note]);
  return box;
}
