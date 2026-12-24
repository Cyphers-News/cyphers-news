/**
 * The CCRU Numogram (the Decimal Labyrinth) as data. Everything the page
 * draws or reports comes from here: ten zones, five syzygies (nine-sum
 * twins), the current each syzygy sends to the zone of its difference, and
 * the gate of each zone (the cumulation 1 + 2 + ... + n) with the channel
 * that runs to the digital root of that gate.
 *
 * The rules and the orientation follow the calculator's Numogram
 * (public/calc/numogram.js), which records its sources: CCRU material via
 * community transcriptions of CCRU: Writings 1997-2003, oriented after the
 * 1997-2003 cover (Zone-3 upper left, Zone-6 upper right). The positions are
 * that file's canonical plate, 800 by 1200.
 *
 * Status of what is shown, printed on the page with it:
 *   canonical    follows from rules stated in CCRU material
 *   attested     a real CCRU practice, its own system (AQ)
 *   experimental this site's own operation (turning a number or a phrase
 *                into a zone); nobody's doctrine
 */

export const PLATE = { w: 800, h: 1200 } as const;

export type Zone = { n: number; x: number; y: number; r: number; sy: string };
export type SystemKey = "torque" | "warp" | "plex";
export type Syzygy = { key: string; a: number; b: number; demon: string; sys: SystemKey; current: string };

const POS: Record<number, [number, number]> = {
  3: [273, 88],
  6: [384, 107],
  2: [588, 316],
  7: [607, 424],
  5: [218, 426],
  4: [158, 518],
  1: [402, 679],
  8: [402, 790],
  9: [402, 946],
  0: [402, 1057],
};

const SY_OF: Record<number, string> = { 0: "0::9", 9: "0::9", 1: "1::8", 8: "1::8", 2: "2::7", 7: "2::7", 3: "3::6", 6: "3::6", 4: "4::5", 5: "4::5" };

export const ZONES: Zone[] = Array.from({ length: 10 }, (_, n) => ({ n, x: POS[n][0], y: POS[n][1], r: 48, sy: SY_OF[n] }));

/** The current names are CCRU's own, from the zone pages ("the 8-1 (or 'Surge') Current" and so on). */
export const SYZYGIES: Syzygy[] = [
  { key: "0::9", a: 0, b: 9, demon: "Uttunul", sys: "plex", current: "Plex" },
  { key: "1::8", a: 1, b: 8, demon: "Murrumur", sys: "torque", current: "Surge" },
  { key: "2::7", a: 2, b: 7, demon: "Oddubb", sys: "torque", current: "Hold" },
  { key: "3::6", a: 3, b: 6, demon: "Djynxx", sys: "warp", current: "Warp" },
  { key: "4::5", a: 4, b: 5, demon: "Katak", sys: "torque", current: "Sink" },
];

export const SYSTEMS: { key: SystemKey; label: string; zones: number[]; note: string }[] = [
  { key: "torque", label: "Torque", zones: [1, 2, 4, 5, 7, 8], note: "The time-circuit: three currents that close into one cycle, 1::8 to 7, 2::7 to 5, 4::5 to 1." },
  { key: "warp", label: "Warp", zones: [3, 6], note: "The upper loop: 3::6 sends its current back into Zone-3." },
  { key: "plex", label: "Plex", zones: [0, 9], note: "The lower loop: 0::9 sends its current back into Zone-9." },
];

/**
 * The Pandemonium: one Lemur for each pair of zones, from the Mesh entries
 * of CCRU: Writings 1997-2003 (Mesh-00 to Mesh-44), as the calculator
 * carries them (public/calc/numogram.js). Name, other names, title, class
 * and the routes with their readings are CCRU's own; nothing here is
 * derived or invented. A route is a run of zone numbers, or X for a syzygy
 * (its current carries it) and ? where the entry gives none.
 */
export type Route = { path: string; text: string };
export type Lemur = { mesh: number; a: number; b: number; name: string; alias: string; title: string; klass: string; routes: Route[] };

