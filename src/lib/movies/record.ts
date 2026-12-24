import { isBanned } from "../news/banned.ts";
import type { Kind, RecordLine } from "./types.ts";

/**
 * "On the record": what a film's own Wikipedia article says about the
 * military, an intelligence agency, a government, a brand deal, a cut for a
 * censor, or propaganda itself. Shown inside the case of any film nobody has
 * written segments for.
 *
 * Pure: it is given the article as plain text with its == headings == (what
 * lookup.ts asks Wikipedia for) and gives back whole sentences, best first,
 * in Wikipedia's words. Three steps:
 *
 *   1. Only the sections about how the film was made, released, received or
 *      read, and the introduction. Never the plot, the cast, the music or the
 *      awards, where a navy or a spy is part of the story.
 *   2. The paragraphs cut into sentences, minding "U.S.", "Lt. Col." and
 *      quotations with sentences of their own.
 *   3. Each sentence weighed by the rules below. A rule wants somebody
 *      powerful AND what they did to the film ("the Navy" with "script
 *      approval"), so a character in the army or an actor's years in the Navy
 *      count for nothing. A sentence under the bar is left out: an empty case
 *      is better than a noisy one.
 *
 * Imports end in .ts so that scripts/movies/check-lookup.ts can run this
 * file with node as it is.
 */

const MOST = 6;
const SHORTEST = 40;
const LONGEST = 320;
/** The bar: a sentence scoring less is not about any of this. */
const ENOUGH = 4;
/** Three times the longest film article there is (Jurassic Park, 105,000 letters); it keeps a strange page from holding the server up. */
const MAX_ARTICLE = 300_000;
const MAX_PARAGRAPH = 10_000;
const MAX_HEADING = 160;

/* ---------------------------------------------------------------- sections */

/** Never read, nor anything filed under them: the story itself, who is in it, the music, the prizes, the lists at the end, and other films and works. */
const NEVER =
  /^(?:(?:plot|synopsis|premise|summary|story(?:line)?|characters?|voices?|soundtrack|music(?:al)?|score|songs?|accolades|awards?|nominations|honou?rs|sequels?|prequels?|follow-ups?|spin-?offs?|remakes?|reboot|franchise|future|references|notes|footnotes|citations|sources|bibliography|discography)\b(?! (?:development|conference|conception))|(?:main |voice |other |principal |supporting )?cast\b(?!ing)|uncredited|cameos|(?:fictitious|historical|fictional) characters|track ?list|top ten|see also|works cited|print sources|further reading|external links|film segments|segments|(?:possible|potential|proposed|planned|cancell?ed|unmade|unrealized) (?:sequel|remake|spin)|(?:stage|radio|theat(?:er|re)|musical|television|tv|comic|other|animated|video game|derivative|subsequent)? ?adaptations?$|live-action|derivative works|related (?:media|works|films)|(?:in )?other media|television series|(?:video )?games?|comics?(?: books?)?|novels?$|noveli[sz]ation|books?$|references in the film|(?:in |use in )?popular culture|cultural references|literature)/i;

/** What is read, in the many ways articles name it. A heading under one of these is read too. */
const READ =
  /\b(?:production|develop\w*|writing|screenplay|script|conception|origins?|background|context|history|inspiration|purpose|concept|financ\w+|funding|budget\w*|casting|film(?:ing|making)|photography|shoot\w*|locations?|crew|direct\w+|cinematography|design\w*|equipment|aircraft|vehicles|technical|technology|effects|animation|editing|post-production|accuracy|inaccura\w+|historic\w*|authenticity|factual|fact|depiction|portrayal|representation|propaganda|military|navy|naval|army|marines?|pentagon|government\w*|cia|fbi|cold war|wartime|world war|communis\w*|conspirac\w*|mind control|operation|recruit\w*|patriot\w*|politic\w*|ideolog\w*|philosoph\w*|allegor\w*|satir\w*|symbolism|themes?|thematic|analys[ie]s|interpretations?|style|meaning|significance|thesis|message|commentary|release\w*|distribution|premiere|screenings?|theatrical|broadcast\w*|airing|television|home (?:media|video)|marketing|promotion\w*|publicity|advertising|campaign|merchandis\w*|product placement|tie-ins?|sponsor\w*|brand\w*|censor\w*|bann?(?:ed|ing|s)?|controvers\w*|criticism|rating|classification|cuts?|versions?|alternat\w*|deleted|ending|reception|respon[sc]es?|review\w*|reactions?|critic\w*|audience|box[- ]office|legacy|influence\w*|impact|effects? on|cultural|reassessment|re-?evaluation|retrospective|reputation|lawsuits?|legal|copyright|preservation|restoration|re-?release\w*|study|studies|aftermath)\b/i;

/** Sections about making, selling and explaining the film, where "the Navy provided two ships" and "this framing rehabilitated the image of soldiers" are about the film without saying so. */
const MAKING =
  /\b(?:themes?|thematic|interpretations?|patriotism|politic\w*|ideolog\w*|propaganda|commentary|analysis|production|develop\w*|writing|screenplay|script|conception|origins?|background|financ\w+|funding|budget\w*|casting|filming|photography|shoot\w*|locations?|equipment|aircraft|vehicles|effects|military|navy|army|pentagon|marketing|promotion\w*|merchandis\w*|product placement|tie-ins?|release\w*|censor\w*)\b/i;

/**
 * A long quotation, set apart on the page, arrives glued to the words around
 * it: "Crowther wrote:It is hard to tell … ridiculous.United States President
 * …". Taken out: on their own its sentences would read as Wikipedia's.
 */
const SET_APART = /(?<=\p{L}):(?=["“‘[(]?\p{L})[^]*?(?:(?<=\p{Ll}[.!?]["”]?)(?=\p{Lu}\p{Ll})|$)/gu;

type Paragraph = { section: string; making: boolean; text: string };

/** The article's readable paragraphs, each with the heading it sits under. */
function paragraphs(article: string): Paragraph[] {
  const out: Paragraph[] = [];
  let path: { level: number; name: string }[] = [];
  let read = true;
  let making = false;
  let led = false;
  for (const line of article.slice(0, MAX_ARTICLE).split("\n")) {
    const h = line.length < MAX_HEADING ? /^(={1,6})([^=].*)\1$/.exec(line.trim()) : null;
    if (h) {
      const level = h[1].length;
      path = [...path.filter((x) => x.level < level), { level, name: h[2].trim() }];
      read = !path.some((x) => NEVER.test(x.name)) && path.some((x) => READ.test(x.name));
      making = path.some((x) => MAKING.test(x.name));
      led = false;
      continue;
    }
    if (!read) continue;
    const text = line
      // marks nobody sees, and the ones that turn the text after them round
      .replace(/[\u00ad\u200b-\u200f\u202a-\u202e\u2060-\u2069\ufeff]/g, "")
      .replace(/\[(?:citation needed|clarification needed|\d+)\]/gi, "")
      .replace(/\s+/g, " ")
      .trim();
    if (!text || text.length > MAX_PARAGRAPH) continue;
    // the same long quotation when it comes as a paragraph of its own, after a line ending "Goebbels wrote:"
    const quotation = led;
    led = text.endsWith(":");
    if (quotation) continue;
    const section = path.at(-1)?.name ?? "Introduction";
    for (const part of text.replace(SET_APART, "\n").split("\n")) if (part.trim()) out.push({ section, making, text: part.trim() });
  }
  return out;
}

/* --------------------------------------------------------------- sentences */

