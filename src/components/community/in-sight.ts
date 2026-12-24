import { flushSync } from "react-dom";

/*
 * Taking something in without the page jumping about: what comes by itself
 * moves nothing that somebody has their eye on, and what a member just put
 * up is there to see. The browser can do some of the first by itself, but
 * not on every phone.
 */

const POST = 'li[id^="post-"]';
const COMMENTS = '[role="region"][aria-label="Comments"]';

const onScreen = ({ top, bottom }: DOMRect) => bottom > 0 && top < window.innerHeight;

/** The field under a post that the cursor is in. */
export const typingIn = () => (document.activeElement?.matches(`${POST} :is(textarea, input)`) ? document.activeElement : null);

/** The post at the top of the screen, or, for somebody down in its open comments, the one of those that is there. */
function readingNow(): Element | undefined {
  const first = (css: string, within: ParentNode) => [...within.querySelectorAll(css)].find((e) => e.getBoundingClientRect().bottom > 0);
  const post = first(POST, document);
  const list = post?.querySelector(COMMENTS);
  return (list && list.getBoundingClientRect().top < 0 && first(":scope > div", list)) || post;
}

/** Takes in something new without moving what somebody has their eye on: the quick reactions while they are open, the field they are typing in, or, once they have scrolled or opened some comments, what they are reading. At the top of the page new posts are for seeing, and push. */
export function keepStill(take: () => void) {
  const field = document.querySelector('[aria-label="Quick reactions"]') ?? typingIn();
  const moving = window.scrollY > 0 || document.querySelector(`${POST} ${COMMENTS}`);
  const eye = field && onScreen(field.getBoundingClientRect()) ? field : moving ? readingNow() : null;
  const top = eye?.getBoundingClientRect().top ?? 0;
  flushSync(take);
  const moved = eye?.isConnected ? eye.getBoundingClientRect().top - top : 0;
  if (moved) window.scrollBy({ top: moved, behavior: "instant" });
}

/** How far down, and how far in from the right, the pop-up reaches that says what something earned (EarnedPop.tsx). */
const POP_DOWN = 226;
const POP_IN = 320;

/**
 * Takes in what a member just put up, and has it in sight. The box it was
 * written in can be far taller than what comes of it, with a photo most of
 * all: as that empties, the page below moves up, and the new words would end
 * up off the screen or under the pop-up that says what they earned. `box` is
 * where they were written: whoever has gone on from there meanwhile is left
 * where they are. `made` finds what has to be seen.
 */
export function bringIn(box: Element | null | undefined, take: () => void, made: () => Element | null) {
  if (!box || !onScreen(box.getBoundingClientRect())) return keepStill(take);
  flushSync(take);
  const at = made()?.getBoundingClientRect();
  if (!at) return;
  const from = at.right > window.innerWidth - POP_IN ? POP_DOWN : 12;
  if (at.top < from) window.scrollBy({ top: at.top - from, behavior: "instant" });
}
