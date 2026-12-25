"use client";

import Link from "next/link";
import { EVERYONE, MEMBERS, NOTICE_URL, ORIGINAL_URL, SOURCE_URL } from "@/lib/membership";
import { useSession } from "@/components/session-store";
import { PageHead } from "@/components/community/ui";

/** No tiers, no prices: what everyone gets, what an account adds, and where the code is. */
export function MembershipView() {
  const s = useSession();
  return (
    <div className="flex flex-col gap-4 max-w-[980px]">
      <PageHead kicker="Account" title="Membership">
        <p className="m-0 text-small text-ink-3 max-w-[34em]">Everything here is free, for everyone, for good. No tiers, no card, no clock. An account adds the parts that need a name.</p>
      </PageHead>
      <div className="grid gap-3 desk:grid-cols-2 items-stretch">
        <List title="For everyone" items={EVERYONE} foot="No account needed. Anything you keep stays in this browser." />
        <List title="With a free account" items={MEMBERS} foot={s.status === "in" ? "You have one. Thank you for being here." : "Log in if you have one here."} />
      </div>
      <section className="border border-line bg-panel p-3 flex flex-col gap-2 text-small">
        <p className="microcap m-0">The code</p>
        <p className="m-0 text-ink-2 max-w-[70ch]">The code of this site, and of the older calculator it grew out of, is open for anybody to read. This site’s own code is under the GNU General Public License v2: run it, change it, share it. Some parts are other people’s work, on other terms.</p>
        <p className="m-0 flex flex-wrap gap-x-4 text-ink-3">
          <a href={SOURCE_URL} className="hover:text-primary">
            This site’s source
          </a>
          <a href={NOTICE_URL} className="hover:text-primary">
            Who made what
          </a>
          <a href={ORIGINAL_URL} className="hover:text-primary">
            The older calculator’s source
          </a>
          <Link href="/privacy" className="hover:text-primary">
            What is kept, and where
          </Link>
        </p>
      </section>
      {s.status === "out" && (
        <p className="m-0 text-small text-ink-3">
          <Link href="/signup" className="text-ink-2 hover:text-primary">
            Make a free account
          </Link>{" "}
          to keep your history, your numbers and your reports on every device.
        </p>
      )}
    </div>
  );
}

function List({ title, items, foot }: { title: string; items: string[]; foot: string }) {
  return (
    <section className="border border-line bg-panel p-3 flex flex-col gap-2">
      <p className="microcap m-0">{title}</p>
      <ul className="m-0 p-0 list-none flex flex-col gap-1 text-small text-ink-2">
        {items.map((i) => (
          <li key={i} className="flex gap-2">
            <span className="text-primary" aria-hidden>
              ✓
            </span>
            <span>{i}</span>
          </li>
        ))}
      </ul>
      <p className="m-0 mt-auto pt-2 text-tiny text-ink-4">{foot}</p>
    </section>
  );
}
