import test from "node:test";
import assert from "node:assert/strict";
import {
  baseOf,
  brandNamed,
  brandsIn,
  cleanName,
  colourFor,
  contrast,
  DARK_INK,
  FIRST_LOOK,
  goneOf,
  inKit,
  inkOn,
  isHex,
  KITS,
  kitOf,
  LIGHT_INK,
  litOf,
  mix,
  MODES,
  newKey,
  nextColour,
  palette,
  NO_BRAND,
  readBrand,
  readLook,
  suggestBrands,
  toHex,
  writeBrand,
  writeLook,
} from "../src/lib/year/look.ts";

// ---- a colour's measure --------------------------------------------------------
// Björn Ottosson's OKLab (distance ×100), and red-green colour blindness as Machado and others draw it.

const toLinear = (c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const rgb = (hex) => [1, 3, 5].map((i) => toLinear(parseInt(hex.slice(i, i + 2), 16) / 255));
const SIGHT = {
  protan: [0.152286, 1.052583, -0.204868, 0.114503, 0.786281, 0.099216, -0.003882, -0.048116, 1.051998],
  deutan: [0.367322, 0.860646, -0.227968, 0.280085, 0.672501, 0.047413, -0.01182, 0.04294, 0.968881],
};
const seenAs = ([r, g, b], m) => (m ? [0, 3, 6].map((i) => Math.min(1, Math.max(0, m[i] * r + m[i + 1] * g + m[i + 2] * b))) : [r, g, b]);
function lab(hex, sight) {
  const [r, g, b] = seenAs(rgb(hex), SIGHT[sight]);
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return [0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s, 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s];
}
const apart = (a, b, sight) => {
  const [p, q] = [lab(a, sight), lab(b, sight)];
  return 100 * Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]);
};
function hsl(hex) {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
  const [hi, lo] = [Math.max(r, g, b), Math.min(r, g, b)];
  const d = hi - lo;
  const l = (hi + lo) / 2;
  const h = d === 0 ? 0 : hi === r ? ((g - b) / d + 6) % 6 : hi === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [h * 60, d === 0 ? 0 : d / (1 - Math.abs(2 * l - 1)), l];
}
/** Purple and lilac, orange and brown: by hue, leaving out near-white and grey. */
function unwelcome(hex) {
  const [h, s, l] = hsl(hex);
  if (l > 0.94 || s < 0.12) return false;
  return (h > 10 && h < 50) || (l < 0.5 && h >= 50 && h < 62) || (h > 236 && h < 325);
}
const GOLD = "#ffd65c";
const ICE = "#9cc8ff";
const SQUARE = "#121418";
const kits = Object.entries(KITS).flatMap(([mode, list]) => list.map((k) => ({ mode, ...k })));

test("three modes, three kits each, eight named colours a kit", () => {
  assert.deepEqual(MODES.map((m) => m.id), ["girl", "guy", "cyphers"]);
  for (const m of MODES) assert.equal(KITS[m.id].length, 3);
  assert.equal(new Set(kits.map((k) => k.id)).size, 9);
  for (const k of kits) {
    assert.equal(k.colours.length, 8, k.name);
    assert.equal(new Set(k.colours.map((c) => c.hex)).size, 8, k.name);
    assert.equal(new Set(k.colours.map((c) => c.name)).size, 8, k.name);
    for (const c of k.colours) assert.ok(isHex(c.hex) && c.name.length > 2, `${k.name} ${c.name}`);
  }
});

test("no kit and no mode holds purple, lilac, orange or brown", () => {
  // the measure knows them when it sees them
  for (const hex of ["#8a2be2", "#c7b6ff", "#d1c4ff", "#a020f0", "#ff8c00", "#ffa95c", "#8b4513", "#5c3a21", "#b06a2c", "#e0c0ff"]) assert.ok(unwelcome(hex), hex);
  for (const k of kits) for (const c of k.colours) assert.ok(!unwelcome(c.hex), `${k.name}: ${c.name} ${c.hex}`);
  for (const m of MODES) assert.ok(!unwelcome(m.base), m.name);
});

