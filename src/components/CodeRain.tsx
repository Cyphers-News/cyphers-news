"use client";

import { useEffect, useRef } from "react";
import { CYPHER_BY_NAME } from "@/lib/cyphers/engine";
import { useCalc } from "./calc/store";
import { RAIN_DEFAULTS, rainColour, useRain } from "./rain-store";

import { runGlyphRain, type Live } from "./glyph-rain";

/*
 * Snow, for winter: soft flakes in three depths, the near ones larger,
 * faster and brighter, each drifting on its own slow sway. Density sets how
 * many, speed how fast they fall; the colour is a faint tint of the rain's
 * own. Reduced motion gets one still frame; a hidden tab stops the loop.
 */
type Flake = { x: number; y: number; r: number; v: number; sway: number; phase: number; a: number };

function runSnow(canvas: HTMLCanvasElement, density: number, live: () => Live): () => void {
  const ctx = canvas.getContext("2d");
  if (!ctx) return () => undefined;
  const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  let w = 0;
  let h = 0;
  let dpr = 1;
  let flakes: Flake[] = [];
  let frame = 0;
  let last = 0;

  const flake = (y?: number): Flake => {
    const depth = Math.random();
    const r = 0.8 + depth * depth * 2.8;
    return { x: Math.random() * w, y: y ?? Math.random() * h, r, v: 0.35 + depth * 1.25, sway: 0.3 + Math.random() * 0.9, phase: Math.random() * Math.PI * 2, a: 0.35 + depth * 0.65 };
  };
  const resize = () => {
    dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    w = window.innerWidth;
    h = window.innerHeight;
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const n = Math.round(((w * h) / 9000) * density);
    flakes = Array.from({ length: Math.max(40, Math.min(600, n)) }, () => flake());
  };
  const sprite=document.createElement("canvas")
  sprite.width=sprite.height=48
  const brush=sprite.getContext("2d")
  if(!brush)return ()=>undefined
  let lastTint=""
  const draw = () => {
    const { rain, colour } = live();
    ctx.clearRect(0, 0, w, h);
    const tint = `hsl(${colour.h} ${Math.min(25, Math.round(colour.s * 30))}% 94%)`;
    if(lastTint!==tint){
      brush.clearRect(0,0,48,48)
      brush.fillStyle=brush.shadowColor=tint
      brush.shadowBlur=12
      brush.beginPath()
      brush.arc(24,24,6,0,Math.PI*2)
      brush.fill()
      lastTint=tint
    }
    for (const f of flakes) {
      f.y += f.v * rain.speed;
      f.phase += 0.012 * rain.speed;
      f.x += Math.sin(f.phase) * f.sway * 0.35;
      if (f.y - f.r > h) Object.assign(f, flake(-f.r * 2));
      if (f.x < -10) f.x = w + 5;
      else if (f.x > w + 10) f.x = -5;
      ctx.globalAlpha = f.a;
      ctx.drawImage(sprite, f.x - f.r*4, f.y - f.r*4, f.r*8, f.r*8);
    }
    ctx.globalAlpha = 1;
    ctx.shadowBlur = 0;
  };
  const loop = (now: number) => {
    frame = requestAnimationFrame(loop);
    if (now - last < 33) return;
    last = now;
    draw();
  };
  const start = () => {
    cancelAnimationFrame(frame);
    if (document.hidden) return;
    if (still) return draw();
    frame = requestAnimationFrame(loop);
  };
  const onVisibility = () => (document.hidden ? cancelAnimationFrame(frame) : start());
  const onResize = () => {
    resize();
    if (still) draw();
  };
  resize();
  start();
  window.addEventListener("resize", onResize);
  document.addEventListener("visibilitychange", onVisibility);
  return () => {
    cancelAnimationFrame(frame);
    window.removeEventListener("resize", onResize);
    document.removeEventListener("visibilitychange", onVisibility);
  };
}

