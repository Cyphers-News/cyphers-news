/* eslint-disable @typescript-eslint/no-explicit-any -- the image library is untyped here (loaded through Next's copy) */
/**
 * Regression tests for the picture upload checks and the explicit-image
 * gate. Run: node --test tests/security/
 *
 * Uses the real image library (the copy Next ships) and hostile inputs made
 * on the fly; nothing touches the network or the database.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import {
  cleanImage,
  sniff,
  storagePath,
  UploadRejected,
  MATTE,
  MAX_INPUT_BYTES,
  type SharpLike,
} from "../../src/lib/uploads/sanitize.ts";
import { judge, moderateImage, LIMITS } from "../../src/lib/uploads/moderate.ts";
import { wipeDeviceCopies } from "../../src/lib/device-wipe.ts";

const sharp = createRequire(import.meta.url)("sharp") as SharpLike & ((...a: unknown[]) => any);

const solid = (w: number, h: number, fmt: "png" | "jpeg" | "webp" | "gif") =>
  (sharp as any)({ create: { width: w, height: h, channels: 3, background: "#3a7" }, limitInputPixels: false })
    [fmt]()
    .toBuffer() as Promise<Buffer>;

async function rejects(p: Promise<unknown>, status?: number) {
  await assert.rejects(p, (e: unknown) => {
    assert.ok(e instanceof UploadRejected, `expected UploadRejected, got ${(e as Error)?.message}`);
    if (status) assert.equal(e.status, status);
    return true;
  });
}

test("sniff accepts only JPEG, PNG and WebP signatures", async () => {
  assert.equal(sniff(await solid(4, 4, "jpeg")), "jpeg");
  assert.equal(sniff(await solid(4, 4, "png")), "png");
  assert.equal(sniff(await solid(4, 4, "webp")), "webp");
  const no = [
    await solid(4, 4, "gif"),
    Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" onload="alert(1)"></svg>'),
    Buffer.from("<!doctype html><script>alert(1)</script>"),
    Buffer.from("%PDF-1.7\n%âãÏÓ\n1 0 obj"),
    Buffer.from([0x7f, 0x45, 0x4c, 0x46, 2, 1, 1, 0, 0, 0, 0, 0]), // ELF executable
    Buffer.from([0x4d, 0x5a, 0x90, 0, 3, 0, 0, 0, 4, 0, 0, 0]), // Windows executable
    Buffer.from([0xff, 0xd8]), // too short
  ];
  for (const b of no) assert.equal(sniff(b), null);
});

test("SVG, HTML, GIF and executables are refused even with an image name and type", async () => {
  for (const b of [
    Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>'),
    Buffer.from("<html><body onload=alert(1)>"),
    await solid(8, 8, "gif"),
    Buffer.from([0x4d, 0x5a, 0x90, 0, 3, 0, 0, 0, 4, 0, 0, 0, 0xff, 0xff]),
  ])
    await rejects(cleanImage(sharp, b, "avatar"), 415);
});

test("a PNG signature in front of a JPEG body (polyglot) is refused", async () => {
  const jpeg = await solid(16, 16, "jpeg");
  const png = await solid(16, 16, "png");
  const franken = Buffer.concat([png.subarray(0, 16), jpeg]);
  await rejects(cleanImage(sharp, franken, "post"));
});

test("a truncated or corrupt image is refused", async () => {
  const png = await solid(64, 64, "png");
  await rejects(cleanImage(sharp, png.subarray(0, Math.floor(png.length / 2)), "post"), 422);
});

test("empty and oversized uploads are refused", async () => {
  await rejects(cleanImage(sharp, new Uint8Array(0), "avatar"), 400);
  await rejects(cleanImage(sharp, new Uint8Array(MAX_INPUT_BYTES + 1), "avatar"), 413);
});

test("decompression bombs and silly shapes are refused before decoding", async () => {
  await rejects(cleanImage(sharp, await solid(7000, 7000, "png"), "post"), 413); // 49 million pixels
  await rejects(cleanImage(sharp, await solid(13000, 2, "png"), "post"), 413);
});

test("EXIF and GPS are stripped and the output is a fresh WebP", async () => {
  const withGps = await (sharp as any)({ create: { width: 40, height: 30, channels: 3, background: "#f00" } })
    .withExif({ IFD0: { Make: "SpyCam", Copyright: "secret" }, IFD3: { GPSLatitudeRef: "N", GPSLatitude: "51/1 30/1 0/1" } })
    .jpeg()
    .toBuffer();
  const before = await (sharp as any)(withGps).metadata();
  assert.ok(before.exif, "test input should carry EXIF");
  const out = await cleanImage(sharp, withGps, "post");
  const after = await (sharp as any)(out.bytes).metadata();
  assert.equal(after.format, "webp");
  assert.equal(after.exif, undefined);
  assert.equal(after.icc, undefined);
  assert.equal(after.xmp, undefined);
  assert.ok(!out.bytes.includes(Buffer.from("SpyCam")));
});

test("bytes appended after the image do not survive", async () => {
  const png = await solid(20, 20, "png");
  const tail = Buffer.from("<script>alert(document.cookie)</script>");
  const out = await cleanImage(sharp, Buffer.concat([png, tail]), "avatar");
  assert.ok(!out.bytes.includes(tail));
});

test("pictures are shrunk to the kind's longest edge", async () => {
  const big = await solid(3000, 1500, "jpeg");
  assert.equal((await cleanImage(sharp, big, "avatar")).width, 512);
  assert.equal((await cleanImage(sharp, big, "banner")).width, 1600);
  const small = await cleanImage(sharp, await solid(100, 50, "webp"), "post");
  assert.equal(small.width, 100); // never enlarged
});

/** A black square to anything that drops transparency; laid on a light page, the shape in its alpha. */
async function hiddenInAlpha(w: number, h: number): Promise<Buffer> {
  const px = Buffer.alloc(w * h * 4);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) px[(y * w + x) * 4 + 3] = x < w / 2 ? 255 : 0;
  return (sharp as any)(px, { raw: { width: w, height: h, channels: 4 } }).png().toBuffer();
}

