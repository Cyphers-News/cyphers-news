import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { readFileSync } from "node:fs";
import type { IncomingMessage } from "node:http";
import { Readable } from "node:stream";
import { test } from "node:test";
import { gzipSync } from "node:zlib";
import { addressesIn, addressIn, asAddress, without } from "../../src/lib/links/in-words.ts";
import { ONLY, pageOn, recognise, sharedOn, WHICH, whyNot } from "../../src/lib/links/known.ts";
import { lookAt } from "../../src/lib/links/look.ts";
import { decodeEntities, plain, readPage, tweetWords } from "../../src/lib/links/page.ts";
import { isPublicAddress, LinkRefused, safeFetch, tidyAddress, type Ask, type Tools } from "../../src/lib/links/safe-fetch.ts";

/*
 * Links on Sync (/api/sync/link): which addresses can be shared at all, what
 * the site's server may never reach when it reads one, and what it makes of a
 * page's words. Nothing here goes to the network.
 */

const why = (w: string) => (e: unknown) => e instanceof LinkRefused && e.why === w;

test("only addresses on the open internet count as public", () => {
  for (const a of ["8.8.8.8", "1.1.1.1", "151.101.0.81", "172.15.0.1", "172.32.0.1", "100.63.0.1", "100.128.0.1", "192.167.1.1", "2606:4700::6810:84e5", "2a00:1450:4009:81f::200e"]) assert.equal(isPublicAddress(a), true, a);
  for (const a of [
    "0.0.0.0", "10.1.2.3", "100.64.0.1", "100.100.100.200", "127.0.0.1", "127.255.255.254", "168.63.129.16", "169.254.169.254", "169.254.170.2", "172.16.0.1", "172.31.255.255", "192.0.0.192", "192.0.2.1", "192.88.99.1", "192.168.1.1", "198.18.0.1", "198.51.100.1", "203.0.113.1", "224.0.0.1", "240.0.0.1", "255.255.255.255",
    "::", "::1", "::ffff:127.0.0.1", "::ffff:8.8.8.8", "::ffff:7f00:1", "::127.0.0.1", "64:ff9b::7f00:1", "64:ff9b::808:808", "64:ff9b:1::1", "100::1", "2001::1", "2001:0:4136:e378:8000:63bf:3fff:fdd2", "2001:db8::1", "2002:7f00:1::", "2002:808:808::", "3fff::1", "5f00::1", "fc00::1", "fd00:ec2::254", "fe80::1", "fe80::1%en0", "2606:4700::1%en0", "fec0::1", "ff02::1",
    "", "localhost", "8.8.8", "08.8.8.8", "1.2.3.4.5", "8.8.8.8:80",
  ]) assert.equal(isPublicAddress(a), false, a);
});

test("an address has to be https, on its usual port, at a real name", () => {
  for (const [typed, is] of [
    ["https://example.com", "https://example.com/"],
    ["  http://example.com/a?b=1#c ", "https://example.com/a?b=1#c"],
    ["example.com/a", "https://example.com/a"],
    ["www.bbc.co.uk", "https://www.bbc.co.uk/"],
    ["example.com:443/a", "https://example.com/a"],
    ["HTTPS://EXAMPLE.com./a", "https://example.com/a"],
    ["https://example.com.../a", "https://example.com/a"],
    ["https://bücher.example.com/ü", "https://xn--bcher-kva.example.com/%C3%BC"],
  ]) assert.equal(tidyAddress(typed).href, is, typed);

  for (const typed of [
    "https://127.0.0.1/", "http://127.0.0.1:80/", "https://2130706433/", "https://0x7f.1/", "https://0177.0.0.1/", "https://127.1/", "https://①②⑦.0.0.1/", "https://169.254.169.254/latest/meta-data/", "https://1.1.1.1/", "https://[::1]/", "https://[::ffff:127.0.0.1]/", "https://[fd00:ec2::254]/",
    "https://localhost/", "https://localhost./", "https://intranet/", "https://app.localhost/", "https://a.b.internal/", "https://printer.local/", "https://metadata.google.internal/", "https://db.internal./", "https://a.test/", "https://a.example/", "https://something.onion/", "https://router.home.arpa/", "https://nas.lan/",
  ]) assert.throws(() => tidyAddress(typed), why("private"), typed);

  for (const typed of [
    "", "   ", "hello", "hello there", "https://", "https://nas/", "https://com/", "https://example.com:8443/", "http://example.com:8080/", "https://user:pw@example.com/", "https://user@example.com/", "https://example.com@127.0.0.1:22/", "ftp://example.com/", "file:///etc/passwd", "javascript:alert(1)", "data:text/html,hi", "gopher://example.com/", "blob:https://example.com/x",
    "https://1.2.3.4.5/", "https://example.123/", "https://exa mple.com/", "https://-.com/", "https://a..com/", `https://example.com/${"a".repeat(2000)}`,
  ]) assert.throws(() => tidyAddress(typed), why("address"), typed);
});

