import type { Metadata } from "next";
import { NewsView } from "./NewsView";

export const metadata: Metadata = {
  title: "News",
  description: "The day's headlines, read through the cyphers: every headline and every name in it valued, the notable numbers marked.",
};

/** News: the day's headlines decoded by the bot, for everyone. The members' phrase charts are Legion. */
export default function NewsPage() {
  return <NewsView />;
}
