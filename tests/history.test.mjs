import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";

/*
 * The calculator's History Table and the account. The same history can be
 * open on a phone and on a computer, or here and in Saved in another tab, so
 * a table can be older than the account at any moment. The tests ask what the
 * account holds in the end, and what the tables show.
 */
const functions = (path, ...names) => {
  const js = readFileSync(path, "utf8");
  return names
    .map((name) => {
      const start = js.search(new RegExp(`(async )?function ${name}\\(`));
      assert.ok(start >= 0, name);
      return js.slice(start, js.indexOf("\n}", start) + 2);
    })
    .join("\n");
};
const calculatorScripts = [
  readFileSync("public/auth/history-sync.js", "utf8"),
  functions("public/calc/calc.js", "clearHistoryTable", "enterPhraseAsWords", "phraseBoxKeypress", "addPhraseToHistory", "addPhraseToHistoryUnshift", "historyUniquePhrases", "historyWithoutPhrases", "historyUnfiltered", "historyRemovePhrases", "historyTakeOut", "histSelectionToolbarHtml"),
  functions("public/calc/highlighter.js", "removeZeroHlt", "removeNotMatchingPhrases", "removeActiveFilter"),
].map((code) => new vm.Script(code));

const settled = () => new Promise(setImmediate);
const numbered = (n) => Array.from({ length: n }, (_, i) => `phrase ${i}`);
const byPlace = (a, b) => a.position - b.position || (a.created_at < b.created_at) - (a.created_at > b.created_at) || (a.id < b.id ? -1 : 1);

/**
 * Every account's saved phrases behind the API, on a clock of their own: a
 * row for each, no more than 1,000 rows an answer, and no room for "heavy".
 * `saved` is what the accounts hold at the start.
 */
function server(saved = { member: ["old"] }, most = 1000) {
  let made = 0;
  let rows = [];
  const stamp = () => new Date(++api.time).toISOString().replace("Z", "+00:00");
  const row = (user_id, phrase, position, at) => ({ id: String((++made * 48271) % 65521).padStart(5, "0"), user_id, phrase, position, created_at: at, updated_at: at });
  const refused = (phrase) => phrase.trim() === "" || [...phrase].length > 2000 || /[\ud800-\udfff]/u.test(phrase);

  const failed = { data: null, count: null, error: { message: "Failed to fetch" } };
  const stopped = (signal) => new Promise((done) => signal?.addEventListener("abort", () => done(failed)));

  async function answer(q, uid) {
    api.asked.push(q.kind);
    const trouble = api.trouble[q.kind];
    if (trouble === "lost") return failed;
    if (trouble instanceof Promise) await trouble;
    if (q.signal?.aborted && !api.tooLate) return failed;
    if (q.ids?.includes(undefined)) return { ...failed, error: { message: "invalid input syntax for type uuid" } };
    const found = rows.filter((r) => r.user_id === uid && q.where.every((is) => is(r)));
    let data = found;
    if (q.kind === "clear" || q.kind === "remove") rows = rows.filter((r) => !found.includes(r));
    else if (q.kind === "put") {
      if (q.put.some((r) => refused(r.phrase))) return { ...failed, error: { message: "violates check constraint" } };
      if (q.put.some((r) => r.phrase === "heavy")) return { ...failed, error: { message: "index row size exceeds maximum", code: "54000" } };
      const at = stamp();
      data = q.put.map(({ phrase, position }) => {
        const there = rows.find((r) => r.user_id === uid && r.phrase === phrase);
        if (there) return Object.assign(there, { position, updated_at: at });
        rows.push(row(uid, phrase, position, at));
        return rows.at(-1);
      });
      api.puts.push(Array.from(q.put, (r) => r.phrase));
    } else {
      const [column, up] = q.order;
      data = [...found].sort((a, b) => (a[column] < b[column] ? -1 : 1) * (up ? 1 : -1)).slice(0, Math.min(q.most, most));
      if (q.kind === "look") api.looked.push(q.most);
    }
    const out = { data: data.map((r) => ({ ...r })), count: found.length, error: null };
    api.answered?.(q.kind);
    await trouble?.late;
    return trouble === "answer" || trouble?.lost ? failed : out;
  }

  const api = {
    time: Date.parse("2026-12-25T12:00:00Z"),
    /** Every request, in the order they left: look, read, put, remove or clear. */
    asked: [],
    /** The phrases of every put, how many rows each look was about, and whether the library may ask that again and again. */
    puts: [],
    looked: [],
    retried: [],
    /** Whether one that is stopped on the way there gets there all the same. */
    tooLate: false,
    /** What goes wrong with requests of a kind: "lost" on the way there, only the "answer" lost, a promise they wait for on the way there (`lost`: and then the answer is), or { late: one } for the way back. */
    trouble: {},
    list: (uid = "member") => rows.filter((r) => r.user_id === uid).sort(byPlace).map((r) => r.phrase),
    /** Pressed in Saved, in another tab or on another device. */
    takeOut: (phrase) => void (rows = rows.filter((r) => r.phrase !== phrase)),
    putBack: (phrase, position) => void rows.push(row("member", phrase, position, stamp())),
    client: (who) => ({
      from() {
        const q = { where: [], most };
        const where = (is) => (q.where.push(is), ask);
        const ask = {
          select: (columns) => ((q.kind ??= columns === "updated_at" ? "look" : "read"), ask),
          delete: () => ((q.kind = "clear"), ask),
          in: (column, list) => (Object.assign(q, { kind: "remove", ids: [...list] }), where((r) => list.includes(r[column]))),
          upsert: (put) => (Object.assign(q, { kind: "put", put }), ask),
          eq: (column, value) => where((r) => r[column] === value),
          gt: (column, value) => where((r) => r[column] > value),
          lte: (column, value) => where((r) => Date.parse(r[column]) <= Date.parse(value)),
          order: (column, { ascending }) => ((q.order = [column, ascending]), ask),
          limit: (n) => ((q.most = n), ask),
          range: (_, to) => ((q.most = to + 1), ask),
          retry: (on) => (api.retried.push(on), ask),
          abortSignal: (signal) => ((q.signal = signal), ask),
          // stopped, it has its answer at once, whatever becomes of it on the way
          then: (done, failed) => Promise.race([answer(q, who()), stopped(q.signal)]).then(done, failed),
        };
        return ask;
      },
    }),
  };
  for (const [uid, phrases] of Object.entries(saved)) phrases.forEach((phrase, position) => rows.push(row(uid, phrase, position, stamp())));
  return api;
}

/** A calculator in front of those accounts. Two with the same `store` are tabs of one browser, any others are on two devices. */
function calculator(api, { store = new Map(), behind = 0 } = {}) {
  const tabs = (store.tabs ??= []);
  const tell = (key) => tabs.forEach((tab) => tab !== c && tab.window.dispatchEvent(Object.assign(new Event("storage"), { key })));
  class Clock extends Date {
    constructor(...at) {
      super(...(at.length ? at : [Clock.now()]));
    }
    static now() {
      return api.time - behind;
    }
  }
  const client = api.client(() => c.authUser?.id);
  const c = vm.createContext({
    AbortController,
    Date: Clock,
    localStorage: { getItem: (key) => store.get(key) ?? null, setItem: (key, value) => (store.set(key, value), tell(key)) },
    window: new EventTarget(),
    document: Object.assign(new EventTarget(), { hidden: false, getElementById: (id) => (id === "highlightBox" ? { value: "1" } : null), querySelector: () => null }),
    console: { warn() {} },
    $: () => ({ ready: (wire) => (c.wire = wire), html() {}, val() {}, addClass() {} }),
    setTimeout() {},
    setInterval() {},
    authUser: { id: "member" },
    getAuthClient: () => client,
    sHistory: [],
    userHistory: [],
    prevPhrID: -1,
    optNewPhrasesGoFirst: false,
    histSelectionReset() {},
    updateTables() {},
    updateHistoryTable() {},
    // a match filter for 1 leaves the phrases of one letter
    cipherList: [{ enabled: true }],
    gemForMatching: (_, phrase) => phrase.length,
    userOpenCiphers: [],
    optFiltCrossCipherMatch: false,
    optFiltSameCipherMatch: false,
    updateEnabledCipherTable() {},
    autoHistoryTableLayout() {},
  });
  for (const script of calculatorScripts) script.runInContext(c);
  c.histSyncEnabled = true;
  tabs.push(c);
  return c;
}
/** One that has loaded. */
async function opened(api, how) {
  const c = calculator(api, how);
  await c.histSyncLoad();
  await settled();
  api.asked.length = 0;
  return c;
}
/** One that has loaded by itself, and hears what its page is told: hidden, left, looked at again. */
async function openPage(api, how) {
  const c = calculator(api, how);
  c.onAuthReady = (then) => then(c.authUser);
  c.getAuthClient().auth = { onAuthStateChange() {} };
  c.wire();
  await settled();
  api.asked.length = 0;
  return c;
}
/** Nothing asks for that calculator any more: its page is gone. */
const gone = (c) => void (c.histSyncRound = () => new Promise(() => {}));
/** A promise that a request waits for, and what lets it go on. */
const held = () => {
  let go;
  const until = new Promise((done) => (go = done));
  return { until, go: () => (go(), settled()) };
};
const table = (c) => [...c.histSyncSnapshot()];
const enter = (c, phrase) => (c.optNewPhrasesGoFirst ? c.addPhraseToHistoryUnshift(phrase, true) : c.addPhraseToHistory(phrase, true));

