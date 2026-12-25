import type { Card, Suit } from "./deck.ts";

/*
 * The bestie voice: one short line per card, upright and reversed, said the
 * way a friend who reads tarot would say it across the table. No waffle, no
 * prophecy: what the card is getting at, straight. The practical advice is
 * todo.ts's job; this is the vibe. Same card, same line, every time. The
 * Sun's and the Tower's old first words are their headlines now (weights.ts),
 * so their lines say something of their own.
 */

/** [upright, reversed] for each Major, 0 to XXI. */
const MAJOR: [string, string][] = [
  ["New chapter energy. You don't need the whole map, just the first step.", "Cute leap, but look down first. Something's being skipped."],
  ["You literally have everything you need. Stop waiting for permission.", "Big talent, zero focus right now. Or someone's being a bit slippery."],
  ["Your gut already knows. Quiet down long enough to hear it.", "You're overthinking what you already feel. Or sitting on a secret."],
  ["Soft, abundant, glowing. Let things grow without forcing them.", "You're pouring into everyone but you. Refill the cup."],
  ["Time to be the adult in the room: plan, rules, boundaries.", "Control-freak alert. Firm is fine; rigid isn't."],
  ["Do it the proven way, or ask someone who's done it.", "The rulebook isn't working for you. You're allowed to write your own."],
  ["A real choice, made from your values. Pick with your whole chest.", "Something's out of sync, and it's about what you each actually want."],
  ["Main character momentum. Point yourself and go.", "Lots of revving, no steering. Decide where you're headed first."],
  ["Quiet power. You win this with patience, not volume.", "Your confidence took a hit. Be gentle with yourself before you push."],
  ["Phone on silent, think it through alone. Answers come in the quiet.", "There's alone time, and there's hiding. Text someone back."],
  ["The plot is twisting. Luck is turning, so be ready when it does.", "You're fighting a change that's happening anyway. Ride it instead."],
  ["Receipts out. Fair, honest, and everyone owns their part.", "Something's not fair or not true. Including, maybe, your side of it."],
  ["Pause. Flip it upside down and it'll make sense.", "You've been on pause too long. Make a call, even a small one."],
  ["Something's ending so something better can start. It's a glow-up, not a tragedy.", "You're clinging to a chapter that's already closed. Let it go."],
  ["Balance era. Not too much, not too little, just right.", "Doing the most. Pull back before you burn out."],
  ["Name what's got a hold on you, then loosen the grip.", "The chains are coming off. Don't go back for them."],
  ["This one lands hard. Whatever was built on shaky ground is coming down.", "You can feel the shake-up coming. Make the change before it makes you."],
  ["Hope is back. Healing era, and it suits you.", "You've lost the spark a bit. One small win brings it back."],
  ["Not everything is what it looks like. Get the facts before you spiral.", "The fog is lifting. What scared you is making more sense now."],
  ["Yes, it's actually good news. Stand in it for a minute.", "Still good, just dimmer. Keep the optimism, lose the ego."],
  ["Wake-up call. You know the decision you need to make.", "You're being way too harsh on yourself. Answer the call anyway."],
  ["Full circle. Finish it, celebrate it, then go bigger.", "So close. Tie up the last loose end and you're done."],
];

