import test from "node:test";
import assert from "node:assert/strict";
import { LABEL_MAX, readLabel, readMark, shownLabel, textRoom, writeLabel, writeMark } from "../src/lib/year/label.ts";

/*
 * A note's label holds its look, its last day and its time in front of its
 * words (a colour and an animation of its own). Everything
 * members wrote before that has to read exactly as it did.
 */

/** The reader as it was before a note could have a look, kept here to compare with. */
function readBefore(label) {
  let rest = label;
  let end;
  const e = /^→(\d{4}-\d{2}-\d{2}) /.exec(rest);
  if (e) {
    end = e[1];
    rest = rest.slice(e[0].length);
  }
  const m = /^([01]\d|2[0-3]):([0-5]\d) /.exec(rest);
  return m ? { end, time: `${m[1]}:${m[2]}`, text: rest.slice(6) } : { end, text: rest };
}

const OLD = [
  "",
  "Dentist",
  "09:30 Dentist",
  "10:00 Northlight stream",
  "→2026-12-31 Harbour Coffee launch week",
  "→2026-12-24 09:30 Rome trip",
  "23:59 last call",
  "24:00 not a time",
  "9:30 not a marker",
  "→2026-12-24",
  "→2026-12-24 ",
  "09:30",
  "09:30 ",
  "→ tomorrow",
  "* packing list",
  "*s star first",
  "#ff5fae is the pink",
  "◆ old bullet",
  "◇ kept",
  "◈ a diamond somebody typed",
  "◈",
  "◈◈◈",
  "◈k7 two letters",
  "◈K7Q capitals",
  "◈k7qq four",
  "◈the plan",
  "◈333 portal",
  "◈144",
  "◈5th house",
  "◈2pm call",
  "◈#ff5fa five digits",
  "◈#FF5FAE capitals",
  "◈#ff5fae00 eight digits",
  "◈k7q*x no such animation",
  "◈*S capital",
  "◈k7q* s",
  "◈k7q#ff5fae both",
  "words ◈k7q in the middle",
  " ◈k7q after a space",
  "Mum's 60th 🎂 at 7",
  "x".repeat(80),
];

test("every label written before a note had a look reads as it did", () => {
  for (const label of OLD) assert.deepEqual(readLabel(label), readBefore(label), JSON.stringify(label));
});

test("a label without a look is written as it was", () => {
  assert.equal(writeLabel("Dentist"), "Dentist");
  assert.equal(writeLabel(" Dentist ", "09:30"), "09:30 Dentist");
  assert.equal(writeLabel("Rome trip", "09:30", "2026-12-24"), "→2026-12-24 09:30 Rome trip");
  assert.equal(writeLabel("Rome", "9:30", "24 Dec"), "Rome");
});

test("a look goes there and back with every other marker", () => {
  const marks = [{ brand: "k7q" }, { colour: "#ff5fae" }, { fx: "s" }, { fx: "n" }, { brand: "k7q", fx: "s" }, { colour: "#000000", fx: "n" }, { brand: "n0n" }, { brand: "a1z", fx: "t" }];
  for (const mark of marks) {
    for (const time of [undefined, "09:30"]) {
      for (const end of [undefined, "2026-12-24"]) {
        const read = readLabel(writeLabel("Northlight stream", time, end, mark));
        assert.deepEqual(read, time ? { mark, end, time, text: "Northlight stream" } : { mark, end, text: "Northlight stream" });
      }
    }
    assert.deepEqual(readMark(writeMark(mark)), mark);
    // a plan's row is trimmed by the store
    assert.deepEqual(readMark(writeMark(mark).trim()), mark);
  }
  assert.equal(writeLabel("Northlight stream", undefined, undefined, { brand: "k7q" }), "◈k7q Northlight stream");
  assert.equal(writeMark({ colour: "#ff5fae" }), "◈#ff5fae ");
  assert.equal(writeMark({ brand: "k7q", fx: "s" }), "◈k7q*s ");
  assert.equal(writeMark({ fx: "n" }), "◈*n ");
});

test("only a strict match is a look", () => {
  for (const label of ["◈", "◈ ", "k7q", "◈k7", "◈k7qq ", "◈K7Q ", "◈#ff5fa ", "◈#FF5FAE ", "◈*x ", "◈**s ", "◈k7q*ss ", "◈k7q*s*d ", "◈k7q#ff5fae "]) assert.equal(readMark(label), null, label);
  // words after it are not a plan's row
  assert.equal(readMark("◈k7q words"), null);
  assert.equal(readMark(""), null);
});

test("a look that isn't one is never written", () => {
  assert.equal(writeMark(undefined), "");
  assert.equal(writeMark({}), "");
  assert.equal(writeMark({ colour: "red" }), "");
  assert.equal(writeMark({ colour: "#ff5fae;x" }), "");
  assert.equal(writeMark({ brand: "ab" }), "");
  assert.equal(writeMark({ brand: "the" }), "");
  assert.equal(writeMark({ brand: "k7q\n" }), "");
  assert.equal(writeMark({ fx: "z" }), "");
  assert.equal(writeMark({ colour: "url(x)", fx: "s" }), "◈*s ");
});

test("words typed to look like a marker stay words", () => {
  const read = readLabel(writeLabel("◈k7q hello"));
  assert.equal(read.mark, undefined);
  assert.equal(read.text, "k7q hello");
  assert.equal(readLabel(writeLabel("◈k7q hello", undefined, undefined, { fx: "b" })).text, "k7q hello");
});

test("the room for words counts every marker, and what fits is never cut", () => {
  assert.equal(textRoom(), LABEL_MAX);
  assert.equal(textRoom("09:30"), 74);
  assert.equal(textRoom("09:30", "2026-12-24"), 62);
  assert.equal(textRoom(undefined, undefined, { brand: "k7q" }), 75);
  assert.equal(textRoom(undefined, undefined, { colour: "#ff5fae", fx: "s" }), 69);
  for (const [time, end, mark] of [
    [undefined, undefined, undefined],
    ["09:30", undefined, { brand: "k7q" }],
    ["09:30", "2026-12-24", { colour: "#ff5fae", fx: "n" }],
  ]) {
    const words = "w".repeat(textRoom(time, end, mark));
    assert.equal(readLabel(writeLabel(words, time, end, mark)).text, words);
    assert.equal(writeLabel(words, time, end, mark).length, LABEL_MAX);
  }
});

test("a list never shows the marker", () => {
  assert.equal(shownLabel("◈k7q*s 10:00 Northlight stream", "2026-12-26"), "10:00 Northlight stream");
  assert.equal(shownLabel("◈#ff5fae →2026-12-31 Launch week", "2026-12-28"), "Launch week → 31 Dec");
  assert.equal(shownLabel("◈*n Dentist", "2026-12-28"), "Dentist");
  assert.equal(shownLabel("09:30 Dentist", "2026-12-28"), "09:30 Dentist");
  assert.equal(shownLabel("◈ a diamond", "2026-12-28"), "◈ a diamond");
});
