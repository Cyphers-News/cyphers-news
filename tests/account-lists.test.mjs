import test from "node:test";
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { registerHooks } from "node:module";
import { fileURLToPath } from "node:url";

/*
 * The lists saved to the member's account, with more than one tab, device or
 * member at them. The stores and the sync are the site's own; the browser's
 * storage and the account's table are made up here. Each tab has the site's
 * modules to itself (?tab=), they share the storage, and each hears of what
 * another one writes, as in a browser.
 */
const SRC = new URL("../src/", import.meta.url);
registerHooks({
  resolve(spec, context, next) {
    if (spec === "@/lib/supabase/client") return { url: "data:text/javascript,export const supabaseBrowser = () => globalThis.account;", shortCircuit: true };
    const ours = context.parentURL?.startsWith(SRC.href);
    const base = spec.startsWith("@/") ? new URL(spec.slice(2), SRC) : spec.startsWith(SRC.href) ? new URL(spec) : /^\.\.?\//.test(spec) && ours ? new URL(spec, context.parentURL) : null;
    if (!base) return next(spec, context);
    const tab = base.search || new URL(context.parentURL).search;
    base.search = "";
    const found = ["", ".ts", ".tsx"].map((ext) => new URL(base.href + ext)).find((u) => /\.tsx?$/.test(u.pathname) && existsSync(fileURLToPath(u)));
    return next(found ? found.href + tab : spec, context);
  },
});

const data = new Map();
/** How long until a tab hears of what another one wrote: a busy one can hear of it late. */
let hears = 2;
const browser = Object.assign(new EventTarget(), {
  localStorage: {
    getItem: (k) => data.get(k) ?? null,
    setItem(k, v) {
      data.set(k, String(v));
      realTimeout(() => browser.dispatchEvent(Object.assign(new Event("storage"), { key: k })), hears);
    },
    removeItem: (k) => void data.delete(k),
  },
});
globalThis.window = browser;

/** The account's table of saved reports, for whoever is logged in; `slow` is how long it takes to answer. */
const rows = new Map();
let member = "juno";
let slow = 0;
const answer = async (value) => (slow && (await wait(slow)), value);
globalThis.account = {
  from() {
    const takes = slow;
    const back = async (value) => (takes && (await wait(takes)), value);
    return {
      select() {
        let uid = "";
        let after = "";
        const found = (which) => back({ data: [...rows.values()].filter((r) => r.user_id === uid && uid === member && which(r.id)).map((r) => ({ ...r })), error: null });
        const q = {
          eq: (_, v) => ((uid = v), q),
          gt: (_, v) => ((after = v), q),
          order: () => q,
          limit: () => found((id) => id > after),
          in: (_, ids) => found((id) => ids.includes(id)),
        };
        return q;
      },
      async upsert(items) {
        if (items.some((r) => r.user_id !== member)) return answer({ error: { code: "42501", message: "new row violates row-level security policy" } });
        if (items.some((r) => !r.title.isWellFormed() || !r.body.isWellFormed())) return answer({ error: { code: "22P02", message: "invalid input syntax for type json" } });
        for (const r of items) rows.set(`${r.user_id}/${r.id}`, { ...r });
        return answer({ error: null });
      },
      delete: () => ({
        eq: (_, uid) => ({
          async in(_column, ids) {
            if (uid === member) for (const id of ids) rows.delete(`${uid}/${id}`);
            return { error: null };
          },
        }),
      }),
    };
  },
};

// the sync's own pauses, twenty times as fast
const realTimeout = globalThis.setTimeout;
globalThis.setTimeout = (run, ms = 0, ...rest) => realTimeout(run, ms / 20, ...rest);
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
/** Until everything is sent: the sync does so after 0.9 s of quiet. */
const quiet = () => wait(1500);