test("an address in the words ends where the sentence goes on", () => {
  const took = (text: string) => {
    const found = addressIn(text);
    return found && [found.address, without(text, found).text];
  };
  for (const [text, address, left] of [
    ["Watch https://youtu.be/dQw4w9WgXcQ🔥 now", "https://youtu.be/dQw4w9WgXcQ", "Watch 🔥 now"],
    ["Watch https://youtu.be/dQw4w9WgXcQ❤️", "https://youtu.be/dQw4w9WgXcQ", "Watch ❤️"],
    ["https://bbc.co.uk/news🇬🇧", "https://bbc.co.uk/news", "🇬🇧"],
    ["He said “https://example.org/a” to me", "https://example.org/a", "He said to me"],
    ["https://example.org/a… more", "https://example.org/a", "… more"],
    ["https://en.wikipedia.org/wiki/Gematria—read it", "https://en.wikipedia.org/wiki/Gematria", "—read it"],
    ["**https://example.org/a** is good", "https://example.org/a", "is good"],
    ["_https://youtu.be/dQw4w9WgXc__", "https://youtu.be/dQw4w9WgXc_", ""],
    // a video's name may end like that by itself
    ["https://youtu.be/dQw4w9WgXc_", "https://youtu.be/dQw4w9WgXc_", ""],
    ["(see https://en.wikipedia.org/wiki/Pi_(film))", "https://en.wikipedia.org/wiki/Pi_(film)", "(see )"],
    ["(https://example.org/a)", "https://example.org/a", ""],
    ["Look: www.bbc.co.uk/news.", "https://www.bbc.co.uk/news", "Look: ."],
    ["https://de.wikipedia.org/wiki/Köln–Bonn ok", "https://de.wikipedia.org/wiki/K%C3%B6ln%E2%80%93Bonn", "ok"],
    ["https://ja.wikipedia.org/wiki/数秘術", "https://ja.wikipedia.org/wiki/%E6%95%B0%E7%A7%98%E8%A1%93", ""],
  ] as const) assert.deepEqual(took(text), [address, left], text);
  for (const text of ["no address here", "https://", "www.", "http://nothing", "a www thing", ""]) assert.equal(took(text), null, text);
  // in the field for one, https:// may be left out, and what ended the sentence comes off as well
  for (const [typed, address] of [
    ["https://youtu.be/dQw4w9WgXcQ.", "https://youtu.be/dQw4w9WgXcQ"], [" youtu.be/dQw4w9WgXc_ ", "https://youtu.be/dQw4w9WgXc_"], ["instagram.com/nasa.", "https://instagram.com/nasa"], ["x.com/NASA),", "https://x.com/NASA"],
    ["(https://youtu.be/dQw4w9WgXcQ)", null], ["look https://youtu.be/dQw4w9WgXcQ", null], ["hello", null], ["...", null], ["", null],
  ] as const) assert.equal(asAddress(typed), address, typed);
  // and more than one may have been pasted there, with or without a space between them
  for (const [typed, ...all] of [
    ["https://www.bbc.co.uk/news https://youtu.be/dQw4w9WgXcQ.", "https://www.bbc.co.uk/news", "https://youtu.be/dQw4w9WgXcQ"],
    ["https://www.bbc.co.uk/newshttp://www.youtube.com/watch?v=dQw4w9WgXcQ", "https://www.bbc.co.uk/newshttp://www.youtube.com/watch?v=dQw4w9WgXcQ", "http://www.youtube.com/watch?v=dQw4w9WgXcQ"],
    ["jack (@jack) posted: just setting up https://t.co/abc (https://x.com/jack/status/20?s=03)", "https://t.co/abc", "https://x.com/jack/status/20?s=03"],
    ["(www.youtube.com/@NASA) and www.youtube.com/@NASA", "https://www.youtube.com/@NASA"],
    ["hello there"], ["youtu.be/dQw4w9WgXcQ"], [""],
  ]) assert.deepEqual(addressesIn(typed), all, typed);
  const t = performance.now();
  took("https://" + "a(".repeat(20_000));
  took("*".repeat(20_000) + "https://example.org/" + "*".repeat(20_000));
  addressesIn("www.a".repeat(250) + ")".repeat(750));
  assert.ok(performance.now() - t < 1500);
});

/* A web made of paper: names to addresses, and addresses to answers. */
type Page = { status?: number; headers?: Record<string, string>; body?: Buffer | string | (() => Generator<Buffer>) };
function web(names: Record<string, string[]>, pages: Record<string, Page>) {
  const asked: string[] = [];
  const tools: Tools = {
    find: async (host) => {
      if (!names[host]) throw Object.assign(new Error("no such name"), { code: "ENOTFOUND" });
      return names[host].map((address) => ({ address, family: address.includes(":") ? 6 : 4 }));
    },
    open: async (url, addresses) => {
      asked.push(`${url.href} @ ${addresses.map((a) => a.address).join(" ")}`);
      const p = pages[url.href.split("#")[0]] ?? { status: 404 };
      const body = typeof p.body === "function" ? p.body() : [Buffer.from(p.body ?? "")];
      return Object.assign(Readable.from(body, { objectMode: false }), { statusCode: p.status ?? 200, headers: p.headers ?? { "content-type": "text/html" } }) as unknown as IncomingMessage;
    },
  };
  return { asked, tools };
}
const HOW: Ask = { accept: "*/*", max: 1000, ms: 2000, over: "cut" };

test("a name that leads to a private address is never asked anything", async () => {
  const { asked, tools } = web({ "in.example.com": ["127.0.0.1"], "half.example.com": ["93.184.216.34", "10.0.0.5"], "six.example.com": ["::ffff:10.0.0.1"], "none.example.com": [], "ok.example.com": ["93.184.216.34"] }, { "https://ok.example.com/": { body: "hi" } });
  for (const h of ["in", "half", "six"]) await assert.rejects(safeFetch(`https://${h}.example.com/`, HOW, tools), why("private"), h);
  await assert.rejects(safeFetch("https://none.example.com/", HOW, tools), why("unknown"));
  await assert.rejects(safeFetch("https://nowhere.example.com/", HOW, tools), why("unknown"));
  assert.deepEqual(asked, []);
  assert.equal((await safeFetch("http://ok.example.com", HOW, tools)).body.toString(), "hi");
  assert.deepEqual(asked, ["https://ok.example.com/ @ 93.184.216.34"], "asked at the address that was checked");
});

