import { test } from "node:test";
import assert from "node:assert/strict";
import { earned, lineFor } from "../../src/lib/social/points-line.ts";
import { readFileSync } from "node:fs";

const line = (created_at: string, kind = "points") => ({ kind, created_at });

test("a line rung in the same moment as the post is the post's own, however the time is written", () => {
  const own = line("2026-12-24T01:21:30.529104+00:00");
  assert.equal(lineFor([own], "2026-12-24T01:21:30.529104+00:00"), own);
  assert.equal(lineFor([own], "2026-12-24T01:21:30.529104Z"), own);
  assert.equal(lineFor([own], "2026-12-24T02:21:30.529104+01:00"), own);
  // the database leaves out the noughts at the end, and a whole second has no fraction at all
  const round = line("2026-12-24T01:21:30.5291+00:00");
  assert.equal(lineFor([round], "2026-12-24T01:21:30.529100+00:00"), round);
  const whole = line("2026-12-24T01:21:30+00:00");
  assert.equal(lineFor([whole], "2026-12-24T01:21:30.000000+00:00"), whole);
});

test("a line from before the post says nothing about it, by a millionth of a second as well", () => {
  const at = "2026-12-24T01:21:30.529104+00:00";
  assert.equal(lineFor([line("2026-12-24T01:21:30.529103+00:00")], at), null);
  assert.equal(lineFor([line("2026-12-24T01:20:00.000000+00:00")], at), null);
  assert.equal(lineFor([line("2026-12-23T23:59:59.999999+00:00")], at), null);
  assert.equal(lineFor([], at), null);
  // no time to go by, so nothing is claimed
  assert.equal(lineFor([line(at)], "a moment ago"), null);
});

test("other notices are passed over, and the newest line of Thanks is the one that counts", () => {
  const at = "2026-12-24T01:21:30.529104+00:00";
  const [today, yesterday] = [line(at), line("2026-12-23T20:00:00.5+00:00")];
  const others = [line("2026-12-24T01:21:31.1+00:00", "sync_like"), line("2026-12-24T01:21:30.9+00:00", "sync_comment")];
  assert.equal(lineFor([...others, today, yesterday], at), today);
  assert.equal(lineFor([yesterday, ...others, today], at), today);
  assert.equal(lineFor([...others, yesterday], at), null);
});

test("what a line says is read with care: no number, nothing earned", () => {
  assert.deepEqual(earned('{"got":100,"for":"posts","today":350}'), { got: 100, what: "posts", by: "your post on Sync", today: 350 });
  assert.deepEqual(earned('{"got":50,"for":"somewhere new","today":50}'), { got: 50, what: "somewhere new", by: "", today: 50 });
  for (const broken of [null, "", "100", "null", "[]", "{", '{"got":"100","for":"posts"}', '{"got":-50}', '{"got":1e999}']) {
    assert.equal(earned(broken).got, 0, String(broken));
  }
});

test("everything the database pays for has words of its own", () => {
  const sql = readFileSync("supabase/migrations/20261223210000_social_round.sql", "utf8");
  const [, list] = sql.match(/foreach t in array array\[([^\]]+)\] loop\s+execute format\('drop trigger if exists z_earn/) ?? [];
  const tables = [...(list ?? "").matchAll(/'(\w+)'/g)].map((m) => m[1]);
  assert.ok(tables.includes("posts") && tables.length >= 6, "the list of what earns is where it was");
  for (const table of tables) assert.notEqual(earned(JSON.stringify({ got: 50, for: table, today: 50 })).by, "", table);
});
