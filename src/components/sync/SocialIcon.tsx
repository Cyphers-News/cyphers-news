const paths = {
  heart: "M20.8 5.7a5.5 5.5 0 0 0-7.8 0l-1 1-1-1a5.5 5.5 0 0 0-7.8 7.8L12 22l8.8-8.5a5.5 5.5 0 0 0 0-7.8Z",
  bubble: "M21.5 11.5a9.5 8.6 0 0 1-9.5 8.6 11 11 0 0 1-4.1-.8L2.5 21l1.4-4.9A8 8 0 0 1 2.5 11.5a9.5 8.6 0 0 1 19 0Z",
  saved: "M6 3h12a1 1 0 0 1 1 1v17l-7-5-7 5V4a1 1 0 0 1 1-1Z",
  image:
    "M4 3h16a1 1 0 0 1 1 1v16a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1ZM3 17l5-5 3 3 4-5 6 7M9 7a1.5 1.5 0 1 1-3 0 1.5 1.5 0 0 1 3 0",
  poll: "M4 5v14m5-13h11M9 12h7m-7 6h9",
  repost: "M2 8l4-4 4 4M6 4v12a3 3 0 0 0 3 3h4M22 16l-4 4-4-4m4 4V8a3 3 0 0 0-3-3h-4",
  quote: "M3 5h7v7l-4 6H3l3-6H3zM14 5h7v7l-4 6h-3l3-6h-3z",
  link: "M10 13a5 5 0 0 0 7 0l3-3a5 5 0 0 0-7-7l-2 2M14 11a5 5 0 0 0-7 0l-3 3a5 5 0 0 0 7 7l2-2",
  people:
    "M15 20v-2a5 5 0 0 0-5-5H7a5 5 0 0 0-5 5v2M12 7a3.5 3.5 0 1 1-7 0 3.5 3.5 0 0 1 7 0Zm4-3a3.5 3.5 0 0 1 0 7m1 2a5 5 0 0 1 5 5v2",
  pulse: "M2 12h5l3-9 4 18 3-9h5",
  send: "M4 12 21 4l-6 17-3-7-8-2ZM12 14l9-10",
  x: "M6 6l12 12M6 18 18 6",
  plus: "M12 5v14M5 12h14",
  down: "m6 9 6 6 6-6",
  arrow: "M4 12h16m-6-6 6 6-6 6",
};
export function Icon({ name, size = 18, fill = false }: { name: keyof typeof paths; size?: number; fill?: boolean }) {
  return (
    <svg
      aria-hidden="true"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill={fill ? "currentColor" : "none"}
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d={paths[name]} />
    </svg>
  );
}
