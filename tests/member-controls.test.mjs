import test from "node:test";
import assert from "node:assert/strict";
import vm from "node:vm";
import { readFileSync } from "node:fs";
import ts from "typescript";

const source = (name) => readFileSync("src/components/" + name, "utf8");

test("draft shortcut waits for calculator auth and is removed on sign-out", () => {
  const top = source("CalcTopBar.tsx");
  const gate = top.match(/const canReview = .*?;/)[0];
  const start = top.indexOf(
    'useEffect(() => {\n    const button = document.getElementById("logDraftBtn")',
  );
  const effect = top.slice(
    start,
    top.indexOf("}, [canReview]);", start) + "}, [canReview]);".length,
  );
  const button = {
    hidden: true,
    addEventListener() {},
    removeEventListener() {},
  };
  assert.match(
    source("calculator/markup.ts"),
    /<button hidden [^>]*id="logDraftBtn"/,
  );
  const render = (auth) =>
    vm.runInNewContext(gate + effect, {
      document: { getElementById: () => button },
      useCalcAuth: () => auth,
      useEffect: (fn) => fn(),
    });
  render(undefined);
  assert.equal(button.hidden, true);
  render({ signedIn: false });
  assert.equal(button.hidden, true);
  const cleanup = render({ signedIn: true });
  assert.equal(button.hidden, false);
  cleanup();
  render({ signedIn: false });
  assert.equal(button.hidden, true);
});

test("guests have no wallpaper picker or active backdrop", () => {
  const code = ts.transpileModule(source("PersonalMedia.tsx"), {
    compilerOptions: {
      target: ts.ScriptTarget.ES2022,
      module: ts.ModuleKind.CommonJS,
      jsx: ts.JsxEmit.ReactJSX,
    },
  }).outputText;
  const api = {};
  const hooks = {
    useState: (value) => [value, () => {}],
    useRef: () => ({}),
    useEffect: (fn) => fn(),
  };
  const session = { userId: null, status: "out" };
  vm.runInNewContext(code, {
    exports: api,
    require: (name) =>
      name === "next/navigation" ? {usePathname:()=>"/"} : name === "react"
        ? hooks
        : name === "./session-store"
          ? { useSession: () => session }
          : name === "react/jsx-runtime"
            ? { jsx: () => true, jsxs: () => true }
            : {},
    window: {}, document: { documentElement: {} },
  });
  assert.equal(api.MediaPicker({ kind: "wallpaper" }), null);
  assert.equal(api.PersonalBackground({ children: "site" }), "site");
});

test("new activity glows independently, pauses in the background and clears per feed", async () => {
  const code = ts.transpileModule(source("community/use-feed-glow.ts"), {
    compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS },
  }).outputText;
  const api = {}, seen = new Map(), glow = new Set();
  const data = {sync_at:null,log_at:null};
  let poll, cleanup;
  const window = {setInterval(fn){poll=fn},addEventListener(){},removeEventListener(){}};
  const document = {hidden:false,addEventListener(){},removeEventListener(){},documentElement:{
    toggleAttribute(key,on){if(on)glow.add(key);else glow.delete(key)},
    removeAttribute(key){glow.delete(key)}
  }};
  vm.runInNewContext(code,{exports:api,window,document,clearInterval(){},
    localStorage:{getItem:k=>seen.get(k)??null,setItem:(k,v)=>seen.set(k,v)},
    require:()=>({useSession:()=>({userId:"member"}),useEffect:fn=>{cleanup=fn()},
      supabaseBrowser:()=>({rpc:()=>({single:async()=>({data})})})})
  });
  const visit=async path=>{cleanup?.();api.useFeedGlow(path);await new Promise(resolve=>setImmediate(resolve))};
  await visit("/");
  assert.equal(glow.size,0);
  document.hidden=true;
  data.sync_at=data.log_at="2026-12-20T12:00:00Z";
  await poll();
  assert.equal(glow.size,0);
  document.hidden=false;
  await poll();
  assert.equal(glow.size,2);
  await visit("/sync");
  assert.deepEqual([...glow],["data-new-log"]);
  await visit("/log");
  await visit("/");
  assert.equal(glow.size,0);
  cleanup();
});

