"use client";
import { useEffect, useImperativeHandle, useRef, useState, type ComponentProps, type ReactNode } from "react";
import Link from "next/link";
import { members } from "@/lib/community/api";
import { mentionQuery, tagsFor, type Mention, type Tag } from "@/lib/community/mentions";
import type { MemberCard } from "@/lib/community/types";
import { Avatar } from "@/components/ui";
import { piecesOf } from "@/lib/community/hashtags";
import s from "./chart.module.css";

export function useMentions(value: string, initial: Tag[] = []) {
  const [selected, select] = useState<Mention[]>(initial);
  return { tags: tagsFor(value.trim(), selected), selected, select };
}

type Props = Omit<ComponentProps<"textarea">, "value" | "onChange"> & {
  value: string;
  setValue: (value: string) => void;
  mentions?: ReturnType<typeof useMentions>;
};

export function MentionText({ value, setValue, mentions, ...props }: Props) {
  const inputRef = useRef<HTMLTextAreaElement | null>(null);
  useImperativeHandle(props.ref, () => inputRef.current!, []);
  const [range, setRange] = useState<ReturnType<typeof mentionQuery>>(null);
  const [matches, setMatches] = useState<MemberCard[]>([]);
  const [index, setIndex] = useState(0);
  const [message, setMessage] = useState("");
  const query = range?.query.trim();
  useEffect(() => {
    if (!query) return;
    let live = true;
    const timer = setTimeout(() => {
      members.search(query, 6).then((rows) => {
        if (!live) return;
        setMatches(rows ?? []);
        setMessage(rows?.length ? "" : "No matching members");
      }).catch(() => { if (live) setMessage("Member search unavailable"); });
    }, 180);
    return () => { live = false; clearTimeout(timer); };
  }, [query]);
  function update(el: HTMLTextAreaElement) {
    if (!mentions) return;
    const next = el.selectionStart === el.selectionEnd ? mentionQuery(el.value, el.selectionStart) : null;
    if (next && mentions.selected.some((m) => next.query.toLowerCase().startsWith(m.name.toLowerCase() + " "))) {
      setRange(null);
      return;
    }
    if (next?.query.trim() !== query) {
      setMatches([]);
      setIndex(0);
      setMessage(next?.query.trim() ? "Searching…" : "Type a member’s name");
    }
    setRange(next);
  }
  function choose(member: MemberCard) {
    const input = inputRef.current;
    if (!range || !mentions || !input) return;
    const name = member.display_name;
    const before = value.slice(0, range.start) + "@" + name;
    const after = value.slice(range.end);
    const prefix = before + (after && /^[\s.,!?]/.test(after) ? "" : " ");
    const next = prefix + after;
    const existing = mentions.selected.filter((m) => m.id !== member.id && m.name.toLowerCase() !== name.toLowerCase());
    if (existing.length >= 10) return setMessage("Choose up to 10 members.");
    if (input.maxLength > 0 && next.length > input.maxLength) return setMessage("That name exceeds the character limit.");
    mentions.select([...existing, { id: member.id, name }]);
    setValue(next);
    setRange(null);
    requestAnimationFrame(() => {
      input.focus();
      input.setSelectionRange(prefix.length, prefix.length);
      setRange(null);
    });
  }
  return (
    <div className="relative flex-1 min-w-0" onBlur={(e) => {
      if (!e.currentTarget.contains(e.relatedTarget)) setRange(null);
    }}>
      <textarea {...props} value={value}
        ref={inputRef}
        onChange={(e) => {
          const next = e.currentTarget.value;
          setValue(next);
          mentions?.select((list) => list.filter((m) => next.toLowerCase().includes("@" + m.name.toLowerCase())));
          update(e.currentTarget);
        }}
        onClick={(e) => update(e.currentTarget)}
        onKeyDown={(e) => {
          if (!range || e.nativeEvent.isComposing) return;
          if (e.key === "Escape") { e.preventDefault(); setRange(null); }
          else if (matches.length && ["ArrowDown", "ArrowUp"].includes(e.key)) {
            e.preventDefault();
            setIndex((index + (e.key === "ArrowDown" ? 1 : -1) + matches.length) % matches.length);
          } else if (matches[index] && e.key === "Enter" && !e.shiftKey) {
            e.preventDefault();
            choose(matches[index]);
          } else if (["ArrowLeft","ArrowRight","Home","End","Enter"].includes(e.key)) setRange(null);
        }}
      />
      {!!mentions?.tags.length && (
        <div className="flex flex-wrap items-center gap-2 text-small text-ink-2" role="status">
          Tagged
          {[...new Map(mentions.tags.map((tag) => [tag.id, tag])).values()].map((tag) => (
            <Link key={tag.id} href={`/members/${tag.id}` as never} target="_blank" rel="noopener"
              className="rounded-full border border-line-ctrl bg-well px-2 py-1 text-primary font-semibold">
              @{tag.name}
            </Link>
          ))}
        </div>
      )}
      {range && (
        <div className="absolute left-0 top-full z-30 w-full max-w-[380px] bg-menu-2 border border-line-ctrl rounded-tile p-1 shadow-xl">
          {message && <div role="status" className="p-2 text-small text-ink-2">{message}</div>}
          {matches.map((m, i) => (
            <button type="button" key={m.id}
              className={"flex w-full items-center gap-2 border-0 text-left p-2 cursor-pointer rounded-tile " +
                (i === index ? "bg-primary text-black" : "bg-transparent text-ink-1")}
              onMouseEnter={() => setIndex(i)}
              onPointerDown={(e) => e.preventDefault()}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => choose(m)}>
              {/* its own dark ground: the letter is light, and so is a lit row */}
              <span className="flex shrink-0 rounded-full bg-menu-2"><Avatar name={m.display_name} src={m.avatar} size={28} /></span>
              <span className="truncate">{m.display_name}{m.username && m.username !== m.display_name ? " · @" + m.username : ""}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

export function PostText({ body, mentions = [], plain }: { body: string; mentions?: Tag[]; plain?: (text: string) => ReactNode }) {
  const chars = Array.from(body);
  let cursor = 0;
  const output: ReactNode[] = [];
  function append(text: string) {
    if (plain) return output.push(<span key={output.length}>{plain(text)}</span>);
    for (const p of piecesOf(text)) output.push(typeof p === "string" ? p :
      <Link key={output.length} href={`/sync?tag=${p.tag}` as never} className={s.hashtag}>#{p.raw}</Link>);
  }
  for (const tag of mentions) {
    const end = tag.start + Array.from(tag.name).length + 1;
    if (tag.start < cursor || chars.slice(tag.start, end).join("") !== "@" + tag.name) continue;
    append(chars.slice(cursor, tag.start).join(""));
    output.push(<Link key={output.length} href={`/members/${tag.id}` as never} className={s.hashtag}>@{tag.name}</Link>);
    cursor = end;
  }
  append(chars.slice(cursor).join(""));
  return output;
}
