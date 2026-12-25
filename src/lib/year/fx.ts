import type { Mark } from "./label.ts";
import { plainText } from "./look.ts";

/*
 * The calendar's little animations. An entry's
 * words light the one that fits, a tile picks another or none for that entry,
 * and one switch in Colours stills them all.
 *
 * Only the choosing lives here, so it can be tested; the drawings are in
 * src/components/year/FxArt.tsx.
 */

export type Fx = "birthday" | "date" | "stream" | "holiday" | "launch" | "party" | "gig" | "deadline";
/** The quiet ones the calendar's own holidays bring. */
export type Season = "snow" | "fireworks" | "hearts" | "shamrocks" | "spooks" | "easter";
export type DayFx = Fx | Season;

/** The eight tiles, in the order they stand: the letter each is kept as, and what it does in plain words. */
export const FX: { kind: Fx; letter: string; name: string; does: string }[] = [
  { kind: "birthday", letter: "b", name: "Birthday", does: "Confetti" },
  { kind: "date", letter: "d", name: "Date", does: "Hearts" },
  { kind: "stream", letter: "s", name: "Stream", does: "Live rings" },
  { kind: "holiday", letter: "h", name: "Holiday", does: "A plane" },
  { kind: "launch", letter: "l", name: "Launch", does: "Sparks" },
  { kind: "party", letter: "p", name: "Party", does: "A mirror ball" },
  { kind: "gig", letter: "g", name: "Gig", does: "Music notes" },
  { kind: "deadline", letter: "t", name: "Deadline", does: "A countdown ring" },
];
/** The letter for "no animation on this one". */
export const NO_FX = "n";
export const letterOf = (kind: Fx) => FX.find((f) => f.kind === kind)!.letter;
export const nameOf = (kind: Fx) => FX.find((f) => f.kind === kind)!.name;

// ---- lit by the words -----------------------------------------------------------

type Words = {
  /** What lights it, anywhere in the entry. */
  yes: RegExp[];
  /** Words too everyday for that ("live", "date", "out"): they light it when they are all the entry says, but for when it is (bare). */
  whole?: RegExp;
  /** Phrases that only look like it: taken out before the words are read. */
  not?: RegExp[];
  /** An emoji of it always lights it: nobody types one by accident. */
  emoji?: RegExp;
  /** An event, so getting ready for it or talking about it doesn't count ("Book flights", "Launch meeting"). */
  event?: boolean;
  /** Still true of a piece of work ("Reel due" is as due as anything). */
  ofWork?: boolean;
};

/** An entry that starts like this is a job to do before the event, not the event ("Book flights"; but a book launch is one, and so is a film festival). */
const JOB = /^(book(?! launch\b(?! \w+ing)| (is )?out (now|today|tomorrow)\b)|film(?! (premiere|release|launch|festival|night|club|screening|out|drop)s?\b)|record(?! (release|launch|store|shop|fair|drop)s?\b)|shoot|render|export|set up|fix|announce|promote|buy|order|pack|plan|pay|renew|cancel|check|confirm|sort|find|research|compare|look|request|ask|send|save|get|quote|price|search|design|draft|write|edit|print|post|invite|chase|prep|prepare|call|ring|email|text|message|review|finish|discuss|remind|return|collect|submit|update|upload|schedule|rehearse|practise|practice|make|invoice|pick)\b/;
/** ...and with one of these in it, it is talk about the event (but tickets that go on sale are news). */
const TALK = /\b(meetings?|calls?|catch ?ups?|invoices?|checklists?|prep|packing|planning|briefs?|briefing|budgets?|quotes?|debriefs?|recap|emails?|assets|copy|deck|notes|moodboard|refund|insurance|money|deposit|permission|tickets?(?! (are |now |go |goes |going )?(on sale|live|out|release|drops?)\b))\b/;
/** A thing to make about it, named straight after it: "Wedding film", "Party photos edit", "Launch reel". The work is no party. */
const WORK = /^ ((day|night|week|weekend) )?(edit(s|ing|ed)?|cuts?|render(s|ing)?|export(s|ing)?|shoot(s|ing)?|filming|footage|film|video(?! (calls?|chat)\b)s?|vids?|vlogs?|reels?|clips?|highlights|photos?|photograph\w*|videograph\w*|pics|posts?|content|carousels?|thumbnails?|scripts?|captions?|slides|flyers?|posters?|artwork|designs?|graphics?|banners?|proposals?|contracts?|lists?|ideas?|plans?|playlists?|intro|outro|overlays?|schedule|kit|gear|trailers?|teasers?|promos?|announcements?|campaigns?|strategy|reports?|set-?up|settings|emails?|newsletters?)\b/;

