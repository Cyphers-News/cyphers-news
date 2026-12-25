import test from "node:test";
import assert from "node:assert/strict";
import { DECK, SPREADS } from "../src/lib/tarot/deck.ts";
import { entrySpread, fitName, ownName, parseTarot, subtitleOf, tarotText, titleOf, usualName, wordsOf } from "../src/lib/tarot/kept.ts";
import { joinCopies, joinNotes, noteIn, withNote } from "../src/lib/tarot/note.ts";
import { buildReading, keptSummary } from "../src/lib/tarot/reading.ts";

const [ONE, THREE, CROSS] = SPREADS;
const byName = new Map(DECK.map((c) => [c.name, c]));
const card = (name, position, reversed = false) => ({ card: byName.get(name), reversed, position });
const saved = (text, title = "Tarot: Three cards") => ({ id: "r1", kind: "tarot", title, subtitle: "", savedAt: "2026-12-20T10:00:00.000Z", text });

/** What the log wrote before 16 Dec 2026: no format line, no intention, no clarifiers. */
const FORMAT_1 = `TAROT · THREE CARDS
Question: Should I take the job?

1. Past · Six of Cups · reversed
   stuck in the past, naivety, leaving home
2. Present · Two of Swords · upright
   stalemate, a choice avoided, blindfold
3. Future · The Sun · upright
   joy, vitality, success

The reading
Honestly? It's a mix. It started with Six of Cups, reversed.

Notes
Ask again on Monday.
Second line.

Logged on cyphers.news.`;

test("a reading kept in the first format opens, and gets the new words", () => {
  const e = parseTarot(saved(FORMAT_1, "Tarot: Should I take the job?"));
  assert.equal(e.spread.key, "three");
  assert.equal(e.question, "Should I take the job?");
  assert.equal(e.intention, "general");
  assert.deepEqual(e.clarifiers, []);
  assert.deepEqual(e.cards.map((d) => [d.position, d.card.name, d.reversed]), [["Past", "Six of Cups", true], ["Present", "Two of Swords", false], ["Future", "The Sun", false]]);
  assert.equal(e.note, "Ask again on Monday.\nSecond line.");
  const r = buildReading(entrySpread(e), e.cards, e.question, e.intention, e.clarifiers);
  assert.equal(r.title, "Main-character sunshine");
  assert.doesNotMatch(r.lowText + r.rating.name + r.rating.line, /mix/i);
});

test("a reading kept in the second format comes back whole", () => {
  const spread = { ...THREE, positions: ["Where you've been", "Where you are", "Where it's going"] };
  const cards = [card("The Fool", "Where you've been"), card("Ten of Cups", "Where you are", true), card("Wheel of Fortune", "Where it's going")];
  const clarifiers = [card("The Moon", "Clarifier 1", true), card("Ace of Swords", "Clarifier 2")];
  const text = tarotText(spread, cards, "What now?", "  Mine. ", "One line.", { intention: "love", clarifiers });
  const e = parseTarot(saved(text, "Us, again"));
  assert.equal(e.name, "Us, again");
  assert.equal(e.intention, "love");
  assert.equal(e.question, "What now?");
  assert.equal(e.note, "Mine.");
  assert.deepEqual(e.cards, cards);
  assert.deepEqual(e.clarifiers, clarifiers);
  assert.deepEqual(entrySpread(e).positions, spread.positions);
  // and writing it down again changes nothing
  assert.equal(tarotText(entrySpread(e), e.cards, e.question, e.note, "One line.", { intention: e.intention, clarifiers: e.clarifiers }), text);
});

test("the kept text still reads as plain text", () => {
  const cards = [card("The Sun", "The card")];
  const r = buildReading(ONE, cards, "", "general");
  const text = tarotText(ONE, cards, "", "", keptSummary(r));
  assert.equal(
    text,
    ["TAROT · ONE CARD", "Format: 2", "", "1. The card · The Sun · upright", "   joy, vitality, success", "", "The reading", keptSummary(r), "", "Logged on cyphers.news."].join("\n"),
  );
  // Legacy, Reports takes the block that starts at "The reading" up to the next blank line
  const block = text.split("\n\n").find((b) => b.startsWith("The reading"));
  assert.equal(block, `The reading\n${keptSummary(r)}`);
  // copied for a person to read, it goes without the line only parseTarot reads; an old one has none to lose
  assert.equal(wordsOf(text), text.replace("Format: 2\n", ""));
  assert.doesNotMatch(wordsOf(text), /Format/);
  assert.equal(wordsOf(FORMAT_1), FORMAT_1);
});

