import type { Card, Drawn } from "./deck.ts";
import { aloneOf, isEasing, isHeld, tagOf, weightOf, type Tag } from "./weights.ts";

/*
 * What a reading is called and how it scores. It names the SHAPE of the
 * reading: where the good cards and the hard ones fell, first to last, and
 * says in one line which cards make it so. Worked out only from the cards'
 * weights (weights.ts) in their places, so the same cards in the same places
 * always read the same.
 *
 * The name goes by where the cards fell and the score by what they add up to,
 * so a shape is only used where the score says the same thing: a yes-or-no
 * question could read "Yes" beside "Time for a new plan".
 *
 * Each shape has several first and last lines for the down low (reading.ts),
 * picked by the cards themselves, never at random.
 */

/** Which way it leans, for its colour and for a yes-or-no question: yes, not yet, no. */
export type Tone = "go" | "wait" | "stop";

export type Rating = {
  key: string;
  /** what the reading is called by: "Rough start, strong finish" */
  name: string;
  /** why, in one line, naming the cards that make it so */
  line: string;
  /** out of ten, whole or half */
  score: number;
  tone: Tone;
  /** the down low's first and last words */
  open: string;
  close: string;
};

/** The places that weigh most in each spread, most important first: the first is the key card, and all count double in the score. */
export const KEY_PLACES: Record<string, number[]> = {
  one: [0],
  three: [2, 1],
  cross: [9, 0, 6, 1, 5],
};

/* ---- saying a card ---- */

/** "the Six of Cups", "The Tower", "Strength", with "reversed" after it when it fell that way. */
export const articleOf = (c: Card): string => (c.arcana === "minor" || c.name.startsWith("Wheel") ? "the " : "");
export const say = (d: Drawn): string => `${articleOf(d.card)}${d.card.name}${d.reversed ? " reversed" : ""}`;
const cap = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);
const Say = (d: Drawn) => cap(say(d));
/** The card without "reversed", for a sentence that says as much already ("a hard card letting go", "held back"). */
const bare = (d: Drawn): string => `${articleOf(d.card)}${d.card.name}`;
/** "A", "A and B", "A, B and C". */
export function andList(words: string[]): string {
  return words.length <= 1 ? words.join("") : `${words.slice(0, -1).join(", ")} and ${words[words.length - 1]}`;
}

/** One of several lines, chosen by the cards and how they fell: the same cards always pick the same one. */
export function pickBy(cards: Drawn[], lines: readonly string[], salt = ""): string {
  let h = 2166136261;
  for (const ch of salt + cards.map((d) => `${d.card.id}${d.reversed ? "r" : "u"}`).join()) {
    h ^= ch.charCodeAt(0);
    h = Math.imul(h, 16777619);
  }
  // the low bits of this kind of sum are the least stirred, so fold the high ones in
  return lines[((h ^ (h >>> 15)) >>> 0) % lines.length];
}

/* ---- the score ---- */

/**
 * How far one step of weight moves the score. Cards in a bigger spread pull
 * against each other, so ten cards that lean a little already say a lot: the
 * more cards, the finer the scale, or every Celtic Cross would score 5 or 6.
 */
const stepFor = (n: number) => 1.5 * (n >= 10 ? 2 : n >= 5 ? 1.6 : n >= 2 ? 1.3 : 1);

/** Out of ten, from 1 to 10 in halves: the average weight, key places counting double. */
export function scoreOf(spreadKey: string, cards: Drawn[]): number {
  const keys = new Set(KEY_PLACES[spreadKey] ?? []);
  let sum = 0;
  let all = 0;
  cards.forEach((d, i) => {
    const w = keys.has(i) ? 2 : 1;
    sum += weightOf(d.card, d.reversed) * w;
    all += w;
  });
  const raw = 5.5 + (all ? sum / all : 0) * stepFor(cards.length);
  return Math.min(10, Math.max(1, Math.round(raw * 2) / 2));
}

export const toneOf = (score: number): Tone => (score >= 6.5 ? "go" : score <= 3.5 ? "stop" : "wait");

/* ---- the shapes ---- */

type Shape = { name: string; open: string[]; close: string[] };

