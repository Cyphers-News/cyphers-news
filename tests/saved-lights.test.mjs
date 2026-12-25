import test from "node:test";
import assert from "node:assert/strict";
import vm from "node:vm";
import { readFileSync } from "node:fs";
import ts from "typescript";

/*
 * The little lights (community/use-personal-glow.ts): what is new lights the
 * bookmark, the one door to Saved, and a dot inside says on which tab. One
 * window here is one run of the hook; `seen` is the storage its windows share,
 * so a page dropped down over the calculator is a second window.
 */
const code = ts.transpileModule(readFileSync("src/components/community/use-personal-glow.ts", "utf8"), {
  compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS },
}).outputText;

const list = () => ({ items: [], heard: new Set(), all() { return this.items; }, subscribe(fn) { this.heard.add(fn); return () => this.heard.delete(fn); }, put(...items) { this.items = items; this.heard.forEach((fn) => fn()); } });

function member() {
  const seen = new Map();
  const windows = [];
  const savedPhrases = list(), dex = list(), kept = list();
  const open = () => {
    const lit = new Set(), handlers = new Map(), api = {};
    let cleanup;
    const window = { addEventListener: (k, f) => handlers.set(k, f), removeEventListener: (k) => handlers.delete(k) };
    const document = { ...window, documentElement: { toggleAttribute: (k, v) => (v ? lit.add(k) : lit.delete(k)), removeAttribute: (k) => lit.delete(k) } };
    const me = { lit: () => [...lit].map((k) => k.replace("data-new-", "")).sort().join(" "), handlers };
    vm.runInNewContext(code, {
      exports: api, window, document, setInterval() {}, clearInterval() {},
      localStorage: {
        getItem: (k) => seen.get(k) ?? null,
        // the browser tells every other window, never the one that wrote
        setItem: (k, v) => { const changed = seen.get(k) !== v; seen.set(k, v); if (changed) for (const w of windows) if (w !== me) w.handlers.get("storage")?.({ key: k }); },
      },
      require: () => ({ useSession: () => ({ userId: "wren" }), useEffect: (fn) => { cleanup = fn(); }, savedPhrases, dex, kept }),
    });
    me.visit = (path) => { cleanup?.(); api.usePersonalGlow(path); return me.lit(); };
    me.sawBookmarks = () => api.sawBookmarks("wren");
    windows.push(me);
    return me;
  };
  return { open, savedPhrases, dex, kept, seen };
}
const now = (ms = 0) => new Date(Date.now() + ms).toISOString();

test("a new bookmark lights the door until Saved is opened, and its dot stays until Bookmarks itself is", () => {
  const m = member(), page = m.open();
  assert.equal(page.visit("/log"), "");
  m.savedPhrases.put({ added: now(5) });
  assert.equal(page.lit(), "saved");
  assert.equal(page.visit("/saved"), "bookmark", "History is open: the door is out, the dot is on Bookmarks");
  assert.equal(page.visit("/diary"), "bookmark", "and on the other tabs' pages");
  assert.equal(page.visit("/log"), "", "but nowhere outside Saved");
  assert.equal(page.visit("/saved"), "bookmark");
  page.sawBookmarks();
  assert.equal(page.lit(), "");
  assert.equal(page.visit("/almanac"), "", "seen once, it stays out");
  m.savedPhrases.put({ added: now(50) }, { added: now(5) });
  assert.equal(page.lit(), "bookmark saved", "until the next one");
});

test("a number entered in the calculator is news on the Index, one caught elsewhere on My numbers, and each goes out on its own", () => {
  const m = member(), page = m.open();
  page.visit("/");
  page.handlers.get("cyphers:dex-entered")();
  m.dex.put({ n: 144, added: now(5) });
  assert.equal(page.lit(), "caught dex");
  assert.equal(page.visit("/saved"), "caught dex", "opening History puts neither out");
  assert.equal(page.visit("/almanac"), "caught");
  assert.equal(page.visit("/diary"), "");
  assert.equal(page.visit("/"), "");
});

