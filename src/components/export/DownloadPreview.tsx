"use client";

import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { downloadBlob, sizeLabel } from "@/lib/export/files";
import d from "./download.module.css";

/** A file made in the browser, ready to save. */
export type Made = { blob: Blob; name: string };
export type Format = { id: string; label: string; hint?: string };
/** One of several things the pop-up can save (the wheel, the chart, the reading), each with its own line and formats. */
export type Kind = { id: string; label: string; what: string; formats?: Format[] };

type Shown = Made & { url: string; format: string; text?: string };

/**
 * The pop-up every download goes through. It makes the file
 * first, shows it (the picture itself, its name, kind and size), and only
 * the Download button saves it. Cancel, Escape, the ✕ and a press on the
 * backdrop close it with nothing saved.
 *
 * `make` is called again when the format or the kind changes or `version`
 * does (the caller bumps it when something in the file changes, a title
 * typed say), a beat after the last change so typing does not remake it
 * every key. With `kinds`, pills at the top pick what to save, and each
 * shows in the preview before it saves.
 */
export function DownloadPreview({
  title,
  what,
  formats,
  initial,
  kinds,
  initialKind,
  make,
  version = 0,
  tint = "#a2ff57",
  onSaved,
  onClose,
  children,
}: {
  title: string;
  /** One line on what is in the file. */
  what: string;
  /** More than one way to save it (PNG, SVG): pills over the preview. */
  formats?: Format[];
  initial?: string;
  /** More than one thing to save: pills to pick which, each with its own formats (else `formats`). */
  kinds?: Kind[];
  initialKind?: string;
  make: (format: string, kind: string) => Promise<Made>;
  version?: string | number;
  tint?: string;
  /** Called with the file name once it is handed to the browser to save. */
  onSaved?: (name: string) => void;
  onClose: () => void;
  /** Options that change the file, shown beside the preview. */
  children?: ReactNode;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const stage = useRef<HTMLElement>(null);
  const closeRef = useRef(onClose);
  const makeRef = useRef(make);
  const shownRef = useRef<Shown | null>(null);
  const downOnBackdrop = useRef(false);
  const [kind, setKind] = useState(initialKind ?? kinds?.[0]?.id ?? "file");
  const kindNow = kinds?.find((k) => k.id === kind);
  const fmts = kindNow?.formats ?? formats;
  const [format, setFormat] = useState(initial ?? fmts?.[0]?.id ?? "file");
  // a new kind keeps the format if it has it, else takes its first
  const pickKind = (id: string) => {
    setKind(id);
    // a new pick starts at its top, not where the last tall page was scrolled to
    stage.current?.scrollTo({ top: 0 });
    const next = kinds?.find((k) => k.id === id)?.formats ?? formats;
    if (next && !next.some((f) => f.id === format)) setFormat(next[0].id);
  };
  const [shown, setShown] = useState<Shown | null>(null);
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [dims, setDims] = useState<{ w: number; h: number } | null>(null);

  useEffect(() => {
    closeRef.current = onClose;
    makeRef.current = make;
  });

  // open as a modal; Escape, the ✕, Cancel and a press on the backdrop all close it
  useEffect(() => {
    const el = dialog.current;
    if (!el) return;
    if (!el.open) el.showModal();
    // a close queued by an earlier mount (React runs this twice in development) lands after the reopen: only a dialog still shut means closed
    const closed = () => {
      if (!el.open) closeRef.current();
    };
    el.addEventListener("close", closed);
    return () => {
      el.removeEventListener("close", closed);
      if (el.open) el.close();
      if (shownRef.current) URL.revokeObjectURL(shownRef.current.url);
      shownRef.current = null;
    };
  }, []);

  // make the file (again): a beat after the last change, the newest answer wins
  useEffect(() => {
    let live = true;
    const t = window.setTimeout(() => {
      setBusy(true);
      setError(null);
      makeRef
        .current(format, kind)
        // a text file is shown as its words, read before it is shown
        .then(async (m) => ({ m, text: m.blob.type.startsWith("text/") ? await m.blob.text() : undefined }))
        .then(({ m, text }) => {
          if (!live) return;
          const next = { ...m, url: URL.createObjectURL(m.blob), format, text };
          if (shownRef.current) URL.revokeObjectURL(shownRef.current.url);
          shownRef.current = next;
          setShown(next);
          setBusy(false);
        })
        .catch((e: unknown) => {
          if (!live) return;
          setError(e instanceof Error && e.message ? e.message : "That didn’t make. Try again, or pick another format.");
          setBusy(false);
        });
    }, 260);
    return () => {
      live = false;
      window.clearTimeout(t);
    };
  }, [format, kind, version]);

  const image = shown?.blob.type.startsWith("image/");
  const fileKind = shown ? (fmts?.find((f) => f.id === shown.format)?.label ?? shown.name.split(".").pop()?.toUpperCase() ?? "File") : null;
  // a tall page (a reading) is shown at the stage's width, to scroll through
  const tall = !!dims && dims.h > dims.w * 1.6;

  const save = () => {
    if (!shown || busy) return;
    downloadBlob(shown.blob, shown.name);
    onSaved?.(shown.name);
    dialog.current?.close();
  };

  return (
    <dialog
      ref={dialog}
      aria-labelledby="dl-title"
      aria-describedby="dl-what"
      className={d.dialog}
      style={{ "--c": tint } as CSSProperties}
      onPointerDown={(e) => {
        downOnBackdrop.current = e.target === e.currentTarget;
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget && downOnBackdrop.current) e.currentTarget.close();
        downOnBackdrop.current = false;
      }}
    >
      <header className={d.head}>
        <div className="min-w-0">
          <h2 id="dl-title" className={d.title}>
            {title}
          </h2>
          <p id="dl-what" className={d.what}>
            {kindNow?.what ?? what}
          </p>
        </div>
        <button type="button" aria-label="Close without saving" className={d.x} onClick={() => dialog.current?.close()}>
          ✕
        </button>
      </header>

      <div className={d.body}>
        <figure ref={stage} className={d.stage} aria-busy={busy} data-tall={tall || undefined}>
          {shown && image ? (
            // eslint-disable-next-line @next/next/no-img-element -- the file made on this device, shown as it will save
            <img
              key={shown.url}
              src={shown.url}
              alt={`Preview of ${shown.name}`}
              className={d.preview}
              data-busy={busy || undefined}
              onLoad={(e) => setDims({ w: e.currentTarget.naturalWidth, h: e.currentTarget.naturalHeight })}
            />
          ) : shown?.text !== undefined ? (
            <pre className={d.textPreview} data-busy={busy || undefined} tabIndex={0} aria-label={`Preview of ${shown.name}`}>
              {shown.text}
            </pre>
          ) : shown ? (
            <span className={d.fileIcon} aria-hidden="true">
              {fileKind}
            </span>
          ) : null}
          {busy && (
            <figcaption className={d.making} role="status">
              <span className={d.spinner} aria-hidden="true" />
              {shown ? "Updating the preview…" : "Making the preview…"}
            </figcaption>
          )}
          {error && !busy && (
            <figcaption className={d.error} role="alert">
              {error}
            </figcaption>
          )}
        </figure>

        <div className={d.side}>
          {kinds && kinds.length > 1 && (
            <div className={d.group}>
              <span className={d.label}>What to save</span>
              <div className={`${d.pills} ${d.kinds}`} role="radiogroup" aria-label="What to save">
                {kinds.map((k) => (
                  <button key={k.id} type="button" role="radio" aria-checked={kind === k.id} className={d.pill} onClick={() => pickKind(k.id)}>
                    {k.label}
                  </button>
                ))}
              </div>
            </div>
          )}

          {fmts && fmts.length > 1 && (
            <div className={d.group}>
              <span className={d.label}>Format</span>
              <div className={d.pills} role="radiogroup" aria-label="Format">
                {fmts.map((f) => (
                  <button key={f.id} type="button" role="radio" aria-checked={format === f.id} className={d.pill} onClick={() => setFormat(f.id)} title={f.hint}>
                    {f.label}
                  </button>
                ))}
              </div>
              {fmts.find((f) => f.id === format)?.hint && <span className={d.hint}>{fmts.find((f) => f.id === format)?.hint}</span>}
            </div>
          )}

          {children && <div className={d.group}>{children}</div>}

          <dl className={d.facts} aria-live="polite">
            <dt>File</dt>
            <dd title={shown?.name}>{shown ? shown.name : "…"}</dd>
            <dt>Kind</dt>
            <dd>{fileKind ?? "…"}</dd>
            {image && dims && (
              <>
                <dt>Size</dt>
                <dd>
                  {dims.w} × {dims.h} px
                </dd>
              </>
            )}
            <dt>Weight</dt>
            <dd>{shown ? sizeLabel(shown.blob.size) : "…"}</dd>
          </dl>

          <div className={d.actions}>
            <button type="button" className={d.cancel} onClick={() => dialog.current?.close()}>
              Cancel
            </button>
            <button type="button" className={d.go} onClick={save} disabled={!shown || busy}>
              <span aria-hidden="true">↓</span> Download
            </button>
          </div>
          <p className={d.hint}>It saves to your device, nowhere else. Nothing is uploaded.</p>
        </div>
      </div>
    </dialog>
  );
}
