import type { ReactNode } from "react";

/**
 * A section's heading: a big title on the left and a
 * tiny small-capitals caption on the right, instead of a box of its own or a paragraph under it.
 */
export function SectionHead({ id, title, caption }: { id: string; title: string; caption?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-x-4 gap-y-1">
      <h2 id={id} className="display m-0 text-[clamp(1.9rem,3.6vw,2.6rem)] leading-[0.95]">
        {title}
      </h2>
      {caption ? <p className="microcap m-0 pb-[0.35em] text-ink-4">{caption}</p> : null}
    </div>
  );
}
