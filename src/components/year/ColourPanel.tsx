"use client";

import { useEffect, useId, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { primaryBtn } from "@/components/form-styles";
import { BRAND_NAME_MAX, cleanName, inKit, KITS, kitOf, MAX_BRANDS, MODES, nextColour, type Brand, type Look, type Mode } from "@/lib/year/look";
import { isKept, readyDrafts, type BrandDraft } from "./drafts";
import { FxArt } from "./FxArt";
import { calendarLook, TOO_MANY, type CalendarLook, type Change } from "./look-store";
import { paintVars } from "./paint";
import { SwatchPicker } from "./SwatchPicker";
import s from "./colours.module.css";

/*
 * Colours: a mode, a kit, and a colour for each brand. The
 * panel opens over the month (a phone gets it as a sheet from the bottom), so
 * the calendar itself is the preview: every press repaints it.
 *
 * What a member does themselves is kept as they do it: a mode, a kit, a brand
 * they add, name or colour. Names the calendar found in their notes are only
 * guesses: ticked, they show on the calendar at once, and the one bright
 * button keeps them. Closing any other way keeps none of them: a name
 * in a family's calendar may be a child's, and no brand.
 */

/** A tiny month in a mode's colours, for its card: where the days are, and which of the colours each has. */
const DAYS: Record<number, number> = { 1: 0, 4: 1, 6: 0, 9: 2, 10: 0, 12: 3 };
export function TinyMonth({ mode }: { mode: Mode }) {
  const colours = [MODES.find((m) => m.id === mode)!.base, ...KITS[mode][0].colours.slice(0, 3).map((c) => c.hex)];
  return (
    <span className={s.tiny} aria-hidden="true">
      {Array.from({ length: 14 }, (_, i) => (
        <i key={i} style={i in DAYS ? { background: colours[DAYS[i]] } : undefined} />
      ))}
    </span>
  );
}

const Tick = () => (
  <svg viewBox="0 0 16 16" aria-hidden="true" focusable="false">
    <path d="m3.5 8.4 3 3 6-6.6" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);
const Cross = () => (
  <svg viewBox="0 0 16 16" aria-hidden="true" focusable="false">
    <path d="M4 4l8 8M12 4l-8 8" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
  </svg>
);

/** What has just been opened slides into sight (a ref: it runs once, as the thing appears). */
const inSight = (e: HTMLElement | null) => e?.scrollIntoView({ block: "nearest" });

/**
 * The keyboard comes along to the panel, and the page moves so the month,
 * which is the preview, is in sight: under the panel on a computer; over a
 * phone's sheet from its first coloured week on.
 */
export function showColours() {
  const panel = document.getElementById("year-colours");
  panel?.querySelector("h2")?.focus({ preventScroll: true });
  const sheet = window.matchMedia("(max-width: 767px)").matches;
  const smooth = !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const week = document.querySelector('[role="gridcell"][data-fill]:not([data-out])')?.closest('[role="row"]');
  const show = sheet ? (week ?? document.getElementById("year-month-title")) : panel;
  show?.scrollIntoView({ block: "start", behavior: smooth ? "smooth" : "auto" });
}

/** "Northlight, Harbour Coffee and Lantern Books"; the first two and how many more when there are many. */
const listed = (names: string[]) => {
  const all = names.length > 3 ? [...names.slice(0, 2), `${names.length - 2} more`] : names;
  return all.length > 1 ? `${all.slice(0, -1).join(", ")} and ${all[all.length - 1]}` : all[0];
};

/** How many of their entries wear a brand's colour, and how many say its name but were given a colour of their own. */
export type Worn = { on: number; own: number };
const NOWHERE: Worn = { on: 0, own: 0 };
function inNotes({ on, own }: Worn): string {
  if (on) return on === 1 ? "1 note" : `${on} notes`;
  if (own) return own === 1 ? "1 note, in its own colour" : `${own} notes, in their own colours`;
  return "Not in your notes yet";
}

/** One brand: its colour (a press opens the swatches under it), its name to type over, how many notes wear it, and what ends the row. */
function BrandRow({ id, look, name, colour, worn, dim, focus, open, onOpen, onName, onColour, children }: { id: string; look: CalendarLook; name: string; colour: string; worn: Worn; dim?: boolean; focus?: boolean; open: boolean; onOpen: () => void; onName: (name: string) => void; onColour: (hex: string) => void; children: ReactNode }) {
  // what is being typed counts once it is finished: Enter, or on to something else
  const [typed, setTyped] = useState<string | null>(null);
  const finish = () => {
    if (typed === null) return;
    setTyped(null);
    onName(typed);
  };
  return (
    <>
      <li className={s.brand} data-dim={dim || undefined} data-open={open || undefined} style={paintVars(colour)}>
        <button id={id} type="button" className={s.brandColour} aria-expanded={open} aria-label={`Colour for ${name || "this brand"}`} title="Change the colour" onClick={onOpen} />
        {/* a label, so the whole row beside the swatch is the name's: a finger need not hit the word itself */}
        <label className={s.brandWords}>
          <input
            type="text"
            value={typed ?? name}
            placeholder="Name it"
            aria-label="Brand name"
            title={name}
            maxLength={BRAND_NAME_MAX}
            autoComplete="off"
            spellCheck={false}
            autoFocus={focus}
            enterKeyHint="done"
            onChange={(e) => setTyped(e.target.value)}
            onBlur={finish}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                // the cursor stays for who types on keys; a phone's keyboard goes away and shows the calendar
                if (window.matchMedia("(pointer: coarse)").matches) e.currentTarget.blur();
                else finish();
              } else if (e.key === "Escape" && typed !== null) {
                e.stopPropagation();
                setTyped(null);
              }
            }}
          />
          <small>{inNotes(worn)}</small>
        </label>
        {children}
      </li>
      {open && (
        <li ref={inSight} className={s.brandPicker}>
          <SwatchPicker kit={kitOf(look)} value={colour} label={`Colours for ${name || "this brand"}`} onPick={onColour} />
        </li>
      )}
    </>
  );
}

