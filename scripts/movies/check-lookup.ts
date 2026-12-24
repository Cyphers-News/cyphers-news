/**
 * Checks how the video store finds a film: what it makes of a pasted link
 * (src/lib/movies/link.ts), what it takes from an article for "On the
 * record" (record.ts), and what it does when Wikipedia is slow, busy or
 * wrong (lookup.ts, against a pretend Wikipedia kept in this file). Prints
 * how many checks passed, and ends with an error code when one did not.
 *
 *   node --no-warnings scripts/movies/check-lookup.ts                          no network
 *   node --no-warnings scripts/movies/check-lookup.ts --live                   also looks up a dozen real films, slowly, and prints their record to be read
 *   node --no-warnings scripts/movies/check-lookup.ts --live "Jurassic Park"   the same for the films, links or IMDb numbers given
 *
 * The films and people in the offline part are made up.
 */
import { parseFilmLink, slugOf, titleOf, type FilmRef } from "../../src/lib/movies/link.ts";
import { withinLimit } from "../../src/lib/http/rate-limit.ts";
import { isWhole, lookupFilm, SORRY } from "../../src/lib/movies/lookup.ts";
import { readRecord, sentences } from "../../src/lib/movies/record.ts";
import type { Kind, LookupAnswer, LookupCode } from "../../src/lib/movies/types.ts";

let passed = 0;
const failed: string[] = [];
function check(what: string, got: unknown, want: unknown) {
  const [g, w] = [JSON.stringify(got), JSON.stringify(want)];
  if (g === w) passed++;
  else failed.push(`${what}\n     got  ${g}\n     want ${w}`);
}
const sleep = (ms: number) => new Promise((done) => setTimeout(done, ms));

/* ------------------------------------------------------------------- links */

const wiki = (title: string, lang = "en"): FilmRef => ({ kind: "wiki", lang, title });
const imdb = (id: string): FilmRef => ({ kind: "imdb", id });
const name = (title: string, year: number | null = null): FilmRef => ({ kind: "title", title, year });

