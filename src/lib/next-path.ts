const BASE = "http://next.invalid";

/**
 * Only allow same-site paths as a post-auth destination. Browsers drop tabs
 * and line breaks from a URL and read a backslash as a slash, so a check on
 * the raw text misses "/\t/evil.com", which resolves to https://evil.com.
 * The value is therefore resolved the way a browser would and kept only if
 * it stays on this site; what comes back is the resolved path, never the
 * raw text.
 */
export function safeNext(value: string | null | undefined, fallback = "/profile"): string {
  if (!value || !value.startsWith("/") || /[\u0000- \u007f\\]/.test(value)) return fallback;
  let url: URL;
  try {
    url = new URL(value, BASE);
  } catch {
    return fallback;
  }
  if (url.origin !== BASE) return fallback;
  const path = url.pathname + url.search + url.hash;
  return path.startsWith("//") ? fallback : path;
}
