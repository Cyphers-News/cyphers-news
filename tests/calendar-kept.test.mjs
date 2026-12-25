import test from "node:test";
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { registerHooks } from "node:module";
import { fileURLToPath } from "node:url";

/*
 * The calendar's colours as they are kept: rows of the kept-dates list, in a
 * browser made up here. The stores are the site's own, so their "@/…" paths
 * are found for them.
 */
const SRC = new URL("../src/", import.meta.url);
registerHooks({
  resolve(spec, context, next) {
    const base = spec.startsWith("@/") ? new URL(spec.slice(2), SRC) : /^\.\.?\//.test(spec) && context.parentURL?.startsWith(SRC.href) ? new URL(spec, context.parentURL) : null;
    if (!base) return next(spec, context);
    const found = ["", ".ts", ".tsx"].map((ext) => new URL(base.href + ext)).find((u) => /\.tsx?$/.test(u.pathname) && existsSync(fileURLToPath(u)));
    return next(found?.href ?? spec, context);
  },
});

const data = new Map();
globalThis.window = Object.assign(new EventTarget(), {
  localStorage: { getItem: (k) => data.get(k) ?? null, setItem: (k, v) => void data.set(k, String(v)), removeItem: (k) => void data.delete(k) },
});
const { isDateRow, kept, MAX_KEPT } = await import("../src/components/dates/kept-store.ts");
const { calendarLook } = await import("../src/components/year/look-store.ts");
const { draftsFrom, isKept, readTicked, readyDrafts, withDrafts, writeTicked } = await import("../src/components/year/drafts.ts");
const { createUnsaved } = await import("../src/components/year/unsaved.ts");
const { mineItems, bandsOf, squarePaint, artOf, inMonth } = await import("../src/lib/year/items.ts");
const { holidayItems } = await import("../src/lib/year/holidays.ts");
const { baseOf, contrast } = await import("../src/lib/year/look.ts");
const { writeLabel } = await import("../src/lib/year/label.ts");

const row = (id, iso, label, at = "2026-12-01T00:00:00.000Z") => ({ id, iso, label, added: at, updated: at });
const start = (...rows) => kept.replace(rows);
const labels = () => Object.fromEntries(kept.all().map((r) => [r.id, r.label]));
const brandRows = () => kept.all().filter((r) => r.id.startsWith("b-"));

/** What the account sync does with two devices' rows: for each id the newer stamp, and a row only one of them has comes along. */
const merge = (a, b) => {
  const by = new Map(a.map((r) => [r.id, r]));
  for (const r of b) if (!by.has(r.id) || r.updated > by.get(r.id).updated) by.set(r.id, r);
  return [...by.values()];
};

test("the colours' rows are told from the dates, whatever ids those have", () => {
  for (const id of ["b-k7q", "s-look", "c-0b0f"]) assert.equal(isDateRow(id), false, id);
  for (const id of ["n-1", "y-1", "7f3c-11", "b0a1c2d3-1111-4222-8333-444455556666", "c1", "s", ""]) assert.equal(isDateRow(id), true, id);
});

test("a mode, a kit and the switch are one row that keeps its day", () => {
  start(row("n-1", "2026-12-26", "10:00 Northlight stream"));
  assert.equal(calendarLook.now().chosen, false);
  assert.equal(calendarLook.now().mode, "cyphers");
  assert.equal(calendarLook.set({ mode: "guy" }).error, undefined);
  assert.equal(labels()["s-look"], "guy racing fx");
  assert.equal(calendarLook.now().chosen, true);
  const first = kept.all().find((r) => r.id === "s-look");
  calendarLook.set({ kit: "steel" });
  calendarLook.set({ fx: false });
  const later = kept.all().find((r) => r.id === "s-look");
  assert.equal(later.label, "guy steel still");
  assert.equal(later.iso, first.iso);
  assert.ok(later.updated > first.updated);
  // the notes are as they were, and the next mode starts on its own first kit
  assert.equal(labels()["n-1"], "10:00 Northlight stream");
  calendarLook.set({ mode: "girl" });
  assert.equal(labels()["s-look"], "girl candy still");
});

