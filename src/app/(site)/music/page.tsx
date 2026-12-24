import type { Metadata } from "next";
import { NewsView } from "../decode/NewsView";

export const metadata: Metadata = {
  title: "Music",
  description: "New music, tours and the charts, read through the cyphers.",
};

/** Music: a Decoder wire with the News layout, for everyone. */
export default function Page() {
  return <NewsView desk="music" />;
}
