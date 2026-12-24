import n from "./news.module.css";

/**
 * A star drawn from a number: its points (five to ten) and how they are
 * joined come from the value, so the same headline always draws the same
 * sigil, and a pentagram, hexagram or heptagram turns up by the numbers.
 * Two rings round it and the number in the middle; it turns slowly. Stands
 * in for a picture where a story has none. Decoration only.
 */
export function Sigil({ value, className = "" }: { value: number; className?: string }) {
  const points = 5 + (Math.abs(value) % 6);
  const step = Math.floor((points - 1) / 2);
  const at = (i: number) => {
    const a = (i / points) * Math.PI * 2 - Math.PI / 2;
    return `${(Math.cos(a) * 68).toFixed(2)} ${(Math.sin(a) * 68).toFixed(2)}`;
  };
  const star = Array.from({ length: points }, (_, i) => `M${at(i)}L${at((i + step) % points)}`).join("");
  return (
    <svg viewBox="-100 -100 200 200" aria-hidden="true" className={`${n.sigil} ${className}`}>
      <g className={n.sigilTurn}>
        <circle r="92" className={n.sigilRing} />
        <circle r="80" className={n.sigilDash} />
        <path d={star} className={n.sigilStar} />
      </g>
      <text>{value}</text>
    </svg>
  );
}
