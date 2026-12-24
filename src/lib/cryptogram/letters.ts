/**
 * Secret writing: the classic letter ciphers, each one way and back again.
 * Letters stay in their case and everything that is not a letter passes
 * through, so a sentence keeps its shape (the ones that turn letters into
 * numbers or dots and dashes say so). Plain functions, no state; the
 * Cryptogram page (components/cryptogram) and Encrypt's translate panel use
 * them. The history lines are short, in our own words.
 */

export type KeyKind = "none" | "shift" | "word" | "affine" | "rails";
export type CipherKey = { shift: number; word: string; a: number; b: number; rails: number };

export const DEFAULT_KEY: CipherKey = { shift: 3, word: "CYPHERS", a: 5, b: 8, rails: 3 };

export type LetterCipher = {
  id: string;
  name: string;
  /** when and where, one line */
  era: string;
  /** what it does and where it comes from, two or three sentences */
  blurb: string;
  key: KeyKind;
  /** a substitution keeps every letter a letter; the rest turn text into something else */
  family: "substitution" | "transposition" | "code";
  encode: (text: string, k: CipherKey) => string;
  decode: (text: string, k: CipherKey) => string;
};

const A = 65;
const a = 97;
const mod = (n: number, m: number) => ((n % m) + m) % m;

/** Every A–Z / a–z letter through f (0–25 in, 0–25 out), case kept, the rest as it is. */
function eachLetter(text: string, f: (n: number, i: number) => number): string {
  let out = "";
  let i = 0;
  for (const ch of text) {
    const c = ch.charCodeAt(0);
    if (c >= A && c < A + 26) out += String.fromCharCode(A + mod(f(c - A, i++), 26));
    else if (c >= a && c < a + 26) out += String.fromCharCode(a + mod(f(c - a, i++), 26));
    else out += ch;
  }
  return out;
}

/** The letters of a key word, A–Z only, upper case. */
export function keyLetters(word: string): string {
  return word.toUpperCase().replace(/[^A-Z]/g, "");
}

/** A mixed alphabet: the key word's letters (each once), then the rest of A–Z in order. */
export function mixedAlphabet(word: string): string {
  const seen = new Set<string>();
  for (const ch of keyLetters(word) + "ABCDEFGHIJKLMNOPQRSTUVWXYZ") seen.add(ch);
  return [...seen].join("");
}

function inverse(x: number): number | null {
  for (let i = 1; i < 26; i++) if (mod(x * i, 26) === 1) return i;
  return null;
}

/** The numbers a can be for the affine cipher (those sharing no factor with 26). */
export const AFFINE_A = [1, 3, 5, 7, 9, 11, 15, 17, 19, 21, 23, 25];

const MORSE: Record<string, string> = {
  A: ".-", B: "-...", C: "-.-.", D: "-..", E: ".", F: "..-.", G: "--.", H: "....", I: "..", J: ".---", K: "-.-", L: ".-..", M: "--",
  N: "-.", O: "---", P: ".--.", Q: "--.-", R: ".-.", S: "...", T: "-", U: "..-", V: "...-", W: ".--", X: "-..-", Y: "-.--", Z: "--..",
  "0": "-----", "1": ".----", "2": "..---", "3": "...--", "4": "....-", "5": ".....", "6": "-....", "7": "--...", "8": "---..", "9": "----.",
  ".": ".-.-.-", ",": "--..--", "?": "..--..", "'": ".----.", "!": "-.-.--", "/": "-..-.", "(": "-.--.", ")": "-.--.-", "&": ".-...",
  ":": "---...", ";": "-.-.-.", "=": "-...-", "+": ".-.-.", "-": "-....-", '"': ".-..-.", "@": ".--.-.",
};
const FROM_MORSE = Object.fromEntries(Object.entries(MORSE).map(([k, v]) => [v, k]));

/** Bacon's two-letter code, the 26-letter form: each letter is five of A and B. */
function baconOf(n: number): string {
  return n.toString(2).padStart(5, "0").replace(/0/g, "A").replace(/1/g, "B");
}

/** The Polybius square, I and J sharing a cell. */
const SQUARE = "ABCDEFGHIKLMNOPQRSTUVWXYZ";

function railPattern(len: number, rails: number): number[] {
  const r = Math.max(2, Math.min(rails, 12));
  const rows: number[] = [];
  let row = 0;
  let step = 1;
  for (let i = 0; i < len; i++) {
    rows.push(row);
    if (row === 0) step = 1;
    else if (row === r - 1) step = -1;
    row += step;
  }
  return rows;
}

