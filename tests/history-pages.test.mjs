import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { readFileSync } from "node:fs";
import ts from "typescript";

/*
 * The calculator's history on the site's other pages (Saved, My numbers, the
 * Publish box). They only show it: the calculator writes it, often in another
 * tab or on a phone while a page is open here. So what is pressed on a page
 * (Take out, Undo) must change that one phrase's row in the account, and
 * never put the page's older list in its place.
 */
const real = createRequire(import.meta.url);
const compile = (path) => ts.transpileModule(readFileSync(path, "utf8"), { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS } }).outputText;
const load = (path, ask) => {
  const api = {};
  new Function("exports", "require", compile(path))(api, ask);
  return api;
};
const { carry } = load("src/components/community/history-carry.ts", real);
const until = (ms) => new Promise((done) => setTimeout(done, ms));

/** The account: `list` is what it holds, in order, each phrase in a row of its own as in the database. */
function accountWith(...phrases) {
  let made = 0;
  let rows = [];
  const inOrder = () => [...rows].sort((a, b) => a.position - b.position || b.made - a.made);
  const row = (phrase, position) => ({ id: `row-${++made}`, made, phrase, position });
  const account = {
    get list() {
      return inOrder().map((r) => r.phrase);
    },
    /** As the calculator saves it: whole, and a phrase that stays keeps its row. */
    set list(next) {
      const had = new Map(rows.map((r) => [r.phrase, r]));
      rows = next.map((phrase, position) => (had.has(phrase) ? { ...had.get(phrase), position } : row(phrase, position)));
    },
    rows: inOrder,
    /** Says which of them were there. */
    remove(ids) {
      const gone = rows.filter((r) => ids.includes(r.id)).map((r) => r.id);
      rows = rows.filter((r) => !ids.includes(r.id));
      return gone;
    },
    put: (more) => more.forEach((r) => rows.some((x) => x.phrase === r.phrase) || rows.push(row(r.phrase, r.position))),
  };
  account.list = phrases;
  return account;
}

/** One page of the site in front of an account. `cached` is what this browser had from before. */
function page(account, cached = []) {
  const events = new EventTarget();
  const store = new Map();
  globalThis.window = events;
  globalThis.document = { hidden: false };
  globalThis.localStorage = events.localStorage = { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, v) };
  /** What the page asked of the account, how long that takes (to get there: hold, to be answered: wait), and what goes wrong with it: "lost" on the way there, or only the "answer" on the way back. */
  const calls = [];
  const hold = {};
  const wait = {};
  const fails = {};
  const asked = (kind, run) => async (...args) => {
    calls.push(kind);
    const how = fails[kind];
    if (how === "lost") throw new Error("Failed to fetch");
    if (hold[kind]) await until(hold[kind]);
    const out = run(...args);
    if (wait[kind]) await until(wait[kind]);
    if (how === "answer") throw new Error("Failed to fetch");
    return out;
  };
  const writes = () => calls.filter((c) => c !== "rows");
  let history = [...cached];
  const heard = new Set();
  const set = (next) => {
    history = next;
    heard.forEach((f) => f());
  };
  const calc = { replaceHistory: set, removePhrase: (p) => set(history.filter((h) => h !== p)) };
  const parts = {
    "@/lib/community/api": {
      savedHistory: {
        rows: asked("rows", () => account.rows().map(({ id, phrase, position }) => ({ id, phrase, position }))),
        remove: asked("remove", (ids) => account.remove(ids)),
        put: asked("put", (_, more) => account.put(more)),
        clear: asked("clear", () => void (account.list = [])),
      },
    },
    "@/components/calc/store": { calc, getCalc: () => ({ history }), subscribeCalc: (f) => (heard.add(f), () => heard.delete(f)) },
    "@/lib/local-owner": { markLocalOwner() {} },
    "./history-carry": { carry },
  };
  parts.react = { useSyncExternalStore: (_, now) => now() }; // the state, read outside React
  const { historySync, useHistorySync } = load("src/components/community/history-sync.ts", (name) => parts[name] ?? real(name));
  /** What Saved does on Undo. */
  const putBack = (p, at) => set([...history.slice(0, at), p, ...history.slice(at)]);
  return { historySync, useHistorySync, calc, putBack, writes, hold, wait, fails, store, events, shown: () => [...history] };
}
const settle = () => until(90);

