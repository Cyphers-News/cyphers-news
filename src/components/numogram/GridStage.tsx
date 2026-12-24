"use client";

import { memo, useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent, type ReactNode } from "react";
import { lightsOf, type Look, type SyKey } from "@/lib/numogram/look";
import type { Art } from "@/lib/numogram/bodies";
import { GATES, PLANETS, ZONES, ZONE_LORE, syzygyOf, type Pair } from "@/lib/numogram/model";
import { PLATE_H, PlateDefs, PlatePart, STAGE_PARTS, WIDTH, sizeOf } from "./Plate";
import s from "./numogram.module.css";

/** Pixels per unit of the drawing: the closest and furthest you can go. */
const MIN_K = 0.18;
const MAX_K = 5;
/** A press that moves less than this is a click, not a drag. */
const SLOP = 5;

type View = { cx: number; cy: number; k: number };
type Size = { w: number; h: number };

const clampK = (k: number) => Math.min(MAX_K, Math.max(MIN_K, k));

/** Where the drawing's ink runs, top to bottom (zone 3's top to zone 0's foot). */
const INK_TOP = 16;
const INK_BOTTOM = 1112;
/** How much of the right side an open panel covers, when there is room for one beside the drawing. */
const PANEL_W = 392;
/** On a narrow grid (a phone) the panel is a sheet up from the bottom, this share of the grid tall. */
const SHEET = 0.55;
const isNarrow = (size: Size) => size.w < 720;
/** The room an open panel takes: across on a wide grid, up from the bottom on a narrow one. */
const panelRoom = (size: Size) => (isNarrow(size) ? Math.round(size.h * SHEET) + 8 : PANEL_W);

/** The panel buttons' pill, top right of the grid (with its margin). */
const LAUNCH_W = 350;
/** How far the top of the ink (Djynxx, zones 3 and 6, Warp's name) runs right of the drawing's middle. */
const TOP_R = 300;

/**
 * The plate as big as the stage allows:
 * it fills the grid's height, running up to the top edge where it clears
 * the panel buttons (top right) and keeping off the zoom (bottom right);
 * with a panel open, centred in the room left of it, or on a phone in the
 * room above its sheet.
 */
function fitted(size: Size, top: number, room = 0): View {
  const narrow = isNarrow(size);
  const sheet = narrow ? room : 0;
  const inset = narrow ? 0 : room;
  const padB = narrow ? Math.max(106, sheet) : 24;
  const w = Math.max(200, size.w - inset - 24);
  const kFor = (padT: number) => clampK(Math.min(w / WIDTH, Math.max(160, size.h - padT - padB) / (INK_BOTTOM - INK_TOP)));
  const mid = (size.w - inset) / 2;
  // on a phone the buttons are at the foot; on a wide grid they are over the panel, or top right with none open
  const clears = (k: number) => narrow || mid + TOP_R * k <= (inset > 0 ? size.w - inset - 8 : size.w - LAUNCH_W);
  const padT = clears(kFor(16)) ? 16 : 60;
  const k = kFor(padT);
  const band = Math.max(160, size.h - padT - padB);
  // the ink's middle sits at the middle of the free band, and of the room left of a panel
  const midY = padT + band / 2;
  return { cx: WIDTH / 2 + inset / (2 * k), cy: top + (INK_TOP + INK_BOTTOM) / 2 - (midY - size.h / 2) / k, k };
}

/** Zoom by f keeping the point under (px, py) on the screen where it is. */
function zoomAt(v: View, f: number, px: number, py: number, size: Size): View {
  const k = clampK(v.k * f);
  const x = v.cx + (px - size.w / 2) / v.k;
  const y = v.cy + (py - size.h / 2) / v.k;
  return { k, cx: x - (px - size.w / 2) / k, cy: y - (py - size.h / 2) / k };
}

/**
 * The Numogram on an open grid. Drag it about, pinch or Ctrl/⌘ +
 * scroll (or the buttons) to zoom, double-click to go closer, Fit to see it
 * all again. Hovering a zone lights what belongs to it and says what it is;
 * a click reads it. The drawing is redrawn at every zoom (the view box moves,
 * not a picture), so it stays sharp however close you go.
 */