test("Lodge Enter creates paragraphs, with explicit send shortcut and IME protection", () => {
  const body = source("community/ui.tsx").split("export function Composer(")[1].split("export function Confirm(")[0];
  const code = ts.transpileModule("export function Composer("+body, {
    compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX},
  }).outputText;
  const api = {};
  const jsx = (tag,props)=>({tag,...props});
  vm.runInNewContext(code,{exports:api,miniBtn:"",require:()=>({jsx,jsxs:jsx}),
    useRef:()=>({current:null}),useEffect:()=>{},useState:(v)=>[v,()=>{}],roomBeside:(_gif,max)=>max});
  const find=(node,tag)=>node?.tag===tag?node:[node?.children].flat().filter(c=>c?.tag).map(c=>find(c,tag)).find(Boolean);
  let sent=0;
  function enter(multiline,opts={},busy=false){
    const box=find(api.Composer({multiline,value:"hello",max:2000,onSend:()=>sent++,busy}),"textarea");
    let prevented=false;
    box.onKeyDown({key:"Enter",nativeEvent:{},...opts,preventDefault:()=>{prevented=true}});
    return prevented;
  }
  assert.equal(enter(true),false);
  assert.equal(enter(true,{metaKey:true,nativeEvent:{isComposing:true}}),false);
  assert.equal(sent,0);
  assert.equal(enter(true,{ctrlKey:true}),true);
  assert.equal(enter(true,{metaKey:true}),true);
  enter(true,{ctrlKey:true},true);
  assert.equal(sent,2);
  assert.equal(enter(false),true);
  assert.equal(enter(false,{shiftKey:true}),false);
  assert.equal(sent,3);
});

test("Calculator rankings use only the member's numeric entries", () => {
  const src=source("dex/PersonalNumbers.tsx");
  const code=ts.transpileModule(src,{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX}}).outputText;
  const api = {};
  let entries = [];
  const jsx=(tag,props)=>typeof tag==="function"?tag(props):({tag,...props});
  vm.runInNewContext(code,{
    exports:api,localStorage:{getItem(k){assert.equal(k,"cyphers.dex.counts.me");return JSON.stringify(entries)}},
    require:()=>({jsx,jsxs:jsx,default:{},useMemo:f=>f(),useState:()=>[null,()=>{}],useSession:()=>({userId:"me",status:"in"}),useSyncExternalStore:(_,get)=>get()}),
  });
  assert.doesNotMatch(JSON.stringify(api.PersonalNumbers()),/333/);
  entries=[{n:17,count:1},{n:21,count:4}];
  const result=JSON.stringify(api.PersonalNumbers());
  assert.ok(result.includes("21") && result.indexOf("21")<result.indexOf("17"));
});

test("calculator and standalone bell count social activity, refresh on panel reads and ignore stale polls", async () => {
  const code = ts.transpileModule(source("community/badges-store.ts"), {
    compilerOptions: {target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS},
  }).outputText;
  const api = {}, events = new Map();
  let count = 1, slow;
  const window = {addEventListener:(k,f)=>events.set(k,f),removeEventListener:k=>events.delete(k)};
  const document = {...window,visibilityState:"visible"};
  const unread = async () => 0;
  vm.runInNewContext(code,{exports:api,window,document,setInterval(){return 1},clearInterval(){},
    require:()=>({useSession:()=>({userId:"member"}),inbox:()=>[],useSyncExternalStore:(_,snap)=>snap(),
      chat:{unread},friends:{requests:async()=>[{asked_at:"2026-12-20T12:00:00Z"}]},notifications:{forum:{unread},phrase:{unread}},
      socialNotices:{unread:()=>count===-1?new Promise(resolve=>{slow=resolve}):Promise.resolve(count)}})
  });
  api.badges.start("member");
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(api.useBadges().social,1);
  assert.equal(api.useBadges().requests,1);
  api.seeRequests("member",["2026-12-20T12:00:00Z"]);
  count=-1;
  const earlier=events.get("visibilitychange")();
  count=0;
  await events.get("cyphers:refresh-unread")();
  slow(3); await earlier;
  assert.equal(api.useBadges().social,0);
  assert.equal(api.useBadges().requests,0);
  api.badges.stop();
  assert.equal(events.size,0);
});

test("new personal shortcuts clear independently and are scoped to the member", () => {
  const code=ts.transpileModule(source("community/use-personal-glow.ts"),{
    compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS},
  }).outputText;
  const api={}, seen=new Map(), glow=new Set(), handlers=new Map();
  let cleanup;
  const window={addEventListener:(k,f)=>handlers.set(k,f),removeEventListener:k=>handlers.delete(k)};
  const document={...window,documentElement:{toggleAttribute:(k,v)=>v?glow.add(k):glow.delete(k),removeAttribute:k=>glow.delete(k)}};
  const list=()=>({items:[],all(){return this.items},subscribe(fn){this.fn=fn;return ()=>{}}});
  const savedPhrases=list(),dex=list(),kept=list();
  vm.runInNewContext(code,{exports:api,window,document,setInterval(){},clearInterval(){},
    localStorage:{getItem:k=>seen.get(k)??null,setItem:(k,v)=>seen.set(k,v)},
    require:()=>({useSession:()=>({userId:"member"}),useEffect:fn=>{cleanup=fn()},savedPhrases,dex,kept})
  });
  const visit=path=>{cleanup?.();api.usePersonalGlow(path)};
  visit("/");
  assert.equal(glow.size,0);
  savedPhrases.items=[{added:new Date().toISOString()}];savedPhrases.fn();
  kept.items=[{updated:new Date().toISOString()}];kept.fn();
  handlers.get("cyphers:dex-entered")();
  assert.equal(glow.size,3);
  visit("/saved");visit("/calendar");
  assert.deepEqual([...glow],["data-new-dex"]);
  visit("/almanac");visit("/");
  assert.equal(glow.size,0);
  assert.ok([...seen.keys()].every(k=>k.startsWith("cyphers.seen.member.")));
  cleanup();
});

