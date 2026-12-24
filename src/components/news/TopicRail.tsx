"use client";

import { useLayoutEffect, useRef, type CSSProperties } from "react";
import { TOPICS, type Topic } from "@/lib/news/headlines";
import n from "./news.module.css";

/**
 * The topics along the top of News, as stations on a dial: All, then the
 * sections, numbered along a band of ticks, each in its own light. One is
 * always on; a needle of light glides to it, in that topic's light (the
 * page around it takes it on too, NewsView). On a phone the band scrolls sideways.
 */
export function TopicRail({ value, onChange }: { value: Topic; onChange: (t: Topic) => void }) {
  const dial = useRef<HTMLElement>(null);
  const needle = useRef<HTMLSpanElement>(null);

  // the needle sits under the station that is on: placed before paint, and again when the band changes size
  useLayoutEffect(() => {
    const band = dial.current;
    const mark = needle.current;
    if (!band || !mark) return;
    const place = () => {
      const on = band.querySelector<HTMLElement>(`[data-topic="${value}"]`);
      if (!on) return;
      mark.style.transform = `translateX(${on.offsetLeft}px)`;
      mark.style.width = `${on.offsetWidth}px`;
      mark.setAttribute("data-ready", "");
    };
    place();
    const ro = new ResizeObserver(place);
    ro.observe(band);
    return () => ro.disconnect();
  }, [value]);

  return (
    <nav ref={dial} aria-label="Topics" className={n.dial}>
      <span ref={needle} aria-hidden="true" className={n.needle} />
      {TOPICS.map((t, i) => (
        <button key={t.key} type="button" data-topic={t.key} aria-pressed={value === t.key} onClick={() => onChange(t.key)} style={{ "--light": t.light } as CSSProperties} className={n.station}>
          <small aria-hidden="true">{String(i + 1).padStart(2, "0")}</small>
          <span>{t.label}</span>
        </button>
      ))}
    </nav>
  );
}