type LemurData = [name: string, alias: string, title: string, klass: string, routes: [string, string][]];
const LEMUR_DATA: LemurData[] = [
  ["Lurgo", "Legba", "(Terminal) Initiator", "Amphidemon of Openings", [["1890", "Spinal-voyage (fate line), programming"]]],
  ["Duoddod", "", "Duplicitous Redoubler", "Amphidemon of Abstract Addiction", [["271890", "Pineal-regression (rear vision)"], ["27541890", "Datacomb searches, digital exactitude (every second counts)"]]],
  ["Doogu", "The Blob", "Original-Schism", "Cyclic Chronodemon of Splitting-Waters", [["1872", "Mn. Primordial breath (pneumatic practices)"], ["271", "Ambivalent capture, hooks (live-bait, traps, plot-twists)"], ["27541", "Mj. Slow pull to stasis, protection from drowning"]]],
  ["Ixix", "Yix", "Abductor", "Chaotic Xenodemon of Cosmic Indifference", [["?", "Occult terrestrial history (Who does the Earth think It Is?)"]]],
  ["Ixigool", "Djinn of the Magi", "Over-Ghoul", "Amphidemon of Tridentity (Sphinx-time)", [["18723", "Unimpeded ascent (prophecy)"], ["1872563", "Ultimate implications, (as above so below)"]]],
  ["Ixidod", "King Sid", "The Zombie-Maker", "Amphidemon of Escape-velocity", [["23", "Crises through excess (micropause abuse)"], ["27563", "Illusion of progress (out of the frying-pan into the fire)"]]],
  ["Krako", "Kru, Karak-oa", "The Croaking Curse", "Amphidemon of Burning-Hail", [["41890", "Subsidence, heaviness of fatality"]]],
  ["Sukugool", "Old Skug", "The Sucking-Ghoul", "Cyclic Chronodemon of deluge and implosion", [["187254", "Mn. Cycle of creation and destruction"], ["41", "Mj. Submersion (gravedigging)"]]],
  ["Skoodu", "Li'l Scud", "The Fashioner", "Cyclic Chronodemon of Switch-Crazes", [["2754", "Mn. Historical time (eschatology)"], ["41872", "Passage through the deep"], ["451872", "Mj. Cyclic reconstitution and stability"]]],
  ["Skarkix", "Sharky, Scar-head", "Buzz-Cutter", "Amphidemon of anti-evolution (eddies of the Delta)", [["418723", "Hermetic abbreviations (history of the magicians)"], ["4518723", "Sacred seal of time (triadic reconfirmation of the cycle)"], ["4563", "Apocalyptic rapture (jagged turbulence)"]]],
  ["Tokhatto", "Old Toker, Top Cat", "Decimal Camouflage", "Amphidemon of Talismania", [["541890", "Number as destiny (digital convergence)"]]],
  ["Tukkamu", "", "Occulturation", "Cyclic Chronodemon of Pathogenesis", [["18725", "Mn. Optimal maturation (medicine as diffuse healing)"], ["541", "Mj. Rapid deterioration (putrefaction, catabolism)"]]],
  ["Kuttadid", "Kitty", "Ticking Machines", "Cyclic Chronodemon of Precarious States", [["275", "Mn. Maintaining balance (calendric conservatism)"], ["541872", "Mj. Exhaustive vigilance"]]],
  ["Tikkitix", "Tickler", "Clicking Menaces", "Amphidemon of Vortical Delirium", [["5418723", "Swirl-patterns (tornadoes, wind-voices)"], ["563", "Mysterious disappearances (things carried-away)"]]],
  ["Katak", "", "Desolator", "Syzygetic Chronodemon of Cataclysmic Convergence", [["X", "Tail-chasing, rabid animals (nature red in tooth and claw)"], ["418725", "Panic (slasher pulp and religious fervour)"]]],
  ["Tchu", "Tchanul", "Source of Subnothingness", "Chaotic Xenodemon of Ultimate Outsideness (and unnamable things)", [["?", "Cosmic deletions and real impossibilities"]]],
  ["Djungo", "", "Infiltrator", "Amphidemon of Subtle Involvements (and intricate puzzles)", [["187236", "Turbular fluids (maelstroms, chaotic incalculability)"], ["187256", "Surreptitious invasions, inexplicable contaminations (fish falls)"]]],
  ["Djuddha", "Judd Dread", "Decentred Threat", "Amphidemon of Artificial Turbulence (complex-dynamics simulations)", [["236", "Machine-vortex (seething skin)"], ["256", "Storm peripheries (Wendigo legends)"]]],
  ["Djynxx", "Ching, The Jinn", "Child Stealer", "Xenodemon of Time-Lapse", [["X", "Abstract cyclones, dust spirals (nomad war-machine)"]]],
  ["Tchakki", "Chuckles", "Bag of Tricks", "Amphidemon of Combustion", [["4187236", "Quenching accidents (apprentice smiths)"], ["45187236", "Mappings between incompatible time-systems (Herakleitean fire-cycle)"], ["456", "Conflagrations (shrieking deliria, spontaneous combustion)"]]],
  ["Tchattuk", "One Eyed Jack, Djatka", "Pseudo-Basis", "Amphidemon of Unscreened Matrix", [["54187236", "Zero-gravity"], ["56", "Cut-outs (UFO cover-ups, Nephilim)"]]],
  ["Puppo", "The Pup", "Break-Outs", "Amphidemon of Larval Regression", [["71890", "Dissolving into slime (masked horrors)"], ["72541890", "Chthonic swallowings"]]],
  ["Bubbamu", "Bubs", "After Babylon", "Cyclic Chronodemon of Relapse", [["187", "Mn. Hypersea (marine life on land)"], ["71", "Aquassassins (Black-Atlantis)"], ["72541", "Mj. Seawalls (dry-time, taboo on menstruation)"]]],
  ["Oddubb", "Odba", "Broken Mirror", "Syzygetic Chronodemon of Swamp-Labyrinths (and blind-doubles)", [["X", "Time loops, glamour and glosses"]]],
  ["Pabbakis", "Pabzix", "Dabbler", "Amphidemon of Interference (and fakery)", [["723", "Batrachian mutations (and frog-plagues)"], ["72563", "Cans of worms (vermophobic hysteria, propagation by division)"]]],
  ["Ababbatok", "Abracadabra", "Regenerator", "Cyclic Chronodemon of Suspended Decay", [["4187", "Frankensteinian experimentation (reanimations, golems)"], ["45187", "Mn. Purifications, amphibious cycles (and healing of wounds)"], ["7254", "Mj. Sustenance (smoke visions)"]]],
  ["Papatakoo", "Pataku", "Upholder", "Cyclic Chronodemon of Calendric Time", [["54187", "Mn. Ultimate success (perseverance, blood sacrifice)"], ["725", "Mj. Rituals becoming nature"]]],
  ["Bobobja", "Bubbles, Beelzebub (Lord of the Flies)", "Heavy Atmosphere", "Amphidemon of Teeming Pestilence", [["7236", "Strange lights in the swamp (dragonflies, ET frog-cults)"], ["7256", "Swarmachines (lost harvests)"]]],
  ["Minommo", "", "Webmaker", "Amphidemon of Submergance", [["890", "Shamanic voyage (dream sorcery and mitochondrial chatter)"]]],
  ["Murrumur", "Mur Mur, Mu(mu)", "Dream-Serpent", "Syzygetic Chronodemon of the Deep Ones", [["X", "Oceanic sensation (gilled-unlife and spinal-regressions)"]]],
  ["Nammamad", "", "Mirroracle", "Cyclic Chronodemon of Subterranean Commerce", [["2718", "Voodoo in cyberspace (cthulhoid traffic)"], ["275418", "Mn. Completion as final collapse (heat-death, degenerative psychoses)"], ["8172", "Mj. Emergences (and things washed-up on beaches)"]]],
  ["Mummumix", "Mix-Up", "The Mist-Crawler", "Amphidemon of Insidious Fog (Nyarlathotep)", [["81723", "Ocean storms (and xenocommunication on the bacterial plane)"], ["8172563", "Diseases from outer-space (oankali medicine)"]]],
  ["Numko", "Old Nuk", "Keeper of Old Terrors", "Cyclic Chronodemon of Autochthony", [["418", "Necrospeleology (abysmal patience rewarded)"], ["4518", "Mn. Subduction (and carnivorous fish)"], ["817254", "Mj. Vulcanism (and bacterial intelligence)"]]],
  ["Muntuk", "Manta, Manitou", "Desert Swimmer", "Cyclic Chronodemon of Arid Seabeds", [["5418", "Mn. Ancient rivers"], ["81725", "Mj. Cloud-vaults and oppressive tension (protection during monsoon)"]]],
  ["Mommoljo", "Mama Jo", "Alien Mother", "Amphidemon of Xenogenesis", [["817236", "Cosmobacterial exogermination"], ["817256", "Extraterrestrial residues (including alien DNA segments)"]]],
  ["Mombbo", "", "Tentacle Face (Fishy-princess)", "Cyclic Chronodemon of Hybridity", [["718", "Ophidian transmutation (palaeopythons)"], ["725418", "Mn. Surreptitious colonization"], ["817", "Mj. Surface-amnesia (old fishwives tales)"]]],
  ["Uttunul", "", "Seething Void", "Xenodemon of Atonality", [["X", "Crossing the iron-ocean (plutonics)"]]],
  ["Tutagool", "Yettuk", "The Tattered Ghoul", "Amphidemon of Punctuality", [["189", "The dark arts, rusting iron, tattooing (one-way ticket to Hell)"]]],
  ["Unnunddo", "The False Nun", "Double-Undoing", "Amphidemon of Endless Uncasing (onion-skin horror)", [["27189", "Crypt-traffic (and centipede simulations)"], ["2754189", "Communication-grids (telecom webs, shamanic metallism)"]]],
  ["Ununuttix", "Tick-Tock", "Particle Clocks", "Chaotic Xenodemon of Absolute Coincidence", [["?", "Numerical connection through the absence of any link"]]],
  ["Ununak", "Nuke", "Blind Catastrophe", "Amphidemon of Convulsions", [["4189", "Secrets of the blacksmiths"], ["45189", "Subterranean impulses"]]],
  ["Tukutu", "Killer-Kate", "Cosmotraumatics", "Amphidemon of Death-Strokes", [["54189", "Crash-signals (barkerian scarring)"]]],
  ["Unnutchi", "Outch, T'ai Chi", "Tachyonic immobility (slow vortex)", "Chaotic Xenodemon of Coiling Outsideness", [["?", "Asymmetric zygopoise (and cybernetic anomalies)"]]],
  ["Nuttubab", "Nut-Cracker", "Mimetic Anorganism", "Amphidemon of Metaloid Unlife", [["7189", "Lunacies (iron in the blood)"], ["7254189", "Dragon-lines (terrestrial electromagnetism)"]]],
  ["Ummnu", "Om, Omni, Amen, Omen", "Ultimate Inconsequence", "Amphidemon of Earth-Screams", [["89", "Crust-friction (anorganic tension)"]]],
];

