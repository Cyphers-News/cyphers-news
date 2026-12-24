import test from "node:test";
import assert from "node:assert/strict";
import { bump, given, nothing, press, send } from "../src/lib/community/reactions.ts";

const said = (list) => list.map((r) => `${r.key} ${r.count}${r.mine ? "*" : ""}`).join(", ");
const fire = { emoji: "🐇", total: 2, mine: false };

test("giving and taking back moves the count once", () => {
  const list = [{ key: "🐇", count: 2, mine: false }];
  assert.equal(said(bump(list, "🐇", true)), "🐇 3*");
  assert.equal(said(bump(bump(list, "🐇", true), "🐇", true)), "🐇 3*");
  assert.equal(said(bump(bump(list, "🐇", true), "🐇", false)), "🐇 2");
  assert.equal(said(bump(list, "🐇", false)), "🐇 2");
  assert.equal(said(bump(undefined, "🌕", true)), "🌕 1*");
  assert.equal(said(bump([{ key: "🌕", count: 1, mine: true }], "🌕", false)), "");
});

test("several from one member stand side by side, each in its place", () => {
  const since = [{ key: "🌕", on: true, at: Infinity }, { key: "👀", on: true, at: 5 }];
  assert.equal(said(given([fire], { liked: false, likes: 0 }, since, [])), "🐇 2, 🌕 1*, 👀 1*");
  // the database orders them by number; on the page they stay where they were
  assert.equal(said(given([{ emoji: "👀", total: 9, mine: true }, fire], undefined, [], ["🐇", "👀"])), "🐇 2, 👀 9*");
  assert.equal(said(given([{ emoji: "🌕", total: 1, mine: false }, fire], undefined, [], ["🐇"])), "🐇 2, 🌕 1");
});

test("the heart on a post is its like, and an old heart emoji counts with it", () => {
  assert.equal(said(given([], { liked: true, likes: 3 }, [], [])), "heart 3*");
  assert.equal(said(given([{ emoji: "❤️", total: 2, mine: false }], { liked: true, likes: 3 }, [], [])), "heart 5*");
  assert.equal(said(given([{ emoji: "❤️", total: 2, mine: true }], { liked: true, likes: 3 }, [], [])), "heart 4*");
  assert.equal(said(given([{ emoji: "❤️", total: 1, mine: true }], { liked: false, likes: 0 }, [], [])), "heart 1*");
  // both of the viewer's go together
  assert.equal(said(given([{ emoji: "❤️", total: 1, mine: true }], { liked: true, likes: 1 }, [{ key: "heart", on: false, at: Infinity }], [])), "");
  // on a comment it is an emoji like any other
  assert.equal(said(given([{ emoji: "❤️", total: 1, mine: true }], undefined, [], [])), "heart 1*");
});

test("only the last word on an emoji counts", () => {
  const all = press(press(press([], { key: "👀", on: true, at: 1 }), { key: "🌕", on: true, at: 2 }), { key: "👀", on: false, at: 3 });
  assert.deepEqual(all.map((p) => [p.key, p.on]), [["🌕", true], ["👀", false]]);
});

test("a press that is not saved leaves what the database last had", async () => {
  // every way of pressing one emoji up to five times in a row, each saved or not, from given and from not given
  for (const had of [false, true])
    for (let times = 1; times <= 5; times++)
      for (let mask = 0; mask < 2 ** times; mask++) {
        const own = nothing();
        let shown = [];
        let kept = had;
        const presses = Array.from({ length: times }, (_, i) => {
          const on = had ? i % 2 === 1 : i % 2 === 0;
          return send(own, "🐇", on, async () => {
            if (mask & (1 << i)) throw new Error("no");
            kept = on;
          }, (pressed) => (shown = pressed)).catch(() => undefined);
        });
        await Promise.all(presses);
        const list = given(had ? [{ emoji: "🐇", total: 1, mine: true }] : [], undefined, shown, []);
        assert.equal(said(list), kept ? "🐇 1*" : "", `${had ? "given" : "not given"}, ${times} presses, ${mask.toString(2)}`);
      }
});

test("each emoji is saved by itself, and two presses on one stay in order", async () => {
  const own = nothing();
  const order = [];
  const save = (name, after) => async () => {
    await after;
    order.push(name);
  };
  let answer;
  const slow = new Promise((done) => (answer = done));
  const two = [send(own, "🐇", true, save("rabbit on", slow), () => {}), send(own, "🐇", false, save("rabbit off"), () => {})];
  await send(own, "👀", true, save("eyes on"), () => {});
  assert.deepEqual(order, ["eyes on"], "the others wait for nobody");
  answer();
  await Promise.all(two);
  assert.deepEqual(order, ["eyes on", "rabbit on", "rabbit off"]);
  assert.deepEqual(own.pressed.map((p) => [p.key, p.on, Number.isFinite(p.at)]), [["🐇", false, true], ["👀", true, true]]);
});