test("undoing the very first choice asks again", () => {
  start();
  const { undo } = calendarLook.set({ mode: "girl" });
  undo();
  assert.equal(calendarLook.now().chosen, false);
  assert.equal(calendarLook.now().mode, "cyphers");
});

test("brands go in together, once each, and move with the kit unless their colour is their own", () => {
  start();
  calendarLook.set({ mode: "girl", kit: "candy" });
  assert.equal(calendarLook.addBrands([{ name: "Northlight", colour: "#ff2f92" }, { name: " Harbour  Coffee ", colour: "#22b8ff" }, { name: "", colour: "#22b8ff" }, { name: "Bad", colour: "red" }]).error, undefined);
  assert.deepEqual(calendarLook.now().brands.map((b) => [b.name, b.colour]), [["Northlight", "#ff2f92"], ["Harbour Coffee", "#22b8ff"]]);
  calendarLook.setBrand(calendarLook.now().brands[0].key, { colour: "#123456" });
  calendarLook.set({ kit: "ballet" });
  assert.deepEqual(calendarLook.now().brands.map((b) => b.colour), ["#123456", "#90d193"]);
  calendarLook.set({ mode: "guy" });
  assert.deepEqual(calendarLook.now().brands.map((b) => b.colour), ["#123456", "#ecff3a"]);
});

test("a brand they have is never written over by adding its name again", () => {
  start();
  calendarLook.addBrands([{ name: "Northlight", colour: "#8a5a2b" }]);
  const before = kept.all();
  // alone it says so; among new ones the new ones go in and theirs stays as it is
  assert.equal(calendarLook.addBrands([{ name: " NORTHLIGHT ", colour: "#ff2f92" }]).error, "You already have Northlight.");
  assert.equal(kept.all(), before);
  assert.equal(calendarLook.addBrands([{ name: "northlight", colour: "#ff2f92" }, { name: "Harbour Coffee", colour: "#22b8ff" }]).error, undefined);
  assert.deepEqual(calendarLook.now().brands.map((b) => [b.name, b.colour]), [["Northlight", "#8a5a2b"], ["Harbour Coffee", "#22b8ff"]]);
});

test("brands added in one press keep their order when the account hands them back", () => {
  start();
  const names = ["Northlight", "Harbour Coffee", "Lantern Books", "Juniper Hall", "Quiet Pines"];
  calendarLook.addBrands(names.map((name, i) => ({ name, colour: ["#fb1a1c", "#ecff3a", "#0f7d50", "#41e8fb", "#2348a7"][i] })));
  // it sorts them by when they were added, and those with the same stamp by their key
  const back = [...kept.all()].sort((a, b) => a.added.localeCompare(b.added) || a.id.localeCompare(b.id));
  assert.equal(new Set(back.map((r) => r.added)).size, names.length);
  kept.replace(back);
  assert.deepEqual(calendarLook.now().brands.map((b) => b.name), names);
});

test("a brand added on two devices is renamed, recoloured and removed as the one brand it is", () => {
  const twins = () => start(row("b-a1a", "2026-12-24", "#ff2f92 Northlight"), row("b-b2b", "2026-12-24", "#ff2f92 northlight", "2026-12-02T00:00:00.000Z"));
  twins();
  let [north] = calendarLook.now().brands;
  assert.deepEqual([north.key, north.also], ["b2b", ["a1a"]]);
  const { undo } = calendarLook.setBrand(north.key, { name: "Northlight Live" });
  assert.deepEqual(calendarLook.now().brands.map((b) => b.name), ["Northlight Live"]);
  undo();
  assert.equal(calendarLook.now().brands.length, 1);
  calendarLook.setBrand(calendarLook.now().brands[0].key, { colour: "#000000" });
  assert.deepEqual(brandRows().map((r) => r.label.slice(0, 7)), ["#000000", "#000000"]);
  // a kit takes both along, or the one left behind would win one day with the old colour
  twins();
  calendarLook.set({ mode: "girl" });
  calendarLook.setBrand(calendarLook.now().brands[0].key, { colour: "#ff2f92" });
  calendarLook.set({ kit: "ballet" });
  assert.deepEqual(brandRows().map((r) => r.label.slice(0, 7)), ["#d6336c", "#d6336c"]);
  [north] = calendarLook.now().brands;
  calendarLook.removeBrand(north);
  assert.deepEqual(calendarLook.now().brands, []);
});

