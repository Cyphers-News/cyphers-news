import { test } from "node:test";
import assert from "node:assert/strict";
import { rankRelated } from "../../src/lib/news/related.ts";
import { readFileSync } from "node:fs";

test("News picks separate shared words, verified values and Index references", () => {
  const rows = rankRelated(
    "Avengers Doomsday",
    [
      "Avengers: Doomsday",
      "Doomsday Clock",
      "Avengers End Game",
      "Doomsdayish",
      "Avengers",
    ],
    [{ phrase: "A Number Match", hits: ["Ordinal"] }],
    [
      { phrase: "Doomsday clock", n: 187 },
      { phrase: "Doomsday Clock", n: 187 },
      { phrase: "Index reference", n: 70 },
    ],
    () => [],
  );
  assert.equal(rows.length, 5);
  assert.equal(rows[0].phrase, "A Number Match");
  assert.deepEqual(rows[1].words, ["doomsday"]);
  assert.deepEqual(rows[1].index, [187]);
  assert.deepEqual(rows.find((r) => r.phrase === "Index reference")?.hits, []);
  assert.deepEqual(rows.find((r) => r.phrase === "A Number Match")?.words, []);
});

test("the example pick finds both film and clock phrases in the deployed database file", () => {
  const db = readFileSync("public/db.txt", "utf8").split(/\r?\n/);
  const rows = rankRelated("Avengers Doomsday", db, [], [], () => []);
  assert.ok(rows.some((r) => r.phrase === "Avengers Infinity War"));
  assert.ok(rows.some((r) => r.phrase === "Doomsday Clock"));
});

test("Honey finds Water from the Index before purely verbal matches", () => {
  const entry = JSON.parse(
    readFileSync("src/content/almanac/entries/67.json", "utf8"),
  ) as { keyDecodes: { phrase: string; topic: string }[] };
  const ordinal = (s: string) =>
    [...s.toLowerCase()].reduce(
      (n, c) => n + (/[a-z]/.test(c) ? c.charCodeAt(0) - 96 : 0),
      0,
    );
  assert.equal(ordinal("Honey"), 67);
  const results = rankRelated(
    "Honey",
    ["Honey Bee"],
    [],
    entry.keyDecodes.map((d) => ({ ...d, n: 67 })),
    (p) => (ordinal(p) === 67 ? ["Ordinal"] : []),
    "Ordinal",
  );
  assert.equal(results[0].phrase, "Water");
  assert.equal(results[0].topic, "NATURE");
});
