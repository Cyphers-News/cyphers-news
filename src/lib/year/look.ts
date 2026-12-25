import type { Mark } from "./label.ts";

/*
 * The calendar's colours. A mode gives everything of yours one base
 * colour; a kit is eight colours ready to hand out; a brand is a name with a
 * colour, and every note, plan or kept date that says the name wears it.
 *
 * Nothing here knows about the page or the store: the kept rows' labels go in,
 * colours come out, so all of it can be tested. No kit holds purple, lilac,
 * orange or brown, and any colour a member picks gets an ink that reads on it.
 */

// ---- a colour, and what reads on it -----------------------------------------

/** A colour as it is kept: # and six small hex digits. Anything else never reaches a style. */
export const isHex = (v: unknown): v is string => typeof v === "string" && /^#[0-9a-f]{6}$/.test(v);

/** What somebody typed, or a colour box gave, as a kept colour ("FF5FAE" and "#f5a" too); null when it isn't one. */
export function toHex(typed: string): string | null {
  const v = typed.trim().toLowerCase().replace(/^#/, "");
  const six = /^[0-9a-f]{3}$/.test(v) ? v.replace(/./g, "$&$&") : v;
  return isHex(`#${six}`) ? `#${six}` : null;
}

const partsOf = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const linear = (v: number) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);

