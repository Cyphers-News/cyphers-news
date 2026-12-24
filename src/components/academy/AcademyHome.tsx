"use client";

import Link from "next/link";
import { PageHead } from "@/components/community/ui";
import { miniBtn, primaryBtn } from "@/components/form-styles";
import { COURSES } from "@/lib/academy/courses";
import { academy, lessonKey, useProgress } from "@/lib/academy/progress";

/** A ring that fills as lessons are finished. */
function Ring({ part, light }: { part: number; light: string }) {
  const r = 22;
  const len = 2 * Math.PI * r;
  return (
    <svg width="56" height="56" viewBox="0 0 56 56" aria-hidden="true" className="shrink-0 -rotate-90">
      <circle cx="28" cy="28" r={r} fill="none" stroke="rgba(255,255,255,0.08)" strokeWidth="4" />
      {part > 0 && <circle cx="28" cy="28" r={r} fill="none" stroke={light} strokeWidth="4" strokeLinecap="round" strokeDasharray={`${len * part} ${len}`} style={{ filter: `drop-shadow(0 0 6px ${light})`, transition: "stroke-dasharray .5s" }} />}
    </svg>
  );
}

/**
 * The Academy's front page: six short courses, in order, each with how far
 * the reader has got and their best quiz score. Open to everyone; progress
 * stays in the reader's browser.
 */
export function AcademyHome() {
  const p = useProgress();
  const totalLessons = COURSES.reduce((s, c) => s + c.lessons.length, 0);
  const doneLessons = COURSES.reduce((s, c) => s + c.lessons.filter((l) => p.done[lessonKey(c.id, l.id)]).length, 0);
  const next = COURSES.find((c) => c.lessons.some((l) => !p.done[lessonKey(c.id, l.id)]) || !p.best[c.id]);
  return (
    <div className="flex flex-col gap-6 max-w-[1080px]">
      <PageHead kicker="Courses" title="Academy">
        <p className="m-0 text-small text-ink-3 max-w-[40em]">Learn to read the numbers for yourself: how the alphabets are counted, what the base cyphers do, what makes a number stand out, and how to decode a headline honestly. Short lessons with live examples and a quiz at the end of each course.</p>
      </PageHead>

      <section className="relative overflow-hidden surface-card p-5 flex flex-wrap items-center gap-5 shadow-[0_0_60px_-30px_rgba(162,255,87,0.5)]" aria-label="Your progress">
        <div aria-hidden="true" className="pointer-events-none absolute -top-20 -left-10 w-64 h-64 rounded-full bg-[radial-gradient(circle,rgba(162,255,87,0.14),transparent_65%)]" />
        <div className="flex items-baseline gap-2">
          <span className="font-display text-[54px] leading-none text-primary drop-shadow-[0_0_16px_rgba(162,255,87,0.4)]">{doneLessons}</span>
          <span className="text-small text-ink-3">of {totalLessons} lessons done</span>
        </div>
        <div className="flex-1 min-w-[200px] h-2 rounded-full bg-[rgba(255,255,255,0.07)] overflow-hidden">
          <div className="h-full rounded-full bg-[linear-gradient(90deg,#a2ff57,#3ae1da)] shadow-[0_0_12px_rgba(162,255,87,0.6)] transition-[width] duration-500" style={{ width: `${(doneLessons / totalLessons) * 100}%` }} />
        </div>
        {next ? (
          <Link href={`/academy/${next.id}` as never} className={`${primaryBtn} no-underline`} style={{ color: "var(--color-on-primary)" }}>
            {doneLessons ? "Carry on" : "Start the first course"} →
          </Link>
        ) : (
          <span className="text-small text-primary">Every course done. Well read.</span>
        )}
      </section>

      <ol className="m-0 p-0 list-none grid gap-4 desk:grid-cols-2">
        {COURSES.map((c) => {
          const done = c.lessons.filter((l) => p.done[lessonKey(c.id, l.id)]).length;
          const best = p.best[c.id];
          const minutes = c.lessons.reduce((s, l) => s + l.minutes, 0);
          return (
            <li key={c.id}>
              <Link
                href={`/academy/${c.id}` as never}
                className="group relative flex gap-4 h-full surface-card p-5 no-underline text-ink-1 overflow-hidden transition-[transform,border-color,box-shadow] duration-300 hover:-translate-y-1 hover:border-line-lime"
                style={{ boxShadow: `0 24px 50px -34px ${c.light}` }}
              >
                <span aria-hidden="true" className="pointer-events-none absolute -right-6 -bottom-10 font-display text-[150px] leading-none opacity-[0.06] group-hover:opacity-[0.12] transition-opacity" style={{ color: c.light }}>
                  {c.no}
                </span>
                <div className="relative grid place-items-center">
                  <Ring part={done / c.lessons.length} light={c.light} />
                  <span className="absolute font-display text-[22px] leading-none" style={{ color: c.light }}>
                    {c.no}
                  </span>
                </div>
                <div className="relative flex flex-col gap-1.5 min-w-0">
                  <span className="text-tiny uppercase tracking-[0.14em] text-ink-4">{c.kicker}</span>
                  <span className="font-display text-[28px] leading-[1.05] tracking-[0.02em] group-hover:text-primary transition-colors">{c.title}</span>
                  <span className="text-small text-ink-3 leading-[1.45]">{c.blurb}</span>
                  <span className="mt-1 flex flex-wrap gap-x-3 gap-y-1 text-tiny text-ink-4">
                    <span>
                      {c.lessons.length} lessons · {minutes} min
                    </span>
                    <span>{done === c.lessons.length ? "Lessons done" : done ? `${done} of ${c.lessons.length} done` : "Not started"}</span>
                    {best && (
                      <span className="text-primary">
                        Quiz best {best.score}/{best.total}
                      </span>
                    )}
                  </span>
                </div>
              </Link>
            </li>
          );
        })}
      </ol>

      <p className="m-0 flex flex-wrap items-center gap-3 text-tiny text-ink-4">
        Your progress is kept in this browser only.
        {doneLessons > 0 && (
          <button type="button" className={miniBtn} onClick={academy.reset}>
            Start over
          </button>
        )}
      </p>
    </div>
  );
}
