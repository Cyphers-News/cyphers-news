/**
 * Fills in the video store's own stock (src/content/movies/stock.json): for
 * every film its cover, asked of Wikipedia, and from Wikidata its director,
 * running time and IMDb number where they were left out. The films, their
 * segments and the line on the back of each box are written by hand; nothing
 * written there is changed. Run it after adding a film, or when covers have
 * moved. It ends with what is still to do: among it the films the database
 * has not been told of, which nobody can add a segment or a comment to until
 * a migration puts them in public.movie_stock.
 *
 *   node --no-warnings scripts/movies/stock.ts          only what is missing
 *   node --no-warnings scripts/movies/stock.ts --all    everything again
 */
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import type { Film } from "../../src/lib/movies/types.ts";

const FILE = new URL("../../src/content/movies/stock.json", import.meta.url);
const MIGRATIONS = new URL("../../supabase/migrations/", import.meta.url);
const ASK = "https://en.wikipedia.org/w/api.php";
const FACTS = "https://www.wikidata.org/w/api.php";
/** Covers wider than this come as Wikipedia's own 500 px copy. */
const WIDE = 1200;

type Claim = { rank: string; mainsnak: { datavalue?: { value: unknown } } };
type Entries = { entities: Record<string, { claims?: Record<string, Claim[]>; labels?: { en?: { value: string } } }> };
type Page = { title: string; pageprops?: { wikibase_item?: string }; missing?: boolean; original?: { source: string; width: number }; thumbnail?: { source: string } };
type Answer = { query: { pages: Page[]; normalized?: { from: string; to: string }[]; redirects?: { from: string; to: string }[] } };

const stock = JSON.parse(readFileSync(FILE, "utf8")) as { films: Film[] };
const all = process.argv.includes("--all");
const bare = (f: Film) => !f.director || !f.minutes || !f.imdb;
const todo = stock.films.filter((f) => all || f.poster === undefined || bare(f));
const entry = new Map<Film, string>();
/** A picture's plain address. Made-to-measure ones are given out from thumb.wikimedia.org; upload.wikimedia.org has the same file at the same path, and the store knows that one host. */
const clean = (u: string) => u.split("?")[0].replace("https://thumb.wikimedia.org/", "https://upload.wikimedia.org/");

/** One question at a time, and a wait when Wikipedia says it has had enough of them. */
async function ask<T = Answer>(q: URLSearchParams, where = ASK): Promise<T> {
  for (let n = 0; ; n++) {
    const r = await fetch(`${where}?${q}`, { headers: { "user-agent": "film-notes/1.0" } });
    if (r.ok) return (await r.json()) as T;
    if (r.status !== 429 || n === 5) throw new Error(`Wikipedia answered ${r.status}`);
    const wait = Math.min(60, Number(r.headers.get("retry-after")) || 15 * (n + 1));
    console.log(`asked to wait: ${wait} s`);
    await new Promise((done) => setTimeout(done, wait * 1000));
  }
}

for (let i = 0; i < todo.length; i += 20) {
  const some = todo.slice(i, i + 20);
  const q = new URLSearchParams({
    action: "query",
    format: "json",
    formatversion: "2",
    redirects: "1",
    prop: "pageimages|pageprops",
    ppprop: "wikibase_item",
    piprop: "original|thumbnail",
    pithumbsize: "500",
    pilicense: "any",
    pilimit: "20",
    titles: some.map((f) => f.wiki.replace(/_/g, " ")).join("|"),
  });
  const { query } = await ask(q);
  const named = (t: string) => {
    const a = query.normalized?.find((n) => n.from === t)?.to ?? t;
    return query.redirects?.find((n) => n.from === a)?.to ?? a;
  };
  for (const f of some) {
    const p = query.pages.find((x) => x.title === named(f.wiki.replace(/_/g, " ")));
    if (!p || p.missing) {
      console.log("no article:", f.wiki);
      f.poster ??= null;
      continue;
    }
    // the article's own title, so a pasted link finds this same tape
    const wiki = p.title.replace(/ /g, "_");
    if (wiki !== f.wiki) console.log(`${f.wiki} is ${wiki}`);
    f.wiki = wiki;
    const picture = p.original && p.original.width <= WIDE ? p.original.source : (p.thumbnail?.source ?? p.original?.source);
    f.poster = picture && /\.(jpe?g|png|webp|gif)$/i.test(clean(picture)) ? clean(picture) : null;
    if (!f.poster) console.log("no cover:", f.wiki);
    if (p.pageprops?.wikibase_item && bare(f)) entry.set(f, p.pageprops.wikibase_item);
  }
  await new Promise((done) => setTimeout(done, 1000));
}
/** Wikidata's entries, fifty at a time. */
async function entries(ids: string[], props: string) {
  const out: Entries["entities"] = {};
  for (let i = 0; i < ids.length; i += 50) {
    const a = await ask<Entries>(new URLSearchParams({ action: "wbgetentities", format: "json", props, languages: "en", ids: ids.slice(i, i + 50).join("|") }), FACTS);
    Object.assign(out, a.entities);
    await new Promise((done) => setTimeout(done, 1000));
  }
  return out;
}
const best = (claims: Claim[] | undefined) => {
  const live = (claims ?? []).filter((c) => c.rank !== "deprecated" && c.mainsnak.datavalue);
  const top = live.filter((c) => c.rank === "preferred");
  return (top.length ? top : live).map((c) => c.mainsnak.datavalue!.value);
};
const found = await entries([...new Set(entry.values())], "claims");
const makers = new Map<Film, string[]>();
for (const [f, id] of entry) {
  const c = found[id]?.claims;
  if (!c) continue;
  f.imdb ||= (best(c.P345)[0] as string | undefined) ?? null;
  const long = best(c.P2047)[0] as { amount: string; unit: string } | undefined;
  if (!f.minutes && long?.unit.endsWith("/Q7727")) f.minutes = Math.round(Number(long.amount));
  if (!f.director) makers.set(f, (best(c.P57) as { id: string }[]).map((x) => x.id).slice(0, 3));
}
const names = await entries([...new Set([...makers.values()].flat())], "labels");
for (const [f, ids] of makers) f.director = ids.map((id) => names[id]?.labels?.en?.value).filter(Boolean).join(", ") || null;
for (const f of stock.films) if (!f.blurb) console.log("nothing on the back of the box:", f.wiki);
for (const f of stock.films) if (bare(f)) console.log("still missing:", f.wiki, [!f.director && "director", !f.minutes && "minutes", !f.imdb && "imdb"].filter(Boolean).join(", "));
const told = readdirSync(MIGRATIONS)
  .map((name) => readFileSync(new URL(name, MIGRATIONS), "utf8"))
  .filter((sql) => sql.includes("insert into public.movie_stock"))
  .join("\n");
for (const f of stock.films) if (!told.includes(`'${f.wiki.replaceAll("'", "''")}'`)) console.log("not in movie_stock yet, so it needs a migration:", f.wiki);

writeFileSync(FILE, `${JSON.stringify(stock, null, 1)}\n`);
console.log(`${todo.length} films filled in, ${stock.films.length} on the shelves`);
