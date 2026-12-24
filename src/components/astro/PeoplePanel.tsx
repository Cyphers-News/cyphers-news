"use client";

import { Confirm } from "@/components/community/ui";
import { PEOPLE_MAX, birthComplete, people, setViewing, useBirth, usePeople, useViewing, type Birth } from "./birth-store";
import { useMyAvatar } from "./my-avatar";

/** A person's round badge: the member's own picture for "you", else their initials. */
export function PersonBadge({ name, src, on, size = 32 }: { name: string; src?: string | null; on: boolean; size?: number }) {
  const style = { width: size, height: size };
  if (src) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={src} alt="" style={style} className={`shrink-0 rounded-full object-cover ${on ? "ring-2 ring-primary" : "ring-1 ring-[rgba(255,255,255,0.18)]"}`} />;
  }
  return (
    <span aria-hidden="true" style={{ ...style, fontSize: Math.round(size * 0.34) }} className={`grid place-items-center shrink-0 rounded-full font-semibold ${on ? "bg-primary text-[#06100a]" : "bg-well text-ink-2 border border-line-ctrl"}`}>
      {initials(name)}
    </span>
  );
}

/** Initials for the round badge: two letters of the name, or a dot. */
function initials(name: string): string {
  const w = name.trim().split(/\s+/).filter(Boolean);
  if (!w.length) return "·";
  return (w.length > 1 ? w[0][0] + w[w.length - 1][0] : w[0].slice(0, 2)).toUpperCase();
}

