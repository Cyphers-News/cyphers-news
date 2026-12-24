"use client";

import { useEffect, useRef, useState, type CSSProperties } from "react";
import { canShareFile, downloadBlob, shareBlob, sizeLabel } from "@/lib/export/files";
import { makeGif } from "@/lib/export/gif";
import { recordVideo, videoExt, videoType } from "@/lib/export/video";
import { CARD_SHAPES, GIF_TIMING, VIDEO_TIMING, cardFileName, cardPng, makePainter, settled, type CardInput, type CardShape, type Painter } from "./compat-card";
import c from "./compat.module.css";

/*
 * Share your match: the card as a picture (PNG), a looping GIF or a short
 * video, in a post or story shape, with a live preview. Everything is made
 * on the device (nothing is uploaded); then it is saved, or handed to the
 * phone's share sheet where the device offers one.
 */

export type ShareFormat = "png" | "gif" | "video";

const FORMATS: { key: ShareFormat; label: string; glyph: string }[] = [
  { key: "png", label: "Picture", glyph: "▣" },
  { key: "gif", label: "GIF", glyph: "✦" },
  { key: "video", label: "Video", glyph: "▶" },
];
const GIF_FPS = 12.5; // 8 hundredths of a second a frame
const VIDEO_FPS = 30;

type Made = { blob: Blob; url: string; name: string; format: ShareFormat };
type Busy = { label: string; done: number };

function Seg<T extends string>({ label, value, items, onPick, tint }: { label: string; value: T; items: { key: T; label: string; glyph?: string; off?: boolean }[]; onPick: (v: T) => void; tint: string }) {
  return (
    <div className="flex flex-col gap-1.5">
      <span className="microcap text-ink-3">{label}</span>
      <div role="group" aria-label={label} className="flex rounded-full border border-[rgba(255,255,255,0.14)] p-[3px] bg-[rgba(5,8,7,0.6)]">
        {items.map((x) => {
          const on = x.key === value;
          return (
            <button
              key={x.key}
              type="button"
              disabled={x.off}
              aria-describedby={x.off && x.key === "video" ? "share-no-video" : undefined}
              aria-pressed={on}
              onClick={() => onPick(x.key)}
              className={`flex-1 rounded-full border-0 px-3 py-[7px] text-tiny cursor-pointer disabled:cursor-not-allowed disabled:opacity-40 ${on ? "font-semibold text-[#06100a]" : "bg-transparent text-ink-2 hover:text-ink-1"}`}
              style={on ? { background: tint, boxShadow: `0 0 16px -4px ${tint}` } : undefined}
            >
              {x.glyph && <span aria-hidden="true">{x.glyph} </span>}
              {x.label}
            </button>
          );
        })}
      </div>
    </div>
  );
}

