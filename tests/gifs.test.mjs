import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { canKeep, findGifs, GIFS, gifCode, gifFile, gifInLine, gifName, roomBeside, splitGif, withGif } from "../src/lib/community/gifs.ts";

/** One from the GIF search, as the picker hands it on. */
const found = (over = {}) => ({ url: "https://static2.klipy.com/ii/4e7bea9f7a3371424e6c16ebc93252fe/65/36/fL52UmUgqwUZCxHYlp.webp", wide: 498, high: 280, says: "Shocked Cat", ...over });
const dots = (s) => Array.from(s, (c) => String.fromCharCode(0x2800 + c.charCodeAt(0))).join("");

test("every reaction offered is drawn, and every one drawn is offered", () => {
  const ids = GIFS.map((g) => g.id);
  assert.equal(new Set(ids).size, ids.length);
  assert.deepEqual([...ids].sort(), readdirSync("scripts/reactions/scenes").map((f) => f.replace(/\.js$/, "")).sort());
  for (const g of GIFS) {
    const sizes = ["", "-small", "-still"].map((how) => {
      const file = "public" + gifFile(g, how);
      assert.ok(existsSync(file), file);
      return statSync(file).size;
    });
    // a phone on a slow line loads a few of these at once
    assert.ok(sizes[0] < 420_000, `${g.id} is ${sizes[0]} bytes`);
    assert.ok(sizes[1] < 110_000, `${g.id}-small is ${sizes[1]} bytes`);
    // it moves: an animated WebP says so in its header
    assert.ok(readFileSync("public" + gifFile(g)).subarray(0, 40).includes("ANIM"), `${g.id} does not move`);
  }
  assert.equal(readdirSync("public/reactions").length, GIFS.length * 3);
});

test("a message comes apart into the words and the reaction it was made of", () => {
  for (const g of GIFS)
    for (const words of ["", "so true", "one\ntwo", "[gif: nothing we have]", "🔥 @Paper Owl #33"]) {
      const body = withGif(words, g);
      assert.deepEqual(splitGif(body), { words, gif: g });
      assert.ok(body.length <= words.length + 32);
    }
  // the most the words may have beside it is just what still fits
  for (const g of GIFS) assert.equal(withGif("x".repeat(roomBeside(g, 500)), g).length, 500);
  assert.equal(roomBeside(null, 500), 500);
  assert.equal(withGif("  so true ", null), "so true");
  assert.equal(gifCode(GIFS[0]), "[gif: mind blown]");
});

test("only a reaction we have, at the very end, is taken for one", () => {
  for (const said of ["", "so true", "[gif: something else]", "[gif: mind blown] is my favourite", "[gif:]", "[gif: ]", "[gif: ../../../secret]", "[gif: mind-blown]", "x[gif: mind blown]", "constructor [gif: constructor]"]) assert.deepEqual(splitGif(said), { words: said, gif: null }, said);
  // typed by hand it is as good
  assert.equal(splitGif("wow [GIF: Mind Blown]  ").gif, GIFS[0]);
});

test("in a list of chats it reads as words", () => {
  assert.equal(gifInLine(withGif("so true", GIFS[0])), "so true · GIF: Mind blown");
  assert.equal(gifInLine("[gif: no way]"), "GIF: No way");
  assert.equal(gifInLine("so true"), "so true");
  // the database quotes 140 characters and may stop in the middle of one
  assert.equal(gifInLine("a long line\n[gif: not a coin"), "a long line · GIF");
  assert.equal(gifInLine("look [here"), "look [here");
});

test("a search finds what somebody would call it", () => {
  const ids = (q) => findGifs(q).map((g) => g.id);
  assert.equal(findGifs("").length, GIFS.length);
  assert.equal(ids("mind")[0], "mind-blown");
  assert.equal(ids("good morning")[0], "gm");
  assert.equal(ids("Déjà vu")[0], "deja-vu");
  assert.equal(ids("lets go")[0], "lets-go");
  assert.equal(ids("it's all")[0], "connected");
  assert.ok(ids("wow").includes("no-way"));
  assert.deepEqual(ids("zzzz"), []);
});

