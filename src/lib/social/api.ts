import { supabaseBrowser } from "@/lib/supabase/client";

/**
 * The Social pack's calls to the database (migration
 * 20261215030000_social_discover.sql; Livestream's are in ./streams.ts). Every write goes through a database
 * function that checks sign-in, standing, the chat rules and rate limits;
 * the tables themselves are closed to the browser.
 *
 * Until that migration has run the functions are not there: NotSetUp says
 * so, and the unread count quietly stays at nought instead of asking again
 * each minute.
 */
export class NotSetUp extends Error {}

/** One database function, with its errors put in plain words. Shared with ./streams.ts. */
export async function call<T>(name: string, args: Record<string, unknown> = {}): Promise<T> {
  const { data, error } = await supabaseBrowser().rpc(name, args);
  if (error) {
    if (error.code === "PGRST202" || /could not find the function|schema cache/i.test(error.message)) throw new NotSetUp("This part of Social is not switched on yet.");
    if (/not signed in|jwt|not authenticated/i.test(error.message)) throw new Error("Log in to do that.");
    throw new Error(error.message);
  }
  return data as T;
}

/**
 * For the functions that make something and may refuse its text for
 * breaking a chat rule (project_submit, stream_request, stream_note_add,
 * story_post). Since 20261217140000_refusals_logged.sql they answer a
 * refusal as a row ({ made_id: null, refused }) instead of an error, so the
 * moderation log keeps it; before it they answered the new id itself. Both
 * are read here: the new id comes back, and a refusal is thrown as before.
 */
export async function callMade(name: string, args: Record<string, unknown> = {}): Promise<string> {
  const data = await call<unknown>(name, args);
  if (typeof data === "string") return data;
  const row = (Array.isArray(data) ? data[0] : data) as { made_id?: string | null; refused?: string | null } | null | undefined;
  if (row?.refused) throw new Error(row.refused);
  if (row?.made_id) return row.made_id;
  throw new Error("That did not go through. Try again.");
}

export const CATEGORIES = [
  { slug: "tools", label: "Tools" },
  { slug: "art", label: "Art" },
  { slug: "music", label: "Music" },
  { slug: "games", label: "Games" },
  { slug: "research", label: "Research" },
  { slug: "apps", label: "Apps" },
  { slug: "other", label: "Other" },
] as const;
export type Category = (typeof CATEGORIES)[number]["slug"];
export const categoryLabel = (slug: string) => CATEGORIES.find((c) => c.slug === slug)?.label ?? "Other";

export type TeamCredits = {id:string;role:string|null;extra:{member:string|null;name:string;site:string|null;role:string}[]};
export type Project = {
  credits?: TeamCredits;
  id: string;
  title: string;
  url: string;
  description: string | null;
  category: string;
  cover_url: string | null;
  submitter_id: string;
  submitter_name: string | null;
  submitter_avatar: string | null;
  /** A member maker, once they have confirmed the credit. */
  developer_id: string | null;
  developer_name: string | null;
  developer_avatar: string | null;
  developer_url: string | null;
  /** A member is tagged as the maker and has not answered yet. */
  credit_pending: boolean;
  shown_at: string;
};

export type MyProject = {
  role?:string;
  id: string;
  title: string;
  url: string;
  category: string;
  cover_url: string | null;
  status: "pending" | "approved" | "declined" | "removed";
  reason: string | null;
  /** False: someone else shared it and tags me as the maker. */
  is_submitter: boolean;
  credit_pending: boolean;
  submitter_name: string | null;
  created_at: string;
};

export type ProjectInput = {
  title: string;
  url: string;
  category: Category;
  description?: string | null;
  coverUrl?: string | null;
  makers: {member:string|null;name:string|null;site:string|null;role:string}[];
};

export const REPORT_REASONS = [
  { key: "spam", label: "Spam or an advert" },
  { key: "scam", label: "A scam or harmful link" },
  { key: "sexual", label: "Sexual content" },
  { key: "hateful", label: "Hateful" },
  { key: "not-theirs", label: "Credited to the wrong person" },
  { key: "broken", label: "The link is broken" },
  { key: "other", label: "Something else" },
] as const;