test("what is opened in the panel over the calculator goes out in the bar above it, and the panel has the dots", () => {
  const m = member(), bar = m.open();
  bar.visit("/");
  bar.handlers.get("cyphers:dex-entered")();
  m.savedPhrases.put({ added: now(5) });
  assert.equal(bar.lit(), "dex saved");
  // the bookmark is pressed: the bar takes the page it shows as open, and the page loads in the frame
  bar.visit("/saved");
  const panel = m.open();
  assert.equal(panel.visit("/saved"), "bookmark dex", "the panel says where the news is");
  panel.sawBookmarks();
  assert.equal(panel.lit(), "dex");
  assert.equal(panel.visit("/almanac"), "");
  assert.equal(bar.lit(), "", "and the bar has heard it");
});

test("on a new phone what comes down from the account is not news, what is saved from then on is", () => {
  const m = member(), page = m.open();
  assert.equal(page.visit("/saved"), "");
  // the page is open before the account has answered; then the lists arrive, whole
  m.savedPhrases.put({ added: "2026-12-20T09:00:00.000Z" }, { added: "2026-11-02T09:00:00.000Z" });
  m.dex.put({ n: 144, added: "2026-12-19T09:00:00.000Z", updated: "2026-12-21T09:00:00.000Z" });
  m.kept.put({ id: "2027-01-06-lantern", updated: "2026-12-18T09:00:00.000Z" });
  assert.equal(page.lit(), "");
  assert.equal(page.visit("/log"), "");
  m.savedPhrases.put({ added: now(5) }, { added: "2026-12-20T09:00:00.000Z" });
  m.dex.put({ n: 144, updated: "2026-12-21T09:00:00.000Z" }, { n: 7, added: now(5) });
  assert.equal(page.lit(), "caught saved");
});

test("nor when Bookmarks is the first thing opened there and left before they came", () => {
  const m = member(), page = m.open();
  page.visit("/saved");
  page.sawBookmarks();
  page.visit("/diary");
  m.savedPhrases.put({ added: "2026-12-20T09:00:00.000Z" });
  assert.equal(page.lit(), "");
  m.savedPhrases.put({ added: now(5) }, { added: "2026-12-20T09:00:00.000Z" });
  assert.equal(page.lit(), "bookmark saved");
});

test("a kept date that falls today has its light on a new phone too, one kept for another day long ago has not", () => {
  const m = member(), page = m.open(), d = new Date();
  const today = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  page.visit("/log");
  m.kept.put({ id: "2019-03-04-lantern", iso: "2019-03-04", updated: "2026-11-18T09:00:00.000Z" });
  assert.equal(page.lit(), "");
  m.kept.put({ id: `${today}-lantern`, iso: today, updated: "2026-11-18T09:00:00.000Z" });
  assert.equal(page.lit(), "calendar");
  assert.equal(page.visit("/calendar"), "");
});

test("the calendar's own colours are no dates, a date kept is", () => {
  const m = member(), page = m.open();
  page.visit("/log");
  m.kept.put({ id: "b-harbour", updated: now(5) }, { id: "s-work", updated: now(5) }, { id: "c-tarot", updated: now(5) });
  assert.equal(page.lit(), "");
  m.kept.put({ id: "2026-12-25-lantern", updated: now(5) });
  assert.equal(page.lit(), "calendar");
  assert.equal(page.visit("/calendar"), "");
});

test("only times are kept, under the member's own name", () => {
  const m = member(), page = m.open();
  m.savedPhrases.put({ phrase: "river of glass", added: now() });
  page.visit("/saved");
  page.sawBookmarks();
  assert.ok([...m.seen].every(([k, v]) => k.startsWith("cyphers.seen.wren.") && /^\d+$/.test(v)), JSON.stringify([...m.seen]));
});