test("carry: what was pressed is done to the account's rows, and every other row stays as it is", () => {
  const rows = (...phrases) => phrases.map((phrase, position) => ({ id: `id ${phrase}`, phrase, position }));
  const names = (list) => list.map((r) => r.phrase);
  const held = rows("a", "b", "c", "d");
  assert.deepEqual(carry(held, new Map([["b", false]]), ["a", "c"]), [held[0], held[2], held[3]], "taken out: one the page has not seen stays");
  assert.deepEqual(carry(held, new Map(), ["q", "b", "r"]), held, "nothing pressed changes nothing");
  const gap = held.filter((r) => r.phrase !== "b");
  assert.deepEqual(carry(gap, new Map([["b", true]]), ["a", "b", "c"]), [held[0], { phrase: "b", position: 1 }, held[2], held[3]], "back in the place it had");
  assert.deepEqual(names(carry(rows("b", "c"), new Map([["a", true]]), ["a", "b", "c"])), ["a", "b", "c"], "the first one goes back to the front");
  assert.deepEqual(names(carry(rows("a", "z"), new Map([["x", true], ["y", true]]), ["a", "b", "x", "y"])), ["a", "x", "y", "z"], "several in a row keep their order, after the last one still there");
  assert.deepEqual(carry(held, new Map([["b", true]]), ["a", "b"]), held, "there already: not twice");
  assert.deepEqual(names(carry([], new Map([["a", true]]), ["a"])), ["a"]);
});

test("Take out on a page left open keeps every phrase entered in the calculator since", async () => {
  const account = accountWith("a", "b", "c");
  const p = page(account);
  p.historySync.start("me");
  await settle();
  assert.deepEqual(p.shown(), ["a", "b", "c"]);
  account.list = ["a", "b", "c", "d", "e"]; // the calculator, in another tab
  p.calc.removePhrase("b");
  await settle();
  assert.deepEqual(account.list, ["a", "c", "d", "e"]);
  assert.deepEqual(p.shown(), ["a", "c", "d", "e"], "and the page has them now");
  account.list = [...account.list, "f"];
  p.putBack("b", 1);
  await settle();
  assert.deepEqual(account.list, ["a", "b", "c", "d", "e", "f"], "Undo puts back one phrase and takes none");
  p.historySync.stop();
});

test("one the calculator has taken out already is simply out", async () => {
  const account = accountWith("a", "b");
  const p = page(account);
  p.historySync.start("me");
  await settle();
  account.list = ["a"]; // Saved is open over the calculator, whose own table went first
  p.calc.removePhrase("b");
  await settle();
  assert.deepEqual(account.list, ["a"]);
  assert.deepEqual(p.shown(), ["a"]);
  p.historySync.stop();
});

test("taken out before the account has answered, it stays out", async () => {
  const account = accountWith("a", "b", "c");
  const p = page(account, ["a", "b"]);
  p.wait.rows = 40;
  p.historySync.start("me");
  await until(10);
  p.calc.removePhrase("a");
  await until(220);
  assert.deepEqual(account.list, ["b", "c"]);
  assert.deepEqual(p.shown(), ["b", "c"]);
  p.historySync.stop();
});

test("Undo pressed while the first press is still being saved is saved too", async () => {
  const account = accountWith("a", "b", "c");
  const p = page(account);
  p.historySync.start("me");
  await settle();
  p.wait.remove = 60;
  p.calc.removePhrase("b");
  await until(75);
  p.putBack("b", 1);
  await until(320);
  assert.deepEqual(account.list, ["a", "b", "c"]);
  assert.deepEqual(p.shown(), ["a", "b", "c"]);
  p.historySync.stop();
});

test("a phrase only this browser remembers is never sent to the account", async () => {
  const account = accountWith("a");
  const p = page(account, ["somebody else's", "a"]);
  p.historySync.start("me");
  await settle();
  assert.deepEqual(p.shown(), ["a"]);
  assert.deepEqual(p.writes(), []);
  p.historySync.stop();
});

