import { useSyncExternalStore } from "react";
import { kept, KEPT_FULL, type KeptDate } from "@/components/dates/kept-store";
import { readMark, writeMark, type Mark } from "@/lib/year/label";
import { BRAND_ROW, brandsIn, cleanName, FIRST_LOOK, inKit, isHex, kitOf, LOOK_ROW, MAX_BRANDS, newKey, PLAN_ROW, plainText, readLook, writeBrand, writeLook, type Brand, type Look, type Paint } from "@/lib/year/look";
import { dayOf } from "@/lib/year/types";

/*
 * The calendar's colours as the page reads and changes them.
 * They are rows of the kept-dates list, so they are saved to the member's
 * account with it and follow them to every device; src/lib/year/look.ts says
 * what each row holds.
 *
 * A brand that is removed keeps its row, emptied: the account sync pushes a
 * row it finds in only one place, so a row simply taken out would come back
 * from the member's other device. The emptied one is the newer, and wins.
 */

export type CalendarLook = Look &
  Paint & {
    /** A mode has been picked (until then the calendar is in the site's own colours). */
    chosen: boolean;
    /** No brand has been added yet, not even one that was taken away again: the likely ones in their notes come ready ticked. */
    firstBrands: boolean;
  };

const NEVER: CalendarLook = { ...FIRST_LOOK, brands: [], plans: new Map(), chosen: false, firstBrands: true };
/** How many emptied brand rows are kept for the other devices to hear of. */
const MOST_GONE = 24;

let readFrom: KeptDate[] | null = null;
let look: CalendarLook = NEVER;

/** The look in the list, worked out once for each new list. */
function load(): CalendarLook {
  const rows = kept.all();
  if (rows === readFrom) return look;
  readFrom = rows;
  const own = rows.find((r) => r.id === LOOK_ROW);
  const chosen = own ? readLook(own.label) : null;
  const plans = new Map<string, Mark>();
  for (const r of rows) {
    const mark = r.id.startsWith(PLAN_ROW) ? readMark(r.label) : null;
    if (mark) plans.set(r.id.slice(PLAN_ROW.length), mark);
  }
  look = { ...(chosen ?? FIRST_LOOK), brands: brandsIn(rows), plans, chosen: chosen !== null, firstBrands: !rows.some((r) => r.id.startsWith(BRAND_ROW)) };
  return look;
}

/** The calendar's mode, kit, brands and switch, as they are now. */
export function useLook(): CalendarLook {
  return useSyncExternalStore(kept.subscribe, load, () => NEVER);
}

/** What a change came to: what is wrong in plain words, or the way back. */
export type Change = { error: string } | { error?: undefined; undo: () => void };
const NOTHING: Change = { undo: () => {} };
export const TOO_MANY = `${MAX_BRANDS} brands is the most. Remove one you don't need to add another.`;

type Row = { id: string; label: string };

/** Writes rows in one change; the undo writes back what they said before (a new one is emptied, so an account that has it already hears of it). */
function write(rows: Row[]): Change {
  const before = new Map(kept.all().map((r) => [r.id, r.label]));
  const iso = dayOf(new Date());
  if (!kept.put(rows.map((r) => ({ ...r, iso })))) return { error: KEPT_FULL };
  return {
    undo: () => {
      kept.put(rows.map((r) => ({ id: r.id, iso, label: before.get(r.id) ?? "" })));
    },
  };
}

/** The same name twice is one brand, whatever its capitals and accents. */
const sameName = (a: string, b: string) => plainText(a) === plainText(b);

/** A brand's rows with one label: its own and its twin's (added on another device before the two met), which would bring the old name back if it were left behind. */
const rowsOf = (brand: Brand, label: string): Row[] => [brand.key, ...(brand.also ?? [])].map((k) => ({ id: BRAND_ROW + k, label }));

/** A brand to add. A name found in the notes has its key already, so a note can wear it before it is kept. */
export type NewBrand = { key?: string; name: string; colour: string };