/*
 * Read in this order, and the first that fits wins, one to an entry: a
 * birthday trip is a birthday, a launch party a party. Words that are half
 * of everyday life ("live", "date", "due to", "release") only count alone or
 * in the company that makes them the event. The lines here are read as
 * `heard` leaves them: small letters, no apostrophes, "with" for "w/".
 */
const WORDS: [Fx, Words][] = [
  [
    "birthday",
    {
      yes: [/\b(birthdays?|bday|b-day)\b/g],
      // "Mum's 60th"
      whole: /\S s \d{1,3}(st|nd|rd|th)( (party|do|drinks|dinner|lunch|meal|bash))?$/,
      // the present and the cake are errands
      not: [
        /\b(birthday|bday|b-day) (cards?|presents?|prezz?ies?|pressies?|gifts?|wrapping|balloons|shopping|money|invit\w+|cake (order|pick ?up|collection|delivery|tasting)|discounts?|offers?|codes?)\b/g,
        /^(buy|order|get|wrap|send|make|bake|collect|pick up|design|write|draft|plan|organise|book|sort)\b.*\b(birthday|bday|b-day)\b/g,
      ],
      emoji: /🎂|🥳|🎈/u,
    },
  ],
  [
    "date",
    {
      yes: [
        /\bdate (night|nite|with)\b|^date at\b|^date ?[:,–-] (?!(tbc|tba|to be|and|or|of|for)\b|[\d?])/g,
        /\b(first|second|third|fourth|fifth|1st|2nd|3rd|4th|5th|hot|blind|double|dinner|lunch|brunch|breakfast|coffee|drinks|movie|cinema|pub|picnic) date\b/g,
        /\b(valentines?( s)?( day)?|wedding|honeymoon|marriage proposal|engaged|proposing (to|tonight|today|tomorrow))\b|\bromantic (dinner|meal|lunch|evening|night|walk|weekend|break|getaway|trip)\b/g,
        /\bengagement (party|do|drinks|dinner|lunch|meal|bash|ring)\b/g,
        /\b(our|my|your|his|her|their|parents|wedding|dating) anniversary\b|\banniversary (dinner|meal|lunch|brunch|drinks|date|trip|weekend|night|getaway|party)\b/g,
      ],
      // "Date 8pm"; "Anniversary", "10th anniversary", "Mum and Dad's anniversary" (a company's own is a post to write)
      whole: /^(date|(happy )?((\d{1,2}(st|nd|rd|th)?|first|silver|golden|ruby|pearl|diamond) )?(year )?anniversary|\S+ ((and|&|\+) \S+ (s )?|s )(anniversary|engagement))$/,
      // "an engagement report" is about numbers, "play date with Olly" isn't that kind of date
      not: [
        /\b(due|launch|release|start|end|court|moving|exam|completion|delivery|opening|closing|expiry|tour|play) dates?\b/g,
        /\b(set|fix|agree|confirm|pick|choose|find)( a| the)? date with\b/g,
        /\b(first|second|third|1st|2nd|3rd) date (for|of|in)\b/g,
        /\bengaged (with|in|audience|users|followers|community)\b/g,
        /\bwedding (dress|suit|outfit|shoes|rings?|cake|venue|fair|planner|invit\w+|invoice|gifts?|presents?|cards?|hair|make-?up|trial|flowers|website|menu|tasting|deposit|payment|meeting|call|quote|brief|enquiry|fitting|speech|insurance|client)\b/g,
        /\b(company|work|business|shop|studio|site|channel|brand|team|club) anniversary\b/g,
      ],
      emoji: /❤|♥|💕|💖|💗|💘|💞|💍|😍|🥰|💋|💑|🌹/u,
    },
  ],
  [
    "deadline",
    {
      yes: [
        /\b(deadline|due|expires?)\b|\b(closing date|last day (to|for)|last chance to|(applications?|entries|submissions?|voting) closes?|cut-?off|hand-?in (day|date)|submission day)\b/g,
        /^submit\b|^hand[ -]?in\b(?! hand\b)/g,
      ],
      // "due date" is as likely a baby's
      not: [
        /\bno deadline\b|\bdue (to|dates?|diligence|north|south|east|west|care|course|process|for a)\b/g,
        /\b(baby|babies|twins|grandchild|niece|nephew|sister|cousin|wife|girlfriend|daughter|friend|kittens?|pupp(y|ies)|lambs?|foal|period)( is| are)? due\b/g,
      ],
      emoji: /⏰|⏳|⌛/u,
      ofWork: true,
    },
  ],
  [
    "stream",
    {
      yes: [
        /\b(live ?-?stream(s|ing|ed)?|stream(s|ing)?|broadcast|(going|go|goes|were) live)\b|^on air\b|\bon air (at|tonight|today|with)\b/g,
        /\blive (q ?& ?a|q and a|broadcast|session|recording|podcast|ama|unboxing|readings?|premiere|show|chat|lesson|class|workshop|webinar|demo|tonight|today|tomorrow)\b|\blive (at|from) (\d|noon|midday|midnight)/g,
        // "Live on Pulse", "Decode live with chat", "Live: the big reveal"; not "live on my own", "live with it"
        /\blive on (?!(my|your|our|his|her|their|the|a|an|one|campus|site|land|benefits|less|nothing)\b)[a-z]|\blive on (the|our|my) (channel|page|show|podcast|radio)\b|\blive with (?!(my|his|her|their|it|that|this)\b)[a-z]|^live ?[:|–-] /g,
      ],
      // "Live 8pm", "8pm live", "Northlight live": alone, or a name's last word
      whole: /^(?!(where|how|who|what|when|why|do|does|did|is|are)\b)(\S+ ){0,4}live$/,
      not: [
        /\b(revenue|income|work|data|value|gulf|jet|mill|trout|mountain|waste|blood|down|up)[ -]?streams?\b|\bstreams? (walk|of|crossing|bank)\b|\bstreaming (service|subscription|bill|box|stick|app)\b|\bby the stream\b/g,
        // a website that goes live is a launch, a band that is seen live a gig
        /\b(site|website|shop|store|app|page|product|sale|collection|blog|newsletter|listing|tickets?|book|course|menu|album|merch|video)( is| are)?( now)?( going| go| goes)? live\b/g,
        /\b(going|go|goes) live (with|on) (the|our|my) (new )?(site|website|shop|store|app|page|product|sale|collection|blog|newsletter|listing|book|course|menu)\b/g,
        /\bbands?( s)? live\b|\b(see|seeing|saw) (?!you\b)(\S+ ){1,4}live\b/g,
        /\b(i|we|you|they|he|she|it|who|that|people|kids|animals|all|both|still|not|never|always|long|to|can|cant|could|would|should|must|will|dont|doesnt) live\b/g,
      ],
      emoji: /🔴|📡/u,
      event: true,
    },
  ],
  [
    "launch",
    {
      yes: [
        /\b((re-?)?launch(es|ing|ed)?|lift-?off|grand opening|premieres?|unveiling|out now|go-live|(going|go|goes) live)\b/g,
        /\b(site|website|shop|store|app|page|product|sale|collection|blog|newsletter|listing|tickets?|book|course|menu|album|merch|video)( is| are)?( now)?( going| go| goes)? live\b/g,
        /\b(release|publication|drop|opening) (day|night|week)\b|\b(album|single|ep|episode|book|film|game|video|track|song|ticket|new)( \d+)? release\b|\b(shop|store|gallery|exhibition|studio|cafe|restaurant|bar) opening\b/g,
        /\b(merch|product|new|album|single|ep|episode|video|track|song|podcast|trailer|collection|capsule|surprise)( \d+)? drops?\b(?! (off|out|in|by|round)\b)/g,
        /\b(tickets?|merch|album|single|book|collection|now|is|are|go|goes|going) on sale\b|\bpre-?orders? (are )?(opens?|starts?|live)\b/g,
      ],
      // "New video out", "Ep 5 out Friday"
      whole: /^on sale$|^((\S+ ){0,3}(album|single|ep|episode|video|track|song|trailer|collection|merch|podcast|newsletter)|(\S+ ){1,3}(book|film|game))( \d+)?( is)?( now)? out$/,
      not: [
        /\b(pre|post)-?launch\b|\blaunch (pad|list|dates?|venue|plans?|strategy|ideas?|video|post|party|do)\b|\bopening (hours|times)\b|\bon sale until\b/g,
        // the editing programme
        /\b(in|into|from|using|with|on) premiere\b|\bpremiere (pro|projects?|timeline|files?|crash\w*|course|tutorial|template)\b/g,
      ],
      emoji: /🚀/u,
      event: true,
    },
  ],
  [
    "gig",
    {
      yes: [
        /\b(gigs?|concerts?|festival|live music|live band|bands?( s)? live|open mic|sound ?check|jam session|recital|dj( set| night|ing)?|orchestra|symphony|opera|musicals?|on tour|tour (date|starts?|begins?|opens?)|support slot|band practice|band rehearsal|choir|carol service|carols)\b/g,
        /\b(see|seeing|saw) (?!you\b)(\S+ ){1,4}live\b|\blive at (the )?(\S+ ){0,3}(rooms?|hall|arena|dome|theatre|academy|stadium)\b/g,
      ],
      not: [/\bgig (economy|workers?|work)\b|\b\d+ ?gigs?\b|\bgigs? of\b|\b(film|book|literary|science|food|beer|comedy) festival\b|\bmusical (chairs|statues|instruments?)\b|\b(house|guided|school|walking|city|museum|factory|bus|boat) tour (starts?|begins?|opens?)\b/g],
      emoji: /🎸|🎤|🎶|🎵|🎼|🥁|🎷|🎺|🎻/u,
      event: true,
    },
  ],
  [
    "party",
    {
      yes: [
        /\b(part(y|ies)|rave|disco|club night|night out|nye|(games|quiz) night|(hen|stag) weekend|(hen|stag|works?|office|christmas|xmas|leaving) do|after ?part(y|ies)|bash(?! out)|shindig|soiree|(baby|bridal) shower|(summer|winter|christmas|masked|charity|school|college|spring|may|black tie) ball|prom|housewarming|fancy dress|karaoke|clubbing)\b/g,
        /\b(girl|boy|lad|ladie|hen|stag)s?( s)? (night|nite)\b/g,
      ],
      whole: /^(\S+ s )?(hen|stag)$/,
      not: [/\bthird[ -]part(y|ies)\b|\bparty (wall|leader|conference|political|bags?|food|list|supplies|line|invites?|invitations?|dress|outfit)\b|\b(political|search|working|interested|guilty|injured) part(y|ies)\b|\brave reviews?\b|\bwork do (list|the|my|not)\b/g],
      emoji: /🎉|🪩|💃|🕺|🎊|🍾|🥂/u,
      event: true,
    },
  ],
  [
    "holiday",
    {
      yes: [
        /\b(holidays?|hols|vacation|vacay)(?= (in|to|with|at|starts?|begins?|ends?|day|week|weekend|time|until|till|from|and|away|together|here|by|on|abroad|for (a|one|two|three|four|\d)|\d)\b|[^a-z0-9 ]|$| [^a-z0-9])/g,
        /\b(annual leave|staycation|city break|spa break|beach day|(weekend|week|night|nights) away|weekend in (?!(the|my|our|a|bed|store|work)\b)[a-z]+|getaway|road ?trip|day trip|trips?|safari|flights?|fly(ing)? (to|out|home|back|from)|cruise(?= (to|in|with|around|starts?|day|week)\b|$)|camping|glamping|airport)\b|^(away in|off to)\b/g,
      ],
      not: [
        /\bbank holidays?\b|\b(guilt|power|ego|acid|head)[ -]?trips?\b|\btrip (hop|hazard|switch|wire|photos|report|up|over)\b|\b(trip|off) to (the )?(dentist|doctors?|gp|vets?|shops?|supermarket|tip|dump|bank|post office|hospital|garage|opticians?|hairdressers?|barbers?|gym|work|bed|school|loo)\b|\bcamping (shop|gear)\b/g,
        // taking somebody to the airport is an errand
        /\bairport (run|pick ?ups?|drop ?offs?|transfer|taxi|parking)\b|\b(pick(ing)? ?up|collect(ing)?|drop(ping)?( off)?)\b.*\bairport\b|\bflights? (of stairs|cases?|deck|sim\w*|club|school)\b/g,
      ],
      emoji: /✈|🏖|🏝|🧳|⛱|🗺|🛫|🛬|⛺|🏕/u,
      event: true,
    },
  ],
];

