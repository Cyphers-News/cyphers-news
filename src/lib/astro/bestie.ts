import { BODY_LABEL, type Body } from "./ephemeris";
import { ELEMENTS, MODALITIES, signOf, type Aspect, type Chart, type ChartPoint, type Zodiac } from "./chart";
import { SIGN_TEXT, type Role } from "./text";

/*
 * The bestie astrology reader: the chart and today's sky said the way a
 * friend who reads charts would say it. Same chart, same words, every time.
 * Astrology is a tradition of interpretation, not a science; these lines are
 * this platform's own reading of the traditional meanings, kept practical.
 */

/** Each sign in one breath. */
export const SIGN_VIBE: Record<string, string> = {
  Aries: "main character, zero patience, all heart",
  Taurus: "slow, sensual, loyal and not to be rushed",
  Gemini: "curious, quick, chatty and allergic to boredom",
  Cancer: "soft shell, fierce heart, remembers everything",
  Leo: "warm, proud, generous and born to be seen",
  Virgo: "sharp eye, helpful hands, a fixer at heart",
  Libra: "charming, fair, beauty-obsessed, hates a fight",
  Scorpio: "intense, private, loyal to the bone, sees through you",
  Sagittarius: "free, funny, honest to a fault, always planning the next trip",
  Capricorn: "ambitious, dry-witted, building an empire quietly",
  Aquarius: "original, independent, friends with everyone, close to few",
  Pisces: "dreamy, empathic, creative, feels the whole room",
};

/** What each planet runs, said simply. */
export const PLANET_RUNS: Record<Body, string> = {
  sun: "who you are at the core and what lights you up",
  moon: "your feelings, comfort zone and what you need to feel safe",
  mercury: "how you think, talk and text",
  venus: "how you love, what you find beautiful and how money comes",
  mars: "your drive, your temper and how you go after things",
  jupiter: "where luck and growth find you",
  saturn: "your big life lesson and where you have to earn it",
  uranus: "where you break the rules and need freedom",
  neptune: "where you dream, idealise and sometimes get foggy",
  pluto: "where you go deep, lose it all and rebuild stronger",
  node: "the direction your life keeps nudging you toward",
  snode: "what already comes naturally, the comfort zone you grow out of",
  chiron: "your sore spot: the old hurt you learn to heal, and then help others heal",
  lilith: "your raw, untamed side: what you refuse to shrink for",
};

/** Where each house puts a planet's energy: "… in" + this. */
export const HOUSE_AREA = [
  "how you come across and your body",
  "money, things you own and self-worth",
  "talking, learning, siblings and your neighbourhood",
  "home, family and your private self",
  "romance, fun, creativity and kids",
  "your daily routine, work and health",
  "partners, marriage and one-to-one deals",
  "intimacy, shared money and big transformations",
  "travel, beliefs, study and publishing",
  "career, reputation and your public role",
  "friends, groups and your hopes for the future",
  "rest, the unconscious and what you keep hidden",
];

/** One practical nudge per house. */
export const HOUSE_TIP = [
  "Lead with it: first impressions are your superpower.",
  "Back yourself with money: price your work like you mean it.",
  "Write it down, say it out loud, send the message.",
  "Make home the place you recharge, not just sleep.",
  "Make things for the fun of it and say yes to play.",
  "Small daily habits are where your wins live.",
  "Pick people who match your energy; you grow in pairs.",
  "Go deep with fewer people and get clear on shared money.",
  "Book the trip, take the course, follow the big idea.",
  "Go after the title; you are meant to be seen working.",
  "Find your people: your network is your net worth.",
  "Protect your alone time; that's where the answers come.",
];

/** How each aspect makes two planets get on. */
/** Each planet in two or three words, for the one-line "so" of an aspect. */
export const PLANET_SHORT: Record<Body, string> = {
  sun: "who you are",
  moon: "your feelings",
  mercury: "your mind",
  venus: "what you love",
  mars: "your drive",
  jupiter: "your luck",
  saturn: "your sense of duty",
  uranus: "your need for freedom",
  neptune: "your dreams",
  pluto: "your power to change",
  node: "your life direction",
  snode: "your comfort zone",
  chiron: "your old wound",
  lilith: "your wild side",
};

