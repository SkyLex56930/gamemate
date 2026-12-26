// Run from companion with playwright-core and a Chromium executable. All IPC and
// network boundaries are replaced. No credentials, account or native call required.
import { build } from "vite";
import react from "@vitejs/plugin-react";
import { createRequire } from "node:module";
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
const { chromium } = createRequire(import.meta.url)("playwright-core");
const stubs = {
  "@tauri-apps/api/event": `
  export async function listen(name,fn,{target}){
    if(target.kind!=="WebviewWindow")throw Error("missing target");
    const cb=e=>fn({payload:e.detail});
    const key=target.label+":"+name;
    window.addEventListener(key,cb);
    return ()=>window.removeEventListener(key,cb);
  }
  export async function emitTo(label,name,data){window.dispatchEvent(new CustomEvent(label+":"+name,{detail:structuredClone(data)}));}`,
  "@tauri-apps/api/core":
    'export async function invoke(cmd,data){if(cmd==="game_overlay_mode")window.modes.push(data.mode);}',
  "@tauri-apps/plugin-global-shortcut": `
   export async function register(keys,cb){for(const k of [keys].flat()){if(window.conflict&&k==="Shift+F2")throw Error("occupied");window.keys[k]=cb}}
   export async function unregister(keys){for(const k of [keys].flat())delete window.keys[k]}`,
  journey: "export const usePlayer=()=>window.$live;",
  supabase: `
  const users=["Ari","June","Syra","Orion","Renard très long 123456789012345678901","Bloqué"].map((display_name,i)=>({display_name,id:"p"+(i+1),avatar_url:null}));
  const data={friendships:users.map(u=>({requester_id:"p0",addressee_id:u.id})),profiles:users,
    conversations:[{user_a:"p0",user_b:"p1",id:"one"}],
    messages:[{id:"m",sender_id:"p1",created_at:"2026-01-01T10:00:00Z",body:"On joue ?"}]};
  const invites=[{invite_id:"request",squad_name:"Team Luna",sender_display_name:"June",game_name:"Partie du soir"}];
  export const supabase={
    from(k){return {select(){return this},eq(){return this},or(){return this},in(){return this},order(){return this},limit(){return this},then(cb){cb({data:data[k]})}}},
    async rpc(k,p){
      window.log.push([k,p]);
      if(k==="hb_peers_v33")return {data:p.ids.filter(id=>id!=="p6").map(player=>({player}))};
      if(k==="get_my_squad_state")return {data:{incoming_invites:invites,active_squad:{owner_id:"p0",max_members:6,members:[]}}};
      if(k==="get_presence_v15")return {data:users.map((u,i)=>({user_id:u.id,status:i<3?"online":"invisible"}))};
      if(k==="respond_to_squad_invite")invites.pop();
      if(k==="send_message"){if(window.deny)return {error:true};data.messages.unshift({id:"sent",body:p.p_body,sender_id:"p0",created_at:new Date().toISOString()})}
      return {data:{id:"one"}};
    }
  }`,
};
const bundle = await build({
  configFile: false,
  envDir: false,
  logLevel: "error",
  plugins: [
    react(),
    {
      name: "overlay-offline",
      enforce: "pre",
      resolveId(id) {
        const k = id.replace(/^.+\/lib\//, "");
        if (k in stubs) return "virtual:" + k;
      },
      load(id) {
        if (id.startsWith("virtual:")) return stubs[id.slice(8)];
      },
    },
  ],
  define: { "process.env.NODE_ENV": JSON.stringify("production") },
  build: {
    lib: { entry: "tests/overlay.tsx", formats: ["iife"], name: "Preview" },
    write: false,
    minify: true,
  },
});
const out = [bundle].flat().flatMap((v) => v.output);
const js = out.find((x) => x.type === "chunk").code;
const css = out.find((x) => x.fileName.endsWith(".css")).source;
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM || undefined,
  args: ["--disable-gpu", "--disable-dev-shm-usage"],
});
try {
  const p = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  p.setDefaultTimeout(4500);
  const errors = [];
  p.on("pageerror", (e) => {
    errors.push(e.message);
    console.error(e.message);
  });
  await p.route("**/*", (route) => {
    const url = new URL(route.request().url());
    if (url.host !== "overlay.invalid") return route.abort();
    if (url.pathname === "/")
      return route.fulfill({
        contentType: "text/html",
        body:
          '<!doctype html><meta charset="utf-8"><style>' +
          css +
          'html{background:#402552 url("/hushback/horizon.webp") center/cover}#main{position:absolute;left:40%;top:30%;width:260px}body:has(#deck) #main{display:none}</style><div id="main"></div><div id="root"></div><script>window.__TAURI_INTERNALS__={};window.log=[];window.modes=[];window.keys={};window.voices=[];for(const k of ["gamemate:voice-command","hb-direct-command"])window.addEventListener(k,e=>voices.push(e.detail));</script><script>' +
          js.replaceAll("</script", "<\\/script") +
          "</script>",
      });
    if (/^\/hushback\/[.\w-]+$/.test(url.pathname) && existsSync("public" + url.pathname))
      return route.fulfill({ path: "public" + url.pathname });
    return route.abort();
  });
  const click = (name) =>
    p
      .locator('[aria-label="' + name + '"]')
      .first()
      .click();
  const key = () =>
    p.evaluate(() => {
      for (const state of ["Pressed", "Pressed", "Released"]) keys["Shift+F2"]({ state });
    });
  const wait = (mode) => p.waitForFunction((mode) => modes.at(-1) === mode, mode);
  const voices = () => p.evaluate(() => voices);
  const active = () => p.waitForSelector("#social .identity");
  await p.goto("https://overlay.invalid/");
  await p.waitForFunction(() => Object.keys(keys).length === 3);
  assert.deepEqual(await p.evaluate(() => [!!keys["Shift+F2"], modes.length, log.length]), [false, 0, 0]);
  await click("Overlay interactif");
  await p.waitForFunction(() => !!keys["Shift+F2"]);
  assert.deepEqual(await p.evaluate(() => Object.keys(keys)), ["Shift+F2"]);
  await key();
  await wait("open");
  await active();
  assert.equal(await p.locator("#social .identity").count(), 5);
  assert.equal(
    await p
      .locator("#social")
      .innerText()
      .then((s) => s.includes("Bloqué")),
    false,
  );
  assert.match(await p.locator("#xp").innerText(), /Niveau 12/);
  const sizes = [
    [1920, 1080],
    [1366, 768],
    [1280, 720],
    [1024, 768],
    [960, 540],
    [800, 600],
    [420, 750],
    [1440, 900],
  ];
  for (const [width, height] of sizes) {
    await p.setViewportSize({ width, height });
    // A busy renderer may still be displaying the previous monitor layout after a fixed delay.
    await p.waitForFunction(([w,h]) => {
      const desk=document.querySelector("#deck")?.parentElement;
      const scale=Number(desk?.style.getPropertyValue("--z"));
      const room=parseFloat(desk?.style.getPropertyValue("--maxh")||"0")*scale;
      const top=w<=690?118:Math.round(h*.027+58*Math.min(1.15,Math.max(.82,w/1280))+19);
      return w===innerWidth && h===innerHeight && Math.abs(room-(h-top-19))<1;
    },[width,height]);
    await p.evaluate(async()=>{
      await document.fonts.ready;
      await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
    });
    const bad = await p.evaluate(() => {
      const nodes = Array.from(document.querySelectorAll(".window,#top>*"));
      const result = [];
      for (const [i, n] of nodes.entries()) {
        const a = n.getBoundingClientRect();
        if (
          a.x < 0 ||
          a.y < 0 ||
          a.right > innerWidth + 1 ||
          a.bottom > innerHeight + 1 ||
          n.scrollWidth > n.clientWidth + 3
        )
          result.push([n.id || n.className, a.toJSON(), n.scrollWidth, n.clientWidth]);
        for (const other of nodes.slice(i + 1)) {
          const b = other.getBoundingClientRect();
          if (
            Math.min(a.right, b.right) - Math.max(a.left, b.left) > 2 &&
            Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 2
          )
            result.push([n.id || n.className, other.id || other.className]);
        }
      }
      return result;
    });
    if (process.env.QA_CAPTURE && (width === 1440 || bad.length))
      await p.screenshot({ path: "../overlay-" + width + ".png" });
    assert.deepEqual(bad, [], "Geometry " + width + " " + JSON.stringify(bad));
  }
  await p.keyboard.press("m");
  await p.keyboard.press("s");
  assert.deepEqual(await voices(), [
    { action: "toggle-mute", channelId: "salon" },
    { action: "toggle-deafen", channelId: "salon" },
  ]);
  await p.locator(".search input").fill("Ari");
  await p.keyboard.type("ms");
  assert.equal((await voices()).length, 2);
  await p.locator(".search input").fill("");
  await click("Écrire à Ari");
  const input = p.locator(".msg-entry input");
  await input.click();
  await p.keyboard.type("salut mes amis");
  assert.equal((await voices()).length, 2);
  await p.evaluate(() => (window.deny = true));
  await p.keyboard.press("Enter");
  await p.waitForSelector("#toast");
  assert.equal(await input.inputValue(), "salut mes amis");
  await p.evaluate(() => (window.deny = false));
  await input.press("Enter");
  await p.waitForSelector(".mine");
  assert.equal(await input.inputValue(), "");
  assert.equal((await voices()).length, 2);
  await click("Retour");
  await click("Inviter Ari");
  await p.waitForFunction(() => log.some((v) => v[0] === "invite_to_squad"));
  await p.locator("#invitation .primary").click();
  await p.waitForFunction(() => log.some((v) => v[0] === "respond_to_squad_invite" && v[1].p_accept));
  await click("Réglages");
  await click("Mode performance");
  await p.keyboard.press("Escape");
  await p.waitForSelector(".fast #voice");
  await click("Épingler Progression");
  await p.locator(".xplink").click();
  await p.waitForSelector(".quest");
  const handle = p.locator("#voice h2");
  const pos = await handle.boundingBox();
  await p.mouse.move(pos.x + 5, pos.y + 6);
  await p.mouse.down();
  await p.mouse.move(pos.x + 180, pos.y + 100, { steps: 10 });
  await p.mouse.up();
  assert.ok((await handle.boundingBox()).x > pos.x + 100);
  await key();
  await wait("pin");
  assert.equal(await p.locator("#social,#invitation,.bubble,.controls,#top").count(), 0);
  assert.equal(await p.locator(".compact").count(), 2);
  await p.keyboard.press("m");
  await p.keyboard.press("s");
  assert.equal((await voices()).length, 2);
  await key();
  await wait("open");
  await active();
  await p.evaluate(() => paint("p0", "direct"));
  await p.getByText("Appel avec Ari").waitFor();
  await p.keyboard.press("m");
  await click("Quitter le vocal");
  assert.deepEqual((await voices()).slice(-2), [
    { action: "toggle-mute", callId: "appel" },
    { action: "leave", callId: "appel" },
  ]);
  await p.keyboard.press("Escape");
  await wait("pin");
  await p.evaluate(() => window.dispatchEvent(new CustomEvent("main:hb-overlay-dismiss")));
  await wait("hide");
  await key();
  await wait("open");
  await active();
  await p.evaluate(() => paint("p1", "none"));
  await wait("hide");
  await p.waitForFunction(() => !keys["Shift+F2"]);
  assert.equal(await p.locator("#deck").count(), 0);
  await p.evaluate(() => (window.conflict = true));
  await click("Overlay interactif");
  await p.getByText(/déjà utilisé/).waitFor();
  await p.getByText("Essayer l’overlay").click();
  await wait("open");
  await p.getByText("Aucun vocal en cours").waitFor();
  await click("Reprendre le jeu");
  await wait("return");
  assert.deepEqual(errors, []);
  console.log(
    "Overlay OK · 8 layouts, opt-in and conflict, shortcuts, privacy, chat, squad actions, direct calls, drag, pins, return and account switch",
  );
} finally {
  await browser.close();
}