/** Mesh order runs through the pairs high zone by high zone: 1::0, 2::0, 2::1, 3::0 ... 9::8. */
export const LEMURS: Lemur[] = (() => {
  const out: Lemur[] = [];
  let m = 0;
  for (let hi = 1; hi <= 9; hi++)
    for (let lo = 0; lo < hi; lo++) {
      const [name, alias, title, klass, routes] = LEMUR_DATA[m];
      out.push({ mesh: m++, a: lo, b: hi, name, alias, title, klass, routes: routes.map(([path, text]) => ({ path, text })) });
    }
  return out;
})();

/** A Lemur's quasiphonic name: the particles of its two zones, high then low (Lurgo 1::0 is gl'eiaoung). CCRU derived the names from these. */
export const quasiName = (l: Lemur) => `${ZONE_LORE[l.b].particle}'${ZONE_LORE[l.a].particle}`;

/** Each zone's Munumese particle and a short note on its zone page (CCRU Pandemonium zone pages, in our words). */
export const ZONE_LORE: { particle: string; note: string }[] = [
  { particle: "eiaoung", note: "Dense void, flatline and loss of signal." },
  { particle: "gl", note: "Enduring ideas, historical time and remembrance." },
  { particle: "dt", note: "Crypt-navigation, hallucination and fragmented time." },
  { particle: "zx", note: "Cosmic dust, alien pattern and unexpected messages." },
  { particle: "skr", note: "Geoconvulsion, subsidence and random calamity." },
  { particle: "ktt", note: "Missing time, decision, judgement and war." },
  { particle: "tch", note: "The dead eye of the cyclone; the event horizon." },
  { particle: "pb", note: "Emergence from the depths; inheritance and genealogy." },
  { particle: "mnm", note: "Dreams, trance and drift; submerged currents of fate." },
  { particle: "tn", note: "The iron ocean at the earth's core; the Old Ones." },
];

