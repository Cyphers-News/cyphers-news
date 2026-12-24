import type { CypherDef } from "./tables";

/**
 * The brand guidelines assign 42 swatches (plus five off-palette colours) to
 * the cyphers by name. A cypher the guidelines do not name keeps the hue its
 * table carries.
 */
const SWATCHES: [string, string[]][] = [
  ["#1F6ADB", ["Pythagorean Alchemology"]],
  ["#71A285", ["EHP Exception"]],
  ["#79ADFC", ["Reduction", "SKV Exception", "Archaic R Reverse", "Beatus of Liebana"]],
  ["#7ACBE6", ["KV Exception", "Trigrammaton Qabalah"]],
  ["#7BC183", ["Reverse Ordinal", "Reverse Caps Mixed", "Chaldean Alchemology", "English Alchemology", "Archaic Reverse", "Roman Numerals"]],
  ["#7DB45F", ["Capitals Mixed", "Chaldean"]],
  ["#81DFDF", ["Reverse Reduction", "Reverse Single Reduction", "Synx", "Archaic Reduction", "Cabala Simplex"]],
  ["#858BD6", ["German Ordinal", "Norwegian Ordinal", "Swedish Ordinal"]],
  ["#85FAA0", ["William G. Gray", "Classical Latin Alchemology"]],
  ["#88FCCD", ["Classical Latin"]],
  ["#89AEAB", ["EP Exception", "Alphanumeric Squares", "False Kabbalah", "Progression"]],
  ["#89DD5F", ["Ordinal", "Numeric QWERTY", "Scrabble", "Archaic Ordinal"]],
  ["#8C38E0", ["Sun & Moon"]],
  ["#8CABE3", ["Single Reduction", "Zeroing Key", "Icelandic Ordinal", "Beatus Reduction"]],
  ["#9966FF", ["Jewish"]],
  ["#9A78E2", ["Latin Ordinal"]],
  ["#9CB78F", ["Alphanumeric Trigonal", "Alphanumeric Halves", "Kabbalistic (Sepharial)", "Mirroring Key", "√ 5", "√ 6", "√ 7", "√ 8"]],
  ["#AAA864", ["Reverse Squares"]],
  ["#ABD090", ["English Sumerian", "Alphanumeric Qabbala", "Elevenfold Qabalah"]],
  ["#B3F381", ["Reverse Caps Added", "Capitals Added", "π 3.144", "Carolingian Minuscule"]],
  ["#B4E085", ["Prime Qabalah"]],
  ["#BB7B54", ["Reverse Trigonal"]],
  ["#C0C02A", ["Decagonal"]],
  ["#CA9B4E", ["Septenary"]],
  ["#CBA672", ["Reverse Primes", "Fibonacci", "Squares", "Trigonal", "Alphanumeric Satanic"]],
  ["#CFB4E9", ["Binary"]],
  ["#D1D16B", ["Illuminati Reverse", "Pyramid", "Spanish Ordinal"]],
  ["#D26577", ["Satanic Gematria", "Hex", "Bacon Kaye", "Polish Ordinal", "Turkish Ordinal"]],
  ["#D4B768", ["Standard Alternative", "Primes", "Archaic Alphanumeric", "Numeric QWERTY Primes", "Composite", "Heptagonal", "Hexagonal", "Nonagonal", "Octagonal", "Pentagonal", "Romanian Ordinal"]],
  ["#D4FAAE", ["ASCII Uppercase", "Prime Alchemology"]],
  ["#DB8493", ["Satanic Reverse"]],
  ["#DBCD95", ["Reverse Standard", "Reverse Sumerian", "Alphanumeric Primes", "English Qabalah 31", "π 3.141", "Toavotea Key"]],
  ["#E05252", ["Aphrodite", "Mars Kamea Gematria"]],
  ["#E28065", ["English Qaballa", "√ 2"]],
  ["#E9A5AE", ["Modern Kaye"]],
  ["#E9B635", ["Elizabethan 360"]],
  ["#EAD257", ["Standard", "ϕ 1.61", "ϕ 1.61 Alchemology", "Cipher X"]],
  ["#F4D67B", ["R Standard Alternative"]],
  ["#F59E32", ["Illuminati Novice"]],
  ["#FAFAAE", ["ASCII Lowercase", "π 3.144 Alchemology"]],
  ["#FF2E2E", ["Aphrodite Reduced"]],
  ["#FF80FF", ["Keypad"]],
  ["#498E38", ["QWERTY"]],
  ["#4784F2", ["√ 3"]],
  ["#FEF95B", ["Fibonacci Reduced"]],
  ["#9768C0", ["Latin Reduction"]],
  ["#A6C3F4", ["Beatus Ordinal"]],
];

const BY_NAME = new Map<string, string>();
for (const [hex, names] of SWATCHES) for (const n of names) BY_NAME.set(n, hex);

export function colourOf(def: CypherDef): string {
  const hex = BY_NAME.get(def.name);
  if (hex) return hex;
  const [h, s, l] = def.hsl;
  return `hsl(${h} ${s}% ${l}%)`;
}