const LINKS: [string, FilmRef | null][] = [
  // Wikipedia, as people copy it
  ["https://en.wikipedia.org/wiki/They_Live", wiki("They Live")],
  ["http://en.wikipedia.org/wiki/They_Live", wiki("They Live")],
  ["en.wikipedia.org/wiki/They_Live", wiki("They Live")],
  ["  https://en.m.wikipedia.org/wiki/They_Live#Plot  ", wiki("They Live")],
  ["https://www.wikipedia.org/wiki/They_Live?wprov=sfla1", wiki("They Live")],
  ["wikipedia.org/wiki/They_Live", wiki("They Live")],
  ["https://en.wikipedia.org/wiki/They_Live?utm_source=share&utm_medium=x#Legacy", wiki("They Live")],
  ["HTTPS://EN.WIKIPEDIA.ORG/wiki/They_Live", wiki("They Live")],
  ["https://en.wikipedia.org/w/index.php?title=Red_Dawn_(2012_film)&oldid=123", wiki("Red Dawn (2012 film)")],
  ["https://en.wikipedia.org/wiki/index.php?title=They_Live", wiki("They Live")],
  // other languages
  ["https://de.wikipedia.org/wiki/Sie_leben", wiki("Sie leben", "de")],
  ["https://de.m.wikipedia.org/wiki/Sie_leben", wiki("Sie leben", "de")],
  ["https://ja.wikipedia.org/wiki/ゼイリブ", wiki("ゼイリブ", "ja")],
  ["https://ja.wikipedia.org/wiki/%E3%82%BC%E3%82%A4%E3%83%AA%E3%83%96", wiki("ゼイリブ", "ja")],
  ["https://zh.wikipedia.org/zh-tw/%E6%A5%B5%E5%BA%A6%E7%A9%BA%E9%96%93", wiki("極度空間", "zh")],
  ["https://zh.wikipedia.org/zh/%E6%A5%B5%E5%BA%A6%E7%A9%BA%E9%96%93", wiki("極度空間", "zh")],
  ["https://zh-min-nan.wikipedia.org/wiki/Titanic", wiki("Titanic", "zh-min-nan")],
  ["https://jp.wikipedia.org/wiki/ゼイリブ", wiki("ゼイリブ", "ja")],
  ["https://ar.wikipedia.org/wiki/هم_يعيشون", wiki("هم يعيشون", "ar")],
  // titles with marks of their own
  ["https://en.wikipedia.org/wiki/Red_Dawn_(2012_film)", wiki("Red Dawn (2012 film)")],
  ["https://en.wikipedia.org/wiki/Red_Dawn_%282012_film%29", wiki("Red Dawn (2012 film)")],
  ["https://en.wikipedia.org/wiki/Who%27s_Afraid_of_Virginia_Woolf%3F_(film)", wiki("Who's Afraid of Virginia Woolf? (film)")],
  ["https://en.wikipedia.org/wiki/Monsters,_Inc.", wiki("Monsters, Inc.")],
  ["https://en.wikipedia.org/wiki/Airplane!", wiki("Airplane!")],
  ["https://en.wikipedia.org/wiki/Face/Off", wiki("Face/Off")],
  ["https://en.wikipedia.org/wiki/100%_Wolf", wiki("100% Wolf")],
  ["https://en.wikipedia.org/wiki/100%25_Wolf", wiki("100% Wolf")],
  // in the middle of a message
  ["Watch this (https://en.wikipedia.org/wiki/Red_Dawn_(2012_film)).", wiki("Red Dawn (2012 film)")],
  ["see https://en.wikipedia.org/wiki/They_Live. It's great", wiki("They Live")],
  ["They Live - Wikipedia https://en.wikipedia.org/wiki/They_Live", wiki("They Live")],
  ["[They Live](https://en.wikipedia.org/wiki/They_Live)", wiki("They Live")],
  ["<https://en.wikipedia.org/wiki/They_Live>", wiki("They Live")],
  ["https://example.com/review and https://en.wikipedia.org/wiki/They_Live", wiki("They Live")],
  // a hurried copy, and the marks a phone puts round a link
  ["ttps://en.wikipedia.org/wiki/They_Live", wiki("They Live")],
  ["https:/en.wikipedia.org/wiki/They_Live", wiki("They Live")],
  ["https//en.wikipedia.org/wiki/They_Live", wiki("They Live")],
  ["//en.wikipedia.org/wiki/They_Live", wiki("They Live")],
  ["\u202ahttps://en.wikipedia.org/wiki/They_Live\u202c", wiki("They Live")],
  ["https://en.wikipedia.org:443/wiki/They_Live", wiki("They Live")],
  // IMDb
  ["https://www.imdb.com/title/tt0096256/", imdb("tt0096256")],
  ["https://m.imdb.com/title/tt0096256/?ref_=fn_al_tt_1", imdb("tt0096256")],
  ["https://www.imdb.com/title/tt0096256/reviews?ref_=tt_urv", imdb("tt0096256")],
  ["https://www.imdb.com/de/title/tt0096256/", imdb("tt0096256")],
  ["https://www.imdb.com/es-es/title/tt0096256/", imdb("tt0096256")],
  ["imdb.com/title/tt21357150", imdb("tt21357150")],
  ["They Live (1988) - IMDb https://www.imdb.com/title/tt0096256/", imdb("tt0096256")],
  ["https://www.imdb.com//title/tt0096256/", imdb("tt0096256")],
  ["tt0096256", imdb("tt0096256")],
  ["TT0096256", imdb("tt0096256")],
  // names
  ["They Live", name("They Live")],
  ["They Live 1988", name("They Live", 1988)],
  ["They Live (1988)", name("They Live", 1988)],
  ["They Live, 1988", name("They Live", 1988)],
  ["“They Live” (1988)", name("They Live", 1988)],
  ["They_Live", name("They Live")],
  ["Red Dawn (2012 film)", name("Red Dawn", 2012)],
  ["1984", name("1984")],
  ["2012 (2009)", name("2012", 2009)],
  ["Blade Runner 2049", name("Blade Runner 2049")],
  ["Wonder Woman 1984", name("Wonder Woman", 1984)], // lookup.ts tries it as a whole name first
  ["Mr. & Mrs. Smith", name("Mr. & Mrs. Smith")],
  ["Dr. No", name("Dr. No")],
  ["E.T.", name("E.T.")],
  ["R.I.P.D. 2013", name("R.I.P.D.", 2013)],
  ["Mission: Impossible", name("Mission: Impossible")],
  ["They Live 1988 film", name("They Live", 1988)],
  ["They Live (1988) movie", name("They Live", 1988)],
  ["They Live (1988) ⭐ 7.2 | Action, Horror, Sci-Fi", name("They Live", 1988)],
  ["Invasion Los Angeles — Wikipédia", name("Invasion Los Angeles")],
  // names with a full stop or a stroke inside are not addresses
  ["Mr.Nobody", name("Mr.Nobody")],
  ["Let.It.Be", name("Let.It.Be")],
  ["The.Lego.Movie", name("The.Lego.Movie")],
  ["S.W.A.T.", name("S.W.A.T.")],
  ["Face/Off", name("Face/Off")],
  ["Fahrenheit 9/11", name("Fahrenheit 9/11")],
  ["8½", name("8½")],
  ["(500) Days of Summer", name("(500) Days of Summer")],
  ["千と千尋の神隠し", name("千と千尋の神隠し")],
  ["هم يعيشون 1988", name("هم يعيشون", 1988)],
  // links to anything else are not names
  ["https://letterboxd.com/film/they-live/", null],
  ["letterboxd.com/film/they-live", null],
  ["netflix.com", null],
  ["https://w.wiki/abc", null],
  ["https://www.imdb.com/name/nm0000118/", null],
  ["https://en.wikipedia.org/", null],
  ["https://en.wikipedia.org/wiki/", null],
  ["https://en.wikipedia.org/wiki/File:They_Live.jpg", null],
  ["https://en.wikipedia.org/wiki/Category:1988_films", null],
  ["https://en.wikipedia.org/wiki/Special:Search?search=film", null],
  ["https://en.wikipedia.org/wiki/They_Live%7CTop_Gun", null],
  // and links dressed up as Wikipedia's are not Wikipedia's
  ["https://evil.example/?u=https://en.wikipedia.org/wiki/They_Live", null],
  ["https://en.wikipedia.org.evil.example/wiki/They_Live", null],
  ["https://en.wikipedia.org@evil.example/wiki/They_Live", null],
  ["https://en.wikipedia.org:8443/wiki/They_Live", null],
  ["https://evilwikipedia.org/wiki/They_Live", null],
  ["https://notimdb.com/title/tt0096256/", null],
  ["ftp://en.wikipedia.org/wiki/They_Live", null],
  ["https://wikipedia.org@evil.example/wiki/They_Live", null],
  ["https://user:pw@en.wikipedia.org/wiki/They_Live", null],
  ["https://imdb.com.evil.example/title/tt0096256/", null],
  ["imdb.com.evil.example/title/tt0096256/", null],
  ["https://commons.wikipedia.org/wiki/They_Live", null],
  ["https://login.wikipedia.org/wiki/They_Live", null],
  ["https://x.y.wikipedia.org/wiki/They_Live", null],
  // with one letter that is not what it looks like (they are Cyrillic)
  ["https://en.wikipedi\u0430.org/wiki/They_Live", null],
  ["en.wikipedi\u0430.org/wiki/They_Live", null],
  ["https://\u0435n.wikipedia.org/wiki/They_Live", null],
  ["www.\u0456mdb.com/title/tt0096256/", null],
  // sites with no https:// in front, in any alphabet, and machines by their number
  ["example.com.au", null],
  ["youtu.be", null],
  ["bit.ly/3abc", null],
  ["пример.рф/фильм", null],
  ["someone@example.com", null],
  ["localhost:3200/wiki/They_Live", null],
  ["127.0.0.1/wiki/They_Live", null],
  ["http://169.254.169.254/latest/meta-data/", null],
  ["[::1]/wiki/They_Live", null],
  // IMDb's numbers for people and lists, and a film's with figures missing or too many
  ["nm0000118", null],
  ["ls055592025", null],
  ["tt123", null],
  ["https://www.imdb.com/title/tt0096256abc/", null],
  ["javascript:alert(1)", null],
  ["JaVaScRiPt:alert(1)//en.wikipedia.org/wiki/They_Live", null],
  ["see javascript:alert(1)", null],
  ["data:text/html,They Live", null],
  ["data:text/html,https://en.wikipedia.org/wiki/They_Live", null],
  ["view-source:https://en.wikipedia.org/wiki/They_Live", null],
  // nothing there
  ["", null],
  ["   ", null],
  ["!!!", null],
  ["🎬", null],
  ["a".repeat(3000), null],
];
for (const [text, want] of LINKS) check(`parseFilmLink(${JSON.stringify(text.slice(0, 90))})`, parseFilmLink(text), want);

for (const [title, slug] of [
  ["They Live", "They_Live"],
  ["Red Dawn (2012 film)", "Red_Dawn_(2012_film)"],
  ["E.T. the Extra-Terrestrial", "E.T._the_Extra-Terrestrial"],
]) {
  check(`slugOf(${title})`, slugOf(title), slug);
  check(`titleOf(${slug})`, titleOf(slug), title);
}
check("titleOf leaves a title as it is", titleOf(" They  Live "), "They Live");
{
  // the longest text the reader takes, made of the pieces its patterns look for
  const began = performance.now();
  for (const unit of ["co.uk.", "a.", "https://", "www.", "(1988) ", "tt0096256", "!?.", "'", "/title/", "@a.", "::", "₿"]) parseFilmLink(unit.repeat(2000 / unit.length));
  check(`strange links are read quickly (${Math.round(performance.now() - began)} ms)`, performance.now() - began < 1500, true);
}

