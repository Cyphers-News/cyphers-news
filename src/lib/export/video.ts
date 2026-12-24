/*
 * A short video of a canvas, made by the browser's own MediaRecorder: MP4
 * where the browser writes it, WebM where it does not. It records in real
 * time (a 6 second video takes 6 seconds) and nothing leaves the device.
 */

export type VideoOptions = {
  width: number;
  height: number;
  /** How long the video runs, in milliseconds. */
  ms: number;
  fps?: number;
  /** Paints the picture at `t` milliseconds in. */
  draw: (ctx: CanvasRenderingContext2D, t: number) => void;
  onProgress?: (done: number) => void;
  signal?: AbortSignal;
};

const TYPES = ["video/mp4;codecs=avc1.42E01F", "video/mp4", "video/webm;codecs=vp9", "video/webm;codecs=vp8", "video/webm"];

/** The best video type this browser can record, or null when it can't record a canvas at all. */
export function videoType(): string | null {
  if (typeof window === "undefined" || typeof MediaRecorder === "undefined" || typeof MediaRecorder.isTypeSupported !== "function") return null;
  if (typeof HTMLCanvasElement.prototype.captureStream !== "function") return null;
  return TYPES.find((t) => MediaRecorder.isTypeSupported(t)) ?? null;
}

/** The file ending for a recorded type. */
export const videoExt = (type: string) => (type.startsWith("video/mp4") ? "mp4" : "webm");

export function recordVideo(o: VideoOptions): Promise<Blob> {
  const type = videoType();
  if (!type) return Promise.reject(new Error("This browser can't record video. Try the GIF instead."));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(o.width) - (Math.round(o.width) % 2); // video encoders want even sides
  canvas.height = Math.round(o.height) - (Math.round(o.height) % 2);
  const ctx = canvas.getContext("2d");
  if (!ctx) return Promise.reject(new Error("This browser can't draw the picture."));
  o.draw(ctx, 0);
  const stream = canvas.captureStream(o.fps ?? 30);
  const recorder = new MediaRecorder(stream, { mimeType: type, videoBitsPerSecond: 8_000_000 });
  const chunks: Blob[] = [];
  recorder.ondataavailable = (e) => {
    if (e.data && e.data.size > 0) chunks.push(e.data);
  };
  return new Promise<Blob>((resolve, reject) => {
    let raf = 0;
    let start: number | null = null;
    let stopped = false;
    // a hidden tab stops drawing, so the recording pauses with it and picks up where it was
    let hiddenAt: number | null = null;
    const onVisibility = () => {
      if (stopped) return;
      if (document.hidden) {
        if (hiddenAt !== null) return;
        hiddenAt = performance.now();
        cancelAnimationFrame(raf);
        if (recorder.state === "recording" && typeof recorder.pause === "function") recorder.pause();
      } else if (hiddenAt !== null) {
        if (start !== null) start += performance.now() - hiddenAt;
        hiddenAt = null;
        if (recorder.state === "paused") recorder.resume();
        raf = requestAnimationFrame(tick);
      }
    };
    const finish = () => {
      if (stopped) return;
      stopped = true;
      cancelAnimationFrame(raf);
      document.removeEventListener("visibilitychange", onVisibility);
      if (recorder.state !== "inactive") recorder.stop();
    };
    const onAbort = () => {
      finish();
      reject(new DOMException("Stopped", "AbortError"));
    };
    o.signal?.addEventListener("abort", onAbort, { once: true });
    recorder.onerror = () => {
      finish();
      reject(new Error("The recording failed."));
    };
    recorder.onstop = () => {
      stream.getTracks().forEach((t) => t.stop());
      o.signal?.removeEventListener("abort", onAbort);
      if (o.signal?.aborted) return;
      if (chunks.length === 0) reject(new Error("The recording came out empty."));
      else resolve(new Blob(chunks, { type: type.split(";")[0] }));
    };
    const tick = (now: number) => {
      if (stopped) return;
      if (start === null) start = now;
      const t = now - start;
      o.draw(ctx, Math.min(t, o.ms));
      o.onProgress?.(Math.min(1, t / o.ms));
      if (t >= o.ms) finish();
      else raf = requestAnimationFrame(tick);
    };
    if (o.signal?.aborted) return onAbort();
    recorder.start(250);
    document.addEventListener("visibilitychange", onVisibility);
    if (document.hidden) onVisibility();
    else raf = requestAnimationFrame(tick);
  });
}