test("names found in the notes are guesses until they are kept, and then keep the key a note may wear already", () => {
  start();
  calendarLook.set({ mode: "guy" });
  const notes = ["Northlight stream", "Northlight edit", "Harbour Coffee launch", "Olly football", "Olly dentist"];
  const drafts = draftsFrom(calendarLook.now(), notes);
  assert.deepEqual(drafts.map((d) => [d.name, d.on]), [["Northlight", true], ["Harbour Coffee", true]]);
  assert.equal(new Set(drafts.map((d) => d.key)).size, 2);
  assert.equal(new Set(drafts.map((d) => d.colour)).size, 2);
  // the calendar wears them, and nothing has been kept
  assert.deepEqual(withDrafts(calendarLook.now(), drafts).map((b) => b.name), ["Northlight", "Harbour Coffee"]);
  assert.equal(brandRows().length, 0);
  calendarLook.addBrands([drafts[0]]);
  const now = calendarLook.now();
  assert.equal(now.brands[0].key, drafts[0].key);
  assert.deepEqual(readyDrafts(now, drafts).map((d) => d.name), ["Harbour Coffee"]);
  assert.deepEqual(withDrafts(now, drafts).map((b) => b.name), ["Northlight", "Harbour Coffee"]);
  // from the second time on a found name is only offered
  assert.deepEqual(draftsFrom(now, notes).map((d) => [d.name, d.on]), [["Harbour Coffee", false]]);
  // no name yet, or not ticked: nothing to keep
  assert.deepEqual(readyDrafts(now, [{ key: "z9z", name: "  ", colour: "#fb1a1c", on: true, found: false }, { ...drafts[1], on: false }]), []);
});

test("Colours left open comes back with the same guesses ticked, each in its colour, and no others", () => {
  const notes = ["Northlight stream", "Northlight call", "Harbour Coffee launch", "Harbour Coffee tasting", "Lantern Books draft due", "Lantern Books call"];
  const worn = (drafts) => readyDrafts(calendarLook.now(), drafts).map((d) => `${d.name} ${d.colour}`).sort();
  /** The page is left with these drafts and opened again. */
  const reload = (drafts) => {
    writeTicked(readyDrafts(calendarLook.now(), drafts));
    return draftsFrom(calendarLook.now(), notes, readTicked());
  };
  const begin = (...rows) => {
    start(row("s-look", "2026-12-25", "guy racing fx"), ...rows);
    return draftsFrom(calendarLook.now(), notes);
  };
  // one of three is given a colour of its own, which keeps it: the other two stay as they were
  let drafts = begin();
  assert.equal(worn(drafts).length, 3);
  calendarLook.addBrands([{ ...drafts.find((d) => d.name === "Harbour Coffee"), colour: "#ff8a1e" }]);
  assert.equal(worn(drafts).length, 2);
  assert.deepEqual(worn(reload(drafts)), worn(drafts));
  // one is unticked the first time: it stays unticked
  drafts = begin().map((d) => (d.name === "Lantern Books" ? { ...d, on: false } : d));
  assert.deepEqual(worn(reload(drafts)), worn(drafts));
  assert.deepEqual(reload(drafts).map((d) => d.name).sort(), drafts.map((d) => d.name).sort(), "still offered");
  // with a brand already, later guesses come unticked, and one of them is ticked
  drafts = begin(row("b-a1a", "2026-12-25", "#22b8ff Northlight")).map((d) => (d.name === "Harbour Coffee" ? { ...d, on: true } : d));
  assert.equal(worn(drafts).length, 1);
  assert.deepEqual(worn(reload(drafts)), worn(drafts));
  // one still offered takes neither a brand's colour nor a ticked one's
  assert.equal(new Set(["#22b8ff", ...reload(drafts).map((d) => d.colour)]).size, 3);
  // they were kept on another device meanwhile, or the notes are someone else's: nothing is waiting
  writeTicked(readyDrafts(calendarLook.now(), drafts));
  calendarLook.addBrands([{ name: "Harbour Coffee", colour: "#ff8a1e" }]);
  assert.deepEqual(worn(draftsFrom(calendarLook.now(), notes, readTicked())), []);
  start();
  assert.deepEqual(worn(draftsFrom(calendarLook.now(), ["Quill Studio launch", "Quill Studio call"], readTicked())), []);
  writeTicked([]);
  assert.equal(data.has("cyphers.year.ticked.v1"), false);
});

