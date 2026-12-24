import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";

const read = (path) => readFileSync(path, "utf8");
test("desktop launches directly into the calculator with valid app icons", () => {
  const manifest = JSON.parse(read("public/manifest.json"));
  assert.equal(manifest.start_url, "/");
  assert.equal(manifest.display, "standalone");
  assert.equal(manifest.scope, "/");
  assert.equal(manifest.launch_handler.client_mode, "focus-existing");
  assert.match(read("src/app/layout.tsx"), /manifest: "\/manifest.json"/);
  for (const size of [192, 512]) {
    const icon = manifest.icons.find((item) => !item.purpose && item.sizes === size + "x" + size);
    const png = readFileSync("public" + icon.src);
    assert.equal(png.readUInt32BE(16), size);
    assert.equal(png.readUInt32BE(20), size);
  }
});

test("setup preserves the active tab and captures installation without prompting automatically", () => {
  assert.match(read("src/components/nav/Spine.tsx"), /href="\/desktop" target="_blank" rel="noopener"/);
  const capture = read("src/app/desktop/page.tsx").split("const capture = `")[1].split("`;")[0];
  const window = new EventTarget();
  vm.runInNewContext(capture, { window, Event });
  const event = new Event("beforeinstallprompt", { cancelable: true });
  window.dispatchEvent(event);
  assert.equal(window.cyphersInstall, event);
  assert.equal(event.defaultPrevented, true);
  window.dispatchEvent(new Event("appinstalled"));
  assert.equal(window.cyphersInstall, undefined);
  assert.equal(window.cyphersInstalled, true);
  const retry = new Event("beforeinstallprompt", { cancelable: true });
  window.dispatchEvent(retry);
  assert.equal(window.cyphersInstalled, undefined);
  assert.equal(window.cyphersInstall, retry);
});

test("embedded Matrix uses the preview dimensions, pauses when hidden and cleans up", async () => {
  const { default: ts } = await import("typescript");
  const { outputText } = ts.transpileModule(read("src/components/glyph-rain.ts"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  });
  const exports = {};
  let resize, pending, disconnected = false, still = false, painted = 0;
  const context = {
    setTransform() {}, clearRect() {}, fillRect() {}, fillText() { painted++; },
    getImageData: () => ({ data: [] }),
  };
  const canvas = { clientWidth: 480, clientHeight: 260, getContext: () => context };
  const document = Object.assign(new EventTarget(), {
    hidden: false, createElement: () => ({ getContext: () => context }),
  });
  vm.runInNewContext(outputText, {
    exports, document,
    window: { matchMedia: () => ({ matches: still }), removeEventListener() {} },
    getComputedStyle: () => ({ getPropertyValue: () => "monospace" }),
    requestAnimationFrame(fn) { pending = fn; return 1; },
    cancelAnimationFrame() { pending = undefined; },
    ResizeObserver: class {
      constructor(fn) { resize = fn; }
      observe() {}
      disconnect() { disconnected = true; }
    },
  });
  const start = () => exports.runGlyphRain(canvas, "matrix", 0.8, () => ({ rain: { speed: 1 } }), true);
  const stop = start();
  assert.equal(canvas.width, 480);
  assert.equal(canvas.height, 260);
  pending(100);
  assert.ok(painted > 3);
  canvas.clientWidth = 300;
  resize();
  assert.equal(canvas.width, 300);
  document.hidden = true;
  document.dispatchEvent(new Event("visibilitychange"));
  assert.equal(pending, undefined);
  document.hidden = false;
  document.dispatchEvent(new Event("visibilitychange"));
  assert.equal(typeof pending, "function");
  stop();
  assert.ok(disconnected);
  still = true;
  painted = 0;
  const cleanup = start();
  assert.ok(painted > 3);
  assert.equal(pending, undefined);
  cleanup();
});

test("private builds stay local even when the preview flag is enabled in production", async () => {
  const { default: ts } = await import("typescript");
  const { outputText } = ts.transpileModule(read("src/app/desktop/preview/[system]/route.ts"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  });
  const env = { NODE_ENV: "production", DESKTOP_LOCAL_PREVIEW: "1" };
  const exports = {};
  const files = [];
  vm.runInNewContext(outputText, {
    exports, Response, process: { env, cwd: () => "/repo" },
    require(id) {
      if (id === "node:path") return { join: (...args) => args.join("/") };
      if (id === "node:fs/promises") return { readFile: async (file) => {
        files.push(file);
        return new Uint8Array([1, 2, 3]);
      } };
      throw Error(id);
    },
  });
  const download = (system, host = "127.0.0.1:3124") =>
    exports.GET(new Request("http://localhost/", { headers: { host } }), { params: Promise.resolve({ system }) });
  assert.equal((await download("mac")).status, 404);
  env.NODE_ENV = "development";
  assert.equal((await download("windows", "localhost.example.org")).status, 404);
  assert.equal((await download("../private")).status, 404);
  env.DESKTOP_LOCAL_PREVIEW = "0";
  assert.equal((await download("mac")).status, 404);
  assert.deepEqual(files, []);
  env.DESKTOP_LOCAL_PREVIEW = "1";
  for (const platform of ["mac", "windows"]) {
    const res = await download(platform);
    assert.equal(res.status, 200);
    assert.equal(res.headers.get("cache-control"), "private, no-store");
    assert.match(res.headers.get("content-disposition"), /^attachment;/);
  }
  assert.deepEqual(files, [
    "/repo/.desktop-preview/Cyphers-Desktop-Mac.dmg",
    "/repo/.desktop-preview/Cyphers-Desktop-Windows-x64-Setup.exe",
  ]);
});

test("desktop calculator uses the real input without restoring or saving a workspace", () => {
  let started = false;
  const input = { value: "", dispatchEvent(event) {
    assert.equal(event.type, "input");
    assert.equal(this.value, "Cyphers");
    assert.ok(started);
  }};
  const loader = { style: {} };
  function jQuery(fn) { fn(); }
  jQuery.holdReady = () => {};
  const context = {
    Event, jQuery,
    document: { getElementById: id => ({ phraseBox: input, loader })[id] },
    initCalc() {
      assert.equal(context.runOnceRestoreCalcSet, false);
      context.saveCalcSettingsLocalStorage();
      started = true;
    },
    saveCalcSettingsLocalStorage() { assert.fail("saved demo to calculator"); },
  };
  vm.runInNewContext(read("public/calc/desktop-preview.js"), context);
  assert.equal(loader.style.display, "none");
  assert.equal(input.value, "Cyphers");
});
