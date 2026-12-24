/**
 * The ephemeris behind every chart: geocentric ecliptic longitudes of the Sun,
 * Moon and planets, the lunar node, the Ascendant and Midheaven.
 *
 * Every chart also carries two calculated points that are not bodies at all:
 * the South Node, always opposite the North Node, and Black Moon Lilith, the
 * mean apogee of the Moon's orbit (its farthest point from Earth), from
 * Meeus's mean lunar elements. It also carries Chiron, the small icy body
 * (a centaur) found in 1977 between Saturn and Uranus, from JPL's own orbit
 * for it (chiron-orbit.ts), 1800 to 2199. All three are drawn and read, but
 * kept out of the aspects, so the aspect list stays about the planets.
 *
 * Positions come from astronomy-engine (MIT), an open-source ephemeris good to
 * about an arcminute for the planets and the Moon over 1700–2200: the true
 * ecliptic and equinox of date, with light-time and aberration, which is what
 * an astrological chart wants. The node is the mean node and the ayanamsa is
 * Lahiri, both from the standard formulae; the angles are the usual spherical
 * trigonometry on the true obliquity and apparent sidereal time.
 */

import { Body as AstroBody, C_AUDAY, Ecliptic, EclipticGeoMoon, GeoVector, HelioVector, MakeTime, SiderealTime, SunPosition, Vector, e_tilt } from "astronomy-engine";
import { CHIRON_ORBIT } from "./chiron-orbit";

/** The bodies every sky is worked out for (transits, reports, the planner). */
export const BODIES = ["sun", "moon", "mercury", "venus", "mars", "jupiter", "saturn", "uranus", "neptune", "pluto", "node"] as const;
/** Points a chart adds beyond the planets: drawn and read, never aspected. */
export const EXTRA_POINTS = ["snode", "chiron", "lilith"] as const;
/** Everything a chart shows. */
export const CHART_BODIES = [...BODIES, ...EXTRA_POINTS] as const;
export type Body = (typeof CHART_BODIES)[number];
export const isExtra = (b: Body) => (EXTRA_POINTS as readonly string[]).includes(b);

export const BODY_LABEL: Record<Body, string> = {
  sun: "Sun",
  moon: "Moon",
  mercury: "Mercury",
  venus: "Venus",
  mars: "Mars",
  jupiter: "Jupiter",
  saturn: "Saturn",
  uranus: "Uranus",
  neptune: "Neptune",
  pluto: "Pluto",
  node: "North Node",
  snode: "South Node",
  chiron: "Chiron",
  lilith: "Lilith",
};

export const BODY_GLYPH: Record<Body, string> = {
  sun: "☉",
  moon: "☽",
  mercury: "☿",
  venus: "♀",
  mars: "♂",
  jupiter: "♃",
  saturn: "♄",
  uranus: "♅",
  neptune: "♆",
  pluto: "♇",
  node: "☊",
  snode: "☋",
  chiron: "⚷",
  lilith: "⚸",
};

const DEG = Math.PI / 180;
const norm = (d: number) => ((d % 360) + 360) % 360;

/** Julian Day for a UTC instant. */
export function julianDay(date: Date): number {
  return date.getTime() / 86400000 + 2440587.5;
}

/** Julian centuries from J2000.0. */
const centuries = (jd: number) => (jd - 2451545.0) / 36525;

const PLANET: Record<Exclude<Body, "sun" | "moon" | "node" | "snode" | "chiron" | "lilith">, AstroBody> = {
  mercury: AstroBody.Mercury,
  venus: AstroBody.Venus,
  mars: AstroBody.Mars,
  jupiter: AstroBody.Jupiter,
  saturn: AstroBody.Saturn,
  uranus: AstroBody.Uranus,
  neptune: AstroBody.Neptune,
  pluto: AstroBody.Pluto,
};

/** Mean ascending node of the Moon, degrees. */
function nodeLongitude(T: number): number {
  return norm(125.0445479 - 1934.1362891 * T + 0.0020754 * T * T + (T * T * T) / 467441);
}

/**
 * Black Moon Lilith: the mean apogee of the Moon, 180° from the mean perigee,
 * which is the Moon's mean longitude less its mean anomaly (Meeus, ch. 47).
 */
function lilithLongitude(T: number): number {
  const perigee = 83.3530513 + 4069.0137287 * T - 0.01032 * T * T - (T * T * T) / 80053 + (T * T * T * T) / 18999000;
  return norm(perigee + 180);
}

/**
 * Chiron's position around the Sun (au, J2000 equatorial) at a moment in TT
 * days from J2000, by cubic Hermite interpolation between JPL's yearly
 * positions and velocities; null outside the years the table covers.
 */