/* --------------------------------------------------------------- sentences */

/** Each row is a paragraph, written as the sentences it should be cut into. */
const PARAGRAPHS: string[][] = [
  ["The film opened in May.", "It closed in June."],
  ["The U.S. Navy read the script.", "The U.S. Army did not."],
  ["The film did well in the U.S.", "The rest of the world was slower."],
  ["Lt. Col. Ann Example and Dr. J. R. Sample advised the crew.", "Maj. Gen. Sample did not."],
  ["It was No. 1 for three weeks.", "By July it was No. 12 on the chart."],
  ["Example Pictures Inc. paid for the film.", "Sample Bros. Studios released it."],
  ["Filming began on Jan. 5, 1987.", "In 1988, it was cut again."],
  ["It was made after World War I.", "Nobody in it had fought."],
  ['He said "The Navy read it. The Navy liked it." and left.', "She stayed."],
  ["He said “It sold. It sold well.” and left.", "She stayed."],
  ['One paper opened with " and closed with ”: "It sold. It sold well.”', "She stayed."],
  ["The scene (shot at night. In the rain.) was cut.", "It is lost."],
  ["“Is it a film?” asked one critic.", "“It is an advert!” said another."],
  ["The crew waited ... and waited.", "Then it rained."],
  ["The studio agreed.", "Example noted that the Navy had not."],
];
for (const want of PARAGRAPHS) check(`sentences(${JSON.stringify(want[0].slice(0, 60))} …)`, sentences(want.join(" ")), want);
check("sentences: the space lost after a full stop is put back", sentences("The studio agreed to the change.Example did not."), ["The studio agreed to the change.", "Example did not."]);

/* ------------------------------------------------------------------ record */

const INTRO = "The Long Watch is a 1987 American war film directed by Ann Example and starring Sam Sample.";
const article = (section: string, ...lines: string[]) => `${INTRO}\n\n== ${section} ==\n${lines.join("\n")}\n`;

/** What belongs on the record, alone in its section, and what it is about. */
const ON_THE_RECORD: [string, Kind, string][] = [
  ["Production", "Military", "The Navy lent the producers two destroyers after a mutiny was taken out of the script."],
  ["Development", "Military", "The Department of Defense withdrew its support when the director refused to cut the scene."],
  ["Reception", "Military", "The Navy set up recruitment booths in the theaters that showed the film."],
  ["Filming", "Military", "More than 300 sailors from the base served as extras in the evacuation scenes."],
  ["Influence", "Military", "The film helped to restore the military's image after the war."],
  ["Production", "Spy agency", "The Central Intelligence Agency paid for the film in secret and had its ending rewritten."],
  ["Filming", "Spy agency", "It was the first production allowed to film inside the CIA headquarters in Virginia."],
  ["Background", "Government", "The Office of War Information reviewed the script and asked for a kinder view of the Allies."],
  ["Release", "Government", "The film was screened at the White House for members of Congress."],
  ["Reception", "Government", "Several critics dismissed the film as propaganda."],
  ["Marketing", "Advert", "The car company paid $2 million for its new model to appear in the chase."],
  ["Critical response", "Advert", "One reviewer counted eleven product placements before the hero had said a word."],
  ["Marketing", "Advert", "The studio partnered with a burger chain on a promotional campaign that cost more than the film."],
  ["Release", "Cut or changed", "Censors in China removed eleven minutes of the film before it was shown there."],
  ["Release", "Cut or changed", "The film was banned in Malaysia for a map that appears in one scene."],
  ["Post-production", "Cut or changed", "The invaders were changed from Chinese to North Korean to keep the film in Chinese theaters."],
  ["Critical response", "Us v them", "One reviewer called it a jingoistic cartoon with real helicopters."],
  ["Reception", "Us v them", "Soviet officials denounced the film as an insult to their country."],
  ["Release", "Scare", "The film toured the country as a warning about the dangers of marijuana."],
  ["Themes", "Shown openly", "The film is a satire of consumerism, with an order to buy behind every billboard."],
  ["Filming locations", "Military", "The Navy did not permit filming at the base where the story is set."],
  ["Production", "Government", "NASA helped the writers with the science of the film and read every draft."],
  ["Production", "Military", "It was made under the auspices of the Department of Defense and shown to every recruit."],
  ["Release", "Cut or changed", "The studio had the film re-edited to make it more acceptable to North Korea."],
  ["Release", "Cut or changed", "It was banned in three states and several cities."],
  ["Development", "Cut or changed", "A co-owner left the project over fears that its themes could anger the Chinese government."],
  ["Legacy", "Government", "A militia used the film to recruit new members in the 1970s."],
  ["Critical response", "Government", 'One reviewer called it "shameless propaganda" and left before the end.'],
  ["Critical response", "Us v them", 'The paper wrote that the "[f]ilm is splendid anti-Axis propaganda" and gave it four stars.'],
];
for (const [section, kind, line] of ON_THE_RECORD) check(`on the record: ${line}`, readRecord(article(section, line)), [{ kind, section, text: line }]);
check("on the record: the introduction", readRecord(`${INTRO} The Pentagon asked for changes to the script and got them.\n`), [
  { kind: "Military", section: "Introduction", text: "The Pentagon asked for changes to the script and got them." },
]);
check("on the record: a heading under a heading", readRecord(article("Production", "=== Naval cooperation ===", ON_THE_RECORD[0][2])).map((r) => r.section), ["Naval cooperation"]);

