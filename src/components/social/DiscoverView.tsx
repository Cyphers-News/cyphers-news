"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { CATEGORIES, NotSetUp, projects, type Category, type Project } from "@/lib/social/api";
import { useSearchParams } from "next/navigation";
import d from "./discover.module.css";
import { successClass } from "@/components/form-styles";

import { ProjectCard } from "./ProjectCard";
import { SubmitSheet } from "./SubmitSheet";
import { YourProjects } from "./YourProjects";
import s from "./social.module.css";

type Load =
  { state: "loading" } | { state: "ready"; items: Project[] } | { state: "off" } | { state: "error"; message: string };

export function DiscoverView({ userId }: { userId: string | null }) {
  const [cat, setCat] = useState<Category | null>(null);
  // what came back, and for which category: another category shows as loading until its answer lands
  const [result, setResult] = useState<{ cat: Category | null; load: Load } | null>(null);
  const load: Load = result && result.cat === cat ? result.load : { state: "loading" };
  const maker = useSearchParams().get("maker");
  const [adding, setSheet] = useState(!!maker);
  const [refresh, reload] = useState(0);
  const [query, setQuery] = useState("");
  const [sent, setSent] = useState(false);
  const [version, setVersion] = useState(0);

  useEffect(() => {
    let alive = true;
    projects
      .list(cat, !!userId)
      .then((items) => alive && setResult({ cat, load: { state: "ready", items } }))
      .catch(
        (e) =>
          alive &&
          setResult({
            cat,
            load: e instanceof NotSetUp ? { state: "off" } : { state: "error", message: (e as Error).message },
          }),
      );
    return () => {
      alive = false;
    };
  }, [cat, refresh, userId]);

  const catName = cat ? CATEGORIES.find((c) => c.slug === cat)?.label : null;
  const items = load.state === "ready" ? load.items : [];

  const filtered = items.filter((p) =>
    [p.title, p.description, p.developer_name, p.submitter_name, p.url, ...(p.credits?.extra.map((c) => c.name) ?? [])]
      .join(" ")
      .toLowerCase()
      .includes(query.trim().toLowerCase()),
  );

  return (
    <div className={`${s.page} ${d.page}`}>
      <header>
        <h1>Discover</h1>
        <input
          type="search"
          aria-label="Find projects"
          placeholder="Search projects and creators"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
      </header>
      <section className={d.gallery}>
        <div className={d.bar}>
          <h2>Project showcase</h2>
        </div>
        <div className={d.filters} role="group" aria-label="Category">
          {[{ slug: null, label: "All" }, ...CATEGORIES].map((c) => (
            <button type="button" key={c.label} aria-pressed={cat === c.slug} onClick={() => setCat(c.slug)}>
              {c.label}
            </button>
          ))}
        </div>
        {load.state === "loading" ? (
          <p role="status">Loading projects…</p>
        ) : load.state === "error" ? (
          <p role="alert">{load.message}</p>
        ) : load.state === "off" ? (
          <p>Discover is currently unavailable.</p>
        ) : filtered.length ? (
          <div className={d.grid}>
            {filtered.map((p) => (
              <ProjectCard p={p} key={p.id} userId={userId} />
            ))}
          </div>
        ) : (
          <div className={d.empty}>
            {query
              ? "No matching projects."
              : catName
                ? "No projects in " + catName + " yet."
                : "Approved projects will appear here."}
          </div>
        )}
        {!userId ? (
          <Link className={d.primary} href="/login?next=/discover">
            Log in to add a project
          </Link>
        ) : (
          load.state !== "off" && (
            <button
              type="button"
              className={d.add}
              aria-expanded={adding}
              aria-controls="add-project"
              onClick={() => {
                setSheet(!adding);
                setSent(false);
              }}
            >
              <span aria-hidden="true">{adding ? "−" : "＋"}</span>Add a project{" "}
              <svg aria-hidden="true" width="18" height="18" viewBox="0 0 20 20">
                <path d="m4 7 6 6 6-6" fill="none" stroke="currentColor" strokeWidth="2" />
              </svg>
            </button>
          )
        )}
        {sent && version > 0 && !adding && (
          <p className={successClass} role="status">
            Sent for review. Track your project under Yours.
          </p>
        )}
        {userId && load.state !== "off" && (
          <div id="add-project" hidden={!adding}>
            <SubmitSheet
              key={(maker ?? "") + version}
              userId={userId}
              initialMaker={maker}
              onSent={() => {
                setSheet(false);
                setSent(true);
                setVersion((v) => v + 1);
              }}
            />
          </div>
        )}
        {userId && <YourProjects onChange={() => reload(n => n + 1)} version={version} />}
      </section>
    </div>
  );
}
