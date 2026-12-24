import { useMemo } from "react";
import { RAIN_CYCLE, RAIN_LABEL, rain, useRain, type RainStyle } from "./rain-store";

/**
 * The rain as the top bar's switch and its tuning panel see it: the site's
 * own (rain-store.ts) on every page but the calculator, and the calculator's
 * own (calc-rain.ts) on the calculator's page, where the bar drops down over
 * it. Both go round their styles when the switch is pressed and tune the
 * same five things.
 */
export type RainControl = {
  /** The styles in the order the switch goes round them. */
  styles: { key: string; label: string }[];
  style: string;
  density: number;
  speed: number;
  hue: number;
  sat: number;
  follow: boolean;
  cycle: () => void;
  setStyle: (key: string) => void;
  setDensity: (v: number) => void;
  setSpeed: (v: number) => void;
  setHue: (h: number) => void;
  setColour: (hex: string) => void;
  setFollow: (on: boolean) => void;
  reset: () => void;
};

/** The label of the style that is on. */
export function rainNow(c: RainControl): string {
  return c.styles.find((s) => s.key === c.style)?.label ?? "Rain";
}

const SITE_STYLES = RAIN_CYCLE.map((key) => ({ key, label: RAIN_LABEL[key] }));
const isStyle = (k: string): k is RainStyle => (RAIN_CYCLE as string[]).includes(k);

export function useSiteRain(): RainControl {
  const r = useRain();
  return useMemo(
    () => ({
      styles: SITE_STYLES,
      style: r.style,
      density: r.density,
      speed: r.speed,
      hue: r.hue,
      sat: r.sat,
      follow: r.follow,
      cycle: () => rain.setStyle(RAIN_CYCLE[(RAIN_CYCLE.indexOf(r.style) + 1) % RAIN_CYCLE.length]),
      setStyle: (k: string) => {
        if (isStyle(k)) rain.setStyle(k);
      },
      setDensity: rain.setDensity,
      setSpeed: rain.setSpeed,
      setHue: rain.setHue,
      setColour: rain.setColour,
      setFollow: rain.setFollow,
      reset: rain.reset,
    }),
    [r],
  );
}
