import test from "node:test";
import assert from "node:assert/strict";
import vm from "node:vm";
import { createRequire } from "node:module";
import { readFileSync } from "node:fs";
import ts from "typescript";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";

/*
 * What Saved draws, and for whom. Who is signed in is known to the browser
 * only, and can change under an open page (logging out in another tab), so
 * each of its pages has to be right for a member, for a visitor and for the
 * moment before that is known. The real components are drawn here, on what
 * `given` says; everything they stand on that is not Saved's own draws
 * nothing.
 */
const real = createRequire(import.meta.url);
const OWN = {
  SavedGuest: "src/components/nav/SavedGuest.tsx",
  SavedEmpty: "src/components/nav/SavedEmpty.tsx",
  "saved-tabs": "src/components/nav/saved-tabs.ts",
  "saved-words": "src/components/nav/saved-words.ts",
};
const names = new Proxy({}, { get: (_, key) => (key === "__esModule" ? false : String(key)) });

/** Draws one component. `links` are the links it drew, with what each does when it is pressed; `given.effects` has it do what it does once it is on the page. */
function draw(file, part, given, props = {}) {
  const links = [];
  const Link = (p) => {
    links.push(p);
    return createElement("a", { href: p.href, "aria-current": p["aria-current"] }, p.children);
  };
  const stand = new Proxy({}, { get: (_, key) => (key === "__esModule" ? true : (given[key] ?? (() => null))) });
  const load = (path) => {
    const code = ts.transpileModule(readFileSync(path, "utf8"), {
      compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true },
    }).outputText;
    const api = {};
    const ask = (name) => {
      if (name === "react" && given.effects) return { ...real("react"), useEffect: (then) => void then() };
      if (/^react(\/|$)/.test(name)) return real(name);
      if (name === "next/link") return { __esModule: true, default: Link };
      if (/\.css$|\/form-styles$/.test(name)) return names;
      const own = OWN[name.split("/").at(-1)];
      return own ? load(own) : stand;
    };
    vm.runInNewContext(code, { exports: api, require: ask, encodeURIComponent, URLSearchParams, URL, window: given.window });
    return api;
  };
  const html = renderToStaticMarkup(createElement(load(file)[part], props));
  return { html, links };
}
const who = (status) => ({ useSession: () => ({ status, userId: status === "in" ? "wren" : null }) });
const at = (address) => ({ useOwnParams: () => new URL(address, "http://127.0.0.1").searchParams });
const wayIn = (address) => `href="/login?next=${encodeURIComponent(address)}"`;

// ---- logged out in another tab: My numbers became a page with nothing on it (seen 24 Dec)

const numbers = (status, member) => draw(OWN.SavedGuest, "SavedGuest", who(status), { tab: "numbers", member }).html;

test("My numbers, open when its member logs out in another tab, says what it is and how to get in", () => {
  assert.equal(numbers("in", true), "", "a member sees the book itself");
  assert.equal(numbers("loading", true), "", "nor does it flash by before the book");
  const after = numbers("out", true);
  assert.match(after, /Keep your own numbers/);
  assert.ok(after.includes(wayIn("/diary")), after);
  assert.equal(draw("src/components/dex/DexTabs.tsx", "DexTabs", { ...who("out"), ...at("/diary") }).html, "", "and the book is gone");
});

test("a visitor has it with the page, before the browser has read who is signed in", () => {
  assert.equal(numbers("loading", false), numbers("out", false));
});

test("each tab of phrases says so too, and logging in comes back to that very tab", () => {
  for (const address of ["/saved", "/saved?view=published", "/saved?view=bookmarks"]) {
    const { html } = draw("src/components/legion/SavedList.tsx", "SavedList", { ...who("out"), ...at(address) });
    assert.match(html, /You are logged out/, address);
    assert.ok(html.includes(wayIn(address)), html);
  }
});

// ---- the head: a member's six tabs, a visitor's two, and never the other's first

const head = (status, address, more = {}) =>
  draw("src/components/nav/SavedPlace.tsx", "SavedPlace", { useSavedCounts: () => ({ history: 12480, bookmarks: 5 }), ...who(status), ...at(address), ...more }, { page: address.split("?")[0] });
const titles = (html) => [...html.matchAll(/<h1[^>]*>([^<]*)<\/h1>/g)].map((m) => m[1]);
const lit = (links) => links.filter((l) => l["aria-current"]).map((l) => l.href);

test("a member has the same title and six tabs on every page, the one that is open lit", () => {
  for (const address of ["/saved", "/saved?view=published", "/saved?view=bookmarks", "/diary", "/almanac", "/almanac?view=cyphers"]) {
    const { html, links } = head("in", address);
    assert.deepEqual(titles(html), ["Saved"], address);
    assert.equal(links.length, 6);
    assert.deepEqual(lit(links), [address]);
  }
  assert.match(head("in", "/saved").html, /12,480.*12k/, "a big count is there whole and short");
});

