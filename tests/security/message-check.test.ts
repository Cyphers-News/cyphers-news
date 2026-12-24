/**
 * The check a message gets before it leaves the page (src/lib/community/
 * precheck.ts and its copy in public/auth/chat.js), and what must stay true of
 * the chat filter's migration. Run: node --test tests/security/
 *
 * No rude words in here, and no list of what the filter lets by: neither is
 * public. The filter itself is checked in the database.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { messageProblem } from "../../src/lib/community/precheck.ts";

const ROOT = new URL("../../", import.meta.url);
const read = (path: string) => readFileSync(new URL(path, ROOT), "utf8");
const EMAIL = "Not sent: email addresses are not allowed";

test("messageProblem: the end of a sentence is not an email address", () => {
  for (const line of [
    "I laughed at it. Great film.",
    "Filmed at Pinewood. The Navy paid.",
    "thanks @neo. Great work",
    "thanks @neo...great work",
    "cheers @trinity! See you at 9",
    "meet @ the cinema. Bring popcorn",
  ]) assert.equal(messageProblem(line), null, line);
});

test("messageProblem: an email address is refused, with gaps in it or not", () => {
  for (const line of [
    "neo@example.com",
    "neo@example. com",
    "neo @example.com",
    "neo @ example.com",
    "neo @ example . com",
    "neo @ example dot com is mine: neo@example.co.uk",
    "neo (at) example (dot) com",
    "neo[at]example[dot]com",
    "write to neo.anderson@mail.example.org please",
  ]) assert.equal(messageProblem(line), EMAIL, line);
});

test("the calculator's chat checks for the same shapes as the site", () => {
  const shapes = (source: string, why: string) => [...source.matchAll(/(\/\S.*\/i?), +(?:why: )?"([a-zA-Z ]+ (?:is|are) not allowed)"/g)]
    .filter((m) => m[2] === why).map((m) => m[1]);
  const site = read("src/lib/community/precheck.ts");
  const chat = read("public/auth/chat.js");
  for (const [why, count] of [["email addresses are not allowed", 2], ["phone numbers are not allowed", 2], ["links are not allowed", 3]] as const) {
    assert.equal(shapes(site, why).length, count, why);
    assert.deepEqual(shapes(chat, why), shapes(site, why), why);
  }
});

test("the list of harmless joins stays out of the code, and its table stays closed", () => {
  const dir = "supabase/migrations/";
  for (const file of readdirSync(new URL(dir, ROOT))) {
    assert.doesNotMatch(read(dir + file), /insert\s+into\s+(public\.)?mod_joins\b/i, file);
  }
  const sql = read(dir + "20261223150000_chat_filter_harmless_lines.sql");
  assert.match(sql, /alter table public\.mod_joins enable row level security;/);
  assert.match(sql, /revoke all on public\.mod_joins from public, anon, authenticated;/);
  assert.match(sql, /revoke all on function public\.mod_match_counts\(text, text, text, text\) from public, anon, authenticated;/);
});
