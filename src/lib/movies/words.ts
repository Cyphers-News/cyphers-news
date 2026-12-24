/**
 * A film's name, or what somebody typed for one, taken to pieces so that the
 * two can be compared: small letters, no accents, no marks, and numbers that
 * are the same number however they are written. match.ts does the comparing.
 *
 * Pure and small: the page uses it as a person types, the server uses it on
 * the whole list of films, and scripts/movies/films.ts while making it.
 */

/** Letters that are not a plain letter with a mark on it, the way people type them. */
const LETTERS: Record<string, string> = { ø: "o", ł: "l", đ: "d", ð: "d", þ: "th", æ: "ae", œ: "oe", ß: "ss", ı: "i" };

const ONES = ["one", "two", "three", "four", "five", "six", "seven", "eight", "nine"];
const TENS = ["ten", "twenty", "thirty", "forty", "fifty", "sixty", "seventy", "eighty", "ninety"];
const NUMBERS = new Map<string, number>([
  ["zero", 0],
  ...ONES.map((w, i): [string, number] => [w, i + 1]),
  ...TENS.map((w, i): [string, number] => [w, (i + 1) * 10]),
  ...["eleven", "twelve", "thirteen", "fourteen", "fifteen", "sixteen", "seventeen", "eighteen", "nineteen"].map((w, i): [string, number] => [w, i + 11]),
  ...["first", "second", "third", "fourth", "fifth", "sixth", "seventh", "eighth", "ninth", "tenth", "eleventh", "twelfth", "thirteenth"].map((w, i): [string, number] => [w, i + 1]),
  // Roman numerals of two letters or more, as far as film series go; "i", "v" and "x" are letters as often as numbers (see alsoMeans)
  ...["ii", "iii", "iv", "", "vi", "vii", "viii", "ix", "", "xi", "xii", "xiii", "xiv", "xv", "xvi", "xvii", "xviii", "xix", "xx"].map((w, i): [string, number] => [w, i + 2]),
]);
NUMBERS.delete("");

/** Words that are written two ways and said one. */
const SAID: Record<string, string> = { doctor: "dr", mister: "mr", missus: "mrs", saint: "st", versus: "vs", volume: "vol", pt: "part", ep: "episode", hrs: "hours", okay: "ok" };

/** A text as its words: "The Lord of the Rings: Pt. II" is the, lord, of, the, rings, pt, ii. */
export function wordsOf(text: string): string[] {
  let s = text.toLowerCase();
  if (!/^[\x20-\x7e]*$/.test(s)) {
    s = s
      // "Alien³" is Alien 3, and "9½" is 9 1/2
      .replace(/(?<=[\p{L}\p{N}])(?=[⁰¹²³⁴-⁹¼-¾⅐-⅞])/gu, " ")
      .normalize("NFKD")
      .replace(/\p{M}+/gu, "")
      .replace(/[øłđðþæœßı]/g, (c) => LETTERS[c]);
  }
  s = s
    .replace(/['’‘`´ʻʼ]/g, "")
    // "E.T." and "M*A*S*H" are one word, "J. F. K." too
    .replace(/(?<![\p{L}\p{N}])(\p{L})[.*]\s?(?=\p{L}(?![\p{L}\p{N}]))/gu, "$1")
    .replace(/[&+]/g, " and ")
    // "20,000 Leagues"
    .replace(/(\d),(?=\d{3}(?!\d))/g, "$1")
    .replace(/\band a half\b/g, " 1 2 ");
  const words = s.split(/[^\p{L}\p{N}]+/u).filter(Boolean);
  // "twenty one" is 21
  for (let i = words.length - 2; i >= 0; i--) {
    const [ten, one] = [TENS.indexOf(words[i]), ONES.indexOf(words[i + 1])];
    if (ten > 0 && one >= 0) words.splice(i, 2, String((ten + 1) * 10 + one + 1));
  }
  return words;
}

/** What a word stands for, so that two spellings of it are the same: "iv", "four" and "4th" are all "4", "doctor" is "dr". */
export function meaningOf(word: string): string {
  const n = NUMBERS.get(word);
  if (n !== undefined) return String(n);
  return SAID[word] ?? /^(\d+)(?:st|nd|rd|th)$/.exec(word)?.[1] ?? word;
}

/** What a single letter stands for as well, anywhere but at the start of a name: "Rocky V", "Fast X", "Episode I", "Batman v Superman". */
export const alsoMeans = (letter: string): string[] => (letter === "i" ? ["1"] : letter === "x" ? ["10"] : letter === "v" ? ["5", "vs"] : []);

/** Words nobody is sure of in a name, so none of them has to be right. */
const SMALL = new Set(["the", "a", "an", "and", "of", "in", "on", "at", "to", "for", "by", "with", "from", "or"]);
/** Words that only bring in a number: "Part II", "Episode IV", "Vol. 2". */
const COUNTING = new Set(["part", "episode", "vol", "chapter"]);
/** What people add to a name that is not in it. */
const ADDED = new Set(["film", "films", "movie", "movies", "series", "franchise", "trilogy"]);

export const isArticle = (word: string) => word === "the" || word === "a" || word === "an";
/** A word of a name that can be left out without its being another film. */
export const isSmall = (word: string) => SMALL.has(word) || COUNTING.has(meaningOf(word));
/** A typed word that need not be anywhere in the name. "1" is one of them: people say "Rocky 1". */
export const isSpare = (word: string) => isSmall(word) || ADDED.has(word) || word === "teh" || meaningOf(word) === "1";

/** The three rows of the sum below, kept between words: it is done thousands of times for one search. */
const ROWS = [new Uint8Array(64), new Uint8Array(64), new Uint8Array(64)];

/**
 * How many slips of the finger turn one word into the other (a letter
 * missing, added or wrong, or two letters the wrong way round), counted no
 * further than `most`: past that the answer is most + 1.
 */
export function slipsBetween(a: string, b: string, most: number): number {
  if (Math.abs(a.length - b.length) > most || a.length > 63 || b.length > 63) return most + 1;
  let [before, row, next] = ROWS;
  for (let j = 0; j <= b.length; j++) row[j] = j;
  for (let i = 1; i <= a.length; i++) {
    next[0] = i;
    let least = i;
    const c = a.charCodeAt(i - 1);
    for (let j = 1; j <= b.length; j++) {
      const d = b.charCodeAt(j - 1);
      let n = Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + (c === d ? 0 : 1));
      if (i > 1 && j > 1 && c === b.charCodeAt(j - 2) && a.charCodeAt(i - 2) === d) n = Math.min(n, before[j - 2] + 1);
      next[j] = n;
      if (n < least) least = n;
    }
    if (least > most) return most + 1;
    [before, row, next] = [row, next, before];
  }
  return Math.min(row[b.length], most + 1);
}
