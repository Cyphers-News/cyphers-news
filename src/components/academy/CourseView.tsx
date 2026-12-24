"use client";

import Link from "next/link";
import { useState } from "react";
import { inputClass, miniBtn, secondaryBtn } from "@/components/form-styles";
import { CLAIM_LABEL, COURSES, courseById, type Block, type Claim, type Course, type Lesson } from "@/lib/academy/courses";
import { academy, lessonKey, useProgress } from "@/lib/academy/progress";
import { CYPHER_BY_NAME } from "@/lib/cyphers/engine";
import { dateSums, longDate, parseIso } from "@/lib/dates/numerology";
import { numberFacts } from "@/lib/numerology/facts";

const CLAIM_LIGHT: Record<Claim, string> = {
  history: "#8fc8ff",
  tradition: "#5dffb4",
  maths: "#a2ff57",
  modern: "#3ae1da",
};

const QUIZ = "quiz";

/**
 * One course: its lessons down the side, the open lesson in the middle, and
 * the quiz at the end. Every worked number is computed by the site's own
 * cypher engine as the page renders, so the lessons cannot drift from the
 * calculator.
 */
export function CourseView({ id }: { id: string }) {
  const course = courseById(id)!;
  const p = useProgress();
  const [pick, setPick] = useState<string | null>(null);
  const firstOpen = course.lessons.find((l) => !p.done[lessonKey(course.id, l.id)])?.id ?? QUIZ;
  const at = pick ?? firstOpen;
  const lessonIdx = course.lessons.findIndex((l) => l.id === at);
  const lesson = lessonIdx >= 0 ? course.lessons[lessonIdx] : null;
  const next = COURSES.find((c) => c.no === course.no + 1) ?? null;

  const go = (to: string) => {
    setPick(to);
    document.getElementById("lesson-top")?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  return (
    <div className="flex flex-col gap-5 max-w-[1080px]">
      <header className="relative overflow-hidden surface-card p-5 desk:p-6 flex flex-col gap-2" style={{ boxShadow: `0 30px 70px -44px ${course.light}` }}>
        <span aria-hidden="true" className="pointer-events-none absolute right-2 -top-8 font-display text-[200px] leading-none opacity-[0.07]" style={{ color: course.light }}>
          {course.no}
        </span>
        <Link href="/academy" className="relative self-start text-small text-ink-3 no-underline hover:text-primary">
          ← Academy
        </Link>
        <span className="relative eyebrow flex items-center gap-[0.7em]">
          <span aria-hidden="true" style={{ color: course.light }}>
            ◆
          </span>
          Course {course.no} · {course.kicker}
        </span>
        <h1 className="relative m-0 font-display text-[44px] desk:text-[56px] leading-[0.95] tracking-[0.02em] text-ink-1">{course.title}</h1>
        <p className="relative m-0 text-small text-ink-3 max-w-[40em]">{course.blurb}</p>
      </header>

      <div className="grid gap-5 desk:grid-cols-[250px_minmax(0,1fr)] items-start">
        <nav aria-label="Lessons" className="surface-card p-2 desk:sticky desk:top-[84px]">
          <ol className="m-0 p-0 list-none flex flex-col gap-0.5">
            {course.lessons.map((l, i) => {
              const done = !!p.done[lessonKey(course.id, l.id)];
              const on = l.id === at;
              return (
                <li key={l.id}>
                  <button
                    type="button"
                    onClick={() => go(l.id)}
                    aria-current={on ? "step" : undefined}
                    className={`w-full flex items-center gap-3 rounded-[10px] px-3 py-2.5 border-0 text-left cursor-pointer ${on ? "bg-raised text-ink-1" : "bg-transparent text-ink-2 hover:bg-raised"}`}
                  >
                    <span
                      aria-hidden="true"
                      className="shrink-0 grid place-items-center w-6 h-6 rounded-full text-tiny font-mono border"
                      style={done ? { background: course.light, borderColor: course.light, color: "#06130a" } : { borderColor: on ? course.light : "rgba(255,255,255,0.18)", color: on ? course.light : undefined }}
                    >
                      {done ? "✓" : i + 1}
                    </span>
                    <span className="flex-1 min-w-0 text-small leading-tight">{l.title}</span>
                    <span className="text-tiny text-ink-4">{l.minutes}m</span>
                    <span className="sr-only">{done ? "(done)" : ""}</span>
                  </button>
                </li>
              );
            })}
            <li>
              <button
                type="button"
                onClick={() => go(QUIZ)}
                aria-current={at === QUIZ ? "step" : undefined}
                className={`w-full flex items-center gap-3 rounded-[10px] px-3 py-2.5 border-0 text-left cursor-pointer ${at === QUIZ ? "bg-raised text-ink-1" : "bg-transparent text-ink-2 hover:bg-raised"}`}
              >
                <span aria-hidden="true" className="shrink-0 grid place-items-center w-6 h-6 rounded-full text-tiny border" style={{ borderColor: at === QUIZ ? course.light : "rgba(255,255,255,0.18)", color: course.light }}>
                  ?
                </span>
                <span className="flex-1 text-small">Quiz</span>
                {p.best[course.id] && (
                  <span className="text-tiny" style={{ color: course.light }}>
                    {p.best[course.id].score}/{p.best[course.id].total}
                  </span>
                )}
              </button>
            </li>
          </ol>
        </nav>

        <div id="lesson-top" className="min-w-0 scroll-mt-[84px]">
          {lesson ? (
            <LessonBody
              key={lesson.id}
              course={course}
              lesson={lesson}
              index={lessonIdx}
              done={!!p.done[lessonKey(course.id, lesson.id)]}
              onNext={() => {
                academy.finish(course.id, lesson.id);
                go(course.lessons[lessonIdx + 1]?.id ?? QUIZ);
              }}
            />
          ) : (
            <Quiz key={course.id} course={course} next={next} />
          )}
        </div>
      </div>
    </div>
  );
}

function LessonBody({ course, lesson, index, done, onNext }: { course: Course; lesson: Lesson; index: number; done: boolean; onNext: () => void }) {
  const last = index === course.lessons.length - 1;
  return (
    <article className="surface-card p-5 desk:p-7 flex flex-col gap-4" aria-labelledby={`l-${lesson.id}`}>
      <span className="text-tiny uppercase tracking-[0.14em] text-ink-4">
        Lesson {index + 1} of {course.lessons.length} · {lesson.minutes} min
      </span>
      <h2 id={`l-${lesson.id}`} className="m-0 font-display text-[34px] leading-none tracking-[0.02em] text-ink-1">
        {lesson.title}
      </h2>
      {lesson.blocks.map((b, i) => (
        <BlockView key={i} b={b} light={course.light} />
      ))}
      <div className="mt-2 pt-4 border-t border-line-soft flex flex-wrap items-center gap-3">
        <button type="button" onClick={onNext} className="rounded-full font-semibold px-5 py-2.5 border-0 cursor-pointer text-[#06130a] hover:shadow-[0_0_24px_rgba(162,255,87,0.45)]" style={{ background: course.light }}>
          {done ? (last ? "On to the quiz" : "Next lesson") : last ? "Done · take the quiz" : "Done · next lesson"} →
        </button>
        {done && <span className="text-tiny text-ink-4">You finished this one.</span>}
      </div>
    </article>
  );
}

function BlockView({ b, light }: { b: Block; light: string }) {
  switch (b.t) {
    case "p":
      return <p className="m-0 text-ink-2 leading-[1.65] max-w-[44em]">{b.text}</p>;
    case "list":
      return (
        <ul className="m-0 pl-0 list-none flex flex-col gap-2 max-w-[44em]">
          {b.items.map((it) => (
            <li key={it} className="flex gap-3 text-ink-2 leading-[1.55]">
              <span aria-hidden="true" className="mt-[0.45em] w-1.5 h-1.5 rounded-full shrink-0" style={{ background: light, boxShadow: `0 0 8px ${light}` }} />
              {it}
            </li>
          ))}
        </ul>
      );
    case "claim":
      return (
        <aside className="rounded-[14px] border p-4 flex flex-col gap-1.5 max-w-[46em]" style={{ borderColor: `${CLAIM_LIGHT[b.kind]}44`, background: `${CLAIM_LIGHT[b.kind]}0d` }}>
          <span className="text-tiny uppercase tracking-[0.14em] font-semibold" style={{ color: CLAIM_LIGHT[b.kind] }}>
            {CLAIM_LABEL[b.kind]}
          </span>
          <p className="m-0 text-small text-ink-2 leading-[1.6]">{b.text}</p>
        </aside>
      );
    case "try":
      return <TryIt phrase={b.phrase} names={b.cyphers} prompt={b.prompt} />;
    case "letters":
      return <Letters name={b.cypher} light={light} />;
    case "number":
      return <NumberCard n={b.n} />;
    case "date":
      return <DateCard iso={b.iso} />;
    case "go":
      return (
        <Link href={b.href as never} className={`${secondaryBtn} self-start no-underline`}>
          {b.text} →
        </Link>
      );
  }
}

/** A phrase box: type, and each cypher's sum is worked out letter by letter. */
function TryIt({ phrase, names, prompt }: { phrase: string; names: string[]; prompt?: string }) {
  const [text, setText] = useState(phrase);
  const cyphers = names.map((n) => CYPHER_BY_NAME.get(n)).filter((c) => !!c);
  return (
    <section className="rounded-[14px] border border-line-ctrl bg-[rgba(255,255,255,0.02)] p-4 flex flex-col gap-3" aria-label="Try it">
      <label className="flex flex-col gap-1.5">
        <span className="text-tiny uppercase tracking-[0.14em] text-ink-4">Try it{prompt ? ` · ${prompt}` : ""}</span>
        <input className={inputClass} value={text} onChange={(e) => setText(e.target.value)} maxLength={80} />
      </label>
      {cyphers.map((c) => {
        const bd = c.breakdown(text);
        return (
          <div key={c.name} className="flex flex-col gap-1.5">
            <div className="flex items-baseline justify-between gap-3">
              <span className="text-small text-ink-3">{c.name}</span>
              <span className="font-display text-[30px] leading-none" style={{ color: c.colour, textShadow: `0 0 14px ${c.colour}66` }}>
                {bd.total}
              </span>
            </div>
            <div className="flex flex-wrap gap-1" aria-hidden="true">
              {bd.words.flatMap((w, wi) => [
                ...(wi ? [<span key={`s${wi}`} className="w-2" />] : []),
                ...w.glyphs.map((g, gi) => (
                  <span key={`${wi}-${gi}`} className="flex flex-col items-center min-w-[22px] rounded-[6px] bg-raised px-1 py-0.5">
                    <span className="text-tiny text-ink-2 uppercase">{g.ch}</span>
                    <span className="font-mono text-[11px]" style={{ color: g.value === null ? undefined : c.colour }}>
                      {g.value ?? "·"}
                    </span>
                  </span>
                )),
              ])}
            </div>
          </div>
        );
      })}
    </section>
  );
}

function Letters({ name, light }: { name: string; light: string }) {
  const c = CYPHER_BY_NAME.get(name);
  if (!c) return null;
  const chars = [...(name === "Alphanumeric Qabbala" ? "0123456789" : ""), ..."ABCDEFGHIJKLMNOPQRSTUVWXYZ"];
  return (
    <figure className="m-0 flex flex-col gap-2">
      <div className="grid grid-cols-[repeat(auto-fill,minmax(40px,1fr))] gap-1.5" role="table" aria-label={`${name} values`}>
        {chars.map((ch) => (
          <div key={ch} role="row" className="flex flex-col items-center rounded-[8px] border border-line-ctrl bg-raised py-1.5">
            <span role="cell" className="text-small text-ink-1">
              {ch}
            </span>
            <span role="cell" className="font-mono text-tiny" style={{ color: light }}>
              {c.value(ch, "full")}
            </span>
          </div>
        ))}
      </div>
      <figcaption className="text-tiny text-ink-4">{name}, letter by letter</figcaption>
    </figure>
  );
}

function NumberCard({ n }: { n: number }) {
  const facts = numberFacts(n);
  return (
    <div className="flex flex-wrap items-center gap-4 rounded-[14px] border border-line-ctrl p-4">
      <span className="font-display text-[48px] leading-none text-primary drop-shadow-[0_0_14px_rgba(162,255,87,0.4)]">{n}</span>
      <div className="flex flex-wrap gap-1.5">
        {facts.map((f) => (
          <span key={f.text} className="rounded-full border px-2.5 py-0.5 text-tiny" style={f.kind === "maths" ? { borderColor: "#a2ff5744", color: "#d7ffb8" } : { borderColor: "#3ae1da55", color: "#9ff3ef" }}>
            {f.text}
          </span>
        ))}
      </div>
    </div>
  );
}

function DateCard({ iso }: { iso: string }) {
  const d = parseIso(iso);
  if (!d) return null;
  return (
    <div className="rounded-[14px] border border-line-ctrl p-4 flex flex-col gap-2">
      <span className="text-small text-ink-1">{longDate(d)}</span>
      <ul className="m-0 p-0 list-none grid gap-x-6 gap-y-1.5 desk:grid-cols-2">
        {dateSums(d).map((s) => (
          <li key={s.key} className="flex items-baseline justify-between gap-3 text-small">
            <span className="text-ink-3">
              {s.label} <span className="font-mono text-tiny text-ink-4">{s.terms}</span>
            </span>
            <span className="font-mono text-primary">{s.total}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

function Quiz({ course, next }: { course: Course; next: Course | null }) {
  const [answers, setAnswers] = useState<(number | null)[]>(() => course.quiz.map(() => null));
  const [checked, setChecked] = useState(false);
  const score = answers.filter((a, i) => a === course.quiz[i].answer).length;
  const all = answers.every((a) => a !== null);
  return (
    <section className="surface-card p-5 desk:p-7 flex flex-col gap-5" aria-labelledby="quiz-h">
      <div className="flex flex-col gap-1">
        <span className="text-tiny uppercase tracking-[0.14em] text-ink-4">{course.quiz.length} questions</span>
        <h2 id="quiz-h" className="m-0 font-display text-[34px] leading-none tracking-[0.02em] text-ink-1">
          Quiz
        </h2>
      </div>
      <ol className="m-0 p-0 list-none flex flex-col gap-5">
        {course.quiz.map((q, qi) => (
          <li key={q.q} className="flex flex-col gap-2">
            <p className="m-0 text-ink-1">
              <span className="font-mono text-ink-4 mr-2">{qi + 1}.</span>
              {q.q}
            </p>
            <div className="grid gap-1.5 desk:grid-cols-2" role="radiogroup" aria-label={q.q}>
              {q.options.map((o, oi) => {
                const picked = answers[qi] === oi;
                const right = checked && oi === q.answer;
                const wrong = checked && picked && oi !== q.answer;
                return (
                  <button
                    key={o}
                    type="button"
                    role="radio"
                    aria-checked={picked}
                    disabled={checked}
                    onClick={() => setAnswers((a) => a.map((x, i) => (i === qi ? oi : x)))}
                    className="text-left rounded-[10px] border px-3 py-2 text-small cursor-pointer disabled:cursor-default bg-transparent text-ink-2"
                    style={{
                      borderColor: right ? course.light : wrong ? "#ff5a6e" : picked ? "rgba(255,255,255,0.55)" : "rgba(255,255,255,0.12)",
                      background: right ? `${course.light}1a` : wrong ? "#ff5a6e14" : picked ? "rgba(255,255,255,0.05)" : undefined,
                      color: right || picked ? "var(--color-ink-1, #fff)" : undefined,
                    }}
                  >
                    {o}
                    {right && <span className="sr-only"> (right answer)</span>}
                    {wrong && <span className="sr-only"> (your answer, wrong)</span>}
                  </button>
                );
              })}
            </div>
            {checked && <p className={`m-0 text-tiny ${answers[qi] === q.answer ? "text-primary" : "text-ink-3"}`}>{q.why}</p>}
          </li>
        ))}
      </ol>
      <div className="pt-4 border-t border-line-soft flex flex-wrap items-center gap-3" role="status">
        {checked ? (
          <>
            <span className="font-display text-[40px] leading-none" style={{ color: course.light }}>
              {score}/{course.quiz.length}
            </span>
            <span className="text-small text-ink-3">{score === course.quiz.length ? "Every one right." : score >= course.quiz.length / 2 ? "Nearly there." : "Have another read and try again."}</span>
            <button
              type="button"
              className={miniBtn}
              onClick={() => {
                setAnswers(course.quiz.map(() => null));
                setChecked(false);
              }}
            >
              Try again
            </button>
            {next ? (
              <Link href={`/academy/${next.id}` as never} className={`${secondaryBtn} no-underline`}>
                Next: {next.title} →
              </Link>
            ) : (
              <Link href="/academy" className={`${secondaryBtn} no-underline`}>
                Back to the Academy
              </Link>
            )}
          </>
        ) : (
          <button
            type="button"
            disabled={!all}
            onClick={() => {
              setChecked(true);
              academy.score(course.id, score, course.quiz.length);
            }}
            className="rounded-full font-semibold px-5 py-2.5 border-0 cursor-pointer disabled:opacity-40 disabled:cursor-default text-[#06130a]"
            style={{ background: course.light }}
          >
            Check my answers
          </button>
        )}
      </div>
    </section>
  );
}
