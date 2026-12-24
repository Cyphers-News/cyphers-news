import type { Metadata } from "next";
import { AcademyHome } from "@/components/academy/AcademyHome";

export const metadata: Metadata = {
  title: "Academy",
  description: "Short free courses on gematria and number reading: how letters become numbers, the base four cyphers, digit roots and number shapes, date sums, decoding a headline honestly, and the CCRU's Numogram.",
};

/** Academy: six short courses, open to everyone; progress stays in the reader's browser. */
export default function AcademyPage() {
  return <AcademyHome />;
}
