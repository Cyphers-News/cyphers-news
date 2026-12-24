const LIMIT = 2 * 1024 * 1024;

/** Retry from the original pixels. A browser without WebP may silently return PNG. */
export async function fitPhoto(
  bitmap: ImageBitmap,
  canvas: HTMLCanvasElement,
  max: number,
) {
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("This browser cannot resize the picture.");
  const make = (type: string, quality: number) =>
    new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, type, quality),
    );
  let webp = true;
  let edge = Math.min(max, Math.max(bitmap.width, bitmap.height));
  for (let pass = 0; pass < 5; pass++) {
    const scale = edge / Math.max(bitmap.width, bitmap.height);
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    const fits = (blob: Blob | null) =>
      blob && blob.size > 0 && blob.size <= LIMIT;
    if (webp) {
      const first = await make("image/webp", 0.86);
      if (first && fits(first)) return first;
      webp = first?.type === "image/webp";
      if (webp) {
        const smaller = await make("image/webp", 0.74);
        if (smaller && fits(smaller)) return smaller;
      }
    }
    // JPEG handles detailed camera photos on phones without a WebP encoder.
    // Composite transparency onto a dark matte before dropping the alpha channel.
    ctx.globalCompositeOperation = "destination-over";
    ctx.fillStyle = "#090b0b";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    for (const quality of [0.89, 0.76]) {
      const jpeg = await make("image/jpeg", quality);
      if (jpeg && fits(jpeg)) return jpeg;
      if (jpeg?.type !== "image/jpeg") break;
    }
    edge = Math.max(1, Math.floor(edge * 0.75));
  }
  throw new Error(
    "This browser couldn’t prepare your photo. Try a JPG or take another photo.",
  );
}
