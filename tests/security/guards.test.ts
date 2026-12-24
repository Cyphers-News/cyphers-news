/* eslint-disable @typescript-eslint/no-explicit-any -- requests are faked with plain objects */
/**
 * Regression tests: the same-site
 * (CSRF) guard, the in-memory rate limit, the email-link kinds, story photo
 * paths, the CSP report reader, and that the report reasons the pages offer
 * are the ones the migrations accept. Run: node --test tests/security/
 *
 * Nothing here touches the network or the database.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fromThisSite, sentAsJson, trustedJsonPost } from "../../src/lib/http/guard.ts";
import { withinLimit, clientKey } from "../../src/lib/http/rate-limit.ts";
import { emailLinkIsFromHere, isEmailLinkType } from "../../src/lib/auth/email-link.ts";
import { PERSONAL_DEVICE_KEYS } from "../../src/lib/device-wipe.ts";
import { discordWebhook, pingMessage, postToDiscord, siteOrigin } from "../../src/lib/moderation/report-ping.ts";
import { isStoryPath } from "../../src/lib/social/story-path.ts";
import { readCspReport } from "../../src/lib/http/csp-report.ts";
import { cronAuthorised } from "../../src/lib/http/cron-auth.ts";
import { isAccountFilePath, orphansByBucket } from "../../src/lib/uploads/orphans.ts";

const SITE = "http://localhost:3000";
const req = (headers: Record<string, string>, origin = SITE) => ({ headers: new Headers(headers), nextUrl: { origin } }) as any;

test("fromThisSite: the site's own origin passes, any other origin is refused", () => {
  assert.equal(fromThisSite(req({ origin: SITE })), true);
  assert.equal(fromThisSite(req({ origin: "https://evil.example" })), false);
  assert.equal(fromThisSite(req({ origin: "http://localhost:3000.evil.example" })), false);
  assert.equal(fromThisSite(req({ origin: "http://localhost:3001" })), false);
});

test("fromThisSite: Origin null (a no-referrer page's form post) passes only when Sec-Fetch-Site says same-origin", () => {
  assert.equal(fromThisSite(req({ origin: "null", "sec-fetch-site": "same-origin" })), true);
  assert.equal(fromThisSite(req({ origin: "null", "sec-fetch-site": "cross-site" })), false, "a sandboxed frame on another site");
  assert.equal(fromThisSite(req({ origin: "null", "sec-fetch-site": "same-site" })), false);
  assert.equal(fromThisSite(req({ origin: "null" })), false, "nothing vouches for it");
});

test("fromThisSite: the address the request was sent to counts as the site (127.0.0.1, a LAN address)", () => {
  const local = { headers: new Headers({ origin: "http://127.0.0.1:3000", host: "127.0.0.1:3000" }), nextUrl: { origin: "http://localhost:3000" } } as any;
  assert.equal(fromThisSite(local), true);
  const lan = { headers: new Headers({ origin: "http://192.168.1.20:3000", host: "192.168.1.20:3000" }), nextUrl: { origin: "http://localhost:3000" } } as any;
  assert.equal(fromThisSite(lan), true);
  const forged = { headers: new Headers({ origin: "https://evil.example", host: "127.0.0.1:3000" }), nextUrl: { origin: "http://localhost:3000" } } as any;
  assert.equal(fromThisSite(forged), false);
  const proxied = { headers: new Headers({ origin: "https://cyphers.news", host: "internal:3000", "x-forwarded-host": "cyphers.news" }), nextUrl: { origin: "http://localhost:3000" } } as any;
  assert.equal(fromThisSite(proxied), true);
});

test("fromThisSite: the configured site URL passes when the request arrives on another host name", () => {
  const before = process.env.NEXT_PUBLIC_SITE_URL;
  process.env.NEXT_PUBLIC_SITE_URL = "https://cyphers.news/";
  try {
    assert.equal(fromThisSite(req({ origin: "https://cyphers.news" }, "https://preview.example.com")), true);
    assert.equal(fromThisSite(req({ origin: "https://ciphers.news" }, "https://preview.example.com")), false);
  } finally {
    if (before === undefined) delete process.env.NEXT_PUBLIC_SITE_URL;
    else process.env.NEXT_PUBLIC_SITE_URL = before;
  }
});

test("fromThisSite: with no Origin, Sec-Fetch-Site decides; neither header means no browser page sent it", () => {
  assert.equal(fromThisSite(req({ "sec-fetch-site": "cross-site" })), false);
  assert.equal(fromThisSite(req({ "sec-fetch-site": "same-site" })), false);
  assert.equal(fromThisSite(req({ "sec-fetch-site": "same-origin" })), true);
  assert.equal(fromThisSite(req({})), true);
});

test("sentAsJson / trustedJsonPost: only a JSON body from this site", () => {
  assert.equal(sentAsJson(req({ "content-type": "application/json; charset=utf-8" })), true);
  assert.equal(sentAsJson(req({ "content-type": "text/plain" })), false);
  assert.equal(sentAsJson(req({ "content-type": "application/x-www-form-urlencoded" })), false);
  assert.equal(trustedJsonPost(req({ origin: SITE, "content-type": "application/json" })), true);
  assert.equal(trustedJsonPost(req({ origin: "https://evil.example", "content-type": "application/json" })), false);
  assert.equal(trustedJsonPost(req({ origin: SITE, "content-type": "text/plain" })), false);
});

test("withinLimit: counts per key and frees up once the window has passed", () => {
  const key = `test:${Math.random()}`;
  const t0 = 1_000_000;
  for (let i = 0; i < 3; i++) assert.equal(withinLimit(key, 3, 60_000, t0 + i), true);
  assert.equal(withinLimit(key, 3, 60_000, t0 + 10), false);
  assert.equal(withinLimit(`${key}:other`, 3, 60_000, t0 + 10), true, "another key has its own count");
  assert.equal(withinLimit(key, 3, 60_000, t0 + 60_005), true, "the first hits have left the window");
});

test("clientKey: Vercel's address headers, first forwarded address, else one shared key", () => {
  assert.equal(clientKey(req({ "x-real-ip": "203.0.113.9" })), "203.0.113.9");
  assert.equal(clientKey(req({ "x-forwarded-for": "198.51.100.1, 10.0.0.1" })), "198.51.100.1");
  assert.equal(clientKey(req({})), "unknown");
});

test("isEmailLinkType: only the kinds Supabase sends", () => {
  for (const t of ["signup", "invite", "magiclink", "recovery", "email_change", "email"]) assert.equal(isEmailLinkType(t), true, t);
  for (const t of ["", "sms", "phone_change", "Recovery", "recovery ", null, undefined]) assert.equal(isEmailLinkType(t as any), false, String(t));
});

test("isStoryPath: a member's own stories folder only", () => {
  const me = "4f8e2c1a-0b3d-4e5f-8a9b-1c2d3e4f5a6b";
  const other = "00000000-0000-4000-8000-000000000000";
  const good = `${me}/stories/story-1765900000000-a1b2c3d4e5f6.webp`;
  assert.equal(isStoryPath(good), true);
  assert.equal(isStoryPath(good, me), true);
  assert.equal(isStoryPath(good, other), false, "someone else's folder");
  assert.equal(isStoryPath(`${me}/posts/post-1.webp`), false, "not the stories folder");
  assert.equal(isStoryPath(`${me}/stories/x.png`), false, "not WebP");
  assert.equal(isStoryPath(`${me}/stories/../banner/x.webp`), false, "no climbing out");
  assert.equal(isStoryPath(`${me}/stories/a/b.webp`), false, "no deeper folders");
  assert.equal(isStoryPath(`/${good}`), false);
  assert.equal(isStoryPath(null), false);
});

test("readCspReport: both report shapes, origins and paths only, never a query string", () => {
  const old = readCspReport({
    "csp-report": { "document-uri": "https://cyphers.news/reset-password?token=SECRET", "violated-directive": "script-src", "blocked-uri": "https://evil.example/x.js?k=SECRET" },
  });
  assert.deepEqual(old, [{ directive: "script-src", blocked: "https://evil.example", page: "/reset-password" }]);
  const modern = readCspReport([{ type: "csp-violation", body: { documentURL: "https://cyphers.news/legion#x", effectiveDirective: "connect-src", blockedURL: "inline" } }]);
  assert.deepEqual(modern, [{ directive: "connect-src", blocked: "inline", page: "/legion" }]);
  assert.equal(JSON.stringify(readCspReport(old)).includes("SECRET"), false);
  assert.equal(readCspReport(Array.from({ length: 50 }, () => ({ body: { effectiveDirective: "img-src" } }))).length, 20, "at most 20 per report");
  assert.deepEqual(readCspReport("nonsense"), []);
  assert.deepEqual(readCspReport(null), []);
});

// ---- the reasons the pages offer are the ones the database accepts ----------

const root = new URL("../../", import.meta.url);
const read = (p: string) => readFileSync(new URL(p, root), "utf8");
const quoted = (s: string) => [...s.matchAll(/'([a-z_]+)'/g)].map((m) => m[1]).sort();

test("content reports: the menu's reasons match content_reports' check", () => {
  const ts = read("src/lib/community/content-report.ts");
  const menu = [...ts.matchAll(/\["([a-z_]+)", "/g)].map((m) => m[1]).sort();
  const sql = read("supabase/migrations/20261217010000_content_reports.sql");
  const check = sql.match(/reason\s+text not null check \(reason in \(([^)]*)\)\)/);
  assert.ok(check, "reason check found");
  assert.deepEqual(menu, quoted(check[1]));
  // and the function refuses anything else, with the same list
  const fn = sql.match(/if why not in \(([^)]*)\)/);
  assert.ok(fn, "function check found");
  assert.deepEqual(quoted(fn[1]), quoted(check[1]));
});

test("story reports: the server route's reasons match story_reports' check", () => {
  const route = read("src/app/api/stories/report/route.ts");
  const list = route.match(/const REASONS = \[([^\]]*)\]/);
  assert.ok(list);
  const sql = read("supabase/migrations/20261216020000_social_stories.sql");
  const check = sql.match(/reason\s+text not null check \(reason in \(([^)]*)\)\)/);
  assert.ok(check);
  assert.deepEqual([...list[1].matchAll(/"([a-z_]+)"/g)].map((m) => m[1]).sort(), quoted(check[1]));
});

test("migrations never grant a function to anon", () => {
  for (const f of [
    "20261217000000_chat_read_privacy.sql",
    "20261217010000_content_reports.sql",
    "20261217020000_reports_survive_deletion.sql",
    "20261217040000_stories_hardening.sql",
    "20261217050000_rate_limits.sql",
    "20261217060000_delete_account_repair.sql",
    "20261217090000_avatars_bucket_lock.sql",
  ]) {
    const sql = read(`supabase/migrations/${f}`);
    assert.equal(/grant[^;]*to[^;]*\banon\b/i.test(sql), false, `${f} grants to anon`);
    // every security definer function pins its search_path
    const definers = sql.split(/create (?:or replace )?function/i).slice(1);
    for (const d of definers) {
      const head = d.slice(0, d.indexOf("$$"));
      if (/security definer/i.test(head)) assert.match(head, /set search_path = /i, `${f}: a definer function without search_path`);
    }
  }
});

test("deleting your own account needs a session that began in the last 10 minutes", () => {
  const sql = read("supabase/migrations/20261217060000_delete_account_repair.sql");
  const body = sql.split("create or replace function public.delete_own_account()")[1]?.split("$$;")[0];
  assert.ok(body, "the function is replaced");
  // the freshness check comes before anything is deleted
  const check = body.indexOf("auth.sessions");
  assert.ok(check > 0 && check < body.indexOf("delete from auth.users"));
  assert.match(body, /s\.id = sid/);
  assert.match(body, /s\.user_id = uid/);
  assert.match(body, /s\.created_at > now\(\) - interval '10 minutes'/);
  // the site's own timer matches the database's
  const ui = read("src/components/account/DeleteAccount.tsx");
  assert.match(ui, /const FRESH_MS = 10 \* 60 \* 1000;/);
  // the file stops before changing anything unless the live functions are the ones it replaces
  assert.ok(sql.indexOf("do $guard$") < sql.indexOf("create or replace function"));
});

test("account deletes never touch storage.objects (Supabase refuses it); pictures go through the Storage API nightly", () => {
  const sql = read("supabase/migrations/20261217060000_delete_account_repair.sql");
  const fns = sql.split(/create or replace function /).slice(1).map((f) => f.split("$$;")[0]);
  assert.equal(fns.length, 3);
  for (const f of fns) assert.equal(/delete\s+from\s+storage\./i.test(f), false, `${f.slice(0, 40)} deletes from storage`);
  // the list is for the server only
  assert.match(sql, /revoke all on function public\.pictures_orphan_list\(integer\) from public, anon, authenticated;/);
  assert.match(sql, /grant execute on function public\.pictures_orphan_list\(integer\) to service_role;/);
  // and the nightly job that uses it is scheduled and removes through the Storage API
  const cron = JSON.parse(read("vercel.json")).crons as { path: string }[];
  assert.ok(cron.some((c) => c.path === "/api/cron/pictures"));
  const route = read("src/app/api/cron/pictures/route.ts");
  assert.match(route, /cronAuthorised\(/);
  assert.match(route, /\.storage\.from\(bucket\)\.remove\(/);
  // the rows nobody finished go before their files are listed
  assert.ok(route.indexOf('rpc("loose_ends_tidy")') > 0 && route.indexOf('rpc("loose_ends_tidy")') < route.indexOf('rpc("pictures_orphan_list"'));
  const later = read("supabase/migrations/20261223210000_social_round.sql");
  assert.match(later, /revoke all on function public\.loose_ends_tidy\(\) from public, anon, authenticated;/);
  assert.match(later, /grant execute on function public\.loose_ends_tidy\(\) to service_role;/);
});

test("the nightly clean-up only ever removes <account id>/... files in the members' buckets, and link pictures", () => {
  const id = "0b9c3f7e-1d2a-4c5b-8e6f-7a8b9c0d1e2f";
  const link = `links/${"0a".repeat(32)}.webp`;
  const got = orphansByBucket([
    { bucket: "avatars", path: `${id}/avatar-1-abc.webp` },
    { bucket: "avatars", path: `${id}/avatar-1-abc.webp` }, // a repeat
    { bucket: "picture-review", path: `${id}/stories/story-2-def.webp` },
    { bucket: "avatars", path: "not-an-id/avatar.webp" },
    { bucket: "avatars", path: `${id}/../${id}/x.webp` },
    { bucket: "avatars", path: `${id}//x.webp` },
    { bucket: "avatars", path: `${id}` },
    { bucket: "avatars", path: `${id}/` },
    { bucket: "other", path: `${id}/x.webp` },
    { bucket: "avatars", path: 42 },
    { bucket: "avatars", path: `${id}/comments/comment-4-jkl.webp` },
    { bucket: "chat-photos", path: `${id}/chat-5-mno.webp` },
    { bucket: "clips", path: `${id}/clip-6.mp4` },
    { bucket: "avatars", path: link },
    // a link's picture is one file in one place, and nothing near it
    { bucket: "clips", path: link },
    { bucket: "chat-photos", path: link },
    { bucket: "picture-review", path: link },
    { bucket: "avatars", path: "links" },
    { bucket: "avatars", path: "links/" },
    { bucket: "avatars", path: `${link}/x.webp` },
    { bucket: "avatars", path: `links/../${link}` },
    { bucket: "avatars", path: link.replace(".webp", "") },
    { bucket: "avatars", path: link.replace("0a", "0A") },
    { bucket: "avatars", path: `${link}\n` },
    { bucket: "clips", path: "clip-7.mp4" },
  ]);
  assert.deepEqual([...got.keys()].sort(), ["avatars", "chat-photos", "clips", "picture-review"]);
  assert.deepEqual(got.get("avatars"), [`${id}/avatar-1-abc.webp`, `${id}/comments/comment-4-jkl.webp`, link]);
  assert.deepEqual(got.get("chat-photos"), [`${id}/chat-5-mno.webp`]);
  assert.deepEqual(got.get("clips"), [`${id}/clip-6.mp4`]);
  assert.deepEqual(got.get("picture-review"), [`${id}/stories/story-2-def.webp`]);
  assert.equal(isAccountFilePath(`${id}/banner/banner-3-ghi.webp`), true);
});

test("cron jobs run only with the right secret", () => {
  assert.equal(cronAuthorised("Bearer s3cret", undefined), false);
  assert.equal(cronAuthorised("Bearer s3cret", ""), false);
  assert.equal(cronAuthorised(null, "s3cret"), false);
  assert.equal(cronAuthorised("Bearer s3cre", "s3cret"), false);
  assert.equal(cronAuthorised("Bearer s3creT", "s3cret"), false);
  assert.equal(cronAuthorised("Bearer s3cret", "s3cret"), true);
});

test("an email link signs in at once only where the browser's own code matches", () => {
  const code = "0123456789abcdef0123456789abcdef";
  assert.equal(emailLinkIsFromHere(code, code), true);
  assert.equal(emailLinkIsFromHere(code, "ffffffffffffffffffffffffffffffff"), false); // someone else's link
  assert.equal(emailLinkIsFromHere("1", "1"), false); // the old bare flag no longer counts
  assert.equal(emailLinkIsFromHere(undefined, code), false);
  assert.equal(emailLinkIsFromHere(code, null), false);
  assert.equal(emailLinkIsFromHere("", ""), false);
});

test("the calculator wipes the same personal device copies as the site", () => {
  const calc = readFileSync(new URL("../../public/auth/profile-features.js", import.meta.url), "utf8");
  const list = calc.slice(calc.indexOf("var ACCOUNT_DEVICE_KEYS = ["), calc.indexOf("]", calc.indexOf("var ACCOUNT_DEVICE_KEYS = [")));
  const keys = [...list.matchAll(/"([^"]+)"/g)].map((m) => m[1]).sort();
  assert.deepEqual(keys, [...PERSONAL_DEVICE_KEYS].sort());
});

test("report pings only ever go to a real Discord webhook", () => {
  const good = "https://discord.com/api/webhooks/123456789012345678/abcdefghijklmnopqrstuvwxyz_ABC-123";
  assert.equal(discordWebhook(good), good);
  assert.equal(discordWebhook(` ${good}?wait=true `), good);
  assert.ok(discordWebhook("https://discord.com/api/v10/webhooks/123456789012345678/abcdefghijklmnopqrstuvwxyz"));
  for (const bad of [
    undefined, "", "not a url",
    good.replace("https:", "http:"),
    good.replace("discord.com", "discord.com.evil.example"),
    good.replace("discord.com", "evil.example"),
    good.replace("https://", "https://user:pw@"),
    good.replace("discord.com", "discord.com:8443"),
    "https://discord.com/api/webhooks/123456789012345678/abcdefghijklmnopqrstuvwxyz/../../users/@me",
    "https://discord.com/invite/abcdefghijklmnopqrstuvwxyz",
  ]) assert.equal(discordWebhook(bad), null, String(bad));
});

test("a report ping says only fixed words, the most urgent first", () => {
  const msg = pingMessage([
    { id: 1, kind: "content:post", reason: "spam" },
    { id: 2, kind: "held:avatar", reason: "held" },
    { id: 3, kind: "picture:post", reason: "minor" },
    { id: 4, kind: "content:post", reason: "spam" },
    { id: 5, kind: "chat", reason: "everyone" },          // a free-text reason the database let through as a key
    { id: 6, kind: "<script>", reason: "other" },
  ], "https://cyphers.news");
  const lines = msg.split("\n");
  assert.equal(lines[0], "6 new on Cyphers:");
  assert.equal(lines[1], "🚨 **Involves a minor** · a post photo");
  assert.ok(lines.includes("🚩 **Spam or scam** · an update ×2"));
  assert.ok(lines.includes("🚩 **Something else** · a chat message"));
  assert.ok(lines.includes("🚩 **Something else** · something"));
  assert.equal(lines.at(-2), "🕓 **Waiting for your OK** · a profile picture");
  assert.equal(lines.at(-1), "Open Admin: https://cyphers.news/moderation");
  assert.ok(!/everyone|script|@/.test(msg));
  assert.equal(pingMessage([{ id: 1, kind: "story", reason: "graphic" }], "https://cyphers.news").split("\n")[0], "New on Cyphers:");
  const many = pingMessage(Array.from({ length: 30 }, (_, i) => ({ id: i, kind: "story", reason: `r${String.fromCharCode(97 + (i % 26))}` })), "https://x.test");
  assert.match(many, /…and \d+ more/);
});

test("the Admin link stays on this site", () => {
  assert.equal(siteOrigin("https://cyphers.news/"), "https://cyphers.news");
  assert.equal(siteOrigin(undefined), "http://localhost:3000");
  assert.equal(siteOrigin("http://cyphers.news"), "http://localhost:3000");
  assert.equal(siteOrigin("javascript:alert(1)"), "http://localhost:3000");
});

test("a ping to Discord mentions nobody and never follows a redirect", async () => {
  let sent: { body: string; redirect?: string } | null = null;
  const fake = (async (_url: string, init: RequestInit) => {
    sent = { body: String(init.body), redirect: init.redirect };
    return new Response(null, { status: 204 });
  }) as unknown as typeof fetch;
  assert.equal(await postToDiscord("https://discord.com/api/webhooks/1/x", "hi", fake), true);
  const body = JSON.parse(sent!.body);
  assert.deepEqual(body.allowed_mentions, { parse: [] });
  assert.equal(sent!.redirect, "error");
  const failing = (async () => new Response("no", { status: 429 })) as unknown as typeof fetch;
  assert.equal(await postToDiscord("https://discord.com/api/webhooks/1/x", "hi", failing), false);
  const down = (async () => { throw new TypeError("fetch failed"); }) as unknown as typeof fetch;
  assert.equal(await postToDiscord("https://discord.com/api/webhooks/1/x", "hi", down), false);
});
