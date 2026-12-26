import {build} from "vite";
import react from "@vitejs/plugin-react";
import {readFileSync} from "node:fs";
import assert from "node:assert/strict";
import {createRequire} from "node:module";
const {chromium}=createRequire(import.meta.url)("playwright-core");
const stub = `
let fn,id=0,row;
function start(incoming,mode){
 row={id:String(++id),status:"ringing",media_mode:mode,other_display_name:"Nova",other_user_id:"other",
 caller_id:incoming?"other":"me",callee_id:incoming?"me":"other",recipient_online_at_start:false,expires_at:new Date(Date.now()+30000).toISOString()};
}
window.ring=()=>{start(true,"video");fn({new:row})};
window.call=()=>window.dispatchEvent(new CustomEvent("gamemate:start-direct-call",{detail:{userId:"other",mode:"audio"}}));
export const supabase={
 from(){return this}, select(){return this}, or(){return this}, in(){return this}, order(){return this}, limit(){return {data:[]}},
 channel(){return this}, on(kind,args,handler){if(kind==="postgres_changes")fn=handler;return this},
 subscribe(){return this}, send(){},removeChannel(){},untrack(){},
 async rpc(method,args){
   if(method==="start_direct_call_v19")start(false,args.p_media_mode);
   if(method==="respond_direct_call_v16"){
     row.status=args.p_accept?"active":"declined"; if(args.p_accept)row.answered_at=new Date().toISOString();
   }
   if(method==="end_direct_call_v16"){row.status=row.status==="active"?"ended":"cancelled";row.ended_at=new Date().toISOString()}
   if(method==="submit_direct_call_feedback_v19")window.submitted=args;
   if(method==="heartbeat_direct_call_v22")return {data:"active"};
   return {data:{...row}};
 }
};
export const prepareNativeNotifications=()=>{}, showIncomingCallNotification=()=>{}, startCallRinging=()=>()=>{},
 createRtcConfig=()=>({}), supportsScreenShare=()=>true, supportsVideoCalls=()=>true, supportsVoiceCalls=()=>true,
 applyPreferredOutput=async()=>{}, createMicrophoneConstraints=()=>true, friendlyMediaError=()=>"erreur", readAudioDevicePreferences=()=>({});
`;
const built=await build({configFile:false,envDir:false,envPrefix:"DEMO_ONLY_",logLevel:"error",plugins:[react(),{
 name:"call-fixture",enforce:"pre",resolveId(id,from){
  if(from?.endsWith("DirectCallManager.tsx") && id.startsWith("../lib/") && !id.includes("offeredMedia"))return "virtual:fake"
 },load(id){ if(id==="virtual:fake")return stub}
}],define:{'process.env.NODE_ENV':JSON.stringify('production')},build:{lib:{entry:"tests/call-integration.tsx",formats:["iife"],name:"Fake"},write:false,minify:true}});
const out=[built].flat().flatMap(v=>v.output);
const js=out.find(x=>x.type==="chunk").code;
assert(!js.includes("supabase.co"));
const css=out.find(x=>x.fileName.endsWith(".css")).source;
const browser=await chromium.launch({executablePath:process.env.CHROMIUM || undefined,args:['--disable-gpu','--disable-dev-shm-usage']});
const errors=[];
try {
 const p=await browser.newPage({locale:"fr-FR",viewport:{width:1050,height:700}});
 p.setDefaultTimeout(4000);
 p.on("pageerror",err=>errors.push(err.message));
 await p.route("**/*",route=>{
  const u=new URL(route.request().url());
  if(u.host==="hushback.invalid" && u.pathname==="/")return route.fulfill({contentType:"text/html",body:'<!doctype html><meta charset="utf-8"><style>'+css+'</style><div id="root"></div><script>'+js.replaceAll('</script','<\\/script')+'</script>'});
  if(u.host==="hushback.invalid" && /^\/hushback\/[A-Za-z0-9-]+\.(woff2|webp|svg)$/.test(u.pathname))return route.fulfill({body:readFileSync("public"+u.pathname)});
  errors.push(u.href);return route.abort();
 });
 await p.goto("https://hushback.invalid/");
 const button=(name)=>p.getByRole("button",{name,exact:true});
 await p.locator("#leave").waitFor();
 await p.waitForFunction(()=>typeof window.call==="function");
 await p.evaluate(()=>window.call());
 await button("Annuler l’appel").click();
 await p.locator(".hb-call[data-state=end]").waitFor();
 await p.evaluate(()=>window.ring());
 await button("Accepter sans caméra").click();
 await button("Couper le microphone").click();
 await p.locator(".hb-call-inline .hb-call-stage").waitFor();
 await p.evaluate(()=>document.fonts.ready);
 const measure=()=>p.evaluate(()=>{
  const rect=s=>document.querySelector(s).getBoundingClientRect();
  const panel=rect(".hb-call"), tools=rect(".hb-call-tools"), composer=rect(".inbox-composer");
  return {controls:tools.bottom<=panel.bottom, composer:composer.bottom<=innerHeight+1 && composer.top>panel.bottom,
   read:Math.round(composer.top-panel.bottom),width:Math.round(panel.width),height:Math.round(panel.height)}
 });
 for(const [width,height] of [[1050,700],[1366,768],[1600,900]]){
   await p.setViewportSize({width,height});const size=await measure();console.log(width,size);
   assert(size.controls && size.composer && size.read>40);
   if(process.env.QA_CAPTURE && width===1050)await p.locator(".inbox-thread").screenshot({path:"../integrated.png"});
 }
 await p.locator("#leave").click();await p.locator(".hb-call-float").waitFor();
 await button("Ouvrir les messages avec Nova").click();await p.locator(".hb-call-inline").waitFor();
 await button("Réactiver le microphone").click();
 await p.waitForTimeout(4350);
 assert.equal(await button("Raccrocher").count(),1,"A previous call timeout removed the new panel");
 await button("Raccrocher").click();
 await p.getByRole("radio",{name:"3 étoiles"}).check();
 await button("Son").click();await button("Envoyer mon avis").click();
 await p.waitForFunction(()=>window.submitted);
 assert.deepEqual(await p.evaluate(()=>window.submitted),{p_call_id:"2",p_rating:3,p_issue_tags:["audio"],p_comment:null});
 assert.deepEqual(errors,[]);
 console.log("Manager passed. Fake backend and empty tracks only.");
}finally{await browser.close()}