test("any two colours of a kit are easy to tell apart, with red-green colour blindness too", () => {
  for (const k of kits) {
    for (let i = 0; i < 8; i++) {
      for (let j = i + 1; j < 8; j++) {
        const [a, b] = [k.colours[i], k.colours[j]];
        assert.ok(apart(a.hex, b.hex) >= 13.5, `${k.name}: ${a.name} and ${b.name} ${apart(a.hex, b.hex).toFixed(1)}`);
        for (const sight of ["protan", "deutan"]) assert.ok(apart(a.hex, b.hex, sight) >= 7, `${k.name}: ${a.name} and ${b.name}, ${sight} ${apart(a.hex, b.hex, sight).toFixed(1)}`);
      }
    }
  }
});

test("a kit's colours stand clear of birthday gold, the sky's blue, their mode's own colour and an empty square", () => {
  for (const k of kits) {
    for (const c of k.colours) {
      assert.ok(apart(c.hex, GOLD) >= 11, `${k.name}: ${c.name} and gold ${apart(c.hex, GOLD).toFixed(1)}`);
      assert.ok(apart(c.hex, ICE) >= 9, `${k.name}: ${c.name} and the sky ${apart(c.hex, ICE).toFixed(1)}`);
      assert.ok(apart(c.hex, baseOf(k.mode)) >= 11, `${k.name}: ${c.name} and the mode ${apart(c.hex, baseOf(k.mode)).toFixed(1)}`);
      assert.ok(contrast(c.hex, SQUARE) >= 2.2, `${k.name}: ${c.name} on an empty square ${contrast(c.hex, SQUARE).toFixed(2)}`);
    }
  }
  // guy mode's blue is not the sky's
  assert.ok(apart(baseOf("guy"), ICE) >= 13.5);
});

// ---- ink -------------------------------------------------------------------------

/** 200 colours all over the place, the same ones every run. */
function* anyColours() {
  let seed = 24;
  const next = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
  for (let i = 0; i < 200; i++) yield `#${Array.from({ length: 3 }, () => Math.floor(next() * 256).toString(16).padStart(2, "0")).join("")}`;
}
const EXTREMES = ["#000000", "#ffffff", "#000080", "#0a0a0a", "#ecff3a", "#808080", "#777777", "#757575", "#767676", "#7a7a7a", "#ff0000", "#0000ff", "#00ff00", "#ff2f92", "#3f8cff"];
const EVERY = [...anyColours(), ...EXTREMES, ...kits.flatMap((k) => k.colours.map((c) => c.hex)), ...MODES.map((m) => m.base), GOLD, ICE];

test("words read at 4.5 to 1 on any colour a member can pick, today and once the day has gone", () => {
  for (const c of EVERY) {
    for (const on of [c, goneOf(c)]) {
      const ink = inkOn(on);
      assert.ok([DARK_INK, LIGHT_INK, "#000000"].includes(ink));
      assert.ok(contrast(on, ink) >= 4.5, `${ink} on ${on}: ${contrast(on, ink).toFixed(2)}`);
      // an entry's own strip on the square: a white veil under dark ink, a black one under white (year.module.css)
      const strip = ink === LIGHT_INK ? mix(on, "#000000", 0.22) : mix(on, "#ffffff", 0.3);
      assert.ok(contrast(strip, ink) >= 4.5, `${ink} on the strip of ${on}`);
    }
  }
});

test("a colour used as ink on the dark panels is lightened until it reads", () => {
  for (const c of EVERY) for (const panel of ["#191d1b", "#0c1410", SQUARE]) assert.ok(contrast(litOf(c), panel) >= 4.5, `${litOf(c)} for ${c} on ${panel}`);
  // and left alone where it reads already
  assert.equal(litOf("#3ae1da"), "#3ae1da");
  assert.equal(litOf("#ffffff"), "#ffffff");
});

test("only a real colour is ever kept", () => {
  for (const bad of ["red", "#fff", "#FF5FAE", "#ff5fae ", "ff5fae", "#ff5fa", "#ff5fae00", "url(x)", "", null, undefined, 5, {}]) assert.equal(isHex(bad), false, String(bad));
  assert.equal(isHex("#ff5fae"), true);
  assert.equal(toHex("FF5FAE"), "#ff5fae");
  assert.equal(toHex(" #f5a "), "#ff55aa");
  for (const bad of ["", "#", "pink", "#12", "#1234", "12345g", "javascript:1"]) assert.equal(toHex(bad), null, bad);
});

// ---- how it is kept ---------------------------------------------------------------