export const LETTER_CIPHERS: LetterCipher[] = [
  {
    id: "caesar",
    name: "Caesar shift",
    era: "Rome, 1st century BC",
    blurb: "Every letter moves the same number of places along the alphabet. Suetonius says Julius Caesar used a shift of three for private letters; Augustus used one.",
    key: "shift",
    family: "substitution",
    encode: (t, k) => eachLetter(t, (n) => n + k.shift),
    decode: (t, k) => eachLetter(t, (n) => n - k.shift),
  },
  {
    id: "rot13",
    name: "ROT13",
    era: "Usenet, early 1980s",
    blurb: "A Caesar shift of thirteen, half the alphabet, so the same step both hides and shows. Early internet forums used it to cover spoilers and punchlines.",
    key: "none",
    family: "substitution",
    encode: (t) => eachLetter(t, (n) => n + 13),
    decode: (t) => eachLetter(t, (n) => n + 13),
  },
  {
    id: "atbash",
    name: "Atbash",
    era: "Hebrew scripture, c. 600 BC",
    blurb: "The alphabet folded in half: the first letter swaps with the last, the second with the second last. It began with the Hebrew alphabet; in Jeremiah, Sheshach stands for Babel.",
    key: "none",
    family: "substitution",
    encode: (t) => eachLetter(t, (n) => 25 - n),
    decode: (t) => eachLetter(t, (n) => 25 - n),
  },
  {
    id: "vigenere",
    name: "Vigenère",
    era: "Italy, 1553",
    blurb: "A key word sets a different Caesar shift for each letter, over and over. Bellaso published it in 1553 and it later took Vigenère's name; for three centuries it was called the cipher no one could break, until Kasiski's method in 1863.",
    key: "word",
    family: "substitution",
    encode: (t, k) => {
      const key = keyLetters(k.word) || "A";
      return eachLetter(t, (n, i) => n + key.charCodeAt(i % key.length) - A);
    },
    decode: (t, k) => {
      const key = keyLetters(k.word) || "A";
      return eachLetter(t, (n, i) => n - (key.charCodeAt(i % key.length) - A));
    },
  },
  {
    id: "keyword",
    name: "Keyword alphabet",
    era: "Renaissance onward",
    blurb: "A key word written first, then the rest of the alphabet, makes a mixed alphabet to swap letters with. The classic newspaper cryptogram is a swap like this.",
    key: "word",
    family: "substitution",
    encode: (t, k) => {
      const mix = mixedAlphabet(k.word);
      return eachLetter(t, (n) => mix.charCodeAt(n) - A);
    },
    decode: (t, k) => {
      const mix = mixedAlphabet(k.word);
      return eachLetter(t, (n) => mix.indexOf(String.fromCharCode(A + n)));
    },
  },
  {
    id: "affine",
    name: "Affine",
    era: "Classical arithmetic",
    blurb: "Each letter's place is multiplied by a and moved on by b, wrapping at 26. Caesar is the affine cipher with a = 1; a must share no factor with 26 or two letters would collide.",
    key: "affine",
    family: "substitution",
    encode: (t, k) => eachLetter(t, (n) => k.a * n + k.b),
    decode: (t, k) => {
      const inv = inverse(mod(k.a, 26)) ?? 1;
      return eachLetter(t, (n) => inv * (n - k.b));
    },
  },
  {
    id: "railfence",
    name: "Rail fence",
    era: "Classical transposition",
    blurb: "The letters are written in a zigzag over a number of rails and read off rail by rail. Nothing is swapped, only moved, so the letters you see are the real ones.",
    key: "rails",
    family: "transposition",
    encode: (t, k) => {
      const rows = railPattern(t.length, k.rails);
      const chars = [...t];
      const order = chars.map((_, i) => i).sort((x, y) => rows[x] - rows[y] || x - y);
      return order.map((i) => chars[i]).join("");
    },
    decode: (t, k) => {
      const chars = [...t];
      const rows = railPattern(chars.length, k.rails);
      const order = chars.map((_, i) => i).sort((x, y) => rows[x] - rows[y] || x - y);
      const out: string[] = new Array(chars.length);
      order.forEach((pos, j) => (out[pos] = chars[j]));
      return out.join("");
    },
  },
  {
    id: "polybius",
    name: "Polybius square",
    era: "Greece, 2nd century BC",
    blurb: "A five by five grid turns each letter into two digits, its row and its column. Polybius described it for signalling with torches; I and J share a square.",
    key: "none",
    family: "code",
    encode: (t) =>
      t
        .toUpperCase()
        .split(/\s+/)
        .map((w) =>
          [...w]
            .map((ch) => {
              const i = SQUARE.indexOf(ch === "J" ? "I" : ch);
              return i < 0 ? "" : `${Math.floor(i / 5) + 1}${(i % 5) + 1}`;
            })
            .filter(Boolean)
            .join(" "),
        )
        .filter(Boolean)
        .join(" / "),
    decode: (t) =>
      t
        .split("/")
        .map((w) =>
          (w.match(/[1-5][1-5]/g) ?? [])
            .map((p) => SQUARE[(+p[0] - 1) * 5 + (+p[1] - 1)] ?? "")
            .join("")
            .toLowerCase(),
        )
        .join(" ")
        .trim(),
  },
  {
    id: "a1z26",
    name: "A1Z26",
    era: "Puzzles everywhere",
    blurb: "Each letter becomes its place in the alphabet, A = 1 to Z = 26: Ordinal gematria written out letter by letter. Words split with a slash.",
    key: "none",
    family: "code",
    encode: (t) =>
      t
        .toLowerCase()
        .split(/\s+/)
        .filter(Boolean)
        .map((w) =>
          [...w]
            .map((ch) => {
              const c = ch.charCodeAt(0);
              return c >= a && c < a + 26 ? String(c - a + 1) : "";
            })
            .filter(Boolean)
            .join("-"),
        )
        .filter(Boolean)
        .join(" / "),
    decode: (t) =>
      t
        .split("/")
        .map((w) =>
          (w.match(/\d+/g) ?? [])
            .map((n) => (+n >= 1 && +n <= 26 ? String.fromCharCode(a + +n - 1) : ""))
            .join(""),
        )
        .join(" ")
        .trim(),
  },
  {
    id: "morse",
    name: "Morse code",
    era: "America, 1840s",
    blurb: "Letters as dots and dashes for the telegraph, from Samuel Morse and Alfred Vail. Short codes went to the commonest letters, which is why E is a single dot.",
    key: "none",
    family: "code",
    encode: (t) =>
      t
        .toUpperCase()
        .split(/\s+/)
        .filter(Boolean)
        .map((w) =>
          [...w]
            .map((ch) => MORSE[ch] ?? "")
            .filter(Boolean)
            .join(" "),
        )
        .filter(Boolean)
        .join(" / "),
    decode: (t) =>
      t
        .split("/")
        .map((w) =>
          w
            .trim()
            .split(/\s+/)
            .map((c) => FROM_MORSE[c] ?? "")
            .join(""),
        )
        .join(" ")
        .toLowerCase()
        .trim(),
  },
  {
    id: "bacon",
    name: "Bacon's cipher",
    era: "England, 1623",
    blurb: "Each letter becomes five of A and B, meant to hide in plain sight as two styles of type. Francis Bacon published it in 1623; it is steganography as much as cipher.",
    key: "none",
    family: "code",
    encode: (t) =>
      t
        .toLowerCase()
        .split(/\s+/)
        .filter(Boolean)
        .map((w) =>
          [...w]
            .map((ch) => {
              const c = ch.charCodeAt(0);
              return c >= a && c < a + 26 ? baconOf(c - a) : "";
            })
            .filter(Boolean)
            .join(" "),
        )
        .filter(Boolean)
        .join(" / "),
    decode: (t) =>
      t
        .split("/")
        .map((w) =>
          (w.toUpperCase().replace(/[^AB]/g, "").match(/[AB]{5}/g) ?? [])
            .map((g) => {
              const n = parseInt(g.replace(/A/g, "0").replace(/B/g, "1"), 2);
              return n < 26 ? String.fromCharCode(a + n) : "";
            })
            .join(""),
        )
        .join(" ")
        .trim(),
  },
];

