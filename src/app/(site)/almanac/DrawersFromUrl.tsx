"use client";

import { useSearchParams } from "next/navigation";
import { DRAWERS, type DrawerKey } from "@/lib/almanac/groups";
import { Drawers, type DrawerEntry } from "./Drawers";

/** The drawers, opened on the one the address names (?drawer=primes), else folded shut on the most decoded. */
export function DrawersFromUrl({ entries }: { entries: DrawerEntry[] }) {
  const params = useSearchParams();
  const asked = params.get("drawer");
  const societies = asked === "societies";
  const initial = DRAWERS.some((d) => d.key === asked) ? (asked as DrawerKey) : "most";
  return <Drawers key={societies?"societies":initial} startSocieties={societies} entries={entries} initial={initial} startOpen={societies || initial !== "most" || asked === "most"} />;
}
