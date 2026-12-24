import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
const src = readFileSync("public/calc/calc.js", "utf8");
const functions = src.slice(src.indexOf("function recordDexNumber("), src.indexOf("// The phrase swarm"));
test("Dex counts numeric entries per member and clears them with calculator history", () => {
  const data = new Map();
  const c = vm.createContext({
    authUser: { id: "one" },
    localStorage: { getItem: (k) => data.get(k), setItem: (k, v) => data.set(k, v), removeItem: (k) => data.delete(k) },
    document: { getElementById: () => null },
  });
  vm.runInContext(functions, c);
  for (const v of ["333", " 333 ", "word", "123456789", ""]) c.recordDexNumber(v);
  const rows = (id) => JSON.parse(data.get("cyphers.dex.counts." + id) ?? "[]");
  assert.deepEqual(rows("one"), [{ n: 333, count: 2 }]);
  c.authUser.id = "two";
  for (let i = 0; i < 105; i++) c.recordDexNumber(i);
  assert.equal(rows("two").length, 100);
  c.clearHistoryTable(true);
  assert.equal(rows("two").length, 100);
  c.clearHistoryTable();
  assert.deepEqual(rows("two"), []);
  assert.equal(rows("one")[0].count, 2);
});