/*
 * Space: a slow drift through a field of stars, as unhurried as the snow.
 * Each star comes from far off towards the viewer, growing and brightening
 * as it nears and gently twinkling, with now and then a faint shooting star.
 * Density sets how many, speed how fast the drift; the colour is a faint
 * tint of the rain's own. Reduced motion gets one still frame; a hidden tab
 * stops the loop.
 */
type Star = { x: number; y: number; z: number; tw: number };
type Shooter = { x: number; y: number; vx: number; vy: number; life: number };

function runSpace(canvas: HTMLCanvasElement, density: number, live: () => Live): () => void {
  const ctx = canvas.getContext("2d");
  if (!ctx) return () => undefined;
  const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  let w = 0;
  let h = 0;
  let dpr = 1;
  const glow = document.createElement("canvas");
  glow.width = glow.height = 32;
  let glowTint = "";
  let stars: Star[] = [];
  let shooter: Shooter | null = null;
  let frame = 0;
  let last = 0;

  const star = (z?: number): Star => ({ x: Math.random() * 2 - 1, y: Math.random() * 2 - 1, z: z ?? 0.08 + Math.random() * 0.92, tw: Math.random() * Math.PI * 2 });
  const resize = () => {
    dpr = Math.min(window.devicePixelRatio || 1, 1.25);
    w = window.innerWidth;
    h = window.innerHeight;
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const n = Math.round(((w * h) / 5000) * density);
    stars = Array.from({ length: Math.max(60, Math.min(700, n)) }, () => star());
  };
  const draw = () => {
    const { rain, colour } = live();
    ctx.clearRect(0, 0, w, h);
    const tint = `hsl(${colour.h} ${Math.min(30, Math.round(colour.s * 35))}% 92%)`;
    const cx = w / 2;
    const cy = h / 2;
    const k = Math.max(w, h) * 0.5;
    ctx.fillStyle = tint;
    // Reuse one soft star instead of blurring every particle every frame.
    if (glowTint !== tint) {
      const brush = glow.getContext("2d");
      if (!brush) return;
      glowTint = tint;
      const g = brush.createRadialGradient(16, 16, 0, 16, 16, 16);
      g.addColorStop(0, tint);
      g.addColorStop(0.21, tint);
      g.addColorStop(0.29, "rgba(255,255,255,.24)");
      g.addColorStop(1, "rgba(255,255,255,0)");
      brush.clearRect(0, 0, 32, 32);
      brush.fillStyle = g;
      brush.fillRect(0, 0, 32, 32);
    }
    for (let i = 0; i < stars.length; i++) {
      let s = stars[i];
      s.z -= 0.0009 * rain.speed;
      s.tw += 0.05 * rain.speed;
      const sx = cx + (s.x / s.z) * k;
      const sy = cy + (s.y / s.z) * k;
      if (s.z <= 0.04 || sx < -20 || sx > w + 20 || sy < -20 || sy > h + 20) {
        stars[i] = s = star(1);
        continue;
      }
      // even the far ones show (a full sky), the near ones larger and brighter
      const near = 1 - s.z;
      const r = 0.6 + near * near * 2.2;
      ctx.globalAlpha = (0.35 + 0.65 * Math.min(1, near * 1.6)) * (0.65 + 0.35 * Math.sin(s.tw));
      ctx.drawImage(glow, sx - r * 4, sy - r * 4, r * 8, r * 8);
    }
    // now and then a faint shooting star across the top half
    if (!shooter && !still && Math.random() < 0.003 * rain.speed) {
      const fromLeft = Math.random() < 0.5;
      shooter = { x: fromLeft ? Math.random() * w * 0.4 : w - Math.random() * w * 0.4, y: Math.random() * h * 0.45, vx: (fromLeft ? 1 : -1) * (7 + Math.random() * 4), vy: 2 + Math.random() * 2, life: 1 };
    }
    if (shooter) {
      const sh = shooter;
      const tail = ctx.createLinearGradient(sh.x, sh.y, sh.x - sh.vx * 9, sh.y - sh.vy * 9);
      tail.addColorStop(0, tint);
      tail.addColorStop(1, "transparent");
      ctx.globalAlpha = sh.life * 0.8;
      ctx.shadowBlur = 0;
      ctx.strokeStyle = tail;
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(sh.x, sh.y);
      ctx.lineTo(sh.x - sh.vx * 9, sh.y - sh.vy * 9);
      ctx.stroke();
      sh.x += sh.vx * rain.speed;
      sh.y += sh.vy * rain.speed;
      sh.life -= 0.025 * rain.speed;
      if (sh.life <= 0) shooter = null;
    }
    ctx.globalAlpha = 1;
    ctx.shadowBlur = 0;
  };
  const loop = (now: number) => {
    frame = requestAnimationFrame(loop);
    if (now - last < 33) return;
    last = now;
    draw();
  };
  const start = () => {
    cancelAnimationFrame(frame);
    if (document.hidden) return;
    if (still) return draw();
    frame = requestAnimationFrame(loop);
  };
  const onVisibility = () => (document.hidden ? cancelAnimationFrame(frame) : start());
  const onResize = () => {
    resize();
    if (still) draw();
  };
  resize();
  start();
  window.addEventListener("resize", onResize);
  document.addEventListener("visibilitychange", onVisibility);
  return () => {
    cancelAnimationFrame(frame);
    window.removeEventListener("resize", onResize);
    document.removeEventListener("visibilitychange", onVisibility);
  };
}