test("one from the GIF search goes into a message and comes out of it the same, but for what it is called", () => {
  const some = [found(), found({ says: "" }), found({ url: "https://static.klipy.com/ii/ab/1/2/x-Y_z~1.webp?v=2&s=a%20b", wide: 10, high: 9999 }), found({ says: "I Will Find You" })];
  for (const g of some)
    for (const words of ["", "so true", "one\ntwo", "[gif: mind blown]", "🔥 @Paper Owl #33"]) {
      const body = withGif(words, g);
      assert.deepEqual(splitGif(body), { words, gif: { ...g, says: "" } });
      // neither its address nor what it is called stands in there in plain letters
      assert.match(body.slice(words.length), /^\n?\[gif: [bdglmqvz]{4} [\u2800-\u28ff]+\]$/);
    }
  for (const g of some) assert.equal(withGif("x".repeat(roomBeside(g, 500)), g).length, 500);
  assert.equal(gifFile(found()), found().url);
  assert.equal(gifInLine(withGif("so true", found())), "so true · GIF");
  assert.equal(gifInLine(withGif("", found())), "GIF");
  // cut in the middle of the signs, as the database cuts a line it quotes
  const whole = withGif("so true", found());
  for (let i = "so true\n[gif:".length; i < whole.length; i++) assert.equal(gifInLine(whole.slice(0, i)), "so true · GIF", String(i));
});

test("whatever is written by hand, only a file at the GIF search is ever shown", () => {
  const hosts = ["https://evil.example/x.webp", "https://static.klipy.com.evil.example/x.webp", "https://api.klipy.com/api/v1/k/gifs/trending", "http://static.klipy.com/ii/x.webp", "https://static.klipy.com@evil.example/x.webp", "https://static.klipy.com:8443/ii/x.webp", "//static.klipy.com/x.webp", "javascript:alert(1)", "https://static.klipy.com/", 'https://static.klipy.com/x.webp" onerror="1', "https://static.klipy.com/" + "x".repeat(400)];
  for (const url of hosts) assert.equal(canKeep(url), false, url);
  const by = ["498x280 @evil.example/x.webp", "498x280 .evil.example/x.webp", "498x280 2.evil.example/x.webp", "498x280 9evil/x.webp", "498x280 //evil.example/x.webp", "498x280 https://evil.example/x", "x280 /ii/abcd.webp", "498x /ii/abcd.webp", "99999x280 /ii/abcd.webp", "498x280 /ii/a b.webp", '498x280 /ii/a"b.webp', "498x280 /ii/<b>.webp", "498x280 ", "", "\n498x280 /ii/abcd.webp"];
  for (const inside of by) {
    const { gif } = splitGif(`look [gif: bdgl ${dots(inside)}]`);
    if (gif) assert.match(gif.url, /^https:\/\/static\d?\.klipy\.com\/[^/]?/, inside);
    if (gif) assert.equal(new URL(gif.url).host.replace(/^static\d?/, ""), ".klipy.com", inside);
  }
  // nobody can write what one is called: with words in it, it is only words
  assert.equal(splitGif(`look [gif: Free money ${dots("498x280 /ii/abcd.webp")}]`).gif, null);
  // one with more behind it is not at the end, and one inside another is only words
  assert.equal(splitGif(withGif("", found()) + " and more").gif, null);
  assert.equal(splitGif(`[gif: a [gif: bdgl ${dots("498x280 /ii/abcd.webp")}]`).words, "[gif: a");
});

