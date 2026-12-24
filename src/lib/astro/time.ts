/**
 * Local birth time to UTC through the browser's own time-zone tables. No
 * library: Intl knows every zone's offsets, including the ones in force
 * decades ago, which is what a birth time needs.
 */

/** The offset (minutes east of UTC) a zone had at a UTC instant. */
export function offsetAt(zone: string, utc: Date): number {
  const parts = new Intl.DateTimeFormat("en-GB", { timeZone: zone, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit" }).formatToParts(utc);
  const get = (t: string) => Number(parts.find((p) => p.type === t)?.value ?? 0);
  const asUtc = Date.UTC(get("year"), get("month") - 1, get("day"), get("hour"), get("minute"), get("second"));
  return Math.round((asUtc - utc.getTime()) / 60000);
}

/** The UTC instant of a local wall-clock time in a zone. */
export function zonedToUtc(year: number, month: number, day: number, hour: number, minute: number, zone: string): Date {
  const guess = Date.UTC(year, month - 1, day, hour, minute);
  let utc = guess - offsetAt(zone, new Date(guess)) * 60000;
  // a second pass settles a guess that straddled a clock change
  utc = guess - offsetAt(zone, new Date(utc)) * 60000;
  return new Date(utc);
}

export function zoneList(): string[] {
  try {
    const all = (Intl as unknown as { supportedValuesOf?: (k: string) => string[] }).supportedValuesOf?.("timeZone") ?? [];
    return all.length ? all : ["UTC"];
  } catch {
    return ["UTC"];
  }
}

export function browserZone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
  } catch {
    return "UTC";
  }
}
