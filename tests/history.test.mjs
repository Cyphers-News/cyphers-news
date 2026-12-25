import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";

const source = readFileSync("public/auth/history-sync.js", "utf8");
const clear = readFileSync("public/calc/calc.js", "utf8").match(/function clearHistoryTable\([^]*?\n}/)[0];

/** `saved` is what each account holds; the API hands out no more than 1,000 rows at a time. */
function fixture(storage = new Map(), saved = { member: ["old"] }) {
  const writes = [];
  const query = {
    select: () => query,
    order: () => query,
    range: async (from, to) => {
      const all = (saved[context.authUser.id] ?? []).map((phrase, position) => ({ phrase, position }));
      return { data: all.slice(from, Math.min(to + 1, from + 1000)), count: all.length };
    },
  };
  const client = {
    from: () => query,
    rpc: async (_, { phrases }) => {
      writes.push([...phrases]);
      return {};
    },
  };
  const context = vm.createContext({
    localStorage: { getItem: (key) => storage.get(key) ?? null, setItem: (key, value) => storage.set(key, value) },
    document: { getElementById: () => null },
    $: () => ({ ready() {} }),
    setTimeout() {},
    authUser: { id: "member" },
    getAuthClient: () => client,
    sHistory: [],
    userHistory: [],
  });
  vm.runInContext(source + "\n" + clear, context);
  context.histSyncEnabled = true;
  return { context, writes };
}

/** The calculator's own functions for taking phrases out of its table, and these. */
function calcFunctions(c, ...more) {
  const js = readFileSync("public/calc/calc.js", "utf8");
  for (const name of ["historyUniquePhrases", "historyWithoutPhrases", "historyRemovePhrases", ...more]) {
    const start = js.indexOf("function " + name + "(");
    vm.runInContext(js.slice(start, js.indexOf("\n}", start) + 2), c);
  }
  c.histSelectionReset = () => {};
  c.updateTables = () => {};
}

test("confirmed clear flushes visible and filtered rows immediately", async () => {
  const { context: c, writes } = fixture();
  await c.histSyncLoad();
  c.userHistory = ["old", "filtered"];
  c.clearHistoryTable();
  assert.deepEqual(writes, [[]]);
  assert.equal(c.userHistory.length, 0);
});

test("late restore respects clear and keeps subsequent entries", async () => {
  const { context: c, writes } = fixture();
  const loading = c.histSyncLoad();
  c.clearHistoryTable();
  c.sHistory.push("new");
  await loading;
  assert.deepEqual([...c.sHistory], ["new"]);
  assert.deepEqual(writes, [["new"]]);
});

test("ordinary sign-in still preserves new work", async () => {
  const { context: c, writes } = fixture();
  c.sHistory.push("new");
  await c.histSyncLoad();
  assert.deepEqual(writes, [["old", "new"]]);
});

test("reloading before a clear is acknowledged suppresses stale rows and retries", async () => {
  const store = new Map();
  const { context: c } = fixture(store);
  await c.histSyncLoad();
  let finish;
  c.getAuthClient().rpc = () => new Promise((resolve) => (finish = resolve));
  c.clearHistoryTable();
  const key = c.histClearKey("member");
  assert.match(store.get(key), /^!/);
  const next = fixture(store);
  await next.context.histSyncLoad();
  assert.deepEqual([...next.context.sHistory], []);
  assert.deepEqual(next.writes, [[]]);
  assert.doesNotMatch(store.get(key), /^!/);
  finish({});
});