test("opening a visible inbox acknowledges once, preserving friend actions and subsequent arrivals", async () => {
  const panel = source("chat/NotificationsPanel.tsx");
  const block = panel.slice(panel.indexOf("  const acknowledged ="),panel.indexOf("  const group = (it:"));
  const calls = [];
  let items = [{kind:"friend",pending:true,read:false,at:"2026-12-20T12:00:00Z"},{kind:"social",read:false}];
  let visible;
  const document={hidden:true,addEventListener:(_,fn)=>{visible=fn},removeEventListener(){}};
  const record=name=>async()=>calls.push(name);
  vm.runInNewContext(ts.transpileModule(block,{compilerOptions:{target:ts.ScriptTarget.ES2022}}).outputText,{
    document,full:true,userId:"member",error:null,items,useRef:()=>({current:null}),useEffect:fn=>fn(),useCallback:fn=>fn,
    notifications:{phrase:{markAll:record("phrase")},forum:{markAll:record("forum")}},
    socialNotices:{markRead:record("social")},badges:{refresh:record("refresh")},
    seeRequests:record("requests"),readPreview:record("preview"),setItems:fn=>{items=fn(items)}
  });
  assert.equal(calls.length,0);
  document.hidden=false;
  visible();
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(items.length,2);
  assert.ok(items.every(i=>i.read));
  assert.ok(items[0].pending);
  items.push({kind:"social",read:false});
  visible();
  assert.equal(items.at(-1).read,false);
  assert.deepEqual(calls,["requests","preview","phrase","forum","social","refresh"]);
});

test("Story hearts load privately, toggle both ways and keep previews local", async () => {
  const file = source("social/StoryViewer.tsx");
  const { outputText } = ts.transpileModule(
    file.slice(file.indexOf("function HeartIcon("), file.indexOf("function Viewers(")),
    { compilerOptions: { jsx: ts.JsxEmit.React, target: ts.ScriptTarget.ES2022 } },
  );
  const calls = [];
  const states = [];
  let cursor, mounted;
  const render = vm.runInNewContext(outputText + "\nStoryHeart", {
    React: { createElement: (_, props) => props },
    previewFeedback: false,
    st: {},
    useState(value) {
      const i = cursor++;
      if (i >= states.length) states.push(value);
      return [states[i], next => { states[i] = next; }];
    },
    useEffect(effect) {
      if (!mounted) effect();
      mounted = true;
    },
    stories: { async heart(id, value) { calls.push([id, value]); return value ?? false; } },
  });
  function button(id = "live") {
    cursor = 0;
    return render({ id });
  }
  assert.equal(button().disabled, true);
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(button()["aria-pressed"], false);
  await button().onClick();
  assert.equal(button()["aria-label"], "Unlike story");
  await button().onClick();
  assert.equal(button()["aria-pressed"], false);
  states.length = 0;
  mounted = false;
  await button("sample-1").onClick();
  assert.equal(button("sample-1")["aria-pressed"], true);
  assert.deepEqual(calls, [["live", null], ["live", true], ["live", false]]);
});