/** The watcher saves once nothing has changed in the table for a moment. */
async function quiet(api, c) {
  c.histSyncTick();
  api.time += 1200;
  c.histSyncTick();
  await settled();
}
/** The window is looked at again. */
async function lookedAt(api, c) {
  api.time += 2000;
  c.histSyncBack();
  await settled();
}

test("open on a phone and on a computer, both keep what is entered on either", async () => {
  const api = server({ member: ["a", "b"] });
  const phone = await opened(api);
  const computer = await opened(api);
  enter(phone, "on both");
  enter(phone, "from the phone");
  await quiet(api, phone);
  enter(computer, "from the computer");
  enter(computer, "on both");
  await quiet(api, computer);
  assert.deepEqual(api.list(), ["a", "b", "on both", "from the phone", "from the computer"]);
  assert.deepEqual(table(computer), api.list(), "the computer has the phone's one now");
  await lookedAt(api, phone);
  assert.deepEqual(table(phone), api.list(), "and the phone the computer's, as soon as it is looked at");
  assert.deepEqual(api.puts, [["on both", "from the phone"], ["on both", "from the computer"]], "no other row is written");
});

test("a phrase taken out elsewhere does not come back with the next one entered here", async () => {
  const api = server({ member: ["a", "b", "c"] });
  const c = await opened(api);
  api.takeOut("b");
  enter(c, "d");
  await quiet(api, c);
  assert.deepEqual(api.list(), ["a", "c", "d"]);
  assert.deepEqual(table(c), ["a", "c", "d"]);
});

test("a phrase moved, or entered once more, goes to its new place, and the ones entered elsewhere keep theirs", async () => {
  const api = server({ member: ["a", "b", "c", "d"] });
  const computer = await opened(api);
  const phone = await opened(api);
  phone.sHistory.unshift(phone.sHistory.pop()); // dragged to the front
  await quiet(api, phone);
  enter(computer, "e");
  enter(computer, "b"); // there already: it goes to the end
  await quiet(api, computer);
  await lookedAt(api, phone);
  assert.deepEqual(api.list(), ["d", "a", "c", "e", "b"]);
  assert.deepEqual([table(phone), table(computer)], [api.list(), api.list()]);
});

test("one taken out on the phone stays out when those beside it are entered again or moved here", async () => {
  const changes = [
    [["a", "b"], "b", (c) => enter(c, "a"), ["a"]],
    [["a", "b", "c", "d"], "a", (c) => ["b", "c"].forEach((p) => enter(c, p)), ["d", "b", "c"]],
    [["a", "b", "c", "d"], "c", (c) => (c.sHistory = ["a", "b", "d", "c"]), ["a", "b", "d"]],
    [["a", "b", "c", "d"], "c", (c) => (c.sHistory = ["a", "c", "b", "d"]), ["a", "b", "d"]],
  ];
  for (const [saved, out, change, left] of changes) {
    const api = server({ member: saved });
    const c = await opened(api);
    api.takeOut(out);
    change(c);
    await quiet(api, c);
    assert.deepEqual([api.list(), table(c)], [left, left]);
  }
});

test("entered again here, a phrase goes behind what the phone has entered meanwhile, also if it was the last one", async () => {
  for (const [phrase, other] of [["a", "b"], ["b", "a"]]) {
    const api = server({ member: ["a", "b"] });
    const c = await opened(api);
    api.putBack("from the phone", 2);
    enter(c, phrase);
    await quiet(api, c);
    assert.deepEqual([api.list(), table(c)], [[other, "from the phone", phrase], [other, "from the phone", phrase]]);
  }
});

test("moving a phrase brings none back that the phone takes out in that moment", async () => {
  for (const trouble of ["on the way", "answer"]) {
    const api = server({ member: ["a", "b", "c", "d"] });
    const c = await opened(api);
    const put = held();
    c.sHistory = ["b", "c", "a", "d"]; // there is no place between those two, so that the last one moves on as well
    api.trouble.put = trouble === "answer" ? trouble : put.until;
    await quiet(api, c);
    api.takeOut("a");
    api.takeOut("d");
    await put.go();
    api.trouble = {};
    api.time += 5000;
    await quiet(api, c);
    assert.deepEqual([api.list(), table(c)], [["b", "c"], ["b", "c"]], trouble);
    api.asked.length = 0;
    await quiet(api, c);
    assert.deepEqual(api.asked, [], "and that is settled");
  }
});

test("entered again here, a phrase stays even if the phone takes it out in that moment", async () => {
  const api = server({ member: ["a", "b"] });
  const c = await opened(api);
  const [put, answer] = [held(), held()];
  api.trouble.put = put.until;
  enter(c, "a");
  await quiet(api, c);
  api.takeOut("a");
  await put.go();
  await quiet(api, c);
  assert.deepEqual([api.list(), table(c)], [["b", "a"], ["b", "a"]]);
  api.trouble.put = { late: answer.until };
  enter(c, "new");
  await quiet(api, c);
  api.takeOut("new");
  enter(c, "new"); // before it is told that the first one got there
  await answer.go();
  await quiet(api, c);
  assert.deepEqual([api.list(), table(c)], [["b", "a", "new"], ["b", "a", "new"]]);
});

test("moved here, and moved back on the phone later: the phone has the last word", async () => {
  const api = server({ member: ["a", "b", "c"] });
  const [c, phone] = [await opened(api), await opened(api)];
  c.sHistory = ["b", "c", "a"];
  await quiet(api, c);
  await lookedAt(api, phone);
  phone.sHistory = ["a", "b", "c"];
  await quiet(api, phone);
  await lookedAt(api, c);
  assert.deepEqual([api.list(), table(c)], [["a", "b", "c"], ["a", "b", "c"]]);
});

test("a phrase the phone took out, and entered here again with Enter as words: it stays", async () => {
  const api = server({ member: ["one", "two"] });
  const c = await opened(api);
  Object.assign(c, { sVal: () => "one two three", optPhraseLimit: 1 });
  api.takeOut("two");
  c.enterPhraseAsWords();
  await quiet(api, c);
  assert.deepEqual([api.list(), table(c)], [["one", "two", "three"], ["one", "two", "three"]]);
});

test("whoever reads the saved list back waits for what was entered during a save too", async () => {
  const api = server();
  const c = await opened(api);
  const put = held();
  api.trouble.put = put.until;
  enter(c, "one");
  await quiet(api, c);
  enter(c, "two");
  const read = c.histSyncFlush().then(() => api.list());
  await settled();
  assert.deepEqual(api.asked, ["look", "put"], "one save at a time");
  await put.go();
  assert.deepEqual(await read, ["old", "one", "two"]);
});

test("another tab on show looks again as soon as a phrase is saved, a hidden one when it is looked at", async () => {
  const api = server();
  const store = new Map();
  const [here, shown, hidden] = [await openPage(api, { store }), await openPage(api, { store }), await openPage(api, { store })];
  hidden.document.hidden = true;
  enter(here, "new");
  await quiet(api, here);
  assert.deepEqual([table(shown), table(hidden)], [["old", "new"], ["old"]]);
  assert.ok(![...store.values()].some((text) => text.includes("new")), "no phrase is written into the browser for that");
  await lookedAt(api, hidden);
  assert.deepEqual(table(hidden), ["old", "new"]);
  here.clearHistoryTable();
  assert.deepEqual([table(shown), table(hidden)], [[], []], "a clear reaches them all at once");
});

test("two tabs of one browser take turns with the account", async () => {
  const api = server();
  const store = new Map();
  let last = Promise.resolve();
  const navigator = { locks: { request: (_, task) => (last = last.then(task, task)) } };
  const [one, two] = [await opened(api, { store }), await opened(api, { store })];
  Object.assign(one, { navigator });
  Object.assign(two, { navigator });
  const put = held();
  api.trouble.put = put.until;
  enter(one, "one");
  enter(two, "two");
  await quiet(api, one);
  await quiet(api, two);
  assert.deepEqual(api.asked, ["look", "put"]);
  await put.go();
  assert.deepEqual([api.list(), table(two)], [["old", "one", "two"], ["old", "one", "two"]]);
});