export const LETTER_BY_ID = new Map(LETTER_CIPHERS.map((c) => [c.id, c]));

/** A key made safe: shift wrapped to 0–25, a word of letters, a usable a, rails 2–12. */
export function cleanKey(k: Partial<CipherKey>): CipherKey {
  const num = (v: unknown, d: number) => (typeof v === "number" && Number.isFinite(v) ? Math.trunc(v) : d);
  const aa = num(k.a, DEFAULT_KEY.a);
  return {
    shift: mod(num(k.shift, DEFAULT_KEY.shift), 26),
    word: typeof k.word === "string" ? k.word.slice(0, 60) : DEFAULT_KEY.word,
    a: AFFINE_A.includes(mod(aa, 26)) ? mod(aa, 26) : DEFAULT_KEY.a,
    b: mod(num(k.b, DEFAULT_KEY.b), 26),
    rails: Math.max(2, Math.min(12, num(k.rails, DEFAULT_KEY.rails))),
  };
}

/** The key in a few words, for a caption: "shift 3", "key CYPHERS". */
export function keyLabel(c: LetterCipher, k: CipherKey): string {
  if (c.key === "shift") return `shift ${k.shift}`;
  if (c.key === "word") return `key ${keyLetters(k.word) || "A"}`;
  if (c.key === "affine") return `a ${k.a}, b ${k.b}`;
  if (c.key === "rails") return `${k.rails} rails`;
  return "";
}
