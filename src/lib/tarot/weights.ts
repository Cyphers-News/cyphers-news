import type { Card, Drawn, Suit } from "./deck.ts";

/*
 * What each card weighs, and its own words for it. Before that a card
 * was good, mixed or hard, and every reversed card counted as mixed, so most
 * readings came out "Mixed".
 *
 * Every card has two sides, upright and reversed, and each side has:
 *  - a weight from -3 to 3, true to the card's own line (voice.ts), its advice
 *    (reading.ts) and tradition. A good card reversed is held back, not turned
 *    bad; a hard card reversed is easing off; a card that sits in the middle
 *    leans by its reversed words;
 *  - a headline, two to four words: the giant title of a reading whose key
 *    card it is, and no two sides share one;
 *  - its rating when it is the only card drawn: seven steps from a full yes to
 *    a full stop, in the words that fit this card;
 *  - what it brings, for Working for you and Watch out. A side that weighs 0
 *    has two edges, one for each list, in words of their own, so a bad word
 *    never stands as a plus.
 */

/** Weight, headline, one-card rating, and what it brings (or its good edge and its bad one). */
type Side = [weight: number, title: string, alone: string, brings: string | [good: string, bad: string]];

/** The Majors, 0 to XXI: [upright, reversed]. */
const MAJOR: [Side, Side][] = [
  [[2, "Pack light and go", "Green light", "a clean start"], [-1, "Mind the gap", "Slow down first", "something you're skipping over"]],
  [[2, "Permission granted", "Green light", "skills you've already got"], [-1, "Pick one trick", "Focus first", "talent going in all directions"]],
  [[1, "Shh, you've got this", "Leaning yes", "a quiet kind of knowing"], [-1, "Say the quiet part", "Talk first", "something left unsaid"]],
  [[2, "Soft life, full bloom", "Strong and steady", "plenty of room to grow"], [-1, "Water yourself first", "You first", "giving until you're empty"]],
  [[1, "Your house, your rules", "Careful yes", "somebody taking charge"], [-1, "Loosen the crown", "Ease up first", "holding the reins too tight"]],
  [[1, "Old school works", "Careful yes", "advice worth having"], [0, "Rip up the rulebook", "Depends on you", ["a chance to do it your way", "habits you never chose"]]],
  [[2, "All in, both feet", "All heart", "something worth committing to"], [-1, "On different pages", "Talk first", "values that don't line up"]],
  [[2, "Foot down, eyes forward", "Green light", "a strong push forward"], [-1, "Hands on the wheel", "Focus first", "energy going nowhere"]],
  [[2, "Calm beats loud", "Strong and steady", "courage that keeps its cool"], [-1, "Go easy on yourself", "You first", "doubting yourself"]],
  [[0, "Do not disturb", "Take a beat", ["some space of your own", "an answer that won't be rushed"]], [-1, "Come out, come out", "Talk first", "shutting people out"]],
  [[1, "Your turn's coming", "Leaning yes", "good timing"], [-1, "Go with the spin", "Let go first", "pushing against the tide"]],
  [[0, "The scales don't lie", "Depends on you", ["the truth on the table", "your own share in it"]], [-2, "Something's off here", "Not like this", "a deal that isn't straight"]],
  [[0, "Hang on a minute", "Take a beat", ["a whole new angle", "a wait you didn't plan"]], [-1, "Still buffering", "Get moving first", "waiting for the sake of it"]],
  [[0, "Out with the old", "Something ends first", ["space opening up", "something that's run its course"]], [-1, "Turn the page", "Let go first", "something you won't put down"]],
  [[2, "Slow pour, no spills", "Strong and steady", "a pace you can keep up"], [-1, "Turn it down", "Ease up first", "too much of everything"]],
  [[-2, "Chains you can slip", "Not like this", "a habit that's running the show"], [1, "Off the hook", "Past the worst", "a bad habit losing its grip"]],
  [[-3, "Plot twist", "Full stop", "something that has to go"], [-1, "Get ahead of it", "Get moving first", "cracks you've already noticed"]],
  [[3, "Brighter from here", "Full yes", "some faith in it again"], [-1, "Dimmed, not gone", "You first", "hope running low"]],
  [[-1, "Check it in daylight", "Facts first", "half the picture"], [1, "Not so scary now", "Past the worst", "a worry shrinking back to size"]],
  [[3, "Main-character sunshine", "Full yes", "warmth, and nothing to hide"], [1, "Sun behind a cloud", "Leaning yes", "a good thing, a bit muted"]],
  [[1, "That's your cue", "Leaning yes", "a second chance"], [-1, "Kinder to yourself, please", "You first", "putting yourself on trial"]],
  [[3, "You made it", "Full yes", "the whole thing coming together"], [0, "One last thing", "Almost home", ["a finish line in sight", "a job left half done"]]],
];

