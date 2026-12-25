"use client";

import { useRef, useState, type KeyboardEvent } from "react";
import { FX, fxFor, fxInWords, letterOf, NO_FX, type Fx } from "@/lib/year/fx";
import type { Mark } from "@/lib/year/label";
import { baseOf, brandNamed, colourFor, kitOf, NO_BRAND, type Brand } from "@/lib/year/look";
import { FxArt } from "./FxArt";
import type { CalendarLook } from "./look-store";
import { paintVars } from "./paint";
import { SwatchPicker } from "./SwatchPicker";
import s from "./colours.module.css";

/** At most this many brands show at first; "+ 5 more" brings the rest. */
const MOST = 6;

/** A look with nothing chosen in it is no look: the words decide. */
const tidy = (m: Mark): Mark | undefined => {
  const mark: Mark = {};
  if (m.colour) mark.colour = m.colour;
  else if (m.brand) mark.brand = m.brand;
  if (m.fx) mark.fx = m.fx;
  return Object.keys(mark).length ? mark : undefined;
};

/**
 * How one entry looks: the member's brands, and the eight
 * animations under them. What the entry's own words choose is lit by
 * itself, so nothing here has to be touched to add a note; a press picks
 * another, or none.
 */
export function LookRows({ text, mark, look, onMark, onBrands }: { text: string; mark: Mark | undefined; look: CalendarLook; onMark: (m: Mark | undefined) => void; onBrands: () => void }) {
  const { colour, brand } = colourFor(text, mark, look);
  const own = mark?.colour !== undefined;
  const named = brandNamed(text, look.brands);
  const [picking, setPicking] = useState(false);
  const custom = useRef<HTMLButtonElement>(null);
  const [all, setAll] = useState(false);
  // the one this entry wears is always among them
  const shownBrands = all || look.brands.length <= MOST + 1 ? look.brands : look.brands.filter((b, i) => i < MOST || b.key === brand?.key);
  const more = look.brands.length - shownBrands.length;

  const inWords = fxInWords(text);
  const { kind, byHand } = fxFor(text, mark);
  const [over, setOver] = useState<Fx | null>(null);

  const pickBrand = (b: Brand) => onMark(tidy({ ...mark, colour: undefined, brand: b.key === named?.key ? undefined : b.key }));
  const pickFx = (f: Fx) => {
    // the lit one again is off; the one the words choose needs no letter of its own
    const next = f === kind ? (inWords ? NO_FX : undefined) : f === inWords ? undefined : letterOf(f);
    onMark(tidy({ ...mark, fx: next }));
  };

  const shown = FX.find((f) => f.kind === (over ?? kind));
  const why = over && over !== kind ? "" : !kind ? (byHand ? "Off for this one" : "Press one to add it") : !look.fx ? "Still: they're off in Colours" : byHand ? "Your pick" : "From your words";

  // Escape folds the swatches, and only them
  const onKeyDown = (e: KeyboardEvent<HTMLElement>) => {
    if (e.key !== "Escape" || !picking) return;
    e.stopPropagation();
    setPicking(false);
    custom.current?.focus();
  };

  return (
    <div className={s.rows} style={paintVars(colour)} onKeyDown={onKeyDown}>
      <div role="group" aria-label="Colour" className={s.chips}>
        {shownBrands.map((b) => (
          <button key={b.key} type="button" className={s.chip} style={paintVars(b.colour)} title={b.name} aria-pressed={b.key === brand?.key} onClick={() => pickBrand(b)}>
            <span>{b.name}</span>
          </button>
        ))}
        {more > 0 && (
          <button type="button" className={s.chip} data-more="" onClick={() => setAll(true)}>
            + {more} more
          </button>
        )}
        {(look.brands.length > 0 || own) && (
          <button type="button" className={s.chip} style={paintVars(baseOf(look.mode))} aria-pressed={!brand && !own} onClick={() => onMark(tidy({ ...mark, colour: undefined, brand: named ? NO_BRAND : undefined }))}>
            {look.brands.length > 0 ? "No brand" : "No colour"}
          </button>
        )}
        <button ref={custom} type="button" className={s.chip} data-custom="" style={own ? paintVars(colour) : undefined} aria-pressed={own} aria-expanded={picking} onClick={() => setPicking(!picking)}>
          {own ? "Its own colour" : look.brands.length > 0 ? "Custom" : "Give it a colour"}
        </button>
      </div>

      {picking && (
        <div className={s.pickBox}>
          <SwatchPicker kit={kitOf(look)} value={own ? colour : null} label="A colour for this one" onPick={(hex) => onMark(tidy({ ...mark, colour: hex }))} />
          <button type="button" className={s.quiet} onClick={onBrands}>
            Or give a whole brand its colour
          </button>
        </div>
      )}

      <div className={s.fxRow}>
        <p className={s.caption}>
          <b>{shown ? shown.name : "Animation"}</b> {shown ? `${shown.does}${why ? ` · ${why}` : ""}` : why}
        </p>
        <div role="group" aria-label="Animation" className={s.tiles} onPointerLeave={() => setOver(null)}>
          {FX.map((f) => (
            <button
              key={f.kind}
              type="button"
              className={s.tile}
              aria-pressed={f.kind === kind}
              aria-label={`${f.name}: ${f.does.toLowerCase()}`}
              onClick={() => {
                setOver(null);
                pickFx(f.kind);
              }}
              // what it is, said above the row as a mouse or the keyboard comes to it (moved there: the row also slides under a resting mouse as the card grows)
              onPointerMove={(e) => e.pointerType === "mouse" && setOver(f.kind)}
              onFocus={(e) => e.currentTarget.matches(":focus-visible") && setOver(f.kind)}
              onBlur={() => setOver(null)}
            >
              <FxArt kind={f.kind} />
              {/* a finger has no hover to say what it is: there its name stands under it */}
              <span aria-hidden="true">{f.name}</span>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
