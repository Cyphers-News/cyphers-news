import test from "node:test";
import assert from "node:assert/strict";
import vm from "node:vm";
import { readFileSync } from "node:fs";
import ts from "typescript";

/*
 * The number on History's tab (components/nav/saved-counts.ts): the
 * calculator's own list, or the all-time one when the member has turned that
 * on. Which of the two only the account knows, so until it has said there is
 * no number, rather than one that changes. `answer` is what the two
 * questions get.
 */
const code = ts.transpileModule(readFileSync("src/components/nav/saved-counts.ts", "utf8"), {
  compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS },
}).outputText;

const settle = () => new Promise((r) => setImmediate(r));

function browser(answer) {
  const api = {}, asked = [];
  const ask = (table) => {
    asked.push(table);
    const q = { select: () => q, eq: () => q, maybeSingle: () => q, then: (ok, no) => Promise.resolve().then(() => answer(table)).then(ok, no) };
    return q;
  };
  vm.runInNewContext(code, {
    exports: api,
    require: () => ({
      useEffect: (fn) => void fn(),
      useSyncExternalStore: (_, get) => get(),
      useCalc: () => ({ history: ["river of glass", " ", "paper moon"] }),
      useSavedPhrases: () => ["a", "b", "c"],
      useDex: () => [],
      supabaseBrowser: () => ({ from: ask }),
    }),
  });
  const see = async (tab, who = "wren") => {
    api.useSavedCounts(who, tab);
    await settle();
    return api.useSavedCounts(who, null).history;
  };
  return { api, asked, see };
}
const on = (count) => (table) => (table === "history_archives" ? { data: { user_id: "wren" }, error: null } : { count, error: null });
const off = (table) => (table === "history_archives" ? { data: null, error: null } : { count: 0, error: null });

test("without an all-time history it is the calculator's own list, blank lines apart", async () => {
  assert.equal(await browser(off).see("numbers"), 2);
});

test("an all-time history that is on is counted, an empty one too", async () => {
  assert.equal(await browser(on(12486)).see("bookmarks"), 12486);
  assert.equal(await browser(on(0)).see("bookmarks"), 0);
});

test("an answer that did not come says nothing, and the next tab asks again", async () => {
  const broken = {
    "the first question": (table) => (table === "history_archives" ? { data: null, error: { message: "no" } } : { count: 0, error: null }),
    "the second question": (table) => (table === "history_archives" ? { data: { user_id: "wren" }, error: null } : { count: null, error: { message: "no" } }),
    "a number that is missing": on(null),
    "no connection": () => { throw new TypeError("Failed to fetch"); },
  };
  for (const [what, wrong] of Object.entries(broken)) {
    let answer = wrong;
    const b = browser((table) => answer(table));
    assert.equal(await b.see("numbers"), undefined, what);
    answer = on(310);
    assert.equal(await b.see("index"), 310, what);
  }
});

test("it is asked once, not on History, which reads it itself, and not for a visitor", async () => {
  const b = browser(on(310));
  assert.equal(await b.see("history"), undefined);
  assert.equal(await b.see("index", null), undefined);
  assert.equal(b.asked.length, 0);
  await b.see("numbers");
  await b.see("index");
  assert.deepEqual(b.asked.sort(), ["history_archive_entries", "history_archives"]);
});

test("what History itself has said since is not undone by an older answer, and one member's is not the next one's", async () => {
  const b = browser(on(310));
  b.api.useSavedCounts("wren", "numbers");
  b.api.tellArchive("wren", 309);
  await settle();
  assert.equal(b.api.useSavedCounts("wren", null).history, 309);
  assert.equal(b.api.useSavedCounts("ines", null).history, undefined);
});
