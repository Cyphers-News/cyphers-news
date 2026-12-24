import assert from "node:assert/strict";
import { test } from "node:test";
import { fitPhoto } from "../../src/lib/uploads/fit-photo.ts";

const mb = 1024 * 1024;
const image = { width: 2250, height: 4000 } as ImageBitmap;
function canvas(
  encode: (type: string, quality: number, height: number) => Blob | null,
) {
  const mock = {
    width: 0,
    height: 0,
    getContext: () => ({ drawImage() {}, fillRect() {} }),
    toBlob(done: BlobCallback, type: string, quality: number) {
      done(encode(type, quality, this.height));
    },
  };
  return mock as unknown as HTMLCanvasElement;
}
const mockBlob = (type: string, size: number) => ({ type, size }) as Blob;

test("Story selfie gets a JPEG fallback when WebP returns a large PNG", async () => {
  const out = canvas((type) =>
    type === "image/webp" ? mockBlob("image/png", 4 * mb) : mockBlob(type, mb),
  );
  const encoded = await fitPhoto(image, out, 1600);
  assert.equal(encoded.type, "image/jpeg");
  assert.deepEqual([out.width, out.height], [900, 1600]);
});
test("retry quality before reducing resolution and preserve framing", async () => {
  const out = canvas((type, quality, h) =>
    mockBlob(type, h > 1200 || quality > 0.8 ? 3 * mb : mb),
  );
  const encoded = await fitPhoto(image, out, 1600);
  assert.equal(encoded.type, "image/webp");
  assert.deepEqual([out.width, out.height], [675, 1200]);
});
test("transparent small PNGs stay intact and broken encoders stop", async () => {
  const png = mockBlob("image/png", 100);
  assert.equal(
    await fitPhoto(
      image,
      canvas(() => png),
      1600,
    ),
    png,
  );
  await assert.rejects(
    fitPhoto(
      image,
      canvas(() => null),
      1600,
    ),
    /prepare/,
  );
});