test("a picture hidden in the transparency is gone: what is stored is what the checker sees", async () => {
  const smuggled = await hiddenInAlpha(200, 100);
  /** How far apart the lightest and the darkest spot are when the picture is laid on white. */
  const contrast = async (b: Buffer) => {
    const px: Buffer = await (sharp as any)(b).flatten({ background: "#fff" }).raw().toBuffer();
    return px.reduce((m, v) => Math.max(m, v), 0) - px.reduce((m, v) => Math.min(m, v), 255);
  };
  assert.equal(await contrast(smuggled), 255, "the test picture should show itself on white");
  for (const kind of ["avatar", "banner", "post", "cover", "story", "comment", "chat"] as const) {
    const out = await cleanImage(sharp, smuggled, kind);
    assert.equal((await (sharp as any)(out.bytes).metadata()).hasAlpha, false, kind);
    assert.ok((await contrast(out.bytes)) < 20, kind);
  }
});

test("an ordinary cut-out keeps its picture, on the colour of the page", async () => {
  const cutout = await (sharp as any)({ create: { width: 60, height: 60, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } })
    .composite([{ input: await solid(20, 20, "png"), left: 20, top: 20 }])
    .png()
    .toBuffer();
  const out = await cleanImage(sharp, cutout, "avatar");
  const at = async (x: number, y: number) => [...(await (sharp as any)(out.bytes).extract({ left: x, top: y, width: 1, height: 1 }).raw().toBuffer())];
  const near = (a: number[], b: number[]) => a.every((v, i) => Math.abs(v - b[i]) <= 12);
  assert.ok(near(await at(4, 4), [MATTE.r, MATTE.g, MATTE.b]), "the corner is the page's colour");
  assert.ok(near(await at(30, 30), [0x33, 0xaa, 0x77]), "the picture is as it was");
});

