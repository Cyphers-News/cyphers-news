import type { CSSProperties } from "react";
import { inkOn, LIGHT_INK, litOf } from "@/lib/year/look";

/**
 * What the stylesheets need to paint with a colour a member picked: the
 * colour (--c), the ink that reads on it (--ink), and the colour as ink on
 * the dark panels (--lit, lighter where it would vanish there).
 */
export const paintVars = (colour: string) => ({ "--c": colour, "--ink": inkOn(colour), "--lit": litOf(colour) }) as CSSProperties;

/** Whether the words on a colour are white: glass shines over dark words, and shades under white ones. */
export const inkKind = (ink: string) => (ink === LIGHT_INK ? "light" : "dark");
