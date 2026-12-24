import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";

test("Void reuses one glow, retints on demand and skips hidden frames", () => {
  const src = readFileSync("public/calc/coderain.js", "utf8");
  let gradients = 0,
    draws = 0,
    hue = 20;
  const brush = {
    clearRect() {},
    fillRect() {},
    createRadialGradient() {
      gradients++;
      return { addColorStop() {} };
    },
  };
  const doc = {
    hidden: false,
    createElement: () => ({ getContext: () => brush }),
  };
  const c = vm.createContext({
    document: doc,
    ctx: {
      fillRect() {},
      drawImage() {
        draws++;
      },
    },
    w: 1200,
    h: 800,
    coderainReducedMotion: true,
    coderainSpeedMul: 1,
    getCodeRainColor: () => ({ h: hue, s: 50 }),
  });
  vm.runInContext(src.slice(src.indexOf("// ---- space "), src.indexOf("function rndInt(")), c);
  c.coderainStars = Array.from({ length: 500 }, () => ({
    x: 0,
    y: 0,
    z: 1,
    tw: 0,
  }));
  c.matrixSpace();
  c.matrixSpace();
  assert.equal(draws, 1000);
  assert.equal(gradients, 1);
  hue = 80;
  c.matrixSpace();
  assert.equal(gradients, 2);
  doc.hidden = true;
  c.matrixSpace();
  assert.equal(draws, 1500);
});

test("calculator and site both cycle through Snow, Void and Decode in order", () => {
  const src = readFileSync("public/calc/coderain.js", "utf8");
  const c = vm.createContext({ coderainStyle: "matrix", optMatrixCodeRain: true, toggleCodeRain() {} });
  vm.runInContext(src.slice(src.indexOf("function toggleCodeRainBtn()")), c);
  const styles = [];
  for (let i = 0; i < 6; i++) {
    styles.push(c.optMatrixCodeRain ? c.coderainStyle : "off");
    c.toggleCodeRainBtn();
  }
  assert.deepEqual(styles, ["matrix", "off", "snow", "space", "new", "ccru"]);
  assert.equal(c.coderainStyle, "matrix");
  assert.equal(c.optMatrixCodeRain, true);
  const store = readFileSync("src/components/rain-store.ts", "utf8");
  const order = JSON.parse(store.match(/RAIN_CYCLE: RainStyle\[\] = (\[.*?\]);/)[1]);
  assert.deepEqual(
    order,
    styles.map((s) => (s === "new" ? "decode" : s)),
  );
});

test("Snow caches the glow, runs over wallpaper and pauses behind panels and in hidden tabs", () => {
  const src = readFileSync("public/calc/coderain.js", "utf8");
  let fills = 0,
    draws = 0,
    hue = 20,
    panel = false,
    wallpaper = false;
  const brush = {
    beginPath() {},
    arc() {},
    fill() {
      fills++;
    },
  };
  const document = {
    hidden: false,
    createElement: () => ({ getContext: () => brush }),
    documentElement: { hasAttribute: (k) => wallpaper && k === "data-wallpaper" },
    getElementById: () => ({ hasAttribute: (k) => panel && k === "data-page" }),
  };
  const c = vm.createContext({
    document,
    ctx: {
      clearRect() {},
      drawImage() {
        draws++;
      },
    },
    coderainStyle: "snow",
    w: 500,
    h: 500,
    coderainReducedMotion: false,
    coderainSpeedMul: 1,
    getCodeRainColor: () => ({ h: hue, s: 80 }),
    coderainFlakes: Array.from({ length: 100 }, () => ({ x: 1, y: 1, r: 1, sway: 1, v: 1, phase: 0, a: 1 })),
  });
  vm.runInContext(
    src.slice(src.indexOf("var snowSprite"), src.indexOf("// ---- space ")) + src.match(/function matrix\(\) \{[^]*?\n}/)[0],
    c,
  );
  c.matrix();
  c.matrix();
  assert.equal(fills, 1);
  panel = true;
  c.matrix();
  panel = false;
  wallpaper = true;
  c.matrix();
  assert.equal(draws, 300);
  wallpaper = false;
  document.hidden = true;
  c.matrix();
  assert.equal(draws, 300);
  document.hidden = false;
  hue = 80;
  c.matrix();
  assert.equal(fills, 2);
  assert.equal(draws, 400);
});

test("phone switch stops the calculator loop and restores its style without changing desktop settings", () => {
  const src = readFileSync("public/calc/coderain.js", "utf8");
  const canvas = { style: {} };
  const dataset = { mobileRain: "off" };
  let running = false;
  const c = vm.createContext({
    document: { documentElement: { dataset }, getElementById: () => canvas },
    optMatrixCodeRain: true, coderainStyle: "space", code_rain: 1,
    clearInterval() { running = false; }, setInterval() { running = true; return 1; },
    matrix() {}, initCodeRain() {}, coderainFrameInterval() { return 50; },
    updateCodeRainToggleBtn() {}, coderainApplyBackdrop() {},
  });
  vm.runInContext(src.slice(src.indexOf("function coderainRunning()"), src.indexOf("// \"Background\" is too long")), c);
  c.toggleCodeRain();
  assert.equal(canvas.style.display, "none");
  assert.equal(c.optMatrixCodeRain, true);
  dataset.mobileRain = "on";
  c.toggleCodeRain();
  assert.equal(running, true);
  assert.equal(c.coderainStyle, "space");
  c.optMatrixCodeRain = false;
  delete dataset.mobileRain;
  c.toggleCodeRain();
  assert.equal(running, false);
});
