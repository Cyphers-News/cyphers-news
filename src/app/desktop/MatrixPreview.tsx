"use client";

import { useEffect, useRef } from "react";
import { runGlyphRain } from "@/components/glyph-rain";
import { RAIN_DEFAULTS, rainColour } from "@/components/rain-store";
import s from "./desktop.module.css";

// Show the original green Matrix preset without changing a member's own settings.
const rain = { ...RAIN_DEFAULTS, follow: false };
const preset = { rain, colour: rainColour(rain, null) };

export function MatrixPreview() {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    let stop: (() => void) | undefined;
    const visibility = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) {
        stop ??= runGlyphRain(canvas, "matrix", rain.density, () => preset, true);
      } else {
        stop?.();
        stop = undefined;
      }
    });
    visibility.observe(canvas);
    return () => {
      visibility.disconnect();
      stop?.();
    };
  }, []);
  return <canvas ref={ref} aria-hidden="true" className={s.rain} />;
}
