import test from "node:test";
import assert from "node:assert/strict";
import { drawnIn, FX, fxFor, fxInWords, fxOfDay, isSeason, letterOf, MOST_FX, NO_FX, SEASON_COLOUR, seasonOf } from "../src/lib/year/fx.ts";
import { readLabel, writeLabel } from "../src/lib/year/label.ts";

/* The words that light an animation on the calendar, and the ones that must not. */

const LIGHTS = {
  birthday: ["Mum's birthday", "bday drinks", "Joe's B-day", "🎂 Priya", "Birthday trip to Rome", "Birthday party at ours", "Mum's 60th", "Nan's 90th party", "Call Mum, her birthday", "Birthday video call with Nan"],
  date: ["Date night", "First date", "Our anniversary", "Wedding of the year", "Honeymoon in Crete", "Date with Sam", "Dinner with Sam ❤️", "Engagement party", "Getting engaged", "Valentine's dinner", "Date", "Date!!", "Date 8pm", "Date, Friday 7.30pm", "Date w/ Sam", "Date w Sam", "date nite", "2nd date", "Blind date", "Date: cinema", "Anniversary", "10th anniversary", "Mum and Dad's anniversary", "Anniversary dinner"],
  stream: ["Northlight stream", "10:00 live stream", "Livestream with the band", "Going live", "Go live tonight", "Live at 8", "Live Q&A", "🔴 tonight", "Charity live-stream", "Streaming all night", "Live", "Live 8pm", "LIVE 7pm", "8pm live", "Live Friday 8pm", "Live 20:00 GMT", "Northlight live", "Northlight LIVE!!!", "We're live", "Live on Pulse", "Decode live w/ chat", "Live show 9pm", "Live: the big reveal", "Harbour Coffee is live"],
  launch: ["Harbour Coffee launch week", "Launch day", "Book launch", "Shop goes live", "Release day", "Album release", "Merch drop", "Grand opening", "🚀 the new site", "Website go-live", "Gallery opening", "Go live with the new site", "Website live", "Shop now live", "New collection drops", "Album out", "New video out Friday", "Ep 5 release", "Tickets on sale", "Pre-order opens", "Relaunch", "Premiere 7pm", "Film premiere"],
  party: ["New Year's Eve party", "Launch party", "Hen do", "Christmas do", "Night out", "Rave", "Karaoke", "Housewarming", "Summer ball", "🎉 at Joe's", "Book launch party", "Holiday party", "NYE", "Girls' night", "Boys' night", "Girls night in", "Ladies night", "Priya's hen", "Stag weekend", "Baby shower"],
  gig: ["Gig at the Lantern Room", "Concert", "Festival weekend", "Open mic", "Band practice", "DJ set", "Soundcheck 5pm", "🎸 lesson", "Live music at the pub", "Carol service", "Live at the Lantern Room", "See Northlight live", "Olly DJing", "Tour starts", "Musical with Mum"],
  deadline: ["Lantern Books draft due", "Essay deadline", "Rent due", "Due: tax return", "Closing date for the grant", "Last day to apply", "Applications close", "Invoice due today", "⏰ submit", "Submit tax return", "Hand in essay", "Passport expires", "Edit due"],
  holiday: ["Holiday", "Holiday in Spain", "Family holiday", "Rome trip", "Weekend away", "City break", "Flight 10:05", "Flight to Rome", "Road trip", "✈️ Lisbon", "Summer holidays!", "Away in Devon", "Holiday week", "Holiday for two weeks", "Mum on holiday", "Camping", "Cruise", "Annual leave", "Weekend in Rome", "Beach day"],
};

const NOTHING = [
  // "live", "date" and "due" on their own mean nothing yet
  "live in Leeds", "Where I live", "Learn to live with it", "Live on my own from today", "Live-in nanny starts", "Live alone", "We live now by the sea", "Alive and kicking", "Olive harvest", "Deliver the parcel",
  "Due date", "Baby due", "Late due to snow", "Due diligence call", "Overdue library book", "No deadline yet",
  "Save the date", "Date for the diary", "Update with Tom", "Set a date with the plumber", "First date for filming", "Play date with Olly", "Launch date with the bank", "Date: TBC", "Date in the diary", "Out of date passport", "No date yet",
  // half of the word, or another sense of it
  "Promo shoot", "Tripod delivery", "Partial refund", "Gigantic order", "Upstream work", "Press release", "Guilt trip", "Trip to the dentist", "Flight of stairs", "Fly tipping report", "Rave review", "Third party review", "Party wall survey", "Working party", "Gig economy talk", "20 gigs of data", "Revenue stream", "Work streams", "Streaming subscription", "Opening hours", "Bash out the report", "Hang washing on air dryer", "Work do list",
  // getting ready for it, or talking about it
  "Holiday packing list", "Holiday request form", "Holiday pay", "Holiday club form", "Book flights", "Pack for holiday", "Buy concert tickets", "Pick up party food", "Plan the launch", "Launch checklist", "Launch meeting", "Pre-launch jitters", "Book launch planning", "Social engagement stats", "Engagement report", "Send Northlight proposal", "Proposal to Lantern Books",
  // the work about it is no party either (these lit up before)
  "Premiere edit", "Edit in Premiere", "Export from premiere", "Wedding invoice", "Wedding dress fitting", "Wedding photographer call", "Valentine's Day post", "Harbour Coffee anniversary", "Company anniversary post", "10 year anniversary sale", "Engagement up 20%", "Buy birthday card", "Birthday present for Mum", "Post birthday reel", "Birthday shoot", "Launch reel edit", "Launch day content", "Party photos edit", "Gig poster design", "Date night reel idea", "Record stream intro", "Stream clips", "Holiday campaign", "Day trip video edit", "Set up for the gig", "School trip money",
  "Airport run", "Airport pick up Mum", "Collect Sam from airport", "Flight case delivery", "Trip hop playlist", "Musical chairs", "Love Island final", "I love this song", "Sister due", "Product drop off",
  // a bank holiday is the calendar's, not a trip
  "Bank holiday", "Early May bank holiday",
  "Work", "Dentist", "Northlight", "",
];

