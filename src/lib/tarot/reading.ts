import type { Drawn, Spread, Suit } from "./deck";
import { INTENTION_LABEL, lensLine, type Intention } from "./intent";
import { cardMood, type Mood } from "./mood";
import { vibeOf } from "./voice";

/**
 * A short, practical reading of a spread, made from the deck's own meanings:
 * the bottom line first (how the cards lean, and the card that matters most),
 * then two or three things to do, then each card in one line of meaning and
 * one line of advice, and a few things worth noticing about the spread as a
 * whole, "The tea" (the whole story in a few sentences, in the bestie voice),
 * what's working for you and what to watch out for, and any clarifiers
 * drawn after. An intention (intent.ts) frames it. No essays. Nothing is sent anywhere and nothing is invented beyond
 * the deck's text and the advice below, so the same cards always read the
 * same way. Shown and printed by ReadingSheet.tsx.
 */

export type ReadingCard = {
  /** 1-based place in the spread */
  n: number;
  position: string;
  drawn: Drawn;
  /** how tradition reads the card as it fell (a reversed card reads as mixed) */
  mood: Mood;
  /** what the card says in its place, in one line */
  means: string;
  /** the bestie line: what the card is getting at, straight (voice.ts) */
  vibe: string;
  /** one practical thing to do about it */
  todo: string;
};

export type Lean = { mood: Mood; label: string; line: string };

export type DetailedReading = {
  title: string;
  spreadName: string;
  question: string;
  /** the bottom line: how the spread leans */
  lean: Lean;
  /** the card that matters most here, and why */
  key: { card: ReadingCard; why: string };
  /** two or three things to do, most important first */
  steps: string[];
  cards: ReadingCard[];
  /** short facts about the spread as a whole */
  notice: string[];
  intention: Intention;
  /** the whole story in a few sentences, in the bestie voice */
  tea: string;
  /** what the cards have going for you, and what to watch out for */
  pros: string[];
  cons: string[];
  /** a straight answer, for a yes-or-no reading */
  answer: { word: "Yes" | "No" | "Not yet"; line: string } | null;
  /** cards drawn after, to clear one thing up ("Another round") */
  clarifiers: ReadingCard[];
};

/** One practical thing to do for each card, [upright, reversed]. Majors 0 to XXI. */
const MAJOR_DO: [string, string][] = [
  ["Say yes and start, even if you don't feel fully ready.", "Look before you leap: check the one thing you're ignoring."],
  ["You have what you need. Pick the goal and put your skills on it today.", "Stop scattering your effort: focus on one thing and be straight with people."],
  ["Trust your gut, and wait for more information before you act.", "Say what you know. Stop second-guessing your instinct or keeping secrets."],
  ["Invest in growth and comfort: nurture the project, your body or the people around you.", "Give yourself, or them, some room: care without smothering."],
  ["Set a clear plan, rules and boundaries, and stick to them.", "Loosen your grip: be firm, not controlling."],
  ["Take the proven route: get advice from someone experienced.", "Question the rule you're following; do it your own way if it no longer fits."],
  ["Make the choice that fits your values, and commit to it.", "Stop avoiding the choice: have the honest talk about what you each want."],
  ["Pick a direction and push. Discipline will get this moving.", "Stop forcing it. Decide where you're actually going before you speed up."],
  ["Stay calm and patient. Gentle persistence wins this.", "Rebuild your confidence first; don't try to win by force."],
  ["Take some time alone to think it through before you decide.", "Don't cut yourself off: talk to someone you trust."],
  ["Things are shifting. Be ready to act when the opening comes.", "Stop fighting a change you can't control; adapt the plan."],
  ["Be fair and honest, get the facts straight, and own the consequences.", "Put right what was unfair or untrue, including your own part in it."],
  ["Pause. Look at it from a completely different angle before you act.", "Stop waiting: make a decision, even a small one."],
  ["Let it end. Close the chapter so something new has room.", "Stop clinging to what's finished; take the first step out."],
  ["Go steady: balance, compromise and moderation work best now.", "Cut back on the excess and slow down before you overcommit."],
  ["Name what has a hold on you (a habit, a person, a fear) and loosen one chain.", "You're breaking free: keep going and don't slide back."],
  ["Brace for a shake-up. Let the shaky part fall and rebuild on solid ground.", "Make the change yourself now, before it's forced on you."],
  ["Keep faith: set an intention and look after yourself while things recover.", "Reconnect with what gives you hope; one small win will help."],
  ["Don't act on fear or half-truths. Get the facts before you decide.", "The fog is lifting: check what confused you, then move on."],
  ["Go for it openly and enjoy it. This is a good time.", "Keep your optimism realistic, and leave ego out of it."],
  ["Answer the call: make the decision you know you need to make.", "Stop judging yourself so harshly, and take the next step."],
  ["Finish it properly and celebrate, then plan what's next.", "Tie up the loose end that's stopping you finishing."],
];

