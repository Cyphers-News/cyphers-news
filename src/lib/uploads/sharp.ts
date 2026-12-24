import sharp from "sharp";
import type { SharpLike } from "./sanitize";

/** The image library, typed down to the parts the upload checks use. */
export function loadSharp(): SharpLike {
  return sharp as unknown as SharpLike;
}
