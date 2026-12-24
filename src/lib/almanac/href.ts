/**
 * Where a number lives in the Almanac. Safe on the client: the only data it
 * carries is the list of numbers the book has an entry for.
 */
import numbers from "@/content/almanac/numbers.json";

export const ALMANAC_NUMBERS: ReadonlySet<number> = new Set(numbers as number[]);

/** Whether the Almanac has an entry for this value. */
export function inAlmanac(n: number | null | undefined): n is number {
  return typeof n === "number" && ALMANAC_NUMBERS.has(n);
}

/** "GOD AND CHRIST" → "god-and-christ"; "Reverse Ordinal" → "reverse-ordinal". */
export function slugify(s: string): string {
  return s
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

/** The id of a Key Decode topic's section on an entry page. */
export const topicSlug = (topic: string) => slugify(topic);

/** The id of a cipher's section on an entry page, from the calculator's name for it. */
export const cipherSlug = (cipherName: string) => `cipher-${slugify(cipherName)}`;

/**
 * The link into the Almanac for a phrase's number: at its topic's Key
 * Decodes when a topic is known, else at its cipher's page, else the entry.
 */
export function almanacHref({ value, cipher, topic }: { value: number; cipher?: string | null; topic?: string | null }): string {
  const base = `/almanac/${value}`;
  if (topic) return `${base}#${topicSlug(topic)}`;
  if (cipher) return `${base}#${cipherSlug(cipher)}`;
  return base;
}
