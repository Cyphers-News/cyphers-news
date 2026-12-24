/**
 * Regression tests for members' videos on Sync: what counts as a video, and
 * taking out where and when one was filmed without moving a byte of the rest.
 * Run: node --test tests/security/
 *
 * The files are put together here, box by box; nothing touches the network
 * or the database.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { sniffClip, withoutPlace } from "../../src/lib/uploads/clip-file.ts";

const ascii = (s: string) => Buffer.from(s, "latin1");
const u32 = (...n: number[]) => {
  const b = Buffer.alloc(n.length * 4);
  n.forEach((v, i) => b.writeUInt32BE(v, i * 4));
  return b;
};
const box = (type: string, ...parts: Buffer[]) => {
  const inside = Buffer.concat(parts);
  return Buffer.concat([u32(8 + inside.length), ascii(type), inside]);
};
const ftyp = (major: string, ...others: string[]) => box("ftyp", ascii(major), u32(512), ...others.map(ascii));
const blob = (b: Buffer, type = "video/mp4") => new Blob([new Uint8Array(b)], { type });
const bytesOf = async (b: Blob) => Buffer.from(await b.arrayBuffer());

test("a video is known by its first bytes, never by its name", () => {
  assert.equal(sniffClip(ftyp("isom", "isom", "iso2", "avc1", "mp41")), "video/mp4");
  assert.equal(sniffClip(ftyp("mp42", "isom")), "video/mp4");
  assert.equal(sniffClip(ftyp("qt  ", "qt  ")), "video/quicktime");
  assert.equal(sniffClip(ftyp("NIKO", "isom", "mp42")), "video/mp4", "a camera's own name first");
  const webm = Buffer.concat([Buffer.from([0x1a, 0x45, 0xdf, 0xa3, 0x8b, 0x42, 0x86, 0x81, 0x01, 0x42, 0x82, 0x84]), ascii("webm"), Buffer.alloc(8)]);
  assert.equal(sniffClip(webm), "video/webm");
});

test("anything else is not a video, whatever it is called", () => {
  const no: [string, Buffer][] = [
    ["a web page", ascii("<!doctype html><script>alert(1)</script>")],
    ["a web page behind a box's name", Buffer.concat([ascii("<!--"), ascii("ftypisom--><script>alert(1)</script>")])],
    ["an SVG", ascii('<svg xmlns="http://www.w3.org/2000/svg" onload="alert(1)"></svg>')],
    ["a PNG", Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(20)])],
    ["a PDF", ascii("%PDF-1.7\n1 0 obj something")],
    ["a program", Buffer.concat([ascii("MZ"), Buffer.alloc(30)])],
    ["an iPhone photo", ftyp("heic", "mif1", "heic")],
    ["a moving AVIF", ftyp("avis", "msf1", "iso8", "mp41")],
    ["a song", ftyp("M4A ", "M4A ", "mp42", "isom")],
    ["a kind nobody knows", ftyp("evil", "none")],
    ["a first box longer than it can be", Buffer.concat([u32(0x7fffffff), ascii("ftypisom"), Buffer.alloc(64)])],
    ["a Matroska film", Buffer.concat([Buffer.from([0x1a, 0x45, 0xdf, 0xa3, 0x8b, 0x42, 0x82, 0x88]), ascii("matroska"), Buffer.alloc(8)])],
    ["an EBML header that says nothing", Buffer.concat([Buffer.from([0x1a, 0x45, 0xdf, 0xa3, 0x00]), ascii("webm"), Buffer.alloc(20)])],
    ["nothing", Buffer.alloc(0)],
    ["too little", ascii("ftyp")],
  ];
  for (const [what, b] of no) assert.equal(sniffClip(b), null, what);
});

/* A film of three tracks: a picture, a sound, and a drone's list of where it was. */
const SECRET = "+51.5007-000.1246/";
const hdlr = (kind: string) => box("hdlr", u32(0, 0), ascii(kind), Buffer.alloc(13));
const times = Buffer.concat([u32(0), u32(0xe1234567, 0xe1234567)]); // version, made, changed
const track = (kind: string, sizes: number[], chunkAt: number, extra: Buffer[] = []) =>
  box(
    "trak",
    box("tkhd", times, Buffer.alloc(72)),
    ...extra,
    box("mdia", box("mdhd", times, Buffer.alloc(12)), hdlr(kind), box("minf", box("stbl", box("stsz", u32(0, 0, sizes.length, ...sizes)), box("stsc", u32(0, 1, 1, sizes.length, 1)), box("stco", u32(0, 1, chunkAt))))),
  );
