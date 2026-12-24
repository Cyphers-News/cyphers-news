/** Cheap preflight before the browser decodes a local photo. The server independently verifies every upload. */
function dimensions(data: Uint8Array, type: string) {
  const v = new DataView(data.buffer, data.byteOffset, data.byteLength);
  const tag = (offset: number) => v.getUint32(offset);
  if (type === "image/png" && tag(0) === 0x89504e47 && tag(4) === 0x0d0a1a0a && tag(8) === 13 && tag(12) === 0x49484452)
    return [tag(16), tag(20)];
  if (type === "image/webp" && tag(0) === 0x52494646 && tag(8) === 0x57454250) {
    const chunk = tag(12);
    if (chunk === 0x56503858) return [1 + (v.getUint32(24, true) & 0xffffff), 1 + (v.getUint32(26, true) >>> 8)];
    if (chunk === 0x56503820 && data[23] === 157 && data[24] === 1 && data[25] === 42)
      return [v.getUint16(26, true) & 16383, v.getUint16(28, true) & 16383];
    if (chunk === 0x5650384c && data[20] === 47) {
      const packed = v.getUint32(21, true);
      return [1 + (packed & 16383), 1 + ((packed >>> 14) & 16383)];
    }
  }
  if (type === "image/gif" && tag(0) === 0x47494638 && (v.getUint16(4) === 0x3961 || v.getUint16(4) === 0x3761))
    return [v.getUint16(6, true), v.getUint16(8, true)];
  if (type === "image/jpeg" && v.getUint16(0) === 0xffd8) {
    let i = 2;
    while (i + 9 < data.length && data[i] === 255) {
      while (data[i] === 255) i++;
      const code = data[i++];
      if (code === 0xda || code === 0xd9 || i + 7 > data.length) break;
      const length = v.getUint16(i);
      if (length < 2) break;
      if ([0xc0, 0xc1, 0xc2, 0xc3, 0xc5, 0xc6, 0xc7, 0xc9, 0xca, 0xcb, 0xcd, 0xce, 0xcf].includes(code) && length >= 8)
        return [v.getUint16(i + 5), v.getUint16(i + 3)];
      i += length;
    }
  }
  return null;
}
export async function checkPhoto(file: Blob, allowGif = false, maxMB = 12) {
  if (!file.size || file.size > maxMB * 1024 * 1024) throw Error(`Choose a non-empty photo up to ${maxMB} MB.`);
  const header = new Uint8Array(await file.slice(0, 1024 * 1024).arrayBuffer());
  const size = header.length >= 30 && (allowGif || file.type !== "image/gif") ? dimensions(header, file.type) : null;
  if (!size || !size[0] || !size[1]) throw Error("Choose a valid JPG, PNG or WebP photo.");
  if (Math.max(...size) > 12000 || size[0] * size[1] > 40000000)
    throw Error("Choose a photo up to 40 megapixels and 12,000 pixels per side.");
}
