"use client";

import { hslToHex } from "@/lib/colour";
import { miniBtn } from "./form-styles";
import { useSiteRain, type RainControl } from "./rain-control";

/**
 * Each rain style's own colour, for its button: the site's
 * styles and the calculator's (its Decode is "new").
 */
const STYLE_TINT: Record<string, string> = {
  decode: "#7fe7ff",
  new: "#7fe7ff",
  matrix: "#3dff6e",
  ccru: "#ff5f7a",
  snow: "#e6f6ff",
  space: "#7fa8ff",
  off: "#8a949c",
};

/**
 * The rain's tuning: the style, density, speed and colour, with Follow cypher
 * and Reset. It sits under the rain switch in the top menu and on Settings.
 * On the calculator's page the top menu hands it the calculator's own rain.
 */
export function RainTune({ control }: { control?: RainControl }) {
  const site = useSiteRain();
  const r = control ?? site;
  return (
    <div className="flex flex-col gap-[7px] text-tiny text-ink-2">
      <div className="flex items-center gap-2">
        <span className="microcap w-[52px] shrink-0">Style</span>
        <span className="inline-flex flex-wrap gap-[3px]" role="group" aria-label="Rain style">
          {r.styles.map(({ key, label }) => {
            const on = r.style === key;
            const tint = STYLE_TINT[key] ?? "#a2ff57";
            return (
              <button
                key={key}
                type="button"
                onClick={() => r.setStyle(key)}
                aria-pressed={on}
                className={`${miniBtn} ${on ? "text-ink-1" : ""}`}
                style={{
                  borderColor: `color-mix(in srgb, ${tint} ${on ? 75 : 30}%, transparent)`,
                  background: on ? `color-mix(in srgb, ${tint} 20%, transparent)` : undefined,
                  boxShadow: on ? `0 0 14px -5px ${tint}` : undefined,
                }}
              >
                <span aria-hidden="true" className="w-1.5 h-1.5 rounded-full shrink-0" style={{ background: tint, boxShadow: `0 0 6px ${tint}` }} />
                {label}
              </button>
            );
          })}
        </span>
      </div>
      <Slider label="Density" min={0.2} max={2} step={0.05} value={r.density} onChange={r.setDensity} />
      <Slider label="Speed" min={0.3} max={2.5} step={0.05} value={r.speed} onChange={r.setSpeed} />
      <div className="flex items-center gap-2">
        <span className="microcap w-[52px] shrink-0">Colour</span>
        <input
          type="range"
          min={0}
          max={359}
          step={1}
          value={r.hue}
          onChange={(e) => r.setHue(Number(e.target.value))}
          aria-label="Rain hue"
          className="flex-1 min-w-0 accent-primary"
        />
        <input
          type="color"
          value={hslToHex(r.hue, r.sat * 100, 55)}
          onChange={(e) => r.setColour(e.target.value)}
          aria-label="Pick a rain colour"
          className="w-[22px] h-[22px] p-0 border border-line-ctrl bg-transparent cursor-pointer"
        />
      </div>
      <div className="flex items-center justify-between gap-2">
        <label className="flex items-center gap-[0.4em] cursor-pointer">
          <input type="checkbox" checked={r.follow} onChange={(e) => r.setFollow(e.target.checked)} className="accent-primary" />
          Follow cypher
        </label>
        <button type="button" onClick={r.reset} className={miniBtn}>
          Reset
        </button>
      </div>
    </div>
  );
}

/** The settings page's rain block: the same tuning. */
export function RainControls() {
  return <RainTune />;
}

function Slider({ label, min, max, step, value, onChange }: { label: string; min: number; max: number; step: number; value: number; onChange: (v: number) => void }) {
  return (
    <label className="flex items-center gap-2">
      <span className="microcap w-[52px] shrink-0">{label}</span>
      <input type="range" min={min} max={max} step={step} value={value} onChange={(e) => onChange(Number(e.target.value))} aria-label={label} className="flex-1 min-w-0 accent-primary" />
      <span className="font-mono text-micro text-ink-3 w-[34px] text-right">{value.toFixed(2)}x</span>
    </label>
  );
}