test("a lost first line is made up for by the number of cards", () => {
  const e = parseTarot(saved(FORMAT_1.split("\n").slice(1).join("\n")));
  assert.equal(e.spread, null);
  assert.equal(entrySpread(e).key, "three");
  const cross = CROSS.positions.map((p, i) => card(DECK[i * 3].name, p, i % 3 === 0));
  const ten = parseTarot(saved(tarotText(CROSS, cross, "", "", "x").split("\n").slice(1).join("\n")));
  assert.equal(entrySpread(ten).key, "cross");
  // two cards belong to no spread: it still opens, under a plain name
  const two = parseTarot(saved("something else\n1. Past · The Fool · upright\n2. Present · Death · reversed"));
  assert.equal(entrySpread(two).name, "Reading");
  assert.equal(buildReading(entrySpread(two), two.cards, "", "general").cards.length, 2);
});

test("a reading that lost one card's line still reads as a whole", () => {
  for (const gone of [/^1\. .+\n/m, /^2\. .+\n/m, /^3\. .+\n/m]) {
    const e = parseTarot(saved(FORMAT_1.replace(gone, "")));
    assert.equal(e.cards.length, 2);
    for (const intention of ["general", "love", "yesno"]) {
      const r = buildReading(entrySpread(e), e.cards, "", intention, [card("The Moon", "Clarifier 1")]);
      const all = JSON.stringify(r);
      assert.doesNotMatch(all, /\{\d|\{k|\{about|undefined|null,"name"/);
      assert.equal(r.key.card.n, 2, "it is named after the last card it still has");
      assert.deepEqual(r.clarifiers.map((c) => c.n), [3]);
    }
  }
  // down to one card: that card is the reading
  const one = parseTarot(saved(FORMAT_1.replace(/^[12]\. .+\n/gm, "")));
  const r = buildReading(entrySpread(one), one.cards, "", "general");
  assert.equal(r.title, "Main-character sunshine");
  assert.match(r.lowText, /The Sun/);
  assert.doesNotMatch(JSON.stringify(r), /\{\d|\{k|undefined/);
});

test("a note that looks like a card stays a note", () => {
  const cards = [card("The Sun", "The card")];
  const note = "My other pull:\n1. The card · The Tower · upright\nC1. Clarifier 1 · Death · upright\nQuestion: why?";
  const e = parseTarot(saved(tarotText(ONE, cards, "", note, "Fine.")));
  assert.deepEqual(e.cards, cards);
  assert.deepEqual(e.clarifiers, []);
  assert.equal(e.question, "");
  assert.equal(e.note, note);
});

test("anything that is not a reading is left alone", () => {
  assert.equal(parseTarot({ ...saved(FORMAT_1), kind: "cipher" }), null);
  assert.equal(parseTarot(saved("TAROT · THREE CARDS\n\nno cards here")), null);
  assert.equal(parseTarot(saved("")), null);
  // a card this deck does not have is skipped, not guessed
  assert.equal(parseTarot(saved("TAROT · THREE CARDS\n1. Past · The Juggler · upright\n2. Present · Death · upright")).cards.length, 1);
});

test("a cover shows the member's own name, and the headline when they gave none", () => {
  const at = "2026-12-20T10:00:00.000Z";
  const cards = [card("The Sun", "The card")];
  const entry = (title, question = "", intention = "general") => parseTarot(saved(tarotText(ONE, cards, question, "", "x", { intention }), title));
  assert.equal(ownName(entry("Tarot: One card")), "");
  assert.equal(ownName(entry(titleOf(ONE, "Will it snow?"), "Will it snow?")), "");
  assert.equal(ownName(entry(usualName(ONE, "Will it snow?", "general", at), "Will it snow?")), "");
  const long = "What is really going on with the person I met at the bookshop on Tuesday, and should I write to them?";
  assert.equal(ownName(entry(long.slice(0, 80).trim(), long)), "", "a long question, cut to fit");
  assert.equal(ownName(entry(titleOf(ONE, long), long)), "", "and one that is there whole");
  assert.equal(ownName(entry("What is really going on", long)), "What is really going on");
  const split = `${long.slice(0, 79)}🌙 and then?`; // the moon is letters 80 and 81
  assert.equal(fitName(split), long.slice(0, 79).trim(), "never half an emoji");
  assert.equal(ownName(entry(fitName(split), split)), "");
  assert.equal(ownName(entry(usualName(ONE, "", "general", at))), "");
  assert.equal(ownName(entry(usualName(ONE, "", "love", at), "", "love")), "");
  // a day written another way round is still the usual name
  assert.equal(ownName(entry("Love · One card · 12月20日", "", "love")), "");
  assert.equal(ownName(entry("Love · One card · Dec 20", "", "love")), "");
  assert.equal(ownName(entry("Him, week two")), "Him, week two");
  assert.equal(ownName(entry("One card · my best one yet, honestly")), "One card · my best one yet, honestly");
  assert.equal(subtitleOf([card("Death", "Past", true)]), "Death (reversed)");
});

test("a name of your own that starts like the usual one is still yours", () => {
  const at = "2026-12-20T10:00:00.000Z";
  const cards = [card("The Sun", "The card")];
  const own = (name, intention = "general") => ownName(parseTarot(saved(tarotText(ONE, cards, "", "", "x", { intention }), name)));
  for (const name of ["One card · 2nd try", "One card · Week 3", "One card · Job 2027", "One card · 20 Dec me", "One card · Dec 20 Tom", "One card · 27 Dec", "One card · 20 Nov"]) assert.equal(own(name), name);
  assert.equal(own("Love · One card · 20 Dec, Mum", "love"), "Love · One card · 20 Dec, Mum");
  // and the usual one is told by its day, in whatever language the browser wrote it
  for (const lang of ["en-GB", "en-US", "de-DE", "fr-FR", "ar-EG", "fa-IR", "ja-JP", "th-TH", "hi-IN", "mr-IN", "ko-KR", "he-IL", "pt-BR", "ru-RU", "bn-BD", "my-MM", "ne-NP", "vi-VN", "es-ES", "nb-NO"]) {
    const day = new Date(at).toLocaleDateString(lang, { day: "numeric", month: "short" });
    assert.equal(own(`One card · ${day}`), "", `${lang}: ${day}`);
  }
  // kept near midnight, opened in another time zone
  assert.equal(own("One card · 19 Dec"), "");
  assert.equal(own("One card · 21 Dec"), "");
});

test("a note typed while another device's came in keeps both", () => {
  assert.equal(joinNotes("Mine.", "Mine. And more.", "Mine."), "Mine. And more.");
  assert.equal(joinNotes("", "First words.", ""), "First words.");
  assert.equal(joinNotes("From the computer.", "Bring the umbrella.", ""), "From the computer.\n\nBring the umbrella.");
  // words added to a note that grew elsewhere are not said twice
  assert.equal(joinNotes("Monday. Said yes.", "Monday. Wore the red coat.", "Monday."), "Monday. Said yes.\n\nWore the red coat.");
  assert.equal(joinNotes("Monday. Said yes.", "Said yes.", ""), "Monday. Said yes.");
  // cleared here while it grew there: what grew stays
  assert.equal(joinNotes("Monday. Said yes.", "", "Monday."), "Monday. Said yes.");
  // cleared there while it grew here: what was typed stays
  assert.equal(joinNotes("", "Monday. Said yes.", "Monday."), "Monday. Said yes.");
  // theirs came in over what was here already, and it was changed after that
  assert.equal(joinNotes("Said yes.\n\nMonday.", "Monday, 9 am.", "Monday."), "Said yes.\n\nMonday, 9 am.");
  assert.equal(joinNotes("Said yes.\n\nMonday.", "", "Monday."), "Said yes.");
});

test("a note is put into a kept reading, changed and taken out again, and nothing else in it moves", () => {
  const cards = [card("Six of Cups", "Past"), card("The Sun", "Present"), card("Death", "Future", true)];
  const bare = tarotText(THREE, cards, "Should I?", "", "Fine.", { clarifiers: [card("The Moon", "Clarifier 1")] });
  const noted = tarotText(THREE, cards, "Should I?", "Yes.\n\nNotes to self: ring Mum.", "Fine.", { clarifiers: [card("The Moon", "Clarifier 1")] });
  assert.equal(noteIn(bare), "");
  assert.equal(noteIn(noted), "Yes.\n\nNotes to self: ring Mum.");
  assert.equal(withNote(bare, noteIn(noted)), noted);
  assert.equal(withNote(noted, " "), bare);
  assert.equal(withNote(FORMAT_1, noteIn(FORMAT_1)), FORMAT_1);
  assert.equal(noteIn(withNote(FORMAT_1, "New.")), "New.");
});

test("two copies of one reading: a name given here, both notes, and every card drawn after", () => {
  const cards = [card("The Sun", "The card")];
  const copy = (title, note, clarifiers = []) => ({ title, text: tarotText(ONE, cards, "", note, "x", { clarifiers }) });
  const moon = card("The Moon", "Clarifier 1");
  assert.deepEqual(joinCopies(copy("One card", "There."), copy("Mine", ""), copy("One card", "")), copy("Mine", "There."));
  assert.deepEqual(joinCopies(copy("Theirs", ""), copy("One card", "Here."), copy("One card", "")), copy("Theirs", "Here."));
  assert.deepEqual(joinCopies(copy("One card", "There."), copy("One card", "Here.", [moon]), copy("One card", "")), copy("One card", "There.\n\nHere.", [moon]));
  assert.deepEqual(joinCopies(copy("One card", "Before."), copy("One card", ""), copy("One card", "Before.")), copy("One card", ""), "taken out here, and the same there: out");
  // no word of how it was: nothing is thrown away, and the account's name counts
  assert.deepEqual(joinCopies(copy("New name", "Long ago. And since."), copy("Old name", "Long ago.")), copy("New name", "Long ago. And since."));
  assert.deepEqual(joinCopies(copy("A", "Long ago."), copy("A", "Long ago. And since.")), copy("A", "Long ago. And since."));
});
