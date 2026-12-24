"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { MONTHS, type Ymd } from "@/lib/dates/numerology";
import { canShareFile, downloadBlob, shareBlob, sizeLabel } from "@/lib/export/files";
import { makeGif } from "@/lib/export/gif";
import { recordVideo, videoExt, videoType } from "@/lib/export/video";
import { cardName, GIF_SECONDS, makeDatePainter, SHAPES, VIDEO_SECONDS, type CardEvent, type CardInput, type DatePainter, type Shape } from "./date-card";
import type { Edge, Labels } from "./DateCalc";
import { useOnThisDay, yearLabel } from "./OnThisDay";
import s from "./dates.module.css";

type Pick = "best" | "choose" | "collage" | "art";
type Format = "png" | "gif" | "video";

const PICKS: { key: Pick; label: string }[] = [
  { key: "best", label: "Best of the day" },
  { key: "choose", label: "Choose" },
  { key: "collage", label: "Collage of 3" },
  { key: "art", label: "Cyphers art" },
];
const FORMATS: { key: Format; label: string; glyph: string }[] = [
  { key: "png", label: "Picture", glyph: "▣" },
  { key: "gif", label: "GIF", glyph: "✦" },
  { key: "video", label: "Video", glyph: "▶" },
];
const GIF_FPS = 12.5; // 8 hundredths of a second a frame

/** A GIF or video made from the card, and the choices it was made from. */
type Made = { blob: Blob; url: string; name: string; format: Format; key: string };

/**
 * Export (board 04): the date card in one of three shapes, with a picture
 * from the day's history, three as a collage, or Cyphers art, drawn live as
 * the choices change. Save it as a picture (PNG), a GIF (a 3 second loop at
 * half size) or a 6 second video, the last two with the site's rain falling
 * over the picture side and a light passing over the card. Everything is made
 * on the device, nothing is uploaded; one press makes it and saves it, and
 * Share hands it to the share sheet where the device has one. The photo's credit is printed on the
 * card, every time.
 */