test("Sync flag opens and dismisses a report for another member's post only", () => {
  const file = source("community/PostSafety.tsx");
  const hook = file.slice(file.indexOf("function usePostReport"), file.indexOf("type PhotoProps"));
  const { outputText } = ts.transpileModule(hook, {
    compilerOptions: { jsx: ts.JsxEmit.React, target: ts.ScriptTarget.ES2022 },
  });
  let open = null;
  let hidden = false;
  const session = { userId: "reader", status: "ready" };
  const render = vm.runInNewContext(outputText + "\nusePostReport", {
    React: { createElement: (type, props, ...children) => ({ type, props, children }) },
    ReportContent: "ReportContent",
    ReportPicture: "ReportPicture",
    useEffect: () => {},
    useRef: () => ({ current: null }),
    photoKey: (id, p) => id + p.id,
    isClip: (p) => p.extra?.kind === "clip",
    isHidden: () => hidden,
    change: (_, value) => { hidden = value; },
    s: {},
    useState: () => [open, (value) => { open = value; }],
    useSession: () => session,
  });
  const post = { id: "selected", user_id: "author" };
  const { flag: { children: [flag] }, reportForm } = render(post);
  assert.equal(reportForm, null);
  assert.equal(flag.props["aria-label"], "Report post");
  assert.deepEqual(flag.children.map((child) => child.type), ["svg"]);
  flag.props.onClick();
  const next = render(post);
  assert.equal(next.flag.children[0].props["aria-expanded"], true);
  assert.equal(next.reportForm.type, "ReportContent");
  assert.equal(next.reportForm.props.kind, "post");
  assert.equal(next.reportForm.props.target, post.id);
  next.reportForm.props.onDone();
  assert.equal(render(post).reportForm, null);
  const photo = { ...post, photo_url: "test.jpg" };
  const menu = (quoted = false) => {
    const closed = render(photo, quoted);
    assert.equal(closed.flag.children[1], false);
    closed.flag.children[0].props.onClick();
    const expanded = render(photo, quoted);
    assert.equal(expanded.reportForm, null);
    return expanded.flag.children[1].children.filter(Boolean);
  };
  const says = (items) => items.map((item) => item.children.flat().join(""));
  const options = menu();
  assert.deepEqual(says(options), ["Report post", "Report picture", "Hide picture"]);
  options[0].props.onClick();
  assert.equal(render(photo).reportForm.props.target, post.id);
  render(photo).reportForm.props.onDone();
  assert.equal(hidden, false);
  menu()[1].props.onClick();
  const picture = render(photo).reportForm;
  assert.equal(picture.type, "ReportPicture");
  assert.equal(picture.props.target, photo.user_id);
  assert.equal(picture.props.pictures[0].url, photo.photo_url);
  assert.equal(picture.props.pictures[0].post, post.id);
  assert.equal(hidden, true);
  picture.props.onDone();
  const quoted = menu(true);
  assert.deepEqual(says(quoted), ["Report picture", "Show picture"]);
  quoted[1].props.onClick();
  assert.equal(hidden, false);
  // a video: its post is what gets reported, and hiding hides the video
  const film = { ...photo, extra: { kind: "clip" } };
  const names = (quoted) => {
    open = null;
    render(film, quoted).flag.children[0].props.onClick();
    return says(render(film, quoted).flag.children[1].children.filter(Boolean));
  };
  assert.deepEqual(names(false), ["Report post", "Hide video"]);
  assert.deepEqual(names(true), ["Report video", "Hide video"]);
  session.userId = post.user_id;
  assert.equal(render(post).flag, null);
  session.userId = null;
  assert.equal(render(post).flag, null);
});

test("Sync tags follow selected members across edits, spaces, emoji and hashtags", () => {
  const code = ts.transpileModule(source("../lib/community/mentions.ts"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  });
  const exports = {};
  vm.runInNewContext(code.outputText, { exports });
  const { tagsFor, mentionQuery } = exports;
  assert.equal(mentionQuery("a@example", 9), null);
  assert.equal(mentionQuery("Hi @Paper O", 11).query, "Paper O");
  assert.equal(mentionQuery("Hi @Paper O", 7).start, 3);
  const chosen = [{ id: "a", name: "Paper Owl" }, { id: "b", name: "Paper" }];
  const tags = tagsFor("💚 @Paper Owl, #sync\n@Paper", chosen);
  assert.equal(tags.length, 2);
  assert.equal(tags[0].start, 2);
  assert.equal(tags[0].id, "a");
  assert.equal(tags[1].id, "b");
  assert.equal(tagsFor("@Paperback", chosen).length, 0);
  assert.equal(tagsFor("x@Paper", chosen).length, 0);
  assert.equal(tagsFor("@Paper", []).length, 0);
  assert.equal(tagsFor("New words @Paper", chosen)[0].start, 10);
});

test("Sync preserves the selected profile when a keyboard changes the case of a name", () => {
  const code = ts.transpileModule(source("../lib/community/mentions.ts"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  });
  const exports = {};
  vm.runInNewContext(code.outputText, { exports });
  const selected = [{ id: "abc", name: "TestOne" }];
  const [tag] = exports.tagsFor("@testone hello", selected);
  assert.equal(tag.id, "abc");
  assert.equal(tag.name, "testone");
  assert.equal(tag.start, 0);
  assert.equal(exports.tagsFor("@testone2", selected).length, 0);
});
