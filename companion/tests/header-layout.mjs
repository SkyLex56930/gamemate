import {build} from "vite";
import react from "@vitejs/plugin-react";
import {createRequire} from "node:module";
import assert from "node:assert/strict";
const {chromium}=createRequire(import.meta.url)("playwright-core");
const bundle=await build({configFile:false,envDir:false,envPrefix:"DEMO_ONLY_",logLevel:"error",plugins:[react(),{
 name:"window",enforce:"pre",resolveId(id){if(id==="@tauri-apps/api/core")return "virtual:client"},
 load(id){if(id==="virtual:client")return 'export async function invoke(cmd){window.command=cmd;return {current_version:"1.0.43",update_available:true,latest_version:"fixture"}}'}
}],define:{'process.env.NODE_ENV':JSON.stringify('production')},build:{lib:{entry:"tests/header-layout.tsx",formats:["iife"],name:"Preview"},write:false,minify:true}});
const out=[bundle].flat().flatMap(v=>v.output);
const js=out.find(x=>x.type==="chunk").code;
const css=out.find(x=>x.fileName.endsWith(".css")).source;
const browser=await chromium.launch({executablePath:process.env.CHROMIUM || undefined,args:['--disable-gpu','--disable-dev-shm-usage']});
const errors=[];
try {
 const p=await browser.newPage({locale:"fr-FR",viewport:{width:1410,height:890}});
 p.setDefaultTimeout(4000);
 p.on("pageerror",err=>errors.push(err.message));
 await p.route("**/*",route=>{
  const u=new URL(route.request().url());
  if(u.host==="hushback.invalid" && u.pathname==="/")return route.fulfill({contentType:"text/html",body:'<!doctype html><meta charset="utf-8"><style>'+css+'</style><div id="root"></div><script>window.__TAURI_INTERNALS__={};'+js.replaceAll('</script','<\\/script')+'</script>'});
  if(u.host==="hushback.invalid" && u.pathname==="/collections/wave-frame.webp")return route.fulfill({path:"public"+u.pathname});
  if(u.host==="hushback.invalid" && /^\/hushback\/[A-Za-z0-9-]+\.(woff2|webp|svg)$/.test(u.pathname))return route.fulfill({path:"public"+u.pathname});
  errors.push(u.href);return route.abort();
 });
 await p.goto("https://hushback.invalid/");
 const at=s=>p.locator(s);
 const key=name=>p.getByRole("button",{name,exact:true});
 const click=name=>key(name).click();
 const expectAction=async value=>assert.deepEqual(await p.evaluate(()=>window.action),value);
 const menu=at(".hb-user-panel");
 const configure=async options=>p.evaluate(opts=>{window.configure(opts);return new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>done(true))))},options);
 await at(".hb-toolbar").waitFor();
 await p.evaluate(()=>document.fonts.ready);
 async function snap(name,h) {
   if(!process.env.QA_CAPTURE)return;
   await p.screenshot({path:"../"+name+".png",clip:{x:0,y:0,width:p.viewportSize().width,height:h}});
 }
 await p.waitForFunction(()=>window.command==="check_companion_update");
 await p.waitForFunction(()=>[...document.images].every(img=>img.naturalWidth>0));
 await at(".gm-update-center.has-update").waitFor();
 await snap("top",104);
 await click("Statut et raccourcis");
 await menu.waitFor();
 await p.evaluate(()=>document.getElementById("outside").style.opacity="0");
 await snap("account",570);
 await p.keyboard.press("Escape");await menu.waitFor({state:"hidden"});
 await p.evaluate(()=>document.activeElement?.blur());
 const face=at(".hb-user-profile .hb-user-face");
 assert.equal(await at(".hb-user-equipped").count(),0);
 await configure({frame:{class:"wave-frame",accent:"#ffda88"}});
 assert.equal(await face.innerText(),"N");
 await click("Statut et raccourcis");
 await menu.waitFor();
 for(const target of [face,at(".hb-user-cover .hb-user-face")]){
   const info=await target.evaluate(el=>({
     asset:getComputedStyle(el,"::after").backgroundImage,
     shimmer:getComputedStyle(el,"::before").animationName,
     dotAbove:Number(getComputedStyle(el.querySelector("i")).zIndex)>Number(getComputedStyle(el,"::before").zIndex),
     ratio:el.querySelector("span").offsetWidth/el.offsetWidth,
   }));
   assert(info.asset.includes("/collections/wave-frame.webp") && info.dotAbove && Math.abs(info.ratio-.81)<.02);
   assert.equal(info.shimmer,"hb-tide-sheen");
 }
 await p.keyboard.press("Escape");await menu.waitFor({state:"hidden"});
 await p.emulateMedia({reducedMotion:"reduce"});
 assert.equal(await face.evaluate(el=>getComputedStyle(el,"::before").animationName),"none");
 await p.emulateMedia({reducedMotion:"no-preference"});
 await configure({photo:"data:image/png;base64,AAAA"});
 await p.waitForFunction(()=>document.querySelector(".hb-user-profile .wave-frame > span")?.textContent==="N");
 await configure({photo:"/hushback/ghost.svg"});
 await p.waitForFunction(()=>document.querySelector(".hb-user-profile img")?.naturalWidth>0);
 const sections=["home","play","mates","squads","friends","messages","profile","moderation","shop","support","settings"];
 let count=0;
 for(const [width,height] of [[1050,700],[1051,700],[1100,768],[1152,780],[1280,720],[1366,768],[1440,900],[1920,1080],[820,680],[390,740]]){
  await p.setViewportSize({width,height});
  await configure({name:"UnPseudonymeBeaucoupPlusLongQueLaMoyenne",status:"dnd"});
  for(const section of sections){
   await configure({section});
   const result=await p.evaluate(()=>{
     const box=s=>document.querySelector(s).getBoundingClientRect();
     const page=document.querySelector(".hb-page-name strong");
     const outside=[".hb-toolbar-inner",".hb-toolbar-actions",".hb-user",".hb-chrome"].filter(q=> {
       const el=document.querySelector(q); return el.scrollWidth>el.clientWidth+1;
     });
     return {title:page.clientWidth>=page.scrollWidth-1, outside,
      collide:box(".hb-page-name").right>box(".hb-lookup").left || box(".hb-lookup").right>box(".hb-toolbar-actions").left,
      edge:box(".hb-user-toggle").right>innerWidth};
   });
   if(result.collide||result.outside.length||result.edge||(!result.title && width>=1050))throw Error(JSON.stringify({width,section,result}));
   count++;
   if(section==="mates"&&width===1051)await snap("minimum",94);
   if(section==="home"&&width===1050)await snap("compact",94);
   if(section==="home"&&width===1280)await snap("normal",94);
  }
  await click("Statut et raccourcis");
  await menu.waitFor();
  const box=await menu.boundingBox();
  assert(box.x>=0 && box.y+box.height<=height && box.x+box.width<=width);
  await p.keyboard.press("Escape");await menu.waitFor({state:"hidden"});
 }
 console.log(count+" layouts passed with frame");
 for(const ornament of ["frame-synergy","frame-first-steps","frame-void-crown","frame-neon-pulse"]){
   await configure({frame:{class:ornament,accent:"#90f3c7"}});
   assert.equal(await at(".hb-user-face."+ornament).count(),2);
   assert.equal(await face.evaluate(el=>getComputedStyle(el).borderTopColor),"rgb(144, 243, 199)");
 }
 await configure({frame:null,photo:null});
 assert.equal(await at(".hb-user-equipped").count(),0);
 assert.equal(await face.evaluate(el=>getComputedStyle(el,"::after").backgroundImage),"none");
 console.log("Frame, initial, photo, motion, status indicator and removal passed");
 await p.setViewportSize({width:1280,height:800});
 await configure({name:"Nova",status:"online",section:"home"});
 await click("Ouvrir la recherche");await expectAction("search");
 await click("Paramètres");await expectAction({section:"settings"});
 await at(".hb-user-profile").click();await expectAction({section:"profile"});
 await at(".hb-user-toggle").focus();await p.keyboard.press("Enter");
 await menu.waitFor();await p.waitForFunction(()=>document.activeElement?.textContent==="En ligne");
 await p.keyboard.press("ArrowDown");
 assert.equal(await p.evaluate(()=>document.activeElement?.textContent),"Absent");
 await p.keyboard.press("End");
 assert.equal(await p.evaluate(()=>document.activeElement?.textContent),"Réglages audio");
 await p.keyboard.press("Control+k");await menu.waitFor({state:"hidden"});
 await click("Statut et raccourcis");await at("#outside").click();await menu.waitFor({state:"hidden"});
 for(const [name,value] of [["Absent","away"],["Ne pas déranger","dnd"],["Invisible","invisible"],["En ligne","online"]]){
   await click("Statut et raccourcis");await click(name);await menu.waitFor({state:"hidden"});
   await expectAction(value);assert.equal(await at(".hb-user-profile small").textContent(),name);
 }
 await p.evaluate(()=>window.fail=true);await click("Statut et raccourcis");await click("Invisible");
 await at(".hb-user-panel [role=alert]").waitFor();assert.equal(await at(".hb-user-profile small").textContent(),"En ligne");
 await p.keyboard.press("Escape");await menu.waitFor({state:"hidden"});
 for(const [name,value] of [["Mes objets",{section:"profile",profileTab:"library"}],["Confidentialité",{section:"profile",profileTab:"privacy"}],["Réglages audio",{section:"settings",setting:"audio"}]]){
   await click("Statut et raccourcis");await click(name);await menu.waitFor({state:"hidden"});await expectAction(value);
 }
 await at(".gm-update-trigger").click();await click("Mettre à jour maintenant");
 assert.equal(await p.evaluate(()=>window.command),"install_companion_update");
 await p.keyboard.press("Escape");
 await configure({signedIn:false,name:"Guest"});
 assert.equal(await at(".hb-user-toggle").count(),0);
 await click("Se connecter");await expectAction("login");
 await configure({loading:true});assert.equal(await at(".hb-user-login").count(),0);
 for(const [name,value] of [["Réduire","minus"],["Agrandir ou restaurer","maximize"],["Fermer","close"]]){await click(name);await expectAction(value)}
 await at(".hb-chrome-name").click();await expectAction("drag");
 await at(".hb-chrome-name").dblclick();await expectAction("maximize");
 assert.deepEqual(errors,[]);
 console.log("Passed window actions, keyboard, guest, status sync/error, shortcuts and update handoff.");
} finally { await browser.close(); }