test("the look goes there and back, and a broken one is no look", () => {
  for (const m of MODES) for (const k of KITS[m.id]) for (const fx of [true, false]) assert.deepEqual(readLook(writeLook({ mode: m.id, kit: k.id, fx })), { mode: m.id, kit: k.id, fx });
  assert.equal(writeLook({ mode: "guy", kit: "racing", fx: false }), "guy racing still");
  // a kit of another mode, or none: the mode's first
  assert.deepEqual(readLook("girl racing fx"), { mode: "girl", kit: "candy", fx: true });
  assert.deepEqual(readLook("guy"), { mode: "guy", kit: "racing", fx: true });
  for (const bad of ["", "pink candy fx", "girl candy fx more", "Girl candy", "09:30 girl"]) assert.equal(readLook(bad), null, bad);
  // nobody is pink unless they pick it
  assert.equal(FIRST_LOOK.mode, "cyphers");
  assert.equal(baseOf(FIRST_LOOK.mode), "#3ae1da");
});

test("a brand's row goes there and back, and nothing else is a brand", () => {
  assert.deepEqual(readBrand("b-k7q", writeBrand("#ff5fae", "  Harbour   Coffee ")), { key: "k7q", name: "Harbour Coffee", colour: "#ff5fae" });
  assert.equal(cleanName("x".repeat(40)).length, 32);
  assert.equal(writeBrand("#ff5fae", "x".repeat(60)).length, 40);
  for (const [id, label] of [
    ["b-k7q", ""],
    ["b-k7q", "#ff5fae"],
    ["b-k7q", "#ff5fae "],
    ["b-k7q", "#FF5FAE Northlight"],
    ["b-k7q", "red Northlight"],
    ["b-kkk", "#ff5fae Northlight"],
    ["n-k7q", "#ff5fae Northlight"],
    [`b-${NO_BRAND}`, "#ff5fae Northlight"],
  ])
    assert.equal(readBrand(id, label), null, `${id} ${label}`);
});

test("the same name from two devices is one brand, and entries marked with either find it", () => {
  const row = (id, label, updated) => ({ id, label, updated });
  const brands = brandsIn([row("b-a1a", "#ff2f92 Northlight", "2026-12-24T10:00:00Z"), row("n-1", "#ff2f92 Northlight", "2026-12-24T10:00:00Z"), row("b-b2b", "#22b8ff northlight", "2026-12-24T11:00:00Z"), row("b-c3c", "#b0e01c Lantern Books", "2026-12-24T09:00:00Z"), row("b-d4d", "", "2026-12-24T12:00:00Z")]);
  assert.deepEqual(brands, [
    { key: "b2b", name: "northlight", colour: "#22b8ff", also: ["a1a"] },
    { key: "c3c", name: "Lantern Books", colour: "#b0e01c" },
  ]);
  for (const key of ["a1a", "b2b"]) assert.equal(colourFor("Dentist", { brand: key }, { mode: "girl", brands }).colour, "#22b8ff");
});

test("a new key is one nobody has", () => {
  const taken = new Set(["a0a"]);
  let n = 0;
  // the first tries land on one that is taken and on the reserved one
  const tries = [0, 0, 0, 13 / 26, 0, 13 / 26, 10 / 26, 0.7, 16 / 26];
  assert.equal(newKey(taken, () => tries[n++]), "k7q");
  const many = new Set();
  for (let i = 0; i < 300; i++) many.add(newKey(many));
  assert.equal(many.size, 300);
  for (const k of many) assert.match(k, /^[a-z]\d[a-z]$/);
});

// ---- which colour an entry gets -----------------------------------------------------

const brand = (key, name, colour) => ({ key, name, colour });
const NORTH = brand("a1a", "Northlight", "#ff2f92");
const HARBOUR = brand("b2b", "Harbour", "#22b8ff");
const COFFEE = brand("c3c", "Harbour Coffee", "#b0e01c");
const ART = brand("d4d", "Art", "#98134a");
const paint = { mode: "girl", brands: [NORTH, HARBOUR, COFFEE, ART] };

