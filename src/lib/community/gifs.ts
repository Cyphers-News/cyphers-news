/**
 * The GIFs of the comments and chats. The site's own are drawn by
 * scripts/reactions into public/reactions, so nothing is asked of another
 * company and nobody's searches go anywhere. One stands at the end of a
 * message as a few plain words, [gif: mind blown]: the chat rules read it
 * like the rest, and wherever a message is only text it still says what it is.
 */
export type Own = { id: string; says: string; find: string };

/** One from the GIF search (klipy.ts). The picture stays with them: a message keeps only where it is and its size. What it is called, `says`, is known while one is being chosen, and empty after that. */
export type Found = { url: string; wide: number; high: number; says: string };

export type Gif = Own | Found;
export const isFound = (gif: Gif): gif is Found => "url" in gif;

/** In the order they are offered. `find` is what else somebody may look for. */
export const GIFS: readonly Own[] = [
  { id: "mind-blown", says: "Mind blown", find: "wow omg what shocked amazing boom explode" },
  { id: "lol", says: "Lol", find: "haha laugh funny lmao rofl joke" },
  { id: "no-way", says: "No way", find: "wow omg what shocked gasp surprised really" },
  { id: "decoded", says: "Decoded", find: "solved cracked cypher cipher gematria yes done" },
  { id: "sync", says: "Sync", find: "33 match same number synchronicity coincidence" },
  { id: "fire", says: "Fire", find: "hot lit flames great" },
  { id: "sus", says: "Sus", find: "suspicious hmm eyes side eye doubt" },
  { id: "popcorn", says: "Go on...", find: "popcorn drama watching tea listening" },
  { id: "love", says: "Love it", find: "heart like cute yes" },
  { id: "facts", says: "Facts", find: "true truth right agree stamp" },
  { id: "not-a-coincidence", says: "Not a coincidence", find: "sync number pattern sus" },
  { id: "tinfoil", says: "I knew it", find: "tinfoil hat conspiracy theory called" },
  { id: "rabbit-hole", says: "Down the hole", find: "rabbit hole deep falling spiral" },
  { id: "connected", says: "It's all connected", find: "board string pattern conspiracy theory" },
  { id: "receipts", says: "Receipts", find: "proof evidence sums source" },
  { id: "called-it", says: "Called it", find: "told you target bullseye right prediction" },
  { id: "clap", says: "Bravo", find: "clap applause well done congrats" },
  { id: "legend", says: "Legend", find: "crown king queen star goat best" },
  { id: "lets-go", says: "Let's go", find: "yes hype win ready" },
  { id: "thanks", says: "Thanks", find: "thank you star bow grateful" },
  { id: "hmm", says: "Hmmm", find: "thinking wonder question" },
  { id: "nope", says: "Nope", find: "no never hide bye" },
  { id: "deja-vu", says: "Deja vu", find: "déjà vu cat matrix glitch again" },
  { id: "i-see-you", says: "I see you", find: "eye watching triangle illuminati" },
  { id: "beam-me-up", says: "Beam me up", find: "ufo alien saucer space bye" },
  { id: "wake-up", says: "Wake up", find: "awake matrix sleep red pill" },
  { id: "crickets", says: "Crickets", find: "silence awkward nothing alone tumbleweed" },
  { id: "rip", says: "RIP", find: "dead ghost grave gone" },
  { id: "gm", says: "GM", find: "good morning sun coffee hello hi" },
  { id: "gn", says: "GN", find: "good night moon sleep bye" },
];

const BY = new Map(GIFS.map((g) => [g.id, g]));
const AT_THE_END = /(?:^|\s)\[gif: ([a-z0-9 ]{2,30})\]\s*$/i;

/*
 * One from the search is written [gif: bdgl ⠴⠹⠸…]: a mark of its address, and
 * then its size and the address itself, a sign for each letter. It is read back
 * only to a file at the GIF search: whatever somebody writes there by hand,
 * nothing from anywhere else can be made to show. What they call it stays out
 * of the message, as whoever chose it did not write that.
 */
