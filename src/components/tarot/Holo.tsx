"use client";

import { useEffect, useId, useRef, useState, useSyncExternalStore, type CSSProperties, type PointerEvent, type ReactNode } from "react";
import Image from "next/image";
import type { Card } from "@/lib/tarot/deck";
import { TAROT_BACK } from "@/lib/tarot/art";
import { CardFace } from "./CardFace";
import s from "./holo.module.css";

/**
 * Wraps a card in a 3D tilt that follows the pointer: the side nearest the
 * pointer comes towards you, a glare sits under the pointer, a lime and teal
 * foil sheen moves across the face and the nearest edge catches the light.
 * Eases back flat when the pointer leaves. Flat under reduced motion.
 */
export function Holo({ children, glow = "#a2ff57", max = 16, className = "" }: { children: ReactNode; glow?: string; max?: number; className?: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  const raf = useRef(0);

  useEffect(() => () => cancelAnimationFrame(raf.current), []);

  function set(x: number, y: number, on: boolean) {
    const el = ref.current;
    if (!el) return;
    cancelAnimationFrame(raf.current);
    raf.current = requestAnimationFrame(() => {
      const st = el.style;
      st.setProperty("--rx", `${((y - 0.5) * max).toFixed(2)}deg`);
      st.setProperty("--ry", `${((0.5 - x) * max).toFixed(2)}deg`);
      st.setProperty("--mx", `${(x * 100).toFixed(1)}%`);
      st.setProperty("--my", `${(y * 100).toFixed(1)}%`);
      st.setProperty("--sx", `${((0.5 - x) * 22).toFixed(1)}px`);
      st.setProperty("--sy", `${(12 + (0.5 - y) * 16).toFixed(1)}px`);
      if (on) el.setAttribute("data-on", "");
      else el.removeAttribute("data-on");
    });
  }

  function track(e: PointerEvent<HTMLSpanElement>) {
    const r = e.currentTarget.getBoundingClientRect();
    if (!r.width || !r.height) return;
    const x = Math.min(1, Math.max(0, (e.clientX - r.left) / r.width));
    const y = Math.min(1, Math.max(0, (e.clientY - r.top) / r.height));
    set(x, y, true);
  }

  const rest = () => set(0.5, 0.5, false);

  return (
    <span
      ref={ref}
      className={`${s.holo} ${className}`}
      style={{ "--glow": glow } as CSSProperties}
      onPointerEnter={track}
      onPointerMove={track}
      onPointerLeave={rest}
      onPointerCancel={rest}
    >
      <span className={s.body}>
        {children}
        <span aria-hidden="true" className={s.foil} />
        <span aria-hidden="true" className={s.glare} />
        <span aria-hidden="true" className={s.rim} />
      </span>
    </span>
  );
}

const NUMERALS = Array.from({ length: 10 }, (_, i) => i);

/**
 * The face-down side every card shares: a holographic foil card. An
 * iridescent lime, mint, cyan and ice-blue sheen sits over a fine diffraction
 * grating, with glitter that gathers where the light is; both follow the
 * pointer through Holo's --mx/--my, and in the deck they also drift as the
 * fan scrolls (--hx, set by DeckRail). Over it, a foil-stamped emblem: an
 * eight-pointed star in a ring of the ten digits, a double frame and the
 * Cyphers name along the foot. When the deck has a picture for its back
 * (TAROT_BACK), that picture is the
 * card and one even holographic tint moves over it (no stripes, no glitter: plain holo).
 */
export function CardBack({ width = 120, label }: { width?: number; label?: string }) {
  const uid = useId().replace(/:/g, "");
  const foil = `url(#${uid}f)`;
  const ticks = Array.from({ length: 48 }, (_, i) => i * 7.5);
  if (TAROT_BACK) {
    return (
      <span className={s.back} data-pic="" style={{ width, height: width * 1.66 }} role={label ? "img" : undefined} aria-label={label} aria-hidden={label ? undefined : true}>
        <Image src={TAROT_BACK} alt="" fill sizes={`${Math.ceil(width)}px`} className="object-cover" draggable={false} />
        {/* plain holographic: one even tint over the silver that changes colour as the light moves; no stripes, no glitter, no shapes */}
        <span className={s.backTint} aria-hidden="true" />
      </span>
    );
  }
  return (
    <span className={s.back} style={{ width, height: width * 1.66 }} role={label ? "img" : undefined} aria-label={label} aria-hidden={label ? undefined : true}>
      <span className={s.backFoil} aria-hidden="true" />
      <span className={s.backPrism} aria-hidden="true" />
      <span className={s.backGlitter} aria-hidden="true" />
      <svg viewBox="0 0 120 200" className={s.backArt} aria-hidden="true">
        <defs>
          <linearGradient id={`${uid}f`} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="#a2ff57" />
            <stop offset="0.28" stopColor="#5dffb4" />
            <stop offset="0.5" stopColor="#3ae1da" />
            <stop offset="0.68" stopColor="#8fc8ff" />
            <stop offset="0.82" stopColor="#f2f6f4" />
            <stop offset="1" stopColor="#a2ff57" />
          </linearGradient>
          <radialGradient id={`${uid}c`}>
            <stop offset="0" stopColor="#f2f6f4" stopOpacity="0.9" />
            <stop offset="0.35" stopColor="#3ae1da" stopOpacity="0.35" />
            <stop offset="1" stopColor="#3ae1da" stopOpacity="0" />
          </radialGradient>
        </defs>
        <rect x="5.5" y="5.5" width="109" height="189" rx="3" fill="none" stroke={foil} strokeWidth="1" />
        <rect x="9.5" y="9.5" width="101" height="181" rx="1.5" fill="none" stroke={foil} strokeOpacity="0.45" strokeWidth="0.5" />
        <path d="M9.5 24 A14.5 14.5 0 0 0 24 9.5 M96 9.5 A14.5 14.5 0 0 0 110.5 24 M110.5 176 A14.5 14.5 0 0 0 96 190.5 M24 190.5 A14.5 14.5 0 0 0 9.5 176" fill="none" stroke={foil} strokeOpacity="0.7" strokeWidth="0.6" />
        <g transform="translate(60 96)">
          <circle r="40" fill={`url(#${uid}c)`} opacity="0.35" />
          <circle r="44" fill="none" stroke={foil} strokeOpacity="0.35" strokeWidth="0.4" />
          {NUMERALS.map((n) => {
            const a = (n * 36 - 90) * (Math.PI / 180);
            return (
              <text key={n} x={(Math.cos(a) * 39).toFixed(2)} y={(Math.sin(a) * 39).toFixed(2)} textAnchor="middle" dominantBaseline="central" fontSize="6" fill={foil} style={{ fontFamily: "var(--font-mono), monospace" }}>
                {n}
              </text>
            );
          })}
          <circle r="33" fill="none" stroke={foil} strokeWidth="0.7" />
          {ticks.map((a) => (
            <line key={a} x1="0" y1="-29" x2="0" y2={a % 45 === 0 ? -33 : -31} stroke={foil} strokeOpacity={a % 45 === 0 ? 0.9 : 0.45} strokeWidth="0.5" transform={`rotate(${a})`} />
          ))}
          <rect x="-17" y="-17" width="34" height="34" fill={foil} fillOpacity="0.08" stroke={foil} strokeWidth="0.8" />
          <rect x="-17" y="-17" width="34" height="34" fill={foil} fillOpacity="0.08" stroke={foil} strokeWidth="0.8" transform="rotate(45)" />
          <circle r="12" fill="#03070a" fillOpacity="0.6" stroke={foil} strokeWidth="0.7" />
          <path d="M-8 0 Q0 -6.5 8 0 Q0 6.5 -8 0Z" fill="none" stroke={foil} strokeWidth="0.7" />
          <circle r="2.8" fill={foil} />
        </g>
        <path d="M60 18 l5.5 7.5 -5.5 7.5 -5.5 -7.5z" fill={foil} fillOpacity="0.75" />
        <path d="M60 148 l4 5.5 -4 5.5 -4 -5.5z" fill={foil} fillOpacity="0.55" />
        <line x1="34" y1="153.5" x2="52" y2="153.5" stroke={foil} strokeOpacity="0.5" strokeWidth="0.5" />
        <line x1="68" y1="153.5" x2="86" y2="153.5" stroke={foil} strokeOpacity="0.5" strokeWidth="0.5" />
        <text x="60" y="176" textAnchor="middle" fontSize="10.5" letterSpacing="3" fill={foil} style={{ fontFamily: "var(--font-display), sans-serif" }}>
          CYPHERS
        </text>
      </svg>
    </span>
  );
}

/** A card that starts face down and turns over after `delay` ms. */
export function FlipCard({ card, reversed, width, delay = 0 }: { card: Card; reversed?: boolean; width: number; delay?: number }) {
  const [up, setUp] = useState(false);
  useEffect(() => {
    const t = window.setTimeout(() => setUp(true), delay);
    return () => window.clearTimeout(t);
  }, [delay]);
  return (
    <span className={s.flip} style={{ width, height: width * 1.66 }} data-up={up || undefined}>
      <span className={s.flipInner}>
        <span className={s.side} aria-hidden={up}>
          <CardBack width={width} label={up ? undefined : "A card, face down"} />
        </span>
        <span className={`${s.side} ${s.front}`} aria-hidden={!up}>
          <CardFace card={card} reversed={reversed} width={width} />
        </span>
      </span>
    </span>
  );
}

function useMedia(query: string, before: boolean): boolean {
  return useSyncExternalStore(
    (cb) => {
      const m = window.matchMedia(query);
      m.addEventListener("change", cb);
      return () => m.removeEventListener("change", cb);
    },
    () => window.matchMedia(query).matches,
    () => before,
  );
}

/** True on the desk layout (911px and wider), the same breakpoint as the `desk:` classes. */
export const useDesk = (): boolean => useMedia("(min-width: 911px)", true);
/** True on a phone held upright, where the cards that are down make way for the reading (SpreadTable). */
export const usePhone = (): boolean => useMedia("(max-width: 639px)", false);