test("what this browser remembers of the ticked guesses is checked before it reaches the page", () => {
  for (const junk of ["", "{", "null", "7", '{"name":"x"}', '[null, 3, "x", {"name":7,"colour":"#ff0000"}, {"name":" ","colour":"#ff0000"}, {"name":"Northlight","colour":"red;position:fixed"}, {"colour":"#ff0000"}]']) {
    data.set("cyphers.year.ticked.v1", junk);
    assert.deepEqual(readTicked(), [], junk);
  }
  data.set("cyphers.year.ticked.v1", JSON.stringify([{ name: "  North   light ", colour: "#ff0000", more: 1 }]));
  assert.deepEqual(readTicked(), [{ name: "North light", colour: "#ff0000" }]);
  data.delete("cyphers.year.ticked.v1");
});

test("a guess kept in another tab is a brand here too, not a second one of the same name", () => {
  start(row("s-look", "2026-12-25", "guy racing fx"));
  const drafts = draftsFrom(calendarLook.now(), ["Northlight stream", "Northlight call", "Harbour Coffee launch"]);
  assert.deepEqual(drafts.map((d) => d.name), ["Northlight", "Harbour Coffee"]);
  // the other tab gave it a key of its own
  calendarLook.addBrands([{ key: "z9z", name: "NORTHLIGHT", colour: "#22b8ff" }]);
  const now = calendarLook.now();
  assert.notEqual(drafts[0].key, "z9z");
  assert.deepEqual(drafts.map((d) => isKept(now, d)), [true, false]);
  assert.deepEqual(readyDrafts(now, drafts).map((d) => d.name), ["Harbour Coffee"]);
  assert.deepEqual(withDrafts(now, drafts).map((b) => b.name), ["NORTHLIGHT", "Harbour Coffee"]);
  assert.equal(calendarLook.addBrands(readyDrafts(now, drafts)).error, undefined);
  // a new one with no name yet is not taken for a brand
  assert.equal(isKept(now, { key: "y8y", name: "", colour: "#22b8ff", on: true, found: false }), false);
});

test("a key that a brand has already is not used twice", () => {
  start();
  calendarLook.addBrands([{ key: "a1a", name: "Northlight", colour: "#ff2f92" }]);
  assert.equal(calendarLook.now().brands[0].key, "a1a");
  calendarLook.addBrands([{ key: "a1a", name: "Harbour Coffee", colour: "#22b8ff" }]);
  const [north, harbour] = calendarLook.now().brands;
  assert.deepEqual([north.name, harbour.name], ["Northlight", "Harbour Coffee"]);
  assert.notEqual(harbour.key, "a1a");
});

test("words typed on a day wait there until they are added, cleared or cancelled", () => {
  const unsaved = createUnsaved();
  assert.equal(unsaved.of("2026-12-26").text, "");
  unsaved.keep("2026-12-26", { text: "Northlight str", yearly: true, mark: { fx: "s" }, until: "2026-12-28" });
  assert.deepEqual(unsaved.of("2026-12-26"), { text: "Northlight str", yearly: true, mark: { fx: "s" }, until: "2026-12-28", editor: null });
  assert.equal(unsaved.of("2026-12-27").text, "");
  unsaved.keep("2026-12-26", { text: "", mark: undefined });
  // the box is empty again: nothing waits, not even the last day it was to run to
  assert.deepEqual(unsaved.of("2026-12-26"), { text: "", yearly: false, mark: undefined, until: null, editor: null });
  const editor = { text: "Long one", time: "", kind: "note", until: "", detail: "" };
  unsaved.keep("2026-12-26", { editor });
  assert.equal(unsaved.of("2026-12-26").editor, editor);
  unsaved.keep("2026-12-26", { editor: null });
  assert.equal(unsaved.of("2026-12-26").editor, null);
});

