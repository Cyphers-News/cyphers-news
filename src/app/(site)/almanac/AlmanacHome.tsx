"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState, type FormEvent } from "react";
import { RailArrows } from "@/components/legion/RailArrows";
import { useRail } from "@/components/legion/rail";
import { topicSlug } from "@/lib/almanac/href";
import rail from "@/components/community/chart.module.css";
import styles from "./almanac.module.css";

/** Type a number, land on its entry. Says so when the book has no entry for it. */
export function AlmanacSearch({ numbers, words }: { numbers: number[]; words: Record<number, string> }) {
  const router = useRouter();
  const [text, setText] = useState("");
  const set = useMemo(() => new Set(numbers), [numbers]);
  const n = /^\d+$/.test(text.trim()) ? Number(text.trim()) : null;
  const known = n !== null && set.has(n);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (known && n !== null) router.push(`/almanac/${n}` as never);
  };

  return (
    <form onSubmit={submit} role="search" aria-label="Find a number" className="flex flex-col gap-2">
      <label className={styles.search}>
        <span className="microcap whitespace-nowrap">Number</span>
        <input type="text" inputMode="numeric" pattern="[0-9]*" autoComplete="off" placeholder="144" value={text} onChange={(e) => setText(e.target.value)} aria-describedby="almanac-search-hint" />
        <button type="submit" className={styles.go} disabled={!known}>
          Open
        </button>
      </label>
      <div className={styles.under}>
        <p id="almanac-search-hint" className="m-0 text-tiny text-ink-3">
          {text.trim() === "" ? (
            "This copy has a sample of three numbers: 33, 67 and 100. Type one and press Open."
          ) : known && n !== null ? (
            <>
              <Link href={`/almanac/${n}` as never} className="text-primary">
                {n}
              </Link>{" "}
              · {words[n]}
            </>
          ) : (
            `No entry for ${text.trim()} in this edition.`
          )}
        </p>
        {/^\d{1,16}$/.test(text.trim()) && (
          <Link className="text-tiny text-primary hover:underline" href={`/diary?number=${text.trim()}` as never}>
            ＋ Log {text.trim()} in My numbers
          </Link>
        )}
      </div>
    </form>
  );
}

/**
 * The fifteen Key Decode topics, high on the page as one row that swipes
 * and slides: pick one, see the numbers with the most
 * decodes in it; pick it again to close.
 */
export function TopicBrowser({ topics, entries }: { topics: string[]; entries: { n: number; topics: Record<string, number> }[] }) {
  const [topic, setTopic] = useState<string | null>(null);
  const { attach, edges, slide, style } = useRail<HTMLDivElement>();
  const ranked = useMemo(() => {
    if (!topic) return [];
    return entries
      .map((e) => ({ n: e.n, count: e.topics[topic] ?? 0 }))
      .filter((e) => e.count > 0)
      .sort((a, b) => b.count - a.count || a.n - b.n)
      .slice(0, 36);
  }, [entries, topic]);

  return (
    <section aria-labelledby="almanac-topics" className="flex flex-col gap-2.5">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <h2 id="almanac-topics" className="microcap m-0 shrink-0">
          Browse by topic
        </h2>
        <div className={rail.railWrap}>
          <div ref={attach} style={style} className={`${rail.rail} ${rail.tabsRail}`} role="tablist" aria-label="Key Decode topics">
            {topics.map((t) => (
              <button key={t} type="button" role="tab" aria-selected={topic === t} className={`${styles.tab} ${topic === t ? styles.tabOn : ""}`} onClick={() => setTopic(topic === t ? null : t)}>
                {t}
              </button>
            ))}
          </div>
          <RailArrows edges={edges} slide={slide} label="topics" />
        </div>
      </div>
      {topic && (
        <div className="border border-line bg-panel rounded-tile p-[1em] flex flex-col gap-2.5">
          <p className="m-0 text-small text-ink-3">
            The numbers with the most <span className="text-ink-1">{topic}</span> Key Decodes. Each link lands on that topic.
          </p>
          <ul className={`${styles.chips}`}>
            {ranked.map((r) => (
              <li key={r.n}>
                <Link href={`/almanac/${r.n}#${topicSlug(topic)}` as never} className={`${styles.tab} ${styles.tabN}`} style={{ textTransform: "none" }}>
                  <span className="text-ink-1">{r.n}</span>
                  <span className={styles.tabN}>{r.count}</span>
                </Link>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}
