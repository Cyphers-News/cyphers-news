import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";

const source = readFileSync("public/auth/history-sync.js", "utf8");
const clear = readFileSync("public/calc/calc.js", "utf8").match(/function clearHistoryTable\([^]*?\n}/)[0];

function fixture(storage = new Map()) {
  const writes = [];
  const client = {
    from: () => ({
      select: () => ({ order: async () => ({ data: [{ phrase: "old" }] }) }),
    }),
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
  const js = readFileSync("public/calc/calc.js", "utf8");
  for (const name of ["historyUniquePhrases", "historyWithoutPhrases", "historyRemovePhrases", "phraseBoxKeypress"]) {
    const start = js.indexOf("function " + name + "(");
    vm.runInContext(js.slice(start, js.indexOf("\n}", start) + 2), c);
  }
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
