import type { LogKind } from "./log-store";

/**
 * Reads what was typed: a clock time ("2:22", "11:11 pm") gives its digits
 * (222, 1111); a date ("12/12/2026") gives its digits; a plain number gives
 * itself; anything else is a phrase, valued in the member's cyphers. Apart
 * from the store, so that the emblems on a published find can read it too
 * (almanac/NumberEmblems.tsx).
 */
export function readSighting(text: string): { kind: LogKind; n: number | null } {
  const t = text.trim();
  if (!t) return { kind: "note", n: null };
  const clock = /^(\d{1,2})[:.](\d{2})(?:[:.](\d{2}))?\s*(am|pm)?$/i.exec(t);
  if (clock) return { kind: "clock", n: Number(`${Number(clock[1])}${clock[2]}${clock[3] ?? ""}`) };
  if (/^\d{1,4}[/.-]\d{1,2}[/.-]\d{1,4}$/.test(t)) return { kind: "date", n: Number(t.replace(/\D/g, "").slice(0, 10)) };
  const plain = t.replace(/[,\s£$€]/g, "");
  if (/^\d+(\.\d+)?$/.test(plain) && plain.replace(".", "").length <= 10) return { kind: "number", n: Number(plain.replace(".", "")) };
  return { kind: "phrase", n: null };
}

/** The number some words are, or null: "322", "3:22", "3/22", and with the signs people put round one, "#322", "322!", "(33)", "No. 322", "33rd". */
export function numberIn(words: string): number | null {
  const t = words.trim();
  if (t.length > 40) return null;
  const bare = t
    .replace(/^[\s#(["'“‘+]+/, "")
    .replace(/^no\.?\s*(?=\d)/i, "")
    .replace(/[\s!?.,%°)\]"'”’]+$/, "")
    .replace(/^(\d+)(?:st|nd|rd|th)$/i, "$1");
  const day = /^(\d{1,2})[/-](\d{2})$/.exec(bare);
  return day ? Number(day[1] + day[2]) : readSighting(bare).n;
}
