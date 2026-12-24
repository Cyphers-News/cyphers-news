import type { ReactNode } from "react";

/** A card in the Obsidian Signal system: the soft gradient on glass, a lime hairline, a deep shadow, 18px corners. */
export function Panel({ title, children, className = "" }: { title?: string; children: ReactNode; className?: string }) {
  return (
    <section className={`surface-card p-5 ${className}`}>
      {title && (
        <h2 className="eyebrow m-0 pb-3 mb-4 border-b border-line-soft flex items-center gap-[0.7em]">
          <span aria-hidden="true" className="text-primary">
            ◆
          </span>
          {title}
        </h2>
      )}
      {children}
    </section>
  );
}

type Tone = "neutral" | "ok" | "bad";
const badgeTone: Record<Tone, string> = {
  neutral: "border-line-ctrl bg-raised text-ink-2",
  ok: "border-ok-border bg-ok-bg text-ok-text",
  bad: "border-danger-border bg-danger-bg text-danger-text",
};

/** A chip: a mono pill, the colour only in its tone. */
export function Badge({ tone = "neutral", children }: { tone?: Tone; children: ReactNode }) {
  return <span className={`inline-flex items-center gap-[0.4em] rounded-full border chip-text px-[0.8em] py-[0.4em] leading-none ${badgeTone[tone]}`}>{children}</span>;
}

/** Round, with a hairline; falls back to an initial on a raised fill. */
export function Avatar({ src, name, size = 24 }: { src?: string | null; name: string; size?: number }) {
  const style = { width: size, height: size, fontSize: Math.round(size * 0.46) };
  if (src) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={src} alt="" style={style} className="rounded-full border border-line-ctrl object-cover shrink-0" />;
  }
  return (
    <span
      style={style}
      aria-hidden="true"
      className="rounded-full bg-raised-hover border border-line-ctrl text-ink-1 font-semibold grid place-items-center shrink-0 leading-none"
    >
      {name.slice(0, 1).toUpperCase()}
    </span>
  );
}

/** A ticked row, as in the calculator's cypher picker: the tick is the lime. */
export function Tick({ children }: { children: ReactNode }) {
  return (
    <li className="flex gap-[0.6em] items-start text-small leading-[1.35]">
      <span aria-hidden="true" className="text-check font-semibold shrink-0">
        ✓
      </span>
      <span>{children}</span>
    </li>
  );
}

/** A number printed in its cypher's own colour, in Roboto Mono, as every number on the site is. */
export function CypherValue({ name, value, color, selected }: { name: string; value: number; color: string; selected?: boolean }) {
  return (
    <div className="px-[0.6em] py-[0.2em] min-w-[4.5em] text-center">
      <div className="num text-title leading-none" style={{ color }}>
        {value}
      </div>
      <div
        className={`inline-block chip-text leading-tight mt-[0.5em] pb-[2px] border-b ${selected ? "text-ink-1" : "text-ink-3 border-transparent"}`}
        style={selected ? { borderColor: color } : undefined}
      >
        {name}
      </div>
    </div>
  );
}
