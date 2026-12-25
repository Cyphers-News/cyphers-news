import test from "node:test";
import assert from "node:assert/strict";
import { DECK, SPREADS, seededRandom } from "../src/lib/tarot/deck.ts";
import { INTENTIONS } from "../src/lib/tarot/intent.ts";
import { answerBefore, answerOf, rate, scoreOf, toneOf } from "../src/lib/tarot/rating.ts";
import { buildReading, keptSummary, readingTime } from "../src/lib/tarot/reading.ts";
import { sceneOf } from "../src/lib/tarot/scenes.ts";
import { todoOf } from "../src/lib/tarot/todo.ts";
import { vibeOf } from "../src/lib/tarot/voice.ts";
import { WASH, washOf } from "../src/lib/tarot/washes.ts";
import { aloneOf, bringsOf, headlineOf, isEasing, isHeld, tagOf, weightOf } from "../src/lib/tarot/weights.ts";

const [ONE, THREE, CROSS] = SPREADS;
const SIDES = DECK.flatMap((card) => [false, true].map((reversed) => ({ card, reversed })));
const byName = new Map(DECK.map((c) => [c.name, c]));
/** "The Sun", or "The Sun R" for reversed. */
const at = (name) => {
  const reversed = name.endsWith(" R");
  const card = byName.get(reversed ? name.slice(0, -2) : name);
  assert.ok(card, name);
  return { card, reversed };
};
const lay = (spread, names) => names.map((n, i) => ({ ...at(n), position: spread.positions[i] ?? `Place ${i + 1}` }));
const read = (spread, names, intention = "general") => buildReading(spread, lay(spread, names), "", intention);

/** Every word of a reading a person can meet. */
const wordsOf = (r) => [
  r.title, r.rating.name, r.rating.line, r.lowText, keptSummary(r), r.key.why, r.noPros, r.noCons, r.answer?.word ?? "Yes",
  ...[...r.pros, ...r.cons, ...r.steps].map((p) => p.text), ...r.notice,
  ...[...r.cards, ...r.clarifiers].flatMap((c) => [c.tag.label, c.title, c.vibe, c.means, c.step, c.todo, c.other.vibe, ...c.words, ...c.other.words]),
];
function clean(r) {
  for (const t of wordsOf(r)) {
    assert.ok(t && t.trim() === t, `empty or loose ends: "${t}"`);
    assert.doesNotMatch(t, /mixed|undefined|\bnull\b|\{|\}|  |\.\.|—|\bthe tea\b/i, t);
    assert.doesNotMatch(t, /NaN|\bthe The\b|\ba [aeiou]|[.!?] [a-z]/, t);
  }
}

test("every card has its own two sides", () => {
  const titles = new Set();
  const scenes = new Set();
  for (const { card, reversed } of SIDES) {
    const who = `${card.name}${reversed ? " reversed" : ""}`;
    const weight = weightOf(card, reversed);
    assert.ok(Number.isInteger(weight) && weight >= -3 && weight <= 3, who);
    const title = headlineOf(card, reversed);
    const words = title.split(" ").length;
    assert.ok(words >= 2 && words <= 4, `${who}: "${title}"`);
    titles.add(title.toLowerCase());
    scenes.add(sceneOf(card, reversed));
    assert.ok(aloneOf(card, reversed), who);
    // a card that cuts both ways has a good edge and a bad one, in words of their own; any other has one side only
    const { good, bad } = bringsOf(card, reversed);
    if (weight === 0) assert.ok(good && bad && good !== bad, who);
    else assert.deepEqual([!!good, !!bad], [weight > 0, weight < 0], who);
  }
  assert.equal(titles.size, 156, "no two sides share a headline");
  assert.equal(scenes.size, 156, "no two sides share a scene");
});

test("the weights follow tradition", () => {
  const w = (name) => weightOf(at(name).card, at(name).reversed);
  for (const top of ["The Sun", "The World", "The Star", "Nine of Cups", "Ten of Cups"]) assert.equal(w(top), 3, top);
  for (const low of ["The Tower", "Ten of Swords"]) assert.equal(w(low), -3, low);
  for (const card of DECK) {
    const up = weightOf(card, false);
    const down = weightOf(card, true);
    // a good card reversed is held back and a hard one reversed eases: neither ever goes further the way it was
    if (up > 0) assert.ok(down < up && down >= -2, card.name);
    if (up < 0) assert.ok(down > up, card.name);
  }
});