test("a brand's name and colour change on their own row; a name twice or none at all is refused in plain words", () => {
  start();
  calendarLook.addBrands([{ name: "Northlight", colour: "#ff2f92" }, { name: "Harbour", colour: "#22b8ff" }]);
  const [north, harbour] = calendarLook.now().brands;
  calendarLook.setBrand(north.key, { name: "Northlight Live" });
  calendarLook.setBrand(north.key, { colour: "#000000" });
  assert.deepEqual(calendarLook.now().brands[0], { key: north.key, name: "Northlight Live", colour: "#000000" });
  assert.equal(calendarLook.setBrand(harbour.key, { name: "northlight live" }).error, "You already have Northlight Live.");
  assert.equal(calendarLook.setBrand(harbour.key, { name: "  " }).error, "A brand needs a name.");
  calendarLook.setBrand(harbour.key, { colour: "url(x)" });
  assert.equal(calendarLook.now().brands[1].colour, "#22b8ff");
  assert.equal(brandRows().length, 2);
});

test("24 brands at most, and it says so", () => {
  start();
  const many = Array.from({ length: 25 }, (_, i) => ({ name: `Brand ${i}`, colour: "#ff2f92" }));
  assert.match(calendarLook.addBrands(many).error, /^24 brands is the most/);
  assert.equal(brandRows().length, 0);
  assert.equal(calendarLook.addBrands(many.slice(0, 24)).error, undefined);
  assert.match(calendarLook.addBrands([{ name: "One more", colour: "#ff2f92" }]).error, /^24 brands is the most/);
  // the ones they have still change
  assert.equal(calendarLook.setBrand(calendarLook.now().brands[3].key, { colour: "#22b8ff" }).error, undefined);
  assert.equal(calendarLook.now().brands.length, 24);
});

test("with the account's 500 rows full it says so and changes nothing", () => {
  start(...Array.from({ length: MAX_KEPT }, (_, i) => row(`n-${i}`, "2026-12-26", "x")));
  const before = kept.all();
  assert.match(calendarLook.set({ mode: "girl" }).error, /full/);
  assert.match(calendarLook.addBrands([{ name: "Northlight", colour: "#ff2f92" }]).error, /full/);
  assert.match(calendarLook.setPlan("p1", { fx: "s" }).error, /full/);
  assert.equal(kept.all(), before);
  // a row that is there already still changes
  kept.replace([...before.slice(1), row("s-look", "2026-12-24", "girl candy fx")]);
  assert.equal(calendarLook.set({ mode: "guy" }).error, undefined);
});

test("a brand taken away comes back with Undo, under the same key, and a new one never takes its key", () => {
  start();
  calendarLook.addBrands([{ name: "Northlight", colour: "#ff2f92" }]);
  const [north] = calendarLook.now().brands;
  const { undo } = calendarLook.removeBrand(north);
  assert.deepEqual(calendarLook.now().brands, []);
  assert.deepEqual(brandRows().map((r) => r.label), [""]);
  undo();
  assert.deepEqual(calendarLook.now().brands, [north]);
  calendarLook.removeBrand(north);
  calendarLook.addBrands([{ name: "Harbour", colour: "#22b8ff" }]);
  assert.notEqual(calendarLook.now().brands[0].key, north.key);
});

test("emptied brand rows don't pile up", () => {
  start();
  for (let i = 0; i < 40; i++) {
    calendarLook.addBrands([{ name: `Brand ${i}`, colour: "#ff2f92" }]);
    calendarLook.removeBrand(calendarLook.now().brands[0]);
  }
  assert.equal(brandRows().length, 24);
});

test("two devices: the later change wins, and a brand taken away on one goes on the other", () => {
  start();
  calendarLook.set({ mode: "girl" });
  calendarLook.addBrands([{ name: "Northlight", colour: "#ff2f92" }, { name: "Harbour", colour: "#22b8ff" }]);
  const computer = kept.all();
  // the phone has the same list, then changes it: another mode, one brand gone, one in its own colour
  const [north, harbour] = calendarLook.now().brands;
  calendarLook.set({ mode: "guy" });
  calendarLook.removeBrand(north);
  calendarLook.setBrand(harbour.key, { colour: "#000000" });
  const phone = kept.all();
  for (const both of [merge(computer, phone), merge(phone, computer)]) {
    kept.replace(both);
    assert.equal(calendarLook.now().mode, "guy");
    assert.deepEqual(calendarLook.now().brands.map((b) => [b.name, b.colour]), [["Harbour", "#000000"]]);
  }
});