export const projects = {
  list: (cat: Category | null, withTeam: boolean, lim = 60, olderThan: string | null = null) =>
    call<Project[]>("project_list", { cat, lim, older_than: olderThan }).then(async rows=>{
      if(!rows?.length)return [];
      if (!withTeam) return rows;
      const credits=await call<TeamCredits[]>("project_credits",{ids:rows.map(row=>row.id)});
      return rows.map(p=>({...p,credits:credits.find(c=>c.id===p.id)}));
    }),
  mine: () => call<MyProject[]>("project_team_mine").then((r) => r ?? []),
  submit: (p: ProjectInput) => callMade("project_team_submit", {
      item:{title:p.title,url:p.url,category:p.category,description:p.description||null,cover_url:p.coverUrl||null},
      makers:p.makers
    }),
  withdraw: (id: string) => call<void>("project_withdraw", { project: id }),
  credit: (id: string, accept: boolean) => call<void>("project_team_respond", { pid: id, decision: accept }),
  report: (id: string, why: string, more?: string) => call<"ok" | "duplicate" | "limit">("project_report", { project: id, why, more: more || null }),
};

export type SocialNotice = {
  id: string;
  kind:
    | "project_submitted" | "stream_submitted" | "friend_sent" | "friend_received" | "friend_accepted"
    | "sync_like" | "sync_reply" | "sync_comment" | "sync_repost" | "sync_quote" | "sync_mention"
    // a find of yours sent to Sync, your video looked at, a comment under your story, and Thanks earned (20261223210000)
    | "sync_find" | "sync_clip_up" | "sync_clip_refused" | "story_comment" | "points"
    | "project_approved"
    | "project_declined"
    | "project_removed"
    | "credit_request"
    | "credit_confirmed"
    | "credit_declined"
    | "stream_approved"
    | "stream_declined"
    | "stream_cancelled"
    | "stream_invite"
    | "invite_accepted"
    | "invite_declined";
  project_id: string | null;
  project_title: string | null;
  /** Stream notices (migration 20261216000000); absent before it has run. */
  stream_id?: string | null;
  stream_title?: string | null;
  actor_id: string | null;
  actor_name: string | null;
  actor_avatar: string | null;
  /** The post (sync_…), the story (story_comment), what was earned (points: { got, for, today } as JSON), or a moderator's words. */
  detail: string | null;
  read_at: string | null;
  created_at: string;
};

let missing = false;

// The bell asks bell_list and bell_unread, which know every kind of notice
// (20261223210000_social_round.sql). The two functions from before stay, for
// pages from before, and leave the newest kinds out: they answer here while
// the new ones are not there yet.
let older = false;
async function bell<T>(name: string, before: string, args: Record<string, unknown> = {}): Promise<T> {
  if (!older) {
    try {
      return await call<T>(name, args);
    } catch (e) {
      if (!(e instanceof NotSetUp)) throw e;
      older = true;
    }
  }
  return call<T>(before, args);
}

export const socialNotices = {
  /** Empty, not an error, before the migration has run. */
  list: (lim = 40) =>
    missing
      ? Promise.resolve([] as SocialNotice[])
      : bell<SocialNotice[]>("bell_list", "social_notifications_list", { lim })
          .then((r) => r ?? [])
          .catch((e) => {
            if (e instanceof NotSetUp) {
              missing = true;
              return [] as SocialNotice[];
            }
            throw e;
          }),
  unread: () =>
    missing
      ? Promise.resolve(0)
      : bell<number>("bell_unread", "social_unread_count").catch((e) => {
          if (e instanceof NotSetUp) {
            missing = true;
            return 0;
          }
          throw e;
        }),
  /** ids null: every one. */
  markRead: (ids: string[] | null) => (missing ? Promise.resolve() : call<void>("social_notifications_read", { ids })),
};

export type QueueProject = {
  credits?:TeamCredits;
  id: string;
  title: string;
  url: string;
  description: string | null;
  category: string;
  cover_url: string | null;
  submitter_id: string;
  submitter_name: string;
  developer_member_id: string | null;
  developer_member_name: string | null;
  developer_name: string | null;
  developer_url: string | null;
  status: string;
  report_count: number;
  reasons: string[];
  details: string[];
  created_at: string;
};

export const adminProjects = {
  decide: (id: string, decision: "approved" | "declined" | "removed" | "kept", why?: string) =>
    call<void>("admin_project_decide", { project: id, decision, why: why || null }),
};

/** The site's own name for a link: its host without www. */
export function hostOf(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return url;
  }
}