/** The same for the Minors, Ace to King. */
const MINOR: Record<Suit, [string, string][]> = {
  Wands: [
    ["A spark just landed. Start it while it's hot.", "The idea's there; the drive isn't yet. One tiny step."],
    ["You're planning the big move. Pick the direction.", "Playing it safe is keeping you stuck. Commit or drop it."],
    ["Your ships are coming in. Look ahead and get ready.", "Delays, not a dead end. Plan around them."],
    ["Celebration energy. Home feels good and you earned this.", "Things feel unsettled at home. Steady that first."],
    ["Everyone's competing and nobody's listening. Use it to level up, not to fight.", "Pointless drama. Or the fight's inside you. Not today."],
    ["Victory lap. Take the compliment, babe.", "You want the applause a bit too much. Do it for you."],
    ["Defend your spot. You worked for it.", "You can't hold every hill. Pick your battles."],
    ["Things are moving fast. Reply, decide, go.", "Too many things at once. Slow down and sort them."],
    ["Tired but nearly there. Protect your energy and push.", "Running on empty. Rest before you snap, and ask for help."],
    ["You're carrying way too much. Put something down.", "Half of what you're carrying isn't even yours."],
    ["Curious and excited. Try the new thing.", "All talk, no action. Turn the hype into one real step."],
    ["Bold, fast, fearless. Just watch the details.", "Rushing is causing the mess. Slow it down."],
    ["Confident and magnetic. People are drawn to you.", "You're stretched thin. Not everyone gets your energy."],
    ["Big vision, bold moves. You lead this.", "Lead, don't steamroll. Listen first."],
  ],
  Cups: [
    ["New feelings, new connection, full heart. Let it in.", "You're bottling something up. Let it out somewhere safe."],
    ["Mutual energy. You're both showing up.", "The give and take is off. Talk about it."],
    ["Besties, celebrations, good times. Lean on your people.", "Too much partying or too much gossip. Step back."],
    ["Bored of what's in front of you, and missing the offer right there.", "Coming back to life. Say yes to what's sparking interest."],
    ["Grieving the spilled cups. But look, two are still standing.", "The worst is over. Forgive and move on."],
    ["Nostalgia. An old friend or a simple joy is calling.", "Living in the past. Take the lesson and leave the rest."],
    ["Too many options and some are fantasy. Pick the real one.", "Clarity's coming, but only once you choose."],
    ["Walking away from what doesn't fill you up anymore. That's growth.", "Are you really leaving, or should you stay and fix it?"],
    ["The wish card. Literally, this is the good one.", "Do you want more, or just more of the same?"],
    ["Happy home, real love, the full rainbow.", "Keeping up appearances while the family tension simmers."],
    ["A sweet surprise or a creative idea. Follow the feeling.", "Daydreaming instead of saying it. Say it."],
    ["Romantic, creative, swept off your feet. Make the move.", "Check the fantasy against real life before you commit."],
    ["Soft heart, big empathy. Listen, to them and to you.", "You're drowning in other people's feelings. Boundaries."],
    ["Calm, kind, emotionally grown-up. Keep steady.", "Feelings are being used as leverage. Be straight."],
  ],
  Swords: [
    ["Clarity hits. Say the true thing plainly.", "Confused and about to decide anyway. Get the facts first."],
    ["Stuck between two choices with the blindfold on. Take it off.", "New info is in. Now you can actually decide."],
    ["It hurts, and that's real. Don't pretend you're fine.", "Healing has started. Let the pain go."],
    ["Rest. Not a scroll break, a real one.", "You're past tired. Book the actual break."],
    ["Won the argument, lost the vibe. Worth it?", "Time to make peace and end the fight."],
    ["Moving on to calmer water. Leave the baggage on the shore.", "You're carrying the baggage onto the boat. Drop it."],
    ["Someone's being sneaky, or you're tempted to be. Stay honest.", "It's going to come out. Come clean first."],
    ["You feel trapped, but the ropes are looser than you think.", "You're freeing yourself. Keep going."],
    ["Up at 3am spiralling. Write it down and check the facts.", "The worst is passing. Reach out to someone."],
    ["Rock bottom, officially. The only way from here is up.", "Recovering, slowly. Keep what you learned."],
    ["Curious, sharp, asking questions. Stay alert.", "Think before you post, text or speak."],
    ["Charging in with the truth. Say it, just don't trample anyone.", "Charging in will make this worse. Slow down."],
    ["Clear, honest, independent. Set the boundary.", "Honest is good; cold isn't. Soften the edge."],
    ["Logic wins. Go by the facts, play it fair.", "Being clever to control people. Not a good look."],
  ],
  Pentacles: [
    ["A real, solid opportunity. Money, job, health: grab it.", "A chance slipped, or almost did. Plan better next time."],
    ["Juggling everything and somehow managing. Keep it simple.", "Too many balls in the air. Drop one."],
    ["Teamwork that actually works. Your effort is being noticed.", "The team or the standard of the work is slipping."],
    ["Holding on tight to what you've got. Save, but don't hoard.", "Loosen your grip. Share, spend wisely, let go a bit."],
    ["Feeling left out in the cold. Help is closer than you think.", "Things are warming up. Accept the help."],
    ["Give and take, fairly. Generosity is flowing.", "Check the strings attached before you take or lend."],
    ["Planted it, now waiting. Patience; it's growing.", "Pouring effort into something that isn't paying off. Rethink."],
    ["Head down, getting better at it every day.", "Stuck polishing. Aim higher or move on."],
    ["Independent and thriving. Enjoy what you built.", "Keeping up appearances costs too much. Ease off."],
    ["Long-term security. Family, savings, legacy.", "Money or family drama brewing. Sort it before it grows."],
    ["Learning mode. Make a practical plan and start.", "Procrastinating. One small step today."],
    ["Slow and steady wins this. Show up every day.", "The routine got boring. Shake it up."],
    ["Practical, warm, grounded. Taking care of home and body.", "You look after everyone but you. Your turn."],
    ["Security, success, sensible money moves.", "Don't let money or stubbornness make the decision."],
  ],
};

/** The bestie line for a card as it fell. */
export function vibeOf(card: Card, reversed: boolean): string {
  const pair = card.arcana === "major" ? MAJOR[card.number] : MINOR[card.suit as Suit]?.[card.number - 1];
  return pair ? pair[reversed ? 1 : 0] : "";
}
