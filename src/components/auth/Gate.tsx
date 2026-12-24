import Image from "next/image";
import type { ReactNode } from "react";
import g from "./gate.module.css";

/**
 * The gate (board R3 · 10): the frame every log-in, join and password page
 * shares. The promise and three facts on the left, the page's own card on
 * the right (its title is the page's h1), and on the log-in and join pages
 * what a free account opens. Pure layout: each page keeps its own form.
 */
export function Gate({
  title,
  aside,
  why = false,
  children,
}: {
  title: string;
  /** beside the title: "New here? Join free" and the like */
  aside?: ReactNode;
  /** show what a free account opens (log in, join) */
  why?: boolean;
  children: ReactNode;
}) {
  return (
    <div className={g.gate}>
      <div className={g.hero}>
        <Image src="/cyphers-logo.png" alt="" width={560} height={266} priority className={g.logo} />
        <p className={`display ${g.headline}`}>
          {"Free calculator "}
          <br />
          to decode the news
        </p>
        <p className={g.promise}>
          Free and open source. No card, nothing to pay.
        </p>
      </div>

      <section className={g.card} aria-labelledby="gate-title">
        <div className={g.head}>
          <h1 id="gate-title" className={`display ${g.title}`}>
            {title}
          </h1>
          {aside && <p className={g.aside}>{aside}</p>}
        </div>
        {children}
      </section>

      {why && <Why />}

      <ul className={g.facts} aria-label="Cyphers in three facts">
        <li>
          <b>95,000+</b> phrases to search
        </li>
        <li>
          <b>No</b> card, no paywall
        </li>
        <li>
          <b>175+</b> cyphers
        </li>
      </ul>
    </div>
  );
}

/** "or by email": the rule between the Discord and Google buttons and the form. */
export function GateOr() {
  return (
    <div className={`${g.or} microcap`} role="separator">
      or by email
    </div>
  );
}

/** Only what a free account really opens today: nothing still being built. */
const WHY: { icon: ReactNode; lead: string; rest: string }[] = [
  {
    icon: (
      <>
        <path d="M5 4h11l3 3v13H5z" />
        <path d="M8 4v5h7V4" />
      </>
    ),
    lead: "Your history follows you",
    rest: " to every device.",
  },
  {
    icon: <path d="M5 20V10M10 20V4M15 20v-7M20 20v-12" />,
    lead: "Publish to the Log",
    rest: " and climb the charts.",
  },
  {
    icon: <path d="M12 3l8 4v6c0 4-3.5 7-8 8-4.5-1-8-4-8-8V7z" />,
    lead: "Catch numbers",
    rest: " in your Index.",
  },
  {
    icon: (
      <>
        <path d="M4 12a8 8 0 0 1 16 0" />
        <circle cx="12" cy="12" r="1.5" />
        <path d="M12 14v6" />
      </>
    ),
    lead: "Join Sync",
    rest: ", the lodges and the chat.",
  },
  {
    icon: (
      <>
        <rect x="4" y="5" width="16" height="15" rx="2" />
        <path d="M4 10h16M9 3v4M15 3v4" />
      </>
    ),
    lead: "Save dates and reports",
    rest: " to your account.",
  },
  {
    icon: (
      <>
        <circle cx="12" cy="12" r="8" />
        <path d="M12 4v16M4 12h16" />
      </>
    ),
    lead: "Open the reports",
    rest: ", Year Ahead and the rest.",
  },
];

function Why() {
  return (
    <section className={g.why} aria-labelledby="gate-why">
      <h2 id="gate-why" className={`microcap ${g.whyTitle}`}>
        What a free account opens
      </h2>
      <ul className={g.whyList}>
        {WHY.map((w) => (
          <li key={w.lead} className={g.whyItem}>
            <span className={g.whyIcon} aria-hidden="true">
              <svg viewBox="0 0 24 24">{w.icon}</svg>
            </span>
            <span>
              <b>{w.lead}</b>
              {w.rest}
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}
