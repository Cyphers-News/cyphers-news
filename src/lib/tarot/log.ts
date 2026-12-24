import { useMemo } from "react";
import { saved, useSaved, type Saved } from "@/lib/reports/saved";
import { DECK, SPREADS, type Card, type Drawn, type Spread } from "./deck";
import { INTENTION_LABEL, INTENTIONS, type Intention } from "./intent";

/**
 * The tarot log: readings a member chose to keep. Each is a saved report of
 * kind "tarot" (src/lib/reports/saved.ts), so it shows in Saved reports too
 * and, signed in, is kept in the account. The text is written to read well
 * as plain text and is read back here: the spread from its first line, the
 * question, each card from its numbered line, and the notes.
 *
 * Format 2 (16 Dec 2026) adds a "Format: 2" line, the intention ("Intention:
 * Love") and the clarifier cards ("C1. Clarifier · Card · upright"). A
 * reading kept before has none of these lines and opens as it always did:
 * a General reading with no clarifiers. Keep every line of format 1 readable.
 */
export type TarotEntry = { id: string; at: string; name: string; spread: Spread | null; question: string; cards: Drawn[]; note: string; intention: Intention; clarifiers: Drawn[] };

/** What a kept reading holds besides its spread and cards; `name` is what the member called it. */
export type TarotExtras = { intention?: Intention; clarifiers?: Drawn[]; name?: string };

/** The longest name a kept reading can have. */
export const NAME_MAX = 80;

const BY_NAME = new Map<string, Card>(DECK.map((c) => [c.name.toLowerCase(), c]));
const CARD_LINE = /^(\d+)\. (.+) · (.+) · (upright|reversed)$/;
const CLARIFIER_LINE = /^C(\d+)\. (.+) · (.+) · (upright|reversed)$/;
const FORMAT = "Format: 2";
const SIGN_OFF = "Logged on cyphers.news.";

function body(spread: Spread, cards: Drawn[], question: string, note: string, summary: string, extras: TarotExtras = {}): string {
  const lines = [`TAROT · ${spread.name.toUpperCase()}`, FORMAT];
  if (extras.intention && extras.intention !== "general") lines.push(`Intention: ${INTENTION_LABEL[extras.intention]}`);
  if (question) lines.push(`Question: ${question}`);
  lines.push("");
  cards.forEach((d, i) => {
    lines.push(`${i + 1}. ${d.position} · ${d.card.name} · ${d.reversed ? "reversed" : "upright"}`);
    lines.push(`   ${(d.reversed ? d.card.reversed : d.card.upright).join(", ")}`);
  });
  (extras.clarifiers ?? []).forEach((d, i) => {
    lines.push(`C${i + 1}. ${d.position} · ${d.card.name} · ${d.reversed ? "reversed" : "upright"}`);
    lines.push(`   ${(d.reversed ? d.card.reversed : d.card.upright).join(", ")}`);
  });
  if (summary) lines.push("", "The reading", summary);
  if (note.trim()) lines.push("", "Notes", note.trim());
  lines.push("", SIGN_OFF);
  return lines.join("\n");
}

const titleOf = (spread: Spread, question: string) => (question ? `Tarot: ${question}` : `Tarot: ${spread.name}`);
/** A reading's name as the log shows it: the saved title, without the "Tarot: " older readings start with. */
const nameOf = (title: string) => title.replace(/^Tarot: /, "").trim();
const subtitleOf = (cards: Drawn[]) => cards.map((d) => `${d.card.name}${d.reversed ? " (reversed)" : ""}`).join(", ");

