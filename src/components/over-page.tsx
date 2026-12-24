import type { ReactNode } from "react";
import { createPortal } from "react-dom";
import { bebas, montserrat, robotoMono } from "@/app/fonts";
import s from "./over-page.module.css";

/**
 * Hung from <body>, over everything on the page: a story, the box one is made
 * in. The site's fonts are declared on its wrapper (app/globals.css) and end
 * there, so they come along.
 */
export const overPage = (what: ReactNode) => createPortal(<div className={`${bebas.variable} ${montserrat.variable} ${robotoMono.variable} ${s.fonts}`}>{what}</div>, document.body);
