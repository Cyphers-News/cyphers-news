/**
 * Shared class strings for controls, in the Obsidian Signal system: pills
 * for buttons, 10px corners for fields, glass fills, a lime ring on focus.
 * Hover lifts the fill one step, focus draws the ring, nothing swaps colour.
 */
export const inputClass =
  "w-full rounded-ctrl bg-well border border-line-ctrl text-ink-1 font-medium px-[0.9em] py-[0.65em] leading-control outline-none " +
  "hover:border-line-ctrl-strong focus:border-primary focus:shadow-focus aria-invalid:border-danger-border disabled:opacity-60";

/** A field: the label is the mono technical label. */
export const labelClass = "flex flex-col gap-[0.45em]";
export const fieldLabel = "microcap";

/** The one lime fill on a page: the action the page is for. */
export const primaryBtn =
  "inline-flex items-center justify-center gap-[0.5em] rounded-full bg-primary border border-primary text-on-primary font-semibold " +
  "px-[1.3em] py-[0.7em] leading-control cursor-pointer shadow-glow-button hover:bg-primary-bright hover:border-primary-bright " +
  "disabled:opacity-60 disabled:cursor-default disabled:shadow-none";

export const secondaryBtn =
  "inline-flex items-center justify-center gap-[0.5em] rounded-full bg-raised border border-line-ctrl text-ink-2 font-medium " +
  "px-[1.3em] py-[0.7em] leading-control cursor-pointer hover:bg-raised-hover hover:border-line-ctrl-strong hover:text-ink-1 " +
  "disabled:opacity-60 disabled:cursor-default";

export const oauthBtn = secondaryBtn + " w-full";

/** Discord is brand-locked: the one third-party colour in the interface. */
export const discordBtn =
  "inline-flex items-center justify-center gap-[0.5em] w-full rounded-full bg-discord border border-discord text-white font-semibold " +
  "px-[1.3em] py-[0.7em] leading-control cursor-pointer hover:bg-discord-hover hover:border-discord-hover disabled:opacity-60 disabled:cursor-default";

/** A small pill: load more, reply, follow, the second-press confirm. */
export const miniBtn =
  "inline-flex items-center gap-[0.35em] rounded-full bg-raised border border-line-ctrl text-ink-2 text-tiny px-[0.85em] py-[0.3em] " +
  "leading-control cursor-pointer hover:bg-raised-hover hover:border-line-ctrl-strong hover:text-ink-1 disabled:opacity-60 disabled:cursor-default";

export const alertClass = "rounded-tile border border-danger-border bg-danger-bg text-danger-text text-small px-4 py-3";
export const successClass = "rounded-tile border border-ok-border bg-ok-bg text-ok-text text-small px-4 py-3";
export const infoClass = "rounded-tile border border-line-lime bg-panel text-ink-2 text-small px-4 py-3";
export const hintClass = "text-tiny text-ink-3 leading-[1.35]";

/** The auth card: a card on blurred glass. */
export const cardClass = "surface-card glass px-[1.6em] pt-[1.6em] pb-[1.4em]";
