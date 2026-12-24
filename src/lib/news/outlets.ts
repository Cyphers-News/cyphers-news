/**
 * The websites the wire's stories are on (headlines.ts), subdomains
 * included, and Google News, whose links are its own.
 *
 * A note on the news keeps the link of the story it was left on, and the
 * browser that leaves the note is the one that says what it is. So a link is
 * only followed from a note when it goes to one of these: anywhere else, a
 * member could hang any address on words of their choosing, on a page every
 * visitor sees. The headline still reads; it just is not a link.
 *
 * A new feed in headlines.ts brings its website here:
 * tests/security/news-links.test.ts fails until it does.
 */
const SITES = [
  "bbc.co.uk", "bbc.com", "sky.com", "skysports.com", "nytimes.com", "nbcnews.com", "today.com", "msnbc.com", "foxnews.com", "foxbusiness.com",
  "nypost.com", "pagesix.com", "decider.com", "thedailybeast.com", "tmz.com", "zerohedge.com", "theintercept.com", "gizmodo.com", "futurism.com",
  "eonline.com", "livescience.com", "space.com", "screenrant.com", "variety.com", "collider.com", "slashfilm.com", "hollywoodreporter.com",
  "pitchfork.com", "stereogum.com", "consequence.net", "nme.com", "billboard.com", "rollingstone.com", "dexerto.com", "polygon.com", "kotaku.com",
  "eurogamer.net", "rockpapershotgun.com", "pcgamer.com", "gamespot.com",
];
/** One address and not the whole of google.com, where anyone can put a page. */
const HOSTS = ["news.google.com"];

/** The address of a story when it is on an outlet's own website, else null. */
export function storyLink(link: string): string | null {
  let u: URL;
  try {
    u = new URL(link);
  } catch {
    return null;
  }
  if (u.protocol !== "https:" || u.username || u.password || u.port) return null;
  const host = u.hostname.replace(/\.$/, "");
  return HOSTS.includes(host) || SITES.some((site) => host === site || host.endsWith(`.${site}`)) ? u.href : null;
}