/** What a planet in today's sky stirs up, for transits: "Today it stirs " + this. */
export const SKY_STIRS: Record<Body, string> = {
  sun: "the day's main energy",
  moon: "the day's mood",
  mercury: "talk, plans and messages",
  venus: "love, pleasure and money",
  mars: "drive and heat",
  jupiter: "growth and luck",
  saturn: "pressure, work and limits",
  uranus: "surprises and change",
  neptune: "dreams and fog",
  pluto: "deep change and power",
  node: "the direction things are moving",
  snode: "old habits",
  chiron: "old hurts",
  lilith: "the untamed side",
};

/** An aspect in plain words: what the angle is, what it does to two planets, and one thing to try. */
export const ASPECT_PLAIN: Record<string, { means: string; and: string; tip: string }> = {
  Conjunction: { means: "Side by side: they blend and act as one.", and: "blend into one force, for better or worse", tip: "Notice when one drowns out the other." },
  Trine: { means: "120° apart: an easy flow, a natural gift.", and: "flow together without effort", tip: "Use it on purpose: easy gifts get taken for granted." },
  Sextile: { means: "60° apart: an opening that works when you use it.", and: "help each other, with a little effort", tip: "Make the first move: this one only works when you use it." },
  Square: { means: "90° apart: friction that pushes you to grow.", and: "clash, and the friction pushes you to grow", tip: "Pick one small action: friction turns into drive." },
  Opposition: { means: "Facing each other: a pull between two sides.", and: "pull opposite ways, and the work is balancing both", tip: "Look for the middle: both sides are you." },
  Quincunx: { means: "150° apart: an awkward fit that needs small adjustments.", and: "don't quite fit, so it takes small, steady tweaks", tip: "Small tweaks beat big fixes here." },
};

export const ASPECT_SAYS: Record<string, string> = {
  Conjunction: "are fused: they act as one, for better or worse",
  Trine: "flow: a natural gift you barely notice you have",
  Sextile: "help each other once you make the first move",
  Square: "rub: friction that pushes you to grow",
  Opposition: "pull opposite ways: the work is balancing them, not picking one",
  Quincunx: "don't speak the same language: adjust, don't force",
};

const ROLE: Partial<Record<Body, Role>> = { sun: "sun", moon: "moon", venus: "venus", mars: "mars", jupiter: "jupiter", saturn: "saturn", node: "node" };

const ELEMENT_SAYS: Record<string, [string, string]> = {
  Fire: ["Mostly fire: you run on passion, nerve and big energy.", "Low on fire: motivation needs a spark; find the thing that excites you and go."],
  Earth: ["Mostly earth: practical, grounded and good at making things real.", "Low on earth: the practical side takes effort; routines and lists are your friends."],
  Air: ["Mostly air: a thinker and talker who lives for ideas and people.", "Low on air: you feel before you explain; talking it out helps more than you think."],
  Water: ["Mostly water: deep feelings, sharp intuition and a big heart.", "Low on water: feelings can feel like a foreign language; practise naming them."],
};

const MODE_SAYS: Record<string, string> = {
  Cardinal: "You're a starter: you kick things off and set the direction.",
  Fixed: "You're a keeper: once you commit, you don't budge.",
  Mutable: "You're a shape-shifter: adaptable, versatile and good in a crisis.",
};

export const ORD = ["1st", "2nd", "3rd", "4th", "5th", "6th", "7th", "8th", "9th", "10th", "11th", "12th"];

