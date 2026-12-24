// The Almanac's sample: every phrase in it really has the number it is listed under, and its files agree with each other.
import assert from "node:assert/strict";
import fs from "node:fs";
import { registerHooks } from "node:module";
import test from "node:test";

// the site's files name each other without an ending, as its bundler reads them
registerHooks({ resolve: (name, context, next) => next(name.startsWith(".") && !/\.\w+$/.test(name) ? `${name}.ts` : name, context) });
const { CYPHER_BY_NAME } = await import("../src/lib/cyphers/engine.ts");

const folder = new URL("../src/content/almanac/", import.meta.url);
const read = (name) => JSON.parse(fs.readFileSync(new URL(name, folder), "utf8"));
const index = read("index.json");

test("every number in the Almanac has its entry", () => {
  const numbers = read("numbers.json");
  const files = fs.readdirSync(new URL("entries/", folder)).map((f) => Number(f.replace(".json", ""))).sort((a, b) => a - b);
  assert.deepEqual(files, numbers);
  assert.deepEqual(index.entries.map((e) => e.n), numbers);
});

test("every phrase in the sample has the sum it is listed under", () => {
  let counted = 0;
  for (const { n } of index.entries) {
    const entry = read(`entries/${n}.json`);
    assert.equal(entry.n, n);
    for (const { ciphers } of entry.bands) {
      for (const { cipher, phrases } of ciphers) {
        for (const phrase of phrases) {
          assert.equal(CYPHER_BY_NAME.get(index.ciphers[cipher].name).value(phrase), n, `${phrase} in ${cipher}`);
          counted++;
        }
      }
    }
  }
  assert.ok(counted > 0);
});
