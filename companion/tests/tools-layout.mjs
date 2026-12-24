// Run from companion. Bundle the real component and styles without starting an HTTP server.
import { build } from "vite";
import react from "@vitejs/plugin-react";
import { mkdtempSync,writeFileSync,rmSync,existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { execFileSync } from "node:child_process";

const result=await build({
 configFile:false,logLevel:"error",plugins:[react(),{
 name:"tools-offline",enforce:"pre",
 resolveId(id){if(id==="../lib/supabase")return "virtual:tools-offline"},
 load(id){if(id==="virtual:tools-offline")return 'export const supabase={from:()=>({select:()=>({eq:()=>({order:()=>Promise.resolve({data:[]})})})})}'}
 }],
 define:{"process.env.NODE_ENV":JSON.stringify("production")},
 build:{lib:{entry:"tests/tools-layout.tsx",formats:["iife"],name:"TestTools"},write:false}
});
const out=[result].flat().flatMap(r=>r.output);
const css=out.filter(item=>item.fileName.endsWith(".css")).map(item=>item.source).join("\n");
const js=out.find(item=>item.type==="chunk").code;
if(!css.includes(".pref-panel")||!js)throw Error("Missing settings assets");
const html='<!doctype html><meta charset="utf-8"><style>'+css+'</style><body><div class="gm-shell accent-violet" style="display:block"><div class="gm-content" style="overflow:auto"><div id="panel" style="max-width:none"></div></div></div><script>'+js.replaceAll("</script","<\\/script")+'</script>';
const browser=[process.env.PROFILE_BROWSER,...["ProgramFiles(x86)","ProgramFiles"].flatMap(key=>["Microsoft/Edge/Application/msedge.exe","Google/Chrome/Application/chrome.exe"].map(file=>join(process.env[key]||"",file)))].find(file=>file&&existsSync(file));
if(!browser)throw Error("A Chromium browser is required for profile layout tests");
const dir=mkdtempSync(join(tmpdir(),"tools-layout-"));
try {
 const file=join(dir,"test.html");
 writeFileSync(file,html);
 const dom=execFileSync(browser,["--headless","--disable-gpu","--no-first-run","--no-default-browser-check","--disable-background-networking","--user-data-dir="+join(dir,"data"),"--window-size=1440,940","--dump-dom",pathToFileURL(file).href],{encoding:"utf8",timeout:60000,maxBuffer:16000000,stdio:["ignore","pipe","pipe"]});
 const status=dom.match(/<body[^>]*data-layout="([^"]+)"/)?.[1];
 if(status!=="passed-28")throw Error("Settings or support layout check failed: "+(status||"no result"));
 console.log("Verified six settings sections and the support welcome screen at four widths");
} finally{
 rmSync(dir,{recursive:true,force:true,maxRetries:5,retryDelay:300});
}