/** The same for the Minors, Ace to King. */
const MINOR_DO: Record<Suit, [string, string][]> = {
  Wands: [
    ["Start the project or idea now, while the energy is there.", "Don't wait to feel motivated: take one small step to get going."],
    ["Make a plan and choose your direction before you set out.", "Stop playing it safe: commit to the plan or drop it."],
    ["Look ahead: follow up, expand, and get ready for results.", "Expect delays and plan around them rather than giving up."],
    ["Mark the milestone, and enjoy home and the people around you.", "Steady things at home before you push any further."],
    ["Use the competition to sharpen your work, not to pick fights.", "Clear the air: drop the pointless fight, or settle the one inside you."],
    ["Share your success and accept the recognition.", "Do it for yourself, not the applause, and keep going quietly."],
    ["Stand your ground and defend what you've worked for.", "Pick your battles; you can't hold every position at once."],
    ["Move fast: reply, decide and act while things are moving.", "Slow down and sort the scattered tasks before you rush."],
    ["Keep going. You're close, so guard your energy and push through.", "Rest before you break, and ask for backup."],
    ["Put something down: delegate, drop or finish one burden.", "Let go of what isn't yours to carry."],
    ["Explore the idea: try something new and see what sparks.", "Turn the excitement into one concrete action, or let it go."],
    ["Go after it with energy, but keep an eye on the details.", "Slow down: haste is what's causing the mistakes."],
    ["Be confident and visible; your warmth draws people in.", "Guard your energy and don't take on everyone's demands."],
    ["Lead: set the vision and take the bold step.", "Lead without bulldozing: listen before you decide."],
  ],
  Cups: [
    ["Open up: say how you feel, or welcome the new connection.", "Notice the feeling you're bottling up and let it out somewhere safe."],
    ["Meet them halfway and build it as equals.", "Talk it through and rebalance the give and take."],
    ["Celebrate with friends and lean on your people.", "Step back from the gossip or the excess."],
    ["Look up: there's an offer in front of you that you're ignoring.", "Say yes to the thing that's starting to interest you again."],
    ["Grieve what's lost, then look at what's still standing.", "Forgive and move on; the worst of it is over."],
    ["Reconnect with an old friend or a simple pleasure.", "Stop living in the past: take the lesson and move forward."],
    ["Too many options: cut the list down to the one that's real.", "Choose. Clarity comes from deciding, not from more thinking."],
    ["Walk away from what no longer fulfils you.", "Decide whether you're really leaving, or should stay and fix it."],
    ["Enjoy it: this is the wish card.", "Ask whether you really want more, or just more of the same."],
    ["Put time into family and home; the harmony is real.", "Deal with the family tension instead of keeping up appearances."],
    ["Follow your intuition and say yes to the creative idea.", "Don't hide in daydreams: say the feeling directly."],
    ["Make the romantic or creative move, and do it with grace.", "Check the fantasy against reality before you commit."],
    ["Listen with compassion, to them and to yourself.", "Set emotional boundaries so you don't drown in other people's feelings."],
    ["Stay calm and diplomatic, and keep your feelings steady.", "Don't use feelings as leverage; be straight with people."],
  ],
  Swords: [
    ["Get clear and say the truth plainly; a breakthrough is close.", "Don't decide while you're confused: get the facts first."],
    ["Stop stalling: take off the blindfold and make the call.", "Use the new information to finally decide."],
    ["Let yourself hurt, talk about it, and don't pretend it's fine.", "Start to heal: forgive, and let the pain go."],
    ["Rest and recover before your next move.", "You need a real break, not just a pause: book it in."],
    ["Ask if winning this is worth the cost, and walk away if not.", "Make amends and end the fight."],
    ["Move on to calmer water, and leave behind what you can't fix.", "Drop the baggage that's stopping you moving on."],
    ["Be strategic, but stay honest; don't cut corners.", "Come clean before it comes out."],
    ["You're less trapped than you think: find one way out and take it.", "Keep going: the new perspective is setting you free."],
    ["Write the worry down, check it against the facts, and talk to someone.", "Reach out; the worst is passing."],
    ["Accept that it's over. The only way from here is up.", "Recover slowly, and keep what you've learned."],
    ["Ask questions, do the research, and stay alert.", "Think before you speak, and steer clear of gossip."],
    ["Act decisively and say what needs saying, without trampling anyone.", "Slow down; charging in will make it worse."],
    ["Be clear, honest and independent, and set the boundary.", "Be honest without being cold or bitter."],
    ["Decide with logic and fairness, and go by the facts.", "Don't use cleverness to control people; play fair."],
  ],
  Pentacles: [
    ["Take the real opportunity: put time or money into something solid.", "Plan properly so the next chance isn't missed."],
    ["Prioritise, and keep the balls in the air with a simple plan.", "Drop one commitment: you're overloaded."],
    ["Work with others and do it properly; the quality will be noticed.", "Fix the teamwork, or the standard of the work."],
    ["Protect your resources and save, but don't hoard.", "Loosen up: share, spend wisely, or let go of control."],
    ["Ask for help: support is closer than you think.", "Accept the help on offer; things are improving."],
    ["Give and receive fairly, and keep the exchange balanced.", "Check the strings attached before you take or lend."],
    ["Be patient: review your progress and keep investing for the long term.", "Stop pouring effort into what isn't paying off; rethink it."],
    ["Keep practising and get the details right; the skill is building.", "Don't get stuck polishing: aim higher or move on."],
    ["Enjoy what you've earned, and keep your independence.", "Don't overwork or lean on others to keep up appearances."],
    ["Think long term: family, savings, what lasts.", "Sort out the money or family dispute before it grows."],
    ["Learn the skill and make a practical plan.", "Stop putting it off: one small step today."],
    ["Steady effort, routine and reliability win this.", "Shake up the routine; boredom is slowing you down."],
    ["Be practical and caring: look after home, money and body.", "Look after yourself as well as you look after others."],
    ["Build security and make the sensible money decision.", "Don't let money or stubbornness make the decision for you."],
  ],
};

