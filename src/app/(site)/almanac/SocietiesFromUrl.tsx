"use client";

import { useSearchParams } from "next/navigation";
import { SOCIETIES } from "@/lib/almanac/societies";
import { Societies } from "./Societies";

/** The society cards, with the one the address names open (?society=jesuits): a number page or a Log entry sends you to it. */
export function SocietiesFromUrl() {
  const asked = useSearchParams().get("society");
  const initial = SOCIETIES.some((s) => s.key === asked) ? (asked as string) : undefined;
  return <Societies key={initial ?? "none"} initial={initial} />;
}
