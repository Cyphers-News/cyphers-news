"use client";

import { useId, useState } from "react";
import { toHex, type Kit } from "@/lib/year/look";
import { paintVars } from "./paint";
import s from "./colours.module.css";

/**
 * Picking one colour: the kit's eight, and Custom for any other (the
 * device's own colour box, or a code typed in). Each press is the change:
 * the calendar shows it at once.
 */
export function SwatchPicker({ kit, value, label, onPick }: { kit: Kit; value: string | null; label: string; onPick: (hex: string) => void }) {
  const id = useId();
  const own = value !== null && !kit.colours.some((c) => c.hex === value);
  const [typed, setTyped] = useState<string | null>(null);
  // a finished code that is no colour stays in the box to be mended, and is said to be one
  const [wrong, setWrong] = useState(false);
  const pick = (hex: string) => {
    setTyped(null);
    setWrong(false);
    onPick(hex);
  };
  const type = (text: string, done: boolean) => {
    // "#f5a" is a whole colour, but on the way to "#f5a3c0" it isn't one yet: a short code counts once the typing is over
    const hex = done || /^\s*#?[0-9a-f]{6}\s*$/i.test(text) ? toHex(text) : null;
    if (hex && hex !== value) onPick(hex);
    const bad = done && !hex && text.trim() !== "";
    setWrong(bad);
    setTyped(done && !bad ? null : text);
  };
  return (
    <div role="group" aria-label={label} className={s.picker}>
      {kit.colours.map((c) => (
        <button key={c.hex} type="button" className={s.swatch} style={paintVars(c.hex)} aria-pressed={c.hex === value} aria-label={c.name} title={c.name} onClick={() => pick(c.hex)} />
      ))}
      <label className={s.custom} data-on={own || undefined} style={paintVars(own ? value : "#14181a")} title="Any colour you like">
        <input
          type="color"
          value={value ?? kit.colours[0].hex}
          onChange={(e) => {
            const hex = toHex(e.target.value);
            if (hex) pick(hex);
          }}
        />
        <span>Custom</span>
      </label>
      <input
        type="text"
        className={s.hex}
        value={typed ?? value ?? ""}
        placeholder="#1f86ff"
        aria-label="Colour code"
        aria-invalid={wrong || undefined}
        aria-describedby={wrong ? `${id}-wrong` : undefined}
        // room for the spaces a copied code brings along
        maxLength={16}
        autoComplete="off"
        autoCapitalize="none"
        spellCheck={false}
        onChange={(e) => type(e.target.value, false)}
        onBlur={() => typed !== null && type(typed, true)}
        onKeyDown={(e) => {
          if (e.key === "Escape" && typed !== null) {
            // drops the code being typed, and nothing else
            e.stopPropagation();
            setTyped(null);
            setWrong(false);
          }
          if (e.key !== "Enter") return;
          // it stands inside the note box too: Enter is for the colour here, not for Add
          e.preventDefault();
          type(e.currentTarget.value, true);
        }}
      />
      {wrong && (
        <p id={`${id}-wrong`} role="alert" className={s.wrong}>
          A code looks like #1f86ff.
        </p>
      )}
    </div>
  );
}
