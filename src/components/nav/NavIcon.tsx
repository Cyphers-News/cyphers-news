import type { IconName } from "@/lib/nav";
import { BOOKMARK_PATH } from "../bookmark-path";

/** The navigation's line drawings, one per door, drawn in currentColor on a 24 grid (the Spine board's set). */
const PATHS: Record<IconName, string[]> = {
  calculator: ["M6 3h12a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2z", "M8 7h8M8 11h2M12 11h2M8 15h2M12 15h2"],
  news: ["M4 5h13v14H6a2 2 0 0 1-2-2z", "M17 9h3v8a2 2 0 0 1-2 2", "M8 9h5M8 13h5"],
  // a video cassette
  movies: ["M5 6h14a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2z", "M8.4 9.7a2.3 2.3 0 1 1 0 4.6 2.3 2.3 0 0 1 0-4.6zM15.6 9.7a2.3 2.3 0 1 1 0 4.6 2.3 2.3 0 0 1 0-4.6z", "M10.7 12h2.6"],
  legion: ["M5 20V10M10 20V4M15 20v-7M20 20v-12"],
  dates: ["M6 5h12a2 2 0 0 1 2 2v11a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2z", "M4 10h16M9 3v4M15 3v4"],
  index: ["M4 4h6v16H4zM10 4h4v16h-4zM15 5l4 1-3 14-4-1z"],
  dex: ["M12 3l8 4v6c0 4-3.5 7-8 8-4.5-1-8-4-8-8V7z", "M9 12l2 2 4-4"],
  // Saved: the bookmark on every Save button, and the one in the top bar
  bookmark: [BOOKMARK_PATH],
  // two of Saved's tabs (nav/saved-tabs.ts): a clock turned back, and a page sent up
  history: ["M3.5 12a8.5 8.5 0 1 0 2.8-6.3L3.5 8", "M3.5 3.5V8H8", "M12 7.5V12l3.2 2"],
  published: ["M12 15V4", "M7.5 8.5L12 4l4.5 4.5", "M4.5 14v4a2 2 0 0 0 2 2h11a2 2 0 0 0 2-2v-4"],
  cryptogram: ["M12 4a8 8 0 1 1 0 16 8 8 0 0 1 0-16z", "M12 8a4 4 0 1 1 0 8 4 4 0 0 1 0-8z", "M12 4v4M12 16v4M4 12h4M16 12h4"],
  encrypt: ["M4 20l4-1 11-11-3-3L5 16z", "M14 7l3 3"],
  live: ["M12 10.5a1.5 1.5 0 1 1 0 3 1.5 1.5 0 0 1 0-3z", "M8.5 8.5a5 5 0 0 0 0 7M15.5 8.5a5 5 0 0 1 0 7", "M5.6 5.6a9 9 0 0 0 0 12.8M18.4 5.6a9 9 0 0 1 0 12.8"],
  discover: ["M12 3a9 9 0 1 1 0 18 9 9 0 0 1 0-18z", "M15.5 8.5l-2 5-5 2 2-5z"],
  team: ["M8 6a3 3 0 1 1 0 6 3 3 0 0 1 0-6zM16 6a3 3 0 1 1 0 6 3 3 0 0 1 0-6z", "M3 19c1-3 3-4 5-4s4 1 5 4M11 19c1-3 3-4 5-4s4 1 5 4"],
  feed: ["M4 12a8 8 0 0 1 16 0", "M7 12a5 5 0 0 1 10 0", "M12 10.5a1.5 1.5 0 1 1 0 3 1.5 1.5 0 0 1 0-3z", "M12 14v6"],
  lodges: ["M4 20V9l8-5 8 5v11", "M10 20v-6h4v6"],
  messages: ["M5 17l-1 4 4-2h10a2 2 0 0 0 2-2V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2z"],
  courses: ["M2 9l10-5 10 5-10 5z", "M6 11v5c3 2 9 2 12 0v-5"],
  sky: ["M12 4a8 8 0 1 1 0 16 8 8 0 0 1 0-16z", "M12 4v16M4 12h16M6.5 6.5l11 11M17.5 6.5l-11 11"],
  tarot: ["M8 3h8a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2z", "M12 8l2 4-2 4-2-4z"],
  numogram: ["M12 3a2 2 0 1 1 0 4 2 2 0 0 1 0-4zM6 10a2 2 0 1 1 0 4 2 2 0 0 1 0-4zM18 10a2 2 0 1 1 0 4 2 2 0 0 1 0-4zM12 17a2 2 0 1 1 0 4 2 2 0 0 1 0-4z", "M12 7v10M8 12h8"],
  reports: ["M6 3h9l3 3v15H6z", "M9 10h6M9 14h6M9 18h4"],
  ask: ["M12 3l1.8 4.6L18 9l-4.2 1.4L12 15l-1.8-4.6L6 9l4.2-1.4z", "M18 15l.8 2 2 .8-2 .8-.8 2-.8-2-2-.8 2-.8z"],
  profile: ["M12 4a4 4 0 1 1 0 8 4 4 0 0 1 0-8z", "M4 21a8 8 0 0 1 16 0"],
  bell: ["M6 8.5a6 6 0 0 1 12 0c0 6.5 2.6 8.5 2.6 8.5H3.4S6 15 6 8.5z", "M10.2 20.5a2 2 0 0 0 3.6 0"],
  settings: ["M12 9a3 3 0 1 1 0 6 3 3 0 0 1 0-6z", "M12 5.5a6.5 6.5 0 1 1 0 13 6.5 6.5 0 0 1 0-13z", "M12 2.5v3M12 18.5v3M2.5 12h3M18.5 12h3M5.3 5.3l2.1 2.1M16.6 16.6l2.1 2.1M5.3 18.7l2.1-2.1M16.6 7.4l2.1-2.1"],
  gematria: ["M10 4L8 20M16 4l-2 16", "M5 9h15M4 15h15"],
  timer: ["M12 7a7 7 0 1 1 0 14 7 7 0 0 1 0-14z", "M12 11v3.5l2.5 1.5", "M10 3h4M12 3v4"],
  more: ["M5 12h.01M12 12h.01M19 12h.01"],
  pack: ["M12 3l7 9-7 9-7-9z", "M12 8.5l2.8 3.5L12 15.5 9.2 12z"],
  page: ["M7 3h7l4 4v14H7z", "M14 3v4h4"],
};

export function NavIcon({ name, size = 18, className }: { name: IconName; size?: number; className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      width={size}
      height={size}
      fill="none"
      stroke="currentColor"
      strokeWidth={name === "more" ? 3 : 1.7}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={className}
    >
      {PATHS[name].map((d) => (
        <path key={d} d={d} />
      ))}
    </svg>
  );
}
