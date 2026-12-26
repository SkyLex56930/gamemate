import {createContext, useCallback, useContext, useEffect, useMemo, useRef, useState} from "react";
import {invoke} from "@tauri-apps/api/core";
import {supabase} from "./supabase";
import supported from "./detectedGames.json";
import {gameArt} from "../components/gameArt";

export const games = Object.keys(supported).map(Number).filter(n=>gameArt[n]);
export const praise = {team:"Esprit d’équipe",kind:"Bienveillance",comms:"Communication"} as const;
type Stats = {
  title?:string|null;
  light:boolean; lightOwned:boolean; xp:number; reset:string; target:number; solo:boolean; week:number; today:number; days:number;
  praise:Record<keyof typeof praise,number>;
  mates:{player:string; session_id:string; name:string; ended:string}[];
  recent:{ended:string; name:string|null; xp:number}[];
};
type Prefs = {detect:boolean; share:boolean; bonus:boolean};
const off:Prefs={detect:false,share:false,bonus:false};
type Running = {id:number; since:number; name:string; token:string};
type Feedback = {shared:boolean; seconds:number|null; awarded:boolean};
function readPrefs(user:string|undefined):Prefs {
  if(!user)return off;
  try {
    const p=JSON.parse(localStorage.getItem("hb-play-"+user)||"null");
    if (p?.detect===true) return {detect:true,share:p.share===true,bonus:p.bonus===true};
  } catch { /* No opt-in. */ }
  return off;
}
export function elapsed(seconds:number) {
  const min=Math.max(0,Math.floor(seconds/60));
  return min<1?"moins d’une minute":min<60?min+" min":Math.floor(min/60)+" h "+String(min%60).padStart(2,"0");
}

function useActivity(user:string|undefined,invisible:boolean,earned:boolean,onEarned:()=>void) {
  const [prefs,setPrefs]=useState<Prefs>(()=>readPrefs(user));
  const [owner,setOwner]=useState(user);
  const [run,setRun]=useState<Running|null>(null);
  const [failed,fail]=useState(false);
  const [response,setResponse]=useState<Feedback|null>(null);
  const [offline,setOffline]=useState(false);
  const [saved,persist]=useState(true);
  const choices=owner===user?prefs:off;
  useEffect(()=>{
    setOwner(user);setPrefs(readPrefs(user));setRun(null);setResponse(null);fail(false);persist(true);
  },[user]);
  function change(field:keyof Prefs) {
    if (!user || owner!==user) return;
    const next=field==="detect" && prefs.detect?off:{...prefs,[field]:!prefs[field]};
    setPrefs(next);
    try { localStorage.setItem("hb-play-"+user,JSON.stringify(next));persist(true); }
    catch { persist(false); }
  }
  useEffect(()=>{
    if(!user || !choices.detect) { setRun(null);fail(false);return; }
    let stopped=false, timer=0, previous:Running|null=null;
    async function scan() {
      try {
        const id=await invoke<number|null>("detect_running_game",{previous:previous?.id??null});
        if(stopped)return;
        if(!id || !games.includes(id))previous=null;
        else if(previous?.id!==id)previous={id,name:gameArt[id][0],since:Date.now(),token:crypto.randomUUID()};
        setRun(previous);fail(false);
      } catch {
        if(!stopped){previous=null;setRun(null);fail(true);}
      } finally { if(!stopped)timer=window.setTimeout(scan,15000); }
    }
    void scan();
    return ()=>{stopped=true;clearTimeout(timer);};
  },[user,choices.detect]);
  const share=choices.detect && choices.share && !invisible;
  const bonus=choices.detect && choices.bonus && !earned;
  const active=choices.detect && owner===user ? run:null;
  // Serialize pings and revocations, including a fast game change or account switch.
  const queue=useRef(Promise.resolve());
  const lastSent=useRef<string|null>(null);
  useEffect(()=>{
    if(!active || !user)return;
    return ()=>{
      if(lastSent.current!==active.token)return;
      lastSent.current=null;
      queue.current=queue.current.then(async()=>{
        const controller=new AbortController();
        const cutoff=window.setTimeout(()=>controller.abort(),9000);
        try {await supabase.rpc("hb_activity_v33",{owner_id:user,run_id:active.token,shared_game:null,bonus:false}).abortSignal(controller.signal);}
        catch { /* The server also expires unrefreshed sessions. */ }
        finally {clearTimeout(cutoff);}
      });
    };
  },[user,active]);
  useEffect(()=>{
    setResponse(null);setOffline(false);
    if(!user || !active)return;
    const token=active.token;
    const clear=!share&&!bonus;
    if(clear && lastSent.current!==token)return;
    let stopped=false,timer=0;
    function send() {
      queue.current=queue.current.then(async()=>{
        if(stopped)return;
        lastSent.current=clear?null:token;
        const controller=new AbortController();
        const cutoff=window.setTimeout(()=>controller.abort(),9000);
        try {
          const {data,error}=await supabase.rpc("hb_activity_v33",{
            owner_id:user,run_id:token,shared_game:!clear&&share?active!.id:null,bonus:!clear&&bonus
          }).abortSignal(controller.signal);
          if(stopped || clear)return;
          if(error || !data || typeof data.shared!=="boolean")throw Error();
          setOffline(false);setResponse(data as Feedback);
          if(data.awarded)onEarned();
        }catch{if(!stopped){setOffline(true);setResponse(null);}}
        finally{
          clearTimeout(cutoff);
          if(!stopped&&!clear)timer=window.setTimeout(send,30000);
        }
      });
    }
    send();
    return ()=>{stopped=true;clearTimeout(timer);};
  },[user,active,share,bonus,onEarned]);
  return {choices,change,active,failed,saved,offline,response,invisible};
}

