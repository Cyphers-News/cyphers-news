import type { Saved } from "@/lib/reports/saved";
import { cut } from "../cut.ts";
import { DECK, SPREADS, type Card, type Drawn, type Spread } from "./deck.ts";
import { INTENTION_LABEL, INTENTIONS, type Intention } from "./intent.ts";
import { NOTES, SIGN_OFF, noteIn } from "./note.ts";

/*
 * How a kept reading is written down, and read back. The text is made to read
 * well as plain text and is parsed here: the spread from its first line, the
 * question, each card from its numbered line, and the notes. The log itself
 * (log.ts) keeps it as a saved report; this part has no browser in it, so the
 * old formats are checked by a test (tests/tarot-kept.test.mjs).
 *
 * Format 2 (16 Dec 2026) adds a "Format: 2" line, the intention ("Intention:
 * Love") and the clarifier cards ("C1. Clarifier · Card · upright"). A
 * reading kept before has none of these lines and opens as it always did:
 * a General reading with no clarifiers. Keep every line of format 1 readable.
 */
export type TarotEntry = { id: string; at: string; name: string; spread: Spread | null; question: string; cards: Drawn[]; note: string; intention: Intention; clarifiers: Drawn[] };

/** What a kept reading holds besides its spread and cards; `name` is what the member called it. */
export type TarotExtras = { intention?: Intention; clarifiers?: Drawn[]; name?: string };

const BY_NAME = new Map<string, Card>(DECK.map((c) => [c.name.toLowerCase(), c]));
const CARD_LINE = /^(\d+)\. (.+) · (.+) · (upright|reversed)$/;
const CLARIFIER_LINE = /^C(\d+)\. (.+) · (.+) · (upright|reversed)$/;
const FORMAT = "Format: 2";
/** The heading that ends the cards, as the note's does: from here on the lines are the reading's words, or the member's. */
const READING = "The reading";

/** A kept reading as text. The summary is one line: a blank one in it would cut the reading short where Legacy, Reports reads it. */
export function tarotText(spread: Spread, cards: Drawn[], question: string, note: string, summary: string, extras: TarotExtras = {}): string {
  const lines = [`TAROT · ${spread.name.toUpperCase()}`, FORMAT];
  if (extras.intention && extras.intention !== "general") lines.push(`Intention: ${INTENTION_LABEL[extras.intention]}`);
  if (question) lines.push(`Question: ${question}`);
  lines.push("");
  const card = (lead: string, d: Drawn) => {
    lines.push(`${lead}. ${d.position} · ${d.card.name} · ${d.reversed ? "reversed" : "upright"}`);
    lines.push(`   ${(d.reversed ? d.card.reversed : d.card.upright).join(", ")}`);
  };
  cards.forEach((d, i) => card(String(i + 1), d));
  (extras.clarifiers ?? []).forEach((d, i) => card(`C${i + 1}`, d));
  if (summary) lines.push("", READING, summary);
  if (note.trim()) lines.push("", NOTES, note.trim());
  lines.push("", SIGN_OFF);
  return lines.join("\n");
}

/** A kept reading's text for people to copy: without the line that only this file reads. */
export const wordsOf = (text: string) => text.replace(`${FORMAT}\n`, "");

export const titleOf = (spread: Spread, question: string) => (question ? `Tarot: ${question}` : `Tarot: ${spread.name}`);
/** A reading's name as the log shows it: the saved title, without the "Tarot: " older readings start with. */
const nameOf = (title: string) => title.replace(/^Tarot: /, "").trim();
export const subtitleOf = (cards: Drawn[]) => cards.map((d) => `${d.card.name}${d.reversed ? " (reversed)" : ""}`).join(", ");

/** One card's line as a card in its place, or null when it names no card of this deck. */
function readLine(re: RegExp, line: string): Drawn | null {
  const m = re.exec(line);
  const card = m ? BY_NAME.get(m[3].toLowerCase()) : undefined;
  return m && card ? { card, reversed: m[4] === "reversed", position: m[2] } : null;
}