export type PlanetRead = { body: Body; sign: string; house: number | null; retrograde: boolean; line: string; house_line: string | null; tip: string | null; signLine: string | null };
export type HouseRead = { n: number; sign: string; planets: Body[]; line: string; tip: string };
export type PairRead = { aspect: Aspect; line: string };
export type ChartRead = { tea: string; big: { label: string; sign: string; line: string }[]; planets: PlanetRead[]; houses: HouseRead[]; pairs: PairRead[] };

const lower = (s: string) => s.charAt(0).toLowerCase() + s.slice(1);
/** "a" or "an", by the word's first letter: an Aquarius, a Leo. */
const an = (w: string) => `${/^[AEIOU]/i.test(w) ? "an" : "a"} ${w}`;

/** One planet: its sign said in the bestie voice, and its house. */
export function planetRead(p: ChartPoint): PlanetRead {
  const role = ROLE[p.body];
  const signLine = role ? SIGN_TEXT[p.sign.name]?.[role] : null;
  const line = signLine ?? `${BODY_LABEL[p.body]} runs ${PLANET_RUNS[p.body]}. In ${p.sign.name} that comes out ${SIGN_VIBE[p.sign.name]}.`;
  const h = p.house;
  return {
    body: p.body,
    sign: p.sign.name,
    house: h,
    retrograde: p.retrograde,
    line: p.retrograde && p.body !== "node" ? `${line} Retrograde, so this works inward first: you figure it out your own way.` : line,
    signLine: signLine ?? null,
    house_line: h ? `It plays out in ${HOUSE_AREA[h - 1]}.` : null,
    tip: h ? HOUSE_TIP[h - 1] : null,
  };
}