test("an entry's colour: its own choice, then the brand its words name, then the mode's", () => {
  const of = (text, mark) => colourFor(text, mark, paint);
  assert.deepEqual(of("Dentist"), { colour: "#ff8fc8", brand: null, byHand: false });
  assert.deepEqual(of("Northlight stream"), { colour: NORTH.colour, brand: NORTH, byHand: false });
  assert.deepEqual(of("Northlight stream", { brand: "c3c" }), { colour: COFFEE.colour, brand: COFFEE, byHand: true });
  assert.deepEqual(of("Northlight stream", { colour: "#000000" }), { colour: "#000000", brand: null, byHand: true });
  assert.deepEqual(of("Northlight stream", { brand: NO_BRAND }), { colour: "#ff8fc8", brand: null, byHand: true });
  // a brand that has gone, or a colour that isn't one: the words decide
  assert.equal(of("Northlight stream", { brand: "z9z" }).brand, NORTH);
  assert.equal(of("Northlight stream", { colour: "url(x)" }).brand, NORTH);
  // an animation alone leaves the colour to the words
  assert.equal(of("Northlight stream", { fx: "s" }).brand, NORTH);
  for (const m of MODES) assert.equal(colourFor("Dentist", undefined, { mode: m.id, brands: [] }).colour, m.base);
});

test("a name counts as whole words only, the longest first, then the one that stands first", () => {
  const named = (text) => brandNamed(text, paint.brands)?.name ?? null;
  assert.equal(named("Art class"), "Art");
  assert.equal(named("art, then lunch"), "Art");
  assert.equal(named("ART"), "Art");
  assert.equal(named("(Art)"), "Art");
  assert.equal(named("Art's opening"), "Art");
  for (const text of ["party", "Party at ours", "Bart's party", "start", "Artist talk", "Smart", "art1", "Ärtig"]) assert.equal(named(text), null, text);
  assert.equal(named("Harbour Coffee launch"), "Harbour Coffee");
  assert.equal(named("Harbour walk"), "Harbour");
  assert.equal(named("harbour   coffee"), "Harbour Coffee");
  assert.equal(named("Harbour, coffee"), "Harbour");
  assert.equal(brandNamed("Beta before Acme", [brand("a1a", "Acme", "#111111"), brand("b2b", "Beta", "#222222")]).name, "Beta");
  // accents and capitals make no difference, either way round
  assert.equal(brandNamed("eclair & co drop", [brand("a1a", "Éclair & Co", "#111111")]).name, "Éclair & Co");
  assert.equal(brandNamed("ÉCLAIR & CO drop", [brand("a1a", "Eclair & Co", "#111111")]).name, "Eclair & Co");
  // a name with signs in it is only a name
  assert.equal(brandNamed("a.b", [brand("a1a", "a.b", "#111111")]).name, "a.b");
  assert.equal(brandNamed("axb", [brand("a1a", "a.b", "#111111")]), null);
  assert.equal(brandNamed("anything", [brand("a1a", "", "#111111")]), null);
});

test("colours are handed out in the kit's order, and move with it", () => {
  const candy = { mode: "girl", kit: "candy" };
  const ballet = { mode: "girl", kit: "ballet" };
  const [sweets, shoes] = [kitOf(candy).colours, kitOf(ballet).colours];
  const worn = [];
  for (let i = 0; i < 8; i++) worn.push(nextColour(candy, worn));
  assert.deepEqual(worn, sweets.map((c) => c.hex));
  assert.equal(inKit(sweets[3].hex, candy, ballet), shoes[3].hex);
  assert.equal(inKit("#123456", candy, ballet), "#123456");
});

test("the ninth brand doesn't look like the first", () => {
  const look = (k) => ({ mode: k.mode, kit: k.id });
  for (const k of kits) {
    const all = palette(look(k));
    assert.equal(all.length, 24);
    const worn = [];
    for (let i = 0; i < 12; i++) worn.push(nextColour(look(k), worn));
    // twelve brands, twelve colours, all of this mode's, and the later ones not to be mistaken for one before them
    assert.equal(new Set(worn).size, 12, k.name);
    for (const [i, hex] of worn.entries()) {
      assert.ok(all.includes(hex), `${k.name} ${hex}`);
      if (i > 7) for (const before of worn.slice(0, i)) assert.ok(apart(hex, before) >= 7, `${k.name}: ${hex} and ${before} ${apart(hex, before).toFixed(1)}`);
    }
    // a change of kit moves every one of them to a colour of its own, and back
    for (const other of kits.filter((o) => o.mode === k.mode)) {
      const moved = worn.map((hex) => inKit(hex, look(k), look(other)));
      assert.equal(new Set(moved).size, 12, `${k.name} to ${other.name}`);
      assert.deepEqual(moved.map((hex) => inKit(hex, look(other), look(k))), worn);
    }
    // twenty-four brands: each its own while there are any left, and no pink out of the blue
    for (let i = 12; i < 24; i++) worn.push(nextColour(look(k), worn));
    const pink = k.mode === "cyphers" && k.id !== "neon";
    assert.equal(new Set(worn).size, pink ? 23 : 24, k.name);
    assert.equal(worn.includes("#fd259e"), k.id === "neon", k.name);
  }
});

