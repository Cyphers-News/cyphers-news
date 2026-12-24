/*
 * Birthplaces: every town in the world of 5,000 people or more, with its
 * coordinates and its time zone, from GeoNames (geonames.org, CC BY 4.0).
 * The list is a static file the browser fetches from this site the first
 * time someone uses the place box, so what they type never leaves the page.
 * public/places/cities.txt: a comment line, the zone names joined by "|",
 * then one town a line, biggest first:
 *   name|ascii name (when different)|country|region code|lat|lon|zone index
 */

export type Place = {
  name: string;
  /** Two-letter country code. */
  country: string;
  /** GeoNames region code (a US state's postal code, "ENG", "08"…). */
  region: string;
  lat: number;
  lon: number;
  zone: string;
};

type Row = Place & { key: string; alt: string; rank: number };

export const PLACES_CREDIT = "Places from GeoNames (geonames.org), CC BY 4.0.";

/* The regions people most often type by name. Elsewhere the country is enough to tell towns apart. */
const US: Record<string, string> = {
  AL: "Alabama", AK: "Alaska", AZ: "Arizona", AR: "Arkansas", CA: "California", CO: "Colorado", CT: "Connecticut", DE: "Delaware", DC: "District of Columbia",
  FL: "Florida", GA: "Georgia", HI: "Hawaii", ID: "Idaho", IL: "Illinois", IN: "Indiana", IA: "Iowa", KS: "Kansas", KY: "Kentucky", LA: "Louisiana", ME: "Maine",
  MD: "Maryland", MA: "Massachusetts", MI: "Michigan", MN: "Minnesota", MS: "Mississippi", MO: "Missouri", MT: "Montana", NE: "Nebraska", NV: "Nevada",
  NH: "New Hampshire", NJ: "New Jersey", NM: "New Mexico", NY: "New York", NC: "North Carolina", ND: "North Dakota", OH: "Ohio", OK: "Oklahoma", OR: "Oregon",
  PA: "Pennsylvania", RI: "Rhode Island", SC: "South Carolina", SD: "South Dakota", TN: "Tennessee", TX: "Texas", UT: "Utah", VT: "Vermont", VA: "Virginia",
  WA: "Washington", WV: "West Virginia", WI: "Wisconsin", WY: "Wyoming", PR: "Puerto Rico",
};
const REGIONS: Record<string, Record<string, string>> = {
  US,
  GB: { ENG: "England", SCT: "Scotland", WLS: "Wales", NIR: "Northern Ireland" },
  CA: { "01": "Alberta", "02": "British Columbia", "03": "Manitoba", "04": "New Brunswick", "05": "Newfoundland and Labrador", "07": "Nova Scotia", "08": "Ontario", "09": "Prince Edward Island", "10": "Quebec", "11": "Saskatchewan", "12": "Yukon", "13": "Northwest Territories", "14": "Nunavut" },
  AU: { "01": "Australian Capital Territory", "02": "New South Wales", "03": "Northern Territory", "04": "Queensland", "05": "South Australia", "06": "Tasmania", "07": "Victoria", "08": "Western Australia" },
};

export function regionName(p: Pick<Place, "country" | "region">): string {
  return REGIONS[p.country]?.[p.region] ?? "";
}

let countries: Intl.DisplayNames | null = null;
export function countryName(code: string): string {
  try {
    countries ??= new Intl.DisplayNames(["en"], { type: "region" });
    return countries.of(code) ?? code;
  } catch {
    return code;
  }
}

/** "Austin, Texas, United States": what the place box shows and keeps. */
export function placeLabel(p: Place): string {
  return [p.name, regionName(p), countryName(p.country)].filter(Boolean).join(", ");
}

/** Lower case, accents off, punctuation to spaces. */
export function fold(s: string): string {
  return s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9,\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

let loading: Promise<Row[]> | null = null;

/** Fetches and reads the list once; later calls share it. */
export function loadPlaces(): Promise<Row[]> {
  loading ??= fetch("/places/cities.txt")
    .then((r) => {
      if (!r.ok) throw new Error(`places ${r.status}`);
      return r.text();
    })
    .then((text) => {
      const lines = text.split("\n");
      const zones = (lines[1] ?? "").split("|");
      const rows: Row[] = [];
      for (let i = 2; i < lines.length; i++) {
        const f = lines[i].split("|");
        if (f.length < 7) continue;
        const zone = zones[Number(f[6])];
        if (!zone) continue;
        rows.push({ name: f[0], country: f[2], region: f[3], lat: Number(f[4]), lon: Number(f[5]), zone, key: fold(f[0]), alt: f[1] ? fold(f[1]) : "", rank: rows.length });
      }
      return rows;
    })
    .catch((e) => {
      loading = null; // a later try can fetch again
      throw e;
    });
  return loading;
}

/** Whether the words after the town name fit this place: its region, region code, country or country code. */
function fits(r: Row, rest: string): boolean {
  if (!rest) return true;
  const region = fold(regionName(r));
  const country = fold(countryName(r.country));
  return region.startsWith(rest) || country.startsWith(rest) || r.region.toLowerCase() === rest || r.country.toLowerCase() === rest || (rest === "usa" && r.country === "US") || (rest === "uk" && r.country === "GB");
}

/**
 * Towns for what was typed: "austin", "austin tx", "austin, texas" or
 * "paris france". Exact names first, then names that start
 * with it, then names that contain it; bigger towns first within each.
 */
export function searchPlaces(rows: Row[], typed: string, limit = 8): Place[] {
  const q = fold(typed);
  if (q.length < 2) return [];
  // the ways to split it into town and region: at a comma, or before the last one or two words
  const tries: [string, string][] = [];
  if (q.includes(",")) {
    const [town, ...more] = q.split(",");
    tries.push([town.trim(), more.join(" ").trim()]);
  } else {
    tries.push([q, ""]);
    const w = q.split(" ");
    for (let k = 1; k <= Math.min(3, w.length - 1); k++) tries.push([w.slice(0, -k).join(" "), w.slice(-k).join(" ")]);
  }
  const scored: { r: Row; s: number }[] = [];
  for (const r of rows) {
    // the first way of reading it that fits this town scores it
    for (const [town, rest] of tries) {
      if (!town) continue;
      const name = r.key === town || r.alt === town ? 0 : r.key.startsWith(town) || r.alt.startsWith(town) ? 1 : town.length >= 3 && (r.key.includes(town) || r.alt.includes(town)) ? 2 : -1;
      if (name < 0 || !fits(r, rest)) continue;
      // a region that was typed and fits counts for more than a bare name
      scored.push({ r, s: name * 2 - (rest ? 1 : 0) });
      break;
    }
  }
  scored.sort((a, b) => a.s - b.s || a.r.rank - b.r.rank);
  return scored.slice(0, limit).map(({ r }) => ({ name: r.name, country: r.country, region: r.region, lat: r.lat, lon: r.lon, zone: r.zone }));
}

/** The nearest town to a point, for a time zone when someone types coordinates or uses their location. */
export function nearestPlace(rows: Row[], lat: number, lon: number): Place | null {
  let best: Row | null = null;
  let bestD = Infinity;
  const k = Math.cos((lat * Math.PI) / 180);
  for (const r of rows) {
    let dl = Math.abs(r.lon - lon);
    if (dl > 180) dl = 360 - dl;
    const d = (r.lat - lat) ** 2 + (dl * k) ** 2;
    if (d < bestD) {
      bestD = d;
      best = r;
    }
  }
  return best && { name: best.name, country: best.country, region: best.region, lat: best.lat, lon: best.lon, zone: best.zone };
}
