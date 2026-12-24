/**
 * The Academy's courses. Each is a few short lessons and a quiz. Lessons are
 * blocks: paragraphs, lists, live examples worked out by the site's own
 * cypher engine (so no number in a lesson can be wrong), letter tables,
 * number and date breakdowns, and labelled notes that say which kind of
 * claim is being made: documented history, a religious tradition, a fact
 * of arithmetic, or a modern interpretation.
 */

export type Claim = "history" | "tradition" | "maths" | "modern";

export type Block =
  | { t: "p"; text: string }
  | { t: "list"; items: string[] }
  | { t: "claim"; kind: Claim; text: string }
  | { t: "try"; phrase: string; cyphers: string[]; prompt?: string }
  | { t: "letters"; cypher: string }
  | { t: "number"; n: number }
  | { t: "date"; iso: string }
  | { t: "go"; href: string; text: string };

export type Lesson = { id: string; title: string; minutes: number; blocks: Block[] };
export type Question = { q: string; options: string[]; answer: number; why: string };
export type Course = { id: string; no: number; title: string; kicker: string; blurb: string; light: string; lessons: Lesson[]; quiz: Question[] };

export const CLAIM_LABEL: Record<Claim, string> = {
  history: "Documented history",
  tradition: "Religious tradition",
  maths: "Arithmetic",
  modern: "Modern interpretation",
};

const BASE4 = ["Ordinal", "Reduction", "Reverse Ordinal", "Reverse Reduction"];