test("a card's tag never fights with its weight", () => {
  const good = new Set(["open", "backs", "leans", "easing"]);
  const middle = new Set(["both", "pause", "held"]);
  const hard = new Set(["held", "careful", "pushes", "stop"]);
  const seen = new Set();
  for (const { card, reversed } of SIDES) {
    const { key, label } = tagOf(card, reversed);
    const weight = weightOf(card, reversed);
    assert.ok((weight > 0 ? good : weight === 0 ? middle : hard).has(key), `${card.name} ${reversed}: ${label}`);
    seen.add(key);
  }
  assert.equal(seen.size, 10, "every tag is used");
});

test("all 156 one-card draws read clean and rate in seven steps", () => {
  const scores = new Map();
  const names = new Set();
  for (const s of SIDES) {
    for (const { key } of INTENTIONS) {
      const r = buildReading(ONE, [{ ...s, position: "The card" }], "", key);
      clean(r);
      assert.equal(r.title, headlineOf(s.card, s.reversed));
      assert.equal(r.steps.length, 1);
      if (key !== "general") continue;
      names.add(r.rating.name);
      scores.set(weightOf(s.card, s.reversed), r.rating.score);
    }
  }
  assert.deepEqual([...scores].sort((a, b) => a[0] - b[0]), [[-3, 1], [-2, 2.5], [-1, 4], [0, 5.5], [1, 7], [2, 8.5], [3, 10]]);
  assert.ok(names.size >= 24, `${names.size} one-card ratings`);
});

/** Spreads as the site deals them, the same ones every time the test runs. */
function dealer(seed) {
  const rnd = seededRandom(seed);
  return (spread, turned = 0.3) => {
    const pool = [...DECK];
    return spread.positions.map((position) => ({ card: pool.splice(Math.floor(rnd() * pool.length), 1)[0], reversed: rnd() < turned, position }));
  };
}

test("20,000 three-card and 5,000 cross spreads: no title or rating takes over, and the words hold", () => {
  const deal = dealer("tarot-proof");
  const seen = new Set();
  for (const [spread, times, titleCap] of [[THREE, 20000, 0.04], [CROSS, 5000, 0.04]]) {
    const names = new Map();
    const titles = new Map();
    const scores = new Set();
    for (let i = 0; i < times; i++) {
      const drawn = deal(spread);
      const r = buildReading(spread, drawn, "", INTENTIONS[i % INTENTIONS.length].key);
      if (i % 4 === 0) clean(r);
      assert.ok(Number.isInteger(r.rating.score * 2) && r.rating.score >= 1 && r.rating.score <= 10);
      assert.equal(r.rating.tone, toneOf(r.rating.score));
      // the line names at least one of the cards it is about
      assert.ok(drawn.some((d) => r.rating.line.includes(d.card.name)), r.rating.line);
      names.set(r.rating.name, (names.get(r.rating.name) ?? 0) + 1);
      titles.set(r.title, (titles.get(r.title) ?? 0) + 1);
      scores.add(r.rating.score);
      seen.add(r.rating.name);
    }
    const most = [...names].sort((a, b) => b[1] - a[1])[0];
    const title = [...titles].sort((a, b) => b[1] - a[1])[0];
    assert.ok(most[1] / times <= 0.15, `${spread.name}: ${most[0]} is ${((most[1] / times) * 100).toFixed(1)}%`);
    assert.ok(title[1] / times <= titleCap, `${spread.name}: ${title[0]} is ${((title[1] / times) * 100).toFixed(1)}%`);
    if (spread === THREE) {
      assert.ok(names.size >= 24, `${names.size} three-card ratings`);
      for (let s = 1; s <= 10; s += 0.5) assert.ok(scores.has(s), `never scored ${s}`);
    }
  }
  assert.ok(seen.size >= 40, `${seen.size} ratings in all`);
});

test("with the reversed cards switched off no rating takes over either", () => {
  const deal = dealer("all-upright");
  for (const [spread, times] of [[THREE, 10000], [CROSS, 5000]]) {
    const names = new Map();
    for (let i = 0; i < times; i++) {
      const { name } = rate(spread.key, deal(spread, 0));
      names.set(name, (names.get(name) ?? 0) + 1);
    }
    const [name, n] = [...names].sort((a, b) => b[1] - a[1])[0];
    assert.ok(n / times <= 0.15, `${spread.name}: ${name} is ${((n / times) * 100).toFixed(1)}%`);
    assert.ok(names.size >= 20, `${names.size} ratings`);
  }
});