/** What a suit is about, in plain words. */
const ARENA: Record<Suit, string> = {
  Wands: "work, plans and drive",
  Cups: "feelings and relationships",
  Swords: "decisions, conflict and communication",
  Pentacles: "money, work and the practical side",
};

const MISSING: Record<Suit, string> = {
  Wands: "No Wands: drive or a plan may be the missing piece.",
  Cups: "No Cups: how you feel about it may be going unsaid.",
  Swords: "No Swords: it may need a clear decision or an honest conversation.",
  Pentacles: "No Pentacles: check the practical side (time, money, health).",
};

/** How each place in a spread reads its card's meanings ({k}). */
const PLACES: Record<string, string[]> = {
  one: ["The answer: {k}."],
  three: ["Behind this: {k}.", "Right now: {k}.", "Where it's heading: {k}."],
  cross: [
    "What this is really about: {k}.",
    "What's in the way (or helping): {k}.",
    "Underneath it: {k}.",
    "On its way out: {k}.",
    "The best it could be: {k}.",
    "Coming up soon: {k}.",
    "How you're handling it: {k}.",
    "The people and setting around you: {k}.",
    "What you hope for, or fear: {k}.",
    "Where it ends up if nothing changes: {k}.",
  ],
};

/** The places that weigh most in each spread, most important first: they lead the next steps and count double in the lean. */
const KEY_PLACES: Record<string, number[]> = {
  one: [0],
  three: [2, 1],
  cross: [9, 0, 6, 1, 5],
};

function list(words: string[]): string {
  if (words.length <= 1) return words.join("");
  return `${words.slice(0, -1).join(", ")} and ${words[words.length - 1]}`;
}

const SCORE: Record<Mood, number> = { good: 1, mixed: 0, hard: -1 };

function readCard(d: Drawn, n: number, spread: Spread): ReadingCard {
  const c = d.card;
  const place = PLACES[spread.key]?.[n - 1] ?? "{k}.";
  const means = place.replace("{k}", list(d.reversed ? c.reversed : c.upright));
  const pair = c.arcana === "major" ? MAJOR_DO[c.number] : MINOR_DO[c.suit as Suit][c.number - 1];
  const todo = pair ? pair[d.reversed ? 1 : 0] : "";
  const mood: Mood = d.reversed ? "mixed" : cardMood(c);
  return { n, position: d.position, drawn: d, mood, means: means.charAt(0).toUpperCase() + means.slice(1), vibe: vibeOf(c, d.reversed), todo };
}

