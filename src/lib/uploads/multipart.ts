/** Enforce the limit on bytes read, including multipart headers and fields. */
export class BodyTooLarge extends Error {}
export async function readImageForm(request: Request, limit: number): Promise<FormData> {
  const type = request.headers.get("content-type") ?? "";
  if (!/^multipart\/form-data\s*;/i.test(type) || !request.body) throw Error("Expected a form");
  if (Number(request.headers.get("content-length")) > limit) throw new BodyTooLarge();
  const reader = request.body.getReader();
  let total = 0;
  // Coalesce small chunks without retaining an unbounded list of objects.
  const blocks: Uint8Array<ArrayBuffer>[] = [];
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      if (value.length > limit - total) {
        void reader.cancel().catch(() => {});
        throw new BodyTooLarge();
      }
      for (let offset = 0; offset < value.length;) {
        const at = total % 65536;
        if (at === 0) blocks.push(new Uint8Array(65536));
        const count = Math.min(65536 - at, value.length - offset);
        blocks[blocks.length - 1].set(value.subarray(offset, offset + count), at);
        offset += count;
        total += count;
      }
    }
  } finally {
    reader.releaseLock();
  }
  const body = new Blob(blocks).slice(0, total);
  const form = await new Response(body, { headers: { "Content-Type": type } }).formData();
  if (form.getAll("kind").length !== 1 || form.getAll("file").length !== 1 || Array.from(form.keys()).length !== 2)
    throw Error("Expected one picture");
  return form;
}