export function parseTarot(s: Saved): TarotEntry | null {
  if (s.kind !== "tarot") return null;
  const lines = s.text.split("\n");
  const head = lines[0]?.replace(/^TAROT · /, "") ?? "";
  const spread = SPREADS.find((sp) => sp.name.toUpperCase() === head) ?? null;
  const q = lines.find((l) => l.startsWith("Question: "));
  const cards: Drawn[] = [];
  const clarifiers: Drawn[] = [];
  for (const l of lines) {
    const m = CARD_LINE.exec(l);
    const card = m ? BY_NAME.get(m[3].toLowerCase()) : undefined;
    if (m && card) cards.push({ card, reversed: m[4] === "reversed", position: m[2] });
    const c = CLARIFIER_LINE.exec(l);
    const cc = c ? BY_NAME.get(c[3].toLowerCase()) : undefined;
    if (c && cc) clarifiers.push({ card: cc, reversed: c[4] === "reversed", position: c[2] });
  }
  const il = lines.find((l) => l.startsWith("Intention: "))?.slice(11);
  const intention = INTENTIONS.find((i) => i.label === il)?.key ?? "general";
  const ni = lines.indexOf("Notes");
  const end = lines.lastIndexOf(SIGN_OFF);
  const note = ni >= 0 ? lines.slice(ni + 1, end > ni ? end : undefined).join("\n").trim() : "";
  if (!cards.length) return null;
  return { id: s.id, at: s.savedAt, name: nameOf(s.title), spread, question: q ? q.slice(10) : "", cards, note, intention, clarifiers };
}

export const tarotLog = {
  /** Keeps a finished reading; returns its id. */
  add(spread: Spread, cards: Drawn[], question: string, note: string, summary: string, extras: TarotExtras = {}): string {
    const name = extras.name?.trim().slice(0, NAME_MAX);
    return saved.addText("tarot", name || titleOf(spread, question), subtitleOf(cards), body(spread, cards, question, note, summary, extras)).id;
  },
  /** Gives a kept reading a new name (an empty one goes back to its question or spread). */
  rename(e: TarotEntry, name: string) {
    const spread = e.spread ?? { key: "", name: "Reading", blurb: "", positions: [] };
    saved.edit(e.id, { title: name.trim().slice(0, NAME_MAX) || titleOf(spread, e.question) });
  },
  /** Rewrites a kept reading with a new note (and any clarifiers drawn since it was kept). */
  setNote(e: TarotEntry, note: string, summary: string, clarifiers: Drawn[] = e.clarifiers) {
    const spread = e.spread ?? { key: "", name: "Reading", blurb: "", positions: [] };
    saved.edit(e.id, { text: body(spread, e.cards, e.question, note, summary, { intention: e.intention, clarifiers }) });
  },
  remove(id: string) {
    saved.remove(id);
  },
};

/**
 * The spread a kept reading was laid in, with its places named as they were
 * when it was kept (the three-card spread's follow the intention). When its
 * first line was lost, the spread with as many places stands in.
 */
export function entrySpread(e: TarotEntry): Spread {
  const base = e.spread ?? SPREADS.find((sp) => sp.positions.length === e.cards.length) ?? { key: "", name: "Reading", blurb: "", positions: [] };
  return { ...base, positions: e.cards.map((d) => d.position) };
}

/** Every kept reading, newest first. */
export function useTarotLog(): TarotEntry[] {
  const list = useSaved();
  return useMemo(() => list.map(parseTarot).filter((e): e is TarotEntry => !!e).sort((a, b) => b.at.localeCompare(a.at)), [list]);
}

/** A line about a reading as a whole: how many majors, which suit leads, how many reversed. */
export function readingSummary(cards: Drawn[], domain: (suit: string) => string): string {
  if (cards.length < 3) return "";
  const majors = cards.filter((c) => c.card.arcana === "major").length;
  const suits = cards.reduce<Record<string, number>>((acc, c) => {
    if (c.card.suit) acc[c.card.suit] = (acc[c.card.suit] ?? 0) + 1;
    return acc;
  }, {});
  const lead = Object.entries(suits).sort((a, b) => b[1] - a[1])[0];
  const rev = cards.filter((c) => c.reversed).length;
  const bits: string[] = [];
  if (majors >= Math.ceil(cards.length / 2)) bits.push(`${majors} of ${cards.length} are Major Arcana: this is bigger than the day to day, and largely out of your hands.`);
  else if (majors === 0) bits.push("No Major Arcana: this is practical, and in your hands.");
  if (lead && lead[1] >= 2) bits.push(`${lead[0]} lead, so the matter is mostly about ${domain(lead[0])}.`);
  if (rev >= Math.ceil(cards.length / 2)) bits.push("Mostly reversed: energy blocked, delayed or turned inward.");
  return bits.join(" ");
}