/** The whole chart, read by a friend: the tea, the big three, every planet, every house, the tightest pairings. */
export function readChart(chart: Chart, zodiac: Zodiac, name = ""): ChartRead {
  const pt = (b: Body) => chart.points.find((p) => p.body === b)!;
  const sun = pt("sun");
  const moon = pt("moon");
  const rising = chart.ascendant !== null ? signOf(chart.ascendant) : null;
  const who = name.trim() ? `${name.trim().split(" ")[0]}, you're` : "You're";
  const moonWord = chart.moonRange ? `a Moon that sits in ${signOf(chart.moonRange[0]).name} or ${signOf(chart.moonRange[1]).name} (add the birth time to pin it)` : `${an(moon.sign.name)} Moon`;

  const tea: string[] = [];
  if (zodiac === "sidereal" && rising) {
    const yours = name.trim() ? `${name.trim().split(" ")[0]}, your` : "Your";
    tea.push(`${yours} Ascendant in the sidereal chart is ${rising.name}. Vedic astrology reads it first (it's your lagna): the lens everything else comes through, and yours is ${SIGN_VIBE[rising.name]}.`);
    tea.push(`Then the Moon, your rashi, which Vedic astrology treats as your mind: ${moonWord}. Your Sun, the soul, is in ${sun.sign.name}.`);
  } else {
    // Sun, Ascendant, Moon: the order the big three are read in here
    tea.push(`${who} ${an(sun.sign.name)} Sun${rising ? `, ${an(rising.name)} Ascendant` : ""} and ${moonWord}. At the core: ${SIGN_VIBE[sun.sign.name]}.`);
    if (rising) tea.push(`People first clock you as ${SIGN_VIBE[rising.name]}.`);
    if (!chart.moonRange) tea.push(`Inside, your ${moon.sign.name} Moon is ${SIGN_VIBE[moon.sign.name]}.`);
  }
  const els = ELEMENTS.map((e) => [e, chart.elements[e]] as const).sort((a, b) => b[1] - a[1]);
  tea.push(ELEMENT_SAYS[els[0][0]][0]);
  if (els[3][1] <= 1) tea.push(ELEMENT_SAYS[els[3][0]][1]);
  const mode = MODALITIES.map((m) => [m, chart.modalities[m]] as const).sort((a, b) => b[1] - a[1])[0][0];
  tea.push(MODE_SAYS[mode]);
  const tight = [...chart.aspects].sort((a, b) => a.orb - b.orb)[0];
  if (tight) tea.push(`Your tightest pairing: ${BODY_LABEL[tight.a]} and ${BODY_LABEL[tight.b]} ${ASPECT_SAYS[tight.type.name] ?? "work together"}.`);
  if (!rising) tea.push("No birth time, so no Ascendant or houses yet. Add the time for the full read.");

  const bigSun = { label: "Sun · your core", sign: sun.sign.name, line: SIGN_TEXT[sun.sign.name].sun };
  const bigMoon = { label: zodiac === "sidereal" ? "Moon · your rashi" : "Moon · your feelings", sign: chart.moonRange ? "Unsure" : moon.sign.name, line: chart.moonRange ? "The Moon changed sign on your birthday; add the time to pin it." : SIGN_TEXT[moon.sign.name].moon };
  const bigRise = rising ? { label: zodiac === "sidereal" ? "Ascendant · your lagna" : "Ascendant · your first impression", sign: rising.name, line: SIGN_TEXT[rising.name].rising } : null;
  const big = zodiac === "sidereal" && bigRise ? [bigRise, bigMoon, bigSun] : [bigSun, ...(bigRise ? [bigRise] : []), bigMoon];

  const planets = chart.points.filter((p) => p.body !== "sun" && p.body !== "moon").map(planetRead);

  const houses: HouseRead[] = chart.cusps
    ? chart.cusps.map((c, i) => {
        const sign = signOf(c).name;
        const inside = chart.points.filter((p) => p.house === i + 1).map((p) => p.body);
        const line = inside.length
          ? `${inside.map((b) => BODY_LABEL[b]).join(" and ")} live${inside.length === 1 ? "s" : ""} here, so ${HOUSE_AREA[i]} is a big theme for you. ${sign} on the door: you handle it ${SIGN_VIBE[sign].split(",")[0]}.`
          : `A quiet house: no planets, so ${HOUSE_AREA[i]} runs on ${sign} autopilot (${SIGN_VIBE[sign].split(",")[0]}).`;
        return { n: i + 1, sign, planets: inside, line, tip: HOUSE_TIP[i] };
      })
    : [];

  const pairs = [...chart.aspects]
    .filter((a) => a.type.tone !== "minor")
    .sort((a, b) => a.orb - b.orb)
    .slice(0, 6)
    .map((a) => ({ aspect: a, line: `Your ${BODY_LABEL[a.a]} (${PLANET_RUNS[a.a].split(",")[0]}) and ${BODY_LABEL[a.b]} (${PLANET_RUNS[a.b].split(",")[0]}) ${ASPECT_SAYS[a.type.name] ?? "work together"}.` }));

  return { tea: tea.join(" "), big, planets, houses, pairs };
}

/** Today's planets: what each is doing, and roughly how long it hangs around. */
const SKY: Record<Body, { is: string; lasts: string }> = {
  sun: { is: "The Sun puts a spotlight on", lasts: "a few days" },
  moon: { is: "The Moon stirs up feelings around", lasts: "a few hours" },
  mercury: { is: "Mercury gets you talking and thinking about", lasts: "a few days" },
  venus: { is: "Venus sweetens", lasts: "a few days" },
  mars: { is: "Mars fires up", lasts: "about a week" },
  jupiter: { is: "Jupiter grows and opens up", lasts: "weeks" },
  saturn: { is: "Saturn tests and matures", lasts: "months" },
  uranus: { is: "Uranus shakes up", lasts: "months" },
  neptune: { is: "Neptune softens and blurs", lasts: "months to years" },
  pluto: { is: "Pluto transforms", lasts: "years" },
  node: { is: "The Node points fate at", lasts: "months" },
  snode: { is: "The South Node pulls you back toward", lasts: "months" },
  chiron: { is: "Chiron presses on the sore spot in", lasts: "months" },
  lilith: { is: "Lilith stirs the wild side of", lasts: "a few weeks" },
};

