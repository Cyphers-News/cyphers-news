import type { ReactNode } from "react";
import type { Mark } from "@/lib/almanac/societies";

/**
 * The society cards' marks again (Emblems.tsx), cut for small sizes: the
 * same symbols beside a number in the Log, about 22px, where the cards'
 * fine lines and lettering would run together. Fewer lines, heavier, on a
 * 24 grid, in currentColor. The cards keep their own drawings.
 */
export function SmallEmblem({ mark, size }: { mark: Mark; size?: number }) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} fill="none" stroke="currentColor" strokeWidth={1.7} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {DRAW[mark]}
    </svg>
  );
}

const around = (n: number, r: number, from = 0) =>
  Array.from({ length: n }, (_, i) => {
    const a = ((from + (i * 360) / n) * Math.PI) / 180;
    return [12 + Math.cos(a) * r, 12 + Math.sin(a) * r] as const;
  });
const pt = ([x, y]: readonly [number, number]) => `${x.toFixed(2)} ${y.toFixed(2)}`;

/** the sun around the Jesuits' letters */
const RAYS = around(16, 9.6, 11.25)
  .map((p, i) => `M${pt(p)}L${pt(around(16, 11.4, 11.25)[i])}`)
  .join("");
/** Thelema's hexagram in one line, as on its card */
const HEXAGRAM = `M${[0, 2, 5, 3, 1, 4].map((i) => pt(around(6, 11, -90)[i])).join("L")}Z`;