export function parseTarot(s: Saved): TarotEntry | null {
  if (s.kind !== "tarot") return null;
  const lines = s.text.split("\n");
  const head = lines[0]?.replace(/^TAROT · /, "") ?? "";
  const spread = SPREADS.find((sp) => sp.name.toUpperCase() === head) ?? null;
  // the cards end where the words begin, so a note that happens to look like a card's line never joins them
  const words = lines.findIndex((l) => l === READING || l === NOTES);
  const top = words < 0 ? lines : lines.slice(0, words);
  const q = top.find((l) => l.startsWith("Question: "));
  const cards = top.map((l) => readLine(CARD_LINE, l)).filter((d): d is Drawn => !!d);
  const clarifiers = top.map((l) => readLine(CLARIFIER_LINE, l)).filter((d): d is Drawn => !!d);
  const il = top.find((l) => l.startsWith("Intention: "))?.slice(11);
  const intention = INTENTIONS.find((i) => i.label === il)?.key ?? "general";
  if (!cards.length) return null;
  return { id: s.id, at: s.savedAt, name: nameOf(s.title), spread, question: q ? q.slice(10) : "", cards, note: noteIn(s.text), intention, clarifiers };
}

/**
 * The spread a kept reading was laid in, with its places named as they were
 * when it was kept (the three-card spread's follow the intention). When its
 * first line was lost, the spread with as many places stands in.
 */
export function entrySpread(e: TarotEntry): Spread {
  const base = e.spread ?? SPREADS.find((sp) => sp.positions.length === e.cards.length) ?? { key: "", name: "Reading", blurb: "", positions: [] };
  return { ...base, positions: e.cards.map((d) => d.position) };
}

/** The longest name a kept reading can have. */
export const NAME_MAX = 80;
/** A name as it is kept. */
export const fitName = (name: string) => cut(name.trim(), NAME_MAX).trim();

/** The name a reading is given when the member doesn't: its question, or its topic, spread and day ("Love · Three cards · 24 Dec"). */
export function usualName(spread: Spread, question: string, intention: Intention, at: string): string {
  if (question) return question;
  return `${intention !== "general" ? `${INTENTION_LABEL[intention]} · ` : ""}${spread.name} · ${new Date(at).toLocaleDateString(undefined, { day: "numeric", month: "short" })}`;
}

/** Languages a browser may have written the day in: a reading kept on a phone in one opens on a computer in another. */
const LANGUAGES = "en-GB en-US en-CA de fr es it pt-BR pt-PT nl sv nb da fi is pl cs sk hu ro bg el ru uk sr hr sl lt lv et tr he ar ar-EG fa ur hi bn mr ne ta te th my km lo vi id ms fil ja ko zh-CN zh-TW ka hy az kk sw af ca ga cy".split(" ");
let days: Intl.DateTimeFormat[] | null = null;
/** A day without its dots and spaces, and with one spelling of September, which browsers don't agree on. */
const plainDay = (t: string) => t.normalize("NFKC").toLowerCase().replace(/[\s.,\u200e\u200f]/g, "").replace("sept", "sep");

/**
 * Whether these words are nothing but the day a reading was kept. They used to
 * count as that when they were short and held a number, so a name like "Three
 * cards · Week 3" was taken for the usual one and never shown. The days
 * beside it count too: kept late in one time zone, it can be opened in another.
 */
function isItsDay(words: string, at: string): boolean {
  const then = Date.parse(at);
  if (Number.isNaN(then)) return false;
  days ??= [undefined, ...LANGUAGES].map((l) => new Intl.DateTimeFormat(l, { day: "numeric", month: "short" }));
  const wanted = plainDay(words);
  return [0, -1, 1].some((k) => days!.some((d) => plainDay(d.format(then + k * 86_400_000)) === wanted));
}

/** The name the member gave it, or "" when it still has the usual one: then its cover shows its headline instead. */
export function ownName(e: TarotEntry): string {
  const spread = entrySpread(e).name;
  // a long question was cut to fit when it became the name
  if (!e.name || e.name === spread || fitName(e.name) === fitName(e.question)) return "";
  const usual = `${e.intention !== "general" ? `${INTENTION_LABEL[e.intention]} · ` : ""}${spread} · `;
  return e.name.startsWith(usual) && isItsDay(e.name.slice(usual.length), e.at) ? "" : e.name;
}