function chironHelio(tt: number): [number, number, number] | null {
  const { start, step, rows } = CHIRON_ORBIT;
  const f = (tt + 2451545 - start) / step;
  const i = Math.min(Math.floor(f), rows.length - 2);
  if (i < 0 || f > rows.length - 1) return null;
  const s = f - i;
  const [a, b] = [rows[i], rows[i + 1]];
  const s2 = s * s;
  const s3 = s2 * s;
  const h00 = 2 * s3 - 3 * s2 + 1;
  const h10 = (s3 - 2 * s2 + s) * step;
  const h01 = -2 * s3 + 3 * s2;
  const h11 = (s3 - s2) * step;
  const at = (k: number) => (h00 * a[k] + h01 * b[k]) * 1e-7 + (h10 * a[k + 3] + h11 * b[k + 3]) * 1e-9;
  return [at(0), at(1), at(2)];
}

/**
 * Chiron as seen from the Earth, true ecliptic and equinox of date: where it
 * was when its light left it (light-time) seen from where the Earth is now
 * (aberration), the same way the planets are worked out. NaN outside 1800–2199.
 */
function chironLongitude(date: Date): number {
  const t = MakeTime(date);
  const earth = HelioVector(AstroBody.Earth, t);
  let lightTime = 0;
  let g: [number, number, number] = [0, 0, 0];
  for (let k = 0; k < 2; k++) {
    const c = chironHelio(t.tt - lightTime);
    if (!c) return NaN;
    g = [c[0] - earth.x, c[1] - earth.y, c[2] - earth.z];
    lightTime = Math.hypot(...g) / C_AUDAY;
  }
  return norm(Ecliptic(new Vector(g[0], g[1], g[2], t)).elon);
}

/** Apparent geocentric ecliptic longitude of one body, degrees, true equinox of date (NaN for Chiron outside 1800–2199). */
export function longitudeOf(body: Body, date: Date): number {
  if (body === "sun") return norm(SunPosition(date).elon);
  if (body === "moon") return norm(EclipticGeoMoon(date).lon);
  if (body === "node") return nodeLongitude(centuries(julianDay(date)));
  if (body === "snode") return norm(nodeLongitude(centuries(julianDay(date))) + 180);
  if (body === "lilith") return lilithLongitude(centuries(julianDay(date)));
  if (body === "chiron") return chironLongitude(date);
  return norm(Ecliptic(GeoVector(PLANET[body], date, true)).elon);
}

// ---- the whole sky at one instant -------------------------------------------

export type Placement = { body: Body; longitude: number; retrograde: boolean };

/**
 * Tropical ecliptic longitudes of every body (or the bodies named) at a UTC
 * instant. A body is retrograde when it will stand further back a day later.
 * A body with no position at that date (Chiron outside 1800–2199) is left out.
 */
export function positions(date: Date, bodies: readonly Body[] = BODIES): Placement[] {
  const tomorrow = new Date(date.getTime() + 86400000);
  const out: Placement[] = [];
  for (const body of bodies) {
    const now = longitudeOf(body, date);
    if (Number.isNaN(now)) continue;
    const next = longitudeOf(body, tomorrow);
    const delta = ((next - now + 540) % 360) - 180;
    // the nodes always run backwards, so they are never marked retrograde; the south node and Lilith are left unmarked too
    out.push({ body, longitude: now, retrograde: body === "node" ? true : body === "snode" || body === "lilith" ? false : delta < 0 });
  }
  return out;
}

/** True obliquity of the ecliptic, degrees. */
export function obliquity(date: Date): number {
  return e_tilt(MakeTime(date)).tobl;
}

/** Local apparent sidereal time in degrees for a longitude (east positive). */
export function localSiderealTime(date: Date, longitudeEast: number): number {
  return norm(SiderealTime(date) * 15 + longitudeEast);
}

/** Ascendant and Midheaven, tropical degrees, for a place and instant. */
export function angles(date: Date, latitude: number, longitudeEast: number): { ascendant: number; midheaven: number; lst: number } {
  const lst = localSiderealTime(date, longitudeEast);
  const eps = obliquity(date) * DEG;
  const theta = lst * DEG;
  const phi = latitude * DEG;
  const midheaven = norm(Math.atan2(Math.sin(theta), Math.cos(theta) * Math.cos(eps)) / DEG);
  const ascendant = norm(Math.atan2(Math.cos(theta), -(Math.sin(theta) * Math.cos(eps) + Math.tan(phi) * Math.sin(eps))) / DEG);
  return { ascendant, midheaven, lst };
}

/** Lahiri ayanamsa, degrees: subtract from a tropical longitude for sidereal. */
export function ayanamsa(date: Date): number {
  const T = centuries(julianDay(date));
  return 23.85302 + 1.39695 * T + 0.000308 * T * T;
}

/** Lunar phase angle 0–360 (0 new, 180 full) from Sun and Moon longitudes. */
export function phaseAngle(sun: number, moon: number): number {
  return norm(moon - sun);
}