const SHAPES = {
  // three cards, and any spread where these come first
  worst: {
    name: "The worst is behind you",
    open: ["You're through the worst of it.", "Hard cards, all letting go. That's a good sign.", "It's been heavy, and it's getting lighter."],
    close: ["Keep walking, and don't look back for long.", "Let it go, and let people help."],
  },
  chapterGood: {
    name: "A big chapter, and a good one",
    open: ["This is a big one, and it's on your side.", "Proper turning-point energy, the good kind.", "Big life stuff here, and it likes you."],
    close: ["Make room for it, it's not a small thing.", "Take it seriously, and enjoy it."],
  },
  chapterTurn: {
    name: "A big chapter, turning",
    open: ["This is bigger than a busy week.", "Something large is turning over.", "Big cards, so this one matters."],
    close: ["Give it the time it deserves.", "Don't rush a thing this size."],
  },
  chapterHard: {
    name: "A big chapter, and a hard one",
    open: ["This is a big one, and it isn't easy.", "Heavy cards, so let's take it slowly.", "A lot is shifting under you at once."],
    close: ["Go gently, big things take their time.", "You don't have to do all of it this week."],
  },
  handbrake: {
    name: "Good cards, handbrake on",
    open: ["The good stuff is here, it's just stuck.", "Nothing's wrong with the car. The handbrake's on.", "You've got good cards facing the wrong way."],
    close: ["Release one thing and the rest starts rolling.", "Fix what's blocking you and it moves."],
  },
  onHold: {
    name: "On hold, not over",
    open: ["Good cards, and all of them waiting.", "It's all here, and none of it's moving yet.", "Everything good in this one is stuck in a queue."],
    close: ["Find the one thing they're all waiting for.", "Free up one of them and the others follow."],
  },
  slowGood: {
    name: "Slow now, good later",
    open: ["It's slow going, and it does get there.", "Patience. The good part is at the end.", "Sticky now, smooth later."],
    close: ["Don't quit in the slow bit.", "Keep it ticking over and let it come."],
  },
  easier: {
    name: "Getting easier",
    open: ["This gets easier from here.", "The grip is loosening and the road is clear.", "Something hard is letting go, and nothing else is in the way."],
    close: ["Leave the heavy thing where it is and walk on.", "Enjoy having your hands free."],
  },
  rising: {
    name: "Good, and getting better",
    open: ["It starts well and keeps climbing.", "Each card is at least as good as the last.", "This is going the right way, and picking up speed."],
    close: ["Keep doing what you're doing, just more of it.", "Stay on this road."],
  },
  settling: {
    name: "Big start, steady finish",
    open: ["A big start that settles into something steady.", "The fireworks come first, then the good ordinary bit.", "It opens loud and ends calm, and that's fine."],
    close: ["Enjoy the start, then look after it.", "Steady is a good place to land."],
  },
  moment: {
    name: "Your moment is now",
    open: ["This is the good bit, right now.", "Look up: you're standing in the best part.", "The strongest card here is today's."],
    close: ["Use it while it's warm.", "Don't save it for later."],
  },
  bothEnds: {
    name: "Good at both ends",
    open: ["Good behind you, good in front, quiet in between.", "It goes a bit flat, then it picks up again.", "A breather in the middle, and nothing to worry about."],
    close: ["Ride out the quiet part.", "Rest now, you'll want the energy."],
  },
  quiet: {
    name: "Quietly on your side",
    open: ["No drama, just a gentle push your way.", "Quiet good news, three times over.", "Nothing flashy, all of it useful."],
    close: ["Small steps will do it.", "Keep it simple and keep going."],
  },
  lined: {
    name: "Everything lines up",
    open: ["Everything here is on your side.", "Three strong cards. That doesn't happen every day.", "You couldn't ask for much more than this."],
    close: ["So go, properly.", "Don't overthink it, use it."],
  },
  strongFinish: {
    name: "Rough start, strong finish",
    open: ["It starts bumpy and ends somewhere good.", "The hard part is the part you've already done.", "Rough at the beginning, and worth it."],
    close: ["Keep going, the ending's on your side.", "Don't let the start put you off the finish."],
  },
  onTheUp: {
    name: "Rough start, on the up",
    open: ["It began badly and it's turning round.", "You're past the dip and heading up.", "A shaky start, then things begin to work."],
    close: ["Keep it gentle and keep it going.", "Small wins now, bigger ones after."],
  },
  wobble: {
    name: "One wobble in the middle",
    open: ["Good road, one pothole.", "It's only wobbly in the middle, and you're in the middle.", "Don't judge this one by today."],
    close: ["Get over this bit and it opens up.", "Fix the wobble, keep the plan."],
  },
  carefulEnd: {
    name: "Strong start, careful ending",
    open: ["It's going well, so mind the last step.", "Strong so far, with a catch at the end.", "You've got momentum. Save some care for the finish."],
    close: ["Finish it as carefully as you started it.", "Slow down before the last corner."],
  },
  climb: {
    name: "Long climb, good view",
    open: ["It's uphill, and there's a view at the top.", "This takes work, and the work pays.", "Two slow ones, then the one you're waiting for."],
    close: ["Keep climbing, it's closer than it looks.", "Rest when you need to, just don't turn back."],
  },
  spell: {
    name: "A good spell, use it",
    open: ["Right now is your window.", "There's a gap in the clouds, and you're under it.", "Today's card is the good one, so use today."],
    close: ["Do the important thing while it's easy.", "Don't wait for a better week."],
  },
  digIn: {
    name: "Bright start, now dig in",
    open: ["It began so well. Now comes the work.", "The easy part's done, and that's all right.", "A lovely start, then it asks more of you."],
    close: ["Go back to what made the start work.", "Less speed, more care."],
  },
  wrongTurn: {
    name: "Good start, wrong turn",
    open: ["It began well, then it drifted.", "You had it at the beginning.", "The start was right. Something after it wasn't."],
    close: ["Go back to where it was working.", "Retrace your steps and try the other way."],
  },
  tooMuch: {
    name: "Too much for one go",
    open: ["There's too much on this pile right now.", "This is a lot to carry in one trip.", "It won't always be this heavy, but it is today."],
    close: ["Take half of it off before you pick it up.", "Split it up, then start with the lightest bit."],
  },
  uphill: {
    name: "Uphill all the way",
    open: ["Not going to sugar-coat it: this is a slog.", "This one's hard going, from end to end.", "Everything here is asking you to slow down."],
    close: ["Pick one thing to fix and leave the rest.", "Ease off, sort the first snag, then look again."],
  },
  regroup: {
    name: "Stop and regroup",
    open: ["Okay, stop for a minute.", "This isn't the week to push.", "That's a lot at once, so be kind to yourself."],
    close: ["Smallest fix first.", "Get some help with it, you don't have to carry this alone."],
  },
  slowStart: {
    name: "Slow start, good road",
    open: ["It took its time, and now it's moving.", "An undecided start, and a good road after it.", "It took a while to get going, and it's worth it."],
    close: ["Stay on it, it's only just warming up.", "Trust the pace."],
  },
  oneCall: {
    name: "One decision from good",
    open: ["There's one decision between you and the good bit.", "Good on both sides, with a choice in the middle.", "You're at the fork, and the road after it is good."],
    close: ["Make the call and it moves.", "Pick, then don't look back."],
  },
  openEnd: {
    name: "Going well, ending open",
    open: ["It's going well, and the ending's still yours to write.", "Good so far, then a question mark.", "The first part's on your side. The last part is up to you."],
    close: ["Write the ending you want.", "Stay awake for the last bit."],
  },
  tipping: {
    name: "Tipping your way",
    open: ["It's messy, and it's tipping your way.", "Not tidy, but it lands well.", "A wobbly road with a decent end."],
    close: ["Keep your eye on where it's going.", "Don't get stuck on the messy part."],
  },
  lastStep: {
    name: "Watch the last step",
    open: ["It's undecided, with a catch at the end.", "Fine so far, but look where you're putting your feet.", "The last step is the one to plan for."],
    close: ["Plan the ending before you get there.", "Check the last step twice."],
  },
  split: {
    name: "Split down the middle",
    open: ["Some for, some against, and the last word is yours.", "It's an even match, and you're the referee.", "This one's balanced on the edge of a table."],
    close: ["Give your weight to the side you want.", "Nobody else can call this for you."],
  },
  headStart: {
    name: "Open, with a head start",
    open: ["It's wide open, and you've got a head start.", "Nothing's decided, and one card already likes you.", "Two question marks and one good answer."],
    close: ["Build on the good card.", "Start with what's already working."],
  },
  goCareful: {
    name: "Open, so go careful",
    open: ["Nothing's decided, so don't rush it.", "Two question marks and one warning.", "It's still open, and it wants a careful hand."],
    close: ["Sort the warning first, then choose.", "Take it slowly and it stays open."],
  },
  toPlayFor: {
    name: "All still to play for",
    open: ["Nothing is settled, and that's the good news.", "Three question marks, and you've got the pen.", "It could go anywhere from here."],
    close: ["Decide what you want, then act like it.", "Your move."],
  },
  headwind: {
    name: "More push than pull",
    open: ["There's more against this than for it right now.", "It's leaning away from you, but it isn't shut.", "A bit of a headwind here."],
    close: ["Take the pressure off one side of it.", "Shrink the plan, keep the goal."],
  },
  // the Celtic Cross: its heart, its near future and its outcome
  through: {
    name: "Good from the heart out",
    open: ["It's good at the heart and good at the end.", "This holds together all the way through.", "Strong where it counts, from the middle to the finish."],
    close: ["Trust it and keep going.", "You're building on something real."],
  },
  bestLast: {
    name: "Good, with the best to come",
    open: ["It's good at the centre and better at the end.", "This one saves the best for last.", "A good heart, and an ending that beats it."],
    close: ["Don't rush it, the best part's at the back.", "Stay with it, it pays off as it goes."],
  },
  firm: {
    name: "Solid where it counts",
    open: ["The places that matter are all with you.", "It's good now, good soon and good at the end.", "This one stands on its own feet."],
    close: ["Lean on it, it'll hold.", "You can put your weight on this one."],
  },
  clearRoad: {
    name: "Nothing in the way",
    open: ["Ten cards, and not one of them is against you.", "You don't see this often: the whole road's clear.", "Everything here is with you or waiting for you."],
    close: ["So what are you waiting for?", "Off you go, then."],
  },
  aWait: {
    name: "Good, with a wait in it",
    open: ["Good now, good later, and a gap between the two.", "There's a slow bit coming, and it's worth sitting through.", "Nearly there, with one bend you can't see round."],
    close: ["Let the gap be a gap.", "Use the wait for something nice."],
  },
  oneThing: {
    name: "Good, with one thing in the way",
    open: ["The important parts are with you, bar one.", "There's one card standing in the doorway.", "It's good news with a single snag."],
    close: ["Move the one thing and it runs by itself.", "Don't fight all of it, just that."],
  },
  tender: {
    name: "Tender now, good later",
    open: ["The middle of this is sore, and it gets better.", "It hurts at the centre and ends somewhere good.", "Start with the sore bit, because the rest is kind."],
    close: ["Be gentle with the heart of it.", "Look after the sore part and let the rest come."],
  },
  bump: {
    name: "A bump, then it lands",
    open: ["A good heart, a good ending and one bump between them.", "There's a bump coming, and you clear it.", "Brace a little. It still lands well."],
    close: ["Slow down for the bump, not for good.", "See it coming and it's half the size."],
  },
  mindEnd: {
    name: "Good now, mind the ending",
    open: ["It's good at the heart, so change where it's heading.", "Right now is fine. The ending needs a hand.", "Strong middle, shaky last page."],
    close: ["Change one thing now and the ending changes too.", "The last card is a warning, not a verdict."],
  },
  longWay: {
    name: "The long way to good",
    open: ["It's the long way round, and it gets there.", "Hard now, hard for a bit, then good.", "The ending is the reason to keep going."],
    close: ["Keep the ending in sight.", "Pace yourself, this one's a walk."],
  },
  hardRoad: {
    name: "Good heart, hard road",
    open: ["The heart of this is good. The road isn't.", "What you want is right. How you're getting there needs work.", "Good reasons, rough conditions."],
    close: ["Keep the reason, change the route.", "Protect the good part while you sort the rest."],
  },
  brightSpell: {
    name: "A bright spell, not the fix",
    open: ["Something nice is coming, and it won't fix everything.", "Enjoy the good stretch and keep working underneath.", "There's sunshine on the way, and the roof still leaks."],
    close: ["Use the good spell to sort the hard part.", "Mend the roof while it's dry."],
  },
  newPlan: {
    name: "Time for a new plan",
    open: ["The plan as it stands isn't working.", "Same road, same place. Try another one.", "The cards are fairly clear: change something."],
    close: ["Change one big thing, not ten small ones.", "Nothing here is fixed, so move something."],
  },
  unsureGood: {
    name: "Unsure now, good ending",
    open: ["It's undecided today and it ends well.", "The middle's a question mark. The ending isn't.", "You can't see it from here, and it's good."],
    close: ["Keep going until you can see it.", "Let it be unsure for now."],
  },
  yourEnding: {
    name: "The ending's still yours",
    open: ["The last card hasn't made up its mind.", "This one ends however you end it.", "There's no fixed ending here, so make one."],
    close: ["Choose the ending, then walk towards it.", "What you do next is the answer."],
  },
  tightens: {
    name: "Open now, careful later",
    open: ["It's open now and tighter at the end.", "There's room to move, and you'll want it.", "Today is flexible. The ending isn't, yet."],
    close: ["Use the room while you have it.", "Make the change early."],
  },
  worthIt: {
    name: "Worth it in the end",
    open: ["The road's rough and the ending's good.", "Most of this is work, and the work gets you somewhere.", "It's not an easy one, and it's not for nothing."],
    close: ["Take breaks, and don't lose sight of the end.", "Do it in small pieces."],
  },
  mostlyGood: {
    name: "Mostly good, mind the finish",
    open: ["Most of this is with you, bar the last page.", "Lots of good here, and one ending to sort out.", "You've got plenty on your side. Use it on the ending."],
    close: ["Fix the ending while everything else is going well.", "Spend some of that good luck on the last step."],
  },
  plenty: {
    name: "Plenty to work with",
    open: ["The ending needs a hand, and you've got plenty of hands.", "There's more than enough here to change how it ends.", "Good odds, one awkward last page."],
    close: ["Put the good cards to work on the ending.", "Sort the last bit while the rest is going your way."],
  },
  // an old reading laid in some other number of places
  mostlyWith: {
    name: "Mostly on your side",
    open: ["There's more here for you than against you.", "On the whole, this likes you."],
    close: ["Go with the good ones.", "Keep doing what's working."],
  },
  mostlyAgainst: {
    name: "Mostly uphill",
    open: ["There's more here against you than for you.", "On the whole, this is hard going."],
    close: ["Slow down and sort one thing.", "Take the smallest fix first."],
  },
} satisfies Record<string, Shape>;

