/**
 * What the video store (Movies on the main bar) knows about a film: enough
 * to print a VHS wrapper, and the segments inside the case. A segment is
 * one piece of the film that works as propaganda: a scene, a line, a prop,
 * or a change made for somebody powerful.
 */

/** What sort of film it is: the rows of the shop. The database checks the same list (movie_tapes.type). */
export type FilmType = "action" | "war" | "spy" | "scifi" | "comedy" | "family" | "drama" | "horror" | "documentary";

export type ShelfId = "military" | "spies" | "cold-war" | "wartime" | "ads" | "cuts" | "scare" | "told-you";

/** Where in the film a segment sits, when nobody has given the running time. */
export type Scene = "Opening" | "First half" | "Middle" | "Second half" | "Ending" | "All the way through" | "Behind the scenes";

export type Kind = "Military" | "Spy agency" | "Government" | "Advert" | "Us v them" | "Cut or changed" | "Scare" | "Shown openly";

export type Segment = {
  title: string;
  scene: Scene;
  /** Running time as H:MM:SS, only when a source (or the person adding it) gives one. */
  at: string | null;
  kind: Kind;
  /** What to look for, in our own words. */
  what: string;
  /** What it is selling: "Join the Navy". */
  message: string;
  sourceLabel?: string;
  sourceUrl?: string;
  /** Added in this browser by the person using it. */
  yours?: boolean;
};

/** A sentence the film's Wikipedia article gives about the army, an agency, a government, a brand or a cut. Wikipedia's words, linked. */
export type RecordLine = { kind: Kind; section: string; text: string };

export type Film = {
  /** The English Wikipedia article's title, spaces for underscores: the film's id everywhere in the store. */
  wiki: string;
  title: string;
  year: number | null;
  director?: string | null;
  minutes?: number | null;
  imdb?: string | null;
  /** The cover: a picture on upload.wikimedia.org, or the film chart's own art. */
  poster?: string | null;
  /** A line or two about the film for the back of the box. */
  blurb?: string | null;
  shelf?: ShelfId;
  type?: FilmType | null;
  /** Its trailer on YouTube: the video's id. Null or missing when nobody has found one. */
  trailer?: string | null;
  /** That video is the film itself: a public-domain reel, not a trailer. */
  whole?: boolean;
  segments: Segment[];
  /** Read from the article when the case is opened; undefined until then. */
  record?: RecordLine[];
};

/** What /api/movies answers. */
export type LookupAnswer = { film: Film & { record: RecordLine[] } } | { error: string; code: LookupCode };
export type LookupCode = "bad-link" | "not-found" | "not-a-film" | "not-stocked" | "busy" | "upstream";

export const SHELVES: { id: ShelfId; sign: string; blurb: string }[] = [
  { id: "military", sign: "Military", blurb: "Made with the armed forces' help, and what the help changed" },
  { id: "spies", sign: "Spies", blurb: "Films an intelligence agency helped, paid for or got rewritten" },
  { id: "cold-war", sign: "Cold War", blurb: "Us against them" },
  { id: "wartime", sign: "Wartime", blurb: "Made to win a war" },
  { id: "ads", sign: "Sold to you", blurb: "The film is the advert" },
  { id: "cuts", sign: "Cut and changed", blurb: "Rewritten to keep a government or a market happy" },
  { id: "scare", sign: "Scare films", blurb: "Made to frighten people into line" },
  { id: "told-you", sign: "They told you", blurb: "Films that show you how the trick works" },
];

export const KINDS: Kind[] = ["Military", "Spy agency", "Government", "Advert", "Us v them", "Cut or changed", "Scare", "Shown openly"];
export const SCENES: Scene[] = ["Opening", "First half", "Middle", "Second half", "Ending", "All the way through", "Behind the scenes"];
