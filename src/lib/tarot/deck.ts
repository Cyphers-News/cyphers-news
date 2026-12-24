/**
 * The 78 cards, written for this deck. Majors carry their own meanings;
 * minors combine a rank theme with a suit domain and a line of their own.
 */

export type Suit = "Wands" | "Cups" | "Swords" | "Pentacles";
export type Card = {
  id: string;
  name: string;
  arcana: "major" | "minor";
  number: number;
  suit?: Suit;
  upright: string[];
  reversed: string[];
  text: string;
  glyph: string;
};

const MAJORS: [string, string[], string[], string, string][] = [
  ["The Fool", ["beginnings", "leap", "innocence"], ["recklessness", "hesitation", "naivety"], "A step off the edge with the bag packed light. The start of the whole journey, taken on trust.", "0"],
  ["The Magician", ["will", "skill", "manifestation"], ["trickery", "scattered will", "untapped talent"], "Every tool is on the table and the hand knows them. What is wanted can be made.", "I"],
  ["The High Priestess", ["intuition", "the hidden", "stillness"], ["secrets kept too long", "noise over knowing", "withdrawal"], "What is known without being told. The veil, and the sense that something waits behind it.", "II"],
  ["The Empress", ["abundance", "nurture", "the senses"], ["smothering", "creative block", "neglect"], "Growth that needs no forcing. Fertility of every kind, and comfort in the body and the world.", "III"],
  ["The Emperor", ["structure", "authority", "protection"], ["rigidity", "domination", "a weak throne"], "Order held by one who is willing to be responsible for it. Boundaries that make building possible.", "IV"],
  ["The Hierophant", ["tradition", "teaching", "belonging"], ["dogma", "rebellion", "hollow ritual"], "The lineage and its keys. Learning what the group already knows, and finding where you fit in it.", "V"],
  ["The Lovers", ["union", "choice", "alignment"], ["disharmony", "a choice avoided", "misaligned values"], "Two made whole by choosing each other, and the fork in the road that choice always is.", "VI"],
  ["The Chariot", ["drive", "victory", "control"], ["aggression", "no direction", "stalled"], "Opposite forces harnessed and pulling one way. Will applied until the thing moves.", "VII"],
  ["Strength", ["courage", "patience", "gentle power"], ["self-doubt", "brute force", "weakness"], "The lion closed by a hand, not a sword. The strength that does not need to prove itself.", "VIII"],
  ["The Hermit", ["solitude", "search", "inner light"], ["isolation", "loneliness", "refusing counsel"], "Up the mountain alone with a lamp. Wisdom found by withdrawing to look for it.", "IX"],
  ["Wheel of Fortune", ["turning point", "cycles", "fate"], ["bad luck", "resistance to change", "a broken cycle"], "The wheel turns whether or not you push. A change of season in your luck.", "X"],
  ["Justice", ["truth", "fairness", "cause and effect"], ["unfairness", "dishonesty", "avoiding accountability"], "The scales settle. What was done is weighed, and the sword is for clarity, not revenge.", "XI"],
  ["The Hanged Man", ["surrender", "suspension", "new angle"], ["stalling", "needless sacrifice", "resistance"], "Hanging by choice, seeing the world upside down. Progress through letting go of progress.", "XII"],
  ["Death", ["ending", "transformation", "release"], ["clinging", "stagnation", "a delayed ending"], "Something is finished so that something else can begin. Rarely literal; always real.", "XIII"],
  ["Temperance", ["balance", "blending", "moderation"], ["excess", "imbalance", "impatience"], "Water poured between two cups without a drop lost. The middle way, practised until it is art.", "XIV"],
  ["The Devil", ["bondage", "appetite", "the shadow"], ["release", "facing the shadow", "breaking chains"], "Chains loose enough to slip, worn anyway. What has you, and what you let have you.", "XV"],
  ["The Tower", ["upheaval", "revelation", "collapse"], ["disaster averted", "fear of change", "slow collapse"], "The lightning strikes what was built on the wrong ground. Sudden, and in the end a mercy.", "XVI"],
  ["The Star", ["hope", "renewal", "faith"], ["despair", "disconnection", "faith lost"], "After the tower, the open sky. Pouring out freely because the source is endless.", "XVII"],
  ["The Moon", ["illusion", "fear", "the unconscious"], ["clarity returning", "fear released", "confusion"], "The path between two towers at night. Nothing is quite what it seems; walk anyway, carefully.", "XVIII"],
  ["The Sun", ["joy", "vitality", "success"], ["dimmed joy", "ego", "delay"], "Full daylight and nothing hidden. Warmth, play, and the simple fact of being alive.", "XIX"],
  ["Judgement", ["awakening", "reckoning", "calling"], ["self-doubt", "ignoring the call", "harsh judgement"], "The trumpet sounds and the past rises to be answered. A call it is time to hear.", "XX"],
  ["The World", ["completion", "wholeness", "arrival"], ["incompletion", "shortcuts", "the last step unfinished"], "The dance in the wreath. A cycle finished well, and the world opening past it.", "XXI"],
];

