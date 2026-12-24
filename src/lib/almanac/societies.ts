/**
 * The Index's society cards: the numbers the decoding community ties to
 * the Jesuit Order, Freemasonry, the Rosicrucians, the Bavarian
 * Illuminati, the Knights of Malta, Skull and Bones, the Bilderberg Group
 * and Thelema, to the Project Blue Beam theory, and the numbers of the
 * CCRU's Numogram.
 *
 * Each number says what it rests on, as the Index's drawers do
 * (groups.ts): documented, when the group itself uses it; a cipher match,
 * with the phrase and the cipher, every one worked out by the site's own
 * engine (src/lib/cyphers) and checked by hand; or a community number,
 * when it is read that way and no rule for it is given here. Nothing is
 * made up to fill a gap. The CCRU's numbers come straight from the
 * Numogram's own model (src/lib/numogram/model.ts), after 189 and 333
 * (Xenocosmography in Alphanumeric Qabbala).
 */
import { GATES, LEMURS, SYZYGIES, currentOf } from "@/lib/numogram/model";

export type Ground = "documented" | "cipher" | "community" | "ccru";

export const GROUND: Record<Ground, { label: string; text: string }> = {
  documented: { label: "Documented", text: "The group or the text itself uses this number, or it is a year in its history." },
  cipher: { label: "Cipher match", text: "The phrase comes to this number in the cipher named: anyone can check it in the calculator." },
  community: { label: "Community number", text: "The decoding community ties this number to it; no rule for it is given here." },
  ccru: { label: "CCRU", text: "From the CCRU's Numogram, a work of theory-fiction." },
};

/** `quiet`: true of it, and said on its card, but the number does not carry its mark (666 is more than the CCRU's). */
export type Row = { ns: number[]; why: string; ground: Ground; quiet?: boolean };

export type Mark = "beast" | "templar" | "ihs" | "compasses" | "rose" | "eye" | "maltese" | "skull" | "table" | "hexagram" | "beam" | "menorah" | "lemur";

export type Society = {
  key: string;
  name: string;
  /** What it is, in a line: plain fact, or plainly called a theory. */
  what: string;
  /** Its light, on the mark and the numbers. Never purple, orange or brown. */
  colour: string;
  mark: Mark;
  /** When it began, for the order of the cards (oldest first, each with a year): the year, as shown, and what the year marks. */
  since: { year: number; text: string; note: string };
  /** The card it sits right after, whatever its year: Freemasonry after the Hebrew card (many trace it to Pythagoras' era, officially 1717). */
  after?: string;
  rows: Row[];
};

const CURRENT_NAMES = SYZYGIES.map((s) => ({ n: currentOf(s), name: s.current, pair: s.key })).sort((a, b) => a.n - b.n);

