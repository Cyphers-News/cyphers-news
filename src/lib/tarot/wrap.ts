/*
 * Lines for the pictures (components/tarot/share-card.ts): a canvas draws
 * text in one line, however long, so where it breaks is worked out here.
 */

/** A closing mark (a full stop, a bracket, a quote): it doesn't open a line. */
const CLOSING = /^[\p{Pe}\p{Pf}\p{Po}]/u;

/**
 * The pieces a word may be broken into: its letters as a person counts them
 * (an accent or a flag stays in one piece where the browser can tell), each
 * with up to two closing marks after it.
 */
function piecesOf(word: string): string[] {
  const letters = "Segmenter" in Intl ? Array.from(new Intl.Segmenter().segment(word), (x) => x.segment) : Array.from(word);
  const pieces: string[] = [];
  let marks = 0;
  for (const letter of letters) {
    if (pieces.length && marks < 2 && CLOSING.test(letter)) {
      pieces[pieces.length - 1] += letter;
      marks++;
    } else {
      pieces.push(letter);
      marks = 0;
    }
  }
  return pieces;
}

/**
 * The lines a text makes in a width, all of them; `measure` says how wide a
 * piece is. It breaks at the spaces, and a word that is wider than a whole
 * line (a link, or a question in Japanese, which has no spaces) wherever its
 * line is full, as on the page: in the picture it ran off the edge.
 */
export function linesOf(text: string, width: number, measure: (piece: string) => number): string[] {
  const lines: string[] = [];
  let line = "";
  /** Adds a piece to the line, or starts the next one with it. */
  const add = (piece: string, space: string) => {
    const longer = line ? line + space + piece : piece;
    if (!line || measure(longer) <= width) line = longer;
    else {
      lines.push(line);
      line = piece;
    }
  };
  for (const word of text.split(/\s+/).filter(Boolean)) {
    if (measure(word) <= width) add(word, " ");
    else {
      if (line) lines.push(line);
      line = "";
      for (const piece of piecesOf(word)) add(piece, "");
    }
  }
  return line ? [...lines, line] : lines;
}

/**
 * The narrowest width that needs no line more than the whole one does
 * (`count` says how many a width needs; nothing goes under `least`). Set in
 * it, a text comes out in lines of about one length, as the page balances
 * them, and not with one word left over at the end.
 */
export function evenWidth(width: number, least: number, count: (width: number) => number): number {
  const lines = count(width);
  if (lines < 2) return width;
  if (count(least) <= lines) return least;
  let [low, high] = [least, width];
  while (high - low > 1) {
    const mid = (low + high) / 2;
    if (count(mid) > lines) low = mid;
    else high = mid;
  }
  return high;
}

/** As linesOf, and of about one length. A word that fits the whole width stays whole here too. */
export function evenLines(text: string, width: number, measure: (piece: string) => number): string[] {
  const widest = Math.max(0, ...text.split(/\s+/).map(measure).filter((w) => w <= width));
  return linesOf(text, evenWidth(width, widest, (w) => linesOf(text, w, measure).length), measure);
}
