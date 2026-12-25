import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

/*
 * Opening Saved from far down another page: Next goes to the top only when
 * the new page is clearly taller than the window as it is first drawn. While
 * a list is still loading the page was not, so a phone opened Saved in the
 * middle of its list, the title and the tabs out of sight (seen 24 Dec at
 * 390 x 844). SavedPlace.module.css holds the room open until the list is
 * there; the way it knows is the Skeleton's own words.
 */
const css = readFileSync("src/components/nav/SavedPlace.module.css", "utf8");
const rule = css.match(/\.place:has\(\[role="status"\]\[aria-label="Loading"\]\)\s*\{([^}]*)\}/);

test("while a list is loading the page is taller than the window, by more than the bar over it", () => {
  assert.ok(rule, "the waiting room is there");
  const more = rule[1].match(/min-height:\s*calc\(100vh \+ (\d+)px\)/);
  assert.ok(more && Number(more[1]) > 64, rule[1]);
});

test("the Skeleton still says what the room looks for, and the pages wait with it", () => {
  const ui = readFileSync("src/components/community/ui.tsx", "utf8");
  const skeleton = ui.slice(ui.indexOf("export function Skeleton("));
  assert.match(skeleton.slice(0, 400), /<div role="status" aria-label="Loading"/);
  for (const page of ["saved", "diary"]) assert.match(readFileSync(`src/app/(site)/${page}/page.tsx`, "utf8"), /<Suspense fallback=\{<Skeleton /, page);
});