test("the answer to a yes-or-no question never fights with the rating beside it", () => {
  // what a yes can't stand beside, and what a no can't
  const hard = ["Time for a new plan", "Good heart, hard road", "A bright spell, not the fix", "Good now, mind the ending", "Open now, careful later", "Uphill all the way", "Stop and regroup", "More push than pull", "Too much for one go", "Good start, wrong turn", "On hold, not over", "Bright start, now dig in", "A big chapter, and a hard one", "Mostly uphill", "Worth it in the end"];
  const easy = ["Good cards, handbrake on", "A good spell, use it", "Long climb, good view", "Worth it in the end", "Good now, mind the ending", "Going well, ending open", "Mostly good, mind the finish", "Plenty to work with", "The worst is behind you", "Everything lines up", "A big chapter, and a good one", "Mostly on your side", "One decision from good", "Tipping your way", "Split down the middle"];
  const known = new Set();
  const deal = dealer("yes-or-no");
  for (const [spread, times, turned] of [[THREE, 12000, 0.3], [THREE, 6000, 0], [CROSS, 12000, 0.3], [CROSS, 6000, 0]]) {
    for (let i = 0; i < times; i++) {
      const drawn = deal(spread, turned);
      const { name, tone, line } = rate(spread.key, drawn);
      const { word, open, close } = answerOf(drawn, tone);
      known.add(name);
      if (word === "Yes") assert.ok(!hard.includes(name), `Yes beside "${name}": ${line}`);
      if (word === "No") assert.ok(!easy.includes(name), `No beside "${name}": ${line}`);
      // "it ends on the Tower. Go on, then." is no answer
      const end = drawn[drawn.length - 1];
      if (word === "Yes") assert.equal(/end/.test(open + close), weightOf(end.card, end.reversed) < 0, `${open} ${close}`);
    }
  }
  assert.ok(known.size >= 45, `${known.size} ratings`);
});

test("the line under a rating calls each card what its own tag calls it", () => {
  const deal = dealer("tags");
  /** What each phrase says of the cards named in the same sentence. */
  const says = [
    [/ (are|is an?) (good|hard) cards?,? just held back/, ["held"]],
    [/ (is a hard card|are hard cards) letting go/, ["easing"]],
  ];
  /** And of one card, right after its name. */
  const does = [["pushes back", ["pushes"]], ["is a hard stop", ["stop"]], ["is held back", ["held"]], ["held it up", ["held"]], ["cuts both ways", ["both"]], ["is on pause", ["pause"]], ["says go careful for now", ["careful"]], ["is the pause", ["pause"]], ["is the decision", ["both"]]];
  /** How many cards of a spread a sentence counts, and what it says they do. */
  const counts = [[/^All three/, (c) => c], [/^The first two/, (c) => c.slice(0, 2)], [/^Two of the three/, (c) => c.filter((x) => x.weight < 0)], [/^(\w+) of the ten/, (c) => c.filter((x) => x.weight < 0)]];
  const against = { "push back": ["pushes", "stop"], "say go careful": ["careful"], "are held back": ["held"] };
  for (let i = 0; i < 24000; i++) {
    const spread = i % 4 ? THREE : CROSS;
    const r = buildReading(spread, deal(spread, 0.4), "");
    const all = r.cards.map((c) => `${c.drawn.card.name}: ${c.tag.label}`).join(", ");
    for (const part of r.rating.line.split(/(?<=[.:]) /)) {
      const named = r.cards.filter((c) => part.includes(c.drawn.card.name));
      for (const [phrase, tags] of says) if (phrase.test(part)) for (const c of named) assert.ok(tags.includes(c.tag.key), `${part} <- ${all}`);
      for (const c of named) {
        const who = `${c.drawn.card.name}${c.drawn.reversed ? " reversed" : ""}`;
        for (const [words, tags] of does) if (new RegExp(`${who}( at the end| in between)? ${words}`).test(part)) assert.ok(tags.includes(c.tag.key), `${part} <- ${all}`);
      }
      for (const [start, which] of counts) {
        if (!start.test(part)) continue;
        const said = Object.keys(against).filter((k) => part.replace(/^.*?(three|two|ten) /, "").startsWith(k) || part.includes(` or ${k}`) || part.includes(`, ${k} or`));
        if (!said.length) continue;
        const ways = said.flatMap((k) => against[k]);
        const group = which(r.cards);
        assert.ok(group.every((c) => ways.includes(c.tag.key)), `${part} <- ${all}`);
        // "or" only where there is some of each
        for (const k of said) assert.ok(group.some((c) => against[k].includes(c.tag.key)), `${part} <- ${all}`);
      }
    }
  }
});

