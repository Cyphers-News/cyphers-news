import type { Report, Section } from "./common";
import type { Saved } from "./saved";

/*
 * The saved-readings library. A saved report is kept (and synced to the
 * account) as plain text, the way reportText() writes it; this turns that
 * text back into its sections so it opens as the glossy reading it was, and
 * says whose reading it is, so the library can file it under that person.
 */

/**
 * Where a kind of reading is kept: each section's own Reports shows only its
 * own;
 * Legacy's Reports shows them all, and keeps the Akashic soul record and reiki.
 */
export type Home = "astrology" | "tarot" | "gematria" | "legacy";

/**
 * Each kind of reading: its name, colour and mark, the same everywhere it
 * shows; where it is kept (`home`); whether it was written as headed
 * sections by reportText() (`headed`); and whether it is about one person,
 * so the library files it in that person's column (`person`).
 */
export type KindMeta = { label: string; c: string; g: string; home: Home; headed: boolean; person: boolean };
const astro = (label: string, c: string, g: string): KindMeta => ({ label, c, g, home: "astrology", headed: true, person: true });
export const KIND_META: Record<string, KindMeta> = {
  "year-ahead": astro("Year ahead", "#ffd447", "☀︎"),
  compatibility: astro("Compatibility", "#ff8fc8", "♡"),
  love: astro("Love", "#ff8fc8", "♡"),
  friendship: astro("Friendship", "#6dffb8", "⚇"),
  career: astro("Career", "#3ae1da", "↗"),
  money: astro("Money", "#ffd447", "◈"),
  home: astro("Home and family", "#9cc8ff", "⌂"),
  creativity: astro("Creativity", "#ff5a6e", "✺"),
  purpose: astro("Purpose", "#a2ff57", "☊"),
  "love-and-friendship": astro("Love and friendship", "#ff8fc8", "♡"),
  "career-and-business": astro("Career and business", "#3ae1da", "↗"),
  "akashic-records": { label: "Soul record", c: "#9cc8ff", g: "✦", home: "legacy", headed: true, person: true },
  "personal-gematria": { label: "Personal gematria", c: "#a2ff57", g: "#", home: "gematria", headed: true, person: true },
  "brand-gematria": { label: "Brand gematria", c: "#3ae1da", g: "◆", home: "gematria", headed: true, person: false },
  tarot: { label: "Tarot", c: "#ffd65c", g: "✶", home: "tarot", headed: false, person: false },
  reiki: { label: "Reiki", c: "#6dffb8", g: "☯", home: "legacy", headed: false, person: false },
};

export const kindMeta = (kind: string): KindMeta => KIND_META[kind] ?? { label: "Reading", c: "#a2ff57", g: "✦", home: "legacy", headed: false, person: false };

/** A dashed line under a line of the same length marks a heading, as reportText() writes them. */
function isHeading(lines: string[], i: number): boolean {
  const line = lines[i];
  const next = lines[i + 1];
  return !!line && !!next && line.trim() !== "" && /^-{3,}$/.test(next) && next.length === line.length;
}

/**
 * The saved text read back into a report. Only the astrology reports were
 * written as headed sections (and the gematria readings); a tarot reading or a reiki session (whose notes are
 * the member's own words, and may hold a dashed line of their own), or any
 * text that does not follow the layout, comes back as one section of
 * paragraphs with its line breaks kept, so nothing saved is ever lost from view.
 */
export function reportFromSaved(s: Saved): Report {
  const text = s.text.replace(/\r\n?/g, "\n");
  const lines = text.split("\n");
  const first = kindMeta(s.kind).headed ? lines.findIndex((_, i) => isHeading(lines, i)) : -1;
  const sections: Section[] = [];
  if (first < 0) {
    const paragraphs = text
      .split(/\n\s*\n/)
      .map((p) => p.replace(/^[ \t]+|[ \t]+$/gm, "").trim())
      .filter(Boolean);
    sections.push({ heading: kindMeta(s.kind).label, paragraphs });
    return { kind: s.kind, title: s.title, subtitle: s.subtitle, sections };
  }
  let cur: Section | null = null;
  for (let i = first; i < lines.length; i++) {
    const line = lines[i];
    if (isHeading(lines, i)) {
      cur = { heading: line.trim() };
      sections.push(cur);
      i++;
      continue;
    }
    const t = line.trim();
    if (!cur || t === "" || /^Saved from cyphers\.news on /.test(t)) continue;
    if (t.startsWith("- ")) (cur.bullets ??= []).push(t.slice(2));
    else if (line.includes(" | ")) {
      // split the untrimmed line: a table's first or last cell can be empty (" | Ann | Ben")
      const raw = line.endsWith(" |") ? `${line} ` : line;
      const cells = raw.split(" | ").map((c) => c.trim());
      if (!cur.table) cur.table = { head: cells, rows: [] };
      else cur.table.rows.push(cells);
    } else (cur.paragraphs ??= []).push(t);
  }
  return { kind: s.kind, title: s.title, subtitle: s.subtitle, sections };
}

/** Whose reading a saved report is, from its title ("Love for Ann", "The soul record of you", "Personal gematria for Ann"). */
export function nameInTitle(s: Saved): string | null {
  const t = s.title.trim();
  const m = /^The soul record of (.+)$/.exec(t) ?? /^.+? for (.+)$/.exec(t);
  return m ? m[1].trim() : null;
}

/** The two names of a compatibility reading ("Ann and Ben"). */
export function pairInTitle(s: Saved): [string, string] | null {
  const m = /^(.+?) and (.+)$/.exec(s.title.trim());
  return m ? [m[1].trim(), m[2].trim()] : null;
}

export const sameName = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

/** Text for searching: lower case, accents taken off, so "Zoe" finds "Zoë". */
export const fold = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase();

/** Lines the saved text carries for its own bookkeeping, not for reading. */
const BOOKKEEPING = /^(Format: \d+|Logged on cyphers\.news\.|Saved from cyphers\.news on .*)$/;

/**
 * A line or two to show on a reading's cover: the first thing the reading
 * says (a tarot reading's summary, when it has one). A reiki session, whose
 * text is a list of timings, shows its subtitle instead. At most `max`
 * characters, cut at a word.
 */
export function excerptOf(s: Saved, max = 220): string {
  let out = "";
  if (s.kind === "tarot") {
    const lines = s.text.replace(/\r\n?/g, "\n").split("\n");
    const at = lines.findIndex((l) => l.trim() === "The reading");
    out = (at >= 0 ? lines.slice(at + 1).find((l) => l.trim()) : "")?.trim() || s.subtitle;
  } else if (kindMeta(s.kind).headed) {
    for (const sec of reportFromSaved(s).sections) {
      const p = sec.paragraphs?.find((x) => x.trim() && !BOOKKEEPING.test(x.trim())) ?? sec.bullets?.[0];
      if (p) {
        out = p;
        break;
      }
    }
  }
  out = (out || s.subtitle).replace(/\s+/g, " ").trim();
  return out.length > max ? `${out.slice(0, max).replace(/\s+\S*$/, "")}…` : out;
}

/** "12 Dec 2026" */
export function savedDay(iso: string): string {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? "" : d.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
}

/** A saved report as a .txt download. */
export function downloadSaved(s: Saved) {
  const blob = new Blob([s.text], { type: "text/plain;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `${s.title.replace(/[^\w]+/g, "-").replace(/^-|-$/g, "").toLowerCase() || "reading"}.txt`;
  a.click();
  URL.revokeObjectURL(url);
}