/** What only sounds like it, and must be left out. */
const LEFT_OUT: [string, string][] = [
  // the story, the people in it, the music, the prizes, the other films
  ["Plot", "The Navy refuses to help the captain, so he changes the script of the ceremony himself."],
  ["Synopsis", "The CIA paid for the film that the hero is making, and wants its ending rewritten."],
  ["Cast", "Sam Sample as a CIA agent who helped to make a propaganda film."],
  ["Characters", "The admiral is based on a real one, and the Navy approved the script of his speech."],
  ["Music", "The Navy supplied a band for the march that opens the film."],
  ["Soundtrack", "The Army approved the use of its song in the film."],
  ["Accolades", "The film was given an award by the Department of Defense."],
  ["See also", "Propaganda in the United States and the films that the Pentagon supported."],
  ["References", "How the Pentagon changed the script of a film, a study by the Department of Defense."],
  ["Sequel", "The Navy declined to support a second film after reading its script."],
  // a passing mention
  ["Production", "The director had served in the Navy for six years before he turned to making films."],
  ["Casting", "Example plays an Army nurse, and it was her first part in a film."],
  ["Writing", "The hero of the film is a former CIA agent with a grudge."],
  ["Casting", "Sample, a retired Marine Corps sergeant, was cast after one screen test."],
  ["Critical response", "She wrote that an army of extras could not have saved the film."],
  ["Production", "The Library of Congress and the Salvation Army both appear in the film."],
  ["Design", "The Pentagon set was built in London, with help from the crew of another film."],
  ["Design", "The screens in the NORAD set employed a new design that allowed them to be filmed."],
  // the powerful in the story, or on the set, or in another film
  ["Themes", "The chancellor is a purist, with foreigners as the target of his party's propaganda and persecution."],
  ["Reception", "The film follows a CIA agent who is asked to write a propaganda film for the Army."],
  ["Production", "The crew insisted that NASA has never given any astronaut a pill like the one in the film."],
  ["Filming", "More scenes were filmed in May, the propaganda broadcasts among them."],
  ["Reception", "Several other films about the same war were made with help from the Army."],
  ["Legacy", "A sequel was made with the full support of the Air Force."],
  ["Home media", "The film was released on DVD with an essay on how the Navy helped the crew."],
  ["In popular culture", "The Navy used the film in a training course for its recruits."],
  // a joke about an advert, and what a film warns of
  ["Parodies", "The film has a brief parody of the ad campaign by Example Beer near its end."],
  ["Critical response", "The paper wrote that the film examines the dangers of bigotry and xenophobia in one small town."],
  // a critic who says that it is not
  ["Critical response", "She wrote that the film stays clear of jingoism and never turns into propaganda."],
  // somebody without a name, and nobody before to say who
  ["Production", "He then persuaded the Navy to lend the film two destroyers for a week."],
  ["Reception", "Both were criticized as propaganda for the Army when the film came out."],
  ["Reception", "Others criticized the film as propaganda for the Army when it came out."],
  // a government in the day's news
  ["Filming", "Filming stopped when the government ordered a lockdown during the COVID-19 pandemic."],
  ["Filming", "The production moved to Canada for a tax credit that the government had just raised."],
  // nothing to do with any of it
  ["Reception", "The film opened at number one and earned $40 million in its first week."],
  ["Production", "The storm was made with fire hoses and two aircraft engines."],
  // too short, too long, not whole, somebody's words with their name lost, about children
  ["Production", "The Navy helped the film."],
  ["Production", `The Navy lent the film a ship${" and then another ship".repeat(14)}.`],
  ["Production", "The Navy read the script of the film twice and asked for these changes:"],
  ["Production", "We could not have made the film without the help of the Navy, who gave us a ship."],
  ["Production", "The Navy lent the film a ship, but I always thought that we should have built one."],
  ["Production", "The Navy lent the film a ship on which children were shown how to salute."],
];
for (const [section, line] of LEFT_OUT) check(`left out (${section}): ${line.slice(0, 100)}`, readRecord(article(section, line)), []);
check("left out: a section under the plot", readRecord(article("Plot", "=== Production ===", ON_THE_RECORD[0][2])), []);

const LEANING = "The Navy read the script twice before it agreed to help. That help ended when the Navy saw the last scene of the film.";
check("a sentence that leans on the one before is told with it", readRecord(article("Production", LEANING)).map((r) => r.text), [LEANING]);
check(
  "somebody's words are told with who said them",
  readRecord(article("Production", 'The producer admitted as much to a reporter in 1990. "The Navy approved every page of our script before we shot it."')).map((r) => r.text),
  ['The producer admitted as much to a reporter in 1990. "The Navy approved every page of our script before we shot it."'],
);
check("a quotation set apart on the page is not Wikipedia's own words", readRecord(article("Reception", "One critic wrote:", "The Navy paid for this film and wrote its script, and it shows.")), []);
check(
  "nor is one stuck to the words around it",
  readRecord(article("Reception", "Example wrote:The Navy paid for this film and wrote its script, and it shows.Many agreed with her about the acting in it.")),
  [],
);
check(
  "who is meant is told with it",
  readRecord(article("Production", "The producer had known an admiral for thirty years. He then persuaded the Navy to lend the film two destroyers for a week.")).map((r) => r.text),
  ["The producer had known an admiral for thirty years. He then persuaded the Navy to lend the film two destroyers for a week."],
);
check("marks that turn the text round are taken out", readRecord(article("Production", `\u202e${ON_THE_RECORD[0][2].replace("Navy", "Na\u200bvy")}\u202c`)).map((r) => r.text), [ON_THE_RECORD[0][2]]);
check("a sort of line told once is worth less the next time, and four extras' stories do not fill the case", (() => {
  const ships = ["Alpha", "Bravo", "Charlie", "Delta", "Echo", "Foxtrot"].map((ship, i) => `Company ${ship} brought ${i + 2} dozen sailors who served as extras for its harbor scenes near pier ${i + 20}.`);
  const got = readRecord(article("Filming", ...ships, "The film was banned in Malaysia for a map that appears in one scene."));
  return [got.length < 5, got.some((r) => r.kind === "Cut or changed")];
})(), [true, true]);
check("news given twice is told once", readRecord(`${INTRO} The Navy lent the film two destroyers and a crew of ninety.\n\n== Production ==\nThe Navy lent the film two destroyers, with a crew of ninety sailors.\n`).length, 1);

const everything = readRecord(ON_THE_RECORD.map(([section, , line], i) => `== ${section} ${i} ==\n${line}`).join("\n"));
check("at most six lines", everything.length, 6);
check("not all of one kind", new Set(everything.map((r) => r.kind)).size >= 3, true);
const [WEAK, STRONG] = ["One reviewer called it a jingoistic cartoon with real helicopters.", "The Navy lent the producers two destroyers after a mutiny was taken out of the script."];
check("the best line first, wherever it stands", readRecord(article("Production", WEAK, STRONG)).map((r) => r.text), [STRONG, WEAK]);
check("whole sentences of the article, 40 to 320 letters", everything.every((r) => r.text.length >= 40 && r.text.length <= 320 && ON_THE_RECORD.some(([, , line]) => line === r.text)), true);
for (const odd of ["", "\n\n", "== ==", "== Production ==", "=".repeat(5000), "== Production ==\n\u0000(((\"\"\"", "The Navy"]) check(`nothing in, nothing out: ${JSON.stringify(odd.slice(0, 30))}`, readRecord(odd), []);

// anybody can edit an article: none may hold the server up
const HOSTILE = ["(Aa. ", '"The Navy. ', "...", "A. B. ", "a:b ", "The film was banned and banned the film in "];
const began = performance.now();
for (const unit of HOSTILE) readRecord(`== Production ==\n${Array.from({ length: 60 }, () => unit + unit.slice(1).repeat(9900 / unit.length)).join("\n")}`);
check(`strange articles are read quickly (${Math.round(performance.now() - began)} ms)`, performance.now() - began < 5000, true);

/* ----------------------------------------------- lookups, without a network */