test("coming back to the page shows what was entered meanwhile, unless the member keeps it by hand", async () => {
  const account = accountWith("a");
  const p = page(account);
  p.historySync.start("me");
  await settle();
  account.list = ["a", "b"];
  p.historySync.back();
  await settle();
  assert.deepEqual(p.shown(), ["a", "b"]);
  p.historySync.setAuto(false);
  account.list = ["a", "b", "c"];
  p.historySync.back();
  await settle();
  assert.deepEqual(p.shown(), ["a", "b"]);
  p.calc.removePhrase("a");
  await settle();
  assert.deepEqual(account.list, ["a", "b", "c"], "by hand: nothing goes until it is asked for");
  await p.historySync.now();
  await settle();
  assert.deepEqual(account.list, ["b", "c"], "and then only what was done here");
  p.historySync.stop();
});

test("pressed while the page is catching up, it takes out that one and not what the page is only now being told", async () => {
  const account = accountWith("a", "b", "c");
  const p = page(account);
  p.historySync.start("me");
  await settle();
  account.list = ["a", "b", "c", "d"];
  p.wait.rows = 100; // a slow answer
  p.historySync.back();
  await until(5);
  p.calc.removePhrase("b");
  await until(500);
  assert.deepEqual(account.list, ["a", "c", "d"]);
  assert.deepEqual(p.shown(), ["a", "c", "d"]);
  p.historySync.stop();
});

test("a history cleared in the calculator stays cleared", async () => {
  const account = accountWith("a", "b");
  const p = page(account);
  p.historySync.start("me");
  await settle();
  p.wait.rows = 40;
  p.calc.removePhrase("a");
  await until(70); // reading the account after taking it out there
  account.list = [];
  p.store.set("cyphers.history.clear.v1.me", "cleared");
  p.events.dispatchEvent(Object.assign(new Event("storage"), { key: "cyphers.history.clear.v1.me" }));
  await until(200);
  assert.deepEqual(account.list, []);
  assert.deepEqual(p.shown(), []);
  assert.deepEqual(p.writes(), ["remove"]);
  p.historySync.stop();
});

test("put back while a clear still waits for the net, it goes once the clear has, and the page does not keep asking until then", async () => {
  const account = accountWith("a", "b", "c");
  const saved = page(account);
  const key = "cyphers.history.clear.v1.m1";
  const marked = (value) => {
    saved.store.set(key, value);
    saved.events.dispatchEvent(Object.assign(new Event("storage"), { key }));
  };
  saved.historySync.start("m1");
  await settle();
  saved.calc.removePhrase("b");
  await settle();
  marked("!one"); // cleared in the calculator, which has no net
  let looks = 0;
  const { getItem } = localStorage;
  localStorage.getItem = (k) => (looks++, getItem(k));
  saved.putBack("b", 0);
  await until(600);
  assert.ok(looks < 5, `${looks} looks`);
  assert.deepEqual(saved.shown(), ["b"]);
  saved.historySync.leave();
  assert.deepEqual(saved.writes(), ["remove"], "nor sends it when it is left: the clear would take it out");
  account.list = [];
  marked("one");
  await settle();
  assert.deepEqual(account.list, ["b"]);
  saved.historySync.stop();
});

test("the saved copy cleared in Settings does not come back with the next press", async () => {
  const account = accountWith("a", "b", "c");
  const p = page(account);
  p.historySync.start("me");
  await settle();
  await p.historySync.clearSaved();
  assert.deepEqual(p.shown(), [], "a page shows what the account has");
  assert.match(p.store.get("cyphers.history.saved.v1") ?? "", /^0\.\d+/, "and another window on show looks again");
  p.calc.removePhrase("b");
  await settle();
  assert.deepEqual(account.list, []);
  p.historySync.stop();
});

test("the saved copy cleared while a press is still being saved stays cleared", async () => {
  const account = accountWith("a", "b", "c");
  const p = page(account);
  p.historySync.start("me");
  await settle();
  p.wait.remove = 60;
  p.calc.removePhrase("b");
  await until(70);
  await p.historySync.clearSaved();
  await until(200);
  assert.deepEqual(account.list, []);
  assert.deepEqual(p.shown(), []);
  p.historySync.stop();
});

test("a clear that does not get through says so, and what was pressed before it still goes", async () => {
  const account = accountWith("a", "b");
  const p = page(account);
  p.historySync.start("me");
  await settle();
  p.fails.clear = "lost";
  p.calc.removePhrase("a");
  await p.historySync.clearSaved();
  assert.match(p.useHistorySync().message, /^Not cleared/);
  assert.equal(p.store.get("cyphers.history.saved.v1"), undefined);
  await settle();
  assert.deepEqual(account.list, ["b"]);
  p.historySync.stop();
});