test("the rating names the shape", () => {
  const shape = (names) => read(THREE, names).rating.name;
  assert.equal(shape(["Ten of Wands", "Six of Wands", "The Sun"]), "Rough start, strong finish");
  assert.equal(shape(["The Sun", "Six of Wands", "Ten of Swords"]), "Strong start, careful ending");
  assert.equal(shape(["Ace of Cups", "Five of Cups", "Ten of Cups"]), "One wobble in the middle");
  assert.equal(shape(["Three of Swords", "Ace of Wands", "Seven of Swords"]), "A good spell, use it");
  assert.equal(shape(["Ace of Cups", "The Sun", "Ten of Cups"]), "Everything lines up");
  assert.equal(shape(["The Fool R", "The Magician R", "Ace of Cups"]), "Slow now, good later");
  assert.equal(shape(["The Fool R", "Six of Wands", "Ace of Cups R"]), "Good cards, handbrake on");
  assert.equal(shape(["The Fool R", "Six of Wands R", "Ace of Cups R"]), "On hold, not over");
  // the handbrake is not the trouble when the third card is the Tower, and a King who pushes back is not a good card held back
  assert.equal(shape(["Two of Cups R", "Ace of Cups R", "The Tower"]), "Stop and regroup");
  assert.equal(shape(["King of Cups R", "Ace of Cups R", "The Sun"]), "Long climb, good view");
  // the good card is there, and it is outweighed: its place is not what the reading is about
  assert.equal(shape(["The Tower", "Page of Cups", "Ten of Swords"]), "More push than pull");
  assert.equal(shape(["Page of Cups", "The Tower", "Ten of Swords"]), "Good start, wrong turn");
  assert.equal(shape(["The Tower", "Ten of Swords", "Page of Cups"]), "Too much for one go");
  // a card that asks you to wait is no decision to hurry
  assert.equal(shape(["Ace of Cups", "Four of Swords", "The Sun"]), "Good at both ends");
  assert.equal(shape(["Ace of Cups", "Two of Swords", "The Sun"]), "One decision from good");
  assert.equal(shape(["Five of Cups R", "Nine of Swords R", "Ace of Cups"]), "The worst is behind you");
  assert.equal(shape(["The Tower", "The Devil", "Ten of Swords"]), "Stop and regroup");
  assert.equal(shape(["The Sun", "The World", "The Star"]), "A big chapter, and a good one");
  // hard cards easing never call it over while the next one is the Tower
  assert.notEqual(shape(["Five of Cups R", "Nine of Swords R", "The Tower"]), "The worst is behind you");
  // a big chapter that ends on the Devil is not called a good one, whatever the rest add up to
  assert.equal(read(THREE, ["The Sun", "The World", "The Devil"]).rating.name, "A big chapter, turning");
});