function leanOf(cards: ReadingCard[], spread: Spread): Lean {
  const keys = new Set(KEY_PLACES[spread.key] ?? []);
  let sum = 0;
  let weight = 0;
  cards.forEach((c, i) => {
    const w = (keys.has(i) ? 2 : 1) * (c.drawn.card.arcana === "major" ? 1.5 : 1);
    sum += SCORE[c.mood] * w;
    weight += w;
  });
  const avg = weight ? sum / weight : 0;
  if (avg >= 0.34) return { mood: "good", label: "Encouraging", line: "The cards lean your way. Go ahead, and keep doing what's working." };
  if (avg <= -0.34) return { mood: "hard", label: "Challenging", line: "The cards flag real obstacles. Slow down and deal with what's in the way before you push on." };
  return { mood: "mixed", label: "Mixed", line: "Some help, some friction. It can work, but not on autopilot: sort the sticking point first." };
}

function keyCard(cards: ReadingCard[], spread: Spread): { card: ReadingCard; why: string } {
  const at = (KEY_PLACES[spread.key] ?? [0]).find((i) => cards[i]) ?? 0;
  const card = cards[at];
  const why =
    spread.key === "one"
      ? "It's your one card, so it's the whole answer."
      : spread.key === "three"
        ? "It's where things are heading, so it matters most."
        : at === 9
          ? "It's the outcome card: where this ends up if nothing changes."
          : "It sits at the heart of the spread.";
  return { card, why };
}

function stepsOf(cards: ReadingCard[], spread: Spread): string[] {
  const order = [...(KEY_PLACES[spread.key] ?? []), ...cards.map((_, i) => i)];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const i of order) {
    const c = cards[i];
    if (!c || !c.todo || seen.has(c.todo)) continue;
    seen.add(c.todo);
    out.push(`${c.todo} (${c.drawn.card.name}${c.drawn.reversed ? ", reversed" : ""})`);
    if (out.length === (spread.key === "one" ? 1 : 3)) break;
  }
  return out;
}

function noticeOf(cards: Drawn[]): string[] {
  if (cards.length < 3) return [];
  const out: string[] = [];
  const total = cards.length;
  const majors = cards.filter((d) => d.card.arcana === "major").length;
  const rev = cards.filter((d) => d.reversed).length;
  const suits: Partial<Record<Suit, number>> = {};
  for (const d of cards) if (d.card.suit) suits[d.card.suit] = (suits[d.card.suit] ?? 0) + 1;
  const ranked = (Object.entries(suits) as [Suit, number][]).sort((a, b) => b[1] - a[1]);

  if (majors >= Math.ceil(total / 2)) out.push(`${majors} of ${total} are Major Arcana: this is a big life matter, not a small decision.`);
  else if (majors === 0) out.push("No Major Arcana: this is everyday stuff, and mostly in your hands.");
  if (ranked.length && ranked[0][1] >= 2 && (ranked.length === 1 || ranked[0][1] > ranked[1][1])) out.push(`Mostly ${ranked[0][0]}: it's about ${ARENA[ranked[0][0]]}.`);
  if (total >= 5) {
    const missing = (["Wands", "Cups", "Swords", "Pentacles"] as const).filter((s) => !suits[s]);
    if (missing.length === 1) out.push(MISSING[missing[0]]);
  }
  if (rev >= Math.ceil(total / 2)) out.push(`${rev} reversed: things are stuck or delayed, so expect to push.`);
  return out;
}

const named = (d: Drawn) => `${d.card.name}${d.reversed ? ", reversed" : ""}`;
const first = (d: Drawn) => (d.reversed ? d.card.reversed : d.card.upright)[0] ?? "";
const lower = (t: string) => t.charAt(0).toLowerCase() + t.slice(1);

/** The suit that leads a spread, or "major" when the Majors do, or null when nothing leads. */
function leadOf(drawn: Drawn[]): Suit | "major" | null {
  const count: Record<string, number> = {};
  for (const d of drawn) {
    const k = d.card.arcana === "major" ? "major" : (d.card.suit as string);
    count[k] = (count[k] ?? 0) + 1;
  }
  const ranked = Object.entries(count).sort((a, b) => b[1] - a[1]);
  if (!ranked.length || ranked[0][1] < 2 || (ranked[1] && ranked[1][1] === ranked[0][1])) return null;
  return ranked[0][0] as Suit | "major";
}

const OPEN: Record<Mood, string> = {
  good: "Okay, the energy here is genuinely good.",
  mixed: "Honestly? It's a mix.",
  hard: "Not going to sugar-coat it: this one has some friction.",
};
const CLOSE: Record<Mood, string> = {
  good: "Keep doing what's working. You've got this.",
  mixed: "Sort the one sticking point and this can work.",
  hard: "Slow down, deal with what's in the way, then go again.",
};
const ABOUT: Record<Intention, string> = {
  general: "",
  love: "For your love life, ",
  career: "Work-wise, ",
  money: "Money-wise, ",
  self: "For you, ",
  friends: "With your people, ",
  health: "For your wellbeing, ",
  yesno: "",
};

