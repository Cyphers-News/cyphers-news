import a from "./atmosphere.module.css";

/**
 * The light in the room, under the code rain on every page but the
 * calculator: three slow lights (phosphor lime, emerald-teal and a faint
 * deep sea-teal far off), film grain and a vignette. Pure decoration: fixed,
 * behind everything, not in the reading order, and still under reduced
 * motion (globals.css stops the drift). Left out in the panel over the
 * calculator, which has its own ground.
 */
export function Atmosphere() {
  return (
    <div data-atmosphere aria-hidden="true" className={a.atmos}>
      <span className={`${a.light} ${a.lime}`} />
      <span className={`${a.light} ${a.teal}`} />
      <span className={`${a.light} ${a.hex}`} />
      <span className={a.grain} />
      <span className={a.vignette} />
    </div>
  );
}
