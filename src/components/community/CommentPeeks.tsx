import { Icon } from "@/components/sync/SocialIcon";
import { Avatar } from "@/components/ui";
import { splitGif } from "@/lib/community/gifs";
import type { Peek } from "@/lib/community/posts";
import { GifThumb } from "./GifPick";
import { When } from "./ui";

/** What the bar says. The one or two that are all there is are on show already, so there it is about what can be done with them. */
function barSays(seen: number, total: number, opening: boolean) {
  if (opening) return "Opening…";
  if (total <= seen) return "Reply or react";
  if (total < 3) return total === 1 ? "See the comment" : "See both comments";
  return (
    <span>
      See all <span className="num">{total}</span> comments
    </span>
  );
}

/**
 * The newest comments under a post, seen without a press. The bar at the
 * foot is the button, and a press anywhere on the block is a press on it:
 * all the comments open in its place (PostFeedback.tsx). A post whose
 * comments could not be read ahead has the bar alone.
 */
export function CommentPeeks({ rows, total, opening, onOpen }: { rows: Peek[]; total: number; opening: boolean; onOpen: () => void }) {
  return (
    <div className="relative rounded-tile border border-line-ctrl bg-well overflow-hidden hover:border-line-lime-strong hover:bg-raised">
      {rows.length > 0 && (
        <ul className="m-0 px-3 pt-3 pb-2.5 list-none flex flex-col gap-3">
          {rows.map((r) => ({ ...r, ...splitGif(r.body) })).map((r) => (
            <li key={r.id} className="flex items-start gap-2.5">
              <Avatar src={r.avatar} name={r.name} size={28} />
              <div className="flex-1 min-w-0">
                <p className="m-0 flex items-baseline gap-2 leading-[1.35]">
                  <b className="truncate text-small font-semibold text-ink-1">{r.name}</b>
                  <When iso={r.created_at} />
                  {r.photo_url && <span className="text-tiny text-ink-3">Photo</span>}
                </p>
                {r.words && <p className="m-0 mt-[2px] text-small text-ink-2 leading-[1.45] line-clamp-2 break-words">{r.words}</p>}
                {r.gif && <GifThumb gif={r.gif} className="block mt-1.5 w-[128px] h-auto rounded-ctrl border border-line-ctrl" />}
              </div>
              {r.photo_url && (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={r.photo_url}
                  alt=""
                  loading="lazy"
                  // one that is gone leaves its place empty; opened, the comment says so
                  onError={(e) => (e.currentTarget.style.visibility = "hidden")}
                  className="shrink-0 w-11 h-11 rounded-ctrl object-cover border border-line-ctrl"
                />
              )}
            </li>
          ))}
        </ul>
      )}
      <button
        type="button"
        aria-expanded={false}
        aria-busy={opening}
        onClick={onOpen}
        className={`w-full min-h-11 flex items-center justify-center gap-2 border-0 bg-lime-soft text-small font-semibold text-primary cursor-pointer after:absolute after:inset-0 after:content-[''] ${rows.length ? "border-t border-line-lime" : ""}`}
      >
        {barSays(rows.length, total, opening)}
        <Icon name="down" size={16} />
      </button>
    </div>
  );
}
