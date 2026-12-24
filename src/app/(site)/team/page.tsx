import type { Metadata } from "next";
import Link from "next/link";
import { PageHead } from "@/components/community/ui";
import { secondaryBtn } from "@/components/form-styles";
import { Panel } from "@/components/ui";

export const metadata: Metadata = { title: "Team", robots: { index: false, follow: false } };

/**
 * Team: encrypt with someone. The page holds its place in the Encoder row
 * until the shared room is built (it needs tables of its own). Out of the
 * search engines until then.
 */
export default function TeamPage() {
  return (
    <div className="flex flex-col gap-5 max-w-[760px]">
      <PageHead kicker="Encoder" title="Team">
        <p className="m-0 text-small text-ink-3 max-w-[36em]">Encrypt with someone. A shared room where two or more members work the same text, aim at the same number, and watch the values move as each of them types.</p>
      </PageHead>
      <Panel title="Coming soon">
        <ul className="m-0 pl-5 text-small text-ink-2 flex flex-col gap-1.5">
          <li>Invite a friend from Chat into a room with a target and a draft.</li>
          <li>Live edits from everyone in the room, with the values updating for all.</li>
          <li>The finished piece credited to every hand that touched it, in the Log and on each profile.</li>
        </ul>
      </Panel>
      <p className="m-0 flex flex-wrap items-center gap-3 text-small text-ink-3">
        Until then, talk it over in Chat.
        <Link href="/chat" className={secondaryBtn}>
          Open chat
        </Link>
      </p>
    </div>
  );
}