/**
 * The Lemurian Planetwork: Zone-n is Sol-n, the nth body out from the Sun,
 * with the Sun itself at Zone-0 (CCRU zone pages, which write Jupiter as
 * "Sol-5" at Zone-5). Its pairings, Mercury with Neptune, Earth with Saturn
 * and so on, are the same 1::8, 3::6 ... the arithmetic already gives.
 */
export const PLANETS = ["Sun", "Mercury", "Venus", "Earth", "Mars", "Jupiter", "Saturn", "Uranus", "Neptune", "Pluto"] as const;

/** Digital root, the reduction the gate table forces (Gate 28 runs to Zone-1: 2 + 8 = 10, 1 + 0 = 1). */
export function reduce(n: number): number {
  let v = Math.abs(Math.floor(n));
  while (v > 9) {
    let s = 0;
    while (v > 0) {
      s += v % 10;
      v = Math.floor(v / 10);
    }
    v = s;
  }
  return v;
}

/** The reduction one pass at a time, for showing the work: 1998 gives "1 + 9 + 9 + 8" to 27, then "2 + 7" to 9. */
export function reduceSteps(n: number): { from: string; to: number }[] {
  const out: { from: string; to: number }[] = [];
  let cur = String(Math.abs(Math.floor(n)));
  while (cur.length > 1) {
    const digits = cur.split("");
    const to = digits.reduce((s, d) => s + Number(d), 0);
    out.push({ from: digits.join(" + "), to });
    cur = String(to);
  }
  return out;
}