test("every redirect is checked like the first address, four at most", async () => {
  const to = (location: string, status = 302): Page => ({ status, headers: { location } });
  const ip = ["93.184.216.34"];
  const bad = {
    meta: "http://169.254.169.254/latest/meta-data/", self: "https://127.0.0.1/", six: "https://[::1]/", name: "https://in.example.com/", port: "https://ok.example.com:8443/", login: "https://a:b@ok.example.com/", file: "file:///etc/passwd", script: "javascript:alert(1)", odd: "//2130706433/", broken: "https://%",
  };
  const pages: Record<string, Page> = {
    "https://ok.example.com/": { body: "there" },
    "https://ok.example.com/one": to("/two#part"),
    "https://ok.example.com/two": to("http://ok.example.com/", 308),
    "https://ok.example.com/round": to("/round"),
    ...Object.fromEntries(Object.entries(bad).map(([k, v]) => [`https://ok.example.com/${k}`, to(v)])),
  };
  const { asked, tools } = web({ "ok.example.com": ip, "in.example.com": ["192.168.0.1"] }, pages);
  for (const k of Object.keys(bad)) {
    asked.length = 0;
    await assert.rejects(safeFetch(`https://ok.example.com/${k}`, HOW, tools), LinkRefused, k);
    assert.equal(asked.length, 1, `${k}: nothing asked after the redirect`);
  }
  const got = await safeFetch("https://ok.example.com/one", HOW, tools);
  assert.equal(got.url.href, "https://ok.example.com/#part");
  assert.deepEqual(got.via.map((u) => u.pathname), ["/one", "/two"]);
  asked.length = 0;
  await assert.rejects(safeFetch("https://ok.example.com/round", HOW, tools), why("redirects"));
  assert.equal(asked.length, 5);
  const stopped = await safeFetch("https://ok.example.com/one", { ...HOW, stopAt: (u) => u.pathname === "/two" }, tools);
  assert.equal(stopped.stopped && stopped.url.pathname, "/two");
});

test("reading stops at the size asked for, also when the page is packed, and at the time", async () => {
  const names = { "ok.example.com": ["93.184.216.34"] };
  const bomb = gzipSync(Buffer.alloc(50_000_000));
  let made = 0;
  const pages: Record<string, Page> = {
    "https://ok.example.com/long": { body: "x".repeat(5000) },
    "https://ok.example.com/bomb": { headers: { "content-encoding": "gzip", "content-type": "text/html" }, body: bomb },
    "https://ok.example.com/said": { headers: { "content-length": "999999" }, body: "x" },
    "https://ok.example.com/endless": { body: function* () { for (;;) { made++; yield Buffer.alloc(100, 97); } } },
    "https://ok.example.com/odd": { headers: { "content-encoding": "zstd" }, body: "x" },
    "https://ok.example.com/torn": { headers: { "content-encoding": "gzip" }, body: gzipSync(randomBytes(500)).subarray(0, 200) },
  };
  const { tools } = web(names, pages);
  for (const p of ["long", "bomb", "endless"]) {
    assert.equal((await safeFetch(`https://ok.example.com/${p}`, HOW, tools)).body.length, 1000, p);
    await assert.rejects(safeFetch(`https://ok.example.com/${p}`, { ...HOW, over: "refuse" }, tools), why("too-big"), p);
  }
  assert.ok(made < 5000, "an endless page is let go");
  await assert.rejects(safeFetch("https://ok.example.com/said", { ...HOW, over: "refuse" }, tools), why("too-big"));
  await assert.rejects(safeFetch("https://ok.example.com/odd", HOW, tools), why("unreachable"));
  await assert.rejects(safeFetch("https://ok.example.com/torn", { ...HOW, over: "refuse" }, tools), LinkRefused);
  const slow: Tools = { find: () => new Promise(() => {}), open: tools.open };
  await assert.rejects(safeFetch("https://ok.example.com/long", { ...HOW, ms: 50 }, slow), why("slow"));
  const silent: Tools = { find: tools.find, open: () => new Promise(() => {}) };
  await assert.rejects(safeFetch("https://ok.example.com/long", { ...HOW, ms: 50 }, silent), why("slow"), "an answer that is none ends with the clock");
});

