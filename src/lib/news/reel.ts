/** Reserve places in rank order so a faster download cannot take the lead.
 * Only probe the next few pictures, never the full 80-story feed. */
export function selectSlides<T extends { h: { image: string | null } }>(
  ordered: T[], checked: ReadonlyMap<string, boolean>, limit = 5,
) {
  const reel: T[] = [];
  const pending = new Set<string>();
  let candidates = 0;
  let reserved = 0;
  for (const item of ordered) {
    const url = item.h.image;
    if (!url) continue;
    if (++candidates > limit * 3) break;
    const ready = checked.get(url);
    if (ready === false) continue;
    if (ready === undefined) pending.add(url);
    else if (!pending.size) reel.push(item);
    if (++reserved >= limit) break;
  }
  return { reel, pending: [...pending], rest: ordered.filter(item => !reel.includes(item)) };
}