test("a device whose clock runs behind still wins with its own later change", () => {
  start(row("s-look", "2026-12-24", "girl candy fx", "2099-01-01T00:00:00.000Z"));
  calendarLook.set({ mode: "guy" });
  assert.ok(kept.all()[0].updated > "2099-01-01T00:00:00.000Z");
});

test("a plan's own look: put, undone, and gone with the plan", () => {
  start();
  assert.equal(calendarLook.setPlan("p1", undefined).error, undefined);
  assert.equal(kept.all().length, 0);
  const { undo } = calendarLook.setPlan("p1", { colour: "#ff5fae", fx: "l" });
  assert.equal(labels()["c-p1"], "◈#ff5fae*l");
  assert.deepEqual(calendarLook.now().plans.get("p1"), { colour: "#ff5fae", fx: "l" });
  undo();
  assert.equal(calendarLook.now().plans.size, 0);
  calendarLook.setPlan("p1", { fx: "l" });
  const back = calendarLook.dropPlan("p1");
  assert.equal(kept.all().length, 0);
  back();
  assert.deepEqual(calendarLook.now().plans.get("p1"), { fx: "l" });
  assert.equal(typeof calendarLook.dropPlan("no such plan"), "function");
});

test("moving a note keeps its look", () => {
  start(row("n-1", "2026-12-26", "◈#ff5fae*s 10:00 Northlight stream"));
  kept.redate("n-1", "2026-12-28");
  assert.equal(kept.all()[0].label, "◈#ff5fae*s 10:00 Northlight stream");
});

// ---- what the calendar draws from it -------------------------------------------------

const goal = (id, title, targetDate) => ({ id, title, note: "", targetDate, createdAt: "", updatedAt: "", doneAt: null, checkins: [] });

test("notes, yearly notes, kept dates and plans wear their brand's colour and play their animation; birthdays stay gold", () => {
  start();
  calendarLook.set({ mode: "guy" });
  calendarLook.addBrands([{ name: "Northlight", colour: "#fb1a1c" }, { name: "Harbour Coffee", colour: "#ecff3a" }]);
  const [, coffee] = calendarLook.now().brands;
  calendarLook.setPlan("p2", { colour: "#ffffff", fx: "n" });
  const rows = [
    row("n-1", "2026-12-26", "10:00 Northlight stream"),
    row("n-2", "2026-12-26", "Dentist"),
    row("n-3", "2026-12-26", writeLabel("Northlight edit", undefined, undefined, { brand: coffee.key, fx: "p" })),
    row("y-4", "2020-12-26", "Harbour Coffee launch"),
    row("55aa", "2026-12-26", "Northlight began"),
  ];
  const people = [{ id: "x", birth: { date: "1990-12-26", name: "Ada" } }];
  const items = mineItems(rows, [goal("p1", "Harbour Coffee site", "2026-12-26"), goal("p2", "Northlight launch", "2026-12-26")], people, "2026-12-01", "2026-12-31", calendarLook.now());
  const of = (key) => {
    const { title, colour, brand, fx } = items.find((i) => i.key === key);
    return [title, colour, brand, fx];
  };
  assert.deepEqual(of("kept:n-1"), ["Northlight stream", "#fb1a1c", "Northlight", "stream"]);
  assert.deepEqual(of("kept:n-2"), ["Dentist", "#3f8cff", undefined, undefined]);
  assert.deepEqual(of("kept:n-3"), ["Northlight edit", "#ecff3a", "Harbour Coffee", "party"]);
  assert.deepEqual(of("kept:y-4:2026"), ["Harbour Coffee launch", "#ecff3a", "Harbour Coffee", "launch"]);
  assert.deepEqual(of("kept:55aa"), ["Northlight began", "#fb1a1c", "Northlight", undefined]);
  assert.deepEqual(of("goal:p1"), ["Harbour Coffee site", "#ecff3a", "Harbour Coffee", undefined]);
  assert.deepEqual(of("goal:p2"), ["Northlight launch", "#ffffff", undefined, undefined]);
  assert.deepEqual(of("person:x:2026"), ["Ada's birthday", "#ffd65c", undefined, "birthday"]);
  // five colours that day: four bands, the birthday's first
  assert.deepEqual(bandsOf(items).map((b) => b.colour), ["#ffd65c", "#fb1a1c", "#3f8cff", "#ecff3a"]);
  assert.equal(artOf(items).length, 2);
});

