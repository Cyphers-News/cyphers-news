"use client";

import { useEffect, useRef, type CSSProperties, type PointerEvent, type ReactNode } from "react";
import type { Aspect, Chart } from "@/lib/astro/chart";
import { describe, focusKey, type Focus, type OnFocus } from "@/lib/astro/spotlight";
import fx from "./astro.module.css";

/** Point the glow of a fusion card at the pointer: one handler on a parent serves every card inside. */
export function glowMove(e: PointerEvent<HTMLElement>) {
  const el = (e.target as HTMLElement).closest<HTMLElement>("[data-glow]");
  if (!el) return;
  const r = el.getBoundingClientRect();
  el.style.setProperty("--mx", `${e.clientX - r.left}px`);
  el.style.setProperty("--my", `${e.clientY - r.top}px`);
}

/** The handlers that make any button point at a focus: hover previews, a click pins, a double-click or Escape lets go. */
export function pointer(onFocus: OnFocus | undefined, f: Focus) {
  return {
    onMouseEnter: () => onFocus?.(f, "hover"),
    onFocus: () => onFocus?.(f, "hover"),
    onClick: () => onFocus?.(f, "pick"),
    onDoubleClick: () => onFocus?.(f, "drop"),
    onKeyDown: (e: { key: string }) => {
      if (e.key === "Escape") onFocus?.(f, "drop");
    },
  };
}

/**
 * What the member is pointing at, explained: a glowing card in the two
 * colours of the thing (planet and sign, or the two planets of an aspect),
 * sliding in afresh each time the focus moves, with links to what it touches.
 * A picked focus is `pinned`: the card says so, with a ✕ to let it go.
 */