const FOUND_AT_THE_END = /(?:^|\s)\[gif: [a-z]{4} ([\u2800-\u28ff]{10,200})\]\s*$/;
const MARKS = "bdglmqvz";
function mark(address: string): string {
  let h = 0x811c9dc5;
  for (const c of address) h = Math.imul(h ^ c.charCodeAt(0), 0x01000193);
  h ^= h >>> 15;
  return [0, 3, 6, 9].map((at) => MARKS[(h >>> at) & 7]).join("");
}
const DOTS = 0x2800;
const toDots = (plain: string) => Array.from(plain, (c) => String.fromCharCode(DOTS + c.charCodeAt(0))).join("");
const fromDots = (dots: string) => Array.from(dots, (c) => String.fromCharCode(c.charCodeAt(0) - DOTS)).join("");
const THEIRS = /^https:\/\/static(\d?)\.klipy\.com(\/[\w./~%?=&+:,@-]{4,150})$/;
const KEPT = /^(\d{2,4})x(\d{2,4}) (\d?)(\/.+)$/;

/** Whether a message could keep this address: a file at the GIF search, and not a strangely long one. */
export const canKeep = (url: string) => THEIRS.test(url);

const keep = (g: Found) => {
  const [, n, path] = THEIRS.exec(g.url) ?? ["", "", ""];
  return `${mark(g.url)} ${toDots(`${g.wide}x${g.high} ${n}${path}`)}`;
};
function kept(dots: string): Found | null {
  const [, wide, high, n, path] = KEPT.exec(fromDots(dots)) ?? [];
  const url = `https://static${n}.klipy.com${path}`;
  return path && canKeep(url) ? { url, wide: Number(wide), high: Number(high), says: "" } : null;
}

/** What it is, where there is no picture: "GIF: Mind blown". */
export const gifName = (g: Gif) => (g.says ? `GIF: ${g.says}` : "GIF");

/** The words it is written as. */
export const gifCode = (g: Gif) => `[gif: ${isFound(g) ? keep(g) : g.id.replaceAll("-", " ")}]`;

/** A message as it is stored: the words, and the reaction on a line of its own under them. */
export const withGif = (words: string, gif: Gif | null) => (gif ? `${words.trim()}\n${gifCode(gif)}`.trim() : words.trim());

/** How many characters are left for the words, of all that a message may have. */
export const roomBeside = (gif: Gif | null, max: number) => (gif ? max - gifCode(gif).length - 1 : max);

/** A stored message taken apart again. The words keep their places from the start on, which mentions count by. */
export function splitGif(text: string): { words: string; gif: Gif | null } {
  let m = AT_THE_END.exec(text);
  let gif: Gif | null | undefined = m && BY.get(m[1].trim().toLowerCase().replace(/ +/g, "-"));
  if (!gif) {
    m = FOUND_AT_THE_END.exec(text);
    gif = m && kept(m[1]);
  }
  return m && gif ? { words: text.slice(0, m.index).trimEnd(), gif } : { words: text, gif: null };
}

/** The same in a line of text, for a list of chats or the message being answered: "so true · GIF: No way". The database cuts the line it quotes, and may cut a GIF's words in half. */
export function gifInLine(text: string): string {
  const { words, gif } = splitGif(text);
  return gif ? [words, gifName(gif)].filter(Boolean).join(" · ") : text.replace(/(^|\s)\[gif:[^\]]*$/i, (_, gap: string) => (gap ? " · GIF" : "GIF"));
}

/** The ones a search finds, those whose own words match before those that only mean it. */
export function findGifs(query: string): readonly Own[] {
  const plain = (t: string) => t.toLowerCase().normalize("NFD").replace(/[̀-ͯ'’.]/g, "");
  const terms = plain(query).split(/\s+/).filter(Boolean);
  if (!terms.length) return GIFS;
  const own = (g: Own) => plain(g.says);
  const hits = GIFS.filter((g) => terms.every((t) => `${own(g)} ${plain(g.find)}`.includes(t)));
  return [...hits.filter((g) => terms.every((t) => own(g).includes(t))), ...hits.filter((g) => !terms.every((t) => own(g).includes(t)))];
}

/** Where its picture is. One of ours has three: moving, moving and small for the picker, and at rest. */
export const gifFile = (g: Gif, how: "" | "-small" | "-still" = "") => (isFound(g) ? g.url : `/reactions/${g.id}${how}.webp`);
