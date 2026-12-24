"use client";

import { useState } from "react";
import { miniBtn } from "@/components/form-styles";
import { StoryComposer } from "@/components/social/StoryComposer";
import { StoryViewer } from "@/components/social/StoryViewer";
import type { Story, StoryGroup } from "@/lib/social/stories";

/* sample stories for review: nothing here reaches the database unless Delete, Report or Share is pressed */
const AT = "2026-12-16T09:00:00.000Z";
const UNTIL = "2026-12-17T09:00:00.000Z";
const story = (id: string, o: Partial<Story>): Story => ({
  id: `sample-${id}`,
  user_id: "00000000-0000-0000-0000-000000000000",
  author_name: "Sample",
  author_avatar: null,
  friend: false,
  mine: false,
  body: null,
  photo_url: null,
  bg: "night",
  audience: "members",
  created_at: AT,
  expires_at: UNTIL,
  held: false,
  ...o,
});
const GROUPS: StoryGroup[] = [
  {
    userId: "00000000-0000-0000-0000-000000000001",
    name: "Your story",
    avatar: null,
    friend: false,
    mine: true,
    stories: [story("a", { mine: true, body: "Decoded today's headline: 33 in Ordinal, 66 in Reverse.", bg: "ice" })],
  },
  {
    userId: "00000000-0000-0000-0000-000000000002",
    name: "Paper Owl",
    avatar: null,
    friend: true,
    mine: false,
    stories: [
      story("b", { photo_url: "/tarot/c1-03ea3462.jpg", body: "Pulled this one this morning", audience: "friends" }),
      story("c", { body: "Who's on the stream tonight?", bg: "rose" }),
    ],
  },
  {
    userId: "00000000-0000-0000-0000-000000000003",
    name: "Quiet Comet",
    avatar: null,
    friend: false,
    mine: false,
    stories: [story("d", { body: "Gold hour.", bg: "gold" }), story("e", { body: "Sea and silver next.", bg: "sea" }), story("f", { body: "Silver.", bg: "silver" })],
  },
];

/** Stories, drawn by the real viewer and composer over sample data. */
export function StoriesSample() {
  const [viewing, setViewing] = useState<number | null>(null);
  const [composing, setComposing] = useState(false);
  return (
    <div className="flex flex-wrap gap-2">
      {GROUPS.map((g, i) => (
        <button key={g.userId} type="button" className={miniBtn} onClick={() => setViewing(i)}>
          Play {g.name}
        </button>
      ))}
      <button type="button" className={miniBtn} onClick={() => setComposing(true)}>
        Open the composer
      </button>
      {viewing !== null && <StoryViewer groups={GROUPS} start={viewing} onClose={() => setViewing(null)} onChanged={() => undefined} />}
      {composing && <StoryComposer onClose={() => setComposing(false)} onPosted={() => setComposing(false)} />}
    </div>
  );
}
