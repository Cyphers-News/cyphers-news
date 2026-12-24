import { setMobileRain, useMobileRain } from "./mobile-rain";
import { useEffect, useMemo, useSyncExternalStore } from "react";
import type { RainControl } from "./rain-control";

/**
 * The calculator's own code rain (public/calc/coderain.js), for the site's
 * top bar on the calculator's page. The calculator draws its rain itself, in
 * seven styles of its own, so the bar's switch goes round those (Matrix, Off,
 * Snow, Void, Decode, CCRU, the calculator's order) and its panel tunes the
 * calculator's density, speed and colour through the calculator's own
 * functions. platform.js says when any of it changes, whoever changed it
 * (the bar, the calculator's Options menu, a preset, a restored workspace),
 * with the cyphers:calc-rain event.
 */
type CalcRainWindow = Window & {
  optMatrixCodeRain?: boolean;
  coderainStyle?: string;
  coderainDensity?: number;
  coderainSpeedMul?: number;
  coderainHue?: number;
  coderainSat?: number;
  optCoderainFollowCipher?: boolean;
  toggleCodeRain?: () => void;
  toggleCodeRainBtn?: () => void;
  coderainSetDensity?: (v: number) => void;
  coderainSetSpeed?: (v: number) => void;
  coderainSetHue?: (deg: number) => void;
  coderainSetColorFromPicker?: (hex: string) => void;
  coderainSetFollow?: (on: boolean) => void;
  coderainResetIntensity?: () => void;
};

export const CALC_RAIN_EVENT = "cyphers:calc-rain";

const STYLES = [
  { key: "matrix", label: "Matrix" },
  { key: "off", label: "Off" },
  { key: "snow", label: "Snow" },
  { key: "space", label: "Void" },
  { key: "new", label: "Decode" },
  { key: "ccru", label: "CCRU" },
];

type Snap = { style: string; density: number; speed: number; hue: number; sat: number; follow: boolean };

/** Until the calculator's scripts are in: what it starts with. */
const BEFORE: Snap = { style: "matrix", density: 0.5, speed: 1, hue: 148, sat: 0.45, follow: true };

const calc = () => window as CalcRainWindow;
const num = (v: unknown, fallback: number) => (typeof v === "number" && Number.isFinite(v) ? v : fallback);

let snap: Snap | null = null;

function read(): Snap {
  const c = calc();
  if (typeof c.coderainStyle !== "string") return BEFORE;
  return {
    style: c.optMatrixCodeRain ? c.coderainStyle : "off",
    density: num(c.coderainDensity, BEFORE.density),
    speed: num(c.coderainSpeedMul, BEFORE.speed),
    hue: num(c.coderainHue, BEFORE.hue),
    sat: num(c.coderainSat, BEFORE.sat),
    follow: !!c.optCoderainFollowCipher,
  };
}

function subscribe(onChange: () => void) {
  const changed = () => {
    snap = read();
    onChange();
  };
  window.addEventListener(CALC_RAIN_EVENT, changed);
  return () => window.removeEventListener(CALC_RAIN_EVENT, changed);
}

function getSnapshot(): Snap {
  if (snap === null) snap = read();
  return snap;
}

const actions = {

  setStyle: (key: string) => {
    const c = calc();
    if (typeof c.toggleCodeRain !== "function" || !STYLES.some((s) => s.key === key)) return;
    if (key === "off") c.optMatrixCodeRain = false;
    else {
      c.optMatrixCodeRain = true;
      c.coderainStyle = key;
    }
    setMobileRain(null);
    c.toggleCodeRain();
  },
  setDensity: (v: number) => calc().coderainSetDensity?.(v),
  setSpeed: (v: number) => calc().coderainSetSpeed?.(v),
  setHue: (h: number) => calc().coderainSetHue?.(h),
  setColour: (hex: string) => calc().coderainSetColorFromPicker?.(hex),
  setFollow: (on: boolean) => calc().coderainSetFollow?.(on),
  reset: () => calc().coderainResetIntensity?.(),
};

export function useCalcRain(): RainControl {
  const s = useSyncExternalStore(subscribe, getSnapshot, () => BEFORE);
  const choice = useMobileRain();
  useEffect(() => {
    const root = document.documentElement;
    if ((root.dataset.mobileRain ?? null) === choice) return;
    if (choice) root.dataset.mobileRain = choice;
    else delete root.dataset.mobileRain;
    calc().toggleCodeRain?.();
  }, [choice]);
  const style = choice === "off" ? "off" : choice === "on" && s.style === "off" ? calc().coderainStyle || "matrix" : s.style;
  return useMemo(() => ({
    styles: STYLES, ...s, style, ...actions,
    cycle: () => actions.setStyle(STYLES[(STYLES.findIndex((item) => item.key === style) + 1) % STYLES.length].key),
  }), [s, style]);
}
