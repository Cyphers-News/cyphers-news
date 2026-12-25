import { cleanName, isHex, nextColour, plainText, suggestBrands, type Brand } from "@/lib/year/look";
import { calendarLook, type CalendarLook } from "./look-store";

/*
 * The brands Colours holds that are not kept yet: names found in the notes,
 * which are only guesses, and a new one waiting for its name. Ticked, they
 * show on the calendar at once; only the panel's bright button, or the
 * member's own doing (a name typed, a colour picked), makes them brands.
 */

/** A guess as it was ticked: enough for a reload to put it back. */
export type Ticked = { name: string; colour: string };
const same = (a: { name: string }, b: { name: string }) => plainText(a.name) === plainText(b.name);

/**
 * The ticked guesses of a panel that was left open, kept in this browser so
 * a reload gives the calendar back in the colours it was wearing. The names
 * come out of the member's notes, so this goes when their account does
 * (src/lib/device-wipe.ts).
 */
const TICKED = "cyphers.year.ticked.v1";
export function readTicked(): Ticked[] {
  try {
    const list: unknown = JSON.parse(window.localStorage.getItem(TICKED) ?? "[]");
    return Array.isArray(list) ? list.flatMap((t: Partial<Ticked> | null) => (typeof t?.name === "string" && cleanName(t.name) && isHex(t.colour) ? [{ name: cleanName(t.name), colour: t.colour }] : [])) : [];
  } catch {
    return [];
  }
}
export function writeTicked(list: Ticked[]) {
  try {
    if (list.length) window.localStorage.setItem(TICKED, JSON.stringify(list.map(({ name, colour }) => ({ name, colour }))));
    else window.localStorage.removeItem(TICKED);
  } catch {
    // storage refused: a reload starts afresh
  }
}

/** `found` is false for a new one being typed. It has its key from the start, so it can go on a note before it is kept. */
export type BrandDraft = { key: string; name: string; colour: string; on: boolean; found: boolean };

/**
 * The names in the notes that look like brands, each with a colour of its
 * own. The likely ones come ready ticked the first time; the rest, and later
 * ones, are only offered. With `left`, Colours is opening again after a
 * reload: those are ticked, in the colours they had, and no others.
 */
export function draftsFrom(look: CalendarLook, texts: string[], left: Ticked[] | null = null): BrandDraft[] {
  const drafts: BrandDraft[] = [];
  for (const { name, sure } of suggestBrands(texts, look.brands)) {
    const was = left?.find((t) => same(t, { name }));
    const colour = was?.colour ?? nextColour(look, [...look.brands, ...drafts, ...(left ?? [])].map((b) => b.colour));
    drafts.push({ key: calendarLook.freshKey(drafts.map((d) => d.key)), name, colour, on: left ? was !== undefined : sure && look.firstBrands, found: true });
  }
  return drafts;
}

/** A brand already: under its own key, or under another, by its name (kept meanwhile in another tab, or on another device). */
export const isKept = (look: Pick<CalendarLook, "brands">, draft: BrandDraft) => look.brands.some((b) => b.key === draft.key || b.also?.includes(draft.key) || same(b, draft));
/** The ones still to be kept: ticked, and with a name. */
export const readyDrafts = (look: Pick<CalendarLook, "brands">, drafts: BrandDraft[]) => drafts.filter((d) => d.on && cleanName(d.name) && !isKept(look, d));
/** The calendar's brands with these drafts among them, so it can wear them before they are kept. */
export const withDrafts = (look: Pick<CalendarLook, "brands">, drafts: BrandDraft[]): Brand[] => [
  ...look.brands,
  ...drafts.flatMap((d) => (cleanName(d.name) && !isKept(look, d) ? [{ key: d.key, name: cleanName(d.name), colour: d.colour }] : [])),
];
