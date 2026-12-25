import test from "node:test";
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { registerHooks } from "node:module";
import { fileURLToPath } from "node:url";

/*
 * Kept readings on more than one device, and more than one member on one
 * device. The stores and the account sync are the site's own; the browser's
 * storage and the account's table are made up here.
 */
const SRC = new URL("../src/", import.meta.url);
registerHooks({
  resolve(spec, context, next) {
    if (spec === "@/lib/supabase/client") return { url: "data:text/javascript,export const supabaseBrowser = () => globalThis.account;", shortCircuit: true };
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

/** The account's table of saved reports: rows by member and id, and only the calls the sync makes. */
const rows = new Map();
const mine = (uid) => [...rows.values()].filter((r) => r.user_id === uid).sort((a, b) => (a.id < b.id ? -1 : 1));
globalThis.account = {
  from: () => ({
    select: () => {
      let uid = "";
      let after = "";
      const found = async (which) => ({ data: mine(uid).filter((r) => which(r.id)).map((r) => ({ ...r })), error: null });
      const q = { eq: (_, v) => ((uid = v), q), gt: (_, v) => ((after = v), q), order: () => q, limit: () => found((id) => id > after), in: (_, ids) => found((id) => ids.includes(id)) };
      return q;
    },
    upsert: async (items) => {
      for (const r of items) rows.set(`${r.user_id}/${r.id}`, { ...r });
      return { error: null };
    },
    delete: () => ({
      eq: (_, uid) => ({
        in: async (_c, ids) => {
          for (const id of ids) rows.delete(`${uid}/${id}`);
          return { error: null };
        },
      }),
    }),
  }),
};

const { SPREADS, DECK } = await import("../src/lib/tarot/deck.ts");
const { saved } = await import("../src/lib/reports/saved.ts");
const { reportsSync } = await import("../src/lib/account-lists/lists.ts");
const { tarotLog, parseTarot } = await import("../src/lib/tarot/log.ts");
const { tarotCollections } = await import("../src/lib/tarot/collections.ts");

// the sync's own pauses, twenty times as fast
const realTimeout = globalThis.setTimeout;
globalThis.setTimeout = (run, ms = 0, ...rest) => realTimeout(run, ms / 20, ...rest);
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
/** Until the account has everything: the sync sends after 0.9 s of quiet, and once more when an edit has settled. */
const quiet = () => wait(2300);
const [, THREE] = SPREADS;
const cards = ["The Fool", "Two of Cups", "The Sun"].map((name, i) => ({ card: DECK.find((c) => c.name === name), reversed: false, position: THREE.positions[i] }));
const entry = (id) => parseTarot(saved.all().find((s) => s.id === id));
const row = (uid, id) => rows.get(`${uid}/${id}`);
/** The page opened again: what the browser kept meets what the account has. */
const reopen = async (uid) => {
  reportsSync.stop();
  reportsSync.start(uid);
  await quiet();
};
/** What the member writes on their phone: straight into the account's row, which has no time of its own. */
const onThePhone = (uid, id, note) => {
  const r = row(uid, id);
  r.body = r.body.replace(/\n\nNotes\n[\s\S]*?(?=\n\nLogged on)/, "").replace("\n\nLogged on", `\n\nNotes\n${note}\n\nLogged on`);
};

test("a note written on the phone is not wiped by a computer that once renamed the reading", async () => {
  data.set("cyphers.signin.intent.v1", String(Date.now()));
  reportsSync.start("juno");
  await wait(50);
  const id = tarotLog.add(THREE, cards, "Do I take the long way home?", "", "Fine.", {});
  await quiet();
  tarotLog.rename(entry(id), "Long way home");
  assert.ok(saved.all()[0].editedAt, "an edit not sent yet is the newer copy");
  await quiet();
  assert.equal(row("juno", id).title, "Long way home");
  assert.equal(saved.all()[0].editedAt, undefined, "once the account has it, it is not");

  onThePhone("juno", id, "Took it. Best walk of the year.");
  await reopen("juno");
  assert.equal(entry(id).note, "Took it. Best walk of the year.");
  assert.match(row("juno", id).body, /Best walk of the year/);
  assert.equal(entry(id).name, "Long way home");
});

test("an edit made while logged out still wins when the account's list comes in", async () => {
  const [{ id }] = saved.all();
  reportsSync.stop();
  tarotLog.setNote(entry(id), "Written on the train.", "Fine.");
  await wait(20);
  assert.ok(saved.all()[0].editedAt);
  await reopen("juno");
  assert.equal(entry(id).note, "Written on the train.");
  assert.match(row("juno", id).body, /Written on the train/);
});

test("words changed again while the last change was being sent are sent too", async () => {
  const [{ id }] = saved.all();
  const slow = globalThis.account.from;
  // the account takes a while over this one, and the next edit comes in the middle of it
  globalThis.account.from = (t) => ({ ...slow(t), upsert: async (items) => (await wait(700), slow(t).upsert(items)) });
  tarotLog.rename(entry(id), "First thought");
  await wait(1200);
  tarotLog.rename(entry(id), "Second thought");
  await wait(4200);
  globalThis.account.from = slow;
  assert.equal(entry(id).name, "Second thought");
  assert.equal(row("juno", id).title, "Second thought");
  assert.equal(saved.all()[0].editedAt, undefined);
});

test("the next member on a shared computer does not see the last one's collections, and the last one gets them back", async () => {
  const [{ id }] = saved.all();
  tarotCollections.create("Juno's secret shelf", id);
  assert.deepEqual(tarotCollections.all().map((c) => c.name), ["Juno's secret shelf"]);

  await reopen("teo");
  assert.equal(saved.all().length, 0);
  assert.deepEqual(tarotCollections.all(), []);
  tarotCollections.create("Teo's own");
  assert.deepEqual(tarotCollections.all().map((c) => c.name), ["Teo's own"]);

  await reopen("juno");
  assert.deepEqual(tarotCollections.all().map((c) => [c.name, c.readings]), [["Juno's secret shelf", [id]]]);
  assert.match(data.get("cyphers.tarot.collections.v1"), /Teo's own/, "and Teo's wait for Teo");
});

test("collections made before owners were noted go with their readings", async () => {
  const [{ id }] = saved.all();
  await reopen("teo");
  assert.deepEqual(tarotCollections.all().map((c) => c.name), ["Teo's own"]);
  // as the site wrote them until now: no owner on them
  data.set("cyphers.tarot.collections.v1", JSON.stringify([{ id: "c1", name: "From before", readings: [id], at: "" }, { id: "c2", name: "Still empty", readings: [], at: "" }]));
  await reopen("juno");
  assert.deepEqual(tarotCollections.all().map((c) => c.name), ["From before", "Still empty"]);
  await reopen("teo");
  assert.deepEqual(tarotCollections.all(), []);
  reportsSync.stop();
});