test("the press is the first request to leave: the panel may be put away right after it", async () => {
  const account = accountWith("a", "b", "c");
  const p = page(account);
  p.historySync.start("me");
  await settle();
  p.fails.rows = "lost"; // nothing after it comes through
  p.calc.removePhrase("b");
  await settle();
  assert.deepEqual(account.list, ["a", "c"]);
  p.putBack("b", 1);
  await settle();
  p.historySync.stop();
  assert.deepEqual(account.list, ["a", "b", "c"], "Undo too");
});

test("entered anew in the calculator since the page was read, it is still taken out", async () => {
  const account = accountWith("a", "b", "c");
  const p = page(account);
  p.historySync.start("me");
  await settle();
  account.list = ["a", "c"];
  account.list = ["a", "c", "b", "d"]; // a new row for the same phrase
  p.calc.removePhrase("b");
  await settle();
  assert.deepEqual(account.list, ["a", "c", "d"]);
  p.historySync.stop();
});

test("entered anew in the calculator, its Take out lost on the way, and the page left: it is out all the same", async () => {
  const account = accountWith("a", "b", "c");
  const p = page(account);
  p.historySync.start("me");
  await settle();
  account.list = ["a", "c"];
  account.list = ["a", "c", "b"]; // a new row for the same phrase
  p.wait.rows = 40;
  p.calc.removePhrase("b");
  await until(70); // the old row is not there, and the page is just being told of the new one
  p.fails.remove = "lost";
  await until(60);
  assert.deepEqual(account.list, ["a", "c", "b"]);
  delete p.fails.remove;
  p.historySync.leave();
  p.historySync.stop();
  await settle();
  assert.deepEqual(account.list, ["a", "c"]);
});

test("a look at the page that finds no net loses nothing pressed afterwards", async () => {
  const account = accountWith("a", "b", "c");
  const p = page(account);
  p.historySync.start("me");
  await settle();
  p.fails.rows = "lost";
  p.historySync.back();
  await settle();
  assert.equal(p.useHistorySync().status, "error");
  delete p.fails.rows;
  p.calc.removePhrase("b");
  await settle();
  assert.deepEqual(account.list, ["a", "c"]);
  assert.equal(p.useHistorySync().status, "synced");
  p.historySync.stop();
});

test("pressed without a net, it goes as soon as the net is back", async () => {
  const account = accountWith("a", "b", "c");
  const p = page(account);
  p.historySync.start("me");
  await settle();
  p.fails.remove = p.fails.rows = "lost";
  p.calc.removePhrase("b");
  await settle();
  assert.deepEqual(p.shown(), ["a", "c"], "it stays out on the page meanwhile");
  assert.match(p.useHistorySync().message, /^Not saved, retrying/);
  delete p.fails.remove;
  delete p.fails.rows;
  p.events.dispatchEvent(new Event("online"));
  await settle();
  assert.deepEqual(account.list, ["a", "c"]);
  p.historySync.stop();
});

test("each press, and each look at the page, gets tries of its own, however often it has failed before", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const pass = async (ms) => {
    t.mock.timers.tick(ms);
    await new Promise(setImmediate);
  };
  const account = accountWith("a", "b");
  const p = page(account);
  p.historySync.start("me");
  await pass(0);
  p.fails.rows = p.fails.remove = "lost";
  p.historySync.back();
  for (const ms of [0, 5000, 30_000, 120_000]) await pass(ms);
  assert.equal(p.useHistorySync().status, "error");
  p.calc.removePhrase("b");
  await pass(60);
  assert.match(p.useHistorySync().message, /^Not saved, retrying/);
  for (const ms of [5000, 30_000, 120_000]) await pass(ms);
  assert.equal(p.useHistorySync().status, "paused");
  p.historySync.back();
  await pass(0);
  delete p.fails.rows;
  delete p.fails.remove;
  await pass(5000);
  assert.deepEqual(account.list, ["a"]);
  p.historySync.stop();
});

