/** What an address can carry after its ?, as Next hands it to a page. */
type Asked = Record<string, string | string[] | undefined>;

const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

/**
 * Where an old /dex address goes now that Saved holds it all.
 * The number book, with its sightings and caught numbers, is My numbers
 * (/diary); the cyphers are the Index's second tab; anything else is the
 * Index. Apart from the page, so tests/saved-forwards.test.mjs can walk it.
 */
export function dexForward(asked: Asked): string {
  const tab = one(asked.tab);
  const view = one(asked.view);
  if (view === "diary" || tab === "diary") return "/diary";
  if (tab === "log" || tab === "numbers") return `/diary?tab=${tab}`;
  return view === "cyphers" ? "/almanac?view=cyphers" : "/almanac";
}
