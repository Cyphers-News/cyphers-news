import test from "node:test";
import assert from "node:assert/strict";
import {frameRect} from "../../src/lib/uploads/frame.ts"
import {isEmoji} from "../../src/lib/community/is-emoji.ts"

test("cropping stays inside the original and never upscales",()=>{
 for(const [w,h] of [[100,100],[430,2120],[5020,2800],[1536,2048]]){
  for(const ratio of [1,3,16/9,9/16,w/h,.8]){
   for(const zoom of [1,1.5,5]){
    for(const x of [-1,0,.5,1,2]){
     const b=frameRect(w,h,ratio,zoom,x,1-x,1600)
     assert.ok(b.sx>=0&&b.sy>=0&&b.sx+b.sw<=w+1e-6&&b.sy+b.sh<=h+1e-6)
     assert.ok(Math.max(b.width,b.height)<=1600&&b.width<=w&&b.height<=h)
     assert.ok(Math.abs(b.sw/b.sh-ratio)<1e-6)
    }
   }
  }
 }
})
test("avatar framing follows the drag and output size",()=>{
 assert.deepEqual(frameRect(1600,900,1,1,1,0,512),{sx:700,sy:0,sw:900,sh:900,width:512,height:512})
 assert.deepEqual(frameRect(1600,900,1,2,.5,.5,256),{sx:575,sy:225,sw:450,sh:450,width:256,height:256})
})
test("emoji reactions accept one combined emoji",()=>{
 for(const e of ["❤️‍🔥","👩🏽‍💻","💚","🇬🇧","1️⃣","🙂‍↔️"])assert.ok(isEmoji(e))
 for(const e of ["","abc","❤️🔥","hello🔥","<p>"])assert.ok(!isEmoji(e))
})

test("Sync picker includes searchable Unicode reactions without the brain", async () => {
  const { default: catalog } = await import("../../src/lib/community/emoji.json", { with: { type: "json" } });
  const entries = Object.values(catalog).flat();
  const glyphs = new Set(entries.map(([emoji]) => emoji));
  assert.equal(entries.length, glyphs.size);
  assert.ok(glyphs.size > 3900);
  assert.ok(!glyphs.has("🧠"));
  for (const e of ["👩🏽‍💻","🇬🇧","🦋","🫶","❤️‍🔥"]) assert.ok(glyphs.has(e));
  for (const [e, name] of entries) assert.ok(name && isEmoji(e), e);
});