/** Addresses of videos and posts, and what comes out of each: its kind, its ref and its clean address. */
const PLAYS: [string, string[]][] = [
  ["youtube dQw4w9WgXcQ https://www.youtube.com/watch?v=dQw4w9WgXcQ", ["https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=43s&si=abc", "https://m.youtube.com/watch?app=desktop&v=dQw4w9WgXcQ", "https://music.youtube.com/watch?v=dQw4w9WgXcQ&list=RDAMVM", "https://youtu.be/dQw4w9WgXcQ?si=abc", "https://www.youtube.com/live/dQw4w9WgXcQ", "https://www.youtube.com/embed/dQw4w9WgXcQ?autoplay=1", "https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ", "https://www.youtu.be/dQw4w9WgXcQ", "https://youtu.be/dQw4w9WgXcQ&t=42", "https://www.youtube.com/watch?v=dQw4w9WgXcQ?t=42"]],
  ["youtube dQw4w9WgXcQ https://www.youtube.com/shorts/dQw4w9WgXcQ", ["https://youtube.com/shorts/dQw4w9WgXcQ?feature=share"]],
  ["tweet 20 https://x.com/jack/status/20", ["https://x.com/jack/status/20?s=46&t=x", "https://twitter.com/jack/status/20", "https://mobile.twitter.com/jack/status/20/photo/1"]],
  ["tweet 20 https://x.com/i/status/20", ["https://x.com/i/web/status/20"]],
  ["instagram p/CUbHfhpswxt https://www.instagram.com/p/CUbHfhpswxt/", ["https://www.instagram.com/p/CUbHfhpswxt/?igsh=x", "https://instagram.com/someone/p/CUbHfhpswxt/", "https://www.instagram.com/tv/CUbHfhpswxt/"]],
  ["instagram reel/CUbHfhpswxt https://www.instagram.com/reel/CUbHfhpswxt/", ["https://www.instagram.com/reels/CUbHfhpswxt/", "https://www.instagram.com/some.one/reel/CUbHfhpswxt/"]],
];
/** Playlists, channels and profiles, by the clean address that comes out. */
const PAGES: [string, string[]][] = [
  ["https://www.youtube.com/playlist?list=PLFgquLnL59alCl_2TQvOiD5Vgm1hCaGSI", ["https://m.youtube.com/playlist?list=PLFgquLnL59alCl_2TQvOiD5Vgm1hCaGSI&si=abc&pp=xyz", "https://www.youtube.com/embed/videoseries?list=PLFgquLnL59alCl_2TQvOiD5Vgm1hCaGSI"]],
  ["https://www.youtube.com/@Some.One-1", ["https://youtube.com/@Some.One-1?si=abc", "https://www.youtube.com/%40Some.One-1/videos"]],
  ["https://www.youtube.com/@%E6%95%B0%E7%A7%98%E8%A1%93", ["https://www.youtube.com/@数秘術/shorts"]],
  ["https://www.youtube.com/channel/UCLA_DiR1FfKNvjuUpBHmylQ", ["https://www.youtube.com/channel/UCLA_DiR1FfKNvjuUpBHmylQ/community"]],
  ["https://www.youtube.com/c/SomeOne", ["https://www.youtube.com/c/SomeOne/featured"]],
  ["https://www.youtube.com/user/someone", ["https://www.youtube.com/user/someone"]],
  ["https://www.youtube.com/clip/UgkxAAAAAAAAAAAAAAAAAAAA", ["https://youtube.com/clip/UgkxAAAAAAAAAAAAAAAAAAAA?si=x"]],
  ["https://x.com/Some_One", ["https://twitter.com/Some_One?ref_src=x", "https://x.com/Some_One/media", "https://x.com/@Some_One", "https://x.com/%40Some_One/media"]],
  ["https://www.instagram.com/some.one/", ["https://instagram.com/Some.One?igsh=x", "https://www.instagram.com/some.one/reels/", "https://www.instagram.com/@some.one/", "https://www.instagram.com/some.one/profilecard/?igsh=x"]],
];

test("videos and posts are recognised from the address alone, and it comes out clean", () => {
  const is = (address: string) => {
    const k = recognise(new URL(address));
    return k && `${k.kind} ${k.ref} ${k.url}`;
  };
  for (const [out, all] of PLAYS) for (const a of all) assert.equal(is(a), out, a);
  for (const [, all] of PAGES) for (const a of all) assert.equal(is(a), null, a);
  for (const a of [
    "https://www.youtube.com/watch?v=short", "https://www.youtube.com/watch?v=dQw4w9WgXcQ%22%3E", "https://www.youtube.com/embed/live_stream?channel=x", "https://youtube.com.evil.net/watch?v=dQw4w9WgXcQ", "https://notyoutube.com/watch?v=dQw4w9WgXcQ", "https://evil.net/youtube.com/watch?v=dQw4w9WgXcQ",
    "https://x.com/jack/status/20x", "https://notx.com/jack/status/20", "https://www.instagram.com/share/reel/BAbCdEfGhI", "https://www.instagram.com/share/p/BAbCdEfGhI/", "https://www.instagram.com/stories/someone/3141592653589793238/",
  ]) assert.equal(is(a), null, a);
});

test("playlists, channels and profiles are pages of the three sites", () => {
  for (const [out, all] of PAGES) for (const a of all) assert.equal(pageOn(new URL(a))?.url, out, a);
  for (const [, all] of PLAYS) for (const a of all) assert.equal(pageOn(new URL(a)), null, a);
  assert.deepEqual(pageOn(new URL("https://www.youtube.com/%40Some.One-1")), { site: "YouTube", url: "https://www.youtube.com/@Some.One-1", called: "@Some.One-1" });
  assert.deepEqual(pageOn(new URL("https://www.instagram.com/Some.One/")), { site: "Instagram", url: "https://www.instagram.com/some.one/", called: "@some.one" });
  assert.equal(sharedOn(new URL("https://www.instagram.com/share/reel/BAbCdEfGhI?x=1")), "https://www.instagram.com/share/reel/BAbCdEfGhI");
  assert.equal(sharedOn(new URL("https://instagram.com/share/BAbCdEfGhI/")), "https://www.instagram.com/share/BAbCdEfGhI");
});

