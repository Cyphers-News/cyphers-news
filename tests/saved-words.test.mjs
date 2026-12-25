import test from "node:test";
import assert from "node:assert/strict";
import { DID_NOT, lookedSoFar, numberIn, whyNot } from "../src/components/nav/saved-words.ts";

/** What Saved's lists say about themselves (components/nav/saved-words.ts). */

test("a search that has not seen every phrase says so, and never that one is not there", () => {
  const some = { here: 250, of: 12486, looking: false };
  assert.equal(lookedSoFar({ ...some, found: 0 }), "Nothing in the newest 250 of your 12,486 phrases.");
  assert.equal(lookedSoFar({ ...some, found: 3 }), "3 found in the newest 250 of your 12,486 phrases.");
  assert.equal(lookedSoFar({ ...some, found: 0, here: 500, looking: true }), "Looking further back: 500 of 12,486…");
});

test("each thing that can fail in the all-time history has words of its own", () => {
  assert.equal(new Set(Object.values(DID_NOT)).size, 5);
  // taking one phrase out is no reason to speak of the whole history
  assert.doesNotMatch(DID_NOT.forget, /history/i);
});

test("the first number's box gives a reason for what it will not take, and none for what it will", () => {
  for (const [typed, n] of [["144", 144], [" 21 ", 21], ["0", 0], ["9999999", 9999999]]) {
    assert.equal(numberIn(typed), n);
    assert.equal(whyNot(typed, true), null, typed);
  }
  assert.equal(whyNot("", true), null);
  assert.equal(whyNot("   ", true), null);
  for (const typed of ["12a", "1.5", "-3", "11:11", "a lamp", "10000000"]) {
    assert.equal(numberIn(typed), null, typed);
    assert.ok(whyNot(typed, true), typed);
  }
});

test("later the box searches too: words are no mistake there, a number that is too long is", () => {
  for (const typed of ["", "12a", "a lamp", "11:11", "9999999"]) assert.equal(whyNot(typed, false), null, typed);
  assert.ok(whyNot("10000000", false));
});