test("no look is dropped: during a save, within a second of the last one, or refused once", async () => {
  const during = async (api, c) => {
    const put = held();
    api.trouble.put = put.until;
    enter(c, "here");
    await quiet(api, c);
    api.putBack("from the phone", 9);
    await lookedAt(api, c);
    await put.go();
  };
  const soon = async (api, c) => {
    await lookedAt(api, c);
    api.putBack("from the phone", 9);
    api.time += 500;
    c.histSyncBack();
  };
  const refused = async (api, c) => {
    api.putBack("from the phone", 9);
    api.trouble.look = "lost";
    await lookedAt(api, c);
    api.trouble = {};
    api.time += 5000;
  };
  for (const look of [during, soon, refused]) {
    const api = server();
    const c = await opened(api);
    await look(api, c);
    await quiet(api, c);
    assert.ok(table(c).includes("from the phone"), look.name);
    api.asked.length = 0;
    await quiet(api, c);
    assert.deepEqual(api.asked, [], "and that is all it asks");
  }
});

test("told twice of one look, it asks once", async () => {
  const api = server();
  const c = await opened(api);
  const look = held();
  api.trouble.look = look.until;
  await lookedAt(api, c);
  api.time += 5;
  c.histSyncBack(); // visibilitychange, and then focus
  await look.go();
  await quiet(api, c);
  assert.deepEqual(api.asked, ["look"]);
});

test("what comes in from the phone leaves the member's hands in the table alone", async () => {
  const api = server({ member: ["a", "b"] });
  const c = await opened(api);
  let drawn = 0;
  const marked = [];
  c.updateHistoryTable = () => drawn++;
  c.$ = (row) => ({ addClass: (name) => marked.push(`${row} ${name}`) });
  c.prevPhrID = 1; // marked, to be moved
  c.histDisplayOrder = [1, 0]; // sorted by a column
  api.putBack("first", -1);
  await lookedAt(api, c);
  assert.deepEqual([table(c), c.prevPhrID, drawn, marked], [["first", "a", "b"], 2, 1, ['.HistoryTable .hP[data-ind="2"] selectedPhrase']]);
  assert.equal(c.histDisplayOrder, null, "an order of two is none of three");
  c.document.querySelector = (what) => (what === ".mPEdit" ? {} : null); // a name for the table is being typed
  api.putBack("last", 9);
  await lookedAt(api, c);
  assert.deepEqual([table(c), drawn], [["first", "a", "b", "last"], 1]);
});

test("phrases ticked for Remove can be removed after the table was drawn again", () => {
  const c = calculator(server());
  Object.assign(c, { histSelectionMode: true, histSelectionCountLabel: () => "", escHtml: String, histSelectedPhrases: new Set() });
  assert.match(c.histSelectionToolbarHtml(), / disabled>Remove/);
  c.histSelectedPhrases.add("a");
  assert.doesNotMatch(c.histSelectionToolbarHtml(), /disabled/);
});

test("without a connection a save says so at once, and a mere look stands in nobody's way", async () => {
  const api = server();
  const c = await opened(api);
  const look = held();
  api.trouble.look = look.until;
  await lookedAt(api, c);
  assert.deepEqual([c.histSyncSaving, api.retried], [false, [true]]);
  const put = held();
  api.trouble.put = put.until;
  enter(c, "new");
  await look.go();
  assert.equal(c.histSyncSaving, true, "until there is something to save");
  await put.go();
  assert.equal(c.histSyncSaving, false);
  api.trouble.look = "lost";
  enter(c, "another");
  await quiet(api, c);
  assert.deepEqual(api.retried, [true, false]);
});

test("what another device does between the question and the write is noticed at the next look", async () => {
  for (const [most, mine] of [[1000, ["x"]], [2, ["x", "y", "z"]]]) {
    const api = server({ member: ["a", "b", "c"] }, most);
    const c = await opened(api);
    for (const phrase of mine) enter(c, phrase);
    api.answered = (kind) => {
      if (kind !== "look") return;
      api.answered = null;
      api.takeOut("a");
      api.putBack("from the phone", 9);
    };
    await quiet(api, c);
    await lookedAt(api, c);
    assert.deepEqual(api.list().sort(), ["b", "c", "from the phone", ...mine]);
    assert.deepEqual(table(c), api.list());
  }
});

test("two devices and random hands: nothing entered is lost, and nothing taken out comes back", async () => {
  for (let seed = 1; seed <= 80; seed++) {
    let a = seed;
    const random = () => (a = (a * 48271) % 2147483647) / 2147483647;
    const pick = (list) => list[Math.floor(random() * list.length)];
    const api = server({ member: ["a", "b", "c", "d"] });
    const devices = [await opened(api), await opened(api)];
    devices[1].optNewPhrasesGoFirst = seed % 2 === 0;
    const wanted = new Set(api.list());
    for (let i = 0; i < 25; i++) {
      const c = pick(devices);
      const now = random();
      if (now < 0.45) {
        wanted.add(`new ${i}`);
        enter(c, `new ${i}`);
      } else if (now < 0.65) {
        const phrase = pick(table(c));
        wanted.delete(phrase);
        c.historyRemovePhrases([phrase], false);
      } else if (now < 0.8) {
        c.histSyncLeave();
        await settled();
      } else await quiet(api, c);
    }
    for (const c of [...devices, ...devices]) {
      await quiet(api, c);
      await lookedAt(api, c);
    }
    assert.deepEqual(api.list().sort(), [...wanted].sort(), `seed ${seed}`);
    for (const c of devices) assert.deepEqual(table(c), api.list(), `seed ${seed}`);
  }
});

test("confirmed clear empties the account at once, with what a match filter hides", async () => {
  const api = server({ member: ["a", "hidden"] });
  const c = await opened(api);
  c.removeNotMatchingPhrases();
  assert.deepEqual([...c.sHistory], ["a"]);
  c.clearHistoryTable();
  await settled();
  assert.deepEqual([api.list(), table(c)], [[], []]);
});

test("late restore respects clear and keeps subsequent entries", async () => {
  for (const since of [["new"], []]) {
    const api = server();
    const c = calculator(api);
    const loading = c.histSyncLoad();
    c.clearHistoryTable();
    for (const phrase of since) enter(c, phrase);
    await loading;
    await settled();
    assert.deepEqual([table(c), api.list()], [since, since]);
  }
});

test("ordinary sign-in still preserves new work", async () => {
  const api = server();
  const c = calculator(api);
  enter(c, "new");
  await c.histSyncLoad();
  assert.deepEqual(api.list(), ["old", "new"]);
  assert.deepEqual(table(c), ["old", "new"]);
});

test("reloading before a clear is acknowledged suppresses stale rows and retries", async () => {
  const api = server();
  const store = new Map();
  const c = await opened(api, { store });
  api.trouble.clear = new Promise(() => {}); // never gets there
  c.clearHistoryTable();
  await settled();
  const key = c.histClearKey("member");
  assert.match(store.get(key), /^!/);
  api.trouble = {};
  const next = await opened(api, { store });
  assert.deepEqual([table(next), api.list()], [[], []]);
  assert.doesNotMatch(store.get(key), /^!/);
});

test("a second open tab cannot send its old rows after a clear", async () => {
  for (const send of ["histSyncLeave", "histSyncSave"]) {
    const api = server();
    const store = new Map();
    const c = await opened(api, { store });
    const other = await opened(api, { store });
    c.clearHistoryTable();
    await settled();
    enter(other, "stale edit");
    void other[send]();
    await settled();
    assert.deepEqual([table(other), api.list()], [[], []], send);
    enter(other, "after clear");
    void other[send]();
    await settled();
    assert.deepEqual(api.list(), ["after clear"], send);
  }
});

test("a pending clear is private to its account", async () => {
  const api = server();
  const c = calculator(api);
  c.histWriteMarker("someoneElse", "!" + (api.time + 1000).toString(36) + "-x");
  await c.histSyncLoad();
  assert.deepEqual(table(c), ["old"]);
});

test("a clear pressed during a save waits for it, and takes out what got there", async () => {
  for (const lost of [false, true]) {
    const api = server();
    const c = await opened(api);
    const put = held();
    api.trouble.put = Object.assign(put.until, { lost }); // the answer
    enter(c, "new");
    await quiet(api, c);
    c.clearHistoryTable();
    api.time += 3000;
    await put.go();
    await quiet(api, c);
    assert.deepEqual([api.list(), table(c)], [[], []], lost ? "without an answer" : "");
    api.asked.length = 0;
    await lookedAt(api, c);
    assert.deepEqual(api.asked, ["look"], "it is done once");
  }
});