const text = (note = "", more = "") => `TAROT · ONE CARD\nFormat: 2\nQuestion: Do I leave him?\n\n1. The card · The Sun · upright\n   joy, vitality, success\n${more}\nThe reading\nA good one.\n${note && `\nNotes\n${note}\n`}\nLogged on cyphers.news.`;
const reading = (id, title, note = "") => ({ id, kind: "tarot", title, subtitle: "The Sun", savedAt: "2026-12-23T20:14:00.000Z", text: text(note) });
const row = (uid, id, title, note = "") => ({ user_id: uid, id, kind: "tarot", title, subtitle: "The Sun", body: text(note), saved_at: "2026-12-23T20:14:00.000Z" });
const held = () => JSON.parse(data.get("cyphers.reports.v1") ?? "[]");
let tabs = 0;
/** A page of the site opened in a tab of its own. */
async function open() {
  const tab = `?tab=${++tabs}`;
  const { reportsSync: sync } = await import(`${SRC.href}lib/account-lists/lists.ts${tab}`);
  const { saved } = await import(`${SRC.href}lib/reports/saved.ts${tab}`);
  return { sync, saved };
}
/** A browser with these readings in it, kept by this member; an account with these rows. */
function start(uid, readings, account = []) {
  data.clear();
  rows.clear();
  slow = 0;
  hears = 2;
  member = uid;
  data.set("cyphers.reports.v1", JSON.stringify(readings));
  data.set("cyphers.owner.reports.v1", uid);
  for (const r of account) rows.set(`${r.user_id}/${r.id}`, r);
}

test("a tab left open does not hand one member's readings to the next", async () => {
  start("juno", [reading("r1", "Do I leave him?", "Told nobody yet.")]);
  const [a, b] = [await open(), await open()];
  a.sync.start("juno");
  await quiet();
  member = "teo"; // logged out and in again in the other tab
  b.sync.start("teo");
  await quiet();
  a.sync.start("teo"); // and the first one hears of it
  await quiet();
  assert.deepEqual([...rows.keys()], ["juno/r1"]);
  assert.deepEqual([a.saved.all(), b.saved.all(), held()], [[], [], []]);
  a.sync.stop();
  b.sync.stop();
});

for (const [name, first, second] of [["the tab left open is the slower one", 0, 800], ["the tab they logged in with is the slower one", 800, 0]])
  test(`the same when both ask at once, ${name}, and neither has heard of the other yet`, async () => {
    start("juno", [reading("r1", "Do I leave him?", "Told nobody yet.")]);
    const [a, b] = [await open(), await open()];
    a.sync.start("juno");
    await quiet();
    b.saved.all(); // the new page has drawn the list it found
    hears = 100;
    member = "teo";
    slow = first;
    b.sync.start("teo");
    slow = second;
    a.sync.start("teo");
    slow = 0;
    await wait(4000);
    assert.deepEqual([...rows.keys()], ["juno/r1"]);
    assert.deepEqual([a.saved.all(), b.saved.all(), held()], [[], [], []]);
    a.sync.stop();
    b.sync.stop();
  });

test("what the next member keeps in one tab is not thrown out by the tab the last one left open", async () => {
  start("juno", [reading("r1", "Do I leave him?")], [row("teo", "t1", "Teo's own")]);
  const [a, b] = [await open(), await open()];
  a.sync.start("juno");
  await quiet();
  member = "teo";
  b.sync.start("teo");
  await quiet();
  slow = 1000;
  a.sync.start("teo"); // asks for the list, and before the answer is here …
  slow = 0;
  b.saved.addText("tarot", "New", "", text());
  await wait(4000);
  assert.deepEqual([...rows.values()].map((r) => `${r.user_id}: ${r.title}`).sort(), ["juno: Do I leave him?", "teo: New", "teo: Teo's own"]);
  assert.deepEqual(held().map((s) => s.title), ["New", "Teo's own"]);
  a.sync.stop();
  b.sync.stop();
});

test("a note saved in one tab leaves the reading that was kept in another", async () => {
  start("juno", [reading("r1", "First")]);
  const [a, b] = [await open(), await open()];
  const off = a.saved.subscribe(() => {}); // both show the list
  a.saved.all();
  b.saved.all();
  b.saved.addText("tarot", "Second", "", text());
  await wait(200);
  a.saved.edit("r1", { title: "First, named" });
  off();
  assert.deepEqual(held().map((s) => s.title), ["Second", "First, named"]);
});