test("the Celtic Cross goes by its heart, its near future and its outcome", () => {
  const base = ["Ace of Cups", "Two of Cups", "Three of Cups", "Six of Wands", "Ace of Wands", "Ten of Cups", "Queen of Cups", "Ten of Pentacles", "Nine of Cups", "King of Pentacles"];
  /** The same ten with some places changed: { 0: "Three of Swords" } is another heart. */
  const named = (places) => read(CROSS, base.map((c, i) => places[i] ?? c)).rating.name;
  assert.equal(named({}), "Nothing in the way");
  // with one hard card at the root, what counts is the heart, the near future and the outcome
  assert.equal(named({ 2: "The Tower" }), "Solid where it counts");
  assert.equal(named({ 2: "The Tower", 0: "The Sun" }), "Good from the heart out");
  assert.equal(named({ 2: "The Tower", 9: "The Sun" }), "Good, with the best to come");
  assert.equal(named({ 1: "Ten of Swords" }), "Good, with one thing in the way");
  assert.equal(named({ 0: "Three of Swords" }), "Tender now, good later");
  assert.equal(named({ 5: "Three of Swords" }), "A bump, then it lands");
  assert.equal(named({ 2: "The Tower", 0: "Two of Swords" }), "Unsure now, good ending");
  assert.equal(named({ 2: "The Tower", 5: "The Hermit" }), "Good, with a wait in it");
  assert.equal(named({ 2: "The Tower", 5: "Two of Swords" }), "One decision from good");
  assert.equal(named({ 0: "Three of Swords", 5: "The Tower" }), "The long way to good");
  assert.equal(named({ 9: "Four of Pentacles" }), "Going well, ending open");
  assert.equal(named({ 9: "Ten of Swords" }), "Mostly good, mind the finish");
  assert.equal(named({ 0: "Two of Swords", 9: "Ten of Swords" }), "Plenty to work with");
});

test("the places that matter count double", () => {
  // the Sun and the Tower with a card that cuts both ways: only where they lie changes
  const last = scoreOf("three", lay(THREE, ["The Tower", "Justice", "The Sun"]));
  const first = scoreOf("three", lay(THREE, ["The Sun", "Justice", "The Tower"]));
  assert.ok(last > 5.5 && first < 5.5, `${last} ${first}`);
  assert.equal(last - 5.5, 5.5 - first);
});

test("the same cards in the same places always read the same", () => {
  const cards = ["The Moon", "Six of Cups R", "Knight of Wands"];
  assert.deepEqual(read(THREE, cards, "love"), read(THREE, cards, "love"));
  // and readings that rate alike do not all start with the same words
  const opens = new Set();
  for (const first of ["Ten of Wands", "Three of Swords", "Five of Cups", "Seven of Swords", "Nine of Swords", "Five of Pentacles"]) opens.add(read(THREE, [first, "Six of Wands", "Ace of Cups"]).low[0][0]);
  assert.ok(opens.size >= 2, [...opens].join(" / "));
});

test("a yes-or-no question gets an answer that agrees with the score", () => {
  assert.equal(read(ONE, ["The Sun"], "yesno").answer.word, "Yes");
  assert.equal(read(ONE, ["Justice"], "yesno").answer.word, "Not yet");
  assert.equal(read(ONE, ["The Tower"], "yesno").answer.word, "No");
  assert.equal(read(ONE, ["The Sun"]).answer, null);
  for (const s of SIDES) {
    const drawn = [{ ...s, position: "The card" }];
    const { score, tone } = rate("one", drawn);
    assert.equal(answerOf(drawn, tone).word, score >= 6.5 ? "Yes" : score <= 3.5 ? "No" : "Not yet");
  }
});

test("Working for you never holds a bad word, and a side with nothing says why", () => {
  // the reading that showed "Stalemate (Two of Swords)" as a plus
  const r = read(THREE, ["Two of Swords", "The Sun", "Three of Swords"]);
  assert.deepEqual(r.pros, [{ text: "Warmth, and nothing to hide", n: 2 }, { text: "Two options still open", n: 1 }]);
  assert.deepEqual(r.cons, [{ text: "A hurt that needs saying", n: 3 }, { text: "A choice you keep dodging", n: 1 }]);
  const all = read(THREE, ["The Sun", "Ace of Cups", "The Star"]);
  assert.equal(all.cons.length, 0);
  assert.match(all.noCons, /^Nothing here/);
  const none = read(THREE, ["The Tower", "The Devil", "Ten of Swords"]);
  assert.equal(none.pros.length, 0);
  assert.match(none.noPros, /^No card/);
  // no deck keyword that reads as a warning, or as a promise, on the wrong side
  for (const { card, reversed } of SIDES) {
    const { good, bad } = bringsOf(card, reversed);
    if (good) assert.doesNotMatch(good, /\b(stalemate|loss|fear|worry on|hurt that|stuck|stings|too much|too many|dodging)\b/i, `${card.name}: ${good}`);
    if (bad) assert.doesNotMatch(bad, /\b(joy|hope is|success|celebration|win$)\b/i, `${card.name}: ${bad}`);
  }
  assert.ok(read(CROSS, SPREADS[2].positions.map((_, i) => DECK[i + 22].name)).pros.length <= 4);
});

