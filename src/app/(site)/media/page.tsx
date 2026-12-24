import type { Metadata } from "next";
import { NewsView } from "../decode/NewsView";

export const metadata: Metadata = {
  title: "Media",
  description: "Games, streamers and creators: launches, Twitch, YouTube, Kick and TikTok news, read through the cyphers.",
};

/** Media (games and streamers): a Decoder wire with the News layout, for everyone. */
export default function Page() {
  return <NewsView desk="media" />;
}