test("stored names are the server's: own folder, .webp, no traversal", () => {
  const uid = "0f8fad5b-d9cb-469f-a165-70867728950e";
  assert.match(storagePath(uid, "avatar", 1, "aa"), new RegExp(`^${uid}/avatar-1-aa\\.webp$`));
  assert.match(storagePath(uid, "banner"), new RegExp(`^${uid}/banner/banner-\\d+-[0-9a-f]{12}\\.webp$`));
  assert.match(storagePath(uid, "post"), new RegExp(`^${uid}/posts/post-\\d+-[0-9a-f]{12}\\.webp$`));
  assert.match(storagePath(uid, "cover"), new RegExp(`^${uid}/covers/cover-\\d+-[0-9a-f]{12}\\.webp$`));
  assert.match(storagePath(uid, "story"), new RegExp(`^${uid}/stories/story-\\d+-[0-9a-f]{12}\\.webp$`));
  for (const bad of ["../etc", "", "x/../../y", `${uid}/..`]) assert.throws(() => storagePath(bad, "avatar"));
});

test("moderation thresholds: minors strictest, then sexual, graphic, review band", () => {
  assert.equal(judge({ sexual: 0, minors: LIMITS.minors, graphic: 0 }).decision, "block");
  assert.equal(judge({ sexual: 0.9, minors: 0, graphic: 0 }).decision, "block");
  assert.equal(judge({ sexual: 0, minors: 0, graphic: 0.95 }).decision, "block");
  assert.equal(judge({ sexual: 0.2, minors: 0, graphic: 0 }).decision, "review");
  assert.equal(judge({ sexual: 0.01, minors: 0.001, graphic: 0.1 }).decision, "allow");
});

const reply = (scores: Record<string, number> | null, ok = true) =>
  (async () =>
    new Response(JSON.stringify(scores ? { results: [{ category_scores: scores }] } : {}), {
      status: ok ? 200 : 500,
    })) as typeof fetch;

test("moderation fails closed: no key, provider error, garbage reply, network failure", async () => {
  const jpeg = new Uint8Array([0xff, 0xd8, 0xff]);
  assert.deepEqual(await moderateImage(jpeg, {}), { decision: "unavailable", why: "no-key" });
  assert.equal((await moderateImage(jpeg, { OPENAI_API_KEY: "t" }, reply(null, false))).decision, "unavailable");
  assert.equal((await moderateImage(jpeg, { OPENAI_API_KEY: "t" }, reply(null))).decision, "unavailable");
  const boom = (async () => {
    throw new Error("offline");
  }) as typeof fetch;
  assert.equal((await moderateImage(jpeg, { OPENAI_API_KEY: "t" }, boom)).decision, "unavailable");
  // a reply missing a score is treated as the worst case, not as clean
  assert.equal((await moderateImage(jpeg, { OPENAI_API_KEY: "t" }, reply({ sexual: 0 }))).decision, "block");
});

test("moderation verdicts from the provider are applied", async () => {
  const jpeg = new Uint8Array([0xff, 0xd8, 0xff]);
  const env = { MODERATION_API_KEY: "t" };
  const clean = { sexual: 0.001, "sexual/minors": 0.0001, "violence/graphic": 0.001 };
  assert.equal((await moderateImage(jpeg, env, reply(clean))).decision, "allow");
  assert.equal((await moderateImage(jpeg, env, reply({ ...clean, "sexual/minors": 0.3 }))).decision, "block");
  assert.equal((await moderateImage(jpeg, env, reply({ ...clean, sexual: 0.97 }))).decision, "block");
  assert.equal((await moderateImage(jpeg, { ...env, IMAGE_MODERATION: "off" }, reply(null))).decision, "unavailable");
  // The old development flag must never bypass moderation on shared storage.
  assert.equal((await moderateImage(jpeg, { IMAGE_MODERATION: "off", VERCEL: "1" }, reply(null))).decision, "unavailable");
});

