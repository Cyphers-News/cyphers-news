import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Gallery } from "./Gallery";

export const metadata: Metadata = { title: "Styleguide", robots: { index: false, follow: false } };

/**
 * The shared design system on one page, for review while it is built: the
 * voices, the surfaces and every reusable control, each drawn by the real
 * component. Development only: the page does not exist in a production build.
 */
export default function StyleguidePage() {
  if (process.env.NODE_ENV === "production") notFound();
  return <Gallery />;
}
