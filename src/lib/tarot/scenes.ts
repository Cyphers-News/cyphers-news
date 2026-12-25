import type { Card, Suit } from "./deck.ts";

/*
 * Each card as a small scene, for the story in the down low (reading.ts): "It
 * started with the Five of Cups: staring at what got spilled. Right now it's
 * the Two of Wands: looking at the map and grinning." [upright, reversed],
 * written to follow a colon and to fit yesterday, today or next month alike.
 *
 * They are words of their own on purpose: what a card brings is in Working for
 * you and Watch out (weights.ts), and its straight line is in the player
 * (voice.ts), so the same thing is never said twice on one page.
 */

/** The Majors, 0 to XXI. */
const MAJOR: [string, string][] = [
  ["a door you've never tried before", "a jump with your eyes shut"],
  ["all the right tools within arm's reach", "ten things started and none of them finished"],
  ["a hunch that won't go away", "an answer you keep arguing with"],
  ["a garden that looks after itself", "being everybody's shoulder to lean on"],
  ["order where there wasn't any", "rules for the sake of rules"],
  ["a path that's been walked before", "a rule that stopped making sense"],
  ["two roads, and your heart's already on one", "wanting two things that don't fit together"],
  ["everything pulling the same way", "lots of noise and no miles"],
  ["a gentle hand on a big lion", "a wobble you're hiding well"],
  ["a long walk with your own thoughts", "the curtains closed a bit too long"],
  ["the season changing its mind", "holding on while everything turns"],
  ["everything weighed up, fair and square", "a story with a page missing"],
  ["hanging back and seeing more", "waiting for a bus that's already gone"],
  ["a last page, and a blank one after it", "keeping the lights on in an empty house"],
  ["two opposites getting along", "the volume up on everything"],
  ["something you keep going back to", "a key you had in your pocket all along"],
  ["the roof coming off, all at once", "a rumble you've been pretending not to hear"],
  ["a clear sky after a long storm", "looking up and only seeing cloud"],
  ["shapes in the dark that might be nothing", "somebody finding the light switch"],
  ["the best day of the holiday", "a party that started a bit late"],
  ["a call you've been half expecting", "marking your own homework, harshly"],
  ["the last piece going in", "the last five percent, which takes the longest"],
];

/** The Minors, Ace to King. */
const MINOR: Record<Suit, [string, string][]> = {
  Wands: [
    ["an idea you can't stop thinking about", "a good idea sitting in the drafts"],
    ["looking at the map and grinning", "the same four walls again"],
    ["good news somewhere on the road", "a parcel stuck in the post"],
    ["music on and the good glasses out", "boxes still not unpacked"],
    ["five people and five plans", "an argument running out of steam"],
    ["the whole room clapping", "checking who's noticed"],
    ["standing there and not budging", "six fires and one bucket"],
    ["replies coming in faster than you can read them", "three alarms going off together"],
    ["the last mile of a long walk", "a battery on one percent"],
    ["everybody's jobs on your desk", "putting half of it back down"],
    ["a new idea, bouncing up and down", "a group chat full of plans"],
    ["setting off before breakfast", "leaving the house without your keys"],
    ["knowing exactly who you are", "your phone buzzing all evening"],
    ["the one with the plan and the nerve", "giving orders nobody asked for"],
  ],
  Cups: [
    ["your guard coming down", "saying it's fine when it isn't"],
    ["two people leaning in", "a see-saw with nobody on the other end"],
    ["a table full of people you like", "a night that went on too long"],
    ["arms folded at the party", "wanting to join in again"],
    ["staring at what got spilled", "turning round and seeing what's left"],
    ["an old song that still works", "scrolling back through old photos"],
    ["a shop window full of maybes", "one good answer out of seven"],
    ["walking off with your head up", "a suitcase half packed"],
    ["smiling to yourself for no reason", "a nice thing that isn't quite enough"],
    ["everyone home and nobody arguing", "everyone smiling for the photo"],
    ["a note with a doodle on it", "a message typed and not sent"],
    ["somebody turning up with flowers", "a lovely speech and no date in the diary"],
    ["the one everybody tells things to", "carrying everyone's worries home"],
    ["staying kind when it'd be easy not to", "a mood that fills the whole house"],
  ],
  Swords: [
    ["the fog going, all at once", "the wrong end of the stick"],
    ["sitting on the fence with your eyes shut", "hearing what you needed to hear"],
    ["words that landed badly", "a knot coming loose"],
    ["a nap you've earned", "one more email before bed"],
    ["a room that's gone very quiet", "somebody saying sorry first"],
    ["a slow boat to somewhere better", "looking back at the shore"],
    ["a story that keeps changing", "a confession on the tip of the tongue"],
    ["a door you think is locked", "the lock turning out to be open"],
    ["lying awake doing sums", "the first decent night's sleep"],
    ["a very bad day, all in one go", "standing up and dusting yourself off"],
    ["reading everything twice", "typing faster than you're thinking"],
    ["saying what nobody else will", "a door slammed for effect"],
    ["a clear no, said nicely", "a joke with an edge on it"],
    ["a straight answer from someone who knows", "an argument you're not meant to win"],
  ],
  Pentacles: [
    ["something solid landing in your hand", "a good offer left on read"],
    ["two jobs and a bit of a dance", "a week with nine days' work in it"],
    ["everyone doing the bit they're good at", "three people and no plan"],
    ["holding your wallet with both hands", "paying for lunch and not minding"],
    ["a lit window, and you on the pavement", "somebody putting a blanket round you"],
    ["what goes around coming back", "a gift with the receipt still in it"],
    ["leaving it alone to grow", "watering a plant that isn't growing"],
    ["the hundredth go, and it shows", "redoing the bit that was already fine"],
    ["a good view you paid for yourself", "looking fine and feeling stretched"],
    ["something you could hand down", "a small row about a big thing"],
    ["page one of something useful", "the list you keep rewriting"],
    ["turning up again, and again", "the same lunch every day"],
    ["a full fridge and clean sheets", "making everyone's dinner but yours"],
    ["the bills paid and your feet up", "refusing to change the plan"],
  ],
};

/** The card's scene, for how it fell. */
export function sceneOf(card: Card, reversed: boolean): string {
  const pair = card.arcana === "major" ? MAJOR[card.number] : MINOR[card.suit as Suit]?.[card.number - 1];
  return pair ? pair[reversed ? 1 : 0] : "";
}