/** Digital cumulation, 1 + 2 + ... + n: the triangular number, which is the gate. */
export const cumulate = (n: number) => (n * (n + 1)) / 2;

export const zoneOf = (n: number) => ZONES[n];
export const syzygyOf = (n: number) => SYZYGIES.find((s) => s.key === SY_OF[n])!;
export const twinOf = (n: number) => 9 - n;
export const currentOf = (s: Syzygy) => Math.abs(s.b - s.a);

export type Gate = { zone: number; value: number; to: number };
export const GATES: Gate[] = ZONES.map((z) => ({ zone: z.n, value: cumulate(z.n), to: reduce(cumulate(z.n)) }));

export const lemurFor = (a: number, b: number) => LEMURS.find((l) => l.a === Math.min(a, b) && l.b === Math.max(a, b)) ?? null;

// ---------------------------------------------------------------- geometry

export type Curve = { x0: number; y0: number; cx: number; cy: number; x3: number; y3: number; d: string };
export type Loop = { d: string; x3: number; y3: number; cx: number; cy: number; lx: number; ly: number };

const r1 = (v: number) => Math.round(v * 10) / 10;

/** One quadratic from rim to rim, bowed sideways by `bend`. */
export function curve(ax: number, ay: number, ar: number, bx: number, by: number, br: number, bend: number): Curve {
  const dx = bx - ax;
  const dy = by - ay;
  const len = Math.hypot(dx, dy) || 1;
  const ux = dx / len;
  const uy = dy / len;
  const x0 = ax + ux * ar;
  const y0 = ay + uy * ar;
  const x3 = bx - ux * br;
  const y3 = by - uy * br;
  const cx = (x0 + x3) / 2 - uy * bend;
  const cy = (y0 + y3) / 2 + ux * bend;
  return { x0, y0, cx, cy, x3, y3, d: `M${r1(x0)} ${r1(y0)} Q${r1(cx)} ${r1(cy)} ${r1(x3)} ${r1(y3)}` };
}

