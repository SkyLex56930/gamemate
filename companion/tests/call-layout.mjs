import { build } from "vite";
import react from "@vitejs/plugin-react";
import { readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
const data = (name,type) => "data:"+type+";base64,"+readFileSync("public/hushback/"+name).toString("base64");
const msg = readFileSync("src/pages/MessagesPage.tsx","utf8");
const part = (from, to) => msg.slice(msg.indexOf("function "+from+"("), to ? msg.indexOf("function "+to+"(") : undefined);
const id = resolve("tests/history-fixture.tsx");
const result=await build({configFile:false,envDir:false,envPrefix:"DEMO_ONLY_",logLevel:"error",
  define:{"process.env.NODE_ENV": JSON.stringify("production")},
  plugins:[react(),{
    name:"fake-history",
    resolveId(key){if(key==="demo:history") return id},
    load(key){if(key===id) return 'import {Icon} from "../src/components/Icon";\nexport ' +
      part("CallHistoryItem","ConversationItem") + part("callHistoryLabel","shortTime") + part("formatRelativeTime")}
  }],
  build:{lib:{entry:"tests/call-layout.tsx",formats:["iife"],name:"Preview"},write:false,minify:true}
});
const out=[result].flat().flatMap(r=>r.output);
let js=out.find(x=>x.type==='chunk').code.replace(/<\/script/gi,"<\\/script");
let css=out.find(x=>x.fileName.endsWith('.css')).source;
for(const [token,file,mime] of [["logo-image","logo.svg","image/svg+xml"],["portrait-image","ghost.svg","image/svg+xml"],
  ["squad-image","squad.webp","image/webp"],["scene-image","horizon.webp","image/webp"]]){
  js=js.replaceAll(token,data(file,mime));
}
for(const file of ["manrope.woff2","anton.woff2","horizon.webp"]){
  css=css.replaceAll("/hushback/"+file,data(file,file.endsWith("webp")?"image/webp":"font/woff2"));
}
if(js.includes("supabase.co")||js.includes("getUserMedia")||css.includes("url(/hushback/"))throw Error("Unexpected resource");
const csp="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; font-src data:; img-src data:; connect-src 'none'; media-src 'none'; base-uri 'none'; form-action 'none'";
writeFileSync(process.argv[2]||"HUSHBACK-Appels.html",'<!doctype html><html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta http-equiv="Content-Security-Policy" content="'+csp+'"><title>HUSHBACK · Appels</title><style>'+css+'</style></head><body><div id="root"></div><script>'+js+'</script></body></html>');