function film() {
  const picture = ascii("PICTURE-DATA-PICTURE-DATA");
  const sound = ascii("SOUND-DATA-SOUND");
  const places = [ascii(`GPS1 ${SECRET}`), ascii(`GPS2 ${SECRET}`)];
  const head = ftyp("isom", "isom", "mp41");
  const mdat = box("mdat", picture, ...places, sound);
  const at = head.length + 8;
  const placesAt = at + picture.length;
  const soundAt = placesAt + places[0].length + places[1].length;
  const moov = box(
    "moov",
    box("mvhd", times, Buffer.alloc(88)),
    track("vide", [picture.length], at, [box("udta", box("name", ascii("Mum's phone"))), box("uuid", ascii("0123456789abcdef"), ascii("a serial number"))]),
    track("soun", [sound.length], soundAt),
    track("sbtl", places.map((p) => p.length), placesAt),
    box("udta", box("\u00a9xyz", u32(0x001215c7), ascii(SECRET))),
    box("meta", u32(0), hdlr("mdta"), box("ilst", ascii(SECRET))),
  );
  return { head, mdat, picture, sound, file: Buffer.concat([head, mdat, moov, box("uuid", ascii("BE7ACFCB97A942E8"), ascii(`<x:xmpmeta>${SECRET}</x:xmpmeta>`))]) };
}

test("where, when and with what a film was made is gone, and no byte moved", async () => {
  const f = film();
  const out = await bytesOf((await withoutPlace(blob(f.file)))!);
  assert.equal(out.length, f.file.length, "the same length");
  for (const word of [SECRET, "51.5", "Mum's phone", "serial", "xmpmeta", "GPS1", "\u00a9xyz"]) {
    assert.ok(f.file.includes(ascii(word)), `the test film should carry ${word}`);
    assert.equal(out.includes(ascii(word)), false, word);
  }
  assert.equal(out.includes(u32(0xe1234567)), false, "the times");
  // the picture and the sound are where they were
  for (const part of [f.picture, f.sound]) assert.equal(out.indexOf(part), f.file.indexOf(part));
  // and it still reads as a film: the same boxes in the same places, those about it now empty
  const walk = (b: Buffer, from = 0, to = b.length) => {
    const names: string[] = [];
    for (let at = from; at < to; at += b.readUInt32BE(at)) names.push(b.toString("latin1", at + 4, at + 8));
    return names;
  };
  assert.deepEqual(walk(out), ["ftyp", "mdat", "moov", "free"]);
  const moov = f.file.indexOf("moov") - 4;
  assert.deepEqual(walk(out, moov + 8, moov + out.readUInt32BE(moov)), ["mvhd", "trak", "trak", "free", "free", "free"]);
  const trak = out.indexOf("trak") - 4;
  assert.deepEqual(walk(out, trak + 8, trak + out.readUInt32BE(trak)), ["tkhd", "free", "free", "mdia"]);
});

test("a film in pieces keeps its tracks, without the boxes about it", async () => {
  const f = Buffer.concat([ftyp("isom", "isom"), box("moov", box("mvhd", times, Buffer.alloc(88)), track("vide", [4], 0), track("meta", [4], 0), box("mvex", box("trex", Buffer.alloc(24))), box("udta", ascii(SECRET))), box("moof", box("mfhd", u32(0, 1))), box("mdat", ascii("DATA"))]);
  const out = await bytesOf((await withoutPlace(blob(f)))!);
  assert.equal(out.length, f.length);
  assert.equal(out.toString("latin1").match(/trak/g)?.length, 2);
  assert.equal(out.includes(ascii(SECRET)), false);
});

