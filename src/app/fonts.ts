import { Bebas_Neue, Montserrat, Roboto_Mono } from "next/font/google";

/* The three voices of Obsidian Signal: Bebas Neue for headlines, page titles and featured phrases (one weight, caps);
   Montserrat 500 for the interface and body, 600 the only step up; Roboto Mono 400 for labels and 500 for every number.
   Shared by the site's layout and the top bar that drops down over the calculator. */
export const bebas = Bebas_Neue({ variable: "--font-bebas", subsets: ["latin"], weight: "400" });
export const montserrat = Montserrat({ variable: "--font-montserrat", subsets: ["latin"], weight: ["500", "600"] });
export const robotoMono = Roboto_Mono({ variable: "--font-roboto-mono", subsets: ["latin"], weight: ["400", "500"] });