/** The Minors, Ace to King: [upright, reversed]. */
const MINOR: Record<Suit, [Side, Side][]> = {
  Wands: [
    [[2, "Strike the match", "Green light", "an idea with legs"], [-1, "Damp match, try again", "Get moving first", "waiting to feel ready"]],
    [[1, "World in your hand", "Leaning yes", "options in every direction"], [-1, "Too comfy to move", "Get moving first", "a comfort zone with a lock on it"]],
    [[2, "It's on its way", "Good things coming", "work that's about to pay off"], [-1, "Late, not lost", "Not quite yet", "things running behind"]],
    [[2, "Put the bunting up", "A clear win", "a proper milestone"], [-1, "Wobbly at home", "Not quite yet", "shaky foundations"]],
    [[-1, "Elbows out", "Talk first", "everyone talking at once"], [0, "Not worth the row", "Depends on you", ["an argument you can leave", "an itch to have the last word"]]],
    [[2, "Take a bow", "A clear win", "people noticing your work"], [-1, "Clap for yourself", "You first", "chasing approval"]],
    [[1, "Hold your ground", "Careful yes", "the upper hand"], [-1, "Let some hills go", "Ease up first", "saying yes to every fight"]],
    [[2, "Fast lane, windows down", "Green light", "news, and plenty of it"], [-1, "Everything at once", "Slow down first", "plans tripping over each other"]],
    [[0, "Last bit, keep going", "Almost home", ["the grit you've built up", "tired legs"]], [-2, "Running on fumes", "Step back", "going on when you should stop"]],
    [[-2, "Too many bags", "Step back", "more than one person can carry"], [0, "Hand it back", "Depends on you", ["a lighter week if you ask", "jobs you never agreed to"]]],
    [[1, "New toy energy", "Leaning yes", "beginner's luck"], [-1, "Less chat, more do", "Get moving first", "a plan that's still just chat"]],
    [[1, "Full gallop", "Careful yes", "plenty of fire"], [-1, "Whoa, easy there", "Slow down first", "mistakes made in a hurry"]],
    [[2, "All eyes on you", "Green light", "a room that warms to you"], [-1, "Guest list only", "You first", "everyone wanting a piece of you"]],
    [[2, "Your show now", "Green light", "people ready to follow you"], [-1, "Ears before orders", "Talk first", "pushing harder than you need to"]],
  ],
  Cups: [
    [[2, "Let the good in", "All heart", "a soft new beginning"], [-1, "Unscrew the lid", "Talk first", "what you haven't said yet"]],
    [[2, "It takes two", "All heart", "someone meeting you halfway"], [-1, "Not quite fifty-fifty", "Talk first", "one side doing all the work"]],
    [[2, "Call the group chat", "All heart", "friends in your corner"], [-1, "Leave the party early", "Ease up first", "a crowd that's wearing you out"]],
    [[0, "Look up, it's there", "Depends on you", ["something good within reach", "eyes on the wrong thing"]], [1, "Oh, hello again", "Leaning yes", "a flicker of interest"]],
    [[-2, "Not everything spilled", "Rough patch", "a loss that still stings"], [1, "Mop up, move on", "Past the worst", "making your peace with it"]],
    [[1, "Sweet old times", "Leaning yes", "a kindness from the past"], [-1, "That was then", "Let go first", "yesterday taking up today"]],
    [[0, "Too many tabs open", "Depends on you", ["room to dream", "shiny things that won't last"]], [1, "Pick one, relax", "Leaning yes", "the right one standing out"]],
    [[0, "You've outgrown it", "Something ends first", ["the nerve to want more", "leaving something behind"]], [-1, "Stay or go?", "Not quite yet", "one foot out of the door"]],
    [[3, "Wish granted", "Full yes", "getting what you asked for"], [-1, "Careful what you wish", "Not quite yet", "never quite being satisfied"]],
    [[3, "Happy ever now", "Full yes", "people who feel like home"], [-1, "Smiles for show", "Talk first", "what nobody's saying at the table"]],
    [[1, "Aw, for me?", "Leaning yes", "something small that makes you smile"], [-1, "Use your words", "Talk first", "hints nobody's picking up"]],
    [[2, "Butterflies and everything", "All heart", "a charming offer"], [-1, "Charming, but check", "Facts first", "sweet talk with no plan"]],
    [[2, "Lead with the heart", "Strong and steady", "a soft place to land"], [-1, "Not yours to fix", "You first", "soaking up everyone's mood"]],
    [[2, "Calm in the storm", "Strong and steady", "a steady hand"], [-2, "No guilt trips", "Not like this", "a sulk with an agenda"]],
  ],
  Swords: [
    [[2, "Clear as day", "Green light", "the truth in one line"], [-1, "Not so fast", "Facts first", "a guess dressed up as a fact"]],
    [[0, "Blindfold off", "Depends on you", ["two options still open", "a choice you keep dodging"]], [1, "Well, that settles it", "Leaning yes", "the missing piece"]],
    [[-2, "Not fine, that's okay", "Rough patch", "a hurt that needs saying"], [1, "It's getting lighter", "Past the worst", "the hurt starting to ease"]],
    [[0, "Properly off duty", "Take a beat", ["a proper breather", "plans that have to wait"]], [-1, "Close the laptop", "You first", "too many late nights"]],
    [[-2, "Nobody's winning here", "Not like this", "a win that costs too much"], [1, "Truce time", "Past the worst", "an olive branch"]],
    [[1, "Onwards, quietly", "Leaning yes", "some distance from it"], [-1, "Travel lighter", "Let go first", "baggage you could put down"]],
    [[-2, "Something's fishy", "Not like this", "somebody cutting corners"], [0, "Spill it first", "Depends on you", ["a clear conscience, if you want it", "a secret that won't keep"]]],
    [[-1, "Wiggle room", "Get moving first", "feeling boxed in"], [1, "Out you come", "Past the worst", "a way out, and you're on it"]],
    [[-2, "That's 3am talking", "Rough patch", "a worry on a loop"], [1, "Sun's coming up", "Past the worst", "the worry starting to lift"]],
    [[-3, "Up from here", "Full stop", "something that's properly over"], [1, "Back on your feet", "Past the worst", "strength coming back"]],
    [[1, "Ask another question", "Careful yes", "an eye for detail"], [-1, "Step away from send", "Slow down first", "words you can't take back"]],
    [[0, "Blunt but right", "Depends on you", ["the nerve to say it", "toes getting stepped on"]], [-2, "Hit the brakes", "Step back", "going in at full speed"]],
    [[1, "Say it straight", "Careful yes", "knowing where you stand"], [-1, "Warmer, same truth", "Ease up first", "a sharp tongue"]],
    [[1, "Facts over feelings", "Careful yes", "a fair, level head"], [-2, "Too clever by half", "Not like this", "someone playing games"]],
  ],
  Pentacles: [
    [[2, "Real thing, right here", "Green light", "something you can build on"], [-1, "Catch the next one", "Not quite yet", "leaving it too late"]],
    [[1, "Plates still spinning", "Careful yes", "being quick to adapt"], [-1, "Put a plate down", "Ease up first", "a diary with no gaps"]],
    [[2, "Dream team", "Strong and steady", "people who pull their weight"], [-1, "Team talk needed", "Talk first", "nobody quite in charge"]],
    [[0, "Tight grip", "Depends on you", ["a safety net", "holding on out of habit"]], [1, "Unclench a little", "Leaning yes", "room to be generous"]],
    [[-2, "Knock on the door", "Rough patch", "trying to manage on your own"], [1, "Come in, warm up", "Past the worst", "a door that's open"]],
    [[1, "Fair's fair", "Leaning yes", "kindness going both ways"], [-1, "Read the small print", "Facts first", "a favour with a price"]],
    [[1, "Don't dig it up", "Worth the wait", "roots you can't see yet"], [-1, "Wrong garden, maybe", "Not quite yet", "good effort in the wrong place"]],
    [[1, "Practice is paying", "Worth the wait", "hands that know the job"], [-1, "It's polished enough", "Get moving first", "chasing perfect"]],
    [[2, "Treat yourself, properly", "A clear win", "standing on your own two feet"], [-1, "Who's it for, though?", "Ease up first", "spending to impress"]],
    [[2, "Built to last", "Strong and steady", "a base for the long run"], [-1, "Sort it early", "Talk first", "a small thing getting bigger"]],
    [[1, "Open the notebook", "Worth the wait", "a subject worth your time"], [-1, "Start with five minutes", "Get moving first", "a to-do that keeps moving"]],
    [[1, "Tortoise wins again", "Worth the wait", "being someone to count on"], [-1, "Switch it up", "Get moving first", "living on autopilot"]],
    [[2, "Warm and sorted", "Strong and steady", "home comforts"], [-1, "Put the kettle on", "You first", "being last on your own list"]],
    [[2, "Solid as they come", "Strong and steady", "firm ground to stand on"], [-1, "Digging your heels in", "Ease up first", "pride at the wheel"]],
  ],
};