export function CodeRain() {
  const r = useRain();
  const calc = useCalc();
  const ref = useRef<HTMLCanvasElement>(null);
  const liveRef = useRef<Live>({ rain: RAIN_DEFAULTS, colour: rainColour(RAIN_DEFAULTS, null) });

  const selected = calc.breakCypher ?? calc.enabled[0] ?? null;
  const cypherColour = selected ? (CYPHER_BY_NAME.get(selected)?.colour ?? null) : null;

  // colour and speed are read every frame through the ref, so changing them never restarts the field
  useEffect(() => {
    liveRef.current = { rain: r, colour: rainColour(r, cypherColour) };
  });

  // with the rain off there is nothing else for a picked colour to apply to, so it tints the page
  useEffect(() => {
    const root = document.documentElement;
    if (r.style === "off" && r.picked) root.style.setProperty("--rain-tint", `hsl(${r.hue} ${Math.min(30, Math.round(r.sat * 100))}% 11%)`);
    else root.style.removeProperty("--rain-tint");
  }, [r.style, r.picked, r.hue, r.sat]);

  const style = r.style;
  const density = r.density;

  // Space is a black sky: the page drops its ground colour and glow while it runs (globals.css)
  useEffect(() => {
    const root = document.documentElement;
    if (style === "space") root.setAttribute("data-rain", "space");
    else root.removeAttribute("data-rain");
    return () => root.removeAttribute("data-rain");
  }, [style]);
  useEffect(() => {
    const canvas = ref.current;
    if (!canvas || style === "off") return;
    if (style === "snow") return runSnow(canvas, density, () => liveRef.current);
    if (style === "space") return runSpace(canvas, density, () => liveRef.current);
    return runGlyphRain(canvas, style, density, () => liveRef.current);
  }, [style, density]);

  if (style === "off") return null;
  // a canvas is a replaced element: without explicit width and height it takes its backing-store size, not the viewport.
  // At a quarter strength the rain is weather behind the page, not a thing the text competes with; the field itself is
  // drawn at full strength, so the sliders still do what they say.
  // snow and space are soft dots, not glyphs: they need more of their strength to read at all (space most, on its black sky)
  return <canvas data-code-rain="" ref={ref} aria-hidden="true" className={`fixed inset-0 w-full h-full -z-10 pointer-events-none ${style === "space" ? "opacity-[0.85]" : style === "snow" ? "opacity-[0.6]" : "opacity-[0.16]"}`} />;
}
