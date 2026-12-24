/*
 * The nightly clean-up's filter. pictures_orphan_list() (migrations
 * 20261217060000 and 20261223210000) names files whose first folder is the id
 * of an account that no longer exists, and files nothing on the site uses any
 * more. This keeps only paths of the one shape every upload has
 * (<account id>/..., lib/uploads/sanitize.ts) in the buckets members' files
 * are in, and the pictures of link cards (links/<64 hex>.webp in avatars,
 * lib/links/picture.ts), so a surprise in the list can never widen what gets
 * removed.
 */

export const ORPHAN_BUCKETS = ["avatars", "picture-review", "chat-photos", "clips"] as const;
export type OrphanBucket = (typeof ORPHAN_BUCKETS)[number];

const ACCOUNT_FOLDER = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\/[^\s\\]+$/i;

export function isAccountFilePath(path: unknown): path is string {
  if (typeof path !== "string" || path.length > 300 || !ACCOUNT_FOLDER.test(path)) return false;
  return !path.split("/").some((part) => part === "" || part === "." || part === "..");
}

/** A link card's picture: nobody's own, and only ever in the avatars bucket. */
const isLinkPicture = (bucket: OrphanBucket, path: unknown): path is string => bucket === "avatars" && typeof path === "string" && /^links\/[0-9a-f]{64}\.webp$/.test(path);

/** The listed files that may go, by bucket, without repeats. */
export function orphansByBucket(rows: readonly { bucket?: unknown; path?: unknown }[]): Map<OrphanBucket, string[]> {
  const out = new Map<OrphanBucket, Set<string>>();
  for (const r of rows) {
    const bucket = ORPHAN_BUCKETS.find((b) => b === r.bucket);
    if (!bucket || !(isAccountFilePath(r.path) || isLinkPicture(bucket, r.path))) continue;
    if (!out.has(bucket)) out.set(bucket, new Set());
    out.get(bucket)!.add(r.path);
  }
  return new Map([...out].map(([b, s]) => [b, [...s]]));
}
