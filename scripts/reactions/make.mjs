/*
 * Draws the moving reactions: scenes/*.js, frame by frame in a headless
 * Chrome, into public/reactions: <id>.webp (it moves), <id>-small.webp (the
 * same for the picker, half the size and half the frames) and <id>-still.webp
 * (it does not, for whoever asked for less movement).
 *   node scripts/reactions/make.mjs [id …]            all of them, or these
 *   … --look <folder>      a sheet of eight frames of each, to judge it by; writes nothing else
 *   … --gif <folder>       .gif files as well, for places that know no better
 *   … --port 9377          another debugging port, when two run at once
 * Fonts: the site's own, which next/font keeps under .next (run a build or the dev server first).
 */
import { spawn } from "node:child_process";
import { existsSync, globSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";

const HERE = fileURLToPath(new URL(".", import.meta.url));
const ROOT = join(HERE, "../..");
const OUT = join(ROOT, "public/reactions");
const FPS = 20;
const args = process.argv.slice(2);
const opt = (name) => (args.includes(name) ? args.splice(args.indexOf(name), 2)[1] : null);
const look = opt("--look");
const gif = opt("--gif");
const port = Number(opt("--port") ?? 9377);
const ids = args.length ? args : readdirSync(join(HERE, "scenes")).map((f) => f.replace(/\.js$/, ""));

/** The latin file of each of the site's fonts, by the rule that names it. */
function fonts() {
  const want = { "Bebas Neue": "Bebas", "Roboto Mono": "Mono", Montserrat: "Mont" };
  const got = {};
  for (const dir of [".next/static", ".next/dev/static"])
    for (const css of globSync("**/*.css", { cwd: join(ROOT, dir) }))
      for (const [, rule] of readFileSync(join(ROOT, dir, css), "utf8").matchAll(/@font-face\s*\{([^}]*)\}/g)) {
        const name = want[/font-family:\s*["']?([^;"']+)/.exec(rule)?.[1].trim()];
        const file = /url\(["']?([^)"']+)/.exec(rule)?.[1].split("/").pop();
        if (!name || got[name] || !/U\+(0-FF|00\?\?|0000-00FF|\?\?)/i.test(rule)) continue;
        const at = join(ROOT, dir, "media", file);
        if (existsSync(at)) got[name] = `@font-face{font-family:${name};font-weight:100 900;src:url(data:font/woff2;base64,${readFileSync(at).toString("base64")})}`;
      }
  if (Object.keys(got).length < 3) throw new Error("the site's fonts are not under .next: run a build or the dev server first");
  return Object.values(got).join("");
}

const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const dir = mkdtempSync(join(tmpdir(), "reactions-"));
const page = join(dir, "page.html");
const code = [readFileSync(join(HERE, "kit.js"), "utf8"), ...ids.map((id) => readFileSync(join(HERE, "scenes", `${id}.js`), "utf8"))].join("\n");
writeFileSync(page, `<!doctype html><meta charset="utf-8"><style>${fonts()}</style><b style="font-family:Bebas">A</b><b style="font-family:Mono">1</b><b style="font-family:Mont">a</b><script>${code}</script>`);
const chrome = spawn("/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", ["--headless=new", `--user-data-dir=${join(dir, "profile")}`, `--remote-debugging-port=${port}`, "--use-mock-keychain", "--no-first-run", "--disable-background-networking", `file://${page}`], { stdio: "ignore" });
try {
  let tab;
  for (let i = 0; i < 80 && !tab; i++) {
    await wait(200);
    try {
      tab = (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find((t) => t.type === "page" && t.url.startsWith("file:"));
    } catch {}
  }
  const ws = new WebSocket(tab.webSocketDebuggerUrl);
  await new Promise((r) => (ws.onopen = r));
  let n = 0;
  const back = new Map();
  ws.onmessage = (m) => {
    const d = JSON.parse(m.data);
    back.get(d.id)?.(d.result);
    back.delete(d.id);
  };
  const run = async (expression) => {
    const r = await new Promise((done) => {
      back.set(++n, done);
      ws.send(JSON.stringify({ id: n, method: "Runtime.evaluate", params: { expression, returnByValue: true, awaitPromise: true } }));
    });
    if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text);
    return r.result.value;
  };
  await run("document.fonts.ready.then(() => 1)");
  const frame = async (id, t) => Buffer.from((await run(`frame(${JSON.stringify(id)}, ${t}).toDataURL("image/png")`)).split(",")[1], "base64");
  mkdirSync(look ?? OUT, { recursive: true });
  if (gif) mkdirSync(gif, { recursive: true });
  for (const id of ids) {
    const { seconds, still } = await run(`({ seconds: SCENES[${JSON.stringify(id)}].seconds, still: SCENES[${JSON.stringify(id)}].still })`);
    if (look) {
      // eight moments, and the last and the first frame side by side under them, at the size it is seen
      const at = [0, 0.125, 0.25, 0.375, 0.5, 0.625, 0.75, 0.875];
      const cells = await Promise.all(at.map(async (t, i) => ({ input: await sharp(await frame(id, t)).resize(360, 225).png().toBuffer(), left: (i % 4) * 366, top: Math.floor(i / 4) * 231 })));
      const count = Math.round(seconds * FPS);
      const ends = await Promise.all([(count - 2) / count, (count - 1) / count, 0, 1 / count, still, still].map(async (t, i) => ({ input: await sharp(await frame(id, t)).resize(i === 5 ? 160 : 240, i === 5 ? 100 : 150).png().toBuffer(), left: i * 244, top: 462 })));
      await sharp({ create: { width: 1458, height: 616, channels: 3, background: "#26302a" } }).composite([...cells, ...ends]).jpeg({ quality: 84 }).toFile(join(look, `${id}.jpg`));
      console.log(id, "sheet");
      continue;
    }
    const count = Math.round(seconds * FPS);
    const frames = [];
    for (let i = 0; i < count; i++) frames.push(await frame(id, i / count));
    const delay = Array(count).fill(1000 / FPS);
    const moving = await sharp(frames, { join: { animated: true } }).webp({ loop: 0, delay, quality: 66, effort: 6, smartSubsample: true }).toBuffer();
    writeFileSync(join(OUT, `${id}.webp`), moving);
    const half = await Promise.all(frames.filter((_, i) => i % 2 === 0).map((f) => sharp(f).resize(200, 125).png().toBuffer()));
    writeFileSync(join(OUT, `${id}-small.webp`), await sharp(half, { join: { animated: true } }).webp({ loop: 0, delay: Array(half.length).fill(2000 / FPS), quality: 50, effort: 5, smartSubsample: true }).toBuffer());
    writeFileSync(join(OUT, `${id}-still.webp`), await sharp(await frame(id, still)).webp({ quality: 80, effort: 6 }).toBuffer());
    if (gif) writeFileSync(join(gif, `${id}.gif`), await sharp(frames, { join: { animated: true } }).gif({ loop: 0, delay, colours: 128, effort: 7, dither: 0.6 }).toBuffer());
    console.log(id, count, "frames", Math.round(moving.length / 1024), "KB");
  }
  ws.close();
} finally {
  chrome.kill();
  await wait(300);
  rmSync(dir, { recursive: true, force: true });
}