const WEARS = "Any note that says the name wears its colour.";

/** A line of the list: a brand of theirs, or one on its way (both, once a guess has been kept). */
type Row = { key: string; brand?: Brand; draft?: BrandDraft };

export function ColourPanel({
  look,
  drafts,
  worn,
  onDrafts,
  onTell,
  onClose,
  children,
}: {
  look: CalendarLook;
  drafts: BrandDraft[];
  /** Where each brand stands in their entries, by its key. */
  worn: Map<string, Worn>;
  onDrafts: (next: BrandDraft[]) => void;
  /** Says what was done, with its Undo. */
  onTell: (text: string, undo?: () => void) => void;
  /** Closes the panel, with the ticked guesses kept or not. Hands back what is wrong when they can't be. */
  onClose: (keep: boolean) => string | null;
  /** On a phone the last change's Undo stands in the sheet, which covers the place where it would float. */
  children?: ReactNode;
}) {
  const id = useId();
  const list = useRef<HTMLUListElement>(null);
  const addButton = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const ready = readyDrafts(look, drafts);
  /** A brand's colour button, for the keyboard to come back to. */
  const colourId = (key: string) => `${id}-${key}`;

  useEffect(showColours, []);

  /** What a change came to: said under the brands when it could not be done, with an Undo when there is something to say. */
  const say = (change: Change, text?: string) => {
    setError(change.error ?? null);
    if (change.error === undefined && text) onTell(text, change.undo);
  };
  const choose = (patch: Partial<Look>) => {
    const next = { mode: patch.mode ?? look.mode, kit: patch.kit ?? look.kit };
    const change = calendarLook.set(patch);
    say(change);
    if (change.error === undefined) onDrafts(drafts.map((d) => ({ ...d, colour: inKit(d.colour, look, next) })));
  };
  /** A new name or colour, typed or picked by the member: that brand is kept there and then, a guess too. */
  const give = ({ key, brand, draft }: Row, patch: { name?: string; colour?: string }) => {
    const had = brand ?? draft!;
    const next = { ...had, ...patch, name: cleanName(patch.name ?? had.name) };
    if (next.name === had.name && next.colour === had.colour) return;
    if (brand || !draft) return say(calendarLook.setBrand(key, patch));
    // a guess with its name rubbed out keeps the one it had
    if (!next.name && draft.found) return setError("A brand needs a name.");
    const added = next.name ? calendarLook.addBrands([next]) : null;
    // refused (they have that one): a guess stays as it was; a new one keeps what was typed, to be put right
    if (draft.found && added?.error !== undefined) return say(added);
    // one typed in here has done its waiting; a guess stays in its place, which is the brand's now
    const typedIn = !draft.found && added !== null && added.error === undefined;
    onDrafts(typedIn ? drafts.filter((d) => d.key !== key) : drafts.map((d) => (d.key === key ? { ...draft, ...next, on: true } : d)));
    if (added) say(added, `${next.name} added`);
    // it moves up among the brands, and on a phone the line that says so makes the foot taller: the new row stood under it
    if (typedIn) requestAnimationFrame(() => inSight(document.getElementById(colourId(key))?.closest("li") ?? null));
  };
  const toggle = (row: string) => setOpen(open === row ? null : row);
  const add = () => {
    // the one still waiting for its name is the new one
    const blank = drafts.find((d) => !d.found && !cleanName(d.name) && !isKept(look, d));
    if (blank) return document.getElementById(colourId(blank.key))?.parentElement?.querySelector("input")?.focus();
    if (look.brands.length + ready.length >= MAX_BRANDS) return setError(TOO_MANY);
    setError(null);
    const colour = nextColour(look, [...look.brands, ...drafts].map((b) => b.colour));
    onDrafts([...drafts, { key: calendarLook.freshKey(drafts.map((d) => d.key)), name: "", colour, on: true, found: false }]);
  };
  /** Takes a row out. The keyboard goes on to the row that comes up in its place, or to Add a brand. */
  const remove = (key: string, at: number, brand?: Brand) => {
    onDrafts(drafts.filter((d) => d.key !== key));
    if (brand) say(calendarLook.removeBrand(brand), `${brand.name} removed`);
    requestAnimationFrame(() => {
      const ends = list.current?.querySelectorAll<HTMLElement>("[data-end]");
      ((ends?.length ? ends[Math.min(at, ends.length - 1)] : null) ?? addButton.current)?.focus();
    });
  };
  const close = (keepThem: boolean) => {
    const wrong = onClose(keepThem);
    if (wrong) setError(wrong);
  };
  const onKeyDown = (e: KeyboardEvent<HTMLElement>) => {
    if (e.key !== "Escape") return;
    e.stopPropagation();
    // Escape folds the swatches first, then closes
    if (!open) return close(false);
    setOpen(null);
    document.getElementById(colourId(open))?.focus();
  };

  // theirs, then the one being typed (where it will stand), then the guesses; a guess that has been kept stays in its place, so nothing jumps under a finger
  const rows: Row[] = [
    ...look.brands.filter((b) => !drafts.some((d) => d.key === b.key)).map((brand) => ({ key: brand.key, brand })),
    ...drafts.filter((d) => !d.found).map((draft) => ({ key: draft.key, draft })),
    ...drafts.flatMap((draft) => {
      const brand = look.brands.find((b) => b.key === draft.key);
      // one kept meanwhile under another key (in another tab) stands among theirs already
      return draft.found && (brand || !isKept(look, draft)) ? [{ key: draft.key, draft, brand }] : [];
    }),
  ];

  return (
    <section id="year-colours" className={`${s.panel} print:hidden`} aria-labelledby={`${id}-title`} onKeyDown={onKeyDown}>
      <header className={s.head}>
        <h2 id={`${id}-title`} tabIndex={-1} className="display">
          Your colours
        </h2>
        <button type="button" role="switch" aria-checked={look.fx} className={s.switch} onClick={() => choose({ fx: !look.fx })}>
          <span aria-hidden="true" className={s.switchArt}>
            <FxArt kind="birthday" />
            <FxArt kind="stream" />
            <FxArt kind="holiday" />
          </span>
          Animations
          <span aria-hidden="true" className={s.track} />
          <span aria-hidden="true" className={s.switchWord}>
            {look.fx ? "On" : "Off"}
          </span>
        </button>
        <button id="year-colours-close" type="button" className={s.close} onClick={() => close(false)} aria-label="Close Colours">
          <Cross />
        </button>
      </header>

      <div className={s.steps}>
        <section aria-labelledby={`${id}-mode`} className={s.step} data-step="mode">
          <h3 id={`${id}-mode`}>
            <b>1</b> Mode
          </h3>
          <div className={s.cards}>
            {MODES.map((m) => (
              <button key={m.id} type="button" className={s.mode} style={paintVars(m.base)} aria-pressed={look.mode === m.id} onClick={() => choose({ mode: m.id })}>
                <TinyMonth mode={m.id} />
                <span className={s.cardName}>{m.name}</span>
              </button>
            ))}
          </div>
        </section>

        <section aria-labelledby={`${id}-kit`} className={s.step} data-step="kit">
          <h3 id={`${id}-kit`}>
            <b>2</b> Kit
          </h3>
          <div className={s.cards}>
            {KITS[look.mode].map((k) => (
              <button key={k.id} type="button" className={s.kit} aria-pressed={k.id === kitOf(look).id} onClick={() => choose({ kit: k.id })}>
                <span className={s.cardName}>{k.name}</span>
                <span className={s.kitColours} aria-hidden="true">
                  {k.colours.map((c) => (
                    <i key={c.hex} style={{ background: c.hex }} />
                  ))}
                </span>
              </button>
            ))}
          </div>
        </section>

        <section aria-labelledby={`${id}-brands`} className={s.step} data-step="brands">
          <div className={s.stepHead}>
            <h3 id={`${id}-brands`}>
              <b>3</b> Your brands
            </h3>
            {/* up here, so it is in reach however long the list gets */}
            {rows.length > 0 && (
              <button ref={addButton} type="button" className={s.add} onClick={add}>
                <span aria-hidden="true">＋</span> Add a brand
              </button>
            )}
          </div>
          {rows.length ? (
            <ul ref={list} className={s.brands} data-many={rows.length > 3 || undefined}>
              {rows.map(({ key, brand, draft }, at) => (
                <BrandRow
                  key={key}
                  id={colourId(key)}
                  look={look}
                  name={brand?.name ?? draft!.name}
                  colour={brand?.colour ?? draft!.colour}
                  worn={worn.get(key) ?? NOWHERE}
                  dim={!brand && !draft!.on}
                  focus={draft && !draft.found}
                  open={open === key}
                  onOpen={() => toggle(key)}
                  onName={(name) => give({ key, brand, draft }, { name })}
                  onColour={(colour) => give({ key, brand, draft }, { colour })}
                >
                  {!brand && draft!.found ? (
                    <button type="button" role="checkbox" data-end="" aria-checked={draft!.on} aria-label={`Use ${draft!.name || "this one"}`} className={s.tick} onClick={() => onDrafts(drafts.map((d) => (d.key === key ? { ...d, on: !d.on } : d)))}>
                      <span>
                        <Tick />
                      </span>
                    </button>
                  ) : (
                    <button type="button" data-end="" className={s.end} aria-label={`Remove ${brand?.name || draft?.name || "this one"}`} title="Remove" onClick={() => remove(key, at, brand)}>
                      <Cross />
                    </button>
                  )}
                </BrandRow>
              ))}
            </ul>
          ) : (
            <button ref={addButton} type="button" className={s.none} onClick={add}>
              <span>
                <span aria-hidden="true">＋</span> Add a brand
              </span>
              <small>{WEARS}</small>
            </button>
          )}
          <div className={s.foot}>
            {children}
            <div className={s.done}>
              <p className={s.hint} role={error ? "alert" : undefined} data-bad={error ? "" : undefined}>
                {error ?? (ready.length ? "Found in your notes. The button keeps the ticked ones." : rows.length ? WEARS : "")}
              </p>
              <button type="button" className={primaryBtn} onClick={() => close(true)}>
                {ready.length ? "Use these colours" : "Done"}
              </button>
            </div>
          </div>
        </section>
      </div>
    </section>
  );
}