type ShapeKey = keyof typeof SHAPES;
type Found = { key: ShapeKey; line: string };

const sign = (w: number) => (w > 0 ? 1 : w < 0 ? -1 : 0);
const w = (d: Drawn) => weightOf(d.card, d.reversed);

/** What a card is doing, in the words of its own tag. */
const DOES: Record<Tag["key"], string> = {
  open: "is wide open",
  backs: "backs you",
  leans: "leans your way",
  easing: "is easing off",
  both: "cuts both ways",
  pause: "is on pause",
  held: "is held back",
  careful: "says go careful",
  pushes: "pushes back",
  stop: "is a hard stop",
};
const tagKey = (d: Drawn) => tagOf(d.card, d.reversed).key;
const does = (d: Drawn) => DOES[tagKey(d)];
/** The same for several cards that are not with you: "push back", or "push back or are held back" when there is some of each. */
function theyDo(cards: Drawn[]): string {
  const keys = new Set(cards.map(tagKey));
  const ways = [keys.has("pushes") || keys.has("stop") ? "push back" : "", keys.has("careful") ? "say go careful" : "", keys.has("held") ? "are held back" : ""].filter(Boolean);
  return andList(ways).replace(" and ", " or ");
}

const NUMBER = ["None", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine", "All"];
/** "Six of the ten". */
const ofTen = (n: number) => `${NUMBER[n]} of the ten`;
/** How many of the cards, to begin a sentence with: "Two", or "Every card" when it is all of them. */
export const countOf = (n: number, total: number) => (n === total ? "Every card" : (NUMBER[n] ?? String(n)));
/** The one that pulls hardest, either way: the one to name when there are too many to name. */
const loudest = (cards: Drawn[]) => [...cards].sort((x, y) => Math.abs(w(y)) - Math.abs(w(x)))[0];

/*
 * The line under each name: one line, so it names the card that decides it
 * and counts or places the others ("the first two"). All of them named, it
 * ran to four lines on a phone, and the down low names them all anyway.
 */

/** Mostly Majors, whatever they weigh: a big chapter, told apart by the score and by where it ends. */
function chapter(end: Drawn, score: number, how: string): Found {
  const tone = toneOf(score);
  if (tone === "go") {
    if (w(end) >= 0) return { key: "chapterGood", line: `${how}, and they lean your way, with ${say(end)} at the end.` };
    return { key: "chapterTurn", line: `${how}, mostly with you. ${Say(end)} at the end asks for care.` };
  }
  if (tone === "stop") {
    if (w(end) <= 0) return { key: "chapterHard", line: `${how}, and it's hard going, down to ${say(end)} at the end.` };
    return { key: "chapterTurn", line: `${how}, and it's hard going until ${say(end)} at the end.` };
  }
  return { key: "chapterTurn", line: `${how}, and they pull both ways, with ${say(end)} at the end.` };
}

/** Three cards, first to last. The patterns that say the most about a reading come first. */
function threeShape(cards: Drawn[], score: number): Found {
  const [a, b, c] = cards;
  const easing = cards.filter(isEasing);
  const held = cards.filter(isHeld);
  if (easing.length >= 2 && cards.every((d) => w(d) >= 0)) return { key: "worst", line: `${cap(andList(easing.map(bare)))} are hard cards letting go.` };
  if (cards.every((d) => d.card.arcana === "major")) return chapter(c, score, "All three are Major Arcana");
  if (held.length === 3) return { key: "onHold", line: `All three are good cards held back, ending on ${say(c)}.` };
  if (held.length === 2 && w(c) > 0) return { key: "slowGood", line: `The first two are held back for now. ${Say(c)} is where it frees up.` };
  // only while nothing else is in the way: with the Tower as the third card the handbrake is not the trouble
  if (held.length === 2 && cards.every((d) => isHeld(d) || w(d) >= 0)) return { key: "handbrake", line: `${cap(andList(held.map(bare)))} are good cards, just held back.` };

  const s = cards.map((d) => sign(w(d)));
  if (easing.length === 1 && s.every((x) => x >= 0)) return { key: "easier", line: `${cap(bare(easing[0]))} is a hard card letting go, and nothing else pushes back.` };

  const plus = cards.filter((d) => w(d) > 0);
  const minus = cards.filter((d) => w(d) < 0);
  const open = cards.filter((d) => w(d) === 0);
  const [wa, wb, wc] = cards.map(w);

  if (plus.length === 3) {
    if (Math.min(wa, wb, wc) >= 2) return { key: "lined", line: `All three are firmly on your side, and it ends on ${say(c)}.` };
    if (wa === wb && wb === wc) return { key: "quiet", line: `All three lean your way, gently, and it ends on ${say(c)}.` };
    if (wb > wa && wb > wc) return { key: "moment", line: `All three are with you, and ${say(b)} is the strongest, right now.` };
    if (wb < wa && wb < wc) return { key: "bothEnds", line: `All three are with you. ${Say(b)} is just the quieter stretch.` };
    if (wc > wa) return { key: "rising", line: `All three are with you, and it builds to ${say(c)}.` };
    return { key: "settling", line: `${Say(a)} is the big start, and the other two keep it steady.` };
  }
  if (minus.length === 3) {
    if (wa + wb + wc <= -5) return { key: "regroup", line: `All three ${theyDo(cards)}, ending on ${say(c)}. Breathe first, then start small.` };
    return { key: "uphill", line: `All three ${theyDo(cards)}, ending on ${say(c)}.` };
  }
  if (open.length === 3) return { key: "toPlayFor", line: `${cards.every((d) => tagKey(d) === "both") ? "All three cut both ways" : "None of the three has settled yet"}, and it ends on ${say(c)}: what you do decides it.` };

  if (plus.length === 2 && minus.length === 1) {
    if (minus[0] === a) {
      if (wb + wc >= 4 || wc === 3) return { key: "strongFinish", line: `${Say(a)} is behind you, and it ends well on ${say(c)}.` };
      return { key: "onTheUp", line: `${Say(a)} ${tagKey(a) === "held" ? "held it up" : "made it hard"}, and ${say(c)} turns it round.` };
    }
    if (minus[0] === b) return { key: "wobble", line: `The first and the last are with you. ${Say(b)} is the wobble, right now.` };
    return { key: "carefulEnd", line: `The first two are with you. ${Say(c)} is where to slow down.` };
  }
  const tone = toneOf(score);
  if (minus.length === 2 && plus.length === 1) {
    // the good card is there, and the other two outweigh it: then its place is not what the reading is about
    if (tone === "stop") {
      if (plus[0] === a) return { key: "wrongTurn", line: `${Say(a)} gave you a good start. After that, both cards ${theyDo(minus)}.` };
      if (plus[0] === b) return { key: "headwind", line: `${Say(b)} is the good one, and the cards on either side of it outweigh it.` };
      return { key: "tooMuch", line: `The first two outweigh the good at the end. ${Say(c)} says it won't stay this heavy.` };
    }
    if (plus[0] === a) return { key: "digIn", line: `${Say(a)} gave you a good start. The other two are where the work is.` };
    if (plus[0] === b) return { key: "spell", line: `${Say(b)} is the good one. The cards on either side ${theyDo(minus)}.` };
    return { key: "climb", line: `The first two ${theyDo(minus)}, then ${say(c)} opens it up.` };
  }
  // what the undecided cards of a reading are waiting for: you, or only time
  const waiting = open.every((d) => tagKey(d) === "both") ? "are waiting on your choice" : "haven't settled yet";
  if (plus.length === 2) {
    if (open[0] === a) return { key: "slowStart", line: `${Say(a)} could have gone either way. The other two are on your side.` };
    if (open[0] === b) {
      // a card that asks you to wait is a rest between two good ones, not a decision to hurry
      if (tagKey(b) === "pause") return { key: "bothEnds", line: `The first and the last are with you. ${Say(b)} is the pause in between.` };
      return { key: "oneCall", line: `The first and the last are with you. ${Say(b)} is ${tagKey(b) === "both" ? "the decision" : "the loose end"} in between.` };
    }
    return { key: "openEnd", line: `The first two are with you. ${Say(c)} could still go either way.` };
  }
  if (minus.length === 2) return { key: "headwind", line: `Two of the three ${theyDo(minus)}, and ${say(open[0])} ${does(open[0])}.` };
  if (open.length === 2) {
    if (plus.length) return { key: "headStart", line: `${Say(plus[0])} is with you. The other two ${waiting}.` };
    return { key: "goCareful", line: `${Say(minus[0])} ${does(minus[0])}. The other two ${waiting}.` };
  }
  // one of each: where it ends decides the name, and where the end is open, whichever of the others is stronger
  if (plus[0] === c) return { key: "tipping", line: `One against, one undecided, and it still ends on ${say(c)}.` };
  if (minus[0] === c) return { key: "lastStep", line: `One is with you, one is undecided, and it ends on ${say(c)}.` };
  if (tone === "go") return { key: "openEnd", line: `${Say(plus[0])} outweighs ${say(minus[0])}. ${Say(c)} could still go either way.` };
  if (tone === "stop") return { key: "headwind", line: `${Say(minus[0])} outweighs ${say(plus[0])}, and ${say(c)} ${does(c)}.` };
  return { key: "split", line: `One for, one against, and ${say(c)} hasn't made up its mind.` };
}

/** The Celtic Cross: read by its heart, its near future and its outcome, with an eye on what crosses it and on what all ten add up to. */
function crossShape(cards: Drawn[], score: number): Found {
  const tone = toneOf(score);
  const end = cards[9];
  const easing = cards.filter(isEasing);
  const held = cards.filter(isHeld);
  const majors = cards.filter((d) => d.card.arcana === "major");
  if (tone !== "stop") {
    if (easing.length >= 3 && w(end) >= 0) return { key: "worst", line: `${ofTen(easing.length)} are hard cards letting go, ${bare(loudest(easing))} among them.` };
    if (held.length >= 5) return { key: "handbrake", line: `${ofTen(held.length)} are good cards held back, ${bare(loudest(held))} among them.` };
  }
  if (majors.length >= 5) return chapter(end, score, `${ofTen(majors.length)} are Major Arcana`);

  const minus = cards.filter((d) => w(d) < 0);
  const o = sign(w(end));
  if (o === 0) return { key: tone === "go" ? "openEnd" : "yourEnding", line: `${Say(end)} at the end ${does(end)}: what you do decides it.` };
  return o > 0 ? endsWell(cards, minus, tone, score) : endsHard(cards, minus, tone);
}

/** A cross whose outcome is on your side: how it gets there. */
function endsWell(cards: Drawn[], minus: Drawn[], tone: Tone, score: number): Found {
  const [heart, crossing] = cards;
  const near = cards[5];
  const end = cards[9];
  // the ending says one thing and the other nine another: the name has to hold both, or it would fight its own score
  if (tone === "stop") return { key: "tooMuch", line: `${ofTen(minus.length)} ${theyDo(minus)}. ${Say(end)} at the end says it won't stay this heavy.` };
  if (score < 5) return { key: "worthIt", line: `${ofTen(minus.length)} ${theyDo(minus)}, and it still ends on ${say(end)}.` };
  if (minus.length === 0 && cards.filter((d) => w(d) > 0).length >= 9) return { key: "clearRoad", line: `Not one of the ten is against you, and it ends on ${say(end)}.` };

  const [h, x, n, o] = [heart, crossing, near, end].map(w);
  if (h === 0) return { key: "unsureGood", line: `${Say(heart)} ${does(heart)} for now, but it ends on ${say(end)}.` };
  if (h < 0) {
    if (n >= 0) return { key: "tender", line: `${Say(heart)} is the sore point, and it still ends well on ${say(end)}.` };
    return { key: "longWay", line: `The heart and the near future are hard going, and it still ends on ${say(end)}.` };
  }
  if (n < 0) return { key: "bump", line: `Good at the heart and good at the end. ${Say(near)} is the bump between.` };
  if (n === 0) return { key: tagKey(near) === "both" ? "oneCall" : "aWait", line: `Good at the heart and good at the end. ${Say(near)} in between ${does(near)}.` };
  if (x < 0) return { key: "oneThing", line: `The places that count are with you. ${Say(crossing)} is the one in the way.` };
  if (o > h) return { key: "bestLast", line: `${Say(heart)} is good at the heart, and ${say(end)} at the end is stronger still.` };
  if (o === h) return { key: "firm", line: `${Say(heart)} at the heart and ${say(end)} at the end, with nothing in the way between them.` };
  return { key: "through", line: `Good from ${say(heart)} at the heart to ${say(end)} at the end.` };
}

/** A cross whose outcome is against you as it stands: whether the rest makes up for it, and what is still good. */
function endsHard(cards: Drawn[], minus: Drawn[], tone: Tone): Found {
  const heart = cards[0];
  const near = cards[5];
  const end = cards[9];
  const [h, n] = [heart, near].map((d) => sign(w(d)));
  if (tone === "go") {
    const withYou = `${ofTen(cards.filter((d) => w(d) > 0).length)} are with you.`;
    if (h > 0) return { key: "mostlyGood", line: `${withYou} ${Say(end)} at the end is the one to plan for.` };
    return { key: "plenty", line: `${withYou} Use them on ${say(end)} at the end.` };
  }
  if (h <= 0 && n <= 0 && h + n < 0) return { key: "newPlan", line: `${ofTen(minus.length)} ${theyDo(minus)}, down to ${say(end)} at the end.` };
  if (h > 0 && n > 0) {
    if (tone === "stop") return { key: "newPlan", line: `It's good now and good soon, but ${ofTen(minus.length).toLowerCase()} ${theyDo(minus)}, ${say(end)} at the end among them.` };
    return { key: "mindEnd", line: `It's good now and good soon. ${Say(end)} is where it ends if nothing changes.` };
  }
  if (h === 0 || n === 0) return { key: "tightens", line: `${Say(h === 0 ? heart : near)} leaves you room now, but ${say(end)} at the end says go careful.` };
  if (h > 0) return { key: "hardRoad", line: `${Say(heart)} is good at the heart, but the road to ${say(end)} is hard.` };
  return { key: "brightSpell", line: `${Say(near)} is a good stretch, but the heart and the ending need more than that.` };
}

/** A kept reading in some other number of places (its first line was lost): how it leans, and the cards that pull hardest. */
function looseShape(cards: Drawn[], score: number): Found {
  const by = [...cards].sort((x, y) => w(y) - w(x));
  const best = by[0];
  const worst = by[by.length - 1];
  const tone = toneOf(score);
  if (tone === "go") return { key: "mostlyWith", line: `${Say(best)} pulls hardest for you.` };
  if (tone === "stop") return { key: "mostlyAgainst", line: `${Say(worst)} weighs hardest against you.` };
  return { key: "split", line: `${Say(best)} pulls one way and ${say(worst)} the other.` };
}

/* ---- one card ---- */

type Alone = { line: (d: Drawn) => string; open: string[]; close: string[] };

/** One card, by its tag: the card's own words are the rating (weights.ts), and this says why. */
const ALONE: Record<Tag["key"], Alone> = {
  open: {
    line: (d) => `${Say(d)} is as good as this deck gets.`,
    open: ["Well, this is the one you want to see.", "It doesn't get much better than this.", "Big grin: this is a great card to pull."],
    close: ["Enjoy it, you're allowed.", "Take it and run."],
  },
  backs: {
    line: (d) => `${Say(d)} is firmly on your side.`,
    open: ["This is a strong card to pull.", "Good news, and plenty of it.", "You've got this one on your side."],
    close: ["So use it while it's here.", "Go on, make something of it."],
  },
  leans: {
    line: (d) => `${Say(d)} leans your way, as long as you do your part.`,
    open: ["Good news, with a small job attached.", "This one tips your way.", "More good than not here."],
    close: ["Do your bit and it'll meet you there.", "Keep going the way you're going."],
  },
  easing: {
    line: (d) => `${Say(d)} is the hard part letting go.`,
    open: ["This is lighter than it was.", "The pressure's coming off.", "You can put your shoulders down now."],
    close: ["Don't go back and pick it up again.", "Keep walking, it gets lighter."],
  },
  both: {
    line: (d) => `${Say(d)} cuts both ways: what you do next decides it.`,
    open: ["This one's in your hands.", "It could go either way, and you get the final say.", "No easy answer here, so look at both sides."],
    close: ["So pick the side you can live with.", "Decide, then stop checking."],
  },
  pause: {
    line: (d) => `${Say(d)} asks you to stop for a moment before anything else.`,
    open: ["Not a no. A pause.", "Stop for a second, that's the whole message.", "Nothing needs deciding right now."],
    close: ["It'll keep. So will you.", "Come back to it rested."],
  },
  held: {
    line: (d) => `${Say(d)} is held back: sort what's in its way first.`,
    open: ["There's something good here, and something in its way.", "Nearly, but not quite.", "Close. One thing needs sorting first."],
    close: ["Fix the small thing and the big thing moves.", "One step, then look again."],
  },
  careful: {
    line: (d) => `${Say(d)} hides as much as it shows, so check before you move.`,
    open: ["Slow down, it's dark in here.", "Hold that thought until you've checked it.", "Don't go by the first impression."],
    close: ["Look twice, then move.", "It'll look different in the morning."],
  },
  pushes: {
    line: (d) => `${Say(d)} says something is in the way. Deal with that first.`,
    open: ["Straight with you: this one pushes back.", "There's a snag, and it's a real one.", "This card doesn't sugar-coat it."],
    close: ["Sort the sore bit, then go again.", "One thing at a time."],
  },
  stop: {
    line: (d) => `${Say(d)} is the deck's clearest stop sign. What comes after it is better.`,
    open: ["Okay. Deep breath.", "This is a stop sign, and stop signs are useful.", "Big one. Sit down with it for a minute."],
    close: ["Let it land, then start clean.", "You don't have to fix it today."],
  },
};

/** What a spread is rated, from the cards as they fell. */
export function rate(spreadKey: string, cards: Drawn[]): Rating {
  const score = scoreOf(spreadKey, cards);
  const tone = toneOf(score);
  if (cards.length === 1) {
    const [d] = cards;
    const a = ALONE[tagOf(d.card, d.reversed).key];
    return { key: `one:${aloneOf(d.card, d.reversed)}`, name: aloneOf(d.card, d.reversed), line: a.line(d), score, tone, open: pickBy(cards, a.open, "open"), close: pickBy(cards, a.close, "close") };
  }
  const found = spreadKey === "three" && cards.length === 3 ? threeShape(cards, score) : spreadKey === "cross" && cards.length === 10 ? crossShape(cards, score) : looseShape(cards, score);
  const shape: Shape = SHAPES[found.key];
  return { key: found.key, name: shape.name, line: found.line, score, tone, open: pickBy(cards, shape.open, "open"), close: pickBy(cards, shape.close, "close") };
}

/** A straight answer to a yes-or-no question, by the same score the page shows. */
export type Answer = { word: "Yes" | "Not yet" | "No"; open: string; close: string };
const ANSWERS: Record<Tone, { word: Answer["word"]; open: string[]; close: string[] }> = {
  go: { word: "Yes", open: ["That's a yes.", "Yes. The cards say go for it.", "It's a yes from the deck."], close: ["Go on, then.", "So go for it, and do your bit."] },
  wait: { word: "Not yet", open: ["Not yet, but that isn't a no.", "Not yet. One thing has to shift first.", "Nearly. Not yet."], close: ["Sort that, then ask again.", "Fix the sticking point and ask again."] },
  stop: { word: "No", open: ["That's a no for now.", "No, not like this.", "It's a no today, and it can change."], close: ["Change something, then ask again.", "Something has to give first."] },
};
/** A yes whose last card is a hard one: it can't say "ends on the Tower. Go on, then". */
const YES_BUT = { open: ["Yes, as long as you plan the last bit.", "That's a yes, with a catch at the end.", "It's a yes, so keep an eye on how it ends."], close: ["So go, and sort the ending out first.", "Go for it, and don't leave the ending to luck."] };

/** The answer to say before the rating ("Yes, past the worst"): nothing where the rating says it itself ("Leaning yes", "Not quite yet"). */
export function answerBefore(a: Answer | null, r: Rating): string {
  if (!a) return "";
  const said = r.name.toLowerCase().split(" ");
  return a.word
    .toLowerCase()
    .split(" ")
    .every((x) => said.includes(x))
    ? ""
    : a.word;
}

/** The answer to a yes-or-no question, with the words that open and close its down low. */
export function answerOf(cards: Drawn[], tone: Tone): Answer {
  const { word } = ANSWERS[tone];
  const said = tone === "go" && w(cards[cards.length - 1]) < 0 ? YES_BUT : ANSWERS[tone];
  return { word, open: pickBy(cards, said.open, "answer"), close: pickBy(cards, said.close, "then") };
}