test("a second open tab cannot send its old rows after a clear", async () => {
  const store = new Map();
  const { context: c } = fixture(store);
  const second = fixture(store);
  await Promise.all([c.histSyncLoad(), second.context.histSyncLoad()]);
  c.clearHistoryTable();
  await new Promise(setImmediate);
  const other = second.context;
  other.sHistory.push("stale edit");
  await other.histSyncSave();
  assert.equal(other.sHistory.length, 0);
  assert.deepEqual(second.writes, []);
  other.sHistory.push("after clear");
  await other.histSyncSave();
  assert.deepEqual(second.writes, [["after clear"]]);
});
test("a pending clear is private to its account", async () => {
  const { context: c } = fixture();
  c.histWriteMarker("someoneElse", "!pending");
  await c.histSyncLoad();
  assert.deepEqual([...c.sHistory], ["old"]);
});
test("a clear follows an already running save", async () => {
  const { context: c, writes } = fixture();
  await c.histSyncLoad();
  const client = c.getAuthClient();
  const normal = client.rpc;
  let finish;
  client.rpc = () => new Promise((resolve) => (finish = resolve));
  c.sHistory.push("first edit");
  const saving = c.histSyncSave();
  client.rpc = normal;
  c.clearHistoryTable();
  finish({});
  await saving;
  assert.deepEqual(writes, [[]]);
});

test("ordinary typing skips history scans and Delete removes filtered duplicates with one redraw", async () => {
  const { context: c, writes } = fixture();
  await c.histSyncLoad();
  calcFunctions(c, "phraseBoxKeypress");
  const box = { value: "old" };
  let reads = 0,
    draws = 0;
  c.document.getElementById = (k) => (k === "phraseBox" ? box : null);
  c.sVal = () => {
    reads++;
    return box.value;
  };
  c.histSelectionReset = () => {};
  c.updateTables = () => draws++;
  c.userHistory = ["old", "hidden", "old"];
  c.phraseBoxKeypress(65);
  assert.equal(reads, 0);
  c.phraseBoxKeypress(46);
  assert.equal(box.value, "");
  assert.equal(draws, 1);
  assert.deepEqual(writes, [["hidden"]]);
});

test("one phrase entered and deleted before the saved ones are there does not clear them", async () => {
  const { context: c, writes } = fixture();
  calcFunctions(c);
  const loading = c.histSyncLoad(); // a slow phone
  c.sHistory.push("a typo");
  c.historyRemovePhrases(["a typo"], true);
  await loading;
  assert.deepEqual([...c.sHistory], ["old"]);
  assert.deepEqual(writes, []);
  c.historyRemovePhrases(["old"], true); // the only one of a table that has loaded: that is the history cleared
  await settled();
  assert.deepEqual(writes, [[]]);
});

test("a phrase whose save got no answer, and which is deleted then, does not stay in the account", async () => {
  const { context: c, writes } = fixture();
  calcFunctions(c);
  await c.histSyncLoad();
  const client = c.getAuthClient();
  const { rpc } = client;
  c.console = { warn() {} };
  client.rpc = async (...asked) => {
    await rpc(...asked); // it got there
    throw new Error("Failed to fetch");
  };
  c.sHistory.push("new");
  await c.histSyncSave();
  client.rpc = rpc;
  c.historyRemovePhrases(["new"], true); // the table is as it was when last in step
  await settled();
  assert.deepEqual(writes, [["old", "new"], ["old"]]);
});

test("more than 1,000 saved phrases all come back, and none is written away with the next one", async () => {
  const many = Array.from({ length: 2300 }, (_, i) => `phrase ${i}`).slice(0, 1500);
  const { context: c, writes } = fixture(new Map(), { member: many });
  await c.histSyncLoad();
  assert.deepEqual([...c.sHistory], many);
  assert.deepEqual(writes, []);
  c.sHistory.push("one more");
  await c.histSyncSave();
  assert.deepEqual(writes, [[...many, "one more"]]);
});

test("a list that changes while it is being read is read from the start", async () => {
  const saved = { member: Array.from({ length: 1200 }, (_, i) => `phrase ${i}`) };
  const { context: c } = fixture(new Map(), saved);
  const query = c.getAuthClient().from();
  const { range } = query;
  let asked = 0;
  query.range = async (from, to) => {
    if (++asked === 2) saved.member = saved.member.slice(1); // taken out on a phone between the two answers
    return range(from, to);
  };
  await c.histSyncLoad();
  assert.deepEqual([...c.sHistory], saved.member);
  assert.equal(asked, 4);
});

