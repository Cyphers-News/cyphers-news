/**
 * Numerology: the core numbers of a name and a birth date, Pythagorean by
 * default with the Chaldean values alongside. Master numbers 11, 22 and 33
 * are kept where tradition keeps them.
 */

export type System = "pythagorean" | "chaldean";

const PYTHAGOREAN: Record<string, number> = {};
"abcdefghijklmnopqrstuvwxyz".split("").forEach((ch, i) => (PYTHAGOREAN[ch] = (i % 9) + 1));

const CHALDEAN: Record<string, number> = {
  a: 1, b: 2, c: 3, d: 4, e: 5, f: 8, g: 3, h: 5, i: 1, j: 1, k: 2, l: 3, m: 4,
  n: 5, o: 7, p: 8, q: 1, r: 2, s: 3, t: 4, u: 6, v: 6, w: 6, x: 5, y: 1, z: 7,
};

export const MASTERS = [11, 22, 33];

export function letterValue(ch: string, system: System): number | null {
  const c = ch.toLowerCase();
  const table = system === "chaldean" ? CHALDEAN : PYTHAGOREAN;
  return table[c] ?? null;
}

/** Strip accents, keep letters only. */
export function lettersOf(text: string): string {
  return text.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z\s]/g, "");
}

/** Reduce to a single digit, stopping on a master number (11, 22, 33) unless `plain`. */
export function reduce(n: number, plain = false): number {
  let x = Math.abs(Math.trunc(n));
  while (x > 9) {
    if (!plain && MASTERS.includes(x)) return x;
    x = String(x).split("").reduce((s, d) => s + Number(d), 0);
  }
  return x;
}

const VOWELS = new Set(["a", "e", "i", "o", "u"]);

/** Is the letter at `i` a vowel for Soul Urge purposes? Y counts when it is not beside another vowel. */
function isVowel(word: string, i: number): boolean {
  const ch = word[i];
  if (VOWELS.has(ch)) return true;
  if (ch !== "y") return false;
  const prev = word[i - 1], next = word[i + 1];
  return !(prev && VOWELS.has(prev)) && !(next && VOWELS.has(next));
}

function sumLetters(text: string, system: System, pick: (word: string, i: number) => boolean): number {
  let total = 0;
  for (const word of lettersOf(text).split(/\s+/).filter(Boolean)) {
    for (let i = 0; i < word.length; i++) {
      if (!pick(word, i)) continue;
      total += letterValue(word[i], system) ?? 0;
    }
  }
  return total;
}

export type NameNumbers = {
  expression: number;
  soulUrge: number;
  personality: number;
  rawExpression: number;
  /** Letter values 1–9 missing from the name. */
  karmicLessons: number[];
  /** The most frequent letter value. */
  hiddenPassion: number | null;
  /** How many letters, and the counts per value. */
  letters: number;
  counts: Record<number, number>;
};

export function nameNumbers(name: string, system: System = "pythagorean"): NameNumbers {
  const all = sumLetters(name, system, () => true);
  const vowels = sumLetters(name, system, isVowel);
  const consonants = sumLetters(name, system, (w, i) => !isVowel(w, i));
  const counts: Record<number, number> = {};
  let letters = 0;
  for (const ch of lettersOf(name).replace(/\s/g, "")) {
    const v = letterValue(ch, system);
    if (v === null) continue;
    counts[v] = (counts[v] ?? 0) + 1;
    letters++;
  }
  const karmicLessons = [1, 2, 3, 4, 5, 6, 7, 8, 9].filter((v) => !counts[v]);
  const hiddenPassion = letters ? Number(Object.entries(counts).sort((a, b) => b[1] - a[1] || Number(b[0]) - Number(a[0]))[0][0]) : null;
  return { expression: reduce(all), soulUrge: reduce(vowels), personality: reduce(consonants), rawExpression: all, karmicLessons, hiddenPassion, letters, counts };
}

export type DateNumbers = {
  lifePath: number;
  birthday: number;
  /** The day, month and year reduced, as the Life Path is built. */
  parts: { month: number; day: number; year: number };
  pinnacles: [number, number, number, number];
  challenges: [number, number, number, number];
  /** Ages at which the pinnacles change. */
  pinnacleAges: [number, number, number];
  personalYear: number;
  personalMonth: number;
  personalDay: number;
  universalYear: number;
};