/** [easy, hard] advice per transiting planet. */
const SKY_DO: Record<Body, [string, string]> = {
  sun: ["Be seen: post it, pitch it, show up.", "Don't take the spotlight personally; adjust and keep going."],
  moon: ["Follow the mood; it's a good day to nest.", "Feelings run high today. Sleep on big replies."],
  mercury: ["Send the message, sign the thing, have the talk.", "Double-check texts, dates and travel plans."],
  venus: ["Say yes to dates, treats and pretty things.", "Don't overspend to feel better; check in with your people."],
  mars: ["Use the push: start the hard thing today.", "Short fuse alert. Move your body before you argue."],
  jupiter: ["Ask big. Doors open more easily right now.", "Watch the over-promising and the overindulging."],
  saturn: ["Steady effort now pays off for years.", "Do the boring step. Saturn rewards the work, not the worry."],
  uranus: ["Try the new thing; the surprise is on your side.", "Expect the unexpected and keep plans flexible."],
  neptune: ["Make art, meditate, dream it up.", "Get the facts before you trust the vibe."],
  pluto: ["Let the old version go; the glow-up is real.", "Power struggles: walk away from what controls you."],
  node: ["Lean in: this connection or chance feels fated.", "Notice the pattern repeating and choose differently."],
  snode: ["Use an old strength, then move on.", "Notice the old habit pulling you back."],
  chiron: ["Talk about the thing that hurt; it helps someone else too.", "Be gentle with the old bruise; don't pick at it."],
  lilith: ["Say the thing you usually swallow.", "Don't let anger or shame run the show."],
};

export type TransitRead = { aspect: Aspect; line: string; lasts: string; tip: string; tone: "soft" | "hard" | "neutral" };

/** Today's sky over the chart, read by a friend: the tea and one line per aspect. */
export function readTransits(hits: Aspect[]): { tea: string; lines: TransitRead[] } {
  const sorted = [...hits].filter((a) => a.type.tone !== "minor").sort((a, b) => a.orb - b.orb);
  const lines: TransitRead[] = sorted.map((a) => {
    const tone: TransitRead["tone"] = a.type.tone === "soft" ? "soft" : a.type.tone === "hard" ? "hard" : "neutral";
    const verb = tone === "soft" ? "and it's easy" : tone === "hard" ? "and it's pushing you" : "head-on";
    return {
      aspect: a,
      tone,
      line: `${SKY[a.a].is} your ${BODY_LABEL[a.b]}, ${verb}: ${lower(PLANET_RUNS[a.b])}.`,
      lasts: SKY[a.a].lasts,
      tip: SKY_DO[a.a][tone === "hard" ? 1 : 0],
    };
  });
  if (!lines.length) return { tea: "Quiet sky: nothing is hitting your chart tightly. A good day to rest, catch up and just live.", lines };
  const soft = lines.filter((l) => l.tone === "soft").length;
  const hard = lines.filter((l) => l.tone === "hard").length;
  const slow = lines.filter((l) => ["jupiter", "saturn", "uranus", "neptune", "pluto"].includes(l.aspect.a));
  const out: string[] = [];
  out.push(hard > soft ? "Bit of a push-and-pull sky for you right now: growth, but with friction." : soft > hard ? "The sky is mostly on your side right now: use the flow." : "A mixed sky: some help, some homework.");
  out.push(`The big one is ${BODY_LABEL[lines[0].aspect.a]} ${lines[0].aspect.type.name.toLowerCase()} your ${BODY_LABEL[lines[0].aspect.b]}. ${lines[0].tip}`);
  const slowNames = [...new Set(slow.map((l) => BODY_LABEL[l.aspect.a]))];
  if (slowNames.length) out.push(`${slowNames.join(" and ")} ${slowNames.length === 1 ? "moves" : "move"} slowly, so ${slowNames.length === 1 ? "that theme is" : "those themes are"} a chapter, not a day.`);
  return { tea: out.join(" "), lines };
}

