import { test } from "node:test";
import assert from "node:assert/strict";
import { selectSlides } from "../../src/lib/news/reel.ts";

const rows = (...images: (string | null)[]) => images.map((image, i) => ({ h: { image }, i }));

test("slides skip missing and failed pictures and keep every headline exactly once", () => {
  const feed = rows(null, "failed", "a", "b", "c", "d", "e", "f");
  const checked = new Map(["a","b","c","d","e","f"].map(key => [key,true] as const));
  const { reel, rest, pending } = selectSlides(feed, new Map<string,boolean>(checked).set("failed",false));
  assert.deepEqual(reel.map(x => x.i), [2,3,4,5,6]);
  assert.deepEqual(rest.map(x => x.i), [0,1,7]);
  assert.deepEqual(pending, []);
});

test("slow pictures reserve positions without probing the entire feed", () => {
  const feed = rows("a","b","c","d","e","f");
  const result = selectSlides(feed, new Map([["a",true],["c",true]]));
  assert.deepEqual(result.pending, ["b","d","e"]);
  assert.deepEqual(result.reel, [feed[0]]);
  assert.deepEqual(result.rest, feed.slice(1));
});

test("a text-only feed has no carousel and retains all stories", () => {
  const feed = rows(null, "", "broken");
  assert.deepEqual(selectSlides(feed, new Map([["broken",false]])), {reel: [], pending: [], rest: feed});
});
