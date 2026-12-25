// The words on a reading's picture (lib/tarot/wrap.ts), and the cards drawn after the spread: node --test tests/tarot-picture.test.mjs
import assert from "node:assert/strict";
import { test } from "node:test";
import { DECK, SPREADS } from "../src/lib/tarot/deck.ts";
import { rate } from "../src/lib/tarot/rating.ts";
import { buildReading } from "../src/lib/tarot/reading.ts";
import { evenLines, linesOf } from "../src/lib/tarot/wrap.ts";

// a letter is ten wide, a Japanese one twenty: about what they are on the canvas
const measure = (piece) => Array.from(piece).reduce((sum, ch) => sum + (ch > "\u2e80" ? 20 : 10), 0);
const WIDTH = 200;
const bare = (s) => s.replace(/\s/g, "");

test("a question breaks at its spaces, and at nothing else", () => {
  const text = "Should I move to the coast this spring, or wait until the flat is sold?";
  const lines = linesOf(text, WIDTH, measure);
  assert.equal(lines.join(" "), text);
  assert.ok(lines.length > 2);
  for (const l of lines) assert.ok(measure(l) <= WIDTH, l);
  assert.deepEqual(linesOf("  ", WIDTH, measure), []);
});

// nothing is cut in the picture. A question without spaces ran off its edge
test("a word wider than the picture breaks where its line is full, and no letter is lost", () => {
  for (const text of [
    "“春に海の近くへ引っ越すべきか、それとも部屋が売れて全部が落ち着くまで待つべきか？”",
    "“https://notes.example/a/very/long/way/to/a/page/about/moving/to/the/coast?in=spring”",
    `“${"m".repeat(160)}”`,
    `So: ${"?".repeat(70)}`,
    "Is Donaudampfschifffahrtselektrizitätenhauptbetriebswerk really a word I should ask about?",
  ]) {
    const lines = linesOf(text, WIDTH, measure);
    assert.equal(bare(lines.join("")), bare(text), text);
    for (const l of lines) assert.ok(measure(l) <= WIDTH, l);
    // the last mark isn't left on a line of its own
    assert.ok(lines.at(-1).length > 1, lines.at(-1));
  }
});

// "…held back, ending on The / Devil.": the page balances such a line, the picture left the one word over
test("short texts come out in lines of about one length, with as few lines and no word broken", () => {
  for (const [text, width] of [
    ["All three push back or are held back, ending on The Devil.", 520],
    ["Everything here is asking you to slow down.", 400],
    ["Do I send the letter I wrote in the spring, or do I keep it in the drawer for another year?", 420],
    ["Extraordinarily so", 160],
  ]) {
    const [full, evened] = [linesOf(text, width, measure), evenLines(text, width, measure)];
    assert.equal(evened.join(" "), text);
    assert.equal(evened.length, full.length, text);
    assert.ok(full.length > 1, text);
    const lengths = (list) => list.map(measure);
    assert.ok(Math.max(...lengths(evened)) <= Math.max(...lengths(full)), text);
    assert.ok(Math.min(...lengths(evened)) >= Math.min(...lengths(full)), text);
  }
  assert.deepEqual(evenLines("All three push back or are held back, ending on The Devil.", 520, measure), ["All three push back or are held", "back, ending on The Devil."]);
  // one line stays one, and a word too wide for the picture still breaks
  assert.deepEqual(evenLines("Do I go?", 200, measure), ["Do I go?"]);
  const long = evenLines(`“${"m".repeat(50)}”`, 200, measure);
  assert.equal(long.join(""), `“${"m".repeat(50)}”`);
  for (const l of long) assert.ok(measure(l) <= 200, l);
});

test("a letter made of more than one sign stays in one piece", () => {
  const family = "\u{1F468}\u200D\u{1F469}\u200D\u{1F467}";
  const lines = linesOf(family.repeat(20), WIDTH, measure);
  assert.ok(lines.length > 1);
  for (const l of lines) assert.equal(l.replaceAll(family, ""), "");
});

test("a card drawn after the spread says so, and doesn't change what the spread is rated", () => {
  const spread = SPREADS.find((s) => s.key === "three");
  const drawn = ["m19", "s10", "p4", "c1", "w6"].map((id, i) => ({ card: DECK.find((c) => c.id === id), reversed: false, position: spread.positions[i] ?? `Clarifier ${i - 2}` }));
  const one = buildReading(spread, drawn.slice(0, 3), "", "general", drawn.slice(3, 4));
  assert.deepEqual(one.cards.map((c) => c.extra), [false, false, false]);
  assert.deepEqual(one.clarifiers.map((c) => [c.n, c.extra, c.position]), [[4, true, "Extra card"]]);
  const two = buildReading(spread, drawn.slice(0, 3), "", "general", drawn.slice(3));
  assert.deepEqual(two.clarifiers.map((c) => c.position), ["Extra card 1", "Extra card 2"]);
  assert.deepEqual(two.rating, rate("three", drawn.slice(0, 3)));
});