test("held back and easing off are told apart", () => {
  assert.ok(isHeld(at("The Magician R")) && !isEasing(at("The Magician R")));
  assert.ok(isEasing(at("Five of Cups R")) && !isHeld(at("Five of Cups R")));
  assert.equal(tagOf(at("Five of Cups R").card, true).label, "Easing off");
  assert.equal(tagOf(at("The Magician R").card, true).label, "Held back");
  assert.equal(tagOf(at("The Tower R").card, true).label, "Pushes back");
  // each goes by the card's own tag, whichever way its weight moved
  for (const card of DECK) {
    const d = { card, reversed: true };
    if (isHeld(d)) assert.equal(tagOf(card, true).label, "Held back", card.name);
    if (isEasing(d)) assert.equal(tagOf(card, true).label, "Easing off", card.name);
  }
  for (const name of ["King of Cups R", "King of Swords R"]) assert.ok(!isHeld(at(name)), name);
  for (const name of ["Five of Wands R", "Ten of Wands R", "Seven of Swords R"]) assert.ok(!isEasing(at(name)), name);
  assert.ok(isHeld(at("The World R")));
});

test("the down low names its cards so they can be pressed, and stays on one line when kept", () => {
  const r = read(THREE, ["The Fool", "Wheel of Fortune R", "Six of Cups"], "love");
  const named = r.low.flat().filter((p) => typeof p !== "string");
  assert.deepEqual(named, [{ n: 1, name: "The Fool" }, { n: 2, name: "Wheel of Fortune reversed" }, { n: 3, name: "Six of Cups" }]);
  assert.match(r.lowText, /The Fool: .*the Wheel of Fortune reversed: .*the Six of Cups: /);
  assert.match(r.lowText, /In love, /);
  assert.ok(!keptSummary(r).includes("\n"));
  assert.ok(keptSummary(r).startsWith(`${r.title}. ${r.rating.name}, ${r.rating.score} out of 10. `));
});

test("a clarifier joins the cards without changing the rating", () => {
  const drawn = lay(THREE, ["The Sun", "Justice", "Six of Cups"]);
  const extra = [{ ...at("The Tower"), position: "Clarifier 1" }];
  const r = buildReading(THREE, drawn, "", "general", extra);
  clean(r);
  assert.deepEqual(r.rating, buildReading(THREE, drawn, "", "general").rating);
  assert.equal(r.clarifiers[0].n, 4);
  assert.match(r.clarifiers[0].means, /^It clears up: /);
});

test("a kept reading with places missing still reads", () => {
  for (const names of [["The Sun", "The Tower"], ["Two of Cups", "Six of Wands R", "The Moon", "Ace of Swords"]]) {
    const r = buildReading({ key: "", name: "Reading", blurb: "", positions: [] }, lay({ positions: [] }, names), "", "general");
    clean(r);
    assert.equal(r.key.card.n, names.length);
  }
  // the first line says three cards, but one card's line was lost
  clean(buildReading(THREE, lay(THREE, ["The Sun", "Five of Wands"]), "", "general"));
});

test("every card has a step of its own and a way to do it", () => {
  const steps = new Set();
  const hows = new Set();
  const bare = (t) => t.toLowerCase().replace(/[^a-z ]/g, "").split(" ");
  for (const { card, reversed } of SIDES) {
    const who = `${card.name}${reversed ? " reversed" : ""}`;
    const { step, how } = todoOf(card, reversed);
    // big lines, so short ones: they fit a phone's width
    assert.ok(step.length >= 5 && step.length <= 30, `${who}: "${step}"`);
    assert.match(step, /^[A-Z].*[a-z]$/, who);
    assert.ok(how.length <= 66, `${who}: "${how}" is ${how.length}`);
    assert.match(how, /^[A-Z].*[.?]$/, who);
    // it stands on its own in the player, so it can't lean on the step
    assert.doesNotMatch(how, /^(Then|Or|Even|And|But|So|Do (it|that|this|those|these|them)|It|That)\b/, `${who}: "${how}"`);
    steps.add(step.toLowerCase());
    hows.add(how.toLowerCase());
    // neither says the card's headline or its straight line again: no four words running in both
    const near = ` ${[...bare(headlineOf(card, reversed)), "", ...bare(vibeOf(card, reversed)), "", ...bare(sceneOf(card, reversed))].join(" ")} `;
    for (const said of [bare(step), bare(how)]) {
      for (let i = 0; i + 4 <= said.length; i++) assert.ok(!near.includes(` ${said.slice(i, i + 4).join(" ")} `), `${who}: "${said.slice(i, i + 4).join(" ")}"`);
    }
  }
  assert.equal(steps.size, 156, "no two sides share a step");
  assert.equal(hows.size, 156, "no two sides share a how");
});