test("a press that has got there is not made again with what failed after it", async () => {
  const account = accountWith("a", "b", "c");
  const p = page(account);
  p.historySync.start("me");
  await settle();
  p.fails.rows = "lost";
  p.calc.removePhrase("b");
  await settle();
  assert.deepEqual(account.list, ["a", "c"]);
  account.list = ["a", "c", "b"]; // entered in the calculator again
  delete p.fails.rows;
  p.events.dispatchEvent(new Event("online"));
  await settle();
  assert.deepEqual(account.list, ["a", "c", "b"]);
  assert.deepEqual(p.shown(), ["a", "c", "b"]);
  p.calc.removePhrase("c");
  await settle();
  p.fails.rows = "lost";
  p.putBack("c", 1);
  await settle();
  assert.deepEqual(account.list, ["a", "c", "b"]);
  account.list = ["a", "b"]; // and deleted there
  delete p.fails.rows;
  p.events.dispatchEvent(new Event("online"));
  await settle();
  assert.deepEqual(account.list, ["a", "b"]);
  p.historySync.stop();
});

test("entered in the calculator again as soon as it was out, it stays in", async () => {
  const account = accountWith("a", "b", "c");
  const p = page(account);
  p.historySync.start("me");
  await settle();
  p.hold.rows = 60;
  p.calc.removePhrase("b");
  await until(80);
  assert.deepEqual(account.list, ["a", "c"]);
  account.list = ["a", "c", "b"]; // before the page has read the list again
  await until(250);
  assert.deepEqual(account.list, ["a", "c", "b"]);
  assert.deepEqual(p.shown(), ["a", "c", "b"]);
  p.historySync.stop();
});

test("a page on show reads the list again when another tab has saved, a hidden one waits until it is looked at", async () => {
  const account = accountWith("a");
  const p = page(account);
  const mark = "cyphers.history.saved.v1";
  const told = () => p.events.dispatchEvent(Object.assign(new Event("storage"), { key: mark }));
  p.historySync.start("me");
  await settle();
  account.list = ["a", "b"];
  told();
  await settle();
  assert.deepEqual(p.shown(), ["a", "b"]);
  assert.equal(p.store.get(mark), undefined, "a look is nothing to tell of");
  document.hidden = true;
  account.list = ["a", "b", "c"];
  told();
  await settle();
  assert.deepEqual(p.shown(), ["a", "b"]);
  p.calc.removePhrase("b");
  await settle();
  assert.match(p.store.get(mark), /^0\.\d+/, "a press is, but not of what it was");
  p.historySync.stop();
});

test("looked at again while the list is being read, the page reads it once more", async () => {
  const account = accountWith("a");
  const p = page(account);
  p.historySync.start("me");
  await settle();
  p.wait.rows = 60;
  p.historySync.back();
  await until(20);
  account.list = ["a", "b"]; // that answer is from before this
  p.historySync.back();
  await until(250);
  assert.deepEqual(p.shown(), ["a", "b"]);
  p.historySync.stop();
});

// ---- the page is left

test("two Take outs one after the other on a slow line, and the page left at once: both go", async () => {
  const account = accountWith("a", "b", "c", "d");
  const p = page(account);
  p.historySync.start("me");
  await settle();
  p.hold.remove = 150; // on its way there
  p.calc.removePhrase("a");
  await until(80);
  p.calc.removePhrase("b");
  p.historySync.leave();
  p.historySync.stop(); // nothing of the page runs any more
  await until(200);
  assert.deepEqual(account.list, ["c", "d"]);
});

test("Undo, and the page left at once: the phrase is back, however far the Take out had got", async () => {
  for (const [remove, rows] of [[0, 0], [0, 100], [60, 0]]) { // all done; the list not read again yet; still on its way there
    const account = accountWith("a", "b", "c", "d");
    const p = page(account);
    p.historySync.start("me");
    await settle();
    p.hold.remove = p.hold.put = remove;
    p.hold.rows = rows;
    p.calc.removePhrase("b");
    await until(75);
    p.putBack("b", 1);
    p.calc.removePhrase("d");
    p.historySync.leave();
    p.historySync.stop();
    await until(150);
    assert.deepEqual(account.list, ["a", "b", "c"]);
  }
});