test("on a shared computer the next member starts from their own phrases, and the last one's stay where they are", async () => {
  const { context: c, writes } = fixture(new Map(), { member: ["old"], other: ["mine", "too"] });
  await c.histSyncLoad();
  c.authUser = { id: "other" }; // logged out and in again in another tab, with this calculator left open
  c.sHistory.push("typed before this tab heard of it");
  await c.histSyncSave();
  assert.deepEqual(writes, [], "a table is only ever saved to the account it came from");
  await c.histSyncLoad();
  assert.deepEqual([...c.sHistory], ["mine", "too"]);
  assert.deepEqual(writes, []);
  c.sHistory.push("new");
  await c.histSyncSave();
  assert.deepEqual(writes, [["mine", "too", "new"]]);
});

/** The calculator with these phrases in its table and in the account. */
async function table(...phrases) {
  const { context: c, writes } = fixture();
  await c.histSyncLoad();
  calcFunctions(c, "historyTakeOut");
  c.sHistory = [...phrases];
  await c.histSyncSave();
  writes.length = 0;
  /** Whether the calculator thinks it has something to save. */
  const unsaved = () => c.histHash(c.histSyncSnapshot()) !== c.histSyncLastHash;
  return { c, writes, unsaved };
}
const settled = () => new Promise(setImmediate);

test("a phrase taken out in Saved over the calculator leaves its table, and Undo puts it back where it was", async () => {
  const { c, writes, unsaved } = await table("one", "two", "three");
  const putBack = c.historyTakeOut("two");
  await settled();
  assert.deepEqual([...c.sHistory], ["one", "three"]);
  putBack();
  await settled();
  assert.deepEqual([...c.sHistory], ["one", "two", "three"]);
  putBack();
  assert.equal(c.sHistory.length, 3, "a second press puts nothing in twice");
  assert.deepEqual(writes, [], "Saved tells the account: this table may be older than it");
  assert.equal(unsaved(), false, "and it is not written later for it either");
});

test("what was entered here and not saved yet is still saved", async () => {
  const { c, writes, unsaved } = await table("one", "two");
  c.sHistory.push("three");
  const putBack = c.historyTakeOut("two");
  assert.equal(unsaved(), true);
  c.sHistory.push("four");
  putBack();
  assert.equal(unsaved(), true);
  await c.histSyncSave();
  assert.deepEqual(writes, [["one", "two", "three", "four"]]);
});

test("the only phrase of the table taken out in Saved is no history cleared", async () => {
  const store = new Map();
  const { context: c, writes } = fixture(store);
  await c.histSyncLoad();
  calcFunctions(c, "historyTakeOut");
  c.historyTakeOut("old");
  await settled();
  assert.deepEqual([[...c.sHistory], writes, store.size], [[], [], 0]);
});

test("under a match filter it leaves the whole list as well, and comes back to both", async () => {
  const { c, writes } = await table("one", "three");
  c.userHistory = ["one", "two", "three", "four"];
  const putBack = c.historyTakeOut("three");
  await settled();
  assert.deepEqual([[...c.sHistory], [...c.userHistory]], [["one"], ["one", "two", "four"]]);
  putBack();
  await c.histSyncSave();
  assert.deepEqual([[...c.sHistory], [...c.userHistory]], [["one", "three"], ["one", "two", "three", "four"]]);
  assert.deepEqual(writes, [["one", "two", "three", "four"]]);
});

test("a filter turned on or off before Undo does not misplace it", async () => {
  const off = await table("one", "two", "three");
  const back = off.c.historyTakeOut("two");
  off.c.userHistory = ["one", "three"];
  off.c.sHistory = ["three"]; // only what matches
  back();
  assert.deepEqual([[...off.c.sHistory], [...off.c.userHistory]], [["three"], ["one", "two", "three"]]);

  const on = await table("three");
  on.c.userHistory = ["one", "two", "three"];
  const again = on.c.historyTakeOut("three");
  on.c.sHistory = [...on.c.userHistory];
  on.c.userHistory = [];
  again();
  assert.deepEqual([[...on.c.sHistory], [...on.c.userHistory]], [["one", "two", "three"], []]);
});

test("one the calculator does not have gives nothing to put back", async () => {
  const { c, writes } = await table("one");
  assert.equal(c.historyTakeOut("two"), null);
  assert.deepEqual(writes, []);
});