const DRAW: Record<Mark, ReactNode> = {
  beast: (
    <>
      <path d="M11.1 8.6C10.9 8.05 10.53 5.83 10.31 5.17C9.56 2.92 7.96 1.47 6.28 1.19C4.68 .93 2.47 1.76 1.68 4.07C1.35 5.1 1.2 6.3 1.2 7.5C2.2 6.9 2.6 5.7 3.69 4.52C4.29 3.87 5.37 3.48 6.14 4.28C6.61 4.77 6.92 5.6 6.98 7.04ZM12.9 8.6C13.1 8.05 13.47 5.83 13.69 5.17C14.44 2.92 16.04 1.47 17.72 1.19C19.32 .93 21.53 1.76 22.32 4.07C22.65 5.1 22.8 6.3 22.8 7.5C21.8 6.9 21.4 5.7 20.31 4.52C19.71 3.87 18.63 3.48 17.86 4.28C17.39 4.77 17.08 5.6 17.02 7.04ZM7.8 10.6C6 9.8 3.4 10.4 1.3 12.3C3.4 12.9 5.8 14.1 8.5 13.1ZM16.2 10.6C18 9.8 20.6 10.4 22.7 12.3C20.6 12.9 18.2 14.1 15.5 13.1Z" fill="currentColor" stroke="none" />
      <path d="M12 10.07L7.7 8.47C7.4 11.95 8.8 14.15 9.7 16.45C9.95 17.1 9.8 17.65 10.35 18.1C10.8 18.45 11.4 18.6 12 18.6C12.6 18.6 13.2 18.45 13.65 18.1C14.2 17.65 14.05 17.1 14.3 16.45C15.2 14.15 16.6 11.95 16.3 8.47L12 10.07ZM8.05 10.65L11.1 12.05L10.9 14.2C9.4 14.05 8.4 12.95 8.05 10.65ZM15.95 10.65L12.9 12.05L13.1 14.2C14.6 14.05 15.6 12.95 15.95 10.65Z" fill="currentColor" stroke="none" fillRule="evenodd" />
      <path d="M12 19.75C11.1 19.75 10.4 19.6 9.7 19.1C9.6 21.1 11.2 21.5 12 23.1C12.8 21.5 14.4 21.1 14.3 19.1C13.6 19.6 12.9 19.75 12 19.75Z" fill="currentColor" stroke="none" />
    </>
  ),
  templar: (
    <>
      <path d="M2.46 1.91H21.54V11.2C21.54 16.8 17.44 19.6 12 22.3C6.56 19.6 2.46 16.8 2.46 11.2Z" strokeWidth={1.64} />
      <path d="M10.91 9.82Q10.73 6.32 8.45 4.47Q12 3.17 15.55 4.47Q13.27 6.32 13.09 9.82Q16.58 9.63 18.44 7.36Q19.74 10.91 18.44 14.45Q16.58 12.18 13.09 12Q13.27 15.49 15.55 17.35Q12 18.65 8.45 17.35Q10.73 15.49 10.91 12Q7.42 12.18 5.56 14.45Q4.26 10.91 5.56 7.36Q7.42 9.63 10.91 9.82Z" fill="currentColor" stroke="none" />
    </>
  ),
  ihs: (
    <>
      <path d={RAYS} strokeWidth={1.3} />
      <path d="M6.2 9v6M9.2 9v6M13.2 9v6M9.2 12h4" />
      <path d="M18.4 9.9C17.7 8.7 15.8 8.8 15.8 10.4C15.8 12.2 18.6 11.7 18.6 13.6C18.6 15.3 16.4 15.4 15.6 14" />
    </>
  ),
  compasses: (
    <>
      <circle cx={12} cy={3.3} r={1.5} />
      <path d="M11.2 5L5.4 20.6M12.8 5L18.6 20.6" />
      <path d="M2.4 11.6L12 21.4L21.6 11.6" strokeWidth={2.1} />
    </>
  ),
  rose: (
    <>
      <path d="M12 1.6v2.9M12 13.7V22.4M3.6 9.1h3.7M16.7 9.1h3.7" strokeWidth={2.1} />
      <circle cx={12} cy={9.1} r={4.5} />
      <circle cx={12} cy={9.1} r={1.7} fill="currentColor" stroke="none" />
    </>
  ),
  eye: (
    <>
      <path d="M12 2.2L22.4 20.8H1.6Z" />
      <path d="M6.6 15.4q5.4-5.4 10.8 0q-5.4 4.6-10.8 0Z" strokeWidth={1.3} />
      <circle cx={12} cy={15.2} r={1.7} fill="currentColor" stroke="none" />
    </>
  ),
  maltese: (
    <path
      d={[0, 90, 180, 270]
        .map((turn) => {
          const a = (turn * Math.PI) / 180;
          const at = (x: number, y: number) => pt([12 + x * Math.cos(a) - y * Math.sin(a), 12 + x * Math.sin(a) + y * Math.cos(a)]);
          return `M${at(0, -0.6)}L${at(-4.6, -10.4)}L${at(0, -7.4)}L${at(4.6, -10.4)}Z`;
        })
        .join("")}
      fill="currentColor"
      strokeWidth={0.8}
    />
  ),
  table: (
    <>
      <circle cx={12} cy={12} r={4.6} />
      {around(8, 9.4, 22.5).map(([x, y], i) => (
        <circle key={i} cx={x} cy={y} r={1.75} fill="currentColor" stroke="none" />
      ))}
    </>
  ),
  hexagram: <path d={HEXAGRAM} strokeWidth={1.8} />,
  skull: (
    <>
      <path
        d="M12 1.6C7.5 1.6 4.8 4.5 4.8 8.1C4.8 10.2 5.7 11.5 7.2 12.4V14.9H16.8V12.4C18.3 11.5 19.2 10.2 19.2 8.1C19.2 4.5 16.5 1.6 12 1.6ZM7.3 8.5a1.9 1.9 0 1 0 3.8 0a1.9 1.9 0 1 0-3.8 0ZM12.9 8.5a1.9 1.9 0 1 0 3.8 0a1.9 1.9 0 1 0-3.8 0Z"
        fill="currentColor"
        fillRule="evenodd"
        stroke="none"
      />
      <path d="M4.2 17.4L19.8 22M19.8 17.4L4.2 22" strokeWidth={2.4} />
    </>
  ),
  beam: (
    <>
      <path d="M12 1.2V2.6M6.6 1.9L7.4 3.1M17.4 1.9L16.6 3.1" strokeWidth={1.4} />
      <ellipse cx={12} cy={7.2} rx={9.2} ry={2.5} strokeWidth={1.5} />
      <path d="M12 18.8L3.6 9M12 18.8L20.4 9" strokeWidth={1.5} />
      <path d="M8.6 12.6h6.8M10.4 15.4h3.2" strokeWidth={1.3} />
      <path d="M8.2 22.4L12 18.4L15.8 22.4Z" fill="currentColor" strokeWidth={1.2} />
    </>
  ),
  menorah: (
    <>
      <path d="M3 8a9 9 0 0 0 18 0M6 8a6 6 0 0 0 12 0M9 8a3 3 0 0 0 6 0M12 8V20.6M7.6 21.4H16.4" strokeWidth={1.6} />
      {[3, 6, 9, 12, 15, 18, 21].map((x) => (
        <path key={x} d={`M${x} 3.4V4.9`} strokeWidth={1.7} />
      ))}
    </>
  ),
  lemur: (
    <>
      <path d="M12 10c-.14-1.34-.6-2.65-1.45-3.7c-.86-1.07-2.08-1.82-3.45-1.9c-1.51-.09-2.92 .63-4 1.7c-1.14 1.13-1.9 2.6-2 4.2c-.09 1.45 .37 2.88 1.3 4c.97 1.16 2.35 1.88 3.8 2.3c1.1 .32 2 .55 2.8 1c.5 .28 .85 .58 1.1 .95h3.8c.25-.37 .6-.67 1.1-.95c.8-.45 1.7-.68 2.8-1c1.45-.42 2.83-1.14 3.8-2.3c.93-1.12 1.39-2.55 1.3-4c-.1-1.6-.86-3.07-2-4.2c-1.08-1.07-2.49-1.79-4-1.7c-1.37 .08-2.59 .83-3.45 1.9c-.85 1.05-1.31 2.36-1.45 3.7ZM5.1 5.95c-1.38 .56-2.25 1.89-2.6 3.35c-.29 1.23-.21 2.53 .45 3.6c.76 1.22 2.1 1.87 3.45 2.35c1.44 .52 2.93 .88 4.45 1.1c.08-.91 .13-1.83 .15-2.75c.02-1.11 0-2.23-.3-3.3c-.31-1.11-.9-2.13-1.75-2.9c-1.05-.95-2.43-1.47-3.85-1.45ZM18.9 5.95c1.38 .56 2.25 1.89 2.6 3.35c.29 1.23 .21 2.53-.45 3.6c-.76 1.22-2.1 1.87-3.45 2.35c-1.44 .52-2.93 .88-4.45 1.1c-.08-.91-.13-1.83-.15-2.75c-.02-1.11 0-2.23 .3-3.3c.31-1.11 .9-2.13 1.75-2.9c1.05-.95 2.43-1.47 3.85-1.45ZM6.4 3C5.5 1.75 4.4 1 3.1 1C1.8 1 1.05 1.9 1.05 3.3C1.05 4.5 1.1 5.6 1.3 6.7C1.8 5.55 2.5 4.65 3.4 4C4.25 3.4 5.25 3.05 6.4 3ZM17.6 3C18.5 1.75 19.6 1 20.9 1C22.2 1 22.95 1.9 22.95 3.3C22.95 4.5 22.9 5.6 22.7 6.7C22.2 5.55 21.5 4.65 20.6 4C19.75 3.4 18.75 3.05 17.6 3ZM9.8 19.65H14.2C14.2 21.2 13.3 22.3 12 22.95C10.7 22.3 9.8 21.2 9.8 19.65Z" fill="currentColor" fillRule="evenodd" stroke="none" />
      <circle cx={6.55} cy={10.91} r={2} strokeWidth={1.7} />
      <circle cx={17.45} cy={10.91} r={2} strokeWidth={1.7} />
    </>
  ),
};