/** The whole story in a few sentences, in the bestie voice. */
function teaOf(cards: ReadingCard[], spread: Spread, lean: Lean, key: ReadingCard, intention: Intention): string {
  const d = cards.map((c) => c.drawn);
  const out: string[] = [OPEN[lean.mood]];
  const about = ABOUT[intention];
  if (spread.key === "three" && d.length === 3) {
    out.push(`${about ? about : ""}${about ? "it" : "It"} started with ${named(d[0])} (${first(d[0])}), you're in ${named(d[1])} right now (${first(d[1])}), and it's heading for ${named(d[2])}: ${first(d[2])}.`);
  } else if (spread.key === "cross" && d.length === 10) {
    out.push(`${about ? about : ""}${about ? "the" : "The"} heart of it is ${named(d[0])} (${first(d[0])}), crossed by ${named(d[1])} (${first(d[1])}). You're showing up as ${named(d[6])}, and if nothing changes it lands on ${named(d[9])}: ${first(d[9])}.`);
  } else if (d.length) {
    out.push(`${about ? about : ""}${about ? "your" : "Your"} card is ${named(d[0])}: ${first(d[0])}.`);
  }
  if (cards.length > 1) out.push(`The card doing the most is ${named(key.drawn)}. ${key.vibe}`);
  else if (key.vibe) out.push(key.vibe);
  const majors = d.filter((x) => x.card.arcana === "major").length;
  const rev = d.filter((x) => x.reversed).length;
  if (d.length >= 3 && majors >= Math.ceil(d.length / 2)) out.push("Lots of Major Arcana, so this is a big-deal chapter, not a passing thing.");
  if (d.length >= 3 && rev >= Math.ceil(d.length / 2)) out.push("Half the cards came out reversed: expect delays, and some of the work is inside you.");
  out.push(CLOSE[lean.mood]);
  return out.join(" ");
}

/** What's working for you and what to watch out for, from the cards as they fell. */
function prosCons(cards: ReadingCard[]): { pros: string[]; cons: string[] } {
  const pros: string[] = [];
  const cons: string[] = [];
  const seen = new Set<string>();
  const add = (list: string[], word: string, d: Drawn) => {
    const k = word.toLowerCase();
    if (!word || seen.has(k) || list.length >= 4) return;
    seen.add(k);
    list.push(`${word.charAt(0).toUpperCase()}${word.slice(1)} (${named(d)})`);
  };
  // a hard card turned over is the hard part easing (the Five of Cups reversed is moving on), so it helps;
  // any other card reversed is its good side blocked, so it warns
  for (const c of cards) {
    const d = c.drawn;
    const hard = cardMood(d.card) === "hard";
    if (d.reversed) add(hard ? pros : cons, d.card.reversed[0], d);
    else add(hard ? cons : pros, d.card.upright[0], d);
  }
  return { pros, cons };
}

const ANSWER: Record<Mood, { word: "Yes" | "No" | "Not yet"; line: string }> = {
  good: { word: "Yes", line: "The cards say go for it." },
  mixed: { word: "Not yet", line: "Maybe, but not like this. Fix the sticking point and ask again." },
  hard: { word: "No", line: "Not right now. Something has to change first." },
};

export function buildReading(spread: Spread, drawn: Drawn[], question: string, intention: Intention = "general", extra: Drawn[] = []): DetailedReading {
  const cards = drawn.map((d, i) => readCard(d, i + 1, spread));
  const lean = leanOf(cards, spread);
  const key = keyCard(cards, spread);
  const { pros, cons } = prosCons(cards);
  const lens = lensLine(intention, leadOf(drawn));
  const notice = noticeOf(drawn);
  const clarifiers = extra.map((d, i) => {
    const c = readCard(d, cards.length + i + 1, { key: "", name: "", blurb: "", positions: [] });
    return { ...c, means: `It clears up: ${lower((d.reversed ? d.card.reversed : d.card.upright).join(", "))}.` };
  });
  return {
    title: question ? question : intention === "general" ? `${spread.name} reading` : `${INTENTION_LABEL[intention]}: ${spread.name.toLowerCase()}`,
    spreadName: spread.name,
    question,
    lean,
    key,
    steps: stepsOf(cards, spread),
    cards,
    notice: lens ? [lens, ...notice] : notice,
    intention,
    tea: teaOf(cards, spread, lean, key.card, intention),
    pros,
    cons,
    answer: intention === "yesno" ? ANSWER[lean.mood] : null,
    clarifiers,
  };
}