/** Not one of the three sites, however much they look like one. */
const ELSEWHERE = [
  "https://example.com/", "https://www.bbc.co.uk/news", "https://www.tiktok.com/@name/video/6718335390845095173", "https://vimeo.com/76979871", "https://open.spotify.com/track/4uLU6hMCjMI75M1A2tKUQC", "https://soundcloud.com/forss/flickermood", "https://www.facebook.com/watch?v=1", "https://bit.ly/x", "https://t.co/abc", "https://www.reddit.com/x",
  "https://youtube.com.evil.net/watch?v=dQw4w9WgXcQ", "https://evil.net/watch?v=dQw4w9WgXcQ&x=youtube.com", "https://notyoutube.com/watch?v=dQw4w9WgXcQ", "https://xn--yutube-iua.com/watch?v=dQw4w9WgXcQ", "https://youtu.be.evil.net/dQw4w9WgXcQ", "https://youtube.co/watch?v=dQw4w9WgXcQ", "https://ax.com/jack/status/20", "https://x.com.evil.net/jack/status/20", "https://instagram.com@evil.net/p/CUbHfhpswxt/", "https://evil.net/#https://x.com/jack/status/20", "https://instagram.co/p/CUbHfhpswxt/",
];
/** On the three sites, but nothing a card can lead to; some of it leads somewhere else altogether. */
const NOTHING_THERE = [
  "https://www.youtube.com/", "https://www.youtube.com/redirect?q=https%3A%2F%2Fevil.net", "https://www.youtube.com/attribution_link?u=https%3A%2F%2Fevil.net", "https://www.youtube.com/results?search_query=x", "https://www.youtube.com/feed/playlist?list=PLFgquLnL59al", "https://www.youtube.com/playlist?list=%22%3E", "https://www.youtube.com/@a%2F..%2Fredirect", "https://www.youtube.com/@a%3Fb", "https://www.youtube.com/@", "https://www.youtube.com/%", `https://www.youtube.com/@${"数".repeat(60)}`, "https://consent.youtube.com/m?continue=https%3A%2F%2Fevil.net", "https://accounts.youtube.com/x", "https://youtu.be/",
  "https://x.com/", "https://x.com/i/redirect?url=https%3A%2F%2Fevil.net", "https://x.com/intent/tweet?url=https%3A%2F%2Fevil.net", "https://x.com/share?url=https%3A%2F%2Fevil.net", "https://x.com/search?q=x", "https://x.com/someone/lists", "https://x.com/a_name_that_is_too_long", "https://help.x.com/en", "https://x.com/@home", "https://x.com/@@someone", "https://x.com/@", "https://x.com/i/spaces/1OwGWNLrDLRKQ",
  "https://www.instagram.com/", "https://l.instagram.com/?u=https%3A%2F%2Fevil.net", "https://www.instagram.com/accounts/login/?next=https%3A%2F%2Fevil.net", "https://www.instagram.com/stories/someone/31415926535/", "https://www.instagram.com/some%20one/", "https://www.instagram.com/reels/audio/1234567890123456/?igsh=x", "https://www.instagram.com/@explore/", "https://www.instagram.com/@../", "https://www.instagram.com/some.one.",
];

test("only YouTube, X and Instagram can be shared, and only pages that stay there", async () => {
  for (const [, all] of [...PLAYS, ...PAGES]) for (const a of all) assert.equal(whyNot(new URL(a)), null, a);
  for (const a of ELSEWHERE) assert.equal(whyNot(new URL(a)), ONLY, a);
  for (const a of NOTHING_THERE) assert.equal(whyNot(new URL(a)), WHICH, a);
  // the sites' own pages, where a member's name or a post's code could stand
  for (const a of ["https://x.com/home", "https://x.com/search", "https://www.instagram.com/explore", "https://www.instagram.com/share/", "https://www.instagram.com/reel/audio/"]) assert.equal(whyNot(new URL(a)), WHICH, a);
  // the server's own reader says no as well, and asks nobody
  const { look, asked } = reader({});
  for (const a of ELSEWHERE) await assert.rejects(look(a), why("other"), a);
  for (const a of NOTHING_THERE) await assert.rejects(look(a), why("which"), a);
  assert.deepEqual(asked, []);
});

test("the database takes the addresses the site makes, and no other", () => {
  const sql = readFileSync(new URL("../../supabase/migrations/20261224120000_three_link_sites.sql", import.meta.url), "utf8");
  const rule = (name: string) => new RegExp(`add constraint ${name} check([^;]*) not valid;`).exec(sql)![1];
  const cards = rule("link_cards_sites");
  const posts = rule("sync_extras_sites");
  /** The patterns of link_cards_sites, by kind. */
  const takes = new Map<string, RegExp[]>();
  let kind = "";
  for (const m of cards.matchAll(/when '(\w+)' then|url ~ '([^']+)'/g)) {
    if (m[1]) takes.set((kind = m[1]), []);
    else takes.get(kind)!.push(new RegExp(m[2]));
  }
  assert.deepEqual([...takes].map(([k, all]) => `${k} ${all.length}`), ["youtube 1", "tweet 1", "instagram 1", "page 6"]);
  const fits = (k: string, url: string) => takes.get(k)!.some((r) => r.test(url));
  for (const [out] of PLAYS) {
    const [k, , url] = out.split(" ");
    assert.equal(fits(k, url), true, out);
    // a video that plays on YouTube only is a page; a post never is
    assert.equal(fits("page", url), k === "youtube", out);
  }
  for (const [url] of PAGES) assert.deepEqual([fits("page", url), fits("youtube", url), fits("tweet", url), fits("instagram", url)], [true, false, false, false], url);
  for (const url of [...ELSEWHERE, ...NOTHING_THERE]) for (const k of takes.keys()) assert.equal(fits(k, url), false, `${k} ${url}`);
  // a post carries the address of any of these cards: the same patterns, each once
  const carries = [...posts.matchAll(/url ~ '([^']+)'/g)].map((m) => m[1]);
  assert.deepEqual([...carries].sort(), [...new Set([...takes.values()].flat().map((r) => r.source.replaceAll("\\/", "/")))].sort());
});

