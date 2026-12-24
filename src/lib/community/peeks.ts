/** How many comments show under a post before they are opened. */
export const PEEKS = 2;
/** The most comments read in one question for a whole page of posts. */
export const READ_AHEAD = 100;

/**
 * The newest comments under each of these posts, the newest first. One
 * question (`ask`) does for them all, unless its answer is full: then a busy
 * post may have crowded the others out, and the ones left with too few to
 * show are asked for again without it.
 */
export async function newestUnder<C extends { post_id: string }>(ids: string[], ask: (ids: string[]) => Promise<C[]>): Promise<Map<string, C[]>> {
  const under = new Map<string, C[]>(ids.map((id) => [id, []]));
  let left = [...under.keys()];
  while (left.length) {
    const rows = await ask(left);
    for (const id of left) under.set(id, []);
    for (const r of rows) under.get(r.post_id)?.push(r);
    if (rows.length < READ_AHEAD) break;
    const short = left.filter((id) => under.get(id)!.length < PEEKS);
    // a full answer always has enough for one of them, or this would go on for ever
    if (short.length === left.length) break;
    left = short;
  }
  return under;
}