test("account deletion wipes personal device copies and keeps page choices", () => {
  const data = new Map<string, string>([
    ["cyphers.birth.v1", "x"],
    ["cyphers.partner.v1", "x"],
    ["cyphers.reports.v1", "x"],
    ["cyphers.log.v1", "x"],
    ["cyphers.owner.dex.v1", "uid"],
    ["frSeen:dm:uid", "3"],
    ["cyphers.calc.bridge.v1", "x"],
    ["cyphers.encrypt.v1", "x"],
    ["cyphers.cryptogram.v1", "x"],
    ["cyphers.legion.combos.v1", "x"],
    ["cyphers.rain.v1", "on"],
    ["cyphers:sidebar", "open"],
  ]);
  const store = {
    get length() {
      return data.size;
    },
    key: (i: number) => [...data.keys()][i] ?? null,
    removeItem: (k: string) => void data.delete(k),
  };
  (globalThis as any).window = { sessionStorage: { removeItem() {} } };
  wipeDeviceCopies(store);
  assert.deepEqual([...data.keys()].sort(), ["cyphers.rain.v1", "cyphers:sidebar"]);
});

import { checkPhoto } from "../../src/lib/uploads/photo-header.ts";
import { readImageForm, BodyTooLarge } from "../../src/lib/uploads/multipart.ts";

test("browser preflight checks photo headers, sizes and dimensions before decoding", async () => {
  for (const format of ["png", "jpeg", "webp", "gif"] as const) {
    const blob = new Blob([new Uint8Array(await solid(100, 80, format))], { type: "image/" + format });
    if (format === "gif") await assert.rejects(checkPhoto(blob));
    await checkPhoto(blob, true);
  }
  await assert.rejects(checkPhoto(new Blob(["not a picture".repeat(5)], { type: "image/jpeg" })));
  await assert.rejects(checkPhoto(new Blob([new Uint8Array(await solid(75, 40, "png"))], { type: "image/jpeg" })));
  await assert.rejects(checkPhoto(new Blob([new Uint8Array(await solid(12001, 2, "png"))], { type: "image/png" })));
  await assert.rejects(checkPhoto(new Blob([new Uint8Array(12 * 1024 * 1024 + 1)], { type: "image/png" })));
});

test("upload reader caps the real body and only accepts one photo", async () => {
  const form = new FormData();
  form.set("kind", "avatar");
  form.set("file", new Blob([new Uint8Array(77000)]), "photo.png");
  const request = () => new Request("https://example.test", { method: "POST", body: form });
  assert.equal(((await readImageForm(request(), 80000)).get("file") as Blob).size, 77000);
  await assert.rejects(readImageForm(request(), 75000), BodyTooLarge);
  form.append("file", new Blob(["second"]));
  await assert.rejects(readImageForm(request(), 80000), /one picture/);
});

test("local moderation cannot be disabled for shared uploads", async () => {
  const data = new Uint8Array([1, 2]);
  assert.equal((await moderateImage(data, { IMAGE_MODERATION: "off" })).decision, "unavailable");
  const scores = { sexual: 1, "sexual/minors": 0, "violence/graphic": 0 };
  assert.equal(
    (await moderateImage(data, { IMAGE_MODERATION: "off", MODERATION_API_KEY: "test" }, reply(scores))).decision,
    "block",
  );
});

test("a flagged result cannot auto-publish even with low category scores", async () => {
  const result = { flagged: true, category_scores: { sexual: 0, "sexual/minors": 0, "violence/graphic": 0 } };
  const flagged = async () => Response.json({ results: [result] });
  const verdict = await moderateImage(new Uint8Array([1]), { MODERATION_API_KEY: "test" }, flagged);
  assert.equal(verdict.decision, "review");
});