export function dateNumbers(iso: string, today = new Date()): DateNumbers | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  if (!m) return null;
  const year = Number(m[1]), month = Number(m[2]), day = Number(m[3]);
  const rm = reduce(month), rd = reduce(day), ry = reduce(year);
  const lifePath = reduce(rm + rd + ry);
  const birthday = reduce(day);
  const p1 = reduce(rm + rd), p2 = reduce(rd + ry), p3 = reduce(p1 + p2), p4 = reduce(rm + ry);
  const c1 = reduce(Math.abs(reduce(month, true) - reduce(day, true)), true);
  const c2 = reduce(Math.abs(reduce(day, true) - reduce(year, true)), true);
  const c3 = reduce(Math.abs(c1 - c2), true);
  const c4 = reduce(Math.abs(reduce(month, true) - reduce(year, true)), true);
  const first = 36 - reduce(lifePath, true);
  const ty = today.getFullYear(), tm = today.getMonth() + 1, td = today.getDate();
  const universalYear = reduce(ty);
  // the personal year turns on the birthday
  const yearInForce = tm > month || (tm === month && td >= day) ? ty : ty - 1;
  const personalYear = reduce(rm + rd + reduce(yearInForce));
  const personalMonth = reduce(personalYear + reduce(tm));
  const personalDay = reduce(personalMonth + reduce(td));
  return {
    lifePath,
    birthday,
    parts: { month: rm, day: rd, year: ry },
    pinnacles: [p1, p2, p3, p4],
    challenges: [c1, c2, c3, c4],
    pinnacleAges: [first, first + 9, first + 18],
    personalYear,
    personalMonth,
    personalDay,
    universalYear,
  };
}

/** What each number means, in one breath. */
export const MEANING: Record<number, { title: string; text: string; shadow: string }> = {
  1: { title: "The initiator", text: "Independence, drive and a first step others follow. Leads by starting things.", shadow: "Goes it alone when help was there, and mistakes stubbornness for strength." },
  2: { title: "The diplomat", text: "Partnership, patience and a feel for what a room needs. Wins by cooperation, not force.", shadow: "Waits to be chosen, and keeps the peace at its own expense." },
  3: { title: "The voice", text: "Expression, play and ideas that want an audience. Lifts people and talks its way into rooms.", shadow: "Scatters, starts ten things, and hides behind charm." },
  4: { title: "The builder", text: "Order, method and work that lasts. Makes the plan real one brick at a time.", shadow: "Rigid when the plan changes, and dutiful past the point of joy." },
  5: { title: "The traveller", text: "Freedom, change and appetite for experience. Learns by moving and meets everyone.", shadow: "Restless, commits late, and confuses escape with adventure." },
  6: { title: "The keeper", text: "Care, responsibility and beauty in the home and the circle. People lean on it.", shadow: "Rescues people who did not ask, and keeps score of the care given." },
  7: { title: "The seeker", text: "Depth, study and a life of the mind. Needs solitude to hear itself think.", shadow: "Withdraws too far, and trusts the theory over the person in front of it." },
  8: { title: "The executive", text: "Power, money and the organising of both. Ambitious, and judged by results.", shadow: "Measures worth in outcomes, and bends people as it bends plans." },
  9: { title: "The humanitarian", text: "Compassion, breadth and endings well handled. Gives to the many and lets go gracefully.", shadow: "Martyrs itself, and generalises love until no one close feels it." },
  11: { title: "The illuminator", text: "A 2 with voltage: intuition, nerves and inspiration that arrives whole. Carries a message.", shadow: "Overwhelmed by its own sensitivity, and anxious when the vision outruns the body." },
  22: { title: "The master builder", text: "A 4 at scale: the practical vision that builds institutions, not sheds.", shadow: "Paralysed by the size of the task, or domineering when it finally moves." },
  33: { title: "The master teacher", text: "A 6 raised up: service, healing and teaching as a way of life.", shadow: "Takes on everyone's burden and calls exhaustion love." },
};

export const PERSONAL_YEAR: Record<number, string> = {
  1: "A beginning. Plant, start, put your name on something.",
  2: "A waiting year. Partnerships form; patience is the work.",
  3: "Expression and social life. Say it, show it, enjoy it.",
  4: "Foundations. Work, health, structure; the unglamorous year that pays later.",
  5: "Change. Travel, moves, new people; hold loosely.",
  6: "Home and responsibility. Family, duty, repair, beauty.",
  7: "Inward. Study, rest, reflection; fewer people, deeper ones.",
  8: "Harvest. Money, authority, results; what was built is judged.",
  9: "Completion. Finish, release, forgive; make room for the next 1.",
  11: "A 2 year with a charge: intuition and nerves run high, insight comes fast.",
  22: "A 4 year at scale: the big practical plan can be laid this year.",
  33: "A 6 year of service: care given widely, and the cost of it felt.",
};