export function useJourney(user:string|undefined,invisible:boolean) {
  const [entry,setEntry]=useState<{owner:string;stats:Stats}|null>(null);
  const [error,setError]=useState(false);
  const seq=useRef(0);
  const refresh=useCallback(async()=>{
    if(!user)return;
    const request=++seq.current;
    try{
      const {data,error}=await supabase.rpc("hb_journey_v35");
      if(request!==seq.current)return;
      if(error||!data?.praise||!Number.isFinite(data.xp)||!Array.isArray(data.mates))throw Error();
      setEntry({owner:user,stats:data as Stats});setError(false);
    } catch {if(request===seq.current)setError(true);}
  },[user]);
  const stats=user && entry?.owner===user?entry.stats:null;
  useEffect(()=>{
    setEntry(null);setError(false);
    if(!user)return;
    void refresh();
    const tick=()=>{if(document.visibilityState==="visible")void refresh();};
    const timer=setInterval(tick,60000);
    window.addEventListener("focus",tick);
    window.addEventListener("hb-round-finished",refresh);
    return ()=>{seq.current++;clearInterval(timer);window.removeEventListener("focus",tick);window.removeEventListener("hb-round-finished",refresh);};
  },[user,refresh]);
  const activity=useActivity(user,invisible,!!stats?.solo,refresh);
  return {user,stats,error,refresh,activity};
}

type State=ReturnType<typeof useJourney> & {open:()=>void; squad:()=>void};
export const JourneyContext=createContext<State|null>(null);
export const usePlayer=()=>useContext(JourneyContext);

type Peer={player:string;level:number;praise:number;game:string|null;seconds:number|null;ttl:number|null};
export function usePeers(players:string[]) {
  const user=usePlayer()?.user;
  const ids=players.slice(0,100).join(",");
  const [snapshot,save]=useState<{user:string;ids:string;rows:Peer[];at:number}>();
  const [time,tick]=useState(Date.now);
  useEffect(()=>{
    if(!user||!ids)return;
    let active=true,order=0;
    async function load(){
      const n=++order,at=Date.now();
      try{
        const {data,error}=await supabase.rpc("hb_peers_v33",{ids:ids.split(",")});
        if(active&&n===order){
          tick(Date.now());save({user:user!,ids,at,rows:!error&&Array.isArray(data)?data:[]});
        }
      } catch {if(active&&n===order)save(undefined);}
    }
    const resume=()=>{if(!document.hidden)void load();};
    void load();
    const timer=setInterval(resume,30000),clock=setInterval(()=>tick(Date.now()),5000);
    document.addEventListener("visibilitychange",resume);
    return ()=>{active=false;clearInterval(timer);clearInterval(clock);document.removeEventListener("visibilitychange",resume);};
  },[user,ids]);
  return useMemo(()=>{
    const map=new Map<string,Peer>();
    if(snapshot&&snapshot.ids===ids&&snapshot.user===user){
      const age=Math.max(0,(time-snapshot.at)/1000);
      for(const row of snapshot.rows)map.set(row.player,{...row,game:age<(row.ttl??0)?row.game:null,seconds:(row.seconds??0)+age});
    }
    return map;
  },[ids,snapshot,user,time]);
}