type Claims = Record<string, unknown[]>;
type Article = { is: string; about?: string; intro?: string; /** "| runtime = …", as the article's source has it */ runs?: string; categories?: string[]; picture?: string; width?: number; disambiguation?: true; claims?: Claims };
const item = (id: string) => ({ id });
const minutes = (n: number) => ({ amount: `+${n}`, unit: "http://www.wikidata.org/entity/Q7727" });
const day = (time: string) => ({ time: `+${time}T00:00:00Z`, precision: 11 });
const PICTURES = "https://upload.wikimedia.org/wikipedia/en/a/ab/";

/** A Wikipedia of made-up articles, and what Wikidata says each is. */
const SHELF: Record<string, Article> = {
  "The Long Watch (1987 film)": {
    is: "Q1",
    about: "1987 film by Ann Example",
    intro: `${INTRO} It was released on May 1, 1987.\n\n== Production ==\n${ON_THE_RECORD[0][2]}`,
    picture: `${PICTURES}Long_Watch.jpg?utm_source=x`,
    width: 250,
    claims: { P31: [item("Q11424")], P57: [item("Q100")], P136: [item("Q369747")], P345: ["tt1234567"], P577: [day("1987-05-01"), day("1988-01-01")], P2047: [minutes(101)] },
  },
  "The Other Watch": { is: "Q2", about: "American film", picture: `${PICTURES}Other.jpg`, width: 2000, claims: { P31: [item("Q11424")], P57: [item("Q100"), item("Q101")], P577: [day("1990-01-01")] } },
  "Watch in Motion": { is: "Q3", about: "1953 film", picture: `${PICTURES}Motion.webm`, width: 300, claims: { P31: [item("Q24862")] } },
  "Watch Without Wikidata": { is: "Q4", about: "1951 film by Bo Sample", claims: { P31: [item("Q11424")] } },
  "Watch, the Novel": { is: "Q5", about: "1980 novel by Ann Example", claims: { P31: [item("Q7725634")] } },
  "Watch, the Series": { is: "Q6", about: "American television series", claims: { P31: [item("Q5398426")] } },
  "Watch Films": { is: "Q7", about: "American film series", claims: { P31: [item("Q24856")] } },
  "Ann Example": { is: "Q100", about: "American film director", claims: { P31: [item("Q5")] } },
  Watch: { is: "Q8", about: "Topics referred to by the same term", disambiguation: true },
  "Watch of Shame": { is: "Q9", about: "1940 film", categories: ["1940 films", "Nazi propaganda films"], claims: { P31: [item("Q11424")] } },
  "Watch After Dark": { is: "Q10", about: "1975 film", categories: ["1970s pornographic films"], claims: { P31: [item("Q11424")] } },
  "Watch by Night": { is: "Q91", about: "1974 Japanese film", categories: ["1974 films", "Pink films"], claims: { P31: [item("Q11424")] } },
  "Watch, Drawn": { is: "Q92", about: "1998 anime film", categories: ["1998 films", "Hentai anime and manga"], claims: { P31: [item("Q11424")] } },
  // one that everybody knows as one film, whatever its article says
  "Loose Change": { is: "Q93", about: "2005–2009 series of films by Bo Sample", claims: { P31: [item("Q24856")], P57: [item("Q101")] } },
  "Watch Against Shame": { is: "Q11", about: "1943 film", categories: ["American anti-Nazi propaganda films"], claims: { P31: [item("Q11424")] } },
  "Late Watch": { is: "Q12", about: "1999 film", claims: { P31: [item("Q11424")], P345: ["tt7654321"] } },
  "Busy Watch": { is: "Q13", about: "2001 film", claims: { P31: [item("Q11424")] } },
  "Watch at War": { is: "Q14", about: "1943 film", categories: ["Nazi World War II propaganda films"], claims: { P31: [item("Q11424")] } },
  "Watch Town": { is: "Q15", about: "Town in Example County", claims: { P31: [item("Q486972")] } },
  "The Watch Band": { is: "Q16", about: "Rock group", claims: { P31: [item("Q215380")] } },
  "Watch Movie": { is: "Q17", about: "2008 film", claims: { P31: [item("Q11424")] } },
  "Last Watch": { is: "Q18", about: "2008 film", claims: { P31: [item("Q11424")] } },
  "Watch Out!": { is: "Q19", about: "1980 film", intro: "Watch Out! A Story of the Sea (also known as (Sea) Watch) is a 1980 film directed by Bo Sample.", claims: { P31: [item("Q11424")] } },
  "(500) Watches": { is: "Q20", about: "2009 film", intro: "(500) Watches (stylized as (500)WATCHES) is a 2009 film directed by Bo Sample.", claims: { P31: [item("Q11424")] } },
  "Watch School": { is: "Q21", about: "2004 film by Bo Sample", intro: "Watch School is a 2004 film about children who learn to keep watch. The cast includes Sam Sample and nine others.", claims: { P31: [item("Q11424")] } },
  "Watch List": {
    is: "Q22",
    about: "2005 film",
    intro: `Watch List is a 2005 war film that was written by and starring Sam Sample, was first shown on November 4, 2005, and tells of a year${" and a day".repeat(20)}.`,
    claims: { P31: [item("Q11424")], P57: [item("Q102")] },
  },
  "Watch \u202eTurned": { is: "Q23", about: "2006 film", picture: `${PICTURES}${"%E3%82%BC".repeat(70)}.jpg`, width: 300, claims: { P31: [item("Q11424")] } },
};
/** The running time as articles write it, and what it says; where it says nothing sure, Wikidata's 77. */
const RUNS: [string, number][] = [
  ["94 minutes<!--Theatrical runtime: 93:41--><ref>{{cite web |title=Watch, 120 minutes}}</ref>", 94],
  ["1 hour 34 minutes", 94],
  ["{{duration|h=1|m=34}}", 94],
  ["{{plainlist|\n* 142 minutes (premiere)<ref name=a />\n* 139 minutes (general release)\n}}", 139],
  ["91&nbsp;minutes (theatrical cut)<br />93 minutes (director's cut)", 91],
  ["133–193 minutes", 77],
  ["", 77],
];
RUNS.forEach(([runs], i) => (SHELF[`Watch Number ${i}`] = { is: `Q3${i}`, about: "1988 film", runs, claims: { P31: [item("Q11424")], P2047: [minutes(77)] } }));
const LABELS: Record<string, string> = { Q11424: "film", Q369747: "war film", Q24862: "short film", Q7725634: "literary work", Q5398426: "television series", Q24856: "film series", Q5: "human", Q486972: "human settlement", Q215380: "musical group", Q100: "Ann Example", Q101: "Bo Sample", Q102: "Example ".repeat(40).trim() };

/** What goes wrong next, keyed by a word in the address; each is used once unless it says always. */
let trouble: { when: RegExp; then: () => Response | Promise<Response>; always?: true }[] = [];
let asked: { url: URL; init: RequestInit }[] = [];
const json = (data: unknown) => new Response(JSON.stringify(data), { status: 200, headers: { "content-type": "application/json" } });