test("a visitor has the page's own name and the two tabs that are open to everyone", () => {
  for (const [address, title, on] of [["/almanac", "Index", ["/almanac"]], ["/almanac?view=cyphers", "Index", ["/almanac?view=cyphers"]], ["/diary", "My numbers", []], ["/saved?view=bookmarks", "Saved", []]]) {
    const { html, links } = head("out", address);
    assert.deepEqual(titles(html), [title], address);
    assert.deepEqual(links.map((l) => l.href), ["/almanac", "/almanac?view=cyphers"]);
    assert.deepEqual(lit(links), on);
  }
});

test("until it is known who is here both heads are ready where either can be, with one heading", () => {
  for (const [address, links, title] of [["/almanac", 8, "Index"], ["/diary", 8, "My numbers"], ["/saved", 6, "Saved"]]) {
    const wait = head("loading", address);
    assert.equal(wait.links.length, links, address);
    assert.deepEqual(titles(wait.html), [title]);
    assert.match(wait.html, /data-who="loading"/, "the stylesheet shows neither until the top bar has said it");
  }
});

// ---- over the calculator each tab left a press on Back that did nothing, and a reload forgot the tab

test("over the calculator a tab takes the last one's place, on a page of its own it is one more step back", () => {
  for (const over of [true, false]) {
    const did = [];
    const window = { location: { href: "http://127.0.0.1/saved?view=published&draft=calculator#x" }, history: { replaceState: (_, __, to) => did.push(`in place ${to.pathname}${to.search}`), pushState: (_, __, to) => did.push(`a step ${to.pathname}${to.search}`) } };
    const { links } = head("in", "/saved?view=published", { window, calcUnderneath: () => (over ? {} : null), useRouter: () => ({ replace: (to) => did.push(`in place ${to}`) }) });
    const press = (href, keys = {}) => links.find((l) => l.href === href).onClick({ detail: 1, preventDefault: () => did.push("ours"), ...keys });
    press("/saved?view=bookmarks");
    press("/diary");
    press("/saved?view=bookmarks", { metaKey: true });
    const same = `${over ? "in place" : "a step"} /saved?view=bookmarks&draft=calculator`;
    assert.deepEqual(did, over ? ["ours", same, "ours", "in place /diary"] : ["ours", same]);
  }
});

test("and the address of the window under it goes along, so a reload opens the tab that shows", () => {
  const outer = [];
  const window = { top: { history: { state: { calcPanel: 1 }, replaceState: (state, _, to) => outer.push([state.calcPanel, to]) } } };
  for (const over of [true, false]) for (const address of ["/saved?view=published", "/almanac?view=cyphers"]) head("in", address, { effects: true, window, calcUnderneath: () => (over ? {} : null) });
  assert.deepEqual(outer, [[1, "/saved?view=published"], [1, "/almanac?view=cyphers"]]);
});

// ---- what a tab promises is there

test("My numbers says how many are caught and leads to them, for they are under everything else", () => {
  const book = (caught, sightings) => draw("src/components/dex/DexTabs.tsx", "DexTabs", { ...who("in"), ...at("/diary"), useDex: () => Array(caught).fill({}), useLog: () => Array(sightings).fill({}) }).html;
  assert.match(book(4, 0), /<a href="#caught"[^>]*>Caught numbers<b>4<\/b>/);
  assert.match(book(4, 0), /<section id="caught"/);
  assert.match(book(0, 8), /href="#caught"/, "nor is the box for the first one, a long way down");
  assert.doesNotMatch(book(0, 2), /href="#caught"/);
});

test("the box to publish is folded over the lists until it is asked for, or the calculator has sent its phrase", () => {
  const given = { useCalc: () => ({ enabled: [], history: ["river of glass"], newestFirst: true }), cyphersNamed: () => [], CYPHER_BY_NAME: new Map(), usePhraseArchive: () => ({ archive: null, busy: false, error: false }), useSavedPhrases: () => [], useListSync: () => ({ status: "ready" }) };
  const box = (address) => draw("src/components/legion/SavedList.tsx", "SavedList", { ...given, ...who("in"), ...at(address) }).html;
  for (const address of ["/saved", "/saved?view=bookmarks"]) {
    assert.match(box(address), /aria-expanded="false"/, address);
    assert.doesNotMatch(box(address), /data-open/);
  }
  assert.match(box("/saved?draft=calculator"), /data-open.*aria-expanded="true"/);
});
