/*
 * A web address among the words of a post: the chat rules refuse addresses
 * in words, so the post box (components/community/UpdatesSection.tsx) takes
 * it out and makes a card of it.
 *
 * No imports: tests/security/links.test.ts loads it.
 */

export type Found = { start: number; end: number; address: string };

/** A full stop, a comma or a bracket after an address is not part of it, unless the bracket opened inside it: ….org/wiki/Pi_(film). */
function withoutEnd(raw: string): string {
  while (/[.,!?;:\]}]$/.test(raw) || (raw.endsWith(")") && raw.split("(").length < raw.split(")").length)) raw = raw.slice(0, -1);
  return raw;
}

/** A web address as the site's server takes it, with https:// put before it where it was left out. Null when it is not one. */
export function asAddress(text: string): string | null {
  const t = withoutEnd(text.trim());
  if (!t || /\s/.test(t)) return null;
  try {
    const u = new URL(/^https?:\/\//i.test(t) ? t : `https://${t}`);
    return /^https?:$/.test(u.protocol) && /[^.]\.[^.]/.test(u.hostname) ? u.href : null;
  } catch {
    return null;
  }
}

/** An address goes on until a space, a quotation mark, a long dash or an emoji: those can only be the sentence going on. */
const ADDRESS = /(?:https?:\/\/|www\.)[^\s<>"'\\“”‘’«»…—\p{Extended_Pictographic}\p{Regional_Indicator}]+/iu;

/** The first web address in some words and where it stands. */
export function addressIn(text: string): Found | null {
  const m = ADDRESS.exec(text);
  if (!m) return null;
  let raw = m[0];
  // **https://…**: only when it stands on both sides, since a YouTube address can end in _ by itself
  const mark = /[*_~]+$/.exec(text.slice(0, m.index))?.[0];
  if (mark && raw.endsWith(mark)) raw = raw.slice(0, -mark.length);
  raw = withoutEnd(raw);
  const address = asAddress(raw);
  return address ? { start: m.index, end: m.index + raw.length, address } : null;
}

/** Every web address in some words, also one that stands right behind another without a space. */
export function addressesIn(text: string): string[] {
  const all = [...text.matchAll(/https?:\/\/(?:www\.)?|www\./gi)].map((m) => addressIn(text.slice(m.index))?.address);
  return [...new Set(all.filter((a) => a !== undefined))];
}

/** What can stand on both sides of an address. */
const PAIRS = ["()", "[]", "“”", "‘’", "«»", '""', "''", "**", "__", "~~"];

/** The words without the address. A pair of brackets or quotation marks it leaves empty goes too, and one space stays where it stood. */
export function without(text: string, found: Found): { text: string; at: number } {
  let before = text.slice(0, found.start);
  let after = text.slice(found.end);
  while (before && after && PAIRS.includes(before.slice(-1) + after[0])) {
    before = before.slice(0, -1);
    after = after.slice(1);
  }
  if (!before || /\s$/.test(before)) after = after.replace(/^[ \t]+/, "");
  return { text: before + after, at: before.length };
}