function pretend(url: URL): Response {
  const q = url.searchParams;
  if (url.hostname === "www.wikidata.org") {
    if (q.get("list") === "search") {
      const id = q.get("srsearch")!.split("=")[1];
      return json({ query: { search: Object.values(SHELF).flatMap((a) => (a.claims?.P345?.includes(id) ? [{ title: a.is }] : [])) } });
    }
    const labels = q.get("props") === "labels";
    const entities = q.get("ids")!.split("|").map((id) => {
      const [title, a] = Object.entries(SHELF).find(([, x]) => x.is === id) ?? [];
      const claims = Object.fromEntries(Object.entries(a?.claims ?? {}).map(([p, vs]) => [p, vs.map((value) => ({ rank: "normal", mainsnak: { datavalue: { value } } }))]));
      return [id, labels ? { id, labels: LABELS[id] ? { en: { value: LABELS[id] } } : {} } : { id, claims, sitelinks: title ? { enwiki: { title } } : {} }];
    });
    return json({ entities: Object.fromEntries(entities) });
  }
  if (q.get("titles")?.startsWith("Spezial:")) return json({ query: { pages: [{ ns: -1, title: q.get("titles"), special: true }] } });
  if (url.hostname === "de.wikipedia.org") {
    const title = q.get("titles");
    const langlinks = title === "Die lange Wache" ? [{ title: "The Long Watch (1987 film)" }] : undefined;
    return json({ query: { pages: [langlinks || title === "Nur auf Deutsch" ? { title, ns: 0, langlinks } : { title, missing: true }] } });
  }
  const page = (title: string) => {
    const a = SHELF[title];
    if (!a) return { title, missing: true };
    const image = a.picture && {
      pageimage: a.picture.split("/").at(-1)!.split("?")[0],
      original: { source: a.picture, width: a.width!, height: 400 },
      thumbnail: { source: a.picture.replace("//upload.", "//thumb.").replace("/en/", "/en/thumb/") + "/500px-Cover.jpg", width: 500, height: 750 },
    };
    return {
      title,
      ns: 0,
      description: a.about,
      extract: a.intro ?? `${title} is a film.`,
      ...(a.runs === undefined ? {} : { revisions: [{ slots: { main: { content: `{{Infobox film\n| name = ${title}\n| runtime = ${a.runs}\n| country = Example\n| budget = 5 minutes\n}}` } } }] }),
      categories: (a.categories ?? []).map((c) => ({ title: `Category:${c}` })),
      templates: a.claims?.P31?.some((k) => /Q11424|Q24862/.test((k as { id: string }).id)) ? [{ title: "Template:Infobox film" }] : [],
      pageprops: { wikibase_item: a.is, ...(a.disambiguation ? { disambiguation: "" } : {}) },
      ...image,
    };
  };
  if (q.get("generator") === "search") {
    const number = `tt${/\d+/.exec(q.get("gsrsearch")!)![0]}`;
    return json({ query: { pages: Object.entries(SHELF).flatMap(([title, a]) => (a.claims?.P345?.includes(number) ? [page(title)] : [])) } });
  }
  if (q.get("list") === "search") return json({ query: { search: Object.keys(SHELF).flatMap((title) => (title.toLowerCase().includes(q.get("srsearch")!.replace(/ (?:\d{4} )?film$/, "")) ? [{ title }] : [])) } });
  return json({ query: { pages: q.get("titles")!.split("|").map(page) } });
}

const network = globalThis.fetch;
globalThis.fetch = (async (input: string, init: RequestInit) => {
  const url = new URL(input);
  asked.push({ url, init });
  const t = trouble.find((x) => x.when.test(decodeURIComponent(url.href.replace(/\+/g, " "))));
  if (t && !t.always) trouble = trouble.filter((x) => x !== t);
  return t ? t.then() : pretend(url);
}) as typeof fetch;

const film = (a: LookupAnswer) => ("film" in a ? a.film : null);
const code = (a: LookupAnswer): LookupCode | "film" => ("code" in a ? a.code : "film");
const tooMany = (seconds: number) => () => new Response("", { status: 429, headers: { "retry-after": String(seconds) } });
const everyRequest: typeof asked = [];
/** One lookup: what it said, and how many questions it took. */
async function look(ref: FilmRef | null, ...wrong: typeof trouble): Promise<[LookupAnswer, number]> {
  trouble = wrong;
  asked = [];
  const answer = await shop.lookupFilm(ref!);
  everyRequest.push(...asked);
  return [answer, asked.length];
}
type Shop = Pick<typeof import("../../src/lib/movies/lookup.ts"), "lookupFilm" | "isWhole" | "SORRY">;
let shop: Shop = { lookupFilm, isWhole, SORRY };
let shops = 0;
/** The lookup as it is on a server that has just started: nothing remembered, nobody has told it to wait, and no questions asked in the last minute (their count is the one thing the copies share). */
async function anotherShop() {
  withinLimit("wikimedia", 150, 60_000, Date.now() + 61_000);
  shop = (await import(`../../src/lib/movies/lookup.ts?shop=${++shops}`)) as Shop;
}

