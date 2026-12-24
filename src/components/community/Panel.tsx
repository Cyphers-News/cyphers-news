import type { ReactNode } from "react";

/** A panel on Sync and Chat: a card with a diamond eyebrow, a mono count and room for one control at the right. */
export function Panel({ id, label, count, action, children }: { id: string; label: string; count?: number | null; action?: ReactNode; children: ReactNode }) {
  return (
    <section id={id} aria-labelledby={`${id}-label`} className="surface-card p-4 flex flex-col gap-3 scroll-mt-20">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <h2 id={`${id}-label`} className="eyebrow m-0 flex items-center gap-[0.7em]">
          <span aria-hidden="true" className="text-primary">
            ◆
          </span>
          {label}
        </h2>
        {count !== undefined && count !== null && <span className="num text-tiny text-ink-4">{count}</span>}
        {action && <span className="ml-auto flex items-center gap-2">{action}</span>}
      </div>
      {children}
    </section>
  );
}

/** A group inside a panel: a small mono title, then its rows. */
export function Block({ title, right, children }: { title: string; right?: ReactNode; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-1">
      <div className="flex items-center gap-2">
        <p className="microcap m-0">{title}</p>
        {right && <span className="ml-auto">{right}</span>}
      </div>
      {children}
    </div>
  );
}

/** One member row in a panel: who (a MemberLink with a 30px picture), a small note under the name, the action at the right. */
export function Row({ who, meta, action }: { who: ReactNode; meta?: ReactNode; action?: ReactNode }) {
  return (
    <li className="flex flex-wrap items-center gap-x-3 gap-y-1 py-[0.55em] border-b border-line-soft last:border-0">
      <span className="min-w-[9em] flex-1 flex flex-col gap-[0.15em]">
        {who}
        {meta && <span className="text-tiny text-ink-4 pl-[calc(30px+0.5em)] truncate">{meta}</span>}
      </span>
      {action && <span className="shrink-0 ml-auto">{action}</span>}
    </li>
  );
}
