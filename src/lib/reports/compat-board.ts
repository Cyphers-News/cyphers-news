import { birthComplete, type Birth } from "@/components/astro/birth-store";
import type { Chart, Zodiac } from "@/lib/astro/chart";
import { compatMatch, type CompatMode, type Match } from "@/lib/astro/compat";
import { chartFor } from "@/lib/astro/from-birth";
import { lifePathPair } from "@/lib/astro/text";
import { dateNumbers, type DateNumbers, type NameNumbers } from "@/lib/numerology/core";
import { compatibilityReport } from "./builders";
import { nameNums, personName, type Report, type Section } from "./common";
import { reportText, type Saved } from "./saved";

/** Everything the compatibility match board draws: both charts, both people's numbers, the match, and the reading it saves. */
export type CompatBoardData = {
  ca: Chart;
  cb: Chart;
  da: DateNumbers;
  db: DateNumbers;
  ea: NameNumbers | null;
  eb: NameNumbers | null;
  /** Why there is no expression row, when there isn't one. */
  exprNote: string;
  names: { a: string; b: string };
  match: Match;
  zodiac: Zodiac;
  report: Report;
};

/** The match as the first section of the saved and copied text. */
function matchSection(match: Match): Section {
  return {
    heading: `The match: ${match.overall}/100, ${match.tier.name}`,
    paragraphs: [`${match.tier.line} Reads most like ${match.lead.label.toLowerCase()}.`, "The dials are Cyphers’ own formula built on the aspects between the charts: a playful, modern reading, not a prediction."],
    table: { head: ["Dial", "Score"], rows: match.axes.map((x) => [x.label, String(x.score)]) },
  };
}

/**
 * The board for two people read as lovers or friends on a given day. Its
 * report leads with the match. `base` is the pair's reading when the caller
 * already has it. Null when a chart or a date can't be read.
 */
export function compatBoard(ba: Birth, bb: Birth, mode: CompatMode, zodiac: Zodiac, today: Date, base?: Report | null): CompatBoardData | null {
  const report = base ?? compatibilityReport(ba, bb, today, zodiac);
  if (!report) return null;
  const ca = chartFor(ba, zodiac),
    cb = chartFor(bb, zodiac);
  const da = dateNumbers(ba.date, today),
    db = dateNumbers(bb.date, today);
  if (!ca || !cb || !da || !db) return null;
  const names = { a: personName(ba, "You"), b: personName(bb, "Them") };
  const match = compatMatch(ca, cb, mode, names, lifePathPair(da.lifePath, db.lifePath).score);
  return {
    ca,
    cb,
    da,
    db,
    // name numbers count A to Z: a name with none of those letters has none to show
    ea: nameNums(ba),
    eb: nameNums(bb),
    exprNote: ba.name.trim() && bb.name.trim() ? "Expression numbers count the letters A to Z, so they can't be worked out from one of these names." : "Add both full names for the expression numbers.",
    names,
    match,
    zodiac,
    report: { ...report, subtitle: `Read as ${mode} · ${report.subtitle}`, sections: [matchSection(match), ...report.sections] },
  };
}

/**
 * The lines of a reading that carry its data rather than its wording: every
 * table row (the match dials, the two people's signs in order, each contact
 * with its orb) and the number lines (the match, life paths, personal years,
 * expression). Two readings with the same data lines drew the same board, even
 * if the prose around them has been reworded since. Order counts: the board
 * lists contacts in this order.
 */
function dataLines(text: string): string[] {
  return text
    .replace(/\r\n?/g, "\n")
    .split("\n")
    .map((l) => l.trim())
    .filter((l) => l.includes(" | ") || l.endsWith(" |") || /^(The match: |Life paths \d|Personal years \d|Expression \d)/.test(l));
}
const same = (x: string[], y: string[]) => x.length === y.length && x.every((l, i) => l === y[i]);

/**
 * A saved compatibility reading's board, drawn again as it first appeared:
 * the two people named in its title (from `everyone`, the member first, then
 * People), the mode and zodiac in its subtitle, and the day it was saved.
 * Only returned when every data line it gives (match, dials, signs, contacts
 * and orbs, life paths, personal years, expression) equals the saved text's,
 * so a changed birth detail, a missing person or a swapped pair gives null
 * (and the saved text is shown instead), never a board that disagrees with
 * what was kept.
 */
export function replayCompat(s: Saved, everyone: Birth[]): CompatBoardData | null {
  if (s.kind !== "compatibility") return null;
  const mode = /\bRead as (lovers|friends)\b/.exec(s.subtitle)?.[1] as CompatMode | undefined;
  if (!mode) return null;
  const zodiac: Zodiac = /\bsidereal zodiac\b/.test(s.subtitle) ? "sidereal" : "tropical";
  const day = new Date(s.savedAt);
  if (Number.isNaN(day.getTime())) return null;
  const title = s.title.trim();
  const kept = dataLines(s.text);
  const ready = everyone.filter((b) => birthComplete(b));
  for (const a of ready) {
    for (const b of ready) {
      if (a === b || `${personName(a, "You")} and ${personName(b, "Them")}` !== title) continue;
      const board = compatBoard(a, b, mode, zodiac, day);
      // the same people, in the same order, with the same details on the same day: every data line agrees
      if (board && same(dataLines(reportText(board.report)), kept)) return board;
    }
  }
  return null;
}