export function DateExport({ a, b, edge, labels, span }: { a: Ymd; b: Ymd | null; edge: Edge; labels: Labels; span: string | null }) {
  // the day's pictures, asked for only while the card is open (On this day itself is off the page)
  const { day } = useOnThisDay(a.m, a.d);
  const [shape, setShape] = useState<Shape>("wide");
  const [pick, setPick] = useState<Pick>("best");
  const [chosen, setChosen] = useState(0);
  const [format, setFormat] = useState<Format>("png");
  const canvas = useRef<HTMLCanvasElement>(null);
  const [painted, setPainted] = useState<{ key: string; painter: DatePainter | null; error: string | null } | null>(null);
  const [made, setMade] = useState<Made | null>(null);
  const madeRef = useRef<Made | null>(null);
  const job = useRef<AbortController | null>(null);
  const [busy, setBusy] = useState<{ label: string; done: number } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [vtype] = useState(() => videoType());

  const pictures = useMemo(() => day?.pictures ?? [], [day]);
  const photos = useMemo(() => {
    if (pick === "art" || pictures.length === 0) return [];
    if (pick === "collage") return pictures.slice(0, 3).map((p) => p.picture);
    if (pick === "choose") return [pictures[Math.min(chosen, pictures.length - 1)].picture];
    return [pictures[0].picture];
  }, [pick, chosen, pictures]);
  const events = useMemo<CardEvent[]>(() => (day?.cards ?? []).map((h) => ({ year: h.year, text: h.text })), [day]);
  const input = useMemo<CardInput>(() => ({ a, b, edge, shape, photos, events, labels, span }), [a, b, edge, shape, photos, events, labels, span]);
  const key = [a.y, a.m, a.d, b ? `${b.y}-${b.m}-${b.d}` : "", edge, shape, photos.map((p) => p.src).join(" "), events.length, labels.join("\u0001"), span ?? "-"].join("|");

  // the card, drawn once for each set of choices
  useEffect(() => {
    let live = true;
    makeDatePainter(input, 1)
      .then((painter) => live && setPainted({ key, painter, error: null }))
      .catch((e: Error) => live && setPainted({ key, painter: null, error: e.message }));
    return () => {
      live = false;
    };
  }, [key, input]);

  // a GIF or video still being made stops when the choices change, or the panel closes
  useEffect(() => () => job.current?.abort(), [key, format]);
  useEffect(
    () => () => {
      job.current?.abort();
      if (madeRef.current) URL.revokeObjectURL(madeRef.current.url);
    },
    [],
  );

  const painter = painted?.key === key ? painted.painter : null;
  const ready = !!painter;
  const showing = made && made.key === key && made.format === format ? made : null;
  const working = busy !== null;

  // the preview: still for the picture, moving for the GIF and the video (still with reduced motion, and while a file is being made)
  useEffect(() => {
    const cv = canvas.current;
    if (!cv || !painter || showing) return;
    cv.width = painter.width;
    cv.height = painter.height;
    const ctx = cv.getContext("2d");
    if (!ctx) return;
    if (format === "png" || working || window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      painter.still(ctx);
      return;
    }
    let raf = 0;
    const start = performance.now();
    const tick = (now: number) => {
      const t = (now - start) / 1000;
      if (format === "gif") painter.paint(ctx, t % GIF_SECONDS, GIF_SECONDS);
      else painter.paint(ctx, t % VIDEO_SECONDS, GIF_SECONDS, true);
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [painter, format, showing, working]);

  const size = SHAPES.find((x) => x.key === shape)!;
  const noPictures = day !== undefined && pictures.length === 0;
  const title = `${a.d} ${MONTHS[a.m - 1]} ${a.y}`;

  function png(): Promise<Blob | null> {
    return new Promise((resolve) => {
      if (!painter) return resolve(null);
      try {
        painter.base.toBlob((x) => resolve(x), "image/png");
      } catch {
        resolve(null);
      }
    });
  }
  async function downloadPng() {
    const x = await png();
    if (x) downloadBlob(x, cardName(a, shape));
  }
  async function sharePng() {
    const x = await png();
    if (x) await shareBlob(x, cardName(a, shape), title);
  }

  async function make(which: "gif" | "video") {
    if (!painter) return;
    job.current?.abort();
    const ctl = new AbortController();
    job.current = ctl;
    const at = key;
    setError(null);
    try {
      let blob: Blob;
      if (which === "gif") {
        setBusy({ label: "Making the GIF…", done: 0 });
        const half = await makeDatePainter(input, 0.5);
        const frames = Math.round(GIF_SECONDS * GIF_FPS);
        blob = await makeGif({
          width: half.width,
          height: half.height,
          frames,
          delay: 100 / GIF_FPS,
          draw: (ctx, i) => half.paint(ctx, i / GIF_FPS, GIF_SECONDS),
          paletteFrames: [0, Math.round(frames * 0.25), Math.round(frames * 0.5), Math.round(frames * 0.75), frames - 1],
          onProgress: (done) => setBusy({ label: "Making the GIF…", done }),
          signal: ctl.signal,
        });
      } else {
        setBusy({ label: `Recording the video, ${VIDEO_SECONDS} seconds…`, done: 0 });
        blob = await recordVideo({
          width: painter.width,
          height: painter.height,
          ms: VIDEO_SECONDS * 1000,
          fps: 30,
          draw: (ctx, t) => painter.paint(ctx, t / 1000, GIF_SECONDS, true),
          onProgress: (done) => setBusy({ label: `Recording the video, ${VIDEO_SECONDS} seconds…`, done }),
          signal: ctl.signal,
        });
      }
      if (ctl.signal.aborted) return;
      const next: Made = { blob, url: URL.createObjectURL(blob), name: cardName(a, shape, which === "gif" ? "gif" : videoExt(blob.type)), format: which, key: at };
      if (madeRef.current) URL.revokeObjectURL(madeRef.current.url);
      madeRef.current = next;
      setMade(next);
      // saved as soon as it is made; Download again is there if the browser held it back
      downloadBlob(next.blob, next.name);
    } catch (e) {
      if (!(e instanceof DOMException && e.name === "AbortError")) setError((e as Error).message);
    } finally {
      if (job.current === ctl) {
        job.current = null;
        setBusy(null);
      }
    }
  }
  const stop = () => job.current?.abort();

  return (
    <section id="date-export" aria-label="Export the date card" className={`${s.panel} ${s.export}`}>
      <div className={s.preview}>
        {showing?.format === "gif" ? (
          // eslint-disable-next-line @next/next/no-img-element -- the GIF just made on this device
          <img src={showing.url} alt={`The date card for ${title}, as a GIF`} className={s.made} />
        ) : showing?.format === "video" ? (
          <video src={showing.url} className={s.made} autoPlay loop muted playsInline controls aria-label={`The date card for ${title}, as a video`} />
        ) : (
          <canvas ref={canvas} width={size.w} height={size.h} aria-label={`The date card for ${title}, ${size.label.toLowerCase()} shape`} style={{ aspectRatio: `${size.w} / ${size.h}`, opacity: ready ? 1 : 0.55, transition: "opacity .2s" }} />
        )}
      </div>

      <div className={s.side}>
        <div className="flex flex-col gap-2">
          <p className={s.sideTitle}>Save as</p>
          <div className={s.choices} role="group" aria-label="Save as">
            {FORMATS.map((x) => (
              <button key={x.key} type="button" onClick={() => setFormat(x.key)} aria-pressed={format === x.key} className={`${s.choice} ${format === x.key ? s.choiceOn : ""}`}>
                <span aria-hidden="true">{x.glyph}</span> {x.label}
              </button>
            ))}
          </div>
          <p className={s.sideNote}>
            {format === "png"
              ? "The card as a picture, full size."
              : format === "gif"
                ? `A ${GIF_SECONDS} second loop at half size, with the rain falling over the picture. Made on this device.`
                : vtype
                  ? `${VIDEO_SECONDS} seconds at full size, fading in, with the rain falling. ${vtype.startsWith("video/mp4") ? "MP4" : "WebM"}, made on this device.`
                  : "This browser can't record video. The GIF works everywhere."}
          </p>
        </div>

        <div className="flex flex-col gap-2">
          <p className={s.sideTitle}>Shape</p>
          <div className={s.choices} role="group" aria-label="Shape">
            {SHAPES.map((x) => (
              <button key={x.key} type="button" onClick={() => setShape(x.key)} aria-pressed={shape === x.key} className={`${s.choice} ${shape === x.key ? s.choiceOn : ""}`} title={`${x.w} × ${x.h}`}>
                {x.label} <span className="num opacity-60">{x.w}×{x.h}</span>
              </button>
            ))}
          </div>
        </div>

        <div className="flex flex-col gap-2">
          <p className={s.sideTitle}>Picture</p>
          <div className={s.choices} role="group" aria-label="Picture">
            {PICKS.map((x) => {
              const off = x.key !== "art" && pictures.length === 0;
              return (
                <button key={x.key} type="button" onClick={() => setPick(x.key)} disabled={off} aria-pressed={pick === x.key} className={`${s.choice} ${pick === x.key && !off ? s.choiceOn : ""}`}>
                  {x.label}
                </button>
              );
            })}
          </div>
          {pick === "choose" && pictures.length > 0 && (
            <div className={s.thumbs} role="group" aria-label="The day's pictures">
              {pictures.map((p, i) => (
                <button key={p.picture.src} type="button" onClick={() => setChosen(i)} aria-pressed={chosen === i} title={`${yearLabel(p.year)}: ${p.text}`} className={`${s.thumb} ${chosen === i ? s.thumbOn : ""}`}>
                  {/* eslint-disable-next-line @next/next/no-img-element -- a Commons thumbnail, credited on the card */}
                  <img src={p.picture.src} alt={`${yearLabel(p.year)}: ${p.text}`} loading="lazy" crossOrigin="anonymous" referrerPolicy="no-referrer" />
                </button>
              ))}
            </div>
          )}
          <p className={s.sideNote}>
            {day === undefined
              ? "Loading the day's pictures…"
              : noPictures
                ? "No free pictures for this day: the card has Cyphers art."
                : painter?.drawn.fellBack
                  ? "That picture would not load, so the card has Cyphers art instead."
                  : "Free pictures from Wikimedia Commons. The credit is printed on the card: keep it there when you post."}
          </p>
        </div>

        {painted?.key === key && painted.error && <p className="m-0 text-tiny text-danger-text">{painted.error}</p>}
        {error && (
          <p role="alert" className="m-0 text-tiny text-danger-text">
            {error}
          </p>
        )}

        <div className="flex flex-col gap-2 mt-auto">
          {busy && (
            <div className="flex flex-col gap-1.5" aria-live="polite">
              <span className="flex items-center justify-between gap-2 text-tiny text-ink-2">
                <span>
                  {busy.label} {busy.done > 0 && <b className="num font-medium text-primary">{Math.round(busy.done * 100)}%</b>}
                </span>
                <button type="button" onClick={stop} className={s.choice}>
                  Stop
                </button>
              </span>
              <span className={s.bar} role="progressbar" aria-label={busy.label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(busy.done * 100)}>
                <span style={{ width: `${Math.max(4, busy.done * 100)}%` }} />
              </span>
            </div>
          )}
          <div className="flex flex-wrap gap-2">
            {format === "png" ? (
              <>
                <button type="button" onClick={downloadPng} disabled={!ready} className={`${s.pill} ${s.pillOn}`}>
                  <span aria-hidden="true">⇩</span> Download PNG
                </button>
                {canShareFile(cardName(a, shape), "image/png") && (
                  <button type="button" onClick={sharePng} disabled={!ready} className={s.pill}>
                    Share
                  </button>
                )}
              </>
            ) : showing ? (
              <>
                <button type="button" onClick={() => downloadBlob(showing.blob, showing.name)} className={`${s.pill} ${s.pillOn}`}>
                  <span aria-hidden="true">⇩</span> Download again · {sizeLabel(showing.blob.size)}
                </button>
                {canShareFile(showing.name, showing.blob.type) && (
                  <button type="button" onClick={() => shareBlob(showing.blob, showing.name, title)} className={s.pill}>
                    Share
                  </button>
                )}
                <button type="button" onClick={() => setMade(null)} className={s.pill}>
                  Back to the preview
                </button>
              </>
            ) : (
              <button type="button" onClick={() => make(format)} disabled={!ready || working || (format === "video" && !vtype)} className={`${s.pill} ${s.pillOn}`}>
                <span aria-hidden="true">⇩</span> {format === "gif" ? "Download GIF" : `Download video (${VIDEO_SECONDS} s)`}
              </button>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