export function at(p: { x0: number; y0: number; cx: number; cy: number; x3: number; y3: number }, t: number) {
  const mt = 1 - t;
  return { x: mt * mt * p.x0 + 2 * mt * t * p.cx + t * t * p.x3, y: mt * mt * p.y0 + 2 * mt * t * p.cy + t * t * p.y3 };
}

/** An open arrowhead at the end of a curve, as its own path so it takes the line's colour. */
export function head(p: { cx: number; cy: number; x3: number; y3: number }, size = 13): string {
  let ax = p.x3 - p.cx;
  let ay = p.y3 - p.cy;
  const l = Math.hypot(ax, ay) || 1;
  ax /= l;
  ay /= l;
  const bx = -ay;
  const by = ax;
  const b1 = [p.x3 - ax * size + bx * size * 0.42, p.y3 - ay * size + by * size * 0.42];
  const b2 = [p.x3 - ax * size - bx * size * 0.42, p.y3 - ay * size - by * size * 0.42];
  return `M${r1(b1[0])} ${r1(b1[1])}L${r1(p.x3)} ${r1(p.y3)}L${r1(b2[0])} ${r1(b2[1])}`;
}

/** A channel that returns to its own zone: out from the rim, round, and back. */
export function loop(z: Zone, angleDeg: number, size: number): Loop {
  const a = (angleDeg * Math.PI) / 180;
  const cx = z.x + Math.cos(a) * (z.r + size + 4);
  const cy = z.y + Math.sin(a) * (z.r + size + 4);
  const sx = cx - Math.sin(a) * size;
  const sy = cy + Math.cos(a) * size;
  const ex = cx + Math.sin(a) * size;
  const ey = cy - Math.cos(a) * size;
  return { d: `M${r1(sx)} ${r1(sy)} A${size} ${size} 0 1 1 ${r1(ex)} ${r1(ey)}`, x3: ex, y3: ey, cx: ex + Math.sin(a) * size * 0.6, cy: ey + Math.cos(a) * size * 0.6, lx: cx, ly: cy };
}

// Hand-set bends (from the calculator's plate) so the long runs sweep round the field instead of crossing it.
// Channel 3 (Gate 6) arcs lower than the calculator's so the Warp current can arch over it.
const CHANNEL_BEND: Record<number, number> = { 0: 0, 1: 0, 2: -60, 3: -95, 4: 70, 5: -60, 6: -150, 7: 80, 8: 120, 9: 0 };
const CURRENT_BEND: Record<string, number> = { "1::8": 80, "2::7": -95, "4::5": 55 };
/**
 * The two closed currents (Warp sends 3::6 back into 3, Plex sends 0::9 back
 * into 9) run between twins that touch, so a plain bow between them is a
 * sliver. Each is drawn instead as an arch from the twin's rim to the
 * tractor zone's rim: Warp over the top of the pair, Plex out to the right.
 */