/** The entry as the lists read it: small letters without accents, "Girls' night" as "girls night", "Mum's" as "mum s", "w/ Sam" as "with sam". */
const heard = (text: string) => plainText(text).replace(/'s\b/g, " s").replace(/'/g, "").replace(/\bw\/ ?|\bw (?=\S)/g, "with ");

const WHEN = "(?:(?:on|this|next|every) )?(?:mon|tues|wednes|thurs|fri|satur|sun)day(?: (?:morning|afternoon|evening|night))?|(?:mon|tues?|wed|thurs?|fri|sat|sun)|today|tonight|tomorrow|tmrw|now|later|soon|this (?:morning|afternoon|evening|week|weekend)|(?:(?:at|from|on) )?(?:\\d{1,2}(?:[:.]\\d\\d)?(?: ?[ap]m)?|noon|midday|midnight)(?: (?:uk|gmt|bst|utc|cet|est|pst))?";
const EDGES = /^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu;
const FIRST = new RegExp(`^(?:${WHEN})(?![\\p{L}\\p{N}])`, "u");
const LAST = new RegExp(`(^|[^\\p{L}\\p{N}])(?:${WHEN})$`, "u");
/** What is left of an entry without when it is: "date!!" and "live, friday 8pm" are "date" and "live". */
function bare(line: string): string {
  let left = line.replace(EDGES, "");
  for (;;) {
    const next = left.replace(FIRST, "").replace(LAST, "").replace(EDGES, "");
    if (next === left) return left;
    left = next;
  }
}

