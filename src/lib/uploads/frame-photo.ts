import { checkPhoto } from "./photo-header";
import { frameRect } from "./frame";

type Target = "avatar" | "header" | "post" | "story" | "cover" | "wallpaper";
const edges = { avatar: 512, header: 1600, post: 1600, story: 1600, cover: 1600, wallpaper: 2560 };
let editing = false;
export async function framePhoto(file: File, target: Target): Promise<File | null> {
  if (editing) return null;
  editing = true;
  let bitmap: ImageBitmap | undefined;
  try {
    await checkPhoto(file, ["avatar", "header", "post"].includes(target), target === "cover" ? 8 : 12);
    bitmap = await createImageBitmap(file);
    return await editor(bitmap, file, target);
  } finally {
    bitmap?.close();
    editing = false;
  }
}

function editor(bitmap: ImageBitmap, file: File, target: Target) {
  const dialog = document.createElement("dialog");
  dialog.className = "cyFrame";
  dialog.setAttribute("aria-labelledby", "frameTitle");
  dialog.innerHTML = `<header><h2 id="frameTitle">Frame photo</h2><button type="button" data-reset>Reset</button></header>
 <div class="cyStage"><canvas tabindex="0" role="img" aria-label="Photo crop. Drag or use the arrow keys to reposition."></canvas></div>
 <p>Drag to move or use the arrow keys.</p>
 <div class="cyRatios" role="group" aria-label="Frame shape"></div>
 <label>Zoom <input type="range" min="100" max="500" value="100" step="1"><output>100%</output></label>
 <label>Size <select aria-label="Photo size"></select><span data-size></span></label>
 <p role="alert" hidden></p>
 <footer><button type="button" data-cancel>Cancel</button><button type="button" data-original>Use original</button><button type="button" data-apply>Use photo</button></footer>`;
  const get = <T extends HTMLElement>(selector: string) => dialog.querySelector<T>(selector)!;
  const canvas = get<HTMLCanvasElement>("canvas"),
    zoom = get<HTMLInputElement>("input"),
    size = get<HTMLSelectElement>("select");
  const ctx = canvas.getContext("2d");
  if (!ctx) throw Error("Your browser couldn't open the photo editor.");
  const { width: w, height: h } = bitmap;
  const defaults = { avatar: 1, header: 3, post: w / h, story: 9 / 16, cover: 16 / 9, wallpaper: innerWidth / innerHeight };
  const max = edges[target];
  const ratios: [string, number][] = [
    [
      target === "wallpaper"
        ? "Screen"
        : target === "header"
          ? "Header"
          : target === "cover"
            ? "Cover"
            : target === "avatar"
              ? "Avatar"
              : target === "story"
                ? "Story"
                : "Original",
      defaults[target],
    ],
    ["Original", w / h],
    ["1:1", 1],
    ["4:5", 0.8],
    ["16:9", 16 / 9],
    ["9:16", 9 / 16],
  ];
  let ratio = defaults[target],
    x = 0.5,
    y = 0.5,
    frame = 0;
  for (const [i, limit] of [max, Math.round(max * 0.75), Math.round(max * 0.5)].entries()) {
    size.add(new Option(["Large", "Medium", "Small"][i], String(limit)));
  }
  const rect = () => frameRect(w, h, ratio, Number(zoom.value) / 100, x, y, Number(size.value));
  function draw() {
    frame = 0;
    const b = rect();
    const scale = Math.min(1, 1024 / Math.max(b.width, b.height));
    const width = Math.max(1, Math.round(b.width * scale)),
      height = Math.max(1, Math.round(b.height * scale));
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
    }
    ctx!.clearRect(0, 0, width, height);
    ctx!.drawImage(bitmap, b.sx, b.sy, b.sw, b.sh, 0, 0, width, height);
    canvas.style.borderRadius = target === "avatar" && ratio === 1 ? "50%" : "0";
    get("output").textContent = zoom.value + "%";
    get("[data-size]").textContent = b.width + " × " + b.height;
  }
  function repaint() {
    if (!frame) frame = requestAnimationFrame(draw);
  }
  function reset(next: number) {
    x = y = 0.5;
    ratio = next;
    zoom.value = "100";
    for (const button of dialog.querySelectorAll("button[data-ratio]"))
      button.setAttribute("aria-pressed", String(Number(button.getAttribute("data-ratio")) === ratio));
    repaint();
  }
  const seen = new Set<number>();
  for (const [label, r] of ratios) {
    if (seen.has(r)) continue;
    seen.add(r);
    const button = document.createElement("button");
    button.type = "button";
    button.textContent = label;
    button.dataset.ratio = String(r);
    button.onclick = () => reset(r);
    get(".cyRatios").append(button);
  }
  get("[data-reset]").onclick = () => {
    size.selectedIndex = 0;
    reset(defaults[target]);
  };
  zoom.oninput = size.onchange = repaint;
  let drag: { id: number; x: number; y: number } | null = null;
  canvas.onpointerdown = (e) => {
    if (!e.isPrimary) return;
    canvas.setPointerCapture(e.pointerId);
    drag = { id: e.pointerId, x: e.clientX, y: e.clientY };
  };
  canvas.onlostpointercapture = () => {
    drag = null;
  };
  canvas.onpointermove = (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    const b = rect(),
      bounds = canvas.getBoundingClientRect();
    const clamp = (v: number) => Math.min(1, Math.max(0, v));
    if (w - b.sw > 0.01) x = clamp(x - ((e.clientX - drag.x) * b.sw) / bounds.width / (w - b.sw));
    if (h - b.sh > 0.01) y = clamp(y - ((e.clientY - drag.y) * b.sh) / bounds.height / (h - b.sh));
    drag = { id: e.pointerId, x: e.clientX, y: e.clientY };
    repaint();
  };
  canvas.onkeydown = (e) => {
    if (!["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"].includes(e.key)) return;
    e.preventDefault();
    x = Math.max(0, Math.min(1, x + (e.key === "ArrowLeft" ? 0.03 : e.key === "ArrowRight" ? -0.03 : 0)));
    y = Math.max(0, Math.min(1, y + (e.key === "ArrowUp" ? 0.03 : e.key === "ArrowDown" ? -0.03 : 0)));
    repaint();
  };
  dialog.onkeydown = (e) => e.stopPropagation();
  return new Promise<File | null>((resolve, reject) => {
    let finished = false;
    function finish(result: File | null) {
      if (finished) return;
      finished = true;
      cancelAnimationFrame(frame);
      dialog.close();
      dialog.remove();
      resolve(result);
    }
    dialog.oncancel = (e) => {
      e.preventDefault();
      finish(null);
    };
    get("[data-cancel]").onclick = () => finish(null);
    get("[data-original]").onclick = () => finish(file);
    const apply = get<HTMLButtonElement>("[data-apply]");
    apply.onclick = async () => {
      apply.disabled = true;
      try {
        const b = rect(),
          out = document.createElement("canvas");
        out.width = b.width;
        out.height = b.height;
        const paint = out.getContext("2d");
        if (!paint) throw Error();
        paint.imageSmoothingQuality = "high";
        paint.drawImage(bitmap, b.sx, b.sy, b.sw, b.sh, 0, 0, b.width, b.height);
        const blob = await new Promise<Blob | null>((done) => out.toBlob(done, "image/webp", 0.92));
        if (!blob) throw Error();
        const result = new File([blob], "framed." + (blob.type === "image/webp" ? "webp" : "png"), { type: blob.type });
        await checkPhoto(result, false, target === "cover" ? 8 : 12);
        finish(result);
      } catch {
        const msg = get('[role="alert"]');
        msg.hidden = false;
        msg.textContent = "Couldn’t resize this image. Try a smaller size.";
        apply.disabled = false;
      }
    };
    try {
      document.body.append(dialog);
      dialog.showModal();
      reset(defaults[target]);
      canvas.focus();
    } catch (e) {
      dialog.remove();
      cancelAnimationFrame(frame);
      reject(e);
    }
  });
}