const LONG_WATCH = {
  wiki: "The Long Watch (1987 film)",
  title: "The Long Watch",
  year: 1987,
  director: "Ann Example",
  minutes: 101,
  imdb: "tt1234567",
  poster: `${PICTURES}Long_Watch.jpg`,
  blurb: `${INTRO} It was released on May 1, 1987.`,
  type: "war",
  segments: [],
  record: [{ kind: "Military", section: "Production", text: ON_THE_RECORD[0][2] }],
};
{
  const [a, n] = await look(wiki("The Long Watch (1987 film)"));
  check("an article link", a, { film: LONG_WATCH });
  check("takes three questions", n, 3);
  check("and is whole", isWhole(a), true);
  check("asked again, it takes none", (await look(wiki("The Long Watch (1987 film)")))[1], 0);
  check("a German link", film((await look(wiki("Die lange Wache", "de")))[0])?.wiki, LONG_WATCH.wiki);
  check("a German page that is not there", code((await look(wiki("Nichts", "de")))[0]), "not-found");
  check("a German film with no English page", (await look(wiki("Nur auf Deutsch", "de")))[0], { error: "That film has no page on the English Wikipedia yet.", code: "not-found" });
  check("an IMDb number", film((await look(imdb("tt1234567")))[0]), LONG_WATCH);
  check("a name", film((await look(name("the long watch", 1987)))[0])?.wiki, LONG_WATCH.wiki);
  check("a name nobody has", code((await look(name("Zzqqxy Blorp")))[0]), "not-found");
}
{
  const [a] = await look(wiki("The Other Watch"));
  check("two directors", film(a)?.director, "Ann Example and Bo Sample");
  check("a year from Wikidata", film(a)?.year, 1990);
  check("a wide cover comes as the 500 px copy, from the one host", film(a)?.poster, "https://upload.wikimedia.org/wikipedia/en/thumb/a/ab/Other.jpg/500px-Cover.jpg");
  check("a film's own video is no cover", film((await look(wiki("Watch in Motion")))[0])?.poster, null);
}
for (const [title, want] of [
  ["Watch, the Novel", "not-a-film"],
  ["Watch, the Series", "not-a-film"],
  ["Watch Films", "not-a-film"],
  ["Ann Example", "not-a-film"],
  ["Watch", "not-a-film"],
  ["Watch of Shame", "not-stocked"],
  ["Watch After Dark", "not-stocked"],
  ["Watch by Night", "not-stocked"],
  ["Watch, Drawn", "not-stocked"],
  ["Watch Against Shame", "film"],
  ["Loose Change", "film"],
  ["Watch at War", "not-stocked"],
  ["No Such Watch", "not-found"],
] as const) check(`${title} is ${want}`, code((await look(wiki(title)))[0]), want);
check("a film in parts is one film, of the year of its first", [film((await look(wiki("Loose Change")))[0])].map((f) => [f?.title, f?.year, f?.director])[0], ["Loose Change", 2005, "Bo Sample"]);
for (const [title, want] of [
  ["Ann Example", "That's a person, not a film. Paste one of their films."],
  ["Watch Town", SORRY["not-a-film"]], // a "human settlement" is nobody
  ["The Watch Band", "That's music, not a film."],
]) {
  const [a] = await look(wiki(title));
  check(`what is said of ${title}`, "error" in a && a.error, want);
}
check("a search page in another language is no film", code((await look(wiki("Spezial:Suche", "de")))[0]), "not-a-film");
for (const bad of [wiki("Watch|Late Watch"), wiki("Watch", "evil.example/"), wiki("Watch", "x"), wiki("Watch", "commons"), wiki("Watch", "xn--n-itb"), wiki("Watch", "EN"), wiki(""), imdb("tt1&x=2")]) {
  const [a, n] = await look(bad);
  check(`${JSON.stringify(bad)} is refused without a question`, [code(a), n], ["bad-link", 0]);
}
{
  check("the question mark of the sentence round a link", film((await look(wiki("Last Watch?")))[0])?.wiki, "Last Watch");
  check("a title's own is kept", film((await look(wiki("Watch Out!")))[0])?.wiki, "Watch Out!");
  check("a name with the word movie after it", film((await look(name("last watch movie", 2008)))[0])?.wiki, "Last Watch");
  check("unless it is the film's own", film((await look(name("Watch Movie")))[0])?.wiki, "Watch Movie");
}
{
  // the back of the box
  check("a name with a shout and brackets in it opens the blurb whole", film((await look(wiki("Watch Out!")))[0])?.blurb, "Watch Out! A Story of the Sea is a 1980 film directed by Bo Sample.");
  check("a bracket at the front is the film's own", film((await look(wiki("(500) Watches")))[0])?.blurb, "(500) Watches is a 2009 film directed by Bo Sample.");
  check("an opening that will not do: Wikipedia's short description", film((await look(wiki("Watch School")))[0])?.blurb, "2004 film by Bo Sample.");
  const list = film((await look(wiki("Watch List")))[0]);
  check("a long one ends at a comma, never inside a date or on a by", list?.blurb, "Watch List is a 2005 war film that was written by and starring Sam Sample, was first shown on November 4, 2005.");
  check("no more letters than there is room for", [list?.director?.length, list?.director?.at(-1)], [200, "…"]);
  const turned = film((await look(wiki("Watch \u202eTurned")))[0]);
  check("a title that would turn the page's text round, and a cover with too long an address", [turned?.title, turned?.poster], ["Watch Turned", null]);
}
for (const [i, [runs, want]] of RUNS.entries()) check(`runs ${JSON.stringify(runs.slice(0, 60))}`, film((await look(wiki(`Watch Number ${i}`)))[0])?.minutes, want);
{
  const down = { when: /wikidata/, then: () => Promise.reject(new TypeError("fetch failed")), always: true as const };
  const [a] = await look(wiki("Watch Without Wikidata"), down);
  check("Wikidata down: the film is boxed from Wikipedia alone", [film(a)?.title, film(a)?.year, film(a)?.director, film(a)?.minutes], ["Watch Without Wikidata", 1951, "Bo Sample", null]);
  check("and is marked as half read", isWhole(a), false);
  const [b] = await look(imdb("tt7654321"), { when: /haswbstatement/, then: () => new Response("", { status: 500 }) });
  check("Wikidata's search down: the number is looked for in the articles", film(b)?.wiki, "Late Watch");
  const [c] = await look(wiki("Busy Watch"), { when: /Busy Watch/, then: tooMany(1) });
  check("asked to wait a second, it waits and asks again", film(c)?.wiki, "Busy Watch");
}
for (const [what, want, then] of [
  ["asked to wait a minute", "busy", tooMany(60)],
  ["busy, in an ordinary answer", "busy", () => json({ error: { code: "cirrussearch-too-busy-error" } })],
  ["a broken server", "upstream", () => new Response("no", { status: 500 })],
  ["an answer that is not JSON", "upstream", () => new Response("<html>", { status: 200 })],
  ["no network", "upstream", () => Promise.reject(new TypeError("fetch failed"))],
  ["an answer with nothing in it", "not-found", () => json({})],
] as [string, LookupCode, () => Response][]) {
  await anotherShop();
  const title = `Watch ${want} ${what}`;
  check(what, code((await look(wiki(title), { when: /titles=/, then, always: true }))[0]), want);
}
{
  await anotherShop();
  trouble = [];
  asked = [];
  const both = await Promise.all([shop.lookupFilm(wiki("Watch Films")), shop.lookupFilm(name("late watch")), shop.lookupFilm(name("late watch"))]);
  check("two people asking at once share one read", both[1] === both[2], true);
}
{
  // the gate everybody's questions leave by
  await anotherShop();
  await look(wiki("Busy Watch"), { when: /titles=/, then: tooMany(60) });
  check("told to wait a minute, nobody asks anything meanwhile", await look(wiki("Late Watch")).then(([a, n]) => [code(a), n]), ["busy", 0]);
  await anotherShop();
  await look(wiki("Busy Watch"), { when: /titles=/, then: () => new Response("", { status: 503, headers: { "retry-after": "60" } }) });
  check("one service in trouble keeps nobody from the other", code((await look(wiki("Late Watch")))[0]), "film");

  await anotherShop();
  let [now, most] = [0, 0];
  const slowly = { when: /./, always: true as const, then: async () => (await sleep(5), new Response("{}", { status: 200 })) };
  const counting = globalThis.fetch;
  globalThis.fetch = (async (...x: Parameters<typeof fetch>) => {
    most = Math.max(most, ++now);
    return counting(...x).finally(() => now--);
  }) as typeof fetch;
  trouble = [slowly];
  const all = await Promise.all(Array.from({ length: 12 }, (_, i) => shop.lookupFilm(wiki(`Watch at Once ${i}`))));
  globalThis.fetch = counting;
  check("twelve people at once: three questions at a time, and everybody is answered", [most, all.map(code).join()], [3, Array(12).fill("not-found").join()]);
}
{
  await anotherShop();
  await look(wiki("Late Watch"));
  for (let i = 0; i < 1000; i++) await shop.lookupFilm(wiki(`Watch|${i}`));
  check("a thousand nonsense links do not push a film out", (await look(wiki("Late Watch")))[1], 0);
}
{
  // a minute's questions, all asked just under a minute ago
  await anotherShop();
  while (withinLimit("wikimedia", 150, 60_000, Date.now() - 59_000));
  check("a minute's worth of questions asked, the next waits for the minute to pass", await look(wiki("Late Watch")).then(([a, n]) => [code(a), n]), ["busy", 0]);
  await sleep(1100);
  check("and is then answered", code((await look(wiki("Watch Movie")))[0]), "film");
}
const HOSTS = /^(?:[a-z][a-z-]{0,10}[a-z]\.wikipedia\.org|www\.wikidata\.org)$/;
check("every question went to Wikipedia or Wikidata", everyRequest.every(({ url }) => url.protocol === "https:" && HOSTS.test(url.hostname) && url.pathname === "/w/api.php"), true);
check("and none may be sent elsewhere, or wait for ever", everyRequest.every(({ init }) => init.redirect === "error" && init.signal instanceof AbortSignal), true);