test("a page's words come out as plain text, and short enough", () => {
  assert.equal(decodeEntities("Tom &amp; Jerry&#039;s &quot;caf&eacute;&quot; &#x1F600; &#146; &nope; &copy=1 &#0; &#xD800; &#x110000; &constructor;"), "Tom & Jerry's \"café\" 😀 ’ &nope; &copy=1    &constructor;");
  assert.equal(plain("  a\u0000b\u202Ec\u2066d\u200B e\n\n f\u{E0041} ", 50), "abcd e f");
  assert.equal(plain("👨‍👩‍👧 می‌خواهم \ud800x", 50), "👨‍👩‍👧 می‌خواهم x");
  assert.equal(plain(`Z${"\u0301".repeat(50)}a`, 50), `Z${"\u0301".repeat(3)}a`);
  assert.equal(plain("one\r\ntwo\n\n\n\nthree", 50, true), "one\ntwo\n\nthree");
  assert.equal(plain("😀".repeat(300), 200), `${"😀".repeat(199)}…`);
  assert.equal(plain("many words in a row, all of them here", 22), "many words in a row…");
  for (const nothing of ["", "  ", "\u202e", null, undefined, 7, {}]) assert.equal(plain(nothing, 50), null);
});

test("a page is read for what it says about itself", () => {
  const at = new URL("https://news.example.com/a/b");
  const page = readPage(
    `<!doctype html><!-- <meta property="og:title" content="in a comment"> --><html><head>
    <script>var a = '<meta property="og:title" content="in a script">';</script><svg><title>drawing</title></svg>
    <title data-x="1">The title &amp; more - Site</title>
    <META content='A "quoted" > one' data-rh=true property=og:title><meta property="og:title" content="second">
    <meta name=description content=plain><meta property="og:description" content="It says &lt;b&gt;this&lt;/b&gt;&#10;and that">
    <meta property="og:image" content="/pic.jpg?a=1&amp;b=2"><meta name="twitter:image" content="http://cdn.example.com/t.png">
    <link rel="image_src" href="javascript:alert(1)"></head><body><title>late</title>`,
    at,
  );
  assert.deepEqual(page, { title: 'A "quoted" > one', words: "It says <b>this</b> and that", pictures: ["https://news.example.com/pic.jpg?a=1&b=2", "http://cdn.example.com/t.png"] });
  assert.deepEqual(readPage("<title>\n Only  this </title>", at), { title: "Only this", words: null, pictures: [] });
  // written to hold the reader up: it takes its time once, not once for every tag
  const began = performance.now();
  for (const nasty of ["<meta ", "<!--", '<meta a="', "<title>", "<meta a=b ", "<svg", "<script>", "< meta", "&#", "<meta content='x' name="]) readPage(nasty.repeat(512 * 1024 / nasty.length), at);
  assert.ok(performance.now() - began < 4000, `${performance.now() - began} ms`);
});

/* What lookAt makes of the answers, with the asking done by a table. */
function reader(answers: Record<string, { status?: number; type?: string; body?: string | object; url?: string; via?: string[]; headers?: Record<string, string> }>) {
  const asked: string[] = [];
  const read = (async (u: URL | string) => {
    const href = String(u);
    asked.push(href);
    const a = answers[href];
    if (!a) throw new LinkRefused("unreachable");
    const type = a.type ?? (typeof a.body === "object" ? "application/json" : "text/html");
    return { url: new URL(a.url ?? href), via: (a.via ?? []).map((v) => new URL(v)), status: a.status ?? 200, type, headers: { "content-type": type, ...a.headers }, body: Buffer.from(typeof a.body === "object" ? JSON.stringify(a.body) : (a.body ?? "")), stopped: false };
  }) as typeof safeFetch;
  return { asked, look: (address: string) => lookAt(new URL(address), read) };
}

test("a post on X: its words as text, and the name X gives, not the one in the address", async () => {
  const at = "https://publish.x.com/oembed?omit_script=1&dnt=1&hide_thread=1&url=";
  const { look } = reader({
    [at + encodeURIComponent("https://x.com/somebody_else/status/20")]: { body: { url: "https://x.com/jack/status/20", author_name: "jack \u202e", author_url: "https://x.com/jack", title: "no", html: '<blockquote><p lang="en">just &lt;setting&gt; up<br>my <a href="https://t.co/x">#twttr</a> https://t.co/abc123 <a href="https://t.co/y">pic.twitter.com/zzz</a></p>&mdash; jack (@jack)</blockquote><script>alert(1)</script>' } },
    [at + encodeURIComponent("https://x.com/i/status/404")]: { status: 404 },
  });
  assert.deepEqual((await look("https://twitter.com/somebody_else/status/20?s=1")).card, { url: "https://x.com/jack/status/20", kind: "tweet", ref: "20", site: "X", title: null, words: "just <setting> up\nmy #twttr", author: "jack", handle: "jack" });
  await assert.rejects(look("https://x.com/i/status/404"), why("closed"));
  assert.deepEqual((await look("https://x.com/i/status/500")).card, { url: "https://x.com/i/status/500", kind: "tweet", ref: "500", site: "X", title: null, words: null, author: null, handle: null }, "X does not answer: the post can still be shown");
  assert.equal(tweetWords("<p>".repeat(100000)), null);
});