/** Short forms that never end a sentence: a title before a name, a month, "vs." */
const NEVER_ENDS =
  /(?:^|[\s("'“‘[/–—-])(?:Mr|Mrs|Ms|Messrs|Dr|Prof|Rev|Fr|Hon|Gen|Lt|Col|Maj|Capt|Cmdr|Cdr|Adm|Sgt|Cpl|Pvt|Pfc|Brig|Gov|Sen|Rep|Pres|Supt|Insp|Det|St|Mt|Ft|Msgr|Amb|vs|v|cf|ca|c|approx|al|Vols?|Pt|Ch|Figs?|Dept|Univ|Ave|Blvd|Rd|Jan|Feb|Mar|Apr|Jun|Jul|Aug|Sept?|Oct|Nov|Dec|e\.g|i\.e|viz)\.$/u;
/** Short forms that may or may not: "U.S.", "Inc.", "Jr.", an initial. What comes next decides. */
const MAY_END = /(?:(?:^|[\s("'“‘[/–—-])(?:Inc|Jr|Sr|Co|Corp|Ltd|Bros|etc|Esq|[Nn]os?)|(?:\p{L}\.)+\p{L}|(?:^|[\s("'“‘[.–—-])\p{Lu})\.$/u;
/** An "I." that is a number, not an initial. */
const WAR_ONE = /\bWorld War I\.$/;
/** How sentences begin, and names hardly ever do. */
const STARTS =
  /^["'“‘([]*(?:The|An?|It|Its|In|On|At|By|For|From|To|With|Of|He|She|They|We|You|I|His|Her|Their|This|That|These|Those|There|When|While|After|Before|During|Since|Because|As|If|Although|Though|However|But|And|Or|So|Yet|Both|Some|Many|Most|Several|Other|Another|One|Two|Three|All|Also|According|Despite|Until|Upon|Under|Initially|Originally|Eventually|Later|Additionally|Furthermore|Moreover|Meanwhile|Instead|Following|What|Who|Where|Why|How|Critics?|Filming|Production|Principal|Even|Only|Not|No|Now|Then|Once|Each|Every|Among|Between|Early|Due|Prior|Such|Similarly|Unlike|Like)\b/u;
/** Names with an exclamation or question mark in them. */
const LOUD = /(?:^|["'“‘\s])(?:Yahoo|E|Jeopardy|Tora|Oklahoma|Mia|Ho|Help|Attacks|Caesar|Airplane|Moulin Rouge|Virginia Woolf)[!?]$/u;

/** How far back a sentence's end is looked at: longer than any short form or name above. */
const TAIL = 40;

/**
 * A paragraph's sentences, whole: never cut inside a quotation or a bracket.
 * Goes over the text once, whatever is in it, because anybody can edit an
 * article and this runs on our server.
 */
export function sentences(paragraph: string): string[] {
  // an article sometimes loses the space after a full stop where a note was: "process.Taylor noted"
  const p = paragraph.replace(/(\p{Ll}\p{Ll}[.!?]["”]?)(\p{Lu}\p{Ll})/gu, "$1 $2");
  const closed = closedUpTo(p);
  const out: string[] = [];
  let start = 0;
  for (const m of p.matchAll(/(?<![.!?…])[.!?…]{1,5}["'”’»)\]]{0,4}(?=\s)/gu)) {
    const end = m.index + m[0].length;
    const next = p.slice(end, end + 40).trimStart();
    if (!/^["'“‘([«]*[\p{Lu}\p{N}]/u.test(next)) continue;
    const bare = p.slice(Math.max(start, end - TAIL), end).replace(/["'”’»)\]]+$/u, "");
    if (NEVER_ENDS.test(bare) || LOUD.test(bare)) continue;
    if (/(?:^|\s)[Nn]os?\.$/u.test(bare) && /^\d/.test(next)) continue;
    if ((MAY_END.test(bare) || /(?:\.\.|…)$/.test(bare)) && !WAR_ONE.test(bare) && !STARTS.test(next)) continue;
    if (!closed(end)) continue;
    out.push(p.slice(start, end).trim());
    start = end;
  }
  const rest = p.slice(start).trim();
  if (rest) out.push(rest);
  return out;
}

/** Whether every quotation and bracket the text opens is closed by a place in it; asked from left to right. The marks are counted together, for the articles that open with " and close with ”. */
function closedUpTo(s: string): (end: number) => boolean {
  let at = 0;
  let quotes = 0;
  let round = 0;
  let square = 0;
  return (end) => {
    for (; at < end; at++) {
      const c = s[at];
      if (c === '"' || c === "“" || c === "”") quotes++;
      else if (c === "(") round++;
      else if (c === ")") round--;
      else if (c === "[") square++;
      else if (c === "]") square--;
    }
    return quotes % 2 === 0 && round === 0 && square === 0;
  };
}
const closed = (s: string) => closedUpTo(s)(s.length);

/** A sentence somebody can read on its own. */
function whole(s: string): boolean {
  if (s.length < SHORTEST || s.length > LONGEST) return false;
  if (!/^["'“‘([]*[\p{Lu}\p{N}]/u.test(s) || !/[.!?]["'”’)\]]*$/u.test(s) || !closed(s)) return false;
  // "we" and "I" outside quotation marks: somebody's words with their name lost
  const own = s.replace(/"[^"]*"|“[^”]*”/g, " ");
  return !/^\s*We(?:['’]\p{Ll}+)? \p{Ll}/u.test(own) && !/\b(?:I|I'm|I've|I'd|we|we're|we've|my|our|me)\b/.test(own.replace(/\bWorld War I\b|\b(?:Part|Act|Episode|Volume|War) I\b/g, ""));
}

/** Nothing but somebody's words, and not whose. */
const ONLY_QUOTED = /^(?:"[^"]*"|“[^”]*”)[.!?]?$/u;

/* ------------------------------------------------------- who, what, whose */

const NATION = String.raw`(?:U\.?\s?S\.?(?:\s?A\.?)?|United States|America(?:n|'s)?|British|Britain's|UK|Canadian|Australian|Soviet|Russian|Chinese|French|German|Israeli|Indian|Japanese|Korean|South Korean|Filipino|Philippine|Turkish|Royal)`;
/** The armed forces, as a body that can say yes or no. "Military" alone needs a "the" and must not describe something else ("military hardware", "a military thriller"). */
const FORCES = String.raw`(?:Department of (?:Defense|War|the (?:Army|Navy|Air Force))|(?:Defense|War|Navy) Department|(?:the|The) Pentagon|Pentagon(?:'s|’s)?|\bDoD\b|Ministry of Defen[cs]e|\bMoD\b|Admiralty|War Office|Navy|Army(?: Air (?:Forces?|Corps)| Signal Corps)?|Air Force(?! One)|Royal Air Force|\bRAF\b|\bUSAAF\b|\bUSAF\b|Marine Corps|(?:U\.?S\.?|United States|Royal|the|The) Marines|Coast Guard|National Guard|Space Force|Signal Corps|Special Operations Command|\bNATO\b|\bNORAD\b|Strategic Air Command|People's Liberation Army|(?:[Aa]rmed|[Aa]rmy) [Ff]orces|armed services|(?:[Tt]he|${NATION}|by|of|from|with) (?:${NATION} )?military(?! (?:advis|consult|histor|industr|dictator|academ|school|uniform|service|police|strateg|vehicle|scien|coup|junta|man\b|men\b|father|famil|career|background|base|style|gear|theme|setting|genre|general|commander|leader|officer|museum|cemeter|hospital|band|court|tribunal|hardware|equipment|aircraft|helicopter|jets?\b|fatigues|costume|tactic|action|operation|expert|adventure|thriller|drama|film|comed|hero|intervention|conflict|campaign)))`;
/** Spy agencies and the secret police. */
const AGENCY = String.raw`(?:\bC\.?I\.?A\b\.?|Central Intelligence Agency|\bF\.?B\.?I\b\.?|Federal Bureau of Investigation|\bNSA\b|National Security Agency|\bMI-?[56]\b|Secret Intelligence Service|\bKGB\b|\bFSB\b|\bMossad\b|\bStasi\b|\bOSS\b|Office of Strategic Services|Office of Policy Coordination|Secret Service|J\. Edgar Hoover|Hoover(?! Dam| Institution)|Department of Homeland Security|intelligence (?:agenc(?:y|ies)|services?|community))`;
/** Governments and their offices. */
const STATE = String.raw`(?:Office of War Information|\bOWI\b|(?:Bureau|Office) of Motion Pictures|State Department|Department of State|Justice Department|Department of Justice|Treasury(?: Department)?|Ministry of (?:Information|Culture|Propaganda|Foreign Affairs|Truth)|Foreign Office|Foreign Ministry|Home Office|Culture Ministry|White House|Congress\b|Senate\b|House Un-American Activities Committee|\bHUAC\b|Civil Defen[cs]e Administration|Office of Civil(?:ian)? Defen[cs]e|civil defen[cs]e|\bNASA\b|Atomic Energy Commission|Information Agency|\bUSIA\b|Inter-American Affairs|Federal Bureau of Narcotics|Drug Enforcement Administration|Office of National Drug Control Policy|Public Health Service|Kremlin|Politburo|Communist Party|(?:Publicity|Propaganda) Department|Public Security Bureau|administration officials?|[Gg]overnments?(?:'s|’s)?|\b[Ss]tate-(?:run|owned|sponsored|funded))`;
/** Heads of state and their ministers, by name. */
const LEADER = String.raw`(?:Winston Churchill|Churchill|Joseph Stalin|Stalin|Adolf Hitler|Hitler|Goebbels|Mussolini|Khrushchev|Brezhnev|Gorbachev|Putin|Kim Jong[- ]?[Uu]n|Kim Jong[- ]?[Ii]l|Prime Minister|(?:President|Ronald|Richard|John F\.|Bill|George (?:H\. )?W\.|Barack|Donald|Jimmy|Lyndon|Franklin D(?:\.|elano))(?: [A-Z][\w.]*){0,3} (?:Reagan|Kennedy|Nixon|Roosevelt|Clinton|Bush|Carter|Obama|Trump|Biden|Wilson|Truman|Eisenhower|Johnson))`;

/** What the powerful do for a film, or to it. */
const DID = String.raw`(?:co-?operat\w+|collaborat\w+|assist(?:ed|ance|ing)|support(?:ed|ing)?|help(?:ed|ing)?|back(?:ed|ing)|endors\w+|approv\w+|permission|permit(?:ted|ting)|allow(?:ed|ing)?|not (?:permit|allow|agree|help|assist|support|approve)|refus\w+|declin\w+|den(?:ied|y|ying) (?:\w+ ){0,3}(?:permission|access|requests?|approval|film\w*|movie|production|use|support|assistance|co-?operation)|withdr[ae]w\w*|withheld|reject\w+|turned down|object(?:ed|ions?|ing)|request\w*|demand(?:ed|s|ing)?|insist\w*|prevent(?:ed|ing)|block(?:ed|ing)|barr(?:ed|ing)|forbade|forbidden|suppress\w*|halted|provid(?:ed|ing)|suppl(?:ied|ying)|lent|loan(?:ed)?|available|offer(?:ed|ing)?|fund(?:ed|ing|s)|financ(?:ed|ing)|commission(?:ed|ing)|sponsor(?:ed|ing|ship)|vet(?:ted|ting)|review(?:ed|ing) (?:the|by)|consult(?:ed|ing|ation)|advis(?:ed|ing)|signed off|pressur\w+|persuad\w+|influen(?:ced?|cing|tial) (?:over|on|the|in)|thank(?:s|ed|ing)|consent|blessing|access|concerns?|unhappy|displeased|protest(?:ed|ing) (?:against|to|about|that|the|its)|complain(?:ed|ing|ts?)|auspices|supervis(?:ed|ion)|urged|instructed|ordered|dictated|paid|charged|reimburs\w+)`;
/** The film itself, or a part of it. */
const FILM = String.raw`(?:films?|movies?|pictures?|documentar(?:y|ies)|cartoons?|productions?|producers?|film-?makers?|filming|filmed|directors?|scripts?|screenplay|scenes?|sequences?|shoot(?:ing)?|shots?|studios?|crew|footage|cameras?|cinema\w*|theat(?:er|re)s?|plot points?|Hollywood|Disney|Warner Bros\.?|Paramount)`;
/** Taking something out of it, or making it milder. */
const CUT = String.raw`(?:alter(?:ed|ing|ations?)|remov(?:e[ds]?|al|ing)|cut|cuts|cutting|delet(?:e[ds]?|ions?|ing)|toned? down|re-?shot|re-?cut|re-?edit\w*|edited|excis\w+|trim(?:med|ming)|shorten\w*|soften\w*)`;
/** Making it something else than it was going to be. */
const CHANGED = String.raw`(?:${CUT}|chang(?:e[ds]?|ing)|re-?wr(?:ote|it\w+)|revis(?:ed|ions?|ing)|drop(?:ped|ping)|replac(?:ed|ing)|censor\w*|final cut|script approval)`;
/** Parts of a film that get changed. */
const PART = String.raw`(?:scripts?|screenplay|scenes?|ending|dialogue|lines?|characters?|love interest|villains?|antagonists?|invaders|enem(?:y|ies)|flags?|maps?|story)`;
/** A part of the film, changed. */
const PART_CHANGED = String.raw`${PART}[^]{0,60}\b${CHANGED}|${CHANGED}\b[^]{0,60}\b${PART}`;

const COUNTRY = String.raw`(?:China|Russia|India|Iran|Iraq|Malaysia|Indonesia|Vietnam|the Philippines|Philippines|Pakistan|Egypt|Lebanon|Kuwait|Saudi Arabia|the United Arab Emirates|Qatar|Turkey|Israel|Germany|West Germany|East Germany|Nazi Germany|Italy|Spain|France|Ireland|Britain|Great Britain|the United Kingdom|the UK|Norway|Sweden|Finland|Denmark|the Netherlands|Poland|Hungary|the Soviet Union|the USSR|Japan|South Korea|North Korea|Thailand|Burma|Myanmar|Singapore|Hong Kong|Taiwan|Australia|New Zealand|Canada|Brazil|Argentina|Chile|Cuba|Mexico|South Africa|Nigeria|Kenya|Algeria|Tunisia|Ukraine|Belarus|Kazakhstan|Azerbaijan|(?:several|many|some|a number of|two|three|four|five|six|\d+) (?:\w+ )?(?:countries|states|cities|towns|provinces))`;
/** Whoever is on the other side. */
const FOE = String.raw`(?:Soviets?|Soviet Union|Russians?|Russia|communists?|Communists?|Chinese|China|North Korea(?:ns?)?|Japanese|Germans?|Nazis?|Arabs?|Muslims?|Iranians?|Iraqis?|Koreans?|Somalis?|Afghans?|Vietnamese|Cubans?|Mexicans?)`;
/** What films that show the trick make fun of. */
const POWER = String.raw`(?:corporat(?:e|ions?)|business culture|(?:mass|news|American) media|advertis\w+|capitalis\w+|militar\w+|fascis\w+|totalitarian\w*|authoritarian\w*|Reagan(?:'s|-era|omics)?|imperialis\w+|surveillance)`;
/** What a head of state does about a film. */
const LED = String.raw`(?:ordered|asked|urged|instructed|commission\w+|approv\w+|object\w+|oppos(?:ed|ing|ition)|banned|praised|admir\w+|watched|watching|screened|showed|impressed|disapprov\w+|request\w+|encourag\w+|tried to (?:stop|halt|ban|prevent|have)|diary)`;
/** Names on things for sale, the ones films are paid to show or to share a poster with. */
const BRAND = String.raw`\b(?:Coca-Cola|Coke|Pepsi(?:Co)?|Dr Pepper|Mountain Dew|7[- ]?Up|McDonald(?:'s|’s)|Burger King|KFC|Taco Bell|Pizza Hut|Domino(?:'s|’s)|Subway|Wendy(?:'s|’s)|Hardee(?:'s|’s)|Carl(?:'s|’s) Jr|Dunkin(?:'|’)?|Baskin-Robbins|Starbucks|Hershey(?:'s|’s)?|Kellogg(?:'s|’s)?|General Mills|Frito-Lay|Doritos|Cheetos|Nestl[eé]|M&M(?:'s|’s)|Marlboro|Philip Morris|Lucky Strike|Budweiser|Heineken|Miller Lite|Coors|Smirnoff|Nike|Adidas|Reebok|Converse|General Motors|Chevrolet|Cadillac|Ford Motor|BMW|Audi|Mercedes-Benz|Aston Martin|Toyota|Nissan|Lexus|Hyundai|Volkswagen|Dodge|Omega|Rolex|Ray-Ban|Nokia|Motorola|Samsung|Sony Ericsson|Verizon|AT&T|T-Mobile|FedEx|Wal-?[Mm]art|Kmart|Airbnb|American Express|MasterCard|Visa Inc|Yahoo!?)`;
/** The film kept off screens: "was banned", "banned the film", "a ban". Not theatres banning people. */
const BANNED = String.raw`(?:\b(?:was|were|been|be|being|is|are|remain(?:s|ed)?|got) (?:\w+ly |(?:censored|cut|edited|restricted) (?:or|and) )?(?:banned|prohibited|outlawed|forbidden)\b|\b(?:ban(?:ned|ning)|prohibit(?:ed|ing)|outlaw(?:ed|ing)) (?:the |its |this |all )?(?:film|movie|picture|cartoon|release|screenings?|exhibition|showing|sale|distribution|production)|(?:'s|’s|\b(?:a|the|of|total|outright)) ban\b(?! on (?:smoking|alcohol))|\brefused (?:it |the film )?(?:a |an )?(?:classification|certificate|release)\b)`;

/* ------------------------------------------------------------------- rules */

type Rule = { /** null: whose() works it out from the rest of the sentence. */ kind: Kind | null; points: number; test: RegExp; /** true: only where the sentence, or its section, is about the film. "said": only where the sentence itself says so. */ film?: true | "said" };
const re = (s: string) => new RegExp(s, "u");
/** Two things close together in the sentence, either way round. */
const near = (a: string, b: string, gap = 90) => re(`(?:${a})[^]{0,${gap}}?\\b(?:${b})\\b|\\b(?:${b})\\b[^]{0,${gap}}?(?:${a})`);
/** Somebody powerful with a hand in the film: "the Navy lent …", "with help from the Navy", "paid the Navy". Not just any two in one sentence: "he insisted that the Navy never had such a ship" is no hand in it. */
const hand = (who: string) =>
  re(
    String.raw`(?:${who})[^]{0,90}?\b${DID}\b|\b${DID}\b[^]{0,90}?\b(?:by|of|from|with|to|for|in|at|through|between|and|or|anger|offend|please) (?:[\w.'’-]+ ){0,4}?(?:${who})|\b(?:paid|thank\w*|consult\w*|contact\w*|ask\w*|persuad\w*|convinc\w*|assist\w*|help\w*|pressur\w*) (?:[\w.'’-]+ ){0,3}?(?:${who})`,
  );

const PROPAGANDA = /\bpropagand\w+/i;

/** Points: 6 the film changed or used as a recruiting tool, 5 somebody powerful had a hand in it, 4 a weaker sign that still stands alone, 3 only together with another. */
const RULES: Rule[] = [
  /* the military */
  { kind: "Military", points: 6, film: true, test: near(FORCES, PART_CHANGED) },
  { kind: "Military", points: 6, film: true, test: near(String.raw`(?:${FORCES}|SEALs|naval|aviators?|soldiers|military)`, String.raw`(?:recruit(?:ing|ment) ?(?:video|film|tool|aid|posters?|booths?|ads?|commercials?|offices?|drive|campaign|numbers|efforts?|levels?)?|enlist(?:ments?|ing)|(?:helped|to) recruit|sign(?:ed|ing) up)`, 120) },
  { kind: "Military", points: 5, film: true, test: hand(FORCES) },
  { kind: "Government", points: 5, film: true, test: /\b(?:used?|using|shown?|showed|screen(?:ed|ing|s)?) (?:the film|the movie|it) (?:\w+ ){0,3}?(?:to recruit|(?:as|for|in) (?:a )?(?:recruit\w+|propaganda|indoctrination|training)|to (?:indoctrinate|train))\b/ },
  { kind: "Military", points: 4.5, film: true, test: near(FORCES, String.raw`involve\w*[^]{0,30}\b(?:in|with)\b[^]{0,30}\b(?:films?|movies?|production|making|script|screenplay|project|shoot)`) },
  { kind: "Military", points: 4.5, film: true, test: re(String.raw`\b(?:soldiers|sailors|[Mm]arines|SEALs|troops|airmen|pilots|service(?:men|members)|(?:Army|Navy|military|Marine|service) (?:personnel|members))\b[^]{0,90}\b(?:as|serve as|serving as|used as|were) extras\b|\b(?:casting call for|extras (?:were|included|that were|who were))\b[^]{0,60}\b(?:soldiers|sailors|[Mm]arines|SEALs|troops|service(?:men|members)|Army|Navy|Marine)\b|\b(?:active[- ]duty|actual|real(?:-life)?|serving)\b[^]{0,30}\b(?:soldiers|sailors|[Mm]arines|SEALs|pilots|service(?:men|members)|destroyers|warships|aircraft carriers?)\b[^]{0,90}\b(?:in the (?:film|movie)|were used|are used|appear\w*|starr\w*|portray\w*|flew)\b|\b(?:stars?|starring|featur\w+|using|used)\b[^]{0,30}\b(?:active[- ]duty|actual|real(?:-life)?|serving)\b[^]{0,30}\b(?:soldiers|sailors|[Mm]arines|SEALs|pilots|service(?:men|members)|destroyers|warships)\b`) },
  { kind: "Military", points: 4, film: true, test: near(String.raw`\b(?:actors?|cast|stars?)\b`, String.raw`(?:train\w*|boot camp|course|orientation)[^]{0,60}\b(?:Fort [A-Z]\w+|Camp [A-Z]\w+|Army|Navy|Marines?|SEALs|Rangers?|soldiers|military|naval)`) },
  { kind: "Military", points: 4, film: "said", test: /\b[Mm]ilitary(?:'s|’s)? image\b|\bpro-(?:military|war)\b|\bmilitarism\b|\bmilitaristic (?:film|movie|tone|message|themes?|values|propaganda|overtones|fantasy)\b|\bglorif\w+ (?:of )?(?:war|the military|militar\w+)|\bmilitary[- ]entertainment complex\b/ },
  { kind: "Military", points: 5, film: true, test: /\b(?:rehabilitat|restor|improv|polish|burnish|boost)\w* (?:the )?(?:public )?(?:image|reputation|standing) of (?:the )?(?:U\.?S\.? |American |British )?(?:soldiers?|troops|military|army|navy|air force|marines|armed forces|veterans)\b/i },
  { kind: "Military", points: 4.5, film: "said", test: near(String.raw`\b(?:simplified|simplistic|one-sided|sanitized|distort(?:s|ed|ion|ions|ing)|whitewash\w*|revisionis[mt]\w*|bigotry|black[- ]and[- ]white (?:portrayal|view|depiction|picture|morality|terms))\b`, String.raw`(?:war|military|soldiers|Vietnam)`, 110) },
  { kind: "Military", points: 4, film: true, test: near(String.raw`\b[Pp]atriotism\b`, String.raw`(?:soldiers?|veterans|troops|military|war|World War II|army)`, 120) },
  { kind: "Military", points: 4.5, film: true, test: re(String.raw`\b(?:[Oo]peration|mission)\b[^]{0,90}\b(?:named|codenamed|code-named|dubbed)\b|\b(?:award(?:ed)?|medal|honorary)\b[^]{0,90}\b(?:by|from) (?:the )?(?:${NATION} )?(?:${FORCES})`) },
  { kind: "Military", points: 3, film: true, test: re(String.raw`\b(?:film(?:ed|ing)|shot|shoot(?:ing)?|scenes?|sequences?|footage|photography)\b[^]{0,90}\b(?:aboard|on board|on|at)\b[^]{0,70}\b(?:USS|HMS|USNS|aircraft carrier|[Nn]aval (?:[Aa]ir )?(?:[Ss]tation|[Bb]ase)|Air Force Base|Army (?:base|Airfield)|Marine Corps (?:Base|Air Station)|(?:military|naval|army|air) base|Fort [A-Z]\w+|Camp [A-Z]\w+)`) },
  /* spy agencies */
  { kind: "Spy agency", points: 6, film: true, test: near(AGENCY, String.raw`(?:${PART}|film|plot)[^]{0,60}\b${CHANGED}|${CHANGED}\b[^]{0,60}\b(?:${PART}|film|plot)`) },
  { kind: "Spy agency", points: 5.5, film: true, test: hand(AGENCY) },
  { kind: "Spy agency", points: 5, film: true, test: re(String.raw`\b(?:based on|inspired by|from)\b[^]{0,60}\b(?:articles?|books?|story|series)\b[^]{0,30}\bby (?:former )?(?:FBI [Dd]irector )?(?:J\. Edgar )?Hoover`) },
  { kind: "Spy agency", points: 4.5, film: true, test: near(AGENCY, String.raw`(?:glorif\w*|whitewash\w*|flatter\w*|favou?rabl\w*|heroic\w*|publicity|public relations|involve\w* (?:in|with) (?:the |this |its )?(?:film|movie|making|production|project|script)|(?:watched|reviewed|seen) by)`, 60) },
  { kind: "Spy agency", points: 4.5, film: true, test: re(String.raw`\b(?:filmed|shot|shooting)\b[^]{0,80}\b(?:at|in|inside|outside) (?:the )?(?:${AGENCY})(?:'s|’s)? (?:\w+ )?(?:headquarters|laborator\w+|building)|\b(?:actual|real) (?:${AGENCY}) (?:headquarters|building)`) },
  /* governments */
  { kind: "Government", points: 5, film: true, test: hand(STATE) },
  { kind: "Government", points: 4.5, film: true, test: re(String.raw`${STATE} (?:involvement|interference|oversight|backing|money|funding|influence)\b`) },
  { kind: "Government", points: 5, film: "said", test: re(String.raw`${LEADER}\b[^]{0,100}?\b${LED}\b|\b${LED}\b[^]{0,60}?\b(?:by|for|to|from|of)(?: \w+){0,3} ${LEADER}\b`) },
  { kind: "Government", points: 4.5, film: true, test: re(String.raw`\b(?:[Ff]ilm(?:'s|’s)?|[Mm]ovie|[Ii]t|[Cc]artoon|[Dd]ocumentary|premiered the film)\b[^]{0,60}\b(?:premiere\w*|screen(?:ed|ing|ings)|showing|shown|attended|hosted|at|aboard)\b[^]{0,90}\b(?:by|for|to|at|aboard|on|in|inside|in front of|with)\b[^]{0,40}\b(?:Secretary of (?:Defense|State|War)|Vice President|Defen[cs]e (?:Secretary|Minister)|Joint Chiefs|[Mm]embers? of (?:Congress|Parliament)|Pentagon|White House|Camp David|Congress|Kremlin|troops|servicemen|aircraft carrier)\b`) },
  { kind: "Government", points: 4.5, film: true, test: near(String.raw`(?:${LEADER}|\b(?:Reagan|Nixon|Thatcher|Bush|Trump|Putin|Hitler|Stalin)\b)`, String.raw`(?:stand-in|allegor\w*|metaphors?|analog(?:ue|y)?|symboli[sz]\w*|(?:based|modell?ed) (?:on|after)|parallels?|caricatures?)`, 80) },
  { kind: "Government", points: 4, film: "said", test: /\b[Ww]ar on [Tt]error(?:ism)?\b|\bPatriot Act\b/ },
  /* propaganda, said outright: that the film is it, and any other word on it */
  { kind: null, points: 5.75, film: "said", test: /\b(?:as|is|was|were|a|an|unofficial|shameless|blatant|considered|label(?:l?ed)|dubbed)\b(?:(?!\b(?:others?|number|many|several|previous|similar)\b)[^,.;:"“]){0,40}\bpropagand(?:a|istic)\b(?! (?:minister|ministry|department|films of|efforts|footage))/i },
  { kind: null, points: 5, film: "said", test: PROPAGANDA },
  { kind: "Government", points: 4.5, film: "said", test: /\bwar effort\b|\bwar bonds?\b|\bhome front\b|\b(?:public|civilian|national|troop) morale\b|\bmorale[- ]boost\w*|\bboost\w* morale\b|\bhearts and minds of\b|\b(?:sway|shift|shape|influenc|mould|mold)\w*\b[^]{0,30}\bpublic opinion\b|\bpublic opinion\b[^]{0,30}\b(?:sway|shift|shape|influenc|chang)\w*|\bstir\w* patriotism\b/i },
  /* brands */
  { kind: "Advert", points: 5.5, test: /\b(?:product|brand) (?:placements?|integration)\b|\bplacement deals?\b/i },
  { kind: "Advert", points: 5, test: /\b(?:feature-length|extended|long|glorified|two-hour|shameless|blatant|giant|big|thinly[- ]veiled) (?:[\w-]+ ){0,2}(?:commercials?|advert\w*|infomercials?|ads?)\b(?! (?:campaign|breaks?))/i },
  { kind: "Advert", points: 4.5, test: re(String.raw`(?:[$£€]\s?\d|\bpaid\b|\bfee\b)[^]{0,90}\b(?:to (?:feature|appear|be featured|include|use|show|have)|in (?:exchange|return) for)\b[^]{0,90}\b(?:products?|brand|car|cars|beer|logo|vehicles?|watch|watches|phones?|drink|store|company)\b`) },
  { kind: "Advert", points: 5, test: /\bpaid\b[^]{0,60}\bfor (?:their|its) [^]{0,60}\bto (?:appear|be (?:featured|shown|seen|used))\b/ },
  { kind: "Advert", points: 4.5, test: /\b(?:sponsored|industrial|promotional|corporate|advertising) (?:(?:animated|short|documentary|educational) ){0,2}(?:films?|shorts?|cartoons?)\b/i },
  { kind: "Advert", points: 4, test: /\b(?:promotional|marketing|merchandising|sponsorship|endorsement|branding) (?:partners?|partnerships?|deals?|agreements?|tie-?(?:ins?|ups?))\b|\bcross-promot\w+ (?:with|the film|the movie|deals?|partners?|campaigns?)\b|\bco-?brand\w*|\b(?:commercial|advertising|product|brand|corporate|fast[- ]food|restaurant|toy) tie-?ins?\b|\btie-in (?:commercials?|promotions?|products?|campaigns?|deals?)\b|\b(?:partnered|collaborated|teamed(?: up)?|joined forces) with\b[^]{0,80}\b(?:promot\w+|(?:marketing|advertising|promotional|global|ad) campaign|tie-?ins?|commercials?)/i },
  { kind: "Advert", points: 4, film: true, test: near(BRAND, String.raw`(?:promot(?:ion|ions|ional|ed|ing)|(?:ad|advertising|marketing) campaign|sponsor\w*|partner\w*|tie-?ins?|deals?)`, 100) },
  { kind: "Advert", points: 4, test: /\bsales of (?!(?:the )?(?:novel|book|album|soundtrack|single|comics?|tickets?|DVD|Blu))[^]{0,60}\b(?:rose|risen|increas\w+|jump\w+|soar\w+|tripl\w+|doubl\w+|surg\w+|boost\w*|climb\w+|went up)\b/i },
  /* cuts and bans */
  { kind: "Cut or changed", points: 5, test: re(String.raw`${BANNED}[^]{0,120}\b(?:in|by|from|on|across)\b[^]{0,60}\b${COUNTRY}|\b${COUNTRY}(?:'s|’s)?\b[^]{0,80}${BANNED}|\bnot (?:be )?(?:released|shown|screened|distributed) in (?:${COUNTRY}|${NATION})`) },
  { kind: "Cut or changed", points: 6, film: true, test: re(String.raw`\b${CHANGED}\b[^]{0,90}\b(?:acceptable|palatable|appealing|suitable) (?:to|for) (?:the )?(?:\w+ ){0,2}?(?:${FOE}|${COUNTRY}|censors?|authorities|government|Navy|Army|Pentagon)\b`) },
  { kind: "Cut or changed", points: 5, test: near(String.raw`(?:\b(?:[Ii]n|[Ff]or) (?:the )?(?:mainland )?China\b|\bChina(?:'s|’s)|\bChinese (?:audiences?|viewers|market|censor\w*|government|authorities|regulators?|officials|state|release|version|cut|edition|box office|theat(?:er|re)s?|film (?:board|bureau|administration|authorities|regulators)|distributors?|products?|brands?|villains?|antagonists?|invaders|army|soldiers|characters?|to North Korean)\b)`, String.raw`(?:${PART_CHANGED}|${CUT}|censor\w*)`, 110) },
  { kind: "Cut or changed", points: 4.5, test: /\b(?:(?:appeal\w*|pander\w*|cater\w*|access) to|appeas\w*|pleas(?:e|ing)|to offend|offending|(?:to|could|might|would) anger) (?:the )?(?:Chin\w+|Beijing)|\b(?:aim\w*|hop\w*|court\w*|pleas\w*|offend\w*|lucrative)\b[^]{0,60}\bChinese (?:market|box office|audiences?|government|censors)\b|\bChinese (?:release|edition)\b[^]{0,60}\bscenes?\b/ },
  { kind: "Cut or changed", points: 4.5, film: true, test: near(String.raw`(?<!\b[Aa]nti-)\b[Cc]ensor(?:s|ed|ship|ing)?\b`, String.raw`(?:${CUT}|chang\w+|modif\w+|replac\w+|ban|bans|banned|forbade|forbidden|refus\w+|reject\w+|disapprov\w+|demand\w*|insist\w*|object\w*|request\w*|order\w*|comply|complied|submit\w*|subject(?:ed)? to|deemed|suppress\w*|withheld|shelved)`, 110) },
  { kind: "Cut or changed", points: 4.5, film: true, test: /\bcensorship (?:from|by|of) (?:the )?(?:\w+ ){0,2}(?:authorit\w+|governments?|state|officials|ministry|regime|film)\b|\b(?:was|were|been|being|be|is|are) (?:\w+ly )?censored\b|\bcensored (?:version|cut|release|edition)\b/i },
  { kind: "Cut or changed", points: 4.5, test: re(String.raw`\b(?:scenes?|references?|mentions?|dialogue|lines?|footage|shots?)\b[^]{0,60}\b(?:${FOE}|Taiwan\w*|Tibet\w*|communism|political|[Ww]ar|military|government|homosexual\w*|gay|flag)\b[^]{0,40}\b(?:was|were|been|being|be) (?:${CHANGED})\b`) },
  { kind: "Cut or changed", points: 4.5, test: re(String.raw`\b(?:edited|cut|censored|altered|shortened|abridged|sanitized|separate|different|special|local) (?:version|cut|release)\b[^]{0,60}\b${COUNTRY}\b|\b(?:Chinese|West German|German|Soviet|Russian|Malaysian|Indian) (?:version|cut|release)\b[^]{0,90}\b(?:minutes?|cut|omit\w*|remov\w*|without|shorter|longer|extra|additional|different)\b`) },
  { kind: "Cut or changed", points: 4, test: near(String.raw`(?:Production Code|Hays (?:Office|Code)|Joseph (?:I\. )?Breen|Breen Office|Legion of Decency)`, String.raw`(?:${CHANGED}|object\w*|demand\w*|reject\w*|refus\w*|approv\w*|concerns?|insist\w*|oppos\w*|unacceptable)`) },
  { kind: "Cut or changed", points: 4, film: true, test: near(String.raw`(?:\bBBFC\b|British Board of (?:Film )?(?:Censors|Classification)|\bMPAA\b|Motion Picture Association|censors? board|(?:board|office) of (?:film )?censors?)`, String.raw`(?:${CHANGED}|reject\w*|refus\w*|demand\w*|insist\w*)`, 140) },
  { kind: "Cut or changed", points: 4, test: near(String.raw`(?:September 11(?:th)?(?:, 2001,?)? (?:terrorist )?attacks?|attacks (?:of|on) September 11|9/11|World Trade Center)`, String.raw`(?:${CHANGED}|postponed|delay(?:ed)?)`, 140) },
  /* us and them */
  { kind: "Us v them", points: 5, film: true, test: re(String.raw`\b(?:villains?|antagonists?|enem(?:y|ies)|invaders|invading army|bad guys)\b[^]{0,80}\b${FOE}\b[^]{0,80}\b(?:${CHANGED})\b|\b(?:${CHANGED})\b[^]{0,80}\b${FOE}\b[^]{0,80}\b(?:villains?|antagonists?|enem(?:y|ies)|invaders)\b`) },
  { kind: "Us v them", points: 4.5, film: "said", test: /\bjingois\w+|\bxenophob\w+|\banti-?(?:Soviet|[Cc]ommunis[mt]|Russian|American(?:ism)?|Chinese|Japanese|Arab|Muslim|Iranian|Korean|Nazi|German)\b|\bRed Scare\b|\bMcCarthy(?:ism|ist|ite)\b|\bHollywood blacklist\b|\bchauvinis\w+|\bflag-waving\b|\bultra-?patriot\w*|\bpro-(?:American|Soviet)\b|\bCold War (?:propaganda|paranoia|hysteria|rhetoric|myth)\b/ },
  { kind: "Us v them", points: 4.5, film: "said", test: near(String.raw`\b(?:Soviet|Russian|Chinese|Iranian|North Korean|Japanese|Cuban|German|Arab|North Korea(?:'s|’s))(?: \w+){0,3} (?:officials?|press|government|media|newspapers?|authorities|delegation|embassy|ambassador|state media)`, String.raw`(?:critici[sz](?:ed|es|ing)|(?:sharp|strong|official) criticism|condemn\w*|denounc\w*|accus\w*|protest\w*|object\w*|attack\w*|complain\w*|threaten\w*|retaliat\w*)`, 110) },
  { kind: "Us v them", points: 4.5, film: true, test: near(String.raw`\b${FOE}\b`, String.raw`(?:unfavou?rabl\w*|stereotyp\w*|(?<!\bcast )as (?:the )?villains?|brutal killers|demoni[sz]\w*|dehumani[sz]\w*|caricatur\w*|racis[mt]|contempt|hatred|distort\w*|one-sided|bigotry)`, 80) },
  { kind: "Us v them", points: 4.5, film: true, test: near(String.raw`\b(?:${FOE}|Americans?)\b`, String.raw`(?:positive|negative|sympathetic|unsympathetic|unflattering|flattering|one-sided) (?:depictions?|portrayals?|presentation|image|light)`, 60) },
  { kind: "Us v them", points: 4, film: true, test: /\bHUAC\b|\bHouse Un-American Activities\b/ },
  /* made to frighten */
  { kind: "Scare", points: 4.5, film: true, test: /\bscare (?:tactics?|campaigns?)\b|\bscaremonger\w*|\bfear-?monger\w*|\bmoral panic\b|\b(?:drug|nuclear|atomic) (?:hysteria|scare)\b|\banti-(?:drug|marijuana|cannabis|smoking)\b|\b(?:dangers|evils) of (?:drugs?|cannabis|marijuana|communism)\b/i },
  { kind: "Scare", points: 3, test: /\b(?:morality|cautionary) (?:tale|film)\b/i },
  /* films that show the trick */
  { kind: "Shown openly", points: 4.5, film: true, test: /\bconsumeris[mt]\w*|\bconsumer (?:culture|society)\b|\bcommerciali[sz](?:ation|ed|m)\b|\bsubliminal (?:messag\w+|advertis\w+|effect|images?|frames?|propaganda|manipulation|persuasion|cuts?|techniques?)\b|\b(?:mass )?media manipulation\b|\bmanipulat\w+ (?:by|of|the) (?:the )?(?:media|public|masses|press)\b|\bmilitary[- ]industrial complex\b|\bmass surveillance\b|\bsurveillance state\b|\bmanufactur\w+ consent\b|\bcorporate greed\b|\bReaganomics\b|\b(?:culture|society|value system)\b[^]{0,40}\badvertis\w+|\badvertis\w+[^]{0,30}\b(?:culture|society|values)\b/i },
  { kind: "Shown openly", points: 4.5, film: "said", test: /\b(?:is|was) (?:really |actually |mainly |ultimately |also )?about\b[^.;]{0,60}\b(?:capitalism|advertising|(?:the|mass) media|propaganda|consumerism|fascism|totalitarianism|surveillance|imperialism|media manipulation)\b/i },
  { kind: "Shown openly", points: 4, film: "said", test: /\bmind[- ]control\b|\bbrainwash\w*|\bpolice state\b/i },
  { kind: "Shown openly", points: 4, film: "said", test: near(String.raw`\bideology\b`, String.raw`(?:promot\w*|spread\w*|explain\w*|push\w*|sell\w*|convey\w*|reinforc\w*|toward|heavy-handed|definition of|critique of|dominant|official|state)`, 60) },
  { kind: "Shown openly", points: 4, film: true, test: re(String.raw`\b(?:[Ss]atir\w*|[Pp]arod(?:y|ies|ying)|[Cc]ritiqu\w*|[Cc]riticisms? of|[Ll]ampoon\w*|(?<!audio )commentary on|allegory (?:of|for|about))\b[^,;:"“]{0,60}\b${POWER}|\b${POWER}\b[^,;:"“]{0,30}\b(?:satir\w*|parody|allegory)\b`) },
];

/** Where the powerful are only part of somebody's story, or of a name. Taken out before the rules read the sentence. */
const PASSING: RegExp[] = [
  // an actor's or an adviser's past
  re(String.raw`\b(?:served|serving|serves|enlisted|drafted|years|time|stint|career|veterans?|discharged|retired|service|father|brother|grandfather|son)\b(?: \w+){0,3} (?:in|into|with|from|of|for) (?:the )?(?:${NATION} )?(?:${FORCES}|${AGENCY})`),
  re(String.raw`\b(?:former|retired|ex-?|one-time|fictional|rogue|undercover|renegade|young|as an?|play(?:s|ed|ing) an?|portray(?:s|ed|ing) an?) ?(?:${NATION} )?(?:${FORCES}|${AGENCY})(?: (?:SEALs?|[Oo]fficers?|[Aa]gents?|[Oo]peratives?|[Aa]nalysts?|[Pp]ilots?|[Vv]eterans?|[Cc]aptain|[Cc]olonel|[Gg]eneral|[Ss]ergeant|[Ll]ieutenant|[Mm]ajor|[Dd]irector|[Rr]anger|[Mm]an|[Mm]en|[Bb]rat|[Dd]octor|[Nn]urse|[Aa]ssassin)\b)?`),
  re(String.raw`(?:${AGENCY})(?:'s|’s)? (?:agents?|operatives?|analysts?|assassins?|hitm[ae]n|spy|spies)\b`),
  re(String.raw`(?:${FORCES}) (?:SEAL|[Oo]fficer|[Pp]ilot|[Vv]eteran|[Cc]aptain|[Cc]olonel|[Ss]ergeant|[Ss]niper|[Rr]anger) \p{Lu}`),
  /\bNASA(?:['’]s)? (?:advis[eo]rs?|astronauts?|scientists?|engineers?|employees?|consultants?|missions?|spacecraft|space ?suits?)\b/,
  // what an agency was up to in the story, or in somebody's theory
  re(String.raw`(?:${AGENCY})(?:'s|’s)? (?:plan|plot|mission|activities|scheme|cover)\b|\b(?:conspirac\w+|plots?|cover-?ups?) (?:involving|by|of|within|inside) (?:the )?(?:${AGENCY})`),
  /\bgovernment (?:agents?|conspirac\w+|scientists?|assassins?|shutdowns?)\b/,
  // what somebody was, not what the film is
  /\ban (?:\w+ )?anti-(?:Nazi|[Cc]ommunist|[Ff]ascist)(?=[,.;]| (?:who|opposed|activist|politician|and|since|after)\b)/,
  // a set, or a prop: "the Pentagon set was built in London", not "the Pentagon set its terms"
  re(String.raw`(?:${FORCES}|${AGENCY}|${STATE}) (?:sets?|war room set|interiors?)\b(?! (?:up|out|aside|down|off|forth|an?|the|its|his|her|their|two|three|strict|new|terms?|conditions?|rules?|limits?)\b)`),
  /\bpropaganda (?:pamphlets?|leaflets?|banners?|posters?|slogans?|sequences?|broadcasts?|reels?)\b|\b(?:leaflet|poster|radio) propaganda\b/i,
  // somebody else's films, and somebody else's programme
  /\bpropaganda films? (?:of|by) \p{Lu}/u,
  /\bcensor\w* (?:an?|the) (?:[\p{L}']+ ){0,3}episode\b/u,
  // it is not that, says a critic
  /\b(?:not|never|isn['’]t|wasn['’]t|without|avoid\w*|free of|devoid of|(?:stays?|steers?) (?:clear|away) (?:of|from)) (?:[\p{L}-]+ ){0,3}?(?:propagand\w+|jingois\w+|xenophob\w+)/iu,
  // what a film is against, not what it is: "examines the dangers of bigotry and xenophobia"
  /\b(?:dangers?|evils?|horrors?|effects?|costs?|roots?) of (?:[\p{L}-]+,? ){0,4}?xenophob\w+/iu,
  // a joke about somebody's campaign, not a campaign
  /\bparod(?:y|ies|ied|ying)\b[^,;:]{0,60}?\b(?:ad|advertising|marketing) campaigns?\b/i,
  // nothing was cut
  /\b(?:without|no) (?:any )?(?:cuts|censorship)\b|\buncut\b|\b(?:did|does|do|was|were) not (?:be )?(?:cut|censor(?:ed)?)\b/,
  // names with one of the words in them
  /\b(?:Salvation|Dad's|Red|KISS|Kiss|Rebel|Terracotta) Army\b|\bArmy Archerd\b|\bOld Navy\b|\barm(?:y|ies) of\b|\bNavy blue\b|\bLibrary of Congress\b|\bCongressional (?:Gold )?Medal\b|\bNational Board of Review\b|\bGovernment Issue\b|\bPropaganda (?:Films|Games|Records)\b|\bpropaganda film-?makers?\b/,
];

/** Never on the record, whatever else the sentence says: another film, a disc or an old print of this one, a cinema's own choice, a film kept out of a country because it would not sell there. */
const BESIDE =
  /^(?:Several|Many|Some|Most|Other|Various|A number of) (?:other )?(?:[\w-]+ ){0,3}(?:films|movies)\b(?![^]*\bthe film\b)|\b(?:sequel|prequel|remake|reboot|spin-?off)s?\b|\b(?:released|issued|available|restored|packaged|included|sold)\b[^]{0,80}\b(?:DVD|Blu-ray|VHS|LaserDisc)\b|\b(?:DVD|Blu-ray|VHS|LaserDisc)\b[^]{0,80}\b(?:released|issued|available|restored|packaged|included|sold)\b|\bphotochemical\b|\bprints?\b[^]{0,60}\b(?:found|discovered|surfaced)\b|\btheat(?:er|re) (?:manager|owner)\b|\bperform(?:s|ed)? (?:well|poorly)\b|\bStreisand effect\b|\bstage (?:version|play|production|adaptation|musical)\b|\b(?:been|was|were) asked (?:if|whether|why|how) [^,;]*$/i;
/** The story told over again, as an introduction does: "The film follows …", "… the surviving protagonists". */
const STORY =
  /^(?:[Tt]he film|It|The (?:story|plot|narrative))\b[^,.;]{0,40}?\b(?:follows|tells|stars|cent(?:er|re)s (?:on|around)|concerns|focuses|chronicles|recounts|revolves|culminates|(?:is|are) set (?:in|during)|depicts (?:the )?(?:story|events|life|lives|struggle|battle)|dramati[sz]es)\b/;
const HEROES = /\bprotagonists\b/;
/** A government in the news of the day, not in the film: a lockdown, a tax rebate for shooting somewhere, permits. Or nothing done to the film after all. */
const DULL = /\bCOVID\b|\bcoronavirus\b|\bpandemic\b|\blockdowns?\b|\btax (?:incentives?|credits?|rebates?|breaks?|relief|offsets?)\b|\brebates?\b|\benvironmental (?:restrictions|permits?)\b|\bgovernment\b[^]{0,80}\blocations\b|\bdenied (?:any |having any )?(?:involvement|responsibility)\b|\bcleared the (?:film|movie) for (?:screening|release)\b/i;

/** A hateful remark repeated, or an insult aimed at a person. True to the article, which has the room to put it in its place; one sentence on a tape has not. */
const UNFIT = /\bneo-nazis?\b|\bzionis[mt]s?\b|\bnegro(?:e?s)?\b|\bsemi-apes?\b|\bjewish control\b|\bgenius of the jews\b|\b(?:fetishist|sadist|handmaiden)\b/i;

/** The film is spoken of: by a word for it, as "It was screened …", or as what somebody "called it". */
const ABOUT_FILM = re(String.raw`\b${FILM}\b|^It (?:was|is|has been|had been) (?:\w+ly )?(?:screened|shown|released|premiered|broadcast|banned|censored|made|produced|commissioned|sponsored|funded|financed|used|watched|criticized|denounced|condemned)\b|\b(?:called|labell?ed|described|dismissed|considered|deemed|branded|denounced|condemned|praised|panned|reviewed|banned|censored|approved|funded|watched) it\b`);
/** In a section that explains the film, a critic's opinion is about the film even when it names only the hero or the director. */
const OPINION = /\b(?:argued|felt|wrote (?:that|in|of)|described|noted|called (?:it|the|its|this|him|her)|considered|interpreted|suggested|criticized|saw)\b/;

type Weighed = { rule: Rule; score: number };

/** A sentence's score and the rule it won by, or null when it is not about any of this. `plain` is the sentence with the film's own name written as "the film". */
function weigh(plain: string, making: boolean): Weighed | null {
  if (BESIDE.test(plain) || STORY.test(plain) || (HEROES.test(plain) && !OPINION.test(plain)) || (DULL.test(plain) && !PROPAGANDA.test(plain))) return null;
  const left = PASSING.reduce((t, r) => t.replace(new RegExp(r.source, `${r.flags.replace("g", "")}g`), " … "), plain);
  const said = ABOUT_FILM.test(left) || (making && OPINION.test(left));
  let rule: Rule | null = null;
  let others = 0;
  for (const r of RULES) {
    if ((r.film && !said && (r.film === "said" || !making)) || !r.test.test(left)) continue;
    if (!rule || r.points > rule.points) {
      others += rule?.points ?? 0;
      rule = r;
    } else others += r.points;
  }
  if (!rule) return null;
  return { rule, score: rule.points + Math.min(1.5, others * 0.15) };
}

/** Whose propaganda a sentence is about. */
function whose(s: string): Kind {
  if (re(AGENCY).test(s)) return "Spy agency";
  if (re(FORCES).test(s) || /\bmilitar\w+|\brecruit\w*/i.test(s)) return "Military";
  if (/\banti-|\bCold War\b|\benem(?:y|ies)\b|\bxenophob\w*|\bjingois\w*|\bdemoni[sz]\w*/i.test(s)) return "Us v them";
  if (/\bsatir\w*|\bparod\w*|\bmock\w*|\blampoon\w*|\bcritique\b|\bcommentary\b/i.test(s)) return "Shown openly";
  return "Government";
}

/* ------------------------------------------------------------------ record */

/** The film's name as its article first writes it: "They Live is a 1988 …". */
function nameOf(article: string): string | null {
  const first = article.slice(0, 400).split("\n")[0];
  const m = /^(.{3,120}?)(?:\s*[([,][^)\]]{0,160}[)\]]?,?)?\s+(?:is|was|are)\s+(?:an?|the|one|two)\b/u.exec(first);
  return m ? m[1].replace(/["“”]/g, "").trim() : null;
}

/** Words worth comparing two sentences by. */
const wordsOf = (s: string) => new Set(s.toLowerCase().match(/[\p{L}\p{N}]{4,}/gu) ?? []);

/** A sentence that leans on the one before it to say who or what is meant: "It also demanded …", "The company was reluctant …", "Later it was …". */
const LEANS =
  /^(?:(?:Later|Afterwards|Shortly after(?:wards)?|Since then|Eventually|Subsequently|In \d{4}),? )?(?:He|She|They|It|he|she|they|it|This|These|Those|That|Such|His|Her|Their|Its|Both|Others|However|But|And|Also|Instead|As a result(?! of)|In response(?! to)|(?:Because of|Due to|After|Despite|For) this|The (?:company|firm|agency|studio's|change|deal|request|decision|move|same|latter|former|two|letter|agreement|scenes?|line)|The \w+ of (?:that|this|these|those))\b/;
/** The ones among them that say nothing alone: whose "He stated that …" is it, and what is "This"? Told with the sentence before, or not at all. */
const NAMELESS =
  /^(?:(?:Later|Afterwards|Shortly after(?:wards)?|Since then|Eventually|Subsequently|However|Additionally|In addition|Moreover|Nevertheless|At (?:first|one point|the time)|In (?:\w+ )?\d{4}),? )?(?:He|She|They|he|she|they|His|Her|Their|his|her|their|This|These|Those|Such|Both|Others)\b/;
/** One that only carries on in time: "A few months later, the Navy …". It stands on its own, and reads better after the one before when both are on the record. */
const CARRIES_ON = /^(?:Later|Shortly|Afterwards|Since then|The following (?:day|week|month|year)|(?:A few|Some|\w+) (?:days|weeks|months|years|decades) later)\b/;

/** Two sentences telling the same thing, as an introduction and its section often do. */
function alike(a: Set<string>, b: Set<string>): boolean {
  let both = 0;
  for (const w of a) if (b.has(w)) both++;
  return both / Math.max(1, Math.min(a.size, b.size)) >= 0.6;
}

/** What the article puts on the record about who had a hand in the film, best first; empty when it says nothing. */
export function readRecord(articleText: string): RecordLine[] {
  const name = nameOf(articleText);
  const own = name && name.length > 2 ? new RegExp(`(?<![\\p{L}\\p{N}])${name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?![\\p{L}\\p{N}])`, "gu") : null;
  // "[f]ilm" is a quotation's "Film", made to fit the sentence
  const inOurWords = (t: string) => (own ? t.replace(own, "the film") : t).replace(/\[(\p{L})\](?=\p{L})/gu, "$1");
  const found: { line: RecordLine; rule: Rule; score: number; words: Set<string>; from: string }[] = [];
  for (const p of paragraphs(articleText)) {
    const all = sentences(p.text);
    for (const [i, one] of all.entries()) {
      // nothing but somebody's words: '"… the word obey", Fairey said. "The movie has …"'
      const quoted = ONLY_QUOTED.test(one);
      const before = all[i - 1];
      if (isBanned(one) || UNFIT.test(one) || one.length > LONGEST || (quoted ? !before : !whole(one))) continue;
      const w = weigh(inOurWords(one), p.making);
      if (!w) continue;
      let text = one;
      let score = w.score;
      const leans = quoted || LEANS.test(one);
      if (before && (leans || CARRIES_ON.test(one))) {
        // told together with the sentence before it, which says who or what is meant
        const both = `${before} ${one}`;
        const first = weigh(inOurWords(before), p.making);
        const joined = !ONLY_QUOTED.test(before) && !LEANS.test(before) && whole(before) && whole(both) && !isBanned(before) && !UNFIT.test(before) && !BESIDE.test(before) && (leans || first);
        if (joined) {
          text = both;
          score = Math.max(score, first?.score ?? 0);
          // the sentence before is told here now
          if (found.at(-1)?.from === before) found.pop();
        } else if (quoted || NAMELESS.test(one)) continue;
        // without it, the same news said in full elsewhere comes first
        else if (leans) score -= 0.75;
      } else if (NAMELESS.test(one)) continue;
      else if (leans) score -= 0.75;
      // when, or how much
      if (/[$£€%]|\b\d{2,}\b/.test(text)) score += 0.25;
      if (score >= ENOUGH) found.push({ line: { kind: w.rule.kind ?? whose(text), section: p.section, text }, rule: w.rule, score, words: wordsOf(text), from: one });
    }
  }
  // one at a time, the best left: a sentence of a sort already taken steps back a little, and under the bar stays out, so six lines do not all say "soldiers were extras"
  const kept: typeof found = [];
  let left = found;
  while (kept.length < MOST && left.length) {
    const worth = (f: (typeof found)[number]) => f.score - kept.filter((k) => k.rule === f.rule).length / 3;
    const best = left.reduce((a, b) => (worth(b) > worth(a) ? b : a));
    if (worth(best) < ENOUGH) break;
    kept.push(best);
    left = left.filter((f) => f !== best && !alike(best.words, f.words));
  }
  return kept.map((k) => k.line);
}