test("a clear pressed during a save leaves what the phone enters right after it", async () => {
  const api = server();
  const [c, phone] = [await opened(api), await opened(api)];
  const put = held();
  api.trouble.put = put.until;
  enter(c, "new");
  await quiet(api, c);
  c.clearHistoryTable();
  api.trouble = {};
  enter(phone, "since");
  await quiet(api, phone);
  await put.go();
  assert.deepEqual([api.list(), table(c)], [["since"], ["since"]]);
});

test("a clear pressed while the calculator only looks goes as soon as that has its answer", async () => {
  const api = server();
  const c = await opened(api);
  const look = held();
  api.trouble.look = { late: look.until };
  await lookedAt(api, c);
  c.clearHistoryTable();
  api.trouble = {};
  await look.go();
  assert.deepEqual([api.list(), table(c)], [[], []]);
});

test("cleared again before the first clear has an answer: both are told", async () => {
  const api = server();
  const [c, phone] = [await opened(api), await opened(api)];
  const answer = held();
  api.trouble.clear = { late: answer.until };
  c.clearHistoryTable();
  await settled();
  api.trouble = {};
  enter(phone, "between");
  await quiet(api, phone);
  c.clearHistoryTable();
  await answer.go();
  await quiet(api, c);
  assert.deepEqual([api.list(), table(c)], [[], []]);
});

test("cleared in another tab while this one reads or saves: nothing of it comes back", async () => {
  for (const [kind, change] of [["read", (api) => api.putBack("from the phone", 1)], ["put", (_, c) => enter(c, "new")]]) {
    const api = server();
    api.tooLate = true;
    const store = new Map();
    const [c, other] = [await openPage(api, { store }), await openPage(api, { store })];
    const answer = held();
    api.trouble[kind] = kind === "read" ? { late: answer.until } : answer.until;
    change(api, c);
    await lookedAt(api, c);
    api.trouble = {};
    other.clearHistoryTable();
    await settled();
    api.time += 400;
    await answer.go();
    assert.deepEqual(table(c), [], kind);
    await quiet(api, c);
    await lookedAt(api, other);
    assert.deepEqual([api.list(), table(c), table(other)], [[], [], []], kind);
  }
});

test("a clear that had to wait for a connection leaves what was entered on another device since", async () => {
  const api = server({ member: ["a", "b"] });
  const computer = await opened(api);
  const phone = await opened(api);
  api.trouble = { put: "answer", clear: "lost" };
  enter(computer, "in doubt");
  await quiet(api, computer);
  computer.clearHistoryTable();
  await settled();
  delete api.trouble.put;
  api.takeOut("in doubt");
  api.time += 5000;
  enter(phone, "later");
  await quiet(api, phone);
  assert.deepEqual(api.list(), ["a", "b", "later"]);
  api.trouble = {};
  await lookedAt(api, computer);
  assert.deepEqual([api.list(), table(computer)], [["later"], ["later"]]);
});

test("a clear takes nothing that another device saves while it is on its way", async () => {
  for (const leaving of [false, true]) {
    const api = server();
    const [c, phone] = [await opened(api), await opened(api)];
    const clear = held();
    api.trouble.clear = clear.until;
    c.clearHistoryTable();
    enter(phone, "since");
    await quiet(api, phone);
    if (leaving) c.histSyncLeave();
    await clear.go();
    assert.deepEqual([api.list(), table(c)], [["since"], ["since"]], leaving ? "told once more on leaving" : "");
  }
});

test("a clear still waiting when another member logs in is kept for its own", async () => {
  for (const waiting of ["clearHistoryTable", "histSyncLoad"]) {
    const api = server({ member: ["old"], other: ["mine"] });
    const c = await opened(api);
    const turn = held();
    c.navigator = { locks: { request: (_, task) => turn.until.then(task) } }; // another tab has it
    c.histWriteMarker("member", "!" + api.time.toString(36) + "-x"); // from an earlier visit
    void c[waiting]();
    c.authUser = { id: "other" };
    await turn.go();
    assert.deepEqual([api.list("other"), c.histMarker("member")[0]], [["mine"], "!"], waiting);
  }
});

test("entered again on the computer after a phone without a connection was cleared: it stays", async () => {
  const api = server({ member: ["a", "b"] });
  const [phone, computer] = [await opened(api), await opened(api)];
  api.trouble.clear = "lost";
  phone.clearHistoryTable();
  await settled();
  api.time += 5000;
  enter(computer, "b"); // the last one already
  await quiet(api, computer);
  api.trouble = {};
  await lookedAt(api, phone);
  assert.deepEqual([api.list(), table(phone)], [["b"], ["b"]]);
});

test("cleared while a save is on its way, and left before the next round is through: nothing of it is there at the next visit", async () => {
  const ways = {
    "left while it is on its way": async (api, c, put) => {
      c.histSyncLeave();
      gone(c);
      await settled(); // the clear is there first
      await put.go();
    },
    "left while it is on its way, and too late to stop it": async (api, c, put) => {
      api.tooLate = true;
      const clear = held();
      api.trouble.clear = clear.until;
      c.histSyncLeave();
      gone(c);
      await put.go();
      await clear.go();
    },
    "too late to stop it, and entered twice before": async (api, c, put) => {
      api.tooLate = true;
      const clear = held();
      api.trouble.clear = clear.until;
      c.histSyncLeave();
      gone(c);
      await put.go();
      await clear.go();
    },
    "left when it had got there, long after the clear": async (api, c, put) => {
      api.time += 30_000;
      api.trouble.clear = "lost"; // but not on leaving
      await put.go();
      api.trouble = {};
      c.histSyncLeave();
      gone(c);
      await settled();
    },
    "left with the clear told and not looked yet, and the answer to the save lost": async (api, c, put) => {
      put.until.lost = true;
      api.trouble.look = held().until;
      await put.go();
      c.histSyncLeave();
      gone(c);
      await settled();
    },
  };
  for (const [name, leave] of Object.entries(ways)) {
    const api = server();
    const store = new Map();
    const c = await opened(api, { store });
    const put = held();
    api.trouble.put = put.until;
    enter(c, "new");
    await quiet(api, c);
    if (name.includes("twice")) enter(c, "new");
    c.clearHistoryTable();
    api.time += 400;
    await leave(api, c, put);
    assert.deepEqual(api.list(), [], name);
    api.trouble = {};
    store.tabs = [];
    assert.deepEqual(table(await opened(api, { store })), [], name);
  }
});

test("in a browser that keeps nothing, a clear waits for the connection all the same", async () => {
  const api = server();
  const store = new Map();
  store.set = () => {
    throw new Error("full");
  };
  const c = await opened(api, { store });
  api.trouble.clear = "lost";
  c.clearHistoryTable();
  await settled();
  assert.deepEqual([api.list(), table(c)], [["old"], []]);
  api.trouble = {};
  delete store.set; // there is room again
  await lookedAt(api, c);
  await quiet(api, c);
  assert.deepEqual([api.list(), table(c)], [[], []]);
  api.asked.length = 0;
  await lookedAt(api, c);
  assert.deepEqual(api.asked, ["look"], "it is done once");
});

test("the saved copy cleared while the list is being read: it does not come back", async () => {
  const api = server();
  const store = new Map();
  const [c, shown] = [await openPage(api, { store }), await openPage(api, { store })];
  api.putBack("from the phone", 1);
  const read = held();
  api.trouble.read = { late: read.until };
  await lookedAt(api, c);
  c.clearHistoryTable(true);
  await c.histSyncClearSaved();
  api.trouble = {};
  await read.go();
  await quiet(api, c);
  assert.deepEqual([api.list(), table(c), table(shown)], [[], [], []]);
  api.asked.length = 0;
  enter(c, "new");
  c.histSyncLeave();
  assert.deepEqual(api.asked, ["put"], "there is nothing left to take out");
});

test("a phrase entered and cleared in one breath: entered on the phone since, it stays there", async () => {
  const api = server();
  const computer = await opened(api);
  const phone = await opened(api);
  api.trouble.clear = "lost";
  enter(computer, "new");
  computer.clearHistoryTable();
  await settled();
  api.time += 60_000;
  enter(phone, "new");
  await quiet(api, phone);
  api.trouble = {};
  await lookedAt(api, computer);
  assert.deepEqual([api.list(), table(computer)], [["new"], ["new"]]);
});