const pairOf = (card: Card): [Side, Side] => (card.arcana === "major" ? MAJOR[card.number] : MINOR[card.suit as Suit][card.number - 1]);
const sideOf = (card: Card, reversed: boolean): Side => pairOf(card)[reversed ? 1 : 0];

/** What a card weighs as it fell, from -3 (a hard stop) to 3 (wide open). */
export const weightOf = (card: Card, reversed: boolean): number => sideOf(card, reversed)[0];

/** The card's own headline, two to four words. */
export const headlineOf = (card: Card, reversed: boolean): string => sideOf(card, reversed)[1];

/** The rating when this is the only card drawn. */
export const aloneOf = (card: Card, reversed: boolean): string => sideOf(card, reversed)[2];

/** What the card brings: something good, something to watch, or both when it cuts both ways. */
export function bringsOf(card: Card, reversed: boolean): { good: string | null; bad: string | null } {
  const [weight, , , brings] = sideOf(card, reversed);
  if (Array.isArray(brings)) return { good: brings[0], bad: brings[1] };
  return weight > 0 ? { good: brings, bad: null } : { good: null, bad: brings };
}

/**
 * A hard card reversed: what it had hold of is letting go. And a good card
 * reversed: what it brings is there, but held back. Both go by the card's own
 * tag, which stands right under it on the page: a rating used to call the King
 * of Swords reversed "a good card, just held back" beside a tag that said
 * "Pushes back".
 */