export const calendarLook = {
  now: load,

  /**
   * A mode, a kit or the switch. Brands still wearing a colour that was
   * handed out move to the same place in the new kit; a colour of the
   * member's own stays.
   */
  set(patch: Partial<Look>): Change {
    const was = load();
    const next: Look = { mode: patch.mode ?? was.mode, kit: patch.kit ?? was.kit, fx: patch.fx ?? was.fx };
    next.kit = kitOf(next).id;
    const same = next.mode === was.mode && next.kit === was.kit;
    return write([{ id: LOOK_ROW, label: writeLook(next) }, ...(same ? [] : was.brands.flatMap((b) => rowsOf(b, writeBrand(inKit(b.colour, was, next), b.name))))]);
  },

  /** A key for a brand on its way in, one that neither a kept brand (nor one taken away) nor any of `more` has. */
  freshKey(more: string[] = []): string {
    return newKey([...kept.all().flatMap((r) => (r.id.startsWith(BRAND_ROW) ? [r.id.slice(BRAND_ROW.length)] : [])), ...more]);
  },

  /**
   * Brands to add, all at once. One that is theirs already is left as it is:
   * its colour may be their own choice, and it used to be written over
   * without a word. When there is nothing new in the list, it says so.
   */
  addBrands(list: NewBrand[]): Change {
    const { brands } = load();
    const fresh: Required<NewBrand>[] = [];
    let had: Brand | undefined;
    for (const { key, name, colour } of list) {
      const said = cleanName(name);
      if (!said || !isHex(colour)) continue;
      const theirs = brands.find((b) => sameName(b.name, said));
      had ??= theirs;
      if (theirs || fresh.some((f) => sameName(f.name, said))) continue;
      const free = key && !brands.some((b) => b.key === key || b.also?.includes(key));
      fresh.push({ key: free ? key : calendarLook.freshKey([...fresh, ...list].flatMap((f) => f.key ?? [])), name: said, colour });
    }
    if (!fresh.length) return had ? { error: `You already have ${had.name}.` } : NOTHING;
    if (brands.length + fresh.length > MAX_BRANDS) return { error: TOO_MANY };
    return write(fresh.map((f) => ({ id: BRAND_ROW + f.key, label: writeBrand(f.colour, f.name) })));
  },

  /** A brand's new name or colour. */
  setBrand(key: string, patch: { name?: string; colour?: string }): Change {
    const { brands } = load();
    const brand = brands.find((b) => b.key === key);
    if (!brand) return NOTHING;
    const name = cleanName(patch.name ?? brand.name);
    const colour = patch.colour && isHex(patch.colour) ? patch.colour : brand.colour;
    if (!name) return { error: "A brand needs a name." };
    const other = brands.find((b) => b.key !== key && sameName(b.name, name));
    if (other) return { error: `You already have ${other.name}.` };
    return write(rowsOf(brand, writeBrand(colour, name)));
  },

  /** Takes a brand away, its twins too. */
  removeBrand(brand: Brand): Change {
    const change = write(rowsOf(brand, ""));
    // enough of the emptied ones for the other devices to have heard; the oldest can really go
    const gone = kept.all().filter((r) => r.id.startsWith(BRAND_ROW) && !r.label).sort((a, b) => b.updated.localeCompare(a.updated));
    for (const r of gone.slice(MOST_GONE)) kept.remove(r.id);
    return change;
  },

  /** The colour or animation picked by hand for a plan; an empty choice goes back to what its words say. */
  setPlan(goalId: string, mark: Mark | undefined): Change {
    const id = PLAN_ROW + goalId;
    const label = writeMark(mark).trim();
    if (!label && !kept.all().some((r) => r.id === id)) return NOTHING;
    return write([{ id, label }]);
  },
  /** A plan has been removed: its look goes with it. Hands back the way to bring it back with the plan. */
  dropPlan(goalId: string): () => void {
    const row = kept.all().find((r) => r.id === PLAN_ROW + goalId);
    if (!row) return () => {};
    kept.remove(row.id);
    return () => {
      kept.put([row]);
    };
  },
};