function sub(b: Birth): string {
  if (!birthComplete(b)) return "Add a birth date";
  const d = new Date(`${b.date}T12:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
  return b.place.trim() ? `${d} · ${b.place.trim()}` : d;
}

/**
 * The people whose charts the member keeps: themselves first, then anyone
 * they add. Pick one and every astrology view shows that chart; their name
 * and birth details are edited in the form beside it. A side column on a
 * wide screen, a row that slides on a phone. Kept in this browser only.
 */
export function PeoplePanel({ variant = "column" }: { variant?: "column" | "rail" }) {
  const me = useBirth();
  const pic = useMyAvatar();
  const list = usePeople();
  const viewing = useViewing();
  const full = list.length >= PEOPLE_MAX;

  const add = () => {
    const id = people.add("");
    if (id) setViewing(id);
  };

  if (variant === "rail") {
    // the slim version for the chart's header: one sliding row of pills; "You" has no badge,
    // since the member's own picture already heads the chart
    const pill = (key: string, on: boolean, name: string, b: Birth, src: string | null, pick: () => void, remove?: () => void) => (
      <li key={key} className="flex-none">
        <div className={`flex items-center rounded-full border pr-1 ${on ? "border-primary bg-[rgba(162,255,87,0.1)] shadow-[0_0_18px_-6px_rgba(162,255,87,0.8)]" : "border-[rgba(255,255,255,0.12)] bg-[rgba(5,8,7,0.5)] hover:border-line-lime"}`}>
          <button type="button" onClick={pick} aria-pressed={on} title={birthComplete(b) ? sub(b) : "Add a birth date"} className={`flex items-center gap-2 bg-transparent border-0 py-1 pr-2 cursor-pointer text-inherit ${key === "self" ? "h-[34px] pl-3" : "pl-1"}`}>
            {key !== "self" && <PersonBadge name={b.name.trim() || name} src={src} on={on} size={26} />}
            <span className={`text-tiny whitespace-nowrap ${on ? "text-ink-1 font-semibold" : "text-ink-2"}`}>{name}</span>
          </button>
          {remove && (
            <Confirm
              label="✕"
              confirm="Delete?"
              title={`Remove ${name} from your people`}
              onConfirm={remove}
              className="shrink-0 h-6 min-w-6 px-1.5 rounded-full border border-transparent bg-transparent text-[11px] leading-none text-ink-4 cursor-pointer hover:border-danger-text hover:text-danger-text whitespace-nowrap"
            />
          )}
        </div>
      </li>
    );
    return (
      <ul aria-label="People" className="m-0 p-0 list-none flex items-center gap-1.5 overflow-x-auto [scrollbar-width:none] min-w-0">
        {pill("self", viewing === null, "You", me, null, () => setViewing(null))}
        {list.map((p) => pill(p.id, viewing === p.id, p.birth.name.trim() || "Unnamed", p.birth, null, () => setViewing(p.id), () => people.remove(p.id)))}
        <li className="flex-none">
          <button
            type="button"
            onClick={add}
            disabled={full}
            title={full ? `${PEOPLE_MAX} people is the most this keeps` : "Add someone, then fill in their name and birth details"}
            className="h-[34px] rounded-full border border-dashed border-line-ctrl bg-transparent px-3.5 text-tiny text-ink-2 cursor-pointer hover:border-primary hover:text-ink-1 disabled:opacity-50 disabled:cursor-default whitespace-nowrap"
          >
            + Add someone
          </button>
        </li>
      </ul>
    );
  }

  const row = (key: string, on: boolean, name: string, b: Birth, pick: () => void, remove?: () => void) => (
    // the badge reads the person's own name, never the "(you)" added to the label
    <li key={key} className="flex-none desk:flex-auto">
      <div className={`flex items-center gap-1 rounded-[14px] border ${on ? "border-primary bg-[rgba(162,255,87,0.08)]" : "border-line-ctrl bg-transparent hover:border-line-lime"}`}>
        <button type="button" onClick={pick} aria-pressed={on} className="flex-1 min-w-0 flex items-center gap-2.5 bg-transparent border-0 py-2 pl-2 pr-1 text-left cursor-pointer text-inherit">
          <PersonBadge name={b.name.trim() || name} src={key === "self" ? pic : null} on={on} />
          <span className="min-w-0 flex flex-col">
            <span className="text-small text-ink-1 truncate max-w-[9.5em] desk:max-w-none">{name}</span>
            <span className="text-micro text-ink-4 truncate max-w-[11em] desk:max-w-none">{sub(b)}</span>
          </span>
        </button>
        {remove && (
          <Confirm
            label="✕"
            confirm="Delete?"
            title={`Remove ${name} from your people`}
            onConfirm={remove}
            className="shrink-0 mr-1.5 h-7 min-w-7 px-2 rounded-full border border-transparent bg-transparent text-[12px] leading-none text-ink-4 cursor-pointer hover:border-danger-text hover:text-danger-text whitespace-nowrap"
          />
        )}
      </div>
    </li>
  );

  return (
    <aside aria-label="People" className="flex flex-col gap-2 min-w-0">
      <span className="microcap">People</span>
      <ul className="m-0 p-0 list-none flex desk:flex-col gap-1.5 overflow-x-auto desk:overflow-visible pb-1 desk:pb-0">
        {row("self", viewing === null, me.name.trim() ? `${me.name.trim()} (you)` : "You", me, () => setViewing(null))}
        {list.map((p) =>
          row(
            p.id,
            viewing === p.id,
            p.birth.name.trim() || "Unnamed",
            p.birth,
            () => setViewing(p.id),
            () => people.remove(p.id),
          ),
        )}
        <li className="flex-none desk:flex-auto">
          <button
            type="button"
            onClick={add}
            disabled={full}
            title={full ? `${PEOPLE_MAX} people is the most this keeps` : "Add someone, then fill in their name and birth details"}
            className="w-full h-full min-h-[50px] rounded-[14px] border border-dashed border-line-ctrl bg-transparent px-3 text-small text-ink-2 cursor-pointer hover:border-primary hover:text-ink-1 disabled:opacity-50 disabled:cursor-default whitespace-nowrap"
          >
            + Add someone
          </button>
        </li>
      </ul>
    </aside>
  );
}
