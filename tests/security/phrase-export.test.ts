import { test } from "node:test";
import assert from "node:assert/strict";
import { verifiedEntries, lineFor } from "../../src/lib/moderation/phrase-export.ts";

test("only complete live lines clear the export queue and edits take precedence", () => {
  const batch = [
    { phrase: "a word", final_text: null },
    { phrase: "hello", final_text: "Hello AI 📖" },
    { phrase: "a", final_text: null },
    { phrase: "a word", final_text: "Something else" },
  ];
  assert.deepEqual(verifiedEntries(batch, "CREATE_GEMATRO_DB\r\nA Word\r\nHello AI 📖"), batch.slice(0, 2));
  assert.deepEqual(verifiedEntries(batch, "CREATE_GEMATRO_DB\nhello"), []);
  assert.equal(lineFor({ phrase: "a  test-case AI", final_text: null }), "A  Test-Case AI");
  assert.throws(() => verifiedEntries(batch, "<html>\na word"));
});
