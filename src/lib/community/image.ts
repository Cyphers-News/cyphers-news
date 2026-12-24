import { fitPhoto } from "@/lib/uploads/fit-photo";
import { checkPhoto } from "@/lib/uploads/photo-header";
/**
 * Shrink a picture in the browser before it is uploaded: at most `max` px on
 * the long side, as WebP where the browser can make one. Keeps the bucket's
 * 2 MB limit out of the member's way.
 */
export async function shrinkImage(
  file: File,
  max = 512,
): Promise<{ blob: Blob; type: string }> {
  await checkPhoto(file, true);
  const bitmap = await createImageBitmap(file);
  const canvas = document.createElement("canvas");
  try {
    const blob = await fitPhoto(bitmap, canvas, max);
    return { blob, type: blob.type };
  } finally {
    bitmap.close();
    canvas.width = canvas.height = 0;
  }
}