test("a phone that once named a reading does not wipe the note written on the computer, whatever page it opens", async () => {
  // as the live site left it: marked as changed for good, and no word of how it read before
  start("juno", [{ ...reading("r1", "Long way home"), editedAt: "2026-12-23T20:15:00.000Z" }], [row("juno", "r1", "Long way home", "Best walk of the year.")]);
  const phone = await open();
  phone.sync.start("juno");
  await quiet();
  assert.match(rows.get("juno/r1").body, /Best walk of the year/);
  assert.deepEqual(held(), [reading("r1", "Long way home", "Best walk of the year.")], "and it takes the note, and its mark off");
  phone.sync.stop();
});

test("changed on both before they met: the name from here, both notes, and it is sent once", async () => {
  start("juno", [reading("r1", "Do I leave him?", "Asked twice.")], [row("juno", "r1", "Do I leave him?", "Asked twice.")]);
  const phone = await open();
  phone.saved.edit("r1", { title: "Him" }); // on the train, without a net
  phone.saved.edit("r1", { text: text("Asked twice. He knows.") });
  rows.get("juno/r1").body = text("Asked twice. Slept on it."); // on the computer meanwhile
  phone.sync.start("juno");
  await quiet();
  const both = "Asked twice. Slept on it.\n\nHe knows.";
  assert.deepEqual([rows.get("juno/r1").title, rows.get("juno/r1").body], ["Him", text(both)]);
  assert.deepEqual(held(), [reading("r1", "Him", both)]);
  // from now on the account's word counts again
  rows.get("juno/r1").body = text("Cleared up.");
  phone.sync.stop();
  phone.sync.start("juno");
  await quiet();
  assert.deepEqual(held(), [reading("r1", "Him", "Cleared up.")]);
  phone.sync.stop();
});

test("a page left open since the morning: a new name here leaves the note another device wrote since", async () => {
  start("juno", [reading("r1", "Do I leave him?")], [row("juno", "r1", "Do I leave him?")]);
  const computer = await open();
  computer.sync.start("juno");
  await quiet();
  rows.get("juno/r1").body = text("Written on the phone.");
  computer.saved.edit("r1", { title: "Him" });
  await quiet();
  assert.deepEqual([rows.get("juno/r1").title, rows.get("juno/r1").body], ["Him", text("Written on the phone.")]);
  assert.deepEqual(held(), [reading("r1", "Him", "Written on the phone.")], "and the page has it now");
  computer.sync.stop();
});

test("a note typed on while its first words are being saved is not said twice", async () => {
  start("juno", [reading("r1", "Do I leave him?")], [row("juno", "r1", "Do I leave him?")]);
  const computer = await open();
  computer.sync.start("juno");
  await quiet();
  rows.get("juno/r1").body = text("Written on the phone.");
  slow = 1000;
  computer.saved.edit("r1", { text: text("Typed here") });
  await wait(1500); // its first words are on their way
  computer.saved.edit("r1", { text: text("Typed here, and on.") });
  await wait(9000);
  assert.equal(rows.get("juno/r1").body, text("Written on the phone.\n\nTyped here, and on."));
  assert.deepEqual(held(), [reading("r1", "Do I leave him?", "Written on the phone.\n\nTyped here, and on.")]);
  assert.equal(computer.sync.unsaved(), false);
  computer.sync.stop();
});

test("half an emoji at the end of a name does not keep the rest out of the account", async () => {
  start("juno", [reading("r1", `${"where I am for now ".repeat(5).slice(0, 79)}\ud83d`), reading("r2", "Another")]);
  const phone = await open();
  phone.sync.start("juno");
  await quiet();
  assert.deepEqual([...rows.values()].map((r) => r.title.length), [79, 7]);
  assert.equal(phone.sync.state().status, "synced");
  phone.sync.stop();
});