/* --------------------------------------------------------- lookups, for real */

type Real = [text: string, want: Partial<Record<"wiki" | "title" | "year" | "director" | "imdb" | "poster", unknown>> | LookupCode, record?: Kind | "nothing"];
const REAL: Real[] = [
  ["https://en.wikipedia.org/wiki/They_Live", { title: "They Live", year: 1988, director: "John Carpenter", imdb: "tt0096256" }, "Shown openly"],
  ["https://en.m.wikipedia.org/wiki/Top_Gun?wprov=sfla1", { title: "Top Gun", year: 1986, director: "Tony Scott", imdb: "tt0092099" }, "Military"],
  ["https://en.wikipedia.org/wiki/Red_Dawn", { title: "Red Dawn", year: 1984 }, "Us v them"],
  ["https://en.wikipedia.org/wiki/Red_Dawn_(2012_film)", { title: "Red Dawn", year: 2012 }, "Cut or changed"],
  ["https://de.wikipedia.org/wiki/Sie_leben", { wiki: "They Live" }],
  ["https://www.imdb.com/title/tt0137523/", { title: "Fight Club", year: 1999 }, "Shown openly"],
  ["Casablanca 1942", { title: "Casablanca", year: 1942 }, "Government"],
  ["https://en.wikipedia.org/wiki/Signal_30", { title: "Signal 30", poster: null }, "nothing"],
  ["https://en.wikipedia.org/wiki/The_X-Files", "not-a-film"],
  ["https://en.wikipedia.org/wiki/John_Carpenter", "not-a-film"],
  ["https://en.wikipedia.org/wiki/Triumph_of_the_Will", "not-stocked"],
  ["https://www.imdb.com/title/tt99999999/", "not-found"],
];

async function live() {
  // one question at a time, a plain name for ourselves, as long a wait as we are asked for, and a rest between: Wikimedia gives a visitor with no address of its own ten questions a minute
  const kept = new Map<string, string>();
  let line: Promise<unknown> = Promise.resolve();
  const polite = async (url: string): Promise<Response> => {
    for (let n = 0; !kept.has(url); n++) {
      await sleep(6300);
      const res = await network(url, { headers: { "user-agent": "film-notes/1.0", accept: "application/json" }, redirect: "error", signal: AbortSignal.timeout(20_000) });
      const text = await res.text();
      // "not now" comes as a 429, or inside an ordinary answer
      const later = res.status === 429 || (res.ok && /^\{"error":\{"code":"[^"]*(?:ratelimited|too-busy|maxlag)/.test(text));
      if (later && n < 5) await sleep((Number(res.headers.get("retry-after")) || 20) * 1000 + 1000);
      else if (res.ok && !later) kept.set(url, text);
      else return new Response(text, { status: res.status });
    }
    return new Response(kept.get(url), { status: 200 });
  };
  globalThis.fetch = ((url: string) => {
    const turn = line.then(() => polite(url));
    line = turn.catch(() => {});
    return turn;
  }) as typeof fetch;

  const given = process.argv.slice(2).filter((x) => !x.startsWith("--"));
  for (const [text, want, record] of given.length ? given.map((x): Real => [x, {}]) : REAL) {
    const ref = parseFilmLink(text);
    if (!ref) {
      console.log(`\n${text}\n  not a link to a film`);
      continue;
    }
    let a: LookupAnswer = { error: "", code: "busy" };
    // a wait longer than a visitor would stand for ends a lookup, or leaves a film half read: it is tried again from what was already answered, with nothing remembered of the time before
    for (let n = 0, done = false; n < 5 && !done; n++) {
      const fresh = (await import(`../../src/lib/movies/lookup.ts?again=${encodeURIComponent(text)}${n}`)) as typeof import("../../src/lib/movies/lookup.ts");
      a = await fresh.lookupFilm(ref);
      done = "code" in a ? a.code !== "busy" && a.code !== "upstream" : fresh.isWhole(a);
    }
    const f = film(a);
    console.log(`\n${text}\n  ${f ? `${f.title} (${f.year}), ${f.director ?? "no director"}, ${f.minutes ?? "?"} min` : `${code(a)}: ${"error" in a ? a.error : ""}`}`);
    for (const r of f?.record ?? []) console.log(`  [${r.kind} · ${r.section}] ${r.text}`);
    if (typeof want === "string") check(`live: ${text}`, code(a), want);
    else if (Object.keys(want).length) check(`live: ${text}`, f && Object.fromEntries(Object.keys(want).map((k) => [k, f[k as keyof typeof f]])), want);
    if (record) check(`live: ${text}, on the record`, record === "nothing" ? f?.record.length === 0 : f?.record.some((r) => r.kind === record), true);
    if (f?.poster && f.title === "They Live") {
      await sleep(6300);
      const res = await network(f.poster, { headers: { "user-agent": "film-notes/1.0" } });
      check("live: the cover is a picture the store may draw with", [res.status, res.headers.get("content-type"), res.headers.get("access-control-allow-origin")], [200, "image/jpeg", "*"]);
      await res.body?.cancel();
    }
  }
}
if (process.argv.includes("--live")) await live();

/* -------------------------------------------------------------------- result */

for (const f of failed) console.log(`FAILED ${f}`);
console.log(`${passed} of ${passed + failed.length} checks passed`);
if (failed.length) process.exitCode = 1;