const CLOSED: Record<string, { a1: number; a2: number; c: [number, number] }> = {
  "3::6": { a1: -60, a2: -120, c: [330, -40] },
  "0::9": { a1: -25, a2: 25, c: [575, 1001] },
};
const LOOP_ANGLE: Record<number, number> = { 1: 270, 9: 180 };
const GATE_T: Record<number, number> = { 5: 0.42 };
const GATE_NUDGE: Record<number, [number, number]> = { 4: [-4, 10], 6: [-31, -4], 8: [0, -7] };

export type ChannelPath = { gate: Gate; path: Curve | Loop; self: boolean; tag: { x: number; y: number } };
export type CurrentPath = { sy: Syzygy; to: number; bond: Curve; path: Curve; closed: boolean };

/** Every gate's channel, with the point its gate number rides. Gate 0 runs 0 to 0 and adds nothing, so it is left out. */
export const CHANNELS: ChannelPath[] = GATES.filter((g) => g.zone !== 0).map((g) => {
  const from = zoneOf(g.zone);
  if (g.to === g.zone) {
    const l = loop(from, LOOP_ANGLE[g.zone] ?? 270, 30);
    return { gate: g, path: l, self: true, tag: { x: l.lx, y: l.ly } };
  }
  const to = zoneOf(g.to);
  const c = curve(from.x, from.y, from.r, to.x, to.y, to.r, CHANNEL_BEND[g.zone] ?? 0);
  const p = at(c, GATE_T[g.zone] ?? 0.5);
  const nudge = GATE_NUDGE[g.zone] ?? [0, 0];
  return { gate: g, path: c, self: false, tag: { x: p.x + nudge[0], y: p.y + nudge[1] } };
});

/** Each syzygy's bond between its twins and its current to the tractor zone (the zone of the difference). */
export const CURRENTS: CurrentPath[] = SYZYGIES.map((sy) => {
  const to = currentOf(sy);
  const za = zoneOf(sy.a);
  const zb = zoneOf(sy.b);
  const zt = zoneOf(to);
  const bond = curve(za.x, za.y, za.r, zb.x, zb.y, zb.r, 0);
  const closed = to === sy.a || to === sy.b;
  let path: Curve;
  if (closed) {
    const other = zoneOf(to === sy.a ? sy.b : sy.a);
    const k = CLOSED[sy.key];
    const rad = (d: number) => (d * Math.PI) / 180;
    const x0 = other.x + Math.cos(rad(k.a1)) * other.r;
    const y0 = other.y + Math.sin(rad(k.a1)) * other.r;
    const x3 = zt.x + Math.cos(rad(k.a2)) * zt.r;
    const y3 = zt.y + Math.sin(rad(k.a2)) * zt.r;
    const [cx, cy] = k.c;
    path = { x0, y0, cx, cy, x3, y3, d: `M${r1(x0)} ${r1(y0)} Q${cx} ${cy} ${r1(x3)} ${r1(y3)}` };
  } else {
    path = curve((za.x + zb.x) / 2, (za.y + zb.y) / 2, za.r * 0.72, zt.x, zt.y, zt.r, CURRENT_BEND[sy.key]);
  }
  return { sy, to, bond, path, closed };
});

/** The unit direction of a curve at t. */
export function tangent(p: Curve, t: number) {
  const mt = 1 - t;
  const dx = 2 * mt * (p.cx - p.x0) + 2 * t * (p.x3 - p.cx);
  const dy = 2 * mt * (p.cy - p.y0) + 2 * t * (p.y3 - p.cy);
  const l = Math.hypot(dx, dy) || 1;
  return { x: dx / l, y: dy / l };
}

/** Two zones a reading landed on: lit together on the plate, with their Lemur's span drawn between them. */
export type Pair = { a: number; b: number | null };

/**
 * Where a span's name sits: on the bow's outer side (the side its control
 * point bows to), a little off its middle; beside it, anchored away from
 * the line, when the span is too short for a name to sit across it.
 */