export const COURSES: Course[] = [
  {
    id: "letters-into-numbers",
    no: 1,
    title: "Letters into numbers",
    kicker: "Start here",
    blurb: "What gematria is, where the idea comes from, and how a cypher turns a word into a number.",
    light: "#a2ff57",
    lessons: [
      {
        id: "what-gematria-is",
        title: "What gematria is",
        minutes: 3,
        blocks: [
          { t: "p", text: "Gematria is the practice of giving each letter a number and adding up the letters of a word or phrase. Two words with the same total are then said to match." },
          {
            t: "claim",
            kind: "history",
            text: "Several ancient alphabets doubled as number systems. In Greek and in Hebrew the letters were also the numerals, so every word already had a sum. Greek writers called the practice of comparing those sums isopsephy, and a wall scratching found at Pompeii reads, roughly, \"I love her whose number is 545\".",
          },
          {
            t: "claim",
            kind: "tradition",
            text: "In Jewish interpretation, gematria became one of the ways of reading scripture, used in rabbinic and later kabbalistic writing to draw links between words with equal values. Within those traditions it is a method of commentary, applied to Hebrew.",
          },
          { t: "p", text: "English has no native number values, so every English cypher is a modern invention: someone decided which number each letter gets. That is not a flaw, but it matters when reading results, because the choice of cypher shapes what matches." },
        ],
      },
      {
        id: "a-cypher",
        title: "What a cypher is",
        minutes: 3,
        blocks: [
          { t: "p", text: "A cypher (or cipher) is just a table: a number for each letter. The simplest counts the alphabet in order, so A is 1, B is 2 and Z is 26. On this site that one is called Ordinal." },
          { t: "letters", cypher: "Ordinal" },
          { t: "p", text: "To value a word you add its letters. Spaces and punctuation count for nothing. Type anything below and watch the sum change letter by letter." },
          { t: "try", phrase: "Cyphers", cyphers: ["Ordinal"], prompt: "Try your own name" },
          { t: "claim", kind: "maths", text: "Adding is all there is to it. Two phrases that sum to the same number in one cypher usually differ in another, which is why decoders compare several cyphers at once." },
        ],
      },
      {
        id: "reading-a-result",
        title: "Reading a result",
        minutes: 2,
        blocks: [
          { t: "p", text: "A match says that two pieces of text add up to the same number in a given table. On its own it says nothing about why. Whether a match means anything is an interpretation, and a good decoder keeps the two apart." },
          { t: "list", items: ["Say which cypher you used.", "Say what you compared and why you picked it.", "Say what the match is, and stop there. What it means is your reading, offered as yours."] },
          { t: "go", href: "/", text: "Open the calculator" },
        ],
      },
    ],
    quiz: [
      { q: "In the Ordinal cypher, what is A?", options: ["0", "1", "10", "26"], answer: 1, why: "Ordinal counts the alphabet in order from A = 1 to Z = 26." },
      { q: "Which alphabets used their letters as numerals?", options: ["English and French", "Greek and Hebrew", "Only Latin", "None did"], answer: 1, why: "Greek and Hebrew letters doubled as numerals, so words had sums already." },
      { q: "How old is the Ordinal cypher for English?", options: ["Ancient, from the Bible", "Medieval", "A modern convention", "It is from ancient Greece"], answer: 2, why: "English has no native letter values, so every English cypher is a modern choice." },
      { q: "Two phrases match in one cypher. What has been shown?", options: ["They are secretly connected", "They add to the same number in that table", "They match in every cypher", "Someone planned it"], answer: 1, why: "A match is a fact about sums in one table. Anything more is interpretation." },
    ],
  },
  {
    id: "the-base-four",
    no: 2,
    title: "The base four",
    kicker: "The core cyphers",
    blurb: "Ordinal, Reduction, Reverse Ordinal and Reverse Reduction: the four most decoders check first.",
    light: "#5dffb4",
    lessons: [
      {
        id: "reduction",
        title: "Reduction",
        minutes: 3,
        blocks: [
          { t: "p", text: "Reduction keeps the Ordinal order but brings every letter down to a single digit by adding its digits. J is the 10th letter, and 1 + 0 = 1, so J is 1. K is 11, so 2. S is 19, so 1 + 9 = 10, then 1 + 0 = 1." },
          { t: "letters", cypher: "Reduction" },
          { t: "p", text: "So the letters run 1 to 9 three times over, with the last run stopping at Z = 8. Reduced values are small and many words share them." },
          { t: "try", phrase: "Jesus", cyphers: ["Ordinal", "Reduction"] },
        ],
      },
      {
        id: "reverse",
        title: "Reverse Ordinal and Reverse Reduction",
        minutes: 3,
        blocks: [
          { t: "p", text: "The reverse cyphers count the alphabet backwards: Z is 1 and A is 26. Reverse Reduction then reduces those, so Z is 1, R is 9, Q is 1 again." },
          { t: "letters", cypher: "Reverse Ordinal" },
          { t: "claim", kind: "maths", text: "Ordinal and Reverse Ordinal always sum to 27 for any single letter (A is 1 and 26, B is 2 and 25). So for a phrase of n letters, the two totals always add to 27 × n. That is arithmetic, not a coincidence worth reporting." },
          { t: "try", phrase: "Cyphers News", cyphers: BASE4 },
        ],
      },
      {
        id: "comparing",
        title: "Checking all four",
        minutes: 2,
        blocks: [
          { t: "p", text: "Decoders usually look at all four at once because each gives a different number. The calculator shows them side by side, and the matches panel lists phrases from your history that land on the same value in any of them." },
          { t: "claim", kind: "modern", text: "Calling these four the base set is a convention of the modern online decoding community, not a rule from any older tradition." },
          { t: "try", phrase: "Free calculator", cyphers: BASE4, prompt: "Try two phrases, one after the other" },
          { t: "go", href: "/", text: "Try it in the calculator" },
        ],
      },
    ],
    quiz: [
      { q: "What is the word CAB in Ordinal?", options: ["5", "6", "7", "312"], answer: 1, why: "C = 3, A = 1, B = 2, and 3 + 1 + 2 = 6." },
      { q: "What is A in Reverse Ordinal?", options: ["1", "9", "26", "27"], answer: 2, why: "Reverse Ordinal counts from Z = 1, so A is the 26th." },
      { q: "What is K in Reduction?", options: ["2", "11", "1", "9"], answer: 0, why: "K is 11 in Ordinal, and 1 + 1 = 2." },
      { q: "A four-letter word is 40 in Ordinal. What is it in Reverse Ordinal?", options: ["40", "68", "108", "You cannot tell"], answer: 1, why: "Each letter's two values sum to 27, so the totals sum to 27 × 4 = 108, and 108 − 40 = 68." },
    ],
  },
  {
    id: "reading-numbers",
    no: 3,
    title: "Reading numbers",
    kicker: "Number sense",
    blurb: "Digit roots, primes, squares and triangles, and what numerology adds on top, kept apart.",
    light: "#3ae1da",
    lessons: [
      {
        id: "digit-roots",
        title: "Digit roots",
        minutes: 3,
        blocks: [
          { t: "p", text: "Add the digits of a number, and keep adding until one digit is left: that is its digit root. 1,234 gives 1 + 2 + 3 + 4 = 10, then 1 + 0 = 1." },
          { t: "claim", kind: "maths", text: "The digit root is the remainder after dividing by 9, with 9 standing in for a remainder of 0 (except for 0 itself). That is why every multiple of 9 has a root of 9." },
          { t: "number", n: 1234 },
        ],
      },
      {
        id: "shapes",
        title: "Primes, squares and triangles",
        minutes: 3,
        blocks: [
          { t: "p", text: "Some numbers have a shape. A prime has no divisors but 1 and itself. A square is a number times itself. A triangular number is 1 + 2 + 3 and so on up to some n, the number of dots in a triangle with n rows." },
          { t: "claim", kind: "maths", text: "666 is the 36th triangular number: 1 + 2 + … + 36 = 666. That is why it turns up in so many sums. Its fame comes from Revelation 13:18, where it is the number of the beast; many scholars read it as a gematria of the name Nero Caesar written in Hebrew letters, though that reading is debated." },
          { t: "number", n: 666 },
          { t: "number", n: 37 },
        ],
      },
      {
        id: "numerology",
        title: "What numerology adds",
        minutes: 3,
        blocks: [
          { t: "claim", kind: "modern", text: "Master numbers (11, 22 and 33 left unreduced) come from modern numerology, a twentieth-century system. Angel numbers, repeating digits like 111 or 444 read as messages, were popularised by self-help books in the 2000s." },
          { t: "p", text: "These are interpretations, and this site labels them so. The facts about a number (it repeats, it is prime) stay true whatever reading you put on it; the readings are offered for what they are." },
          { t: "number", n: 444 },
          { t: "go", href: "/diary?tab=log", text: "Log the numbers that find you" },
        ],
      },
    ],
    quiz: [
      { q: "What is the digit root of 333?", options: ["3", "6", "9", "333"], answer: 2, why: "3 + 3 + 3 = 9." },
      { q: "666 is which kind of number?", options: ["Prime", "Square", "Triangular", "None of these"], answer: 2, why: "It is 1 + 2 + … + 36, the 36th triangular number." },
      { q: "Where do master numbers come from?", options: ["The Hebrew Bible", "Ancient Greek mathematics", "Modern numerology", "The CCRU"], answer: 2, why: "Keeping 11, 22 and 33 unreduced is a rule of modern numerology." },
      { q: "Every multiple of 9 has which digit root?", options: ["0", "1", "9", "It varies"], answer: 2, why: "The digit root is the remainder on dividing by 9, with 9 for a remainder of 0." },
    ],
  },
  {
    id: "dates",
    no: 4,
    title: "Dates and numbers",
    kicker: "Date numerology",
    blurb: "The ways a date is summed, counting the days between dates, and how to state a date match fairly.",
    light: "#8fc8ff",
    lessons: [
      {
        id: "summing-a-date",
        title: "Summing a date",
        minutes: 3,
        blocks: [
          { t: "p", text: "There is more than one way to add up a date, and decoders use several. Day + month + the two halves of the year is one; adding every digit is another; using only the last two digits of the year is a third. The Dates page works out six." },
          { t: "date", iso: "2027-01-01" },
          { t: "claim", kind: "modern", text: "These sums are conventions of modern date numerology and of the decoding community. Having six ways to sum a date means six chances to find a number, which matters for the next lesson." },
        ],
      },
      {
        id: "counting-days",
        title: "Counting the days between",
        minutes: 2,
        blocks: [
          { t: "p", text: "The span between two dates can be counted with or without the last day. From Monday to Wednesday is 2 days, or 3 if you count both ends. Say which you used: an inclusive count is always one more." },
          { t: "claim", kind: "maths", text: "Spans can also be given in weeks and days, months and days, or years, months and days. Each is a different number for the same span, so a claimed date match should say which unit it uses." },
          { t: "go", href: "/dates", text: "Open Dates" },
        ],
      },
      {
        id: "fair-date-matches",
        title: "Stating a date match fairly",
        minutes: 2,
        blocks: [
          { t: "list", items: ["Name the sum or the span you used.", "Say whether the count includes the end date.", "Check the other sums too: if only one of six lands, say so."] },
          { t: "p", text: "A fair statement lets anyone repeat your working and get the same number." },
        ],
      },
    ],
    quiz: [
      { q: "15 December 2026: what is the short-year sum (day + month + last two digits of the year)?", options: ["43", "53", "2053", "62"], answer: 1, why: "15 + 12 + 26 = 53." },
      { q: "Monday to Wednesday, counting both days, is how many days?", options: ["1", "2", "3", "4"], answer: 2, why: "An inclusive count takes in both ends: Monday, Tuesday, Wednesday." },
      { q: "Why say which sum you used for a date?", options: ["It is polite", "Different sums give different numbers", "Only one sum exists", "To make it look harder"], answer: 1, why: "Each method gives its own number, so the reader needs to know which." },
    ],
  },
  {
    id: "decoding-honestly",
    no: 5,
    title: "Decoding a headline honestly",
    kicker: "Method",
    blurb: "A step-by-step method for decoding the news, and why chance matches are expected.",
    light: "#c3ccd1",
    lessons: [
      {
        id: "method",
        title: "A method",
        minutes: 3,
        blocks: [
          { t: "list", items: ["Pick the phrase from the headline as written: the name, the event, the date.", "Value it in the base four.", "Look for the same numbers in things the story is about: the people, the place, the date.", "Write down every check you made, including the ones that did not match."] },
          { t: "try", phrase: "Cyphers News", cyphers: BASE4, prompt: "Paste a headline phrase" },
          { t: "go", href: "/decode", text: "Decode the news" },
        ],
      },
      {
        id: "chance",
        title: "Why matches happen by chance",
        minutes: 3,
        blocks: [
          { t: "claim", kind: "maths", text: "Most short English phrases land between about 20 and 300 in Ordinal. With four cyphers, a handful of phrases and a dozen date sums, the number of comparisons grows fast, and some will match by chance alone. Statisticians call this the law of truly large numbers: with enough chances, unlikely things happen." },
          { t: "p", text: "The birthday problem is the classic example: in a room of just 23 people, the odds are better than even that two share a birthday. Matches feel rare because we notice the hits and forget the misses." },
          { t: "p", text: "So a match is most interesting when you said in advance what you were looking for, and least interesting when you went looking through everything until something landed." },
        ],
      },
      {
        id: "writing-it-up",
        title: "Writing it up",
        minutes: 2,
        blocks: [
          { t: "list", items: ["Give the phrase exactly, the cypher and the value.", "Separate the match (a fact anyone can check) from your reading of it (yours).", "Do not present a claim about real people or events as established because the numbers match."] },
          { t: "claim", kind: "modern", text: "Decoding the news is a modern pastime. It can be a sharp way to read closely and a lot of fun; it is not evidence of a plan behind events." },
          { t: "go", href: "/log", text: "Publish a decode to the Log" },
        ],
      },
    ],
    quiz: [
      { q: "You checked four cyphers on twenty phrases and found one match. What is fair to say?", options: ["It proves a connection", "It is one match out of many checks", "It is impossible by chance", "Nothing, matches never happen"], answer: 1, why: "Report the match with the number of checks you made; some matches are expected by chance." },
      { q: "In a room of 23 people, the chance two share a birthday is about…", options: ["1 in 365", "1 in 23", "Better than even", "Zero"], answer: 2, why: "The birthday problem: it is just over 50% with 23 people." },
      { q: "Which makes a match more interesting?", options: ["Searching everything until something lands", "Saying in advance what you were looking for", "Using as many cyphers as possible", "Leaving out the misses"], answer: 1, why: "A prediction made first is a real test; a search through everything is not." },
    ],
  },
  {
    id: "ccru-numogram",
    no: 6,
    title: "The CCRU and the Numogram",
    kicker: "CCRU",
    blurb: "Alphanumeric Qabbala and the Decimal Labyrinth: what they are, where they come from, and how they work.",
    light: "#f2f6f4",
    lessons: [
      {
        id: "who",
        title: "Who the CCRU were",
        minutes: 2,
        blocks: [
          { t: "claim", kind: "history", text: "The Cybernetic Culture Research Unit was a loose group of writers and theorists linked to the University of Warwick in the late 1990s, associated with Sadie Plant and Nick Land. Their writings were collected as CCRU: Writings 1997–2003." },
          { t: "p", text: "Their work mixed philosophy, fiction and invented occult systems, and called itself theory-fiction. Read it as that: a body of writing with its own rules, not a record of facts about the world." },
        ],
      },
      {
        id: "aq",
        title: "Alphanumeric Qabbala",
        minutes: 2,
        blocks: [
          { t: "p", text: "Alphanumeric Qabbala (AQ) counts the digits as themselves and the letters in base 36: 0 to 9, then A = 10, B = 11, up to Z = 35. A phrase's value is the sum of its characters." },
          { t: "letters", cypher: "Alphanumeric Qabbala" },
          { t: "claim", kind: "history", text: "AQ is usually credited to Nick Land and turns up in that circle's later writing. It is a separate system from the Numogram, and this site keeps the two apart." },
          { t: "try", phrase: "Numogram", cyphers: ["Alphanumeric Qabbala"] },
        ],
      },
      {
        id: "decimal-labyrinth",
        title: "The Decimal Labyrinth",
        minutes: 3,
        blocks: [
          { t: "p", text: "The Numogram arranges the ten digits as zones. Zones that add to nine are twinned into five syzygies (0::9, 1::8, 2::7, 3::6, 4::5). Each syzygy's difference sends a current to the zone of that number, and each zone n opens a gate worth 1 + 2 + … + n, whose digit root is where its channel runs." },
          { t: "claim", kind: "maths", text: "Those rules are arithmetic, and the figure follows from them: the 2::7, 4::5 and 1::8 currents (5, 1 and 7) close into one loop, the Torque; 3::6 sends 3 back into itself (Warp) and 0::9 sends 9 back into itself (Plex)." },
          { t: "go", href: "/numogram", text: "Explore the Numogram in 3D" },
        ],
      },
    ],
    quiz: [
      { q: "In Alphanumeric Qabbala, what is A?", options: ["1", "10", "26", "36"], answer: 1, why: "Digits keep their values, then A = 10 up to Z = 35." },
      { q: "Numogram zones are twinned into syzygies that add up to…", options: ["7", "9", "10", "11"], answer: 1, why: "Nine-sum twinning: 0::9, 1::8, 2::7, 3::6, 4::5." },
      { q: "What is the gate of Zone-4?", options: ["4", "8", "10", "16"], answer: 2, why: "1 + 2 + 3 + 4 = 10." },
      { q: "How should the Numogram be read?", options: ["As proven fact", "As theory-fiction with its own rules", "As a scientific model", "As ancient scripture"], answer: 1, why: "The CCRU called their work theory-fiction." },
    ],
  },
];

export const courseById = (id: string) => COURSES.find((c) => c.id === id) ?? null;
