import type { Metadata } from "next";
import { NewsView } from "../decode/NewsView";

export const metadata: Metadata = {
  title: "Movies",
  description: "New releases, trailers and the film trade, read through the cyphers.",
};

/** Movies: a Decoder wire with the News layout, for everyone. */
export default function Page() {
  return <NewsView desk="movies" />;
}
