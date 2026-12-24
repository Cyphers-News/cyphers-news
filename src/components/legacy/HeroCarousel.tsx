"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type ReactNode } from "react";

export type Slide = { key: string; kicker: string; big: ReactNode; title: string; line: string; href: string; cta: string; tint: string };

/**
 * The banner across the top of Legacy: one glossy slide at a time (Life
 * path, Personal year, the big three, today's sky), swiped or stepped with
 * the arrows and dots. It moves on by itself every few seconds unless the
 * pointer is over it, it has focus, or the member prefers reduced motion.
 */
export function HeroCarousel({ slides }: { slides: Slide[] }) {
  const track = useRef<HTMLDivElement>(null);
  const [at, setAt] = useState(0);
  const [held, setHeld] = useState(false);

  const go = (i: number) => {
    const el = track.current;
    if (!el || !slides.length) return;
    const n = (i + slides.length) % slides.length;
    el.scrollTo({ left: n * el.clientWidth, behavior: "smooth" });
  };

  useEffect(() => {
    if (held || slides.length < 2) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const t = window.setTimeout(() => go(at + 1), 6500);
    return () => window.clearTimeout(t);
    // go only reads the ref; at and held are what restart the wait
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [at, held, slides.length]);

  if (!slides.length) return null;
  const arrow = "grid place-items-center w-9 h-9 rounded-full border border-[rgba(255,255,255,0.18)] bg-[rgba(5,8,7,0.55)] backdrop-blur text-ink-1 cursor-pointer hover:border-primary text-[18px] leading-none";

  return (
    <section
      aria-roledescription="carousel"
      aria-label="Your numbers and your sky"
      className="relative"
      onPointerEnter={() => setHeld(true)}
      onPointerLeave={() => setHeld(false)}
      onFocusCapture={() => setHeld(true)}
      onBlurCapture={() => setHeld(false)}
    >
      {/* which slide is in view, from the scroll position (a swipe moves it too) */}
      <div ref={track} onScroll={(e) => setAt(Math.round(e.currentTarget.scrollLeft / Math.max(1, e.currentTarget.clientWidth)))} className="flex overflow-x-auto snap-x snap-mandatory rounded-[22px] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {slides.map((s, i) => (
          <article
            key={s.key}
            aria-roledescription="slide"
            aria-label={`${i + 1} of ${slides.length}: ${s.kicker}`}
            className="relative flex-none w-full snap-start overflow-hidden px-6 pt-6 pb-16 desk:px-10 desk:py-8 min-h-[210px] desk:min-h-[230px] flex flex-col desk:flex-row desk:items-center gap-4 desk:gap-10 border border-[rgba(255,255,255,0.1)] rounded-[22px]"
            style={{
              background: `radial-gradient(120% 140% at 0% 0%, ${s.tint}33, transparent 55%), radial-gradient(90% 120% at 100% 100%, ${s.tint}1f, transparent 60%), linear-gradient(160deg, #0b1410, #050807)`,
            }}
          >
            {/* the gloss: a soft sheen across the top */}
            <span aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 h-1/2 bg-gradient-to-b from-[rgba(255,255,255,0.07)] to-transparent" />
            <div className="relative font-display leading-[0.85] tracking-[0.01em] text-[84px] desk:text-[120px] shrink-0" style={{ color: s.tint, textShadow: `0 0 40px ${s.tint}55` }}>
              {s.big}
            </div>
            <div className="relative flex flex-col gap-2 min-w-0 max-w-[38em]">
              <span className="microcap" style={{ color: s.tint }}>
                {s.kicker}
              </span>
              <h2 className="m-0 font-display text-[34px] desk:text-[44px] leading-none text-ink-1 tracking-[0.02em]">{s.title}</h2>
              <p className="m-0 text-small desk:text-[15px] text-ink-2 leading-[1.55]">{s.line}</p>
              <Link href={s.href as never} className="self-start mt-1 no-underline rounded-full px-4 py-[7px] text-small font-semibold transition-[transform,box-shadow] duration-300 hover:-translate-y-0.5" style={{ background: s.tint, color: "#06100a", boxShadow: `0 0 22px -6px ${s.tint}` }}>
                {s.cta} ›
              </Link>
            </div>
          </article>
        ))}
      </div>
      {slides.length > 1 && (
        <>
          <div className="absolute right-4 bottom-4 flex items-center gap-2">
            <button type="button" className={arrow} onClick={() => go(at - 1)} aria-label="Previous">
              ‹
            </button>
            <button type="button" className={arrow} onClick={() => go(at + 1)} aria-label="Next">
              ›
            </button>
          </div>
          <div className="absolute left-1/2 -translate-x-1/2 bottom-3 flex gap-1.5" role="group" aria-label="Slides">
            {slides.map((s, i) => (
              <button
                key={s.key}
                type="button"
                onClick={() => go(i)}
                aria-label={`Show ${s.kicker}`}
                aria-current={i === at || undefined}
                className="h-2 rounded-full border-0 p-0 cursor-pointer transition-all"
                style={{ width: i === at ? 22 : 8, background: i === at ? s.tint : "rgba(255,255,255,0.3)" }}
              />
            ))}
          </div>
        </>
      )}
    </section>
  );
}
