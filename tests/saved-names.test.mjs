import test from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync, statSync } from "node:fs";
import ts from "typescript";

/*
 * Each part of Saved has one name: the public pages are the
 * Index, a member's own number book is My numbers, and the Dex, the Diary and
 * the Almanac are names a reader never meets. The code keeps them (files,
 * addresses, tables), so only what can be read counts here: the texts in the
 * code, not its comments, imports or names.
 */
const OLD = /\b(Dex|Diary|Almanac)\b/;
const AREA = [
  "src/lib/nav.ts",
  "src/components/TopBar.tsx",
  "src/components/CalcTopBar.tsx",
  "src/components/nav",
  "src/components/dex",
  "src/components/legion/SavedList.tsx",
  "src/components/log/LogView.tsx",
  "src/components/community/SavePhrase.tsx",
  "src/components/community/MemberRuntime.tsx",
  "src/components/community/ui.tsx",
  "src/app/(site)/saved",
  "src/app/(site)/diary",
  "src/app/(site)/almanac",
  "src/app/(site)/dex",
  "src/app/(site)/log",
  "src/app/desktop",
  "public/calc/tour.js",
];
const files = (path) => (statSync(path).isDirectory() ? readdirSync(path).flatMap((f) => files(`${path}/${f}`)) : /\.(tsx?|js)$/.test(path) ? [path] : []);

/** Every piece of text in a file that could end up on a page. */
function texts(file, code = readFileSync(file, "utf8")) {
  const source = ts.createSourceFile(file, code, ts.ScriptTarget.ES2022, true, file.endsWith(".js") ? ts.ScriptKind.JS : ts.ScriptKind.TSX);
  const found = [];
  const walk = (node) => {
    if (ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) return;
    if (ts.isStringLiteralLike(node) || ts.isJsxText(node) || ts.isTemplateHead(node) || ts.isTemplateMiddle(node) || ts.isTemplateTail(node)) found.push(node.text.trim());
    ts.forEachChild(node, walk);
  };
  walk(source);
  return found.filter(Boolean);
}

test("no text of Saved, the Index or the menus says Dex, Diary or Almanac", () => {
  const all = AREA.flatMap(files);
  assert.ok(all.length > 40, `${all.length} files`);
  const old = all.flatMap((file) => texts(file).filter((t) => OLD.test(t)).map((t) => `${file}: ${t.slice(0, 80)}`));
  assert.deepEqual(old, []);
});

test("nor does what a phone or a computer shows of the installed site", () => {
  for (const [key, value] of Object.entries(JSON.parse(readFileSync("public/manifest.json", "utf8")))) assert.doesNotMatch(JSON.stringify(value), OLD, key);
});

test("the scan reads what is in quotes, in templates and between tags, and leaves the code's own names alone", () => {
  const code = 'import { Dex } from "./Dex";\n// the Dex\nexport const Almanac = (n: number) => <Dex title={`${n} in the Diary`} name="My numbers">Your Dex</Dex>;';
  assert.deepEqual(texts("a.tsx", code).filter((t) => OLD.test(t)), ["in the Diary", "Your Dex"]);
});