test("a new brand is not handed a colour like the custom one another brand wears", () => {
  const matrix = { mode: "cyphers", kit: "matrix" };
  const own = kitOf(matrix).colours.map((c) => c.hex);
  const [, red, blue] = own;
  // a lime of their own: the kit's lime waits, its red goes first
  assert.equal(nextColour(matrix, ["#b0e01c"]), red);
  assert.equal(nextColour(matrix, ["#ff2020", "#a0ff50"]), blue);
  // a custom colour like none of the kit's changes nothing
  for (const k of kits) assert.equal(nextColour({ mode: k.mode, kit: k.id }, ["#7a4a9c"]), k.colours[0].hex, k.name);
  // and with every colour of the mode taken, the kit's least worn comes round again
  const all = palette(matrix);
  assert.equal(nextColour(matrix, [...all, ...own.filter((hex) => hex !== blue)]), blue);
});

// ---- brands found in their own entries -------------------------------------------------

/** Their names alone, and only the ones that come ready ticked. */
const named = (texts, known) => suggestBrands(texts, known).map((g) => g.name);
const ticked = (texts) => suggestBrands(texts).filter((g) => g.sure).map((g) => g.name);

test("brands and projects are found in the member's own entries", () => {
  assert.deepEqual(new Set(named(["Northlight stream", "Harbour Coffee launch week", "Date night", "Lantern Books draft due", "Mum's birthday", "Holiday packing list"])), new Set(["Northlight", "Harbour Coffee", "Lantern Books"]));
  // one word that comes back
  assert.deepEqual(named(["Brightside again", "Ask Brightside", "Dentist"]), ["Brightside"]);
  assert.deepEqual(named(["Brightside again", "Dentist"]), []);
  // somebody you call is as likely a person
  assert.deepEqual(named(["Call Olly", "Olly again", "Dentist"]), []);
  assert.deepEqual(named(["Fern & Ivy invoice", "Send Fern & Ivy the proofs"]), ["Fern & Ivy"]);
  // a known one is not offered again
  assert.deepEqual(named(["Northlight stream", "Northlight edit"], [{ name: "northlight" }]), []);
});

test("typed without capitals, a name is what comes back beside a word of work", () => {
  assert.deepEqual(named(["northlight stream", "northlight edit", "dentist"]), ["Northlight"]);
  assert.deepEqual(named(["harbour coffee launch", "invoice harbour coffee", "gym"]), ["Harbour Coffee"]);
  // a phone writes the first letter big: still the whole name, not half of it
  assert.deepEqual(named(["Harbour coffee launch week", "Harbour coffee tasting", "Dentist"]), ["Harbour Coffee"]);
  assert.deepEqual(named(["Post the lantern books reel", "lantern books draft due"]), ["Lantern Books"]);
  // once is too thin, and so is twice with no work about it
  assert.deepEqual(named(["northlight stream", "dentist"]), []);
  assert.deepEqual(named(["northlight again", "northlight soon"]), []);
  assert.deepEqual(named(["northlight again", "northlight soon", "ask northlight"]), ["Northlight"]);
  // everyday life, without capitals
  const lines = ["call mum", "gym", "gym", "food shop", "food shop", "pick up parcel", "pick up prescription", "dinner with tom", "lunch with tom", "coffee with tom", "water plants", "quick edit", "quick edit", "renew parking permit", "parking permit", "anna's birthday", "anna birthday", "call anna", "text anna", "ring anna", "rent due", "rent due", "bins", "bins", "bins"];
  assert.deepEqual(named(lines), []);
});

