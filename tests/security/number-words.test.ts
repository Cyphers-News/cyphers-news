/**
 * Which find in the Log is a number, whatever signs stand round it: that is
 * what decides whose emblem it wears (almanac/NumberEmblems.tsx).
 * Run: node --test tests/security/
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { numberIn } from "../../src/components/log/read-sighting.ts";

test("a number is found with the signs people put round it", () => {
  for (const [words, n] of [
    ["322", 322], ["#322", 322], ["322!", 322], ["(33)", 33], ["“33”", 33], ["No. 322", 322], ["no 322", 322], ["33rd", 33], ["1st", 1], [" 113 ", 113], ["+93", 93], ["£777", 777], ["33°", 33], ["50%", 50],
    ["3:22", 322], ["3/22", 322], ["3-22", 322], ["9/11", 911], ["3:33 am", 333], ["1/1/3", 113], ["12/12/2026", 12122026],
  ] as const) assert.equal(numberIn(words), n, words);
});

test("words with a number in them stay words", () => {
  for (const words of ["", "#", "no", "love", "322 days", "Flight 19", "No. 5 is alive", "Skull and Bones 322", "33 and 113", "MK-Ultra", "1984 by Orwell"]) assert.equal(numberIn(words), null, words);
});

test("a very long line takes no time", () => {
  const t = performance.now();
  for (const words of ["!".repeat(20_000) + "a", "#".repeat(20_000), " ".repeat(20_000) + "1" + " ".repeat(20_000) + "a", "1".repeat(20_000)]) assert.equal(numberIn(words), null);
  assert.ok(performance.now() - t < 1500);
});
