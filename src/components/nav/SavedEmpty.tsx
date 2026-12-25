import type { ReactNode } from "react";
import type { IconName } from "@/lib/nav";
import { NavIcon } from "./NavIcon";
import s from "./SavedPlace.module.css";

/**
 * A tab of Saved with nothing in it yet: what is missing, in one line how
 * something gets there, and the button that takes you to where it starts. A
 * lit line, never an empty box.
 */
export function SavedEmpty({ icon, title, action, children }: { icon: IconName; title: string; action?: ReactNode; children: ReactNode }) {
  return (
    <div className={s.empty}>
      <span className={s.emptyIcon}>
        <NavIcon name={icon} size={22} />
      </span>
      <div className={s.emptyText}>
        <p className={s.emptyTitle}>{title}</p>
        <p className={s.emptyLine}>{children}</p>
      </div>
      {action && <div className={s.emptyDo}>{action}</div>}
    </div>
  );
}