test("everyday words, months, weekdays and people are not brands", () => {
  const lines = ["Call Mum", "Send the invoice", "Film the reel", "Post on Monday", "Meeting", "Dentist", "Dentist again", "Mum's birthday", "Mum to stay", "January sale", "December plans", "Friday drinks", "Friday run", "Christmas Eve", "New Moon", "Anna's birthday", "Dinner with Tom Reed", "Lunch with Tom Reed", "Gym", "Gym", "Rent due", "Rent due", "PAYDAY", "Payday"];
  assert.deepEqual(named(lines), []);
  // a word that says what kind it is, is no name by itself, but can be part of one
  assert.deepEqual(named(["Quick edit", "Rough draft", "Weekly stream", "Old note", "Old flat", "Short reel", "Private podcast", "Two reels", "Client proposal"]), []);
  assert.deepEqual(named(["Quiet Pines stream", "Little Kite launch"]), ["Quiet Pines", "Little Kite"]);
});

test("only a name with work about it comes ready ticked", () => {
  assert.deepEqual(suggestBrands(["Northlight stream", "Brightside again", "Ask Brightside"]), [{ name: "Northlight", sure: true }, { name: "Brightside", sure: false }]);
  // the ticked ones first, however often the others come back
  assert.deepEqual(named(["Kings Row", "Kings Row", "Kings Row", "Fern & Ivy invoice"]), ["Fern & Ivy", "Kings Row"]);
  assert.deepEqual(ticked(["Thumbnail for Decode", "decode ep 13"]), ["Decode"]);
  assert.deepEqual(ticked(["harbour coffee launch", "harbour coffee invoice"]), ["Harbour Coffee"]);
});

test("a family's calendar holds no brands, and a private one stays private", () => {
  // these had the children, a video call and a church ticked as brands
  const lives = [
    ["Olly school play", "Olly football", "Olly swimming", "Ella ballet", "Ella Ballet 4pm", "Ella's party", "Parents evening", "Half Term", "Inset day", "Inset day", "Bins", "Granny Pat staying", "Granny Pat staying", "GP appointment", "School photos", "Shoes for Ella", "Present for Olly"],
    ["Sarah's birthday", "Dinner with Tom", "Sarah over for tea", "Tom Reed drinks", "Rome flights", "Rome hotel", "Nan hospital", "Yoga class", "Book club", "Council Tax", "MOT due", "Zoom with Kate", "Zoom call", "Zoom", "Working from Home", "Working from Home", "Paris hotel", "Leeds office", "Leeds office"],
    ["Church", "Church", "Choir", "Choir", "Football", "Football", "Dr Patel", "Dr Patel", "Therapist", "Therapist", "Antenatal Scan", "Antenatal Class", "Blood Test", "Blood test results", "Pick Up Kids", "Pick Up Parcel", "DAY OFF", "DAY OFF", "Movie Night", "Meal Prep", "Admin Day", "Admin Day"],
  ];
  for (const lines of lives) assert.deepEqual(suggestBrands(lines), [], lines[0]);
});

test("a time, a comma or a web address is no part of a name", () => {
  assert.deepEqual(named(["Northlight 10am edit", "Northlight 9:30"]), ["Northlight"]);
  assert.deepEqual(named(["Kings Row 10am", "Kings Row 7.30pm"]), ["Kings Row"]);
  assert.deepEqual(new Set(named(["Northlight, Harbour Coffee: edits", "Northlight reel", "Harbour Coffee reel"])), new Set(["Northlight", "Harbour Coffee"]));
  assert.deepEqual(named(["https://example.test/Path", "https://example.test/Path two", "www.example.test/Path"]), []);
  // the calmer of two spellings
  assert.deepEqual(named(["LANTERN stories", "Film Lantern reel"]), ["Lantern"]);
});

test("eight at most, the ones that come up most first", () => {
  const names = ["Aldery", "Brindle", "Corvane", "Dunmorrow", "Elstow", "Farrowby", "Glimmet", "Hexley", "Istrane", "Jorvale"];
  const lines = names.flatMap((n, i) => Array.from({ length: 2 + i }, () => `${n} shoot`));
  const found = named(lines);
  assert.equal(found.length, 8);
  assert.equal(found[0], "Jorvale");
  assert.deepEqual(found, [...names].reverse().slice(0, 8));
});