test("eight animations, each with a letter of its own that a label takes", () => {
  assert.equal(FX.length, 8);
  assert.equal(new Set([...FX.map((f) => f.letter), NO_FX]).size, 9);
  for (const f of FX) {
    assert.deepEqual(readLabel(writeLabel("x", undefined, undefined, { fx: f.letter })).mark, { fx: f.letter });
    assert.equal(letterOf(f.kind), f.letter);
  }
  assert.deepEqual(Object.keys(LIGHTS).sort(), FX.map((f) => f.kind).sort());
});

for (const [kind, lines] of Object.entries(LIGHTS)) {
  test(`words that light ${kind}`, () => {
    for (const line of lines) assert.equal(fxInWords(line), kind, line);
  });
}

test("words that must light nothing", () => {
  assert.ok(NOTHING.length > 60);
  for (const line of NOTHING) assert.equal(fxInWords(line), null, line);
});

test("no line is slow to read, however odd", () => {
  const started = performance.now();
  for (const line of ["1".repeat(80), "8pm ".repeat(20), "live ".repeat(16), `${"a ".repeat(38)}live`, `see ${"x ".repeat(30)}live`, "- ".repeat(40), "Работа", "生日", "—", "8pm", "tonight"]) for (let i = 0; i < 50; i++) fxInWords(line);
  assert.ok(performance.now() - started < 500);
  for (const line of ["Работа", "生日", "—", "8pm", "tonight", "Friday 8pm"]) assert.equal(fxInWords(line), null, line);
});

test("one picked by hand, or none, beats the words", () => {
  assert.deepEqual(fxFor("Northlight stream", undefined), { kind: "stream", byHand: false });
  assert.deepEqual(fxFor("Northlight stream", { fx: "p" }), { kind: "party", byHand: true });
  assert.deepEqual(fxFor("Northlight stream", { fx: NO_FX }), { kind: null, byHand: true });
  assert.deepEqual(fxFor("Dentist", { fx: "g" }), { kind: "gig", byHand: true });
  assert.deepEqual(fxFor("Dentist", { brand: "k7q" }), { kind: null, byHand: false });
  assert.deepEqual(fxFor("Northlight stream", { fx: "z" }), { kind: "stream", byHand: false });
});

test("the calendar's own holidays have a quiet one each", () => {
  for (const [name, season] of Object.entries({ "Christmas Eve": "snow", "Christmas Day": "snow", "Boxing Day": "snow", "New Year's Eve": "fireworks", "New Year's Day": "fireworks", "Bonfire Night": "fireworks", "Valentine's Day": "hearts", "St Patrick's Day": "shamrocks", Halloween: "spooks", "Easter Sunday": "easter", "Easter Monday": "easter" })) {
    assert.equal(seasonOf(name), season, name);
    assert.ok(isSeason(season));
  }
  for (const name of ["Christmas Day (bank holiday)", "Mother's Day", "Early May bank holiday", "toString", "constructor", ""]) assert.equal(seasonOf(name), null, name);
  assert.equal(isSeason("stream"), false);
});

test("a holiday's drawing has its own colour, not the rose its words are in", () => {
  const rose = "#ff5c7a";
  assert.equal(drawnIn({ fx: "snow", colour: rose }), SEASON_COLOUR.snow);
  assert.equal(drawnIn({ fx: "shamrocks", colour: rose }), SEASON_COLOUR.shamrocks);
  // a member's own is in its brand's, and so is a thing with no drawing
  assert.equal(drawnIn({ fx: "stream", colour: "#b0e01c" }), "#b0e01c");
  assert.equal(drawnIn({ colour: rose }), rose);
  for (const [season, hex] of Object.entries(SEASON_COLOUR)) {
    assert.match(hex, /^#[0-9a-f]{6}$/, season);
    // only hearts are red: snow, fireworks, clover, ghosts and eggs are not (found 25 Dec: a pink snowflake in Guy mode)
    const [r, g] = [parseInt(hex.slice(1, 3), 16), parseInt(hex.slice(3, 5), 16)];
    assert.equal(r > g + 40, season === "hearts", season);
  }
});

test("two at most on a day, the member's own before the calendar's", () => {
  const of = (...items) => fxOfDay(items.map((i) => (typeof i === "string" ? { fx: i } : i))).map((i) => i.fx);
  assert.equal(MOST_FX, 2);
  assert.deepEqual(of(), []);
  assert.deepEqual(of("snow"), ["snow"]);
  assert.deepEqual(of("snow", "party"), ["party", "snow"]);
  assert.deepEqual(of("snow", "party", "stream"), ["party", "stream"]);
  assert.deepEqual(of("stream", "stream", "gig"), ["stream", "gig"]);
  // a date on Valentine's Day: its hearts are the same hearts
  assert.deepEqual(of("hearts", "date"), ["date"]);
  // finished and faint things play nothing, and most days have none
  assert.deepEqual(of({ fx: "launch", done: true }, { fx: "birthday", faint: true }, {}, "deadline"), ["deadline"]);
});
