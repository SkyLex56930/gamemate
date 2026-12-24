// Offline UI checks. Vite replaces the Supabase client in this entry only.
import {createRoot} from "react-dom/client"
import {flushSync} from "react-dom"
import SettingsPage from "../src/pages/SettingsPage"
import SupportPage from "../src/pages/SupportPage"
import PlayNowPage from "../src/pages/PlayNowPage"
import {CreateTeam,SquadsHeading} from "../src/components/SquadBuilder"
import UpdateCenter from "../src/components/UpdateCenter"
import "../src/pages/SquadsPage.css"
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
  function fit(selector:string,scope:ParentNode=host) {
    const elements=scope.querySelectorAll<HTMLElement>(selector)
    if(!elements.length)throw Error("Not rendered: "+selector)
    for(const element of elements){
      if(element.clientWidth<1||element.scrollWidth>element.clientWidth+3)
        throw Error(selector+" overflow at "+w+" ("+element.scrollWidth+"/"+element.clientWidth+")")
    }
  }
  const game={game_id:"5",platform_id:"1",gameName:"Minecraft",platformName:"PC",is_primary:true,mic_enabled:true,crossplay_enabled:true,rank_text:null,role_text:null,mode_text:null}
  const games=[game,{...game,platform_id:"2",platformName:"Xbox",is_primary:false,mic_enabled:false}]
  flushSync(()=>root.render(<PlayNowPage session={{user:{id:"local"}} as any} userGames={games} lookingFor={[{id:"1",slug:"play-now",label:"Rencontre"}]} profileCompletion={60} onOpenSettings={noop} onLogin={noop}/>))
  fit(".hbq,.hbq-controls,.hbq-summary,.hbq-games,.hbq-choices,.hbq-details")
  if(w>=925&&host.querySelector(".hbq .hb-action")!.getBoundingClientRect().bottom-host.getBoundingClientRect().top>570)throw Error("Search below fold at "+w)
  const buttonsGame=host.querySelectorAll<HTMLButtonElement>(".hbq-games button")
  flushSync(()=>buttonsGame[1].click())
  if(buttonsGame[0].ariaPressed!=="false"||buttonsGame[1].ariaPressed!=="true"||!host.querySelector(".hbq-cover")!.textContent!.includes("Xbox")||host.querySelector(".hbq-games .fallback"))throw Error("Platform selection or artwork")
  count++
  flushSync(()=>root.render(<div className="team-page"><SquadsHeading count={0} onFriends={noop}/><CreateTeam games={[{id:5,name:"Minecraft"}]} gameId="5" name={"W".repeat(40)} maxMembers={12} working={false} onNameChange={noop} onGameChange={noop} onMaxChange={noop} onCreate={noop}/></div>))
  fit(".team-page,.squad-form,.squad-preview,.squad-info,.squad-limit,.squad-select")
  if(host.querySelectorAll(".squad-preview .hb-party span").length!==12)throw Error("Missing team slots")
  count++
  flushSync(()=>root.render(<UpdateCenter/>))
  const trigger=host.querySelector<HTMLButtonElement>(".gm-update-trigger")!
  flushSync(()=>trigger.click())
  fit(".hb-patch,.patch-info",document)
  const box=document.querySelector(".hb-patch")!.getBoundingClientRect()
  if(box.left<0 || box.right>window.innerWidth || box.bottom>window.innerHeight)throw Error("Update center outside viewport")
  flushSync(()=>document.dispatchEvent(new KeyboardEvent("keydown",{key:"Escape",bubbles:true})))
  if(document.querySelector(".hb-patch")||document.activeElement!==trigger)throw Error("Escape must return focus")
  count++
 }
 return "passed-"+count
}
try{document.body.dataset.layout=run()}catch(e){document.body.dataset.layout=String(e).slice(0,156)}
