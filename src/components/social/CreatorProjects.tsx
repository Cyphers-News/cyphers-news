"use client";

import { useEffect, useState } from "react";
import { CATEGORIES, call, categoryLabel, hostOf, type Project } from "@/lib/social/api";
import { inputClass, miniBtn } from "@/components/form-styles";

type Details = Pick<Project, "id" | "title" | "url" | "description" | "category" | "cover_url">;
type Work = Details & { role: string };

export function CreatorProjects({ maker, own }: { maker: string; own: boolean }) {
  const [items, setItems] = useState<Work[]>([]);
  useEffect(() => {
    let active = true;
    call<Work[]>("creator_projects", { maker })
      .then(rows => { if (active) setItems(rows ?? []); })
      .catch(() => { /* Keep the rest of the profile available. */ });
    return () => { active = false; };
  }, [maker]);

  if (!items.length) return null;
  return (
    <section aria-label="Projects" className="rounded-2xl border border-violet-300/25 bg-[#0b0b11]/95 p-4">
      <h2 className="m-0 mb-3 text-lg font-semibold text-ink-1">Projects</h2>
      <div className="flex snap-x gap-3 overflow-x-auto overscroll-x-contain pb-1">
        {items.map(p => (
          <article key={p.id} className="min-w-0 flex-none snap-start space-y-2 w-full sm:max-w-[390px]">
            <a href={p.url} target="_blank" rel="noopener noreferrer nofollow ugc"
              className="flex items-center gap-3 rounded-xl border border-violet-300/20 bg-gradient-to-br from-violet-400/15 to-transparent p-3 no-underline hover:border-violet-300">
              {p.cover_url && (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={p.cover_url} alt="" loading="lazy" referrerPolicy="no-referrer" className="size-16 shrink-0 rounded-lg object-cover" />
              )}
              <span className="min-w-0">
                <span className="block truncate text-xs font-mono text-violet-200">{categoryLabel(p.category)} · {p.role}</span>
                <strong className="block break-words text-ink-1">{p.title} ↗</strong>
                <span className="block truncate text-small text-ink-2">{hostOf(p.url)}</span>
              </span>
            </a>
            {own && <EditProject project={p} />}
          </article>
        ))}
      </div>
    </section>
  );
}

export function EditProject({ project }: { project: Details }) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState("");
  if (sent) return <p role="status">Changes sent for review. The current version stays live.</p>;
  if (!open) return <button type="button" className={miniBtn} onClick={() => setOpen(true)}>Edit project</button>;
  return (
    <form className="grid gap-3 text-small text-ink-2" onSubmit={async event => {
      event.preventDefault();
      if (busy) return;
      const changes = Object.fromEntries(new FormData(event.currentTarget));
      setBusy(true);
      setError("");
      try {
        await call<void>("project_edit", { pid: project.id, changes });
        setSent(true);
      } catch (e) {
        setError((e as Error).message);
      } finally {
        setBusy(false);
      }
    }}>
      <label>Title<input className={inputClass} name="title" defaultValue={project.title} required maxLength={80} /></label>
      <label>Project link<input className={inputClass} name="url" type="url" required maxLength={2048} defaultValue={project.url} /></label>
      <label>Category<select className={inputClass} name="category" defaultValue={project.category}>
        {CATEGORIES.map(c => <option key={c.slug} value={c.slug}>{c.label}</option>)}
      </select></label>
      <label>Description<textarea className={inputClass} name="description" rows={4} maxLength={400} defaultValue={project.description ?? ""} /></label>
      <span>The current version stays live until an admin approves your changes.</span>
      {error && <span role="alert">{error}</span>}
      <div className="flex flex-wrap gap-2">
        <button className={miniBtn} disabled={busy}>{busy ? "Sending…" : "Send for review"}</button>
        <button className={miniBtn} disabled={busy} type="button" onClick={() => { setOpen(false); setError(""); }}>Cancel</button>
      </div>
    </form>
  );
}
