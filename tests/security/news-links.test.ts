import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { storyLink } from "../../src/lib/news/outlets.ts";

/** The feeds that are on another address than the stories in them. */
const STORIES: Record<string, string> = {
  "feeds.bbci.co.uk": "https://www.bbc.co.uk/news/articles/c0",
  "feeds.skynews.com": "https://news.sky.com/story/a-story-1",
};

test("every feed's own stories stay links in Notes on News", () => {
  const feeds = [...readFileSync("src/lib/news/headlines.ts", "utf8").matchAll(/url: "(https:\/\/[^"]+)"/g)].map((m) => m[1]);
  assert.ok(feeds.length > 40, "the feeds were not found in headlines.ts");
  for (const feed of feeds) {
    const story = STORIES[new URL(feed).hostname] ?? feed;
    assert.equal(storyLink(story), new URL(story).href, `${new URL(story).hostname} is not in lib/news/outlets.ts`);
  }
});

test("a note's headline links nowhere but to an outlet", () => {
  for (const link of [
    "https://attacker.example/login",
    "https://bbc.co.uk.attacker.example/news",
    "https://notbbc.co.uk/news",
    "https://www.bbc.co.uk@attacker.example/news",
    "https://www.bbc.co.uk:8443/news",
    "https://www.google.com/url?q=https://attacker.example",
    "https://sites.google.com/view/cyphers-login",
    "http://www.bbc.co.uk/news",
    "javascript:alert(1)//www.bbc.co.uk",
    "//www.bbc.co.uk/news",
    "",
  ])
    assert.equal(storyLink(link), null, link);
});