test("no sentence is on a reading's page twice", () => {
  const rnd = seededRandom("said-once");
  for (let i = 0; i < 3000; i++) {
    const spread = SPREADS[i % 3];
    const pool = [...DECK];
    const drawn = spread.positions.map((position) => ({ card: pool.splice(Math.floor(rnd() * pool.length), 1)[0], reversed: rnd() < 0.4, position }));
    const r = buildReading(spread, drawn, "", INTENTIONS[i % INTENTIONS.length].key);
    // each step says how to do it, so its card in the player doesn't say it again
    for (const { n, text, how } of r.steps) assert.deepEqual([text, how], [r.cards[n - 1].step, r.cards[n - 1].todo]);
    const own = r.cards.filter((c) => !r.steps.some((s) => s.n === c.n)).map((c) => c.todo);
    assert.equal(own.length, Math.max(0, r.cards.length - 3));
    // what stands open on the page: all but the backs of the cards
    const all = [r.title, r.rating.name, r.rating.line, r.key.why, r.lowText, ...r.pros.map((p) => p.text), ...r.cons.map((p) => p.text), ...r.notice, ...r.steps.flatMap((s) => [s.text, s.how]), ...r.cards.flatMap((c) => [c.vibe, c.means]), ...own];
    const said = all.flatMap((t) => t.split(/(?<=[.?!])\s/)).map((t) => t.toLowerCase().replace(/[^a-z ]/g, "").trim());
    const twice = said.filter((t, k) => t && said.indexOf(t) !== k);
    assert.deepEqual(twice, [], drawn.map((d) => `${d.card.name}${d.reversed ? " R" : ""}`).join(", "));
  }
});

test("a yes-or-no answer is said once", () => {
  const rated = (name) => ({ key: "", name, line: "", score: 7, tone: "go", open: "", close: "" });
  const yes = { word: "Yes", open: "", close: "" };
  assert.equal(answerBefore(yes, rated("Leaning yes")), "");
  assert.equal(answerBefore(yes, rated("Past the worst")), "Yes");
  assert.equal(answerBefore({ ...yes, word: "Not yet" }, rated("Not quite yet")), "");
  assert.equal(answerBefore({ ...yes, word: "Not yet" }, rated("Yet to land")), "Not yet");
  // "No" is not in "Not", nor in "Now"
  assert.equal(answerBefore({ ...yes, word: "No" }, rated("Not now")), "No");
  assert.equal(answerBefore(null, rated("Leaning yes")), "");
});

test("a card stays in front for as long as its words take, five to seven seconds", () => {
  for (const { card, reversed } of SIDES) {
    const [c] = buildReading(ONE, [{ card, reversed, position: "The card" }], "").cards;
    // with what to do, and without it where that is one of the steps
    for (const ms of [readingTime(c, c.todo), readingTime(c, "")]) assert.ok(ms >= 5000 && ms <= 7000, `${card.name}: ${ms}`);
    assert.ok(readingTime(c, c.todo) >= readingTime(c, ""));
  }
});

test("every card has its two colours, as a style can take them", () => {
  assert.equal(Object.keys(WASH).length, 78);
  for (const { id, name } of DECK) for (const c of washOf(id)) assert.match(c, /^#[0-9a-f]{6}$/, name);
  // a card that isn't there (a new one, before it is measured) has the site's own two
  for (const c of washOf("nothing")) assert.match(c, /^#[0-9a-f]{6}$/);
});

test("the straight lines do not repeat the headlines beside them", () => {
  for (const { card, reversed } of SIDES) {
    const title = headlineOf(card, reversed).toLowerCase().replace(/[^a-z ]/g, "");
    const line = vibeOf(card, reversed).toLowerCase().replace(/[^a-z ]/g, "");
    assert.ok(!line.includes(title), `${card.name}: ${title}`);
  }
});