test("two of them are different words to the points rule, and the same one is the same", () => {
  // social_round.sql, earn(): letters and digits only, and the same again within a week earns nothing
  const asPointsRead = (body) => body.toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");
  const at = (n) => found({ url: `https://static.klipy.com/ii/4e7bea9f7a3371424e6c16ebc93252fe/65/36/fL52Um${n}.webp` });
  assert.equal(asPointsRead(withGif("", at(1))), asPointsRead(withGif("", at(1))));
  const seen = new Set(Array.from({ length: 500 }, (_, n) => asPointsRead(withGif("", at(n)))));
  assert.ok(seen.size > 460, `${seen.size} of 500`);
  for (const s of seen) assert.match(s, /^gif[bdglmqvz]{4}$/);
});

test("what it is called is said where one is chosen", () => {
  assert.equal(gifName(found()), "GIF: Shocked Cat");
  assert.equal(gifName(found({ says: "" })), "GIF");
  assert.equal(gifName(GIFS[0]), "GIF: Mind blown");
});

test("an answer of the GIF search is read, and what could not be sent is left out", async () => {
  const { readOffer, GIF_SEARCH } = await import("../src/lib/community/klipy.ts");
  // no key, no search: the picker is the site's own GIFs, as it was
  assert.equal(GIF_SEARCH, false);
  const at = (name) => `https://static.klipy.com/ii/ab/1/2/${name}`;
  const shot = (name, size, width = 498, height = 280) => ({ url: at(name), width, height, size });
  const item = (over = {}) => ({ id: 1, slug: "shocked-cat", title: "Shocked Cat GIF", type: "gif", blur_preview: "data:image/jpeg;base64,/9j/4AAQ", file: { hd: { webp: shot("hd.webp", 300_000) }, md: { webp: shot("md.webp", 200_000) }, sm: { webp: shot("sm.webp", 90_000, 220, 124), jpg: shot("sm.jpg", 5_000, 220, 124) }, xs: { webp: shot("xs.webp", 30_000, 90, 51) } }, ...over });
  assert.deepEqual(readOffer(item()), { url: at("hd.webp"), wide: 498, high: 280, says: "Shocked Cat", small: at("sm.webp"), still: at("sm.jpg"), first: "data:image/jpeg;base64,/9j/4AAQ" });
  // a very heavy one goes a size down
  const heavy = item();
  heavy.file.hd.webp.size = 4_000_000;
  assert.equal(readOffer(heavy).url, at("md.webp"));
  heavy.file.md.webp.size = 4_000_000;
  assert.equal(readOffer(heavy).url, at("sm.webp"));
  // only one size there: that one, everywhere
  const one = item({ file: { md: { webp: shot("md.webp", 5_000_000) } } });
  assert.deepEqual([readOffer(one).url, readOffer(one).small, readOffer(one).still], [at("md.webp"), at("md.webp"), null]);
  for (const bad of [null, 7, "x", {}, item({ type: "ad" }), item({ file: null }), item({ file: {} }), item({ file: { hd: { webp: { url: "https://evil.example/x.webp", width: 498, height: 280 } } } }), item({ file: { hd: { webp: { url: at("x.webp"), width: 0, height: 280 } } } }), item({ file: { hd: { webp: { url: at("x.webp"), width: "498", height: 280 } } } })]) assert.equal(readOffer(bad), null);
  assert.equal(readOffer(item({ blur_preview: "https://evil.example/x.png" })).first, null);
  assert.equal(readOffer(item({ blur_preview: 'data:image/svg+xml;base64,AAAA' })).first, null);
  assert.equal(readOffer(item({ title: undefined })).says, "");
  assert.equal(readOffer(item({ title: "  Gift\n Giver  gif" })).says, "Gift Giver");
  assert.equal(readOffer(item({ title: "word ".repeat(40) })).says.length, 80);
  // whatever it offers can be kept in a message
  const { url, wide, high, says } = readOffer(item());
  const gif = { url, wide, high, says };
  assert.deepEqual(splitGif(withGif("so true", gif)).gif, { ...gif, says: "" });
});