/**
 * The first time: three modes to press, over the month (nobody
 * is pink unless they pick it). One press repaints the calendar and opens
 * Colours for the rest; "Not now" is remembered in this browser. A member who
 * picked a mode and never got to the brands (on their phone, say) is offered
 * those instead: `brands` are the ones in their notes.
 */
export function ColourInvite({ brands, onPick, onBrands, onSkip }: { brands: string[] | null; onPick: (mode: Mode) => void; onBrands: () => void; onSkip: () => void }) {
  return (
    <section aria-labelledby="year-invite" className={`${s.invite} print:hidden`}>
      <div className={s.inviteWords}>
        <h2 id="year-invite" className="display">
          {brands ? "Your brands, your colours" : "Your calendar, your colours"}
        </h2>
        <p>
          {brands ? `${listed(brands)} can ${brands.length > 1 ? "each have a colour of their" : "have a colour of its"} own.` : "Pick a look, then give each of your brands its own colour."}{" "}
          <button type="button" className={s.quiet} onClick={onSkip}>
            Not now
          </button>
        </p>
      </div>
      {brands ? (
        <button type="button" className={primaryBtn} onClick={onBrands}>
          Choose colours
        </button>
      ) : (
        <div className={s.inviteCards}>
          {MODES.map((m) => (
            <button key={m.id} type="button" className={s.inviteCard} style={paintVars(m.base)} onClick={() => onPick(m.id)}>
              <TinyMonth mode={m.id} />
              <span className={s.cardName}>{m.name}</span>
            </button>
          ))}
        </div>
      )}
    </section>
  );
}