const SOCIETY_LIST: Society[] = [
  {
    // the manuscripts by the Institute for New Testament Textual Research, Münster; the Greek sum added up letter by letter: 370 + 49 + 247
    key: "beast",
    since: { year: 95, text: "c. 95 CE", note: "the Book of Revelation" },
    name: "The Beast",
    what: "The number of the beast, from the last book of the Bible. Aleister Crowley, who led the O.T.O., called himself the Great Beast 666.",
    colour: "#ff2b36",
    mark: "beast",
    rows: [
      { ns: [666], why: "“The number of the beast” in Revelation 13:18. Crowley's title To Mega Therion, “the Great Beast”, comes to it in Greek isopsephy; so do “The Illuminati” in Hex and “Golden Dawn” in Alphanumeric Primes.", ground: "documented" },
      { ns: [616], why: "Two of the oldest copies of Revelation, Papyrus 115 and Codex Ephraemi, give 616 instead.", ground: "documented" },
    ],
  },
  {
    key: "templars",
    since: { year: 1119, text: "c. 1119", note: "founded in Jerusalem" },
    name: "The Knights Templar",
    what: "A Catholic order of warrior monks, dissolved by the Pope in 1312. A Masonic degree and the O.T.O. later took up its name.",
    colour: "#eef3ff",
    mark: "templar",
    rows: [
      { ns: [173], why: "“Knights Templar” in Ordinal.", ground: "cipher" },
      { ns: [205], why: "“Knights Templar” in Reverse Ordinal.", ground: "cipher" },
      { ns: [1307], why: "The year of the arrests: Friday 13 October 1307, on the orders of the King of France.", ground: "documented" },
      { ns: [1312], why: "The year Pope Clement V dissolved the order.", ground: "documented" },
    ],
  },
  {
    key: "jesuits",
    since: { year: 1540, text: "1540", note: "approved by the Pope" },
    name: "The Jesuit Order",
    what: "The Society of Jesus: a Catholic order founded by Ignatius of Loyola, approved by the Pope in 1540.",
    colour: "#ff5a6a",
    mark: "ihs",
    rows: [
      { ns: [56], why: "“Society of Jesus” in Reduction.", ground: "cipher" },
      { ns: [84], why: "“Jesuit” in Ordinal, as is “Pope Leo”.", ground: "cipher" },
      // the 112 countries are the order's own count (jesuits.org, Boston College, the Kerala province)
      { ns: [112], why: "“Catholicism” in Ordinal; and by the order's own count, the Jesuits work in 112 countries.", ground: "cipher" },
      { ns: [113], why: "“Jesuits” in Latin Ordinal.", ground: "cipher" },
      { ns: [144], why: "“Jesuit Order” in Ordinal.", ground: "cipher" },
      { ns: [153], why: "“Jesuit Order” in Reverse Ordinal.", ground: "cipher" },
      { ns: [177], why: "“The Jesuit Order” in Ordinal.", ground: "cipher" },
      { ns: [201], why: "“Ignatius of Loyola” in Ordinal, and “The Jesuit Order” in Reverse Ordinal.", ground: "cipher" },
    ],
  },
  {
    key: "masons",
    // after the Hebrew card: many trace it back to Pythagoras'
    // era, but the date it can be given is 1717, the first Grand Lodge
    since: { year: 1717, text: "Officially 1717", note: "first Grand Lodge, London" },
    after: "hebrew",
    name: "Freemasonry",
    what: "A fraternity of lodges, with degrees, oaths and the square and compasses as its mark. Many trace it back to Pythagoras and his brotherhood, around 530 BCE.",
    colour: "#74a7ff",
    mark: "compasses",
    rows: [
      { ns: [33], why: "The 33rd degree, the highest of the Scottish Rite. “Masonry” is 33 in Reduction too.", ground: "documented" },
      { ns: [44], why: "Read as a Masonic number.", ground: "community" },
      { ns: [47], why: "Euclid's 47th problem, the jewel of a Past Master.", ground: "documented" },
      { ns: [58], why: "“Freemasonry” in Reduction, as is “Secret Society”.", ground: "cipher" },
      { ns: [74], why: "“Masonic” in Ordinal, as are “Lucifer”, “Jesus” and “Gematria”.", ground: "cipher" },
      { ns: [139], why: "“Freemasonry” in Ordinal.", ground: "cipher" },
      { ns: [155], why: "“Freemasons” in Reverse Ordinal.", ground: "cipher" },
      { ns: [1717], why: "The first Grand Lodge, formed in London on 24 June 1717.", ground: "documented" },
    ],
  },
  {
    key: "rosicrucians",
    since: { year: 1614, text: "1614", note: "the Fama Fraternitatis" },
    name: "The Rosicrucians",
    what: "A Hermetic Christian brotherhood, announced by the Fama Fraternitatis in 1614; AMORC is a modern order that takes the name.",
    colour: "#ff8fc0",
    mark: "rose",
    rows: [
      { ns: [18], why: "Knight of the Rose Croix, the 18th degree of the Scottish Rite, is named for the brotherhood.", ground: "documented" },
      { ns: [157, 287], why: "The Rosicrucian seal numbers that Baconians find in the printed works of Francis Bacon and John Dee; 287 is also read from Christian Rosenkreuz's seven-sided vault in the Fama.", ground: "community" },
      { ns: [223], why: "“The Rosicrucians” in Reverse Ordinal, and “The Rosicrucian Order” in Ordinal.", ground: "cipher" },
    ],
  },
  {
    key: "illuminati",
    since: { year: 1776, text: "1776", note: "founded by Weishaupt" },
    name: "The Bavarian Illuminati",
    what: "A secret society of the Enlightenment, founded by Adam Weishaupt in Bavaria and banned there in the 1780s.",
    colour: "#ffd84d",
    mark: "eye",
    rows: [
      { ns: [69], why: "“Illuminati” in Reverse Reduction, as is “New World Order”.", ground: "cipher" },
      { ns: [120], why: "“Illuminati” in Ordinal, as are “Communism” and “Tavistock”.", ground: "cipher" },
      { ns: [188], why: "“Bavarian Illuminati” in Ordinal.", ground: "cipher" },
      { ns: [1776], why: "Founded on 1 May 1776.", ground: "documented" },
    ],
  },
  {
    key: "malta",
    since: { year: 1113, text: "1113", note: "recognised by the Pope" },
    name: "The Knights of Malta",
    what: "The Sovereign Military Order of Malta: a Catholic order of knights, descended from the Knights Hospitaller.",
    colour: "#ff4058",
    mark: "maltese",
    rows: [{ ns: [222], why: "“Knights of Malta” in Reverse Ordinal, as is “Order out of Chaos”.", ground: "cipher" }],
  },
  {
    key: "bones",
    since: { year: 1832, text: "1832", note: "founded at Yale" },
    name: "Skull and Bones",
    what: "A senior society at Yale, founded in 1832.",
    colour: "#efe7d2",
    mark: "skull",
    rows: [
      { ns: [15], why: "Fifteen new members are tapped each year.", ground: "documented" },
      { ns: [149], why: "“Skull and Bones” in Ordinal.", ground: "cipher" },
      { ns: [322], why: "On the society's emblem, under the skull and crossbones.", ground: "documented" },
    ],
  },
  {
    key: "bilderberg",
    since: { year: 1954, text: "1954", note: "the first conference" },
    name: "The Bilderberg Group",
    what: "A yearly private conference of politicians, bankers and business leaders, first held in 1954 at the Hotel de Bilderberg in the Netherlands.",
    colour: "#d6e2ee",
    mark: "table",
    rows: [
      { ns: [82], why: "“Bilderberg” in Ordinal, as is “Ordo ab chao”.", ground: "cipher" },
      { ns: [246], why: "“Bilderberg Group” in Reverse Ordinal, as is “Catholic Church”.", ground: "cipher" },
    ],
  },
  {
    key: "thelema",
    since: { year: 1904, text: "1904", note: "The Book of the Law" },
    name: "Thelema",
    what: "Aleister Crowley's religion, from The Book of the Law (1904); the OTO is its best-known order.",
    colour: "#6dff9e",
    mark: "hexagram",
    rows: [
      { ns: [64], why: "“Thelema” in Ordinal.", ground: "cipher" },
      { ns: [93], why: "“Thelema” (will) and “Agape” (love) in Greek isopsephy; Thelemites greet each other with 93.", ground: "documented" },
      { ns: [418], why: "Abrahadabra, the word of the Aeon in The Book of the Law, in Hebrew gematria.", ground: "documented" },
      { ns: [777], why: "Crowley's book of correspondences, 777 (1909).", ground: "documented" },
    ],
  },
  {
    // the numbers the Jewish tradition's own texts and customs use, where gematria comes
    // from. Every Hebrew sum added up letter by letter (standard values,
    // final letters as their plain forms). The \u200E after each Hebrew
    // word keeps the sums after it reading left to right.
    key: "hebrew",
    since: { year: 200, text: "c. 200 CE", note: "in the Mishnah" },
    name: "Hebrew gematria",
    what: "In Hebrew every letter is also a number. These are the numbers the Jewish tradition's own texts and customs use.",
    colour: "#5f8dff",
    mark: "menorah",
    rows: [
      { ns: [10], why: "The ten sefirot of the Kabbalah; ten men make a minyan, the quorum for prayer.", ground: "documented" },
      { ns: [13], why: "Echad (אחד\u200E), “one”, and ahavah (אהבה\u200E), “love”, both come to 13; the thirteen attributes of mercy (Exodus 34:6–7).", ground: "documented" },
      { ns: [18], why: "Chai (חי\u200E), “life”: 8 + 10. Gifts are given in eighteens.", ground: "documented" },
      { ns: [22], why: "The letters of the Hebrew alphabet.", ground: "documented" },
      { ns: [26], why: "The Name of God (יהוה\u200E): 10 + 5 + 6 + 5.", ground: "documented" },
      { ns: [32], why: "The thirty-two paths of wisdom in the Sefer Yetzirah: the ten sefirot and the twenty-two letters.", ground: "documented" },
      { ns: [36], why: "The lamed-vav (לו\u200E): thirty-six hidden righteous people in every generation (Talmud, Sanhedrin 97b).", ground: "documented" },
      { ns: [40], why: "Forty days of the flood and of Moses on Sinai; forty years in the wilderness.", ground: "documented" },
      { ns: [70], why: "The seventy nations of Genesis 10, the seventy elders (Numbers 11:16) and the “seventy faces” of the Torah.", ground: "documented" },
      { ns: [72], why: "The seventy-two-letter Name, drawn from three verses of seventy-two letters each (Exodus 14:19–21).", ground: "documented" },
      { ns: [86], why: "Elohim (אלהים\u200E), “God”: 1 + 30 + 5 + 10 + 40.", ground: "documented" },
      { ns: [113], why: "Psalm 113 opens the Hallel (Psalms 113–118), sung on festivals. At the Passover Seder the house of Shammai stops after Psalm 113, the house of Hillel after 114 (Mishnah Pesachim 10:6, discussed in the Talmud).", ground: "documented" },
      { ns: [248, 365], why: "The positive (248) and negative (365) commandments (Talmud, Makkot 23b).", ground: "documented" },
      { ns: [358], why: "Nachash (נחש\u200E), “serpent”, and mashiach (משיח\u200E), “messiah”, both come to 358: a pairing the tradition itself draws.", ground: "documented" },
      { ns: [613], why: "The commandments of the Torah, taryag (תריג\u200E): 400 + 200 + 10 + 3 (Talmud, Makkot 23b).", ground: "documented" },
    ],
  },
  {
    key: "bluebeam",
    since: { year: 1994, text: "1994", note: "Serge Monast's book" },
    name: "Project Blue Beam",
    what: "A conspiracy theory, published by Serge Monast in 1994: a staged second coming or alien arrival, projected into the sky.",
    colour: "#8fdcff",
    mark: "beam",
    rows: [
      { ns: [148], why: "“Project Blue Beam” in Ordinal.", ground: "cipher" },
      { ns: [167], why: "“Fake alien invasion” in Ordinal.", ground: "cipher" },
      { ns: [202], why: "“NASA's Project Blue Beam” in Ordinal: Serge Monast's 1994 book called it a NASA project.", ground: "cipher" },
    ],
  },
  {
    key: "ccru",
    since: { year: 1995, text: "1995", note: "formed at Warwick" },
    name: "The CCRU",
    what: `The Cybernetic Culture Research Unit's Numogram: ten zones, five syzygies, ${LEMURS.length} Lemurs. Theory-fiction.`,
    colour: "#8dffd2",
    mark: "lemur",
    rows: [
      { ns: [189], why: "A key number for the CCRU's readers. (“Cybernetic Culture” comes to 189 in QWERTY, one of the fans' cyphers.)", ground: "community" },
      { ns: [333], why: "“Xenocosmography” in Alphanumeric Qabbala, the CCRU's own cypher.", ground: "cipher" },
      { ns: [666], why: "“The Cybernetic Culture Research Unit” and “The Architectonic Order of the Eschaton”, its rival order in the fiction, in Alphanumeric Qabbala.", ground: "cipher", quiet: true },
      { ns: [9], why: `Every syzygy sums to nine: ${SYZYGIES.map((s) => s.key).join(", ")}.`, ground: "ccru" },
      { ns: [LEMURS.length], why: `The Pandemonium: ${LEMURS.length} Lemurs, one for each pair of zones; and 0 + 1 + … + 9, the gate of Zone-9.`, ground: "ccru" },
      { ns: CURRENT_NAMES.map((c) => c.n), why: `The currents, each the difference of its pair: ${CURRENT_NAMES.map((c) => `${c.n} ${c.name} (${c.pair})`).join(", ")}.`, ground: "ccru" },
      { ns: GATES.filter((g) => g.value > 0).map((g) => g.value), why: "The gates, each zone's cumulation 1 + 2 + … + n.", ground: "ccru" },
    ],
  },
];

/** The cards, oldest first, each card with `after` set right after the card it names. */
const BY_YEAR = [...SOCIETY_LIST].sort((a, b) => a.since.year - b.since.year);
const PLACED = BY_YEAR.filter((s) => !s.after || !BY_YEAR.some((t) => t.key === s.after && !t.after));
export const SOCIETIES: Society[] = PLACED.flatMap((s) => [s, ...BY_YEAR.filter((t) => t.after === s.key && !PLACED.includes(t))]);

/** A society's row that holds a number: what a number page and a Log entry show for it. */
export type Tie = { society: Society; row: Row };

/** Every society row that holds `n` (a word at 144 in the Log should come up with its society and colour). */
export function tiesOf(n: number): Tie[] {
  return SOCIETIES.flatMap((society) => society.rows.filter((row) => !row.quiet && row.ns.includes(n)).map((row) => ({ society, row })));
}

/** Where a society's card is in the Index: the card opens and comes into view. */
export function societyHref(key: string): string {
  return `/almanac?society=${key}#society-${key}`;
}