/** How bright a colour is to the eye, 0 to 1 (WCAG's relative luminance). */
export function luminance(hex: string): number {
  const [r, g, b] = partsOf(hex).map((v) => linear(v / 255));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** How well one colour reads on another, 1 to 21 (4.5 is the least for text). */
export function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

/** `t` of the way from one colour to another. */
export function mix(from: string, to: string, t: number): string {
  const b = partsOf(to);
  return `#${partsOf(from)
    .map((v, i) => Math.round(v + (b[i] - v) * t).toString(16).padStart(2, "0"))
    .join("")}`;
}

export const DARK_INK = "#06100a";
export const LIGHT_INK = "#ffffff";

/**
 * The ink for words on a colour: the site's near-black or white, whichever
 * reads better. A few middling colours sit where neither quite reaches 4.5
 * (the near-black isn't black), and full black does, so any colour a member
 * picks keeps exactly the colour they picked.
 */
export function inkOn(colour: string): string {
  const dark = contrast(colour, DARK_INK);
  const light = contrast(colour, LIGHT_INK);
  if (Math.max(dark, light) < 4.5) return "#000000";
  return dark >= light ? DARK_INK : LIGHT_INK;
}

/** The lightest thing a coloured glyph or name stands on here (an empty square is a little darker). */
const PANEL = "#191d1b";

/** The colour as ink on the dark panels: itself where it reads, else lightened until it does (a navy or black brand would vanish). */
export function litOf(colour: string): string {
  for (let t = 0; t < 1; t += 0.06) {
    const c = mix(colour, LIGHT_INK, t);
    if (contrast(c, PANEL) >= 4.5) return c;
  }
  return LIGHT_INK;
}

/** The colour of a day already gone: the same, faded into the page (a real colour, not a see-through one, so its ink can still be worked out). */
export const goneOf = (colour: string) => mix(colour, "#14181a", 0.32);

// ---- modes and kits -----------------------------------------------------------

export type Mode = "girl" | "guy" | "cyphers";
export type Swatch = { hex: string; name: string };
export type Kit = { id: string; name: string; colours: Swatch[] };

/** `base` is what everything of yours wears until a brand or a colour of its own says otherwise. */
export const MODES: { id: Mode; name: string; base: string }[] = [
  { id: "girl", name: "Girl mode", base: "#ff8fc8" },
  { id: "guy", name: "Guy mode", base: "#3f8cff" },
  { id: "cyphers", name: "Cyphers", base: "#3ae1da" },
];

const kit = (id: string, name: string, colours: string): Kit => ({
  id,
  name,
  colours: colours.split(", ").map((c) => ({ hex: c.slice(0, 7), name: c.slice(8) })),
});

/*
 * Eight colours a kit, handed out in this order, so the first few are the
 * ones furthest apart. Chosen by eye, then moved until any two of a kit, and
 * each of them and the mode's own colour, birthday gold and the sky's ice
 * blue, are easy to tell apart on a square, with red-green colour blindness
 * too (tests/calendar-look.test.mjs measures all of it).
 */
export const KITS: Record<Mode, Kit[]> = {
  girl: [
    kit("candy", "Candy", "#ff2f92 Hot pink, #22b8ff Blue raspberry, #b0e01c Sour apple, #98134a Wine gum, #5de3bb Mint, #d81c30 Cherry drop, #d4ffa8 Pear drop, #ffeef6 Sugar"),
    kit("ballet", "Ballet", "#d6336c Slipper, #90d193 Sage, #2c4a9e Midnight, #fec2e3 Blush, #24999c Stage teal, #8c2940 Velvet, #9eaabb Silver, #fffdf8 Pearl"),
    kit("cherry", "Cherry", "#dc1e22 Cherry, #b4ea58 Stem, #2f73c9 Gingham, #f9c4d2 Blossom, #2fa35a Leaf, #892d3d Black cherry, #fc6279 Lip gloss, #fffbe6 Cream"),
  ],
  guy: [
    kit("racing", "Racing", "#fb1a1c Racing red, #ecff3a Flag yellow, #0f7d50 Racing green, #41e8fb Nitro, #2348a7 Night race, #36d65c Go green, #8a9096 Pit lane, #f5f8f7 Chequer white"),
    kit("steel", "Steel", "#e8283c Signal red, #d6ff15 Hazard, #1f49c7 Cobalt, #0e9874 Patina, #5fe8ea Weld, #9ea9b0 Steel, #44586a Gunmetal, #f5f7f8 Polished"),
    kit("forest", "Forest", "#1cc667 Fern, #c91046 Rowan, #14aacb River, #156d41 Pine, #bef99f Lichen, #7f961a Moss, #b0b7b2 Stone, #fafaf3 Birch"),
  ],
  cyphers: [
    kit("matrix", "Matrix", "#a2ff57 Code, #fe2b29 Red pill, #2f6dff Blue pill, #1c5d34 Deep code, #21be62 Rain, #c0ccc5 Static, #6f8b7c Console, #f6fff2 White rabbit"),
    kit("neon", "Neon", "#fd259e Neon pink, #e9ff17 Neon yellow, #2b5bff Electric, #19f57c Neon green, #e0182c Open sign, #18b8ff Tube blue, #0b827d After dark, #ffffff White light"),
    kit("ice", "Ice", "#1f86ff Arctic, #28dc7d Aurora, #d81e4a Ice berry, #b9ff9c Northern light, #12508f Deep lake, #6f8594 Slate, #cccdcd Hail, #f4fbff Frost"),
  ],
};

/** How the calendar looks: the mode, its kit, and whether the animations move. */
export type Look = { mode: Mode; kit: string; fx: boolean };

/** Nobody is pink unless they pick it: until a mode is chosen the calendar wears the site's own teal. */
export const FIRST_LOOK: Look = { mode: "cyphers", kit: "matrix", fx: true };

export const isMode = (v: string): v is Mode => MODES.some((m) => m.id === v);
export const baseOf = (mode: Mode) => MODES.find((m) => m.id === mode)!.base;
/** The look's kit (a mode's first one when the name isn't one of its own). */
export const kitOf = (look: Pick<Look, "mode" | "kit">): Kit => KITS[look.mode].find((k) => k.id === look.kit) ?? KITS[look.mode][0];

// ---- how it is kept: rows of the kept-dates list ------------------------------

/** The look's one row in the kept-dates list, and what goes in front of a brand's key and a plan's id. */
export const LOOK_ROW = "s-look";
export const BRAND_ROW = "b-";
export const PLAN_ROW = "c-";

/** "girl candy fx", "guy racing still" */
export const writeLook = (l: Look) => `${l.mode} ${kitOf(l).id} ${l.fx ? "fx" : "still"}`;

export function readLook(label: string): Look | null {
  const [mode, kitId, fx, more] = label.trim().split(/\s+/);
  if (!mode || !isMode(mode) || more !== undefined) return null;
  return { mode, kit: kitOf({ mode, kit: kitId ?? "" }).id, fx: fx !== "still" };
}

/** `also` holds the keys of a twin (the same name added on two devices before they met): entries marked with either find this one. */
export type Brand = { key: string; name: string; colour: string; also?: string[] };

export const MAX_BRANDS = 24;
export const BRAND_NAME_MAX = 32;
/** The key no brand has: an entry marked with it wears the mode's own colour, whatever name its words hold. */
export const NO_BRAND = "n0n";

/** A brand's name as it is kept: one line, single spaces, 32 characters at most. */
export const cleanName = (name: string) => name.replace(/\s+/g, " ").trim().slice(0, BRAND_NAME_MAX).trim();
/** "#ff5fae Northlight" */
export const writeBrand = (colour: string, name: string) => `${colour} ${cleanName(name)}`;

/** A brand's row, or null: its id isn't a brand's, its colour isn't a colour, or it was removed (the row stays, empty, so the other devices hear of it). */
export function readBrand(id: string, label: string): Brand | null {
  const key = /^b-([a-z]\d[a-z])$/.exec(id)?.[1];
  const m = /^(#[0-9a-f]{6}) (.+)$/.exec(label);
  const name = m ? cleanName(m[2]) : "";
  return key && key !== NO_BRAND && m && name ? { key, name, colour: m[1] } : null;
}

/** The member's brands from their kept rows, in the order they were added. One name is one brand: of twins the one changed last counts. */
export function brandsIn(rows: { id: string; label: string; updated: string }[]): Brand[] {
  const found = new Map<string, { brand: Brand; updated: string }>();
  for (const r of rows) {
    const brand = readBrand(r.id, r.label);
    if (!brand) continue;
    const said = plainText(brand.name);
    const twin = found.get(said);
    if (!twin) found.set(said, { brand, updated: r.updated });
    else {
      const [stays, goes] = r.updated > twin.updated ? [brand, twin.brand] : [twin.brand, brand];
      found.set(said, { brand: { ...stays, also: [...(goes.also ?? []), goes.key] }, updated: stays === brand ? r.updated : twin.updated });
    }
  }
  return [...found.values()].map((f) => f.brand);
}

/** A letter, a digit and a letter no brand of theirs has yet, a removed one's included. */
export function newKey(taken: Iterable<string>, random: () => number = Math.random): string {
  const has = new Set([...taken, NO_BRAND]);
  const letter = () => "abcdefghijklmnopqrstuvwxyz"[Math.floor(random() * 26)];
  for (;;) {
    const key = `${letter()}${Math.floor(random() * 10)}${letter()}`;
    if (!has.has(key)) return key;
  }
}

// ---- which colour an entry gets -----------------------------------------------

/** Words as they are compared: small letters, no accents, single spaces, one kind of apostrophe. */
export const plainText = (s: string) =>
  s
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[’‘]/g, "'")
    .replace(/\s+/g, " ")
    .trim();

const inWord = (c: string | undefined) => c !== undefined && /[\p{L}\p{N}]/u.test(c);

/** Where a name stands in a text as whole words ("Art" is not in "party"), or -1. Both as plainText gives them. */
function standsAt(text: string, name: string): number {
  if (!name) return -1;
  for (let at = text.indexOf(name); at >= 0; at = text.indexOf(name, at + 1)) if (!inWord(text[at - 1]) && !inWord(text[at + name.length])) return at;
  return -1;
}

/** The brand a text names: the longest name wins, then the one that stands first. */
export function brandNamed<B extends { name: string }>(text: string, brands: B[]): B | null {
  const said = plainText(text);
  let best: { brand: B; length: number; at: number } | null = null;
  for (const brand of brands) {
    const name = plainText(brand.name);
    const at = standsAt(said, name);
    if (at >= 0 && (!best || name.length > best.length || (name.length === best.length && at < best.at))) best = { brand, length: name.length, at };
  }
  return best?.brand ?? null;
}

/** What the calendar is painted with: the mode, the brands, and the looks given to plans by hand (by plan id). */
export type Paint = { mode: Mode; brands: Brand[]; plans: ReadonlyMap<string, Mark> };
export const PLAIN: Paint = { mode: FIRST_LOOK.mode, brands: [], plans: new Map() };

/** An entry's colour: its own choice, else the brand its words name, else the mode's. `byHand` when it was chosen for this entry. */
export function colourFor(text: string, mark: Mark | undefined, paint: Pick<Paint, "mode" | "brands">): { colour: string; brand: Brand | null; byHand: boolean } {
  if (isHex(mark?.colour)) return { colour: mark.colour, brand: null, byHand: true };
  if (mark?.brand === NO_BRAND) return { colour: baseOf(paint.mode), brand: null, byHand: true };
  // a brand that has been removed since is no choice any more
  const chosen = mark?.brand ? paint.brands.find((b) => b.key === mark.brand || b.also?.includes(mark.brand!)) : undefined;
  if (chosen) return { colour: chosen.colour, brand: chosen, byHand: true };
  const named = brandNamed(text, paint.brands);
  return { colour: named?.colour ?? baseOf(paint.mode), brand: named, byHand: false };
}

/** How far apart two colours look, 0 to about 765 (a quick measure). */
function gap(a: string, b: string): number {
  const [p, q] = [partsOf(a), partsOf(b)];
  const red = (p[0] + q[0]) / 2;
  const [r, g, bl] = p.map((v, i) => (v - q[i]) ** 2);
  return Math.sqrt((2 + red / 256) * r + 4 * g + (2 + (255 - red) / 256) * bl);
}
/** Too much alike to tell two brands apart at a glance. */
const alike = (a: string, b: string) => gap(a, b) < 120;

/** Every colour a mode has to give: its kit's eight, then its other two kits', so a ninth brand doesn't look like the first. */
export function palette(look: Pick<Look, "mode" | "kit">): string[] {
  const kit = kitOf(look);
  return [kit, ...KITS[look.mode].filter((k) => k.id !== kit.id)].flatMap((k) => k.colours.map((c) => c.hex));
}

/** Only for who picked Neon: a ninth brand in another kit is never handed a pink nobody asked for. */
const NEON_PINK = "#fd259e";

/** The next colour to hand out: the kit's first one nobody wears yet, then whichever of the mode's stands furthest from those in use; when all are worn, the kit's least worn. */
export function nextColour(look: Pick<Look, "mode" | "kit">, worn: string[]): string {
  const all = palette(look);
  const own = all.slice(0, kitOf(look).colours.length);
  // a colour of the member's own keeps the kit's one like it back
  const custom = worn.filter((w) => !all.includes(w));
  const wearers = (hex: string) => worn.filter((w) => w === hex).length + custom.filter((w) => alike(w, hex)).length;
  const clear = (hex: string) => Math.min(...worn.map((w) => gap(w, hex)));
  const most = (list: string[], by: (hex: string) => number) => list.reduce((best, hex) => (by(hex) > by(best) ? hex : best));
  const free = all.filter((hex) => !worn.includes(hex) && hex !== NEON_PINK);
  return own.find((hex) => !wearers(hex)) ?? (free.length ? most(free, clear) : most(own, (hex) => -wearers(hex)));
}

/** A colour when the kit changes: one that was handed out becomes the one in its place now, one of the member's own stays. */
export function inKit(colour: string, from: Pick<Look, "mode" | "kit">, to: Pick<Look, "mode" | "kit">): string {
  const at = palette(from).indexOf(colour);
  return at < 0 ? colour : palette(to)[at];
}

// ---- brands found in the member's own entries -----------------------------------

const words = (list: string) => list.trim().split(/\s+/);

/*
 * Home life: a name beside one of these is as good as always a child, a
 * friend or a place ("Olly football", "Rome flights"), so that entry says
 * nothing about brands. None of them is a brand by itself either.
 */
const LIFE = new Set(
  words(`
  school nursery college uni playgroup creche childminder babysitter babysitting homework inset term parents sleepover playdate play
  football rugby cricket hockey tennis netball basketball badminton golf boxing karate judo gymnastics swimming swim cycling climbing parkrun ballet dance dancing drama piano guitar violin drums singing choir scouts guides brownies cubs beavers
  church mosque temple synagogue mass prayer prayers funeral christening baptism wedding graduation birthday anniversary
  dentist doctor doctors gp nurse hospital clinic physio vet vets optician opticians midwife antenatal postnatal maternity therapist therapy counsellor counselling psychologist psychiatrist surgery operation scan jab vaccine medication prescription pharmacy chemist rehab appointment appt checkup haircut hairdresser barber
  flight flights hotel airport train ferry trip holiday visit visits visiting stay stays staying dinner lunch brunch breakfast tea drinks bbq party office
`),
);

/*
 * Words that start with a capital in a calendar without being anybody's
 * brand: what you do, who you do it with, when, and the everyday things.
 */
const EVERYDAY = new Set([
  ...LIFE,
  ...words(`
  a an and the my our your his her their this that these those in on at to for from with of by or but if is are be was it its i im we you he she they me us up off out down over back away
  call ring phone text email mail message dm reply send post posting publish upload film filming shoot shooting record recording edit editing cut write writing draft drafts design print order buy book booking pay pick collect drop pickup return renew cancel confirm check review finish start stop begin end plan plans planning prep prepare pack packing clean wash fix repair sort tidy move moving meet meeting meetings catch see visit watch read listen learn study practice practise rehearse rehearsal train training gym run running yoga pilates walk swim swimming class lesson course workshop webinar submit chase ask apply test
  paint hoover mow water feed bake cook draw sketch export render sign scan file fill find fit hang help hide invite iron join keep leave look lose love mend open close organise organize pause play polish pull push research rest save sell serve share show sing sleep speak stay swap talk teach think throw track travel turn update use wait wake wear weigh wrap launching opening closing filmed posted girls boys lads ladies black cyber super world cup
  dentist doctor doctors gp nurse hospital clinic physio vet vets optician opticians hairdresser hair haircut nails barber beauty spa massage therapy therapist appointment appt surgery scan blood tests results jab vaccine
  mum mom mam dad mummy daddy mother mothers father fathers nan nana gran grandma grandad granny grandpa sister brother auntie aunt uncle cousin wife husband partner boyfriend girlfriend son daughter baby kids kid family friend friends team boss client clients staff everyone
  birthday birthdays bday anniversary wedding engagement christmas xmas boxing easter halloween bonfire new year years eve valentine valentines pancake bank holiday holidays vacation term school nursery uni college exam exams graduation
  date dates night nights day days week weeks weekend month months morning afternoon evening tonight today tomorrow noon midnight lunch dinner breakfast brunch tea coffee drinks drink party stream streams streaming live launch gig concert festival show event events deadline due last first final next every early late half full good happy big small great important urgent maybe reminder remember dont do get got go going give take make put set let need want
  january february march april may june july august september october november december jan feb mar apr jun jul aug sep sept oct nov dec
  monday tuesday wednesday thursday friday saturday sunday mon tue tues wed weds thu thur thurs fri sat sun spring summer autumn winter
  work office home house flat garden car van bike train bus flight flights taxi airport hotel trip travel rent mortgage bill bills tax vat hmrc nhs mot uk us eu usa council insurance invoice invoices payment payments payday salary budget expenses receipts accounts accountant passport visa licence
  shop shopping food groceries delivery parcel bin bins recycling laundry dog cat pet plants card cards gift gifts present presents photo photos video videos reel reels story stories podcast newsletter blog website site page content caption captions script scripts thumbnail thumbnails audio music song album single ep track chapter report reports note notes list lists idea ideas project projects product products campaign press release interview agenda presentation pitch proposal contract quote brief episode collab promo merch
  moon sun mercury venus mars jupiter saturn uranus neptune pluto retrograde eclipse solar lunar zodiac tarot horoscope
  working admin meal meals movie service zoom teams online offsite commute shift shifts rota overtime sick chores cleaner errands library museum zoo pub cinema gardening allotment nail smear ultrasound mri xray blood meds
  am pm tbc tba tbd asap eod eta faq pdf ok yes no diy pr hr qa st dr mr mrs ms miss prof
`),
]);

/** Everyday on their own, but the second half of many a name ("Harbour Coffee", "Lantern Books"). */
const NAME_ENDS = new Set(words("coffee tea books design designs studio studios print prints music records film films media kitchen garden gardens home homes house bakery foods shop store club gym yoga spa beauty hair nails photo photos photography productions events travel press radio podcast gallery theatre labs agency collective clothing jewellery candles flowers gifts pets cars bikes bank group project projects works school festival show magazine world"));

/** Next to one of these a single capitalised word is somebody's work ("Northlight stream", "Film for Northlight"). */
const WORKED_ON = new Set(words("stream streams streaming launch draft drafts shoot filming film edit edits campaign invoice invoices podcast video videos pitch brief proposal contract content website site drop release collab promo reel reels episode ep newsletter deadline merch carousel carousels stories thumbnail thumbnails flyer flyers poster posters logo branding rebrand assets ads advert moodboard socials"));
/** Part of many a name ("Quiet Pines"), but none by themselves: "Quick edit", "Weekly stream". */
const NOT_ALONE = new Set(words("old young free best better nice same other another extra spare whole short long quick quiet busy rough open closed online offline local private public social team client clients customer customers daily weekly monthly yearly annual one two three four five six seven eight nine ten second third red blue green black white pink gold silver yellow grey gray little"));
/** After one of these it is more likely a person. */
const PERSON_AFTER = new Set(words("with call ring phone text email mail message dm meet see visit lunch dinner drinks tea coffee"));
/** ...and after one of these it always is ("Granny Pat", "Dr Patel"). */
const TITLES = new Set(words("dr doctor mr mrs ms miss prof nurse granny gran grandma grandad grandpa nan nana aunt auntie uncle cousin"));

/** A word, or (`said` empty) something that ends a name: a comma, a time. */
type Token = { said: string; plain: string; owns: boolean };
type Name = {
  name: string;
  words: number;
  /** Nothing but everyday words before it. */
  first: boolean;
  /** The words beside it. */
  before: string;
  after: string;
  /** A word of work beside it: "Northlight stream", "Film for Northlight". */
  works: boolean;
  /** A word of home life in the entry (LIFE). */
  life: boolean;
};

/**
 * The runs of capitalised words that could be a name. `flat`: this entry has
 * no capitals to go by, so any words that aren't everyday ones could be.
 */
function namesIn(text: string, flat = false): Name[] {
  // an address is no name, whatever capitals it holds
  const read = text.replace(/\bhttps?:\/\/\S+|\bwww\.\S+|\S*@\S+/gi, " ");
  const tokens: Token[] = [...read.matchAll(/(\d{1,2}(?:[:.]\d\d)?\s?[ap]m\b|\d{1,2}[:.]\d\d\b|[,;:!?()"“”|/•·–—]|\s-\s)|&|\+|[\p{L}\p{N}]+(?:['’.-][\p{L}\p{N}]+)*/giu)].map(([raw, stop]) => {
    if (stop) return { said: "", plain: "", owns: false };
    const said = raw.replace(/['’]s$/u, "");
    return { said, plain: plainText(said).replace(/'/g, ""), owns: said !== raw };
  });
  const everyday = (t: Token) => EVERYDAY.has(t.plain) || t.plain.length < 2;
  const capital = (t: Token | undefined) => !!t && (flat ? /^\p{L}{3}/u : /^\p{Lu}/u).test(t.said) && !everyday(t);
  /** The nearest word on that side, over any comma. */
  const beside = (i: number, step: 1 | -1): number => (tokens[i + step] && !tokens[i + step].said ? beside(i + step, step) : i + step);
  const plain = (i: number) => tokens[i]?.plain ?? "";
  const out: Name[] = [];
  let lead = true; // still among the everyday words an entry starts with ("Call", "Film for")
  for (let i = 0; i < tokens.length; i++) {
    if (!capital(tokens[i])) {
      if (!everyday(tokens[i])) lead = false;
      continue;
    }
    const start = i;
    let last = i;
    const goesOn = (t: Token | undefined) => !!t && (capital(t) || /^\d/.test(t.said) || ((flat || /^\p{Lu}/u.test(t.said)) && NAME_ENDS.has(t.plain)));
    // on through capitals and numbers, and over an & with a capital after it, until the name is somebody's ("Northlight's") or everyday words begin
    while (!tokens[last].owns) {
      if (goesOn(tokens[last + 1])) last += 1;
      else if (/^[&+]$/.test(tokens[last + 1]?.said ?? "") && capital(tokens[last + 2])) last += 2;
      else break;
    }
    const run = tokens.slice(start, last + 1);
    const [before, after] = [beside(start, -1), beside(last, 1)];
    out.push({
      name: run.map((t) => t.said).join(" "),
      words: run.length,
      first: lead,
      before: plain(before),
      after: plain(after),
      // "for" passes on what is made: "Thumbnail for Decode", but not "Shoes for Ella"
      works: [plain(after), plain(plain(before) === "for" ? beside(before, -1) : before)].some((w) => WORKED_ON.has(w)),
      life: tokens.some((t, k) => (k < start || k > last) && LIFE.has(t.plain)),
    });
    lead = false;
    i = last;
  }
  return out;
}

/** At most this many are offered. */
const MAX_GUESSES = 8;
/** A name the entries might be about. `sure`: it stands beside a word of work, so it can be ticked for them; the rest are only offered. */
export type Guess = { name: string; sure: boolean };

/**
 * Names in the member's own entries that look like brands or projects, best
 * first, eight at most: a capitalised word that comes back in two or more
 * entries, two capitalised words together at the start of one, or one beside
 * a word of work. Plenty of people type a calendar without capitals ("harbour
 * coffee launch"): there a name is what comes back, twice beside a word of work
 * or three times anywhere. Children, friends and places come back too, so an
 * entry of home life counts for nothing and only a name with work about it is
 * `sure` (in a family's calendar the children came out as brands before that).
 */
export function suggestBrands(texts: string[], known: { name: string }[] = []): Guess[] {
  type Found = { name: string; score: number; sure: boolean; at: number };
  const found = new Map<string, Found>();
  const singles = new Map<string, { name: string; in: number; at: number }>();
  const flat = new Map<string, { name: string; in: number; works: boolean; at: number }>();
  // "Dinner with Tom Reed", "Anna's birthday", "Olly's football": people, not brands
  const home = (n: Name) => n.before === "with" || TITLES.has(n.before) || (n.life && !n.works);
  // "LANTERN stories" and "Lantern reel": the calmer spelling
  const spelt = (had: string | undefined, now: string) => (had && (had !== had.toUpperCase() || now === now.toUpperCase()) ? had : now);
  texts.forEach((text, at) => {
    if (brandNamed(text, known)) return; // that entry has its brand
    const here = new Set<string>();
    for (const n of namesIn(text)) {
      const id = plainText(n.name);
      if (n.name.length > BRAND_NAME_MAX || here.has(id) || NOT_ALONE.has(id) || home(n)) continue;
      here.add(id);
      const had = found.get(id);
      const add = n.words > 1 ? (n.first ? 3 : 1) : n.works ? 1 : 0;
      if (n.words === 1) {
        const s = singles.get(id);
        singles.set(id, { name: spelt(s?.name, n.name), in: (s?.in ?? 0) + (PERSON_AFTER.has(n.before) ? 0 : 1), at: s?.at ?? at });
      }
      if (add || had) found.set(id, { name: spelt(had?.name, n.name), score: (had?.score ?? 0) + Math.max(add, 1), sure: n.works || !!had?.sure, at: had?.at ?? at });
    }
    // no capital but the one an entry (or a phone) starts with
    if (/\p{Lu}/u.test(text.trim().slice(1))) return;
    const seen = new Set<string>();
    for (const n of namesIn(text, true)) {
      if (home(n) || PERSON_AFTER.has(n.before)) continue;
      const parts = n.name.replace(/(^|[\s&+-])(\p{Ll})/gu, (_, gap: string, letter: string) => gap + letter.toUpperCase()).split(" ");
      // where the name ends can't be seen, so each of its beginnings counts: "harbour", "harbour coffee", "harbour coffee tasting"
      for (let k = 1; k <= Math.min(3, parts.length); k++) {
        const name = parts.slice(0, k).join(" ");
        const id = plainText(name);
        if (seen.has(id) || /[&+]$/.test(name) || name.length > BRAND_NAME_MAX) continue;
        seen.add(id);
        const had = flat.get(id);
        flat.set(id, { name, in: (had?.in ?? 0) + 1, works: n.works || !!had?.works, at: had?.at ?? at });
      }
    }
  });
  for (const [id, f] of flat) {
    const first = id.split(" ")[0];
    const alone = singles.get(first)?.in ?? 0;
    // the longest beginning that all of them share: "harbour coffee", not "harbour"
    const longer = [...flat].some(([other, g]) => other.startsWith(`${id} `) && g.in === f.in);
    const shorter = !NOT_ALONE.has(first) && flat.get(first)!.in > f.in;
    if (f.in < 2 || longer || shorter || NOT_ALONE.has(id) || found.has(id)) continue;
    if (!(f.works || f.in > 2 || (first !== id && alone >= 2))) continue;
    found.set(id, { name: f.name, score: f.in * 2, sure: f.works, at: f.at });
    if (first !== id && alone <= f.in) singles.delete(first);
  }
  for (const [id, s] of singles) {
    if (s.in < 2) continue;
    const had = found.get(id);
    found.set(id, had ? { ...had, score: Math.max(had.score, s.in * 2) } : { name: s.name, score: s.in * 2, sure: false, at: s.at });
  }
  for (const [id, f] of found) {
    // seen once in the middle of an entry: too thin to offer
    if (f.score < 1) found.delete(id);
    // "Harbour" on its own elsewhere covers "Harbour Coffee" too: one brand, not two
    const first = id.split(" ")[0];
    if (first !== id && found.has(first)) {
      const short = found.get(first)!;
      found.set(first, { ...short, score: short.score + f.score, sure: short.sure || f.sure, at: Math.min(short.at, f.at) });
      found.delete(id);
    }
  }
  return [...found.values()]
    .sort((a, b) => Number(b.sure) - Number(a.sure) || b.score - a.score || a.at - b.at)
    .slice(0, MAX_GUESSES)
    .map(({ name, sure }) => ({ name, sure }));
}
