import type { Metadata } from "next";
import { redirect } from "next/navigation";

export const metadata: Metadata = { title: "Career and business" };

/** Career and business is a topic on Chart › Reading now, beside friendship, money, home, creativity and purpose. */
export default function Page() {
  redirect("/astrology?view=reading&topic=career");
}