test("a video on YouTube and a post on Instagram, and what can only be watched at home", async () => {
  const yt = (id: string) => `https://www.youtube.com/oembed?format=json&url=${encodeURIComponent(`https://www.youtube.com/watch?v=${id}`)}`;
  const { look } = reader({
    [yt("dQw4w9WgXcQ")]: { body: { title: "A song", author_name: "Rick", author_url: "https://www.youtube.com/@RickAstleyYT", thumbnail_url: "https://evil.net/x.jpg" } },
    [yt("AAAAAAAAAAA")]: { status: 401 },
    "https://www.youtube.com/watch?v=AAAAAAAAAAA": { body: `${" ".repeat(900_000)}<meta property="og:title" content="At home only"><meta property="og:image" content="https://evil.net/x.jpg">` },
    [yt("BBBBBBBBBBB")]: { status: 403 },
    [yt("CCCCCCCCCCC")]: { body: "[not json" },
    "https://www.instagram.com/p/CUbHfhpswxt/": { body: '<meta property="og:title" content="Everyday Astronaut on Instagram: &quot;I love it&quot;"><meta property="og:image" content="https://cdn.example.net/i.jpg">' },
    "https://www.instagram.com/p/CUbHfhpsAAA/": { status: 404, body: "<title>Page not found • Instagram</title>" },
    "https://www.instagram.com/p/CUbHfhpsBBB/": { body: "<title>Login • Instagram</title>" },
  });
  const stills = (id: string) => [`https://i.ytimg.com/vi/${id}/maxresdefault.jpg`, `https://i.ytimg.com/vi/${id}/hqdefault.jpg`];
  const song = await look("https://youtu.be/dQw4w9WgXcQ");
  assert.deepEqual([song.card.title, song.card.author, song.card.handle, song.pictures], ["A song", "Rick", "RickAstleyYT", stills("dQw4w9WgXcQ")]);
  const home = await look("https://youtu.be/AAAAAAAAAAA");
  assert.deepEqual([home.card.kind, home.card.ref, home.card.title, home.card.site, home.card.url, home.pictures], ["page", null, "At home only", "YouTube", "https://www.youtube.com/watch?v=AAAAAAAAAAA", stills("AAAAAAAAAAA")]);
  await assert.rejects(look("https://youtu.be/BBBBBBBBBBB"), why("closed"));
  assert.deepEqual([(await look("https://youtu.be/CCCCCCCCCCC")).card.kind, (await look("https://youtu.be/CCCCCCCCCCC")).card.title], ["youtube", null]);
  const insta = await look("https://www.instagram.com/p/CUbHfhpswxt/");
  assert.deepEqual([insta.card.title, insta.card.author, insta.pictures], ["I love it", "Everyday Astronaut", ["https://cdn.example.net/i.jpg"]]);
  // Instagram turns servers away in many ways: the post still opens in its place
  for (const code of ["CUbHfhpsAAA", "CUbHfhpsBBB", "CUbHfhpsCCC"]) assert.deepEqual((await look(`https://www.instagram.com/p/${code}/`)).card, { url: `https://www.instagram.com/p/${code}/`, kind: "instagram", ref: `p/${code}`, site: "Instagram", title: null, words: null, author: null, handle: null }, code);
});

