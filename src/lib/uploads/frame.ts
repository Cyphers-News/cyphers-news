export function frameRect(w: number, h: number, aspect: number, zoom: number, x: number, y: number, limit: number) {
  const sw = Math.min(w, h * aspect) / Math.max(1, zoom);
  const sh = sw / aspect;
  const scale = Math.min(1, limit / Math.max(sw, sh));
  const clamp = (v: number) => Math.min(1, Math.max(0, v));
  return {
    sx: Math.max(0, w - sw) * clamp(x),
    sy: Math.max(0, h - sh) * clamp(y),
    sw,
    sh,
    width: Math.max(1, Math.round(sw * scale)),
    height: Math.max(1, Math.round(sh * scale)),
  };
}