export const isEasing = (d: Drawn): boolean => d.reversed && weightOf(d.card, false) < 0 && tagOf(d.card, true).key === "easing";
export const isHeld = (d: Drawn): boolean => d.reversed && weightOf(d.card, false) > 0 && tagOf(d.card, true).key === "held";

/** What a card's weight is called on the page: its tag, and the colour family it is shown in. */
export type Tag = { key: "open" | "backs" | "leans" | "easing" | "both" | "pause" | "held" | "careful" | "pushes" | "stop"; label: string };

const TAG: Record<Tag["key"], string> = {
  open: "Wide open",
  backs: "Backs you",
  leans: "Leans your way",
  easing: "Easing off",
  both: "Cuts both ways",
  pause: "On pause",
  held: "Held back",
  careful: "Go careful",
  pushes: "Pushes back",
  stop: "Hard stop",
};

/** The three cards that ask you to wait rather than to choose: the Hermit, the Hanged Man, the Four of Swords. */
const WAITING = new Set(["m9", "m12", "s4"]);

/** The tag a card gets for how it fell. */
export function tagOf(card: Card, reversed: boolean): Tag {
  const w = weightOf(card, reversed);
  const up = weightOf(card, false);
  const key = ((): Tag["key"] => {
    if (w >= 3) return "open";
    if (w === 2) return "backs";
    // the Four of Pentacles reversed is a grip loosening, so it eases like the hard cards do
    if (w === 1) return reversed && (up < 0 || card.id === "p4") ? "easing" : "leans";
    // the World reversed is a finish line held back by one last thing; the rest of the noughts have two edges
    if (w === 0) return !reversed && WAITING.has(card.id) ? "pause" : reversed && card.id === "m21" ? "held" : "both";
    if (w === -1) {
      if (reversed) return up < 0 ? "pushes" : "held";
      // the Moon hides things rather than fighting you
      return card.id === "m18" ? "careful" : "pushes";
    }
    return w === -2 ? "pushes" : "stop";
  })();
  return { key, label: TAG[key] };
}
