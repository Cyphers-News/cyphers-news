import type { Metadata } from "next";
import { VideoStore } from "@/components/video-store/VideoStore";

export const metadata: Metadata = {
  title: "Movies: the video store",
  description: "An open-air video store up in the clouds, with an arch for each decade and a shelf for each type of film. Search for any film and it comes up as a VHS, with the parts of it that work as propaganda inside the case.",
};

/** Movies: the open-air video store, on the main bar after News. */
export default function Page() {
  return <VideoStore />;
}
