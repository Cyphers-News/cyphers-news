import type { Metadata } from "next";
import { Suspense } from "react";
import { almanacIndex } from "@/lib/almanac/data";
import { AlmanacSearch, TopicBrowser } from "./AlmanacHome";
import { Drawers } from "./Drawers";
import { CyphersFromUrl } from "./CyphersFromUrl";
import { DrawersFromUrl } from "./DrawersFromUrl";
import { Societies } from "./Societies";
import { SocietiesFromUrl } from "./SocietiesFromUrl";
import { IndexSlot } from "@/components/dex/IndexSlot";
import { SavedPlace, WhileOnIndex } from "@/components/nav/SavedPlace";

export const metadata: Metadata = {
  title: "Index",
  description: "The Cyphers News Index: find any number, the Jesuit, Masonic, Skull and Bones, Project Blue Beam and CCRU numbers, and drawers of numbers on an Ulam spiral.",
};

/**
 * The Index (the Almanac, at /almanac): a plain "Index"
 * title, then find a number at the top, the topics as one sliding row, the
 * drawers on the spiral, and the society cards (each opens on its own).
 * The drawers fold shut until opened (or named in the
 * address), so the society cards are in sight when the Index opens, and the
 * cards come in two groups, the CCRU apart.
 * (The grid of every number, the key numbers and dates, the number of the
 * day and the how-to-read panel were taken off: the
 * search and the drawers reach every entry.)
 *
 * Since 24 Dec it is a tab of Saved for a member (SavedPlace draws the head),
 * with every cypher's write-up as the tab beside it; a visitor, and a search
 * engine, still finds the Index. Built ahead of time: who is looking and what
 * the address asks for are only known in the browser.
 */
export default async function AlmanacPage() {
  const index = await almanacIndex();
  const words = Object.fromEntries(index.entries.map((e) => [e.n, e.words]));
  const filed = index.entries.map((e) => ({ n: e.n, kind: e.kind, phrases: e.counts.phrases, words: e.words, tagline: e.tagline }));

  return (
    <SavedPlace page="/almanac">
      <WhileOnIndex>
        <IndexSlot />
        <AlmanacSearch numbers={index.entries.map((e) => e.n)} words={words} />

        <TopicBrowser topics={index.topics} entries={index.entries.map((e) => ({ n: e.n, topics: e.topics }))} />

        {/* "Search by important numbers" (the drawers): the spiral and the lists; the address can name one (?drawer=primes) */}
        <Suspense fallback={<Drawers entries={filed} />}>
          <DrawersFromUrl entries={filed} />
        </Suspense>

        {/* the society cards; the address can name one to open (?society=jesuits) */}
        <Suspense fallback={<Societies />}>
          <SocietiesFromUrl />
        </Suspense>
      </WhileOnIndex>
      <Suspense fallback={null}>
        <CyphersFromUrl />
      </Suspense>
    </SavedPlace>
  );
}