export function Spotlight({ focus, chart, sky = null, between = [], alt = null, onFocus, pinned = false, compact = false, bare = false }: { focus: Focus; chart: Chart; sky?: Chart | null; between?: Aspect[]; alt?: Chart | null; onFocus?: OnFocus; pinned?: boolean; compact?: boolean; /** opened under its own row: the row already says what it is, so no header */ bare?: boolean }) {
  const spot = describe(focus, chart, sky, between, alt);
  if (!spot) return null;
  return (
    <section
      data-glow
      data-hot=""
      onPointerMove={glowMove}
      aria-live="polite"
      className={`${fx.card} ${compact ? "p-3.5" : "p-4 desk:p-5"}`}
      style={{ "--a": spot.from, "--b": spot.to } as CSSProperties}
    >
      <span aria-hidden="true" className={fx.mark}>
        {spot.glyphs[spot.glyphs.length - 1].g}
      </span>
      <div key={focusKey(focus)} className={fx.swap}>
        {!bare && <div className="flex items-center gap-3">
          <span aria-hidden="true" className="flex items-center gap-1.5 text-[30px] leading-none font-semibold">
            {spot.glyphs.map((g, i) => (
              <span key={i} style={{ color: g.c, textShadow: `0 0 18px ${g.c}` }} className={g.g.length > 2 ? "text-[15px] tracking-[0.08em]" : ""}>
                {g.g}
              </span>
            ))}
          </span>
          <div className="min-w-0 flex-1">
            <h3 className={`m-0 font-display font-normal leading-none tracking-[0.03em] ${compact ? "text-[1.45rem]" : "text-[clamp(1.5rem,2.2vw,2rem)]"} ${fx.grad}`}>{spot.title}</h3>
            <p className="m-0 mt-1 text-micro uppercase tracking-[0.12em] text-ink-3">{spot.sub}</p>
          </div>
          {pinned && (
            <button
              type="button"
              onClick={() => onFocus?.(null, "drop")}
              title="Let go (or double-click it)"
              className="shrink-0 self-start inline-flex items-center gap-1.5 rounded-full border px-2.5 py-[3px] text-micro font-semibold cursor-pointer bg-[rgba(5,8,7,0.55)] hover:brightness-125"
              style={{ borderColor: spot.to, color: spot.to }}
            >
              Pinned <span aria-hidden="true">✕</span>
            </button>
          )}
        </div>}
        {spot.parts && spot.parts.length > 0 && (
          <ul className={`m-0 ${bare ? "" : "mt-3"} p-0 list-none flex flex-col gap-1.5`}>
            {spot.parts.map((pt) => {
              const body = (
                <>
                  <span className="flex flex-col items-start gap-0.5 min-w-0">
                    <span className="text-[9px] uppercase tracking-[0.2em] text-ink-4">{pt.role}</span>
                    <span className="inline-flex items-center gap-1.5 text-tiny font-semibold whitespace-nowrap" style={{ color: pt.colour }}>
                      {pt.glyph && (
                        <span aria-hidden="true" className={pt.glyph.length > 1 ? "text-[9px] tracking-[0.06em]" : "text-[15px]"} style={{ textShadow: `0 0 10px ${pt.colour}` }}>
                          {pt.glyph}
                        </span>
                      )}
                      {pt.name}
                    </span>
                  </span>
                  <span className="text-tiny leading-[1.5] text-ink-1">{pt.says}</span>
                </>
              );
              const cls = "grid grid-cols-[7.6rem_minmax(0,1fr)] items-center gap-3 rounded-[12px] border px-2.5 py-2 text-left w-full";
              const st = { borderColor: `color-mix(in srgb, ${pt.colour} 28%, transparent)`, background: `linear-gradient(90deg, color-mix(in srgb, ${pt.colour} 12%, transparent), transparent 70%)` };
              return (
                <li key={pt.role}>
                  {pt.focus && !bare ? (
                    <button type="button" onClick={() => onFocus?.(pt.focus, "pick")} className={`${cls} cursor-pointer text-inherit hover:brightness-125`} style={st}>
                      {body}
                    </button>
                  ) : (
                    <div className={cls} style={st}>
                      {body}
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        )}
        {spot.lines.map((l, i) => (
          <p key={i} className={`m-0 mt-2.5 leading-[1.55] ${i === 0 && !spot.parts?.length ? "text-small text-ink-1" : "text-tiny text-ink-2"}`}>
            {l}
          </p>
        ))}
        {spot.tip && (
          <p className="m-0 mt-2.5 text-tiny font-medium" style={{ color: spot.to }}>
            → {spot.tip}
          </p>
        )}
        {spot.links.length > 0 && (
          <div className="mt-3 flex flex-wrap gap-1.5">
            {spot.links.map((l, i) => (
              <button key={i} type="button" onClick={() => onFocus?.(l.focus, "pick")} className={`${fx.chip} cursor-pointer hover:brightness-125`} style={{ "--c": l.colour } as CSSProperties}>
                {l.glyph && <span aria-hidden="true">{l.glyph}</span>}
                {l.label}
              </button>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}

/**
 * A rail of cards that slides sideways (scroll-snap, arrows on a wide
 * screen) and deals its cards in when it first scrolls into view.
 */
export function Rail({ title, count, children, accent = "#a2ff57" }: { title: string; count?: number; children: ReactNode[]; accent?: string }) {
  const list = useRef<HTMLOListElement>(null);
  useEffect(() => {
    const el = list.current;
    if (!el) return;
    if (typeof IntersectionObserver === "undefined") {
      el.dataset.in = "";
      return;
    }
    const io = new IntersectionObserver(
      (seen) => {
        if (seen.some((s) => s.isIntersecting)) {
          el.dataset.in = "";
          io.disconnect();
        }
      },
      { threshold: 0.15 },
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);
  const slide = (dir: 1 | -1) => list.current?.scrollBy({ left: dir * list.current.clientWidth * 0.8, behavior: "smooth" });
  return (
    <section className="flex flex-col gap-1 min-w-0">
      <div className="flex items-end justify-between gap-3">
        <h3 className="m-0 font-display font-normal text-[clamp(1.5rem,2.6vw,2.1rem)] leading-none tracking-[0.04em] text-[#f6ffee]">
          {title}
          {count !== undefined && (
            <span className="ml-2 align-middle font-mono text-small" style={{ color: accent }}>
              {count}
            </span>
          )}
        </h3>
        <div className="hidden min-[700px]:flex gap-1.5">
          {([-1, 1] as const).map((d) => (
            <button key={d} type="button" onClick={() => slide(d)} aria-label={d < 0 ? "Slide back" : "Slide on"} className="grid place-items-center w-9 h-9 rounded-full border border-[rgba(255,255,255,0.14)] bg-[rgba(5,8,7,0.6)] text-ink-1 cursor-pointer hover:border-primary hover:text-primary">
              {d < 0 ? "‹" : "›"}
            </button>
          ))}
        </div>
      </div>
      <ol ref={list} className={fx.rail} onPointerMove={glowMove}>
        {children.map((c, i) => (
          <li key={i} className={fx.deal} style={{ "--i": i } as CSSProperties}>
            {c}
          </li>
        ))}
      </ol>
    </section>
  );
}
