import type { CSSProperties, ReactNode } from "react";
import s from "./member.module.css";

const sections = {
  log: ["Log your finds", "#baff80"],
  sync: ["Sync", "#aaffac"],
  chat: ["Chat", "#86e9ff"],
  calendar: ["Calendar", "#a9ccff"],
  notifications: ["Notifications", "#ffd89f"],
} as const;

/** The title of a member's page with its switch or buttons beside it. `tone` lights them in a colour of the page's own choosing (the calendar's follows the member's colours). */
export function MemberHead({ page, tone, children }: { page: keyof typeof sections; tone?: string; children?: ReactNode }) {
  const [title, light] = sections[page];
  return (
    <header className={s.head} data-page={page} style={{ "--tone": tone ?? light } as CSSProperties}>
      <h1 className={s.title} id={page === "calendar" ? "year-title" : undefined} tabIndex={-1}>
        {title}
      </h1>
      {children}
    </header>
  );
}
