import type { CSSProperties, ReactNode } from "react";
import s from "./member.module.css";

const sections = {
  log: ["Log your finds", "#baff80"],
  saved: ["Saved phrases", "#e0c0ff"],
  sync: ["Sync", "#aaffac"],
  chat: ["Chat", "#86e9ff"],
  calendar: ["Calendar", "#c7b6ff"],
  dex: ["Dex", "#dcff91"],
  diary: ["Dex", "#e1c1ff"],
  notifications: ["Notifications", "#ffd89f"],
} as const;

export function MemberHead({ page, children }: { page: keyof typeof sections; children?: ReactNode }) {
  const [title, tone] = sections[page];
  return (
    <header className={s.head} data-page={page} style={{ "--tone": tone } as CSSProperties}>
      <h1 className={s.title} id={page === "calendar" ? "year-title" : undefined} tabIndex={-1}>
        {title}
      </h1>
      {children}
    </header>
  );
}
