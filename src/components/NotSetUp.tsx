import { Notice } from "@/components/community/ui";
import { databaseReady } from "@/lib/env";

/** Along the top of every page while this copy of the site has no database (src/lib/env.ts). */
export function NotSetUp() {
  if (databaseReady) return null;
  return (
    <div className="mb-4">
      <Notice>
        This copy of the site has no database yet. Accounts, Sync, chats, uploads and films that members add are switched off, and nothing is sent
        anywhere for them. The calculator and the pages that need no account work. The settings are listed in .env.example.
      </Notice>
    </div>
  );
}