/** Whether these words light it: one of its own (unless what follows is a piece of work), or the whole of a short entry. */
const lit = (w: Words, read: string) =>
  w.yes.some((re) => [...read.matchAll(re)].some((m) => w.ofWork || !WORK.test(read.slice(m.index + m[0].length)))) || !!w.whole?.test(bare(read));

/** The animation an entry's own words light, if any. */
export function fxInWords(text: string): Fx | null {
  const said = heard(text);
  if (!said) return null;
  for (const [kind, w] of WORDS) if (w.emoji?.test(said)) return kind;
  for (const [kind, w] of WORDS) {
    const read = (w.not ?? []).reduce((line, re) => line.replace(re, " "), said);
    if (!lit(w, read)) continue;
    if (w.event && (JOB.test(said) || TALK.test(read))) continue;
    return kind;
  }
  return null;
}

/** What an entry shows: the one picked for it by hand (or none), else the one its words light. */
export function fxFor(text: string, mark: Mark | undefined): { kind: Fx | null; byHand: boolean } {
  if (mark?.fx === NO_FX) return { kind: null, byHand: true };
  const picked = FX.find((f) => f.letter === mark?.fx);
  return picked ? { kind: picked.kind, byHand: true } : { kind: fxInWords(text), byHand: false };
}

