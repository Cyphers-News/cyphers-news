/*
 * The member's own note in a kept reading's text, and what becomes of two
 * copies of one reading. How the whole text is written and read is kept.ts;
 * this part stands alone, because every page of the site can have two copies
 * to settle (src/lib/account-lists/lists.ts) and none of it needs the deck.
 */

/** The heading over the note, and the text's last line. */
export const NOTES = "Notes";
export const SIGN_OFF = "Logged on cyphers.news.";

/** Where the note begins and ends among the lines; `from` is -1 when there is none. */
function place(lines: string[]) {
  const from = lines.indexOf(NOTES);
  const end = lines.lastIndexOf(SIGN_OFF);
  return { from, end: end > from ? end : lines.length };
}

/** The note in a kept reading's text, "" when it has none. */
export function noteIn(text: string): string {
  const lines = text.split("\n");
  const { from, end } = place(lines);
  return from < 0 ? "" : lines.slice(from + 1, end).join("\n").trim();
}

/** The same reading with another note. */
export function withNote(text: string, note: string): string {
  if (note.trim() === noteIn(text)) return text;
  const lines = text.split("\n");
  const { from, end } = place(lines);
  const reading = lines.slice(0, from < 0 ? end : from).join("\n").trimEnd();
  return [reading, ...(note.trim() ? ["", NOTES, note.trim()] : []), "", SIGN_OFF].join("\n");
}

/**
 * A note typed here while another device's came in: both are kept, the one
 * that came in first. `from` is the note as it was when the typing began, so
 * words added to it are not said twice.
 */
export function joinNotes(now: string, typed: string, from: string): string {
  if (now.trim() === from.trim() || typed.includes(now.trim())) return typed;
  // the other one's words stand over the note as it was: what became of it here takes its place there
  if (from.trim() && now.trim().endsWith(`\n${from.trim()}`)) return (now.trim().slice(0, -from.trim().length) + typed.trim()).trim();
  const added = (typed.startsWith(from) ? typed.slice(from.length) : typed).trim();
  return added && !now.includes(added) ? `${now.trim()}\n\n${added}` : now;
}

export type Words = { title: string; text: string };
const DRAWN_AFTER = /^C\d+\. .+ · .+ · (upright|reversed)$/gm;

/**
 * One reading in two copies that differ: the account's, and this browser's,
 * changed here and not known to have been sent. `was` is how it read before
 * that change. A name given here counts, both notes are kept, and so are the
 * cards drawn after. A change made before 25 Dec 2026 comes without `was`,
 * and most of those were sent long ago: the account's name counts then.
 */
export function joinCopies(account: Words, here: Words, was?: Words): Words {
  const drawn = (w: Words) => w.text.match(DRAWN_AFTER)?.length ?? 0;
  return {
    title: was && was.title !== here.title ? here.title : account.title,
    text: withNote((drawn(here) > drawn(account) ? here : account).text, joinNotes(noteIn(account.text), noteIn(here.text), was ? noteIn(was.text) : "")),
  };
}