test("what a dash cam hides in boxes of its own, in spare room and behind the film goes too", async () => {
  const f = film();
  const own = [box("gps ", u32(0, 1), ascii(SECRET)), box("free", ascii(`freeGPS ${SECRET}`)), box("skip", ascii(SECRET)), box("gps0", ascii(SECRET))];
  const inside = Buffer.concat([ftyp("isom", "isom"), box("mdat", f.picture), box("moov", box("mvhd", times, Buffer.alloc(88)), track("vide", [f.picture.length], 32, [box("cam ", ascii(SECRET)), box("tapt", Buffer.alloc(20))]), ...own, u32(0)), ...own]);
  for (const [what, loose] of [["nothing behind it", Buffer.alloc(0)], ["a few loose bytes", ascii("abc")], ["a list of places", ascii(`$GPRMC,${SECRET}`.repeat(9))]] as const) {
    const out = await bytesOf((await withoutPlace(blob(Buffer.concat([inside, loose]))))!);
    assert.equal(out.length, inside.length, what);
    assert.equal(out.includes(ascii(SECRET)), false, what);
    assert.equal(out.indexOf(f.picture), inside.indexOf(f.picture), what);
    assert.ok(out.includes(ascii("tapt")), "what says how it is to be shown stays");
  }
});

test("a file that doesn't add up is not sent, and never hangs", async () => {
  const f = film();
  const broken: [string, Buffer][] = [
    ["a table of contents cut short", f.file.subarray(0, f.head.length + f.mdat.length + 60)],
    ["a box longer than the file", Buffer.concat([ftyp("isom", "isom"), u32(0x7fffffff), ascii("moov")])],
    ["a box of no length inside", Buffer.concat([ftyp("isom", "isom"), box("moov", u32(4), ascii("trak"))])],
    ["no table of contents", Buffer.concat([ftyp("isom", "isom"), box("mdat", ascii("DATA"))])],
    ["not a film", ascii("just some words, long enough to look at")],
    ["nothing", Buffer.alloc(0)],
  ];
  broken.push(["film data cut short", f.file.subarray(0, f.head.length + 20)]);
  for (const [what, b] of broken) assert.equal(await withoutPlace(blob(b)), null, what);
  // a track that claims other people's bytes blanks film data at most, never a table
  const greedy = Buffer.concat([ftyp("isom", "isom"), box("moov", box("mvhd", times, Buffer.alloc(88)), track("vide", [4], 0), track("text", [400], 0))]);
  const out = await bytesOf((await withoutPlace(blob(greedy)))!);
  assert.equal(out.toString("latin1", 4, 12), "ftypisom");
});

test("the video routes take nothing on the browser's word", () => {
  const read = (p: string) => readFileSync(new URL(`../../${p}`, import.meta.url), "utf8");
  const done = read("src/app/api/upload/clip/done/route.ts");
  // the file is found by the clip's own row, and the row by the member
  assert.match(done, /from\("sync_clips"\)\.select\("[^"]*path[^"]*"\)\.eq\("id", id\)\.eq\("user_id", uid\)/);
  assert.equal(/body\.(path|size|type|state|member)/.test(done), false, "only the id is read from the request");
  assert.match(done, /kindOfStored\(service, clip\.path\)/);
  // the limits the browser checks are the database's
  const sql = read("supabase/migrations/20261223210000_social_round.sql");
  const clips = read("src/lib/uploads/clips.ts");
  assert.match(sql, /size > 52428800/);
  assert.match(clips, /bytes: 50 \* 1024 \* 1024, seconds: 180/);
  assert.match(sql, /secs > 180/);
});
