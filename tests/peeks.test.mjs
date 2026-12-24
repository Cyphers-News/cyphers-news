import test from "node:test";
import assert from "node:assert/strict";
import { newestUnder, PEEKS, READ_AHEAD } from "../src/lib/community/peeks.ts";

/** A table of comments, asked the way the feed asks: the newest of all these posts, and no more than fit one answer. */
function table(counts) {
  let at = 0;
  // the first post's are the oldest, the last one's the newest
  const all = Object.entries(counts).flatMap(([post_id, n]) => Array.from({ length: n }, () => ({ post_id, id: ++at }))).reverse();
  const asked = [];
  return { asked, ask: async (ids) => (asked.push(ids), all.filter((c) => ids.includes(c.post_id)).slice(0, READ_AHEAD)) };
}

test("a page of posts takes one question", async () => {
  const { ask, asked } = table({ a: 1, b: 5, c: 0 });
  const under = await newestUnder(["a", "b", "c", "a"], ask);
  assert.deepEqual([...under].map(([id, rows]) => [id, rows.length]), [["a", 1], ["b", 5], ["c", 0]]);
  assert.equal(asked.length, 1);
  assert.equal((await newestUnder([], ask)).size, 0);
  assert.equal(asked.length, 1);
});

test("busy posts do not take the comments that peek from the others", async () => {
  const counts = { quiet: 2, single: 1, none: 0, busy: 250, busier: 99 };
  const { ask, asked } = table(counts);
  const under = await newestUnder(Object.keys(counts), ask);
  for (const [id, n] of Object.entries(counts)) {
    const rows = under.get(id);
    assert.ok(rows.length >= Math.min(n, PEEKS), id);
    // the newest ones, the newest first, and none twice
    assert.deepEqual(rows.map((c) => c.id), [...new Set(rows.map((c) => c.id))].sort((a, b) => b - a));
  }
  assert.ok(asked.length <= 3, `${asked.length} questions`);
  // the busy ones are left out once they have enough
  assert.ok(!asked.at(-1).includes("busy"));
});

test("it ends, and what goes wrong is passed on", async () => {
  // an answer that is full of something else
  let n = 0;
  await newestUnder(["a", "b"], async () => (n++, Array.from({ length: READ_AHEAD }, () => ({ post_id: "other" }))));
  assert.equal(n, 1);
  await assert.rejects(newestUnder(["a"], async () => Promise.reject(new Error("no"))), /no/);
});
