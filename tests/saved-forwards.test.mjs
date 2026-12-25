import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import ts from "typescript";
import { dexForward } from "../src/app/(site)/dex/forward.ts";

test("every old /dex address goes to the tab it meant", () => {
  const to = (query) => {
    const asked = {};
    for (const [k, v] of new URLSearchParams(query)) asked[k] = k in asked ? [asked[k], v].flat() : v;
    return dexForward(asked);
  };
  assert.equal(to(""), "/almanac");
  assert.equal(to("tab=log"), "/diary?tab=log");
  assert.equal(to("tab=numbers"), "/diary?tab=numbers");
  assert.equal(to("tab=diary"), "/diary");
  assert.equal(to("view=diary"), "/diary");
  assert.equal(to("view=cyphers"), "/almanac?view=cyphers");
  // what it does not know, and one asked twice
  assert.equal(to("tab=else&view=else"), "/almanac");
  assert.equal(to("tab=numbers&tab=log"), "/diary?tab=numbers");
});

test("nothing an old address carries can send anyone off the site", () => {
  for (const bad of ["//elsewhere.test", "https://elsewhere.test", "/\\elsewhere.test"]) assert.equal(dexForward({ tab: bad, view: bad }), "/almanac");
});

/** The Log's own page, run as it is written up to its first forward (it reads the account, so it cannot be loaded here). */
async function logSends(asked) {
  const page = readFileSync("src/app/(site)/log/page.tsx", "utf8");
  const body = page.slice(page.indexOf("async function LegionContent("));
  const { outputText } = ts.transpileModule(body, { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext, jsx: ts.JsxEmit.React } });
  const sent = [];
  const run = vm.runInNewContext(outputText + "\nLegionContent", {
    redirect: (to) => {
      sent.push(to);
      throw new Error("sent on");
    },
    supabaseServer: async () => ({ auth: { getClaims: async () => ({ data: null }) } }),
    React: { createElement: () => null },
    LegionView: null,
  });
  await run({ searchParams: Promise.resolve(asked) }).catch((e) => {
    if (e.message !== "sent on") throw e;
  });
  return sent[0] ?? null;
}

test("the Log's old tabs go to Saved, and the Log itself stays", async () => {
  assert.equal(await logSends({ tab: "mine" }), "/saved?view=published");
  assert.equal(await logSends({ tab: "saved" }), "/saved?view=bookmarks");
  assert.equal(await logSends({ tab: "saved", saved: "own" }), "/saved?view=history");
  assert.equal(await logSends({}), null);
  assert.equal(await logSends({ tab: "today" }), null);
});