// ---- the calendar's own holidays --------------------------------------------------

const SEASONS: Record<string, Season> = {
  "New Year's Eve": "fireworks",
  "New Year's Day": "fireworks",
  "Bonfire Night": "fireworks",
  "Valentine's Day": "hearts",
  "St Patrick's Day": "shamrocks",
  "Easter Sunday": "easter",
  "Easter Monday": "easter",
  Halloween: "spooks",
  "Christmas Eve": "snow",
  "Christmas Day": "snow",
  "Boxing Day": "snow",
};
/** The quiet animation a holiday the calendar knows brings, by its name in ./holidays (a bank holiday moved to a Monday brings none). */
export const seasonOf = (name: string): Season | null => (Object.hasOwn(SEASONS, name) ? SEASONS[name] : null);
/** Their own colours, whatever the calendar's holidays are written in (found 25 Dec: a rose snowflake on Christmas Day, in Guy mode). */
export const SEASON_COLOUR: Record<Season, string> = {
  snow: "#eaf7ff",
  fireworks: "#d8ffb8",
  hearts: "#ff5c7a",
  shamrocks: "#58d68a",
  spooks: "#e9f6ee",
  easter: "#f3f7a4",
};
export const isSeason = (kind: DayFx): kind is Season => Object.hasOwn(SEASON_COLOUR, kind);
/** The colour an entry's animation is drawn in: a holiday's own, any other in its entry's. */
export const drawnIn = (i: { fx?: DayFx; colour: string }): string => (i.fx && isSeason(i.fx) ? SEASON_COLOUR[i.fx] : i.colour);

/** At most this many on one square, so it stays a day and not a firework. */
export const MOST_FX = 2;

/** What plays on one day: the member's own first, then the calendar's holiday, each kind once, two at most. */
export function fxOfDay<T extends { fx?: DayFx; faint?: boolean; done?: boolean }>(items: T[]): T[] {
  const out: T[] = [];
  const own = items.filter((i) => i.fx && !i.faint && !i.done);
  for (const i of [...own.filter((o) => !isSeason(o.fx!)), ...own.filter((o) => isSeason(o.fx!))]) {
    // hearts on Valentine's Day are the same hearts as a date's
    const same = (a: DayFx, b: DayFx) => a === b || (a === "date" && b === "hearts");
    if (out.length < MOST_FX && !out.some((o) => same(o.fx!, i.fx!))) out.push(i);
  }
  return out;
}