export function labelAt(c: Curve): { x: number; y: number; anchor: "start" | "middle" | "end" } {
  const p = at(c, 0.5);
  const t = tangent(c, 0.5);
  const n = { x: -t.y, y: t.x };
  const side = Math.sign((c.cx - (c.x0 + c.x3) / 2) * n.x + (c.cy - (c.y0 + c.y3) / 2) * n.y) || 1;
  const short = Math.hypot(c.x3 - c.x0, c.y3 - c.y0) < 120;
  const off = short ? 40 : 24;
  const lean = n.x * side;
  return { x: p.x + n.x * off * side, y: p.y + n.y * off * side, anchor: short ? (lean < -0.3 ? "end" : lean > 0.3 ? "start" : "middle") : "middle" };
}

/**
 * The span between two zones that are not twins (a twin pair has its bond):
 * a bow from rim to rim, drawn behind the zones, that keeps clear of the
 * others where it can and above all keeps its name clear of them (the name
 * sits where labelAt says). It tries a straight run first and then wider
 * bows to either side; the plate is crowded, so some spans still pass
 * behind a zone.
 */
export function span(a: number, b: number): Curve {
  const za = zoneOf(a);
  const zb = zoneOf(b);
  const others = ZONES.filter((z) => z.n !== a && z.n !== b);
  const trouble = (c: Curve) => {
    let t = 0;
    for (let i = 1; i < 40; i++) {
      const p = at(c, i / 40);
      if (p.x < 10 || p.x > PLATE.w - 10 || p.y < 10 || p.y > PLATE.h - 60) t += 4;
      if (others.some((z) => Math.hypot(p.x - z.x, p.y - z.y) < z.r + 24)) t += 1;
    }
    // the name is up to about 150 wide and 40 tall round its point
    const l = labelAt(c);
    if (others.some((z) => Math.hypot(l.x - z.x, l.y - z.y) < z.r + 78)) t += 40;
    if (l.x < 80 || l.x > PLATE.w - 80 || l.y < 30 || l.y > PLATE.h - 80) t += 40;
    return t;
  };
  let best: Curve | null = null;
  let least = Infinity;
  for (const bend of [0, -130, 130, -230, 230, -320, 320]) {
    const c = curve(za.x, za.y, za.r + 6, zb.x, zb.y, zb.r + 6, bend);
    const t = trouble(c);
    if (t < least) {
      best = c;
      least = t;
      if (t === 0) break;
    }
  }
  return best!;
}

// ------------------------------------------------------------- the trace

export type Trace = {
  value: number;
  zone: number;
  twin: number;
  syzygy: Syzygy;
  current: number;
  gate: Gate;
  steps: string[];
};

/**
 * Where a number lands, step by step: its zone (the digital root, this
 * site's own reading, marked experimental on the page), the twin that makes
 * its syzygy, the current that syzygy sends and the gate the zone opens.
 */
export function trace(value: number): Trace {
  const v = Math.abs(Math.floor(value));
  const zone = reduce(v);
  const sy = syzygyOf(zone);
  const current = currentOf(sy);
  const gate = GATES[zone];
  const steps = [
    `${v.toLocaleString()} reduces to Zone-${zone}.`,
    `Its twin is Zone-${twinOf(zone)}: the syzygy ${sy.b}::${sy.a}, ${sy.demon}.`,
    `${sy.b}::${sy.a} sends the ${sy.current} current (${Math.max(sy.a, sy.b)} − ${Math.min(sy.a, sy.b)} = ${current}) to Zone-${current}.`,
    zone === 0 ? "Zone-0's gate is 0 and opens onto itself." : `Zone-${zone} opens Gate ${gate.value} (1 + … + ${zone}), a channel to Zone-${gate.to}.`,
  ];
  return { value: v, zone, twin: twinOf(zone), syzygy: sy, current, gate, steps };
}
