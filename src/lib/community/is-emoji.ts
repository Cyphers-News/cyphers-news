export function isEmoji(value: string) {
  if (!value || Array.from(value).length > 32) return false;
  const segments = new Intl.Segmenter(undefined, { granularity: "grapheme" });
  return [...segments.segment(value)].length === 1 && /[\p{Extended_Pictographic}\p{Regional_Indicator}\u20e3]/u.test(value);
}