test("Undo of one that the calculator had entered anew, and the page left at once: the phrase is back", async () => {
  const account = accountWith("a", "b", "c");
  const p = page(account);
  p.historySync.start("me");
  await settle();
  account.list = ["a", "c"];
  account.list = ["a", "b", "c"]; // in a new row, which the page finds only on its second try
  p.hold.rows = 100;
  p.calc.removePhrase("b");
  await until(200);
  assert.deepEqual(account.list, ["a", "c"]);
  p.putBack("b", 1);
  p.historySync.leave();
  p.historySync.stop();
  await until(150);
  assert.deepEqual(account.list, ["a", "b", "c"]);
});

test("hidden for a moment while the list is being read: what was sent then is still there on the page", async () => {
  const account = accountWith("a", "b", "c");
  const p = page(account);
  p.historySync.start("me");
  await settle();
  p.calc.removePhrase("b");
  await settle();
  p.wait.rows = 80;
  p.historySync.back();
  await until(20);
  p.putBack("b", 1);
  p.historySync.leave();
  await until(300);
  assert.deepEqual([account.list, p.shown()], [["a", "b", "c"], ["a", "b", "c"]]);
  p.historySync.stop();
});

test("Undo, hidden for a moment on a slow line, and taken out again: it is out", async () => {
  const account = accountWith("a", "b", "c");
  const p = page(account);
  p.historySync.start("me");
  await settle();
  p.calc.removePhrase("b");
  await settle();
  p.hold.put = 300; // on its way there
  p.putBack("b", 1);
  p.historySync.leave();
  p.hold.put = 0; // and whatever comes after it is faster
  p.historySync.back();
  p.calc.removePhrase("b");
  await until(600);
  assert.deepEqual([account.list, p.shown()], [["a", "c"], ["a", "c"]]);
  p.historySync.stop();
});

test("left with nothing pressed, or kept by hand: nothing is sent", async () => {
  const p = page(accountWith("a", "b"));
  p.historySync.start("me");
  await settle();
  p.historySync.leave();
  p.historySync.setAuto(false);
  p.calc.removePhrase("b");
  p.historySync.leave();
  await settle();
  assert.deepEqual(p.writes(), []);
  p.historySync.stop();
});

test("the page is there again after it was left: what was entered anew meanwhile stays", async () => {
  const account = accountWith("a", "b");
  const p = page(account);
  p.historySync.start("me");
  await settle();
  p.calc.removePhrase("b");
  p.historySync.leave();
  await new Promise(setImmediate); // its answer came just before the browser put the page aside
  assert.deepEqual(account.list, ["a"]);
  account.list = ["a", "b"];
  p.historySync.back();
  await settle();
  assert.deepEqual(account.list, ["a", "b"]);
  assert.deepEqual(p.shown(), ["a", "b"]);
  p.historySync.stop();
});

test("left open while one member logs out and another logs in, it does not show the first one's list", async () => {
  const account = accountWith("a", "b");
  const p = page(account);
  p.historySync.start("one");
  await settle();
  p.historySync.stop();
  account.list = ["x"];
  p.wait.rows = 40;
  p.historySync.start("two");
  assert.deepEqual(p.shown(), []);
  await settle();
  assert.deepEqual(p.shown(), ["x"]);
  assert.deepEqual(p.writes(), []);
  p.historySync.stop();
});

test("a small change to the history outlives the page, and nothing else does", async (t) => {
  let options;
  load("src/lib/supabase/client.ts", (name) => (name === "@supabase/ssr" ? { createBrowserClient: (...all) => (options = all[2]) } : { cookieOptions: {}, env: {}, databaseReady: true, databaseFetch: (...all) => fetch(...all) })).supabaseBrowser();
  const sent = [];
  t.mock.method(globalThis, "fetch", async (_, how) => void sent.push(how?.keepalive === true));
  const history = "https://db.test/rest/v1/history_entries";
  await options.global.fetch(history + "?id=in.(1)", { method: "DELETE" });
  await options.global.fetch(history + "?on_conflict=user_id,phrase", { method: "POST", body: "[]" });
  await options.global.fetch(history + "?on_conflict=user_id,phrase", { method: "POST", body: "x".repeat(20_000) }); // the browser takes 64 KB of them
  await options.global.fetch(history + "?select=id", { method: "GET" });
  await options.global.fetch(history + "?select=id");
  await options.global.fetch("https://db.test/rest/v1/profiles", { method: "PATCH", body: "{}" });
  assert.deepEqual(sent, [true, true, false, false, false, false]);
});

