/**
 * The banned word list: a story whose headline or summary carries any of
 * these words is dropped from News before anything else sees it (the
 * stories, the names ticker, the publication counts). No stories
 * about kids or children.
 *
 * Words match whole, any case, so "kid" catches "Kid" and "kid's" but not
 * "kidney". List each form a word takes (kid, kids): there is no stemming.
 * A phrase of two words works too ("young people"). Add to it freely; it
 * errs on the side of dropping a story (a "school of thought" goes too).
 */
export const BANNED_WORDS: readonly string[] = [
  // children, by name
  "kid", "kids", "kiddie", "kiddies", "kiddo",
  "child", "children", "childhood", "childcare", "childminder", "childminders",
  "baby", "babies", "infant", "infants", "newborn", "newborns",
  "toddler", "toddlers", "tot", "tots",
  "boy", "boys", "girl", "girls",
  "schoolboy", "schoolboys", "schoolgirl", "schoolgirls", "schoolchild", "schoolchildren", "schoolkid", "schoolkids",
  "youngster", "youngsters", "juvenile", "juveniles",
  "minors", "underage", "under-18", "under-18s", "under-16s",
  "teen", "teens", "teenage", "teenager", "teenagers", "adolescent", "adolescents",
  "orphan", "orphans", "orphanage",
  // where children are
  "school", "schools", "pupil", "pupils", "preschool", "kindergarten", "nursery", "nurseries", "daycare",
  "paediatric", "pediatric", "paediatrician", "pediatrician",
  // harm to children
  "paedophile", "paedophiles", "pedophile", "pedophiles", "paedo", "paedos", "csam",
];

const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
// whole words: no letter or digit on either side
const BANNED = new RegExp(`(?<![\\p{L}\\p{N}])(?:${BANNED_WORDS.map(esc).join("|")})(?![\\p{L}\\p{N}])`, "iu");

/** Whether the text carries a banned word. */
export function isBanned(text: string): boolean {
  return BANNED.test(text);
}
