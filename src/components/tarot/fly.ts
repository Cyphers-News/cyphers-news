type Doc = Document & { startViewTransition?: (update: () => void) => { ready: Promise<void>; finished: Promise<void> } };

/** The name the flying card goes by for the browser: globals.css says how it moves, and that nothing else fades meanwhile. */
const NAME = "tarot-pick";

/** Whether this person asked their device for less motion: then nothing flies, and the page jumps instead of gliding. */
export const calm = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/**
 * A card that flies while the page changes under it: from the fan to its
 * place in the spread (TarotView), and from a sleeve on the wall to the
 * reading it opens, and back (TarotLog). `change` makes the change at once
 * (flushSync) and returns where the card lands, or nothing where the page
 * names that place itself. Where the browser can't do it, and for whoever
 * asked for less motion, the change is simply made.
 */
export function fly(from: HTMLElement | null, change: () => HTMLElement | null, after?: () => void) {
  const doc = document as Doc;
  if (!from || !doc.startViewTransition || calm()) {
    change();
    after?.();
    return;
  }
  const root = document.documentElement;
  let to: HTMLElement | null = null;
  from.style.setProperty("view-transition-name", NAME);
  root.classList.add("tarot-vt");
  const t = doc.startViewTransition(() => {
    from.style.removeProperty("view-transition-name");
    to = change();
    to?.style.setProperty("view-transition-name", NAME);
  });
  // called off half way (the phone was turned): the change is made all the same, only nothing flies
  t.ready.catch(() => {});
  t.finished.finally(() => {
    to?.style.removeProperty("view-transition-name");
    root.classList.remove("tarot-vt");
    after?.();
  });
}