export function GridStage({
  look,
  sel,
  idp,
  form,
  art,
  pair,
  onPick,
  onClear,
  panelOpen = false,
  children,
}: {
  look: Look;
  /** the zones picked, each on its own */
  sel: readonly number[];
  idp: string;
  form: number;
  art: Art | null;
  pair: Pair | null;
  onPick: (zone: number) => void;
  /** a click on the open grid, off every zone */
  onClear: () => void;
  /** a panel is open over the right side: the fitted drawing moves over to the room left of it */
  panelOpen?: boolean;
  /** laid over the grid (bars, buttons, the panels), each placing itself */
  children?: ReactNode;
}) {
  const wrap = useRef<HTMLDivElement>(null);
  const tip = useRef<HTMLDivElement>(null);
  const hint = useRef<HTMLDivElement>(null);
  const sizeRef = useRef<Size | null>(null);
  const [size, setSize] = useState<Size | null>(null);
  /** null: fitted to the window, whatever its size */
  const [view, setView] = useState<View | null>(null);
  const [hover, setHover] = useState<number | null>(null);
  // the zone just clicked: its hover lighting stays quiet until the pointer moves to another zone or off it,
  // so clicking the last picked zone off lights everything again, not that zone alone
  const [quiet, setQuiet] = useState<number | null>(null);
  const shown = hover === quiet ? null : hover;
  const pickZone = useCallback(
    (z: number) => {
      setQuiet(z);
      onPick(z);
    },
    [onPick],
  );
  const pts = useRef(new Map<number, { x: number; y: number }>());
  const drag = useRef<{ id: number; x0: number; y0: number; moved: boolean } | null>(null);
  const pinch = useRef<{ d: number; mx: number; my: number; v: View } | null>(null);
  const dragged = useRef(false);
  // the title and the demons' table are the poster's: the open grid has the drawing alone
  const bare = useMemo<Look>(() => (look.show.title || look.show.pandemonium ? { ...look, show: { ...look.show, title: false, pandemonium: false } } : look), [look]);
  const { top } = sizeOf(bare);
  const topRef = useRef(top);
  /** the room kept for a panel, eased in and out so the drawing glides over rather than jumping */
  const [ins, setIns] = useState(0);
  const insRef = useRef(0);
  const target = panelOpen && size ? panelRoom(size) : 0;

  useEffect(() => {
    topRef.current = top;
  });

  useEffect(() => {
    const from = insRef.current;
    if (from === target) return;
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const t0 = performance.now();
    let raf = 0;
    const step = (now: number) => {
      const p = still ? 1 : Math.min(1, (now - t0) / 320);
      const e = 1 - (1 - p) ** 3;
      insRef.current = from + (target - from) * e;
      setIns(insRef.current);
      if (p < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [target]);

  // the stage's size, kept as it changes (the rail folding under it on a phone, the window resized)
  useEffect(() => {
    const el = wrap.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => {
      const next = { w: e.contentRect.width, h: e.contentRect.height };
      sizeRef.current = next;
      setSize(next);
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const cur = (prev: View | null) => prev ?? (sizeRef.current ? fitted(sizeRef.current, topRef.current, insRef.current) : { cx: WIDTH / 2, cy: PLATE_H / 2, k: 0.5 });
  const zoomBy = (f: number, px?: number, py?: number) =>
    setView((p) => {
      const sz = sizeRef.current;
      if (!sz) return p;
      return zoomAt(cur(p), f, px ?? sz.w / 2, py ?? sz.h / 2, sz);
    });
  const panBy = (dx: number, dy: number) =>
    setView((p) => {
      const v = cur(p);
      return { ...v, cx: v.cx - dx / v.k, cy: v.cy - dy / v.k };
    });

  // Ctrl/⌘ + scroll (and a trackpad pinch, which arrives as one) zooms; a plain scroll is left to the page, with a word on how
  useEffect(() => {
    const el = wrap.current;
    if (!el) return;
    let timer = 0;
    const wheel = (e: WheelEvent) => {
      if (!(e.ctrlKey || e.metaKey)) {
        hint.current?.setAttribute("data-on", "");
        window.clearTimeout(timer);
        timer = window.setTimeout(() => hint.current?.removeAttribute("data-on"), 1300);
        return;
      }
      e.preventDefault();
      const r = el.getBoundingClientRect();
      const f = Math.exp(-Math.max(-60, Math.min(60, e.deltaY)) * 0.006);
      setView((p) => {
        const sz = sizeRef.current;
        if (!sz) return p;
        return zoomAt(cur(p), f, e.clientX - r.left, e.clientY - r.top, sz);
      });
    };
    el.addEventListener("wheel", wheel, { passive: false });
    return () => {
      el.removeEventListener("wheel", wheel);
      window.clearTimeout(timer);
    };
    // cur reads refs only
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const local = (e: { clientX: number; clientY: number }) => {
    const r = wrap.current!.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  };

  /** The zone under a point on the screen, if any. */
  const zoneAt = (px: number, py: number, v: View, sz: Size) => {
    const x = v.cx + (px - sz.w / 2) / v.k;
    const y = v.cy + (py - sz.h / 2) / v.k - topRef.current;
    const z = ZONES.find((zn) => Math.hypot(zn.x - x, zn.y - y) < zn.r * look.zoneSize * 1.12);
    return z ? z.n : null;
  };

  const down = (e: PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0 && e.pointerType === "mouse") return;
    const p = local(e);
    pts.current.set(e.pointerId, p);
    if (pts.current.size === 2) {
      const [a, b] = [...pts.current.values()];
      pinch.current = { d: Math.hypot(a.x - b.x, a.y - b.y) || 1, mx: (a.x + b.x) / 2, my: (a.y + b.y) / 2, v: cur(view) };
      drag.current = null;
      wrap.current?.setPointerCapture(e.pointerId);
    } else if (pts.current.size === 1) {
      drag.current = { id: e.pointerId, x0: p.x, y0: p.y, moved: false };
    }
  };

  const move = (e: PointerEvent<HTMLDivElement>) => {
    const p = local(e);
    const last = pts.current.get(e.pointerId);
    if (last) pts.current.set(e.pointerId, p);
    const sz = sizeRef.current;
    if (!sz) return;

    if (pinch.current && pts.current.size >= 2) {
      const [a, b] = [...pts.current.values()];
      const pc = pinch.current;
      const k = clampK((pc.v.k * Math.hypot(a.x - b.x, a.y - b.y)) / pc.d);
      const mx = (a.x + b.x) / 2;
      const my = (a.y + b.y) / 2;
      // the point that was under the fingers' middle stays under it
      const x = pc.v.cx + (pc.mx - sz.w / 2) / pc.v.k;
      const y = pc.v.cy + (pc.my - sz.h / 2) / pc.v.k;
      setView({ k, cx: x - (mx - sz.w / 2) / k, cy: y - (my - sz.h / 2) / k });
      return;
    }

    const dr = drag.current;
    if (dr && dr.id === e.pointerId && last) {
      if (!dr.moved && Math.hypot(p.x - dr.x0, p.y - dr.y0) > SLOP) {
        dr.moved = true;
        wrap.current?.setPointerCapture(e.pointerId);
        setHover(null);
      }
      if (dr.moved) panBy(p.x - last.x, p.y - last.y);
      return;
    }

    // hovering with a mouse or a pen: light what is under it and say what it is
    if (e.pointerType !== "touch") {
      const z = zoneAt(p.x, p.y, cur(view), sz);
      if (z !== hover) setHover(z);
      if (quiet !== null && z !== quiet) setQuiet(null);
      const t = tip.current;
      if (t) t.style.transform = `translate(${Math.round(p.x + 16)}px, ${Math.round(p.y + 18)}px)`;
    }
  };

  const up = (e: PointerEvent<HTMLDivElement>) => {
    pts.current.delete(e.pointerId);
    if (pts.current.size < 2) pinch.current = null;
    const dr = drag.current;
    if (dr && dr.id === e.pointerId) {
      if (dr.moved) {
        dragged.current = true;
        window.setTimeout(() => (dragged.current = false), 0);
      }
      drag.current = null;
    }
  };

  const key = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.target !== e.currentTarget) return;
    const step = e.shiftKey ? 160 : 60;
    const moves: Record<string, () => void> = {
      ArrowLeft: () => panBy(step, 0),
      ArrowRight: () => panBy(-step, 0),
      ArrowUp: () => panBy(0, step),
      ArrowDown: () => panBy(0, -step),
      "+": () => zoomBy(1.25),
      "=": () => zoomBy(1.25),
      "-": () => zoomBy(0.8),
      "0": () => setView(null),
    };
    const fn = moves[e.key];
    if (!fn) return;
    e.preventDefault();
    fn();
  };

  const v = size ? (view ?? fitted(size, top, ins)) : null;
  const vb = v && size ? `${(v.cx - size.w / (2 * v.k)).toFixed(2)} ${(v.cy - size.h / (2 * v.k)).toFixed(2)} ${(size.w / v.k).toFixed(2)} ${(size.h / v.k).toFixed(2)}` : `0 0 ${WIDTH} ${top + PLATE_H}`;
  // the grid moves and scales with the drawing: cells of 40 units, a heavier line every 200
  const gridStyle =
    v && size
      ? ({
          "--gx": `${(size.w / 2 - v.cx * v.k).toFixed(1)}px`,
          "--gy": `${(size.h / 2 - (v.cy - top) * v.k).toFixed(1)}px`,
          "--gs": `${(40 * v.k).toFixed(2)}px`,
          "--gm": `${(200 * v.k).toFixed(2)}px`,
          "--minor": v.k < 0.32 ? "0" : "1",
        } as CSSProperties)
      : {};
  const L = lightsOf(look);
  const fitPct = v && size ? Math.round((v.k / fitted(size, top, ins).k) * 100) : 100;

  return (
    <div className={s.gridWrap} style={{ "--field": look.field, "--ink": look.ink, "--ins": `${size && !isNarrow(size) ? Math.round(ins) : 0}px` } as CSSProperties}>
      <div
        ref={wrap}
        className={s.grid}
        style={gridStyle}
        tabIndex={0}
        role="group"
        aria-roledescription="map"
        aria-label="The Numogram. Drag to move it, Ctrl or ⌘ and scroll to zoom, or use the arrow keys, plus and minus. Pick a zone to read it."
        onPointerDown={down}
        onPointerMove={move}
        onPointerUp={up}
        onPointerCancel={up}
        onPointerLeave={(e) => {
          if (e.pointerType !== "touch" && !drag.current) {
            setHover(null);
            setQuiet(null);
          }
        }}
        onClickCapture={(e) => {
          if (dragged.current) {
            e.stopPropagation();
            e.preventDefault();
          }
        }}
        onClick={(e) => {
          // a click on the open grid, off every zone, lets go of what is lit
          if (!(e.target as Element).closest?.("[role=button]")) onClear();
        }}
        onDoubleClick={(e) => {
          if ((e.target as Element).closest?.("[role=button]")) return;
          const p = local(e);
          zoomBy(1.6, p.x, p.y);
        }}
        onKeyDown={key}
      >
        <svg className={s.gridSvg} viewBox={vb} preserveAspectRatio="xMidYMid meet">
          <Drawing look={bare} sel={sel} hover={shown} idp={idp} form={form} art={art} pair={pair} onPick={pickZone} />
        </svg>

        <div ref={tip} className={s.tip} hidden={hover === null} aria-hidden="true" style={hover === null ? undefined : ({ "--c": L[syzygyOf(hover).key as SyKey] } as CSSProperties)}>
          {hover !== null && <Tip zone={hover} />}
        </div>

        <div ref={hint} className={s.wheelHint} aria-hidden="true">
          Hold Ctrl (⌘ on a Mac) and scroll to zoom
        </div>
      </div>

      {children && (
        <div className={s.gridOver} data-panel={panelOpen ? "" : undefined}>
          {children}
        </div>
      )}

      <div className={s.zoomBar} role="group" aria-label="Zoom">
        <button type="button" className={s.zoomBtn} onClick={() => zoomBy(0.8)} aria-label="Zoom out" disabled={!!v && v.k <= MIN_K}>
          −
        </button>
        <button type="button" className={s.zoomPct} onClick={() => setView(null)} title="Fit it all in" aria-label={`Zoom ${fitPct}%. Fit it all in`}>
          {fitPct}%
        </button>
        <button type="button" className={s.zoomBtn} onClick={() => zoomBy(1.25)} aria-label="Zoom in" disabled={!!v && v.k >= MAX_K}>
          +
        </button>
        <button type="button" className={s.zoomFit} onClick={() => setView(null)} disabled={view === null}>
          Fit
        </button>
      </div>
    </div>
  );
}

/** The plate itself, drawn once per change of what is on it; moving and zooming only change the view box round it. */
const Drawing = memo(function Drawing({ look, sel, hover, idp, form, art, pair, onPick }: { look: Look; sel: readonly number[]; hover: number | null; idp: string; form: number; art: Art | null; pair: Pair | null; onPick: (zone: number) => void }) {
  return (
    <>
      <PlateDefs look={look} idp={idp} wide />
      {STAGE_PARTS.map((part) => (
        <PlatePart key={part} part={part} look={look} sel={sel} hover={hover} idp={idp} live form={form} art={art} pair={pair} onPick={part === "zones" ? onPick : undefined} />
      ))}
    </>
  );
});

/** What a hovered zone is, in a few words. */
function Tip({ zone }: { zone: number }) {
  const sy = syzygyOf(zone);
  const gate = GATES[zone];
  return (
    <>
      <span className={s.tipHead}>
        <b>Zone-{zone}</b> · {PLANETS[zone]}
      </span>
      <span className={s.tipLine}>
        {sy.demon} · {sy.current} · twin {9 - zone} · particle {ZONE_LORE[zone].particle}
      </span>
      <span className={s.tipLine}>{zone === 0 ? "Gate 0 opens on itself" : `Gate ${gate.value} runs to Zone-${gate.to}`} · click to read</span>
    </>
  );
}