export function CompatShare({ input, initial, tint, onClose }: { input: CardInput; initial: ShareFormat; tint: string; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const job = useRef<AbortController | null>(null);
  const closeRef = useRef(onClose);
  /** The file being shown, kept in step by hand so the unmount clean-up always sees it. */
  const madeRef = useRef<Made | null>(null);
  const goRef = useRef<HTMLButtonElement>(null);
  const saveRef = useRef<HTMLButtonElement>(null);
  /** Set when a press starts on the backdrop itself: only then does a click there close the dialog. */
  const downOnBackdrop = useRef(false);
  const [format, setFormat] = useState<ShareFormat>(initial);
  const [shape, setShape] = useState<CardShape>("post");
  const [preview, setPreview] = useState<{ shape: CardShape; painter: Painter } | null>(null);
  const [made, setMade] = useState<Made | null>(null);
  const [busy, setBusy] = useState<Busy | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [vtype] = useState(() => videoType());
  /** One quiet line for screen readers: the job starting and finishing (the bar itself is not read out every percent). */
  const [said, setSaid] = useState("");

  useEffect(() => {
    closeRef.current = onClose;
  });

  // open as a modal; Escape, the ✕ and a click on the backdrop all close it
  useEffect(() => {
    const d = dialog.current;
    if (!d) return;
    if (!d.open) d.showModal();
    const closed = () => {
      if (!d.open) closeRef.current();
    };
    d.addEventListener("close", closed);
    return () => {
      d.removeEventListener("close", closed);
      if (d.open) d.close();
      job.current?.abort();
      if (madeRef.current) URL.revokeObjectURL(madeRef.current.url);
    };
  }, []);

  // the preview's painter, half size
  useEffect(() => {
    let live = true;
    makePainter(input, shape, 0.5)
      .then((painter) => live && setPreview({ shape, painter }))
      .catch((e: Error) => live && setError(e.message));
    return () => {
      live = false;
    };
  }, [input, shape]);

  // the live preview: moving for the GIF and the video, still for the picture, with reduced motion and while a file is being made
  const working = busy !== null;
  useEffect(() => {
    const cv = canvas.current;
    if (!cv || !preview || preview.shape !== shape || made) return;
    const p = preview.painter;
    cv.width = p.width;
    cv.height = p.height;
    const ctx = cv.getContext("2d");
    if (!ctx) return;
    const timing = format === "gif" ? GIF_TIMING : VIDEO_TIMING;
    if (format === "png" || working || window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      p.paint(ctx, settled(timing), timing);
      return;
    }
    let raf = 0;
    const start = performance.now();
    const tick = (now: number) => {
      p.paint(ctx, ((now - start) / 1000) % timing.loop, timing);
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [preview, shape, format, made, working]);

  // when the button that had focus goes away (the file is ready, back to the preview, recording stopped),
  // focus moves to the next thing to press instead of falling out of the dialog
  useEffect(() => {
    const d = dialog.current;
    if (!d?.open || busy) return;
    const at = document.activeElement;
    if (at && at !== document.body && d.contains(at)) return;
    (made ? saveRef.current : goRef.current)?.focus();
  }, [made, busy]);

  /** Back to the live preview: stops a job and lets go of the last file. */
  const reset = () => {
    job.current?.abort();
    job.current = null;
    if (madeRef.current) URL.revokeObjectURL(madeRef.current.url);
    madeRef.current = null;
    setMade(null);
    setBusy(null);
    setError(null);
    setNote(null);
  };

  async function make(which: ShareFormat): Promise<Made | null> {
    job.current?.abort();
    const ctl = new AbortController();
    job.current = ctl;
    setError(null);
    setNote(null);
    try {
      let blob: Blob;
      if (which === "png") {
        setBusy({ label: "Drawing the picture…", done: 0 });
        setSaid("Drawing the picture…");
        blob = await cardPng(input, shape);
      } else if (which === "gif") {
        setBusy({ label: "Making the GIF…", done: 0 });
        setSaid("Making the GIF…");
        const p = await makePainter(input, shape, 0.5);
        const frames = Math.round(GIF_TIMING.loop * GIF_FPS);
        blob = await makeGif({
          width: p.width,
          height: p.height,
          frames,
          delay: 100 / GIF_FPS,
          draw: (ctx, i) => p.paint(ctx, i / GIF_FPS, GIF_TIMING),
          paletteFrames: [0, Math.round(frames * 0.25), Math.round(frames * 0.5), Math.round(frames * 0.75), frames - 1],
          onProgress: (done) => setBusy({ label: "Making the GIF…", done }),
          signal: ctl.signal,
        });
      } else {
        setBusy({ label: "Recording the video…", done: 0 });
        setSaid("Recording the video, 6 seconds…");
        const p = await makePainter(input, shape, 1);
        blob = await recordVideo({
          width: p.width,
          height: p.height,
          ms: VIDEO_TIMING.loop * 1000,
          fps: VIDEO_FPS,
          draw: (ctx, t) => p.paint(ctx, t / 1000, VIDEO_TIMING),
          onProgress: (done) => setBusy({ label: "Recording the video…", done }),
          signal: ctl.signal,
        });
      }
      if (ctl.signal.aborted) return null;
      const ext = which === "png" ? "png" : which === "gif" ? "gif" : videoExt(blob.type);
      const result = { blob, url: URL.createObjectURL(blob), name: cardFileName(input, shape, ext), format: which };
      if (madeRef.current) URL.revokeObjectURL(madeRef.current.url);
      madeRef.current = result;
      setMade(result);
      setSaid(`Your ${which === "png" ? "picture" : which === "gif" ? "GIF" : "video"} is ready: ${sizeLabel(blob.size)}.`);
      return result;
    } catch (e) {
      if (!ctl.signal.aborted) setError(e instanceof Error ? e.message : "Something went wrong.");
      else setSaid("Stopped.");
      return null;
    } finally {
      if (job.current === ctl) {
        job.current = null;
        setBusy(null);
      }
    }
  }

  async function downloadPng() {
    const result = made ?? (await make("png"));
    if (!result) return;
    downloadBlob(result.blob, result.name);
    setNote("Downloaded ✓");
  }

  const what = format === "png" ? "picture" : format === "gif" ? "GIF" : "video";
  const shareable = made ? canShareFile(made.name, made.blob.type) : false;
  const loading = !made && (!preview || preview.shape !== shape);
  const size = CARD_SHAPES[shape];

  return (
    <dialog
      ref={dialog}
      aria-labelledby="share-title"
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
        <div>
          <h2 id="share-title" className="m-0 font-display font-normal text-[2rem] leading-none tracking-[0.04em] text-[#f6ffee]">
            Share your match
          </h2>
          <p className="m-0 mt-1 text-tiny text-ink-3">
            {input.names.a} & {input.names.b} · read as {input.match.mode}
          </p>
        </div>
        <button type="button" aria-label="Close" onClick={() => dialog.current?.close()} className="grid place-items-center w-9 h-9 shrink-0 rounded-full border border-[rgba(255,255,255,0.16)] bg-transparent text-ink-2 hover:text-ink-1 cursor-pointer text-[18px]">
          ✕
        </button>
      </div>
      <div className="grid gap-5 p-4 desk:p-6 desk:pt-4 desk:grid-cols-[minmax(0,1fr)_21rem] items-start">
        <div className="relative grid place-items-center min-h-[240px] rounded-[18px] border border-[rgba(255,255,255,0.08)] bg-[rgba(0,0,0,0.35)] p-2 desk:p-3">
          {made && made.format === "video" ? (
            <video key={made.url} src={made.url} className={c.preview} controls autoPlay loop muted playsInline aria-label="Your match video" />
          ) : made ? (
            // eslint-disable-next-line @next/next/no-img-element -- a file made on this device, shown as it is
            <img src={made.url} alt={`Your match ${what}`} className={c.preview} />
          ) : (
            <canvas ref={canvas} width={size.w / 2} height={size.h / 2} className={c.preview} style={{ opacity: loading ? 0.35 : 1 }} role="img" aria-label={`Preview of the ${size.label.toLowerCase()} ${what}`} />
          )}
          {busy && (
            <div className="absolute inset-x-4 bottom-4 rounded-[14px] border border-[rgba(255,255,255,0.12)] bg-[rgba(4,6,5,0.86)] px-3.5 py-2.5 flex flex-col gap-2">
              <span className="text-tiny text-ink-1">
                {busy.label}{" "}
                {busy.done > 0 && (
                  <span aria-hidden="true" className="font-mono text-ink-3">
                    {Math.round(busy.done * 100)}%
                  </span>
                )}
              </span>
              <span className="h-1.5 rounded-full bg-[rgba(255,255,255,0.1)] overflow-hidden" role="progressbar" aria-label={busy.label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(busy.done * 100)}>
                <span className="block h-full rounded-full transition-[width] duration-200" style={{ width: `${Math.max(4, busy.done * 100)}%`, background: tint, boxShadow: `0 0 8px ${tint}` }} />
              </span>
            </div>
          )}
        </div>

        <div className="flex flex-col gap-4">
          <Seg
            label="Format"
            value={format}
            tint={tint}
            items={FORMATS.map((x) => ({ ...x, off: x.key === "video" && !vtype }))}
            onPick={(v) => {
              if (v === format) return;
              reset();
              setFormat(v);
            }}
          />
          <Seg
            label="Shape"
            value={shape}
            tint={tint}
            items={(Object.keys(CARD_SHAPES) as CardShape[]).map((k) => ({ key: k, label: CARD_SHAPES[k].label }))}
            onPick={(v) => {
              if (v === shape) return;
              reset();
              setShape(v);
            }}
          />

          <div className="flex flex-col gap-2">
            {!made ? (
              <button
                ref={goRef}
                type="button"
                disabled={!!busy || loading || (format === "video" && !vtype)}
                onClick={() => (format === "png" ? downloadPng() : make(format))}
                className={`${c.go} rounded-full border-0 px-5 py-3 text-small font-bold uppercase tracking-[0.1em] text-[#06100a] cursor-pointer disabled:cursor-wait disabled:opacity-60`}
              >
                {format === "png" ? "⇩ Download PNG" : format === "gif" ? "✦ Make the GIF" : "▶ Record the video (6 s)"}
              </button>
            ) : (
              <>
                <div className="flex flex-wrap gap-2">
                  <button
                    ref={saveRef}
                    type="button"
                    onClick={() => {
                      downloadBlob(made.blob, made.name);
                      setNote("Downloaded ✓");
                    }}
                    className={`${c.go} flex-1 rounded-full border-0 px-5 py-3 text-small font-bold uppercase tracking-[0.1em] text-[#06100a] cursor-pointer`}
                  >
                    ⇩ Save {made.format === "png" ? "PNG" : made.format === "gif" ? "GIF" : videoExt(made.blob.type).toUpperCase()}
                  </button>
                  {shareable && (
                    <button
                      type="button"
                      onClick={async () => {
                        const ok = await shareBlob(made.blob, made.name, `${input.names.a} & ${input.names.b} · Cyphers`);
                        if (ok) setNote("Shared ✓");
                      }}
                      className="flex-1 rounded-full border border-[rgba(255,255,255,0.2)] bg-transparent px-5 py-3 text-small font-semibold text-ink-1 cursor-pointer"
                    >
                      ↗ Share
                    </button>
                  )}
                </div>
                <button type="button" onClick={reset} className="self-start rounded-full border-0 bg-transparent p-0 text-tiny text-ink-3 underline underline-offset-4 hover:text-ink-1 cursor-pointer">
                  ↺ Back to the preview
                </button>
              </>
            )}
            {busy && format === "video" && (
              <button type="button" onClick={reset} className="self-start rounded-full border-0 bg-transparent p-0 text-tiny text-ink-3 underline underline-offset-4 hover:text-ink-1 cursor-pointer">
                Stop recording
              </button>
            )}
            {made && (
              <p className="m-0 text-tiny text-ink-3">
                <span className="font-mono">{made.name}</span> · {sizeLabel(made.blob.size)}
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
            <li>Made on your device: nothing is uploaded.</li>
            {format === "gif" && <li>A 4 second loop at half size, so it stays light enough to send.</li>}
            {format === "video" && vtype && <li>{vtype.startsWith("video/mp4") ? "An MP4, ready for stories and reels." : "This browser records WebM. Phones and Chrome play it; for Instagram on an iPhone, make it in Safari (MP4) or use the GIF."}</li>}
            {!vtype && <li id="share-no-video">This browser can’t record video, so Video is off. The GIF works everywhere.</li>}
            <li>The score is Cyphers’ own playful formula, not a prediction.</li>
          </ul>
        </div>
      </div>
      <p className="sr-only" role="status" aria-live="polite">
        {said}
      </p>
    </dialog>
  );
}
