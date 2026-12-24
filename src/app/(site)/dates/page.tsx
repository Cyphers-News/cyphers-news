import type { Metadata } from "next";
import { DatesView } from "@/components/dates/DatesView";

export const metadata: Metadata = {
  title: "Dates",
  description: "Date numerology: a date summed every way the community sums one, reduced, in words for the cyphers, the span to a second date, and the notable distances from it.",
};

/**
 * Dates: date numerology, done properly. Everything is worked out on the
 * reader's device from the date they pick; nothing is sent anywhere.
 */
export default function DatesPage() {
  return <DatesView />;
}
