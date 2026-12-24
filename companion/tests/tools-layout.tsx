// Offline UI checks. Vite replaces the Supabase client in this entry only.
import {createRoot} from "react-dom/client"
import {flushSync} from "react-dom"
import SettingsPage from "../src/pages/SettingsPage"
import SupportPage from "../src/pages/SupportPage"
import "../src/App.css"
import "../src/CompanionV8.css"
import "../src/Companion2026.css"
import "../src/Hushback.css"
import "../src/Interior.css"
import "../src/Hub.css"
const host=document.getElementById("panel")!
const root=createRoot(host)
const noop=()=>{}
function run(){
 let count=0
 function verify(name:string,w:number){
 const panel=host.querySelector<HTMLElement>(".hx")
 if(!panel||panel.clientWidth<300)throw Error("Could not mount "+name)
 for(const el of [panel,...panel.querySelectorAll<HTMLElement>(".hx-pane,.pref-shortcuts,.pref-choice-grid,.pref-toggle,.audio-device-grid,.voice-overlay-settings,.pref-sidebar nav,.aid-start")]){
 if(el.clientWidth&&el.scrollWidth>el.clientWidth+3)throw Error(name+" overflow "+el.className+" at "+w+" ("+el.scrollWidth+"/"+el.clientWidth+")")
 }
 count++
 }
 for(const w of [1160,925,770,380]){
  host.style.width=w+"px"
  flushSync(()=>root.render(<SettingsPage key={w} displayName="Nova" session={null} uiScale="large" performance={{preset:"high",glow:82,blur:72,particles:68,motion:80,reduceWhenInactive:true}} appearance={{accent:"violet",density:"comfortable",highContrast:false,reduceMotion:false,animatedFrames:true}} notificationBadges navigationMode="full" onScaleChange={noop} onPerformanceChange={noop} onAppearanceChange={noop} onNavigationModeChange={noop} onNotificationBadgesChange={noop} onLogin={noop} onLogout={noop} onSupport={noop} onProfile={noop}/>))
  const buttons=host.querySelectorAll<HTMLButtonElement>(".pref-sidebar nav button")
  if(buttons.length!==6)throw Error("Missing settings navigation")
  for(const button of buttons){
    flushSync(()=>button.click())
    if(!button.hasAttribute("aria-current")||!host.querySelector(".pref-panel"))throw Error("Missing panel")
    verify(button.textContent||"Settings",w)
  }
  flushSync(()=>root.render(<SupportPage session={null} onSettings={noop} onLogin={noop}/>))
  if(!host.querySelector(".aid-faq"))throw Error("Missing support")
  verify("Support",w)
 }
 return "passed-"+count
}
try{document.body.dataset.layout=run()}catch(e){document.body.dataset.layout=String(e).slice(0,156)}