test("a device whose clock is an hour slow clears all that it shows", async () => {
  const api = server({ member: ["a", "b"] });
  const c = await opened(api, { behind: 3_600_000 });
  c.clearHistoryTable();
  await settled();
  assert.deepEqual(api.list(), []);
});

test("the last phrase of the table deleted is no history cleared: the phone's new one stays", async () => {
  const api = server();
  const store = new Map();
  const c = await opened(api, { store });
  const phone = await opened(api);
  enter(phone, "from the phone");
  await quiet(api, phone);
  c.historyRemovePhrases(["old"], true);
  await settled();
  assert.deepEqual([api.list(), table(c), store.has(c.histClearKey("member"))], [["from the phone"], ["from the phone"], false]);
});

test("ordinary typing skips history scans and Delete removes filtered duplicates with one redraw", async () => {
  const api = server({ member: ["old", "hidden"] });
  const c = await opened(api);
  const box = { value: "old" };
  let reads = 0;
  let draws = 0;
  c.document.getElementById = (id) => (id === "phraseBox" ? box : null);
  c.sVal = () => (reads++, box.value);
  c.updateTables = () => draws++;
  c.userHistory = ["old", "hidden", "old"];
  c.sHistory = ["old"];
  c.phraseBoxKeypress(65);
  assert.equal(reads, 0);
  c.phraseBoxKeypress(46);
  await settled();
  assert.equal(box.value, "");
  assert.equal(draws, 1);
  assert.deepEqual(api.list(), ["hidden"]);
});

test("one phrase entered and deleted before the saved ones are there takes none of them out", async () => {
  const api = server();
  const c = calculator(api);
  const loading = c.histSyncLoad(); // a slow phone
  enter(c, "a typo");
  c.historyRemovePhrases(["a typo"], true);
  await loading;
  await settled();
  assert.deepEqual([api.list(), table(c)], [["old"], ["old"]]);
});

test("a phrase whose save got no answer, and which is deleted then, does not stay in the account", async () => {
  const api = server();
  const c = await opened(api);
  api.trouble.put = "answer"; // it got there
  enter(c, "new");
  await c.histSyncSave();
  assert.deepEqual(api.list(), ["old", "new"]);
  api.trouble = {};
  c.historyRemovePhrases(["new"], true); // the table is as it was when last in step
  await settled();
  assert.deepEqual(api.list(), ["old"]);
});

test("a phrase deleted here, and entered again on the phone while the rest of that save fails, stays", async () => {
  const api = server({ member: ["a", "b"] });
  const c = await opened(api);
  c.historyRemovePhrases(["a"], false);
  enter(c, "c");
  api.trouble.put = "lost";
  await c.histSyncSave();
  assert.deepEqual(api.list(), ["b"]);
  api.trouble = {};
  api.putBack("a", 5);
  await lookedAt(api, c);
  assert.deepEqual(api.list().sort(), ["a", "b", "c"]);
  assert.deepEqual(table(c), api.list());
});

test("more than 1,000 saved phrases all come back, and only what is entered next is written", async () => {
  const many = numbered(1500);
  const api = server({ member: many });
  const c = await opened(api);
  assert.deepEqual(table(c), many);
  assert.deepEqual(api.puts, []);
  enter(c, "one more");
  await quiet(api, c);
  enter(c, "and another");
  await quiet(api, c);
  enter(c, "the last");
  await quiet(api, c);
  assert.deepEqual(api.list(), [...many, "one more", "and another", "the last"]);
  assert.deepEqual(api.puts, [["one more"], ["and another"], ["the last"]]);
  assert.deepEqual([api.asked, api.looked], [["look", "put", "look", "put", "look", "put"], [1, 2, 2]], "a small question before each, about no more than what was written since the last");
});

test("a long list that changes while it is being read misses none of the others", async () => {
  const api = server({ member: numbered(1200) });
  const c = calculator(api);
  let answers = 0;
  api.answered = (kind) => kind === "read" && ++answers === 1 && numbered(20).forEach((phrase) => api.takeOut(phrase)); // on a phone, between the two answers
  await c.histSyncLoad();
  assert.equal(answers, 2);
  assert.deepEqual(api.list().filter((phrase) => !table(c).includes(phrase)), []);
  await lookedAt(api, c);
  assert.deepEqual(table(c), api.list());
});

test("above 2,000 phrases nothing new is saved, and what is taken out still is", async () => {
  const api = server({ member: numbered(1999) });
  const c = await opened(api);
  let said = "";
  c.histSyncSetStatus = (text) => (said = text);
  for (const phrase of ["x", "y", "z"]) enter(c, phrase);
  await quiet(api, c);
  assert.deepEqual([api.list().length, api.puts], [1999, []]);
  assert.match(said, /^History too large/);
  c.sHistory.push(c.sHistory.shift());
  await quiet(api, c);
  assert.equal(api.list().at(-1), "phrase 0", "what is moved goes too");
  c.historyRemovePhrases(["phrase 5"], true);
  await settled();
  assert.equal(api.list().length, 1998);
  c.historyRemovePhrases(["phrase 6"], true);
  await settled();
  assert.deepEqual(api.list().slice(-4), ["x", "y", "z", "phrase 0"], "as soon as there is room they go");
  assert.equal(said, "Saved");
});

test("a phrase that the account refuses does not keep the others from being saved", async () => {
  const api = server();
  const c = await opened(api);
  let said = "";
  c.histSyncSetStatus = (text) => (said = text);
  for (const phrase of ["fine", "x".repeat(2001), "half an emoji \ud83d", "fine as well"]) enter(c, phrase);
  await quiet(api, c);
  assert.deepEqual(api.list(), ["old", "fine", "fine as well"]);
  assert.match(said, /not saved$/);
  assert.equal(table(c).length, 5, "they stay in the table");
});

test("one phrase too long for the account's index keeps none of the others from being saved", async () => {
  const api = server();
  const c = await opened(api);
  for (const phrase of ["a", "b", "heavy", "c"]) enter(c, phrase);
  await quiet(api, c);
  assert.deepEqual(api.list(), ["old", "a", "b", "c"]);
  assert.ok(table(c).includes("heavy"));
  api.asked.length = 0;
  await quiet(api, c);
  assert.deepEqual(api.asked, [], "it is not sent for ever");
  enter(c, "later");
  await quiet(api, c);
  assert.deepEqual([api.list(), api.asked], [["old", "a", "b", "c", "later"], ["look", "put"]]);
  c.historyRemovePhrases(["a"], false);
  await quiet(api, c);
  enter(c, "a");
  await quiet(api, c);
  assert.deepEqual(api.list(), ["old", "b", "c", "later", "a"], "only that one is refused");
});

test("a calculator that could not read the account tries again, and anew with every phrase entered", async () => {
  const api = server();
  api.trouble.read = "lost";
  const c = calculator(api);
  await c.histSyncLoad();
  for (let i = 0; i < 10; i++) {
    api.time += 130_000;
    c.histSyncTick();
    await settled();
  }
  assert.equal(api.asked.length, 4, "it does not ask for ever");
  enter(c, "new");
  c.histSyncTick();
  await settled();
  assert.equal(api.asked.length, 5);
  api.trouble = {};
  api.time += 6000;
  c.histSyncTick();
  await settled();
  assert.deepEqual([api.list(), table(c)], [["old", "new"], ["old", "new"]]);
});

test("a save that does not get through is made again after a while, three times, and then with the next phrase", async () => {
  const api = server();
  const c = await opened(api);
  let said = "";
  c.histSyncSetStatus = (text) => (said = text);
  api.trouble.put = "lost";
  enter(c, "one");
  await quiet(api, c);
  assert.match(said, /^Not saved — retrying/);
  for (let i = 0; i < 300; i++) await quiet(api, c);
  assert.equal(api.asked.filter((kind) => kind === "put").length, 4);
  assert.match(said, /^Not saved — sync paused/);
  api.trouble = {};
  enter(c, "two");
  await quiet(api, c);
  assert.deepEqual(api.list(), ["old", "one", "two"]);
});

test("the list did not come, a phrase entered, hidden and looked at again at once: it stays in the table", async () => {
  const api = server();
  const c = calculator(api);
  api.trouble.read = "lost";
  await c.histSyncLoad();
  enter(c, "new");
  const [put, read] = [held(), held()];
  api.trouble = { put: put.until, read: { late: read.until } };
  c.histSyncLeave();
  c.histSyncBack();
  await settled();
  await put.go();
  await read.go();
  assert.deepEqual([api.list(), table(c)], [["old", "new"], ["old", "new"]]);
});

