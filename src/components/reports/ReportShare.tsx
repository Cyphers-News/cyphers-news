"use client";

import { useEffect, useRef, useState, type CSSProperties } from "react";
import { canShareFile, downloadBlob, shareBlob, sizeLabel } from "@/lib/export/files";
import { kindMeta } from "@/lib/reports/library";
import { PICTURE_SHAPES, drawPicture, pictureFileName, picturePng, type PictureInput, type PictureShape } from "./report-card";
import c from "./reports.module.css";

/*
 * A reading as a picture: a post or story shape, a live preview, then the
 * PNG saved, or handed to the phone's share sheet where the device offers
 * one. Made on the device; nothing is uploaded. The house pattern is the
 * match's share dialog (CompatShare), with a still picture only: a reading
 * is words, and a GIF of words that do not move says nothing more.
 */

type Made = { blob: Blob; url: string; name: string; shape: PictureShape };

export function ReportShare({ input, onClose }: { input: PictureInput; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const holder = useRef<HTMLDivElement>(null);
  const closeRef = useRef(onClose);
  const madeRef = useRef<Made | null>(null);
  const goRef = useRef<HTMLButtonElement>(null);
  /** Set when a press starts on the backdrop itself: only then does a click there close the dialog. */
  const downOnBackdrop = useRef(false);
  const [shape, setShape] = useState<PictureShape>("post");
  const [drawn, setDrawn] = useState<PictureShape | null>(null);
  const [made, setMade] = useState<Made | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const tint = kindMeta(input.report.kind).c;
  const size = PICTURE_SHAPES[shape];
  const name = pictureFileName(input, shape);
  const [shareable] = useState(() => canShareFile(name, "image/png"));

  useEffect(() => {
    closeRef.current = onClose;
  });

  // open as a modal; Escape, the ✕ and a click on the backdrop all close it
  useEffect(() => {
    const d = dialog.current;
    if (!d) return;
    if (!d.open) d.showModal();
    goRef.current?.focus();
    const closed = () => {
      if (!d.open) closeRef.current();
    };
    d.addEventListener("close", closed);
    return () => {
      d.removeEventListener("close", closed);
      if (d.open) d.close();
      if (madeRef.current) URL.revokeObjectURL(madeRef.current.url);
    };
  }, []);

  // the preview, half size, drawn again for each shape
  useEffect(() => {
    let live = true;
    drawPicture(input, shape, 0.5)
      .then((cv) => {
        if (!live || !holder.current) return;
        cv.className = c.preview;
        cv.setAttribute("role", "img");
        cv.setAttribute("aria-label", `Preview of the ${PICTURE_SHAPES[shape].label.toLowerCase()} picture`);
        holder.current.replaceChildren(cv);
        setDrawn(shape);
      })
      .catch((e: Error) => live && setError(e.message));
    return () => {
      live = false;
    };
  }, [input, shape]);

  /** The full-size PNG for this shape, made once and kept until the shape changes. */
  async function make(): Promise<Made | null> {
    if (madeRef.current && madeRef.current.shape === shape) return madeRef.current;
    setBusy(true);
    setError(null);
    try {
      const blob = await picturePng(input, shape);
      const result = { blob, url: URL.createObjectURL(blob), name, shape };
      if (madeRef.current) URL.revokeObjectURL(madeRef.current.url);
      madeRef.current = result;
      setMade(result);
      return result;
    } catch (e) {
      setError(e instanceof Error ? e.message : "Something went wrong.");
      return null;
    } finally {
      setBusy(false);
    }
  }

  async function download() {
    const result = await make();
    if (!result) return;
    downloadBlob(result.blob, result.name);
    setNote(`Downloaded ✓ ${sizeLabel(result.blob.size)}`);
  }

  async function share() {
    const result = await make();
    if (!result) return;
    if (await shareBlob(result.blob, result.name, `${input.report.title} · Cyphers`)) setNote("Shared ✓");
  }

  const loading = drawn !== shape;

  return (
    <dialog
      ref={dialog}
      aria-labelledby="report-share-title"
      className={c.dialog}
      style={{ "--c": tint } as CSSProperties}
      onPointerDown={(e) => {
        downOnBackdrop.current = e.target === e.currentTarget;
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget && downOnBackdrop.current) e.currentTarget.close();
        downOnBackdrop.current = false;
      }}
    >
      <div className="flex items-start justify-between gap-3 px-4 pt-4 desk:px-6 desk:pt-5">
        <div className="min-w-0">
          <h2 id="report-share-title" className="m-0 font-display font-normal text-[2rem] leading-none tracking-[0.04em] text-[#f6ffee]">
            Share as a picture
          </h2>
          <p className="m-0 mt-1 truncate text-tiny text-ink-3">{input.report.title}</p>
        </div>
        <button type="button" aria-label="Close" onClick={() => dialog.current?.close()} className="grid place-items-center w-9 h-9 shrink-0 rounded-full border border-[rgba(255,255,255,0.16)] bg-transparent text-ink-2 hover:text-ink-1 cursor-pointer text-[18px]">
          ✕
        </button>
      </div>
      <div className="grid gap-5 p-4 desk:p-6 desk:pt-4 desk:grid-cols-[minmax(0,1fr)_18rem] items-start">
        <div className="relative grid place-items-center min-h-[240px] rounded-[18px] border border-[rgba(255,255,255,0.08)] bg-[rgba(0,0,0,0.35)] p-2 desk:p-3">
          <div ref={holder} className="grid place-items-center" style={{ opacity: loading ? 0.35 : 1 }} />
          {loading && !error && <span className="absolute text-tiny text-ink-3">Drawing the preview…</span>}
        </div>

        <div className="flex flex-col gap-4">
          <div className="flex flex-col gap-1.5">
            <span className="microcap text-ink-3">Shape</span>
            <div role="group" aria-label="Shape" className="flex rounded-full border border-[rgba(255,255,255,0.14)] p-[3px] bg-[rgba(5,8,7,0.6)]">
              {(Object.keys(PICTURE_SHAPES) as PictureShape[]).map((k) => {
                const on = k === shape;
                return (
                  <button
                    key={k}
                    type="button"
                    aria-pressed={on}
                    onClick={() => {
                      setShape(k);
                      setNote(null);
                    }}
                    className={`flex-1 rounded-full border-0 px-3 py-[7px] text-tiny cursor-pointer ${on ? "font-semibold text-[#06100a]" : "bg-transparent text-ink-2 hover:text-ink-1"}`}
                    style={on ? { background: tint, boxShadow: `0 0 16px -4px ${tint}` } : undefined}
                  >
                    {PICTURE_SHAPES[k].label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex flex-col gap-2">
            <button ref={goRef} type="button" disabled={busy || loading} onClick={download} className={`${c.go} rounded-full border-0 px-5 py-3 text-small font-bold uppercase tracking-[0.1em] text-[#06100a] cursor-pointer disabled:cursor-wait disabled:opacity-60`}>
              {busy ? "Drawing…" : "⇩ Download PNG"}
            </button>
            {shareable && (
              <button type="button" disabled={busy || loading} onClick={share} className="rounded-full border border-[rgba(255,255,255,0.2)] bg-transparent px-5 py-3 text-small font-semibold text-ink-1 cursor-pointer disabled:opacity-60">
                ↗ Share
              </button>
            )}
            {made && made.shape === shape && (
              <p className="m-0 text-tiny text-ink-3">
                <span className="font-mono [overflow-wrap:anywhere]">{made.name}</span>
              </p>
            )}
            {note && (
              <p className="m-0 text-tiny text-ok-text" role="status">
                {note}
              </p>
            )}
            {error && (
              <p className="m-0 text-tiny text-danger-text" role="alert">
                {error}
              </p>
            )}
          </div>

          <ul className="m-0 p-0 list-none flex flex-col gap-1.5 text-micro text-ink-4">
            <li>
              {size.w} × {size.h}, made on your device: nothing is uploaded.
            </li>
            <li>The picture shows the opening and as many sections as fit. Copy text keeps the whole reading.</li>
          </ul>
        </div>
      </div>
    </dialog>
  );
}