test("a day's square: one colour or hard bands, faded in the colour itself once the day has gone", () => {
  assert.equal(squarePaint([]), null);
  const one = squarePaint([{ kind: "note", colour: "#000000" }]);
  assert.deepEqual(one, { image: "linear-gradient(#000000, #000000)", colour: "#000000", ink: "#ffffff", many: false });
  const two = squarePaint([{ kind: "note", colour: "#ffffff" }, { kind: "sky", colour: "#9cc8ff" }]);
  assert.equal(two.image, "linear-gradient(135deg, #ffffff 0.0% 50.0%, #9cc8ff 50.0% 100.0%)");
  assert.equal(two.many, true);
  const gone = squarePaint([{ kind: "note", colour: "#ff8fc8" }], true);
  const faded = /#[0-9a-f]{6}/.exec(gone.image)[0];
  assert.notEqual(faded, "#ff8fc8");
  assert.ok(contrast(faded, gone.ink) >= 4.5);
});

test("the key under the month: the brands it holds, each once, and only what that month has", () => {
  start();
  calendarLook.set({ mode: "guy" });
  calendarLook.addBrands([{ name: "Northlight", colour: "#fb1a1c" }, { name: "Harbour Coffee", colour: "#ecff3a" }, { name: "Lantern Books", colour: "#148a57" }]);
  const now = calendarLook.now();
  const rows = [
    row("n-1", "2026-12-26", "Northlight stream"),
    row("n-2", "2026-12-27", "Northlight edit"),
    row("n-3", "2026-12-28", writeLabel("Harbour Coffee week", undefined, "2026-12-31")),
    row("n-4", "2027-01-02", "Lantern Books draft"),
    row("n-5", "2026-12-29", writeLabel("Poster", undefined, undefined, { colour: "#ffffff" })),
  ];
  const byDay = new Map();
  for (const i of mineItems(rows, [], [{ id: "x", birth: { date: "1990-12-18", name: "Ada" } }], "2026-11-30", "2027-01-03", now)) byDay.set(i.day, [...(byDay.get(i.day) ?? []), i]);
  assert.deepEqual(inMonth(byDay, "2026-12", baseOf("guy")), {
    brands: [{ name: "Northlight", colour: "#fb1a1c" }, { name: "Harbour Coffee", colour: "#ecff3a" }],
    own: false,
    birthday: true,
    sky: false,
    bars: true,
  });
  // January has only the draft, and nothing in the mode's own colour until something is written that belongs to no brand
  assert.deepEqual(inMonth(byDay, "2027-01", baseOf("guy")), { brands: [{ name: "Lantern Books", colour: "#148a57" }], own: false, birthday: false, sky: false, bars: false });
  byDay.set("2027-01-01", mineItems([row("n-6", "2027-01-01", "Dentist")], [], [], "2027-01-01", "2027-01-31", now));
  assert.equal(inMonth(byDay, "2027-01", baseOf("guy")).own, true);
});

test("the calendar's own holidays bring theirs", () => {
  const by = Object.fromEntries(holidayItems("2026-01-01", "2026-12-31").map((h) => [h.day, h.fx]));
  assert.equal(by["2026-12-25"], "snow");
  assert.equal(by["2026-02-14"], "hearts");
  assert.equal(by["2026-10-31"], "spooks");
  assert.equal(by["2026-11-05"], "fireworks");
  assert.equal(by["2026-03-17"], "shamrocks");
  assert.equal(by["2026-04-05"], "easter");
  assert.equal(by["2026-05-04"], undefined);
});