test("news from the phone that could not be read are asked for again", async () => {
  const api = server();
  const c = await opened(api);
  api.putBack("from the phone", 1);
  api.trouble.read = "lost";
  await lookedAt(api, c);
  assert.deepEqual(table(c), ["old"]);
  api.trouble = {};
  api.time += 6000;
  await quiet(api, c);
  assert.deepEqual(table(c), ["old", "from the phone"]);
});

test("on a shared computer the next member starts from their own phrases, and the last one's stay where they are", async () => {
  const api = server({ member: ["old"], other: ["mine", "too"] });
  const c = await opened(api);
  c.authUser = { id: "other" }; // logged out and in again in another tab, with this calculator left open
  enter(c, "typed before this tab heard of it");
  await c.histSyncSave();
  c.histSyncLeave();
  assert.deepEqual(api.puts, [], "a table is only ever saved to the account it came from");
  await c.histSyncLoad();
  assert.deepEqual(table(c), ["mine", "too"]);
  enter(c, "new");
  await quiet(api, c);
  assert.deepEqual([api.list("other"), api.list()], [["mine", "too", "new"], ["old"]]);
});

test("an answer that comes after another member has logged in changes nothing for them", async () => {
  const api = server({ member: ["old"], other: ["mine"] });
  const c = await opened(api);
  const answer = held();
  api.trouble.put = { late: answer.until };
  enter(c, "new");
  await quiet(api, c);
  c.authUser = { id: "other" };
  void c.histSyncLoad();
  await settled();
  await answer.go();
  api.asked.length = 0;
  enter(c, "theirs");
  c.histSyncLeave();
  assert.deepEqual(api.asked, ["put"]);
  await settled();
  assert.deepEqual([api.list(), api.list("other")], [["old", "new"], ["mine", "theirs"]]);
});

test("logged out and in again: only what was deleted while nobody was logged in comes back", async () => {
  const api = server({ member: ["a", "b", "c"] });
  const c = await opened(api);
  c.historyRemovePhrases(["a"], false); // a moment before logging out
  enter(c, "last");
  api.trouble = { remove: "lost", put: "answer" };
  c.histSyncLeave();
  c.histSyncStop();
  c.authUser = null;
  await settled();
  assert.deepEqual(api.asked, ["remove", "put"]);
  api.trouble = {};
  c.historyRemovePhrases(["b", "last"], true);
  enter(c, "d");
  await quiet(api, c);
  assert.equal(api.asked.length, 2, "nothing is sent while nobody is logged in");
  c.authUser = { id: "member" };
  c.histSyncEnabled = true;
  await c.histSyncLoad();
  await settled();
  assert.deepEqual([api.list(), table(c)], [["b", "c", "last", "d"], ["b", "c", "last", "d"]]);
});

test("an answer that comes after logging out counts: what the phone does with that phrase later holds when the member is back", async () => {
  for (const leaving of [false, true])
    for (const [kind, here, there, left] of [
      ["remove", (c) => c.historyRemovePhrases(["a"], false), (api) => api.putBack("a", 9), ["b", "a"]],
      ["put", (c) => enter(c, "new"), (api) => api.takeOut("new"), ["a", "b"]],
    ]) {
      const api = server({ member: ["a", "b"] });
      const c = await opened(api);
      const answer = held();
      api.trouble[kind] = { late: answer.until };
      here(c);
      if (!leaving) await quiet(api, c);
      c.histSyncLeave();
      c.histSyncStop();
      c.authUser = null;
      await answer.go();
      there(api);
      c.authUser = { id: "member" };
      c.histSyncEnabled = true;
      await c.histSyncLoad();
      await quiet(api, c);
      assert.deepEqual([api.list(), table(c)], [left, left], `${kind}, ${leaving ? "sent on leaving" : "a round under way"}`);
    }
});

test("the table cleared after logging out changes nothing in the account, nor what is still on its way there", async () => {
  const api = server();
  const c = await opened(api);
  const put = held();
  api.trouble.put = put.until;
  enter(c, "last");
  c.histSyncLeave();
  c.histSyncStop();
  c.authUser = null;
  c.clearHistoryTable();
  await put.go();
  assert.deepEqual(api.list(), ["old", "last"]);
});

test("logged out in another tab during a save, and in again: the save does not go on beside the new list", async () => {
  for (const soon of [false, true]) {
    const api = server();
    const c = await opened(api);
    const [look, read] = [held(), held()];
    api.trouble = { look: { late: look.until }, read: { late: read.until } };
    enter(c, "new");
    await quiet(api, c);
    c.histSyncStop(); // told so before the tab knows that nobody is logged in
    if (!soon) await look.go();
    assert.deepEqual(api.asked, ["look"], "it stops there");
    c.histSyncEnabled = true;
    const loading = c.histSyncLoad();
    await settled();
    await look.go();
    await read.go();
    api.trouble = {};
    await loading;
    assert.deepEqual([api.list(), table(c), api.puts], [["old", "new"], ["old", "new"], [["new"]]]);
  }
});

// ---- leaving

test("what was changed a moment before the page is left goes at once, without a question first", async () => {
  const api = server({ member: ["a", "b"] });
  const c = await opened(api);
  enter(c, "last");
  c.historyRemovePhrases(["a"], false);
  c.histSyncLeave();
  assert.deepEqual(api.asked, ["remove", "put"], "sent before anything else could run");
  c.histSyncLeave(); // told of it twice: beforeunload, then pagehide
  assert.equal(api.asked.length, 2);
  await settled();
  assert.deepEqual(api.list(), ["b", "last"]);
  c.historyRemovePhrases(["last"], false); // the page stayed after all
  await quiet(api, c);
  assert.deepEqual([api.list(), table(c)], [["b"], ["b"]]);
});

test("a page that stays after all waits for what it sent on leaving before it goes on", async () => {
  const api = server();
  const c = await opened(api);
  let arrive;
  api.trouble.put = new Promise((there) => (arrive = there));
  enter(c, "new");
  c.histSyncLeave();
  api.trouble = {};
  enter(c, "next");
  c.histSyncLeave(); // and once more
  c.histSyncFlush(); // only hidden
  await settled();
  assert.deepEqual([api.asked, api.puts], [["put", "put"], [["new", "next"]]]);
  arrive();
  await settled();
  assert.deepEqual([api.list(), api.puts], [["old", "new", "next"], [["new", "next"], ["new"]]]);
});

test("refused when the page is hidden, a phrase is sent again when it is closed", async () => {
  const api = server();
  const c = await opened(api);
  api.trouble.put = "lost";
  enter(c, "new");
  c.histSyncLeave();
  await settled();
  api.trouble = {};
  c.histSyncLeave();
  await settled();
  assert.deepEqual(api.list(), ["old", "new"]);
});

test("entered, deleted, and entered again, with the page left each time: it is there", async () => {
  const api = server();
  const c = await opened(api);
  enter(c, "new");
  c.histSyncLeave();
  await settled();
  c.historyRemovePhrases(["new"], false);
  await quiet(api, c);
  enter(c, "new"); // the table is as it was when the page was left before
  c.histSyncLeave();
  await settled();
  assert.deepEqual(api.list(), ["old", "new"]);
});

test("entered once more here while the phone took it out, and left at once: it is there", async () => {
  for (const phrase of ["b", "a"]) {
    const api = server({ member: ["a", "b"] });
    const c = await opened(api);
    c.optNewPhrasesGoFirst = phrase === "a";
    api.takeOut(phrase);
    enter(c, phrase); // at that end already: nothing changes in the table
    c.histSyncLeave();
    await settled();
    assert.deepEqual(api.list(), ["a", "b"]);
  }
});

test("entered again, and left at once: they go behind the one beside them, and it stays out if the phone took it out", async () => {
  for (const out of [false, true]) {
    const api = server({ member: ["a", "b", "c", "d"] });
    const c = await opened(api);
    if (out) api.takeOut("d");
    enter(c, "b");
    enter(c, "c");
    c.histSyncLeave();
    await settled();
    assert.deepEqual(api.list(), out ? ["a", "b", "c"] : ["a", "d", "b", "c"]);
  }
});

test("moved, and left at once: if the phone took it out it stays out", async () => {
  const api = server({ member: ["a", "b", "c"] });
  const c = await opened(api);
  api.takeOut("a");
  c.sHistory = ["b", "c", "a"];
  c.histSyncLeave();
  await settled();
  assert.deepEqual(api.list(), ["b", "c"]);
  await quiet(api, c); // the page stayed after all
  assert.deepEqual([api.list(), table(c)], [["b", "c"], ["b", "c"]]);
});

test("moved between two others, and hidden at once: it ends up there on every device", async () => {
  const api = server({ member: ["a", "b", "c", "d"] });
  const c = await opened(api);
  c.sHistory = ["b", "c", "a", "d"]; // there is no place between those two until the last one moves on
  c.histSyncLeave();
  await settled();
  await quiet(api, c);
  assert.deepEqual([api.list(), table(c)], [["b", "c", "a", "d"], ["b", "c", "a", "d"]]);
});