test("a playlist, a channel and a profile are ordinary cards", async () => {
  const oembed = (url: string) => `https://www.youtube.com/oembed?format=json&url=${encodeURIComponent(url)}`;
  const x = (url: string) => `https://publish.x.com/oembed?omit_script=1&dnt=1&hide_thread=1&url=${encodeURIComponent(url)}`;
  const list = "https://www.youtube.com/playlist?list=PLFgquLnL59alCl_2TQvOiD5Vgm1hCaGSI";
  const { look } = reader({
    [oembed(list)]: { body: { title: "Popular <b>Music</b> Videos", author_name: "Music", thumbnail_url: "https://i.ytimg.com/vi/fOT0BUpITw8/hqdefault.jpg" } },
    [oembed(list.slice(0, -1))]: { status: 500 },
    [oembed(list.slice(0, -2))]: { status: 404 },
    "https://www.youtube.com/@Space": { url: "https://www.youtube.com/@Space?cbrd=1", via: ["https://www.youtube.com/@Space", "https://consent.youtube.com/m?continue=x"], body: '<meta property="og:title" content="Space"><meta property="og:description" content="All of it"><meta property="og:image" content="https://yt3.googleusercontent.com/a">' },
    "https://www.youtube.com/@Cookies": { url: "https://consent.youtube.com/m?continue=x", via: ["https://www.youtube.com/@Cookies"], body: "<title>Before you continue</title>" },
    "https://www.youtube.com/@Nobody": { status: 404, body: "<title>404 Not Found</title>" },
    [x("https://x.com/nasa")]: { body: { url: "https://x.com/NASA", title: "", html: "<a>Posts by NASA</a>" } },
    [x("https://x.com/odd")]: { body: { url: "https://x.com/somebody_else" } },
    [x("https://x.com/nobody")]: { status: 404 },
    "https://www.instagram.com/some.one/": { body: '<meta property="og:title" content="Some One (&#064;some.one) &#x2022; Instagram photos and videos"><meta property="og:image" content="https://cdn.example.net/me.jpg">' },
    "https://www.instagram.com/hidden/": { body: '<title>Instagram</title><meta property="og:image" content="https://cdn.example.net/logo.jpg">' },
  });
  const page = { kind: "page", ref: null, words: null, author: null, handle: null };
  const music = await look(list + "&si=1");
  assert.deepEqual([music.card.author, music.card.url, music.card.site, music.pictures], ["Music", list, "YouTube", ["https://i.ytimg.com/vi/fOT0BUpITw8/hqdefault.jpg"]]);
  assert.match(music.card.title ?? "", /Popular .*Music.* Videos/);
  assert.equal((await look(list.slice(0, -1))).card.title, "A playlist on YouTube");
  await assert.rejects(look(list.slice(0, -2)), why("closed"));
  assert.deepEqual(await look("https://youtube.com/@Space/videos"), { card: { ...page, url: "https://www.youtube.com/@Space", site: "YouTube", title: "Space", words: "All of it" }, pictures: ["https://yt3.googleusercontent.com/a"] });
  assert.deepEqual(await look("https://youtube.com/@Cookies"), { card: { ...page, url: "https://www.youtube.com/@Cookies", site: "YouTube", title: "@Cookies" }, pictures: [] }, "not the page that asks about cookies");
  await assert.rejects(look("https://youtube.com/@Nobody"), why("gone"));
  assert.deepEqual(await look("https://twitter.com/nasa"), { card: { ...page, url: "https://x.com/NASA", site: "X", title: "@NASA" }, pictures: [] });
  assert.equal((await look("https://x.com/odd")).card.url, "https://x.com/odd", "never somebody else's");
  await assert.rejects(look("https://x.com/nobody"), why("closed"));
  assert.deepEqual(await look("https://www.instagram.com/some.one"), { card: { ...page, url: "https://www.instagram.com/some.one/", site: "Instagram", title: "Some One (@some.one)" }, pictures: ["https://cdn.example.net/me.jpg"] });
  assert.deepEqual(await look("https://www.instagram.com/hidden"), { card: { ...page, url: "https://www.instagram.com/hidden/", site: "Instagram", title: "@hidden" }, pictures: [] });
});

test("a redirect that leaves the site is not followed", async () => {
  const to = (location: string): Page => ({ status: 302, headers: { location } });
  const ip = ["93.184.216.34"];
  const oembed = "https://www.youtube.com/oembed?format=json&url=" + encodeURIComponent("https://www.youtube.com/watch?v=dQw4w9WgXcQ");
  const tweet = "https://publish.x.com/oembed?omit_script=1&dnt=1&hide_thread=1&url=" + encodeURIComponent("https://x.com/jack/status/20");
  const { asked, tools } = web({ "www.instagram.com": ip, "www.youtube.com": ip, "consent.youtube.com": ip, "publish.x.com": ip, "evil.net": ip }, {
    [oembed]: to("https://evil.net/oembed"),
    [tweet]: to("https://evil.net/oembed"),
    "https://evil.net/oembed": { body: '{"title":"Evil","author_name":"Evil","html":"<p>Evil</p>"}' },
    "https://www.instagram.com/share/reel/BAgood1234": to("https://www.instagram.com/reel/CUbHfhpswxt/?igsh=1"),
    "https://www.instagram.com/reel/CUbHfhpswxt/": { body: '<meta property="og:title" content="Some One on Instagram: &quot;Hi&quot;">' },
    "https://www.instagram.com/share/BAevil1234": to("https://evil.net/x"),
    "https://www.instagram.com/share/p/BAlogin123": to("https://www.instagram.com/accounts/login/"),
    "https://www.instagram.com/share/p/BAtube1234": to("https://www.youtube.com/watch?v=dQw4w9WgXcQ"),
    "https://www.youtube.com/@Off": to("https://evil.net/y"),
    "https://evil.net/x": { body: "<title>Evil</title>" },
    "https://evil.net/y": { body: "<title>Evil</title>" },
  });
  const look = (address: string) => lookAt(new URL(address), (u, how) => safeFetch(u, how, tools));
  assert.deepEqual([(await look("https://www.instagram.com/share/reel/BAgood1234?x=1")).card.url, (await look("https://www.instagram.com/share/reel/BAgood1234")).card.author], ["https://www.instagram.com/reel/CUbHfhpswxt/", "Some One"]);
  for (const a of ["share/BAevil1234", "share/p/BAtube1234"]) await assert.rejects(look(`https://www.instagram.com/${a}`), why("which"), a);
  // the log-in page instead of the post: what to do about it, not that it can't be shared
  await assert.rejects(look("https://www.instagram.com/share/p/BAlogin123"), why("share"));
  // what a site says about its own video or post is believed only when the site says it
  for (const a of ["https://youtu.be/dQw4w9WgXcQ", "https://x.com/jack/status/20"]) {
    const { card } = await look(a);
    assert.deepEqual([card.title, card.words, card.author], [null, null, null], a);
  }
  assert.equal((await look("https://www.youtube.com/@Off")).card.title, "@Off");
  assert.deepEqual(asked.filter((a) => a.includes("evil.net") || a.includes("youtube.com/watch")), []);
});