test("Undo after a save whose answer got lost puts the phrase back", async () => {
  const account = accountWith("a", "b", "c");
  const p = page(account);
  p.historySync.start("me");
  await settle();
  p.fails.remove = "answer"; // it went through, and the page never hears of it
  p.calc.removePhrase("b");
  await settle();
  assert.deepEqual(account.list, ["a", "c"]);
  delete p.fails.remove;
  p.putBack("b", 1);
  await settle();
  assert.deepEqual(account.list, ["a", "b", "c"]);
  assert.deepEqual(p.shown(), ["a", "b", "c"]);
  p.historySync.stop();
});

test("Take out whose answer got lost, Undo, and closed at once: the phrase is there", async () => {
  const account = accountWith("a", "b", "c");
  const p = page(account);
  p.historySync.start("me");
  await settle();
  p.fails.remove = "answer";
  p.calc.removePhrase("b");
  await settle();
  p.hold.rows = 300;
  p.putBack("b", 1);
  await settle(); // it asks what the account has
  p.historySync.leave();
  p.historySync.stop(); // the page is gone
  await until(400);
  assert.deepEqual(account.list, ["a", "b", "c"]);
});

test("savedHistory reads until every row is here, whatever changes between two answers, and names no phrase in an address", async () => {
  const source = readFileSync("src/lib/community/api.ts", "utf8");
  const from = source.indexOf("export const savedHistory = {");
  const code = ts.transpileModule(source.slice(from, source.indexOf("\n};", from) + 3), { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS } }).outputText;
  const all = Array.from({ length: 2300 }, (_, i) => ({ id: String((i * 7919) % 2300).padStart(4, "0"), phrase: `phrase ${i}`, position: i, created_at: "2026-12-01T00:00:00+00:00" }));
  Object.assign(all[41], { position: 40, created_at: "2026-12-02T00:00:00+00:00" }); // put back later at the place of the one before it
  Object.assign(all[42], { position: 43, created_at: "2026-12-02T00:00:00+00:00" });
  let table = all;
  let answers = 0;
  const inAddress = [];
  const inBody = [];
  const rowsAsked = (after = "", most = 0) => ({
    gt: (column, value) => (assert.equal(column, "id"), rowsAsked(value, most)),
    order: (column) => (assert.equal(column, "id"), rowsAsked(after, most)),
    limit: (n) => rowsAsked(after, n),
    range: (a, b) => ({ then: (done) => done({ data: [...table].sort((x, y) => x.position - y.position).slice(a, Math.min(b + 1, a + 1000)), count: table.length, error: null }) }),
    then(done) {
      const rest = table.filter((r) => r.id > after).sort((a, b) => (a.id < b.id ? -1 : 1));
      if (++answers === 1) table = table.filter((r) => r.position >= 30); // on a phone, before the next one is asked for
      done({ data: rest.slice(0, Math.min(most, 1000)), count: rest.length, error: null });
    },
  });
  const query = {
    select: () => rowsAsked(),
    delete: () => ({ in: (column, ids) => ({ select: async () => (inAddress.push([column, ids.length]), { data: ids.slice(1).map((id) => ({ id })), error: null }) }) }),
    upsert: async (rows, how) => (inBody.push(rows, how), { error: null }),
  };
  const api = {};
  new Function("exports", "supabaseBrowser", "friendly", "rpc", code)(api, () => ({ from: () => query }), (m) => m, null);
  const rows = await api.savedHistory.rows();
  const order = all.map((r) => r.phrase);
  order.splice(40, 2, "phrase 41", "phrase 40");
  assert.deepEqual(rows.filter((r) => r.position >= 30).map((r) => r.phrase), order.slice(30));
  assert.equal(answers, 3);
  const ids = rows.slice(0, 250).map((r) => r.id);
  assert.deepEqual(await api.savedHistory.remove(ids), ids.filter((_, i) => i % 100 > 0), "the ones that were there");
  assert.deepEqual(inAddress, [["id", 100], ["id", 100], ["id", 50]]);
  await api.savedHistory.put("me", [{ phrase: "back", position: 4 }]);
  assert.deepEqual(inBody, [[{ user_id: "me", phrase: "back", position: 4 }], { onConflict: "user_id,phrase", ignoreDuplicates: true }]);
});