const SUIT: Record<Suit, { domain: string; glyph: string; element: string }> = {
  Wands: { domain: "will, work and fire", glyph: "🜂", element: "Fire" },
  Cups: { domain: "feeling, love and water", glyph: "🜄", element: "Water" },
  Swords: { domain: "mind, truth and air", glyph: "🜁", element: "Air" },
  Pentacles: { domain: "body, money and earth", glyph: "🜃", element: "Earth" },
};

const RANK_NAME = ["", "Ace", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine", "Ten", "Page", "Knight", "Queen", "King"];

// [upright keywords, reversed keywords, line] for each suit, ranks 1–14
const MINORS: Record<Suit, [string[], string[], string][]> = {
  Wands: [
    [["spark", "inspiration", "a new venture"], ["false start", "delay", "lack of drive"], "A branch held out of a cloud, already in leaf. The idea that wants to be begun."],
    [["planning", "the world in hand", "a decision"], ["fear of the unknown", "poor planning", "staying put"], "Looking out from the battlements with the globe in one hand. The plan before the voyage."],
    [["expansion", "foresight", "ships coming in"], ["obstacles", "delays", "no foresight"], "Watching the ships you sent out. Work done, now on its way back to you."],
    [["celebration", "home", "milestone"], ["instability", "a home disturbed", "transience"], "Garlands between four poles. A pause to mark something built, before the next thing."],
    [["competition", "friction", "sparring"], ["conflict avoided", "inner conflict", "agreement"], "Five sticks, five directions. Energy that has not yet agreed on a target."],
    [["victory", "recognition", "homecoming"], ["fall from grace", "private success", "delay"], "The rider with the wreath, cheered. Being seen to have done it."],
    [["defence", "standing firm", "advantage"], ["overwhelm", "giving up ground", "exhaustion"], "On the high ground, holding it against six. Worth defending, and defensible."],
    [["swiftness", "news", "momentum"], ["delays", "frustration", "scattered action"], "Eight wands flying together. Things move all at once, after waiting."],
    [["resilience", "last defence", "persistence"], ["paranoia", "fatigue", "giving in"], "Bandaged and still standing. The strength that comes from having been through it."],
    [["burden", "responsibility", "the last stretch"], ["release", "delegation", "collapse"], "Carrying all ten, nearly home. Heavy because it matters."],
    [["enthusiasm", "exploration", "a message"], ["bad news", "immaturity", "fizzle"], "The page studying the sprouting staff. Curious, eager, not yet seasoned."],
    [["adventure", "impulse", "passion"], ["haste", "recklessness", "frustration"], "Off at a gallop in a salamander cloak. Energy that would rather move than plan."],
    [["warmth", "confidence", "magnetism"], ["jealousy", "demanding", "burnout"], "Sunflower and black cat, throne in the sun. Draws people without trying."],
    [["vision", "leadership", "boldness"], ["tyranny", "impulsiveness", "ruthlessness"], "The salamander biting its tail on the robe. Fire that has learned to rule."],
  ],
  Cups: [
    [["love", "new feeling", "overflow"], ["blocked feeling", "emptiness", "repression"], "The cup held out of the cloud, five streams falling. The heart opens."],
    [["partnership", "mutual attraction", "connection"], ["imbalance", "a breakup", "miscommunication"], "Two cups exchanged under the caduceus. Meeting as equals."],
    [["friendship", "celebration", "community"], ["gossip", "excess", "isolation"], "Three raised together in the harvest. Joy that is shared, so doubled."],
    [["apathy", "contemplation", "an offer ignored"], ["renewed interest", "acceptance", "stirring"], "Arms folded under the tree, the fourth cup offered. Not now."],
    [["loss", "grief", "regret"], ["acceptance", "moving on", "forgiveness"], "Three spilt, two standing behind. Grief that has not yet turned round."],
    [["nostalgia", "innocence", "a gift"], ["living in the past", "naivety", "unresolved childhood"], "Flowers in cups in a garden of childhood. A kindness from the past, or back to it."],
    [["choices", "illusion", "fantasy"], ["clarity", "a choice made", "temptation resisted"], "Seven cups in the clouds, each with a prize. Not all of them are real."],
    [["walking away", "seeking deeper", "letting go"], ["fear of leaving", "aimlessness", "a return"], "Eight stacked, the figure leaving under the moon. Enough is not enough."],
    [["contentment", "wish granted", "satisfaction"], ["smugness", "dissatisfaction", "greed"], "Arms folded before nine cups, well fed. The wish card."],
    [["harmony", "family", "lasting joy"], ["broken family", "disharmony", "a facade"], "Ten in the rainbow, children dancing. Home as it was meant to be."],
    [["a message of feeling", "creativity", "intuition"], ["emotional immaturity", "creative block", "escapism"], "The page with a fish in the cup, surprised. Feeling arriving as news."],
    [["romance", "charm", "an offer"], ["moodiness", "unrealistic", "disappointment"], "Slow horse, held cup, winged helmet. The proposal, delivered with grace."],
    [["compassion", "calm", "intuition"], ["insecurity", "codependence", "overwhelm"], "Throne at the sea's edge, the closed cup. Feeling held and understood."],
    [["emotional mastery", "diplomacy", "steadiness"], ["manipulation", "moodiness", "coldness"], "Throne on the open sea, unmoved. The heart governed, not suppressed."],
  ],
  Swords: [
    [["clarity", "breakthrough", "truth"], ["confusion", "brutality", "a clouded mind"], "One sword through the crown. The mind cuts clean."],
    [["stalemate", "a hard choice", "guarded"], ["indecision ends", "information released", "a lie exposed"], "Blindfolded with crossed swords by the sea. Holding off the decision."],
    [["heartbreak", "painful truth", "grief"], ["recovery", "forgiveness", "releasing pain"], "Three through the heart in the rain. It hurts because it is true."],
    [["rest", "retreat", "recovery"], ["restlessness", "burnout", "forced rest"], "The knight lying still in the chapel. Rest as strategy."],
    [["conflict", "hollow victory", "defeat"], ["reconciliation", "making amends", "an end to fighting"], "Gathering swords from those who left. Winning at a cost."],
    [["transition", "moving on", "passage"], ["stuck", "baggage", "resistance to change"], "The ferry to calmer water. Leaving, with what you carry."],
    [["strategy", "stealth", "getting away with it"], ["confession", "conscience", "caught"], "Tiptoeing from camp with five of seven. Clever, and maybe not wise."],
    [["restriction", "feeling trapped", "self-limiting"], ["release", "new perspective", "freedom"], "Bound and blindfolded, the swords around but not touching. The way out is there."],
    [["anxiety", "nightmare", "worry"], ["hope", "reaching out", "the worst passing"], "Awake at night, head in hands. The mind at three in the morning."],
    [["ending", "rock bottom", "betrayal"], ["recovery", "survival", "the end of the worst"], "Ten in the back under a dawn sky. Over, and so, from here, up."],
    [["curiosity", "vigilance", "new ideas"], ["gossip", "all talk", "scattered thinking"], "The page with the sword raised, wind in the hair. Quick, watchful, untested."],
    [["ambition", "directness", "speed"], ["recklessness", "aggression", "burnout"], "Charging into the wind. The idea pursued at full tilt."],
    [["clear judgement", "independence", "truth spoken"], ["coldness", "bitterness", "cruelty"], "Throne among clouds, sword upright, hand out. Honest, and expects the same."],
    [["authority of mind", "reason", "ethics"], ["manipulation", "abuse of power", "cold logic"], "Facing forward, sword slightly tilted. Truth ruled by principle."],
  ],
  Pentacles: [
    [["opportunity", "prosperity", "a seed"], ["missed chance", "scarcity", "poor planning"], "The coin held out of the cloud over the garden. Something real to be made."],
    [["juggling", "balance", "adaptability"], ["dropped balls", "overwhelm", "disorganisation"], "Two coins in the lemniscate, ships on the waves. Keeping it all in the air."],
    [["craft", "teamwork", "recognition"], ["lack of teamwork", "poor work", "no recognition"], "The mason, the monk, the architect at the arch. Skill meeting plan."],
    [["holding on", "security", "control"], ["generosity", "letting go", "financial insecurity"], "Clutching the coin, one underfoot, two under heel. Safe, and closed."],
    [["hardship", "exclusion", "worry"], ["recovery", "help accepted", "improvement"], "Two in the snow past the lit window. Help is near and unnoticed."],
    [["generosity", "fairness", "giving and receiving"], ["debt", "strings attached", "inequality"], "The scales in one hand, coins from the other. Balance in what flows."],
    [["patience", "assessment", "long-term view"], ["impatience", "poor investment", "no reward"], "Leaning on the hoe, looking at the vine. Waiting for what was planted."],
    [["diligence", "mastery", "detail"], ["perfectionism", "repetition", "lack of ambition"], "The apprentice at the bench, coin after coin. Skill built by doing it again."],
    [["independence", "luxury", "self-sufficiency"], ["over-reliance", "hustle", "superficiality"], "The falconer in the vineyard, alone and fine. Earned ease."],
    [["legacy", "wealth", "family"], ["loss of legacy", "family dispute", "fleeting success"], "Ten coins across the generations in the gate. What lasts past you."],
    [["study", "manifestation", "diligence"], ["procrastination", "no progress", "daydreaming"], "The page holding the coin up to the light. Learning the real."],
    [["reliability", "routine", "hard work"], ["boredom", "stagnation", "perfectionism"], "The still horse, the coin held out. Slow and never late."],
    [["nurture", "practicality", "abundance"], ["self-neglect", "imbalance", "smothering"], "Throne in the garden with the hare. Warmth made practical."],
    [["wealth", "security", "mastery"], ["greed", "materialism", "stubbornness"], "Vines on the robe, bull on the throne. Built it, keeps it, shares it."],
  ],
};

export const DECK: Card[] = [
  ...MAJORS.map(([name, upright, reversed, text, numeral], i) => ({
    id: `m${i}`,
    name,
    arcana: "major" as const,
    number: i,
    upright,
    reversed,
    text,
    glyph: numeral,
  })),
  ...(Object.keys(MINORS) as Suit[]).flatMap((suit) =>
    MINORS[suit].map(([upright, reversed, text], i) => ({
      id: `${suit[0].toLowerCase()}${i + 1}`,
      name: `${RANK_NAME[i + 1]} of ${suit}`,
      arcana: "minor" as const,
      number: i + 1,
      suit,
      upright,
      reversed,
      text,
      glyph: SUIT[suit].glyph,
    })),
  ),
];

export const SUIT_INFO = SUIT;

export type Spread = { key: string; name: string; blurb: string; positions: string[] };
export const SPREADS: Spread[] = [
  { key: "one", name: "One card", blurb: "A single answer, or the card of the day.", positions: ["The card"] },
  { key: "three", name: "Three cards", blurb: "Past, present, future; or situation, action, outcome.", positions: ["Past", "Present", "Future"] },
  { key: "cross", name: "Celtic cross", blurb: "The full ten-card reading.", positions: ["The heart of the matter", "What crosses it", "The root", "The recent past", "The crown, what could be", "The near future", "You, as you are", "Your surroundings", "Hopes and fears", "The outcome"] },
];

/** A small deterministic generator, so the same question on the same day draws the same cards. */
export function seededRandom(seed: string): () => number {
  let h = 2166136261;
  for (const ch of seed) {
    h ^= ch.charCodeAt(0);
    h = Math.imul(h, 16777619);
  }
  let a = h >>> 0 || 1;
  return () => {
    a ^= a << 13;
    a ^= a >>> 17;
    a ^= a << 5;
    return ((a >>> 0) % 1000003) / 1000003;
  };
}

export type Drawn = { card: Card; reversed: boolean; position: string };

export function draw(spread: Spread, seed: string, allowReversed: boolean): Drawn[] {
  const rnd = seededRandom(seed);
  const pool = [...DECK];
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  return spread.positions.map((position, i) => ({ card: pool[i], reversed: allowReversed && rnd() < 0.3, position }));
}