test("entered, the page left, and deleted on coming back: it is out", async () => {
  const api = server();
  const c = await opened(api);
  enter(c, "new");
  c.histSyncLeave();
  await settled();
  c.historyRemovePhrases(["new"], false); // the table is as it was before
  await quiet(api, c);
  assert.deepEqual(api.list(), ["old"]);
});

test("entered on a phone that is put away at once, and taken out on the computer later: it does not come back", async () => {
  const api = server();
  const phone = await opened(api);
  enter(phone, "new");
  phone.histSyncLeave();
  await settled(); // no round follows: nothing runs on a phone that is put away
  assert.deepEqual(api.list(), ["old", "new"]);
  api.takeOut("new");
  await lookedAt(api, phone);
  assert.deepEqual([api.list(), table(phone)], [["old"], ["old"]]);
});

test("left before the saved phrases are here, what was entered goes behind them all, or in front", async () => {
  for (const first of [false, true]) {
    const api = server({ member: ["a", "b"] });
    api.trouble.read = new Promise(() => {}); // no answer in time
    const c = calculator(api);
    c.optNewPhrasesGoFirst = first;
    void c.histSyncLoad();
    enter(c, "early");
    c.histSyncLeave();
    await settled();
    assert.deepEqual(api.list(), first ? ["early", "a", "b"] : ["a", "b", "early"]);
  }
});

test("two short visits, each left before the saved phrases are here: what was entered stays in that order", async () => {
  const api = server({ member: ["a", "b"] });
  api.trouble.read = held().until;
  for (const phrase of ["early", "a little later"]) {
    const c = calculator(api);
    void c.histSyncLoad();
    enter(c, phrase);
    c.histSyncLeave();
    await settled();
    api.time += 3000;
  }
  assert.deepEqual(api.list(), ["a", "b", "early", "a little later"]);
});

test("put away while an answer is on its way, a phrase stays, or stays out if the computer took it out meanwhile", async () => {
  for (const asking of ["the first list", "the question", "the list again"]) {
    for (const out of [true, false]) {
      const api = server();
      const first = asking === "the first list";
      const phone = first ? calculator(api) : await opened(api);
      const answer = held();
      api.trouble[asking === "the question" ? "look" : "read"] = { late: answer.until };
      if (first) void phone.histSyncLoad();
      if (asking === "the list again") api.putBack("from the computer", 9);
      enter(phone, "new");
      await quiet(api, phone);
      phone.histSyncLeave();
      await settled();
      assert.ok(api.list().includes("new"));
      api.trouble = {};
      if (out) api.takeOut("new");
      await answer.go();
      assert.deepEqual([api.list().includes("new"), table(phone)], [!out, api.list()], asking);
    }
  }
});

test("deleted while its save is still asking, and the tab hidden for a moment before that: it is out", async () => {
  const api = server();
  const c = await opened(api);
  const answer = held();
  api.trouble.look = { late: answer.until };
  enter(c, "new");
  await quiet(api, c);
  c.histSyncLeave();
  await settled();
  api.trouble = {};
  c.historyRemovePhrases(["new"], false);
  await answer.go();
  await quiet(api, c);
  assert.deepEqual([api.list(), table(c)], [["old"], ["old"]]);
});

test("deleted here after the phone had entered it anew, and the tab hidden for a moment: it stays out", async () => {
  const api = server({ member: ["a", "b"] });
  const c = await opened(api);
  api.takeOut("b");
  api.putBack("b", 1); // in a row this table does not know
  c.historyRemovePhrases(["b"], false);
  c.histSyncLeave();
  await settled();
  await lookedAt(api, c);
  assert.deepEqual([api.list(), table(c)], [["a"], ["a"]]);
});

test("hidden while the list was loading, and its last phrase deleted later: left at once, it is out", async () => {
  const api = server();
  const c = calculator(api);
  const loading = c.histSyncLoad();
  c.histSyncLeave();
  await loading;
  await settled();
  c.historyRemovePhrases(["old"], false);
  c.histSyncLeave();
  await settled();
  assert.deepEqual(api.list(), []);
});

test("many phrases at once, and left at once: they go in requests small enough to outlive the page", async () => {
  const api = server();
  const c = await opened(api);
  for (const phrase of numbered(450)) enter(c, phrase);
  c.histSyncLeave();
  await settled();
  assert.deepEqual(api.puts.map((put) => put.length), [200, 200, 50]);
  assert.deepEqual(api.list(), ["old", ...numbered(450)]);
  api.asked.length = 0;
  c.historyRemovePhrases(numbered(250), false);
  c.histSyncLeave();
  await settled();
  assert.deepEqual(api.asked, ["remove", "remove", "remove"], "and out by the hundred, by their addresses");
  assert.equal(api.list().length, 201);
});

test("the page is told that it is hidden, left, or looked at again, and does its part each time", async () => {
  const api = server();
  const c = await openPage(api);
  assert.deepEqual(table(c), ["old"]);
  const told = async (where, name, how = {}) => {
    api.time += 2000;
    where.dispatchEvent(Object.assign(new Event(name), how));
    await settled();
  };
  for (const name of ["beforeunload", "pagehide"]) {
    enter(c, name);
    await told(c.window, name);
    assert.ok(api.list().includes(name), name);
  }
  enter(c, "hidden");
  c.document.hidden = true;
  api.asked.length = 0;
  await told(c.document, "visibilitychange");
  assert.deepEqual(api.asked, ["put", "look"], "sent at once, and then made sure of");
  assert.ok(api.list().includes("hidden"));
  c.document.hidden = false;
  for (const [where, name, how] of [[c.document, "visibilitychange"], [c.window, "focus"], [c.window, "online"], [c.window, "pageshow", { persisted: true }]]) {
    api.putBack(`seen on ${name}`, 9);
    await told(where, name, how);
    assert.ok(table(c).includes(`seen on ${name}`), name);
  }
});

test("a phrase entered a moment before logging out goes to the account first", async () => {
  const did = [];
  const c = vm.createContext({ histSyncLeave: () => did.push("sent"), getAuthClient: () => ({ auth: { signOut: async () => did.push("logged out") } }), authApplyUser() {} });
  vm.runInContext(functions("public/auth/auth.js", "authSignOut"), c);
  await c.authSignOut();
  assert.deepEqual(did, ["sent", "logged out"]);
});

test("hidden for a moment, cleared, and entered again: left at once, it is there", async () => {
  const api = server({ member: [] });
  const c = await opened(api);
  enter(c, "new");
  c.histSyncLeave();
  await settled();
  api.trouble.look = held().until; // the round of the clear has not come that far
  c.clearHistoryTable();
  await settled();
  assert.deepEqual(api.list(), []);
  enter(c, "new"); // the table is as it was when the page was hidden
  c.histSyncLeave();
  await settled();
  assert.deepEqual(api.list(), ["new"]);
});

test("cleared, one more entered, and left at once: that one stays and nothing else", async () => {
  for (const saving of [false, true]) {
    const api = server({ member: ["a", "b"] });
    const c = await opened(api);
    if (saving) {
      api.trouble.put = held().until;
      enter(c, "new");
      await quiet(api, c);
    }
    const clear = held();
    api.trouble = { clear: clear.until };
    c.clearHistoryTable();
    api.time += 20;
    enter(c, "after");
    c.histSyncLeave();
    api.trouble.look = held().until; // the page is gone
    await settled(); // it is there before the clear
    await clear.go();
    assert.deepEqual(api.list(), ["after"], saving ? "a save stopped by the clear" : "");
  }
});

test("cleared, one more entered, and hidden, on a device whose clock is fast: the next round puts back what its clear took", async () => {
  const api = server({ member: ["a", "b"] });
  const c = await opened(api, { behind: -5000 });
  const clear = held();
  api.trouble.clear = clear.until;
  c.clearHistoryTable();
  enter(c, "after");
  c.histSyncLeave();
  await settled(); // it is there before the clear
  await clear.go();
  assert.deepEqual([api.list(), table(c)], [["after"], ["after"]]);
});

test("changes to the history outlive the page, as many as the browser takes at a time, and nothing else does", async () => {
  const sent = [];
  let arrive;
  let there = Promise.resolve();
  const c = vm.createContext({ Blob, SUPABASE_URL: "https://db.test", fetch: async (_, how) => (sent.push(how?.keepalive === true), await there, { status: 200 }) });
  vm.runInContext("var authKept = 0\n" + functions("public/auth/auth.js", "authFetchKept", "authFetch"), c);
  const history = "https://db.test/rest/v1/history_entries";
  const put = (body) => c.authFetch(history + "?on_conflict=user_id,phrase", { method: "POST", body });
  await c.authFetch(history + "?id=in.(1)", { method: "DELETE" });
  await put("[]");
  await c.authFetch(history + "?select=id", { method: "GET" });
  await c.authFetch("https://db.test/rest/v1/profiles", { method: "POST", body: "{}" });
  await c.authFetch("https://elsewhere.test/rest/v1/history_entries", { method: "POST", body: "[]" });
  assert.deepEqual(sent.splice(0), [true, true, false, false, false]);
  there = new Promise((done) => (arrive = done));
  const under = ["x".repeat(25_000), "x".repeat(25_000), "\u6570".repeat(5_000), "x".repeat(8_000)].map(put); // 64 KB, and three bytes for that sign
  assert.deepEqual(sent.splice(0), [true, true, false, true]);
  arrive();
  await Promise.all(under);
  await put("x".repeat(50_000));
  assert.deepEqual(sent, [true], "those that have got there no longer count");
});

// ---- a match filter

test("a phrase entered while a match filter is on stays, whether it matches or not", async () => {
  const api = server({ member: ["a", "bb"] });
  const c = await opened(api);
  c.removeNotMatchingPhrases();
  enter(c, "new");
  c.removeNotMatchingPhrases(); // filtered once more before it is saved
  assert.deepEqual([...c.sHistory], ["a"]);
  await quiet(api, c);
  assert.deepEqual(api.list(), ["a", "bb", "new"]);
  enter(c, "another");
  c.removeActiveFilter();
  assert.deepEqual([...c.sHistory], ["a", "bb", "new", "another"]);
  await quiet(api, c);
  assert.deepEqual(api.list(), ["a", "bb", "new", "another"]);
  c.optNewPhrasesGoFirst = true;
  c.removeNotMatchingPhrases();
  enter(c, "first");
  c.removeActiveFilter();
  assert.equal(c.sHistory[0], "first");
});

test("one from the phone waits behind the filter, and one taken out there is in again when it is entered here", async () => {
  const api = server({ member: ["a", "bb", "c"] });
  const c = await opened(api);
  const phone = await opened(api);
  c.removeNotMatchingPhrases();
  assert.deepEqual([...c.sHistory], ["a", "c"]);
  enter(phone, "from the phone");
  phone.historyRemovePhrases(["bb", "c"], false);
  await quiet(api, phone);
  enter(c, "bb"); // stands behind the filter, as far as this table knows
  await quiet(api, c);
  assert.deepEqual([...c.sHistory], ["a", "bb"]);
  c.removeActiveFilter();
  assert.deepEqual(table(c), api.list());
  assert.deepEqual(api.list().sort(), ["a", "bb", "from the phone"]);
});

// ---- Saved open over the calculator

test("a phrase taken out in Saved over the calculator leaves its table, and Undo puts it back where it was", async () => {
  const api = server({ member: ["one", "two", "three"] });
  const c = await opened(api);
  const putBack = c.historyTakeOut("two");
  assert.deepEqual(table(c), ["one", "three"]);
  api.takeOut("two"); // Saved tells the account
  await quiet(api, c);
  assert.deepEqual([api.list(), table(c)], [["one", "three"], ["one", "three"]]);
  assert.deepEqual(api.asked, ["look"], "nothing left to do for the calculator");
  putBack();
  assert.deepEqual(table(c), ["one", "two", "three"]);
  putBack();
  assert.equal(c.sHistory.length, 3, "a second press puts nothing in twice");
  api.putBack("two", 1);
  await quiet(api, c);
  assert.deepEqual([api.list(), table(c)], [["one", "two", "three"], ["one", "two", "three"]]);
});

test("taken out in Saved and back with Undo, then deleted in the table with another one, and left: the other one is out", async () => {
  const api = server({ member: ["a", "b"] });
  const c = await opened(api);
  c.historyTakeOut("b")(); // Saved tells the account, so its row is not known here for now
  c.historyRemovePhrases(["a", "b"], false);
  c.histSyncLeave();
  await settled();
  assert.ok(!api.list().includes("a"));
});

test("if Saved does not get through, the calculator does it", async () => {
  const api = server({ member: ["one", "two", "three"] });
  const c = await opened(api);
  const putBack = c.historyTakeOut("two");
  await quiet(api, c);
  assert.deepEqual(api.list(), ["one", "three"]);
  putBack();
  await quiet(api, c);
  assert.deepEqual([api.list(), table(c)], [["one", "two", "three"], ["one", "two", "three"]]);
});

test("what was entered here and not saved yet is still saved", async () => {
  const api = server({ member: ["one", "two"] });
  const c = await opened(api);
  enter(c, "three");
  const putBack = c.historyTakeOut("two");
  enter(c, "four");
  putBack();
  await c.histSyncSave();
  assert.deepEqual([api.list(), table(c)], [["one", "two", "three", "four"], ["one", "two", "three", "four"]]);
});

test("the only phrase of the table taken out in Saved is no history cleared", async () => {
  const store = new Map();
  const c = await opened(server(), { store });
  c.historyTakeOut("old");
  await settled();
  assert.deepEqual([table(c), store.has(c.histClearKey("member"))], [[], false]);
});

test("under a match filter it leaves the whole list as well, and comes back to both", async () => {
  const api = server({ member: ["1", "two", "3", "four"] });
  const c = await opened(api);
  c.removeNotMatchingPhrases();
  const putBack = c.historyTakeOut("3");
  assert.deepEqual([[...c.sHistory], [...c.userHistory]], [["1"], ["1", "two", "four"]]);
  putBack();
  assert.deepEqual([[...c.sHistory], [...c.userHistory]], [["1", "3"], ["1", "two", "3", "four"]]);
  await quiet(api, c);
  assert.deepEqual(api.list(), ["1", "two", "3", "four"]);
});

test("a filter turned on or off before Undo does not misplace it", async () => {
  const off = await opened(server({ member: ["1", "two", "3"] }));
  const back = off.historyTakeOut("two");
  off.removeNotMatchingPhrases();
  back();
  assert.deepEqual([[...off.sHistory], [...off.userHistory]], [["1", "3"], ["1", "two", "3"]]);

  const on = await opened(server({ member: ["1", "two", "3"] }));
  on.removeNotMatchingPhrases();
  const again = on.historyTakeOut("3");
  on.removeActiveFilter();
  again();
  assert.deepEqual([[...on.sHistory], [...on.userHistory]], [["1", "two", "3"], []]);
});

test("one the calculator does not have gives nothing to put back", async () => {
  const api = server();
  const c = await opened(api);
  assert.equal(c.historyTakeOut("two"), null);
  await quiet(api, c);
  assert.deepEqual(api.asked, []);
});

// ---- the places of the rows

test("the account's rows become the table's list in its order, and no more of them change than have to", () => {
  const c = calculator(server());
  let a = 7;
  const random = (n) => (a = (a * 48271) % 2147483647) % n;
  for (let round = 0; round < 400; round++) {
    let position = random(9) - 4;
    const rows = Array.from({ length: random(9) }, (_, i) => ({ id: `id ${i}`, phrase: `p${i}`, position: (position += random(3)) })); // two may share a place
    const list = rows.map((r) => r.phrase).filter(() => random(5) > 0);
    for (let i = random(4); i > 0; i--) list.splice(random(list.length + 1), 0, `new ${i}`);
    if (list.length && random(2)) list.splice(random(list.length), 0, ...list.splice(random(list.length), 1));
    const { out, put, next } = c.histSyncChange(rows, list);
    const seen = JSON.stringify({ rows, list });
    assert.deepEqual([...out].map((r) => r.phrase), rows.map((r) => r.phrase).filter((p) => !list.includes(p)), seen);
    const written = new Map([...put].map((r) => [r.phrase, r.position]));
    const after = [...rows.filter((r) => list.includes(r.phrase)), ...[...put].filter((r) => !r.id)].map((r) => ({ phrase: r.phrase, position: written.get(r.phrase) ?? r.position }));
    after.sort((x, y) => x.position - y.position); // the order of two at one place stays as it was
    assert.deepEqual(after.map((r) => r.phrase), list, seen);
    assert.deepEqual([...next].map((r) => r.phrase), list, seen);
    const alone = [...c.histSyncChange(rows, list, new Set()).put].map((r) => r.phrase);
    const stayed = c.histSyncStayed(rows.map((r) => r.phrase), list, new Set());
    assert.deepEqual(alone.filter((p) => stayed.has(p)), [], "on leaving only the rows of what was entered or moved");
  }
});
