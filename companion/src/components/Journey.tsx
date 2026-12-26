import {useEffect, useState} from "react";
import {supabase} from "../lib/supabase";
import {elapsed, games, praise, usePlayer} from "../lib/journey";
import {LevelRewards, type Viewer} from "./LevelRewards";
import {Icon, type IconName} from "./Icon";
import {gameArt} from "./gameArt";
import "./Journey.css";

const ranks = [[1,"Recrue"],[3,"Éclaireur"],[5,"Pilier"],[10,"Vétéran"],[20,"Légende"]] as const;
const levelFor=(xp:number)=>1+Math.floor(xp/250);
const date=(v:string)=>new Date(v).toLocaleDateString("fr-FR",{day:"numeric",month:"short",timeZone:"Europe/Paris"});
function Medal({level}:{level:number}) {
  return <span className="jp-medal" aria-label={"Niveau "+level}>
    <svg viewBox="0 0 120 118" aria-hidden="true">
      <path d="M5 38 29 44 31 79 11 63 17 61 5 50 14 51ZM115 38 91 44 89 79 109 63 103 61 115 50 106 51Z" fill="#b878ff"/>
      <path d="M60 7 103 28 99 79 60 109 21 79 17 28Z" fill="#31175b" stroke="#ba73ff" strokeWidth="3"/>
      <path d="M60 15 96 33 92 75 60 100 28 75 24 33Z" fill="#171025" stroke="#8244ce" strokeWidth="2"/>
      <path d="M20 30 60 10 100 30 94 33 60 19 26 33ZM27 75 60 94 93 75 60 103Z" fill="#e2bbff"/>
      <path d="M60 1 70 14 60 27 50 14Z" fill="#cfa1ff"/>
      <path d="M60 4 66 14 60 22 54 14Z" fill="#fff"/>
    </svg>
    <b>{level}</b>
  </span>;
}
export function JourneyStrip(){
  const ctx=usePlayer(),stats=ctx?.stats;
  if(!ctx?.user)return null;
  const game=ctx.activity.active;
  return <button type="button" className="jp-strip" onClick={ctx.open}>
    {stats?<Medal level={levelFor(stats.xp)}/>:<Icon name="trophy"/>}
    <span className="jp-track"><strong>Ma progression</strong>
      {stats&&<><small>{stats.xp%250} / 250 XP</small><progress max="250" value={stats.xp%250}/></>}</span>
    <span className="jp-inline"><Icon name="target" size={18}/>{stats?[stats.week>=1,stats.week>=stats.target,stats.days>=2].filter(Boolean).length+" / 3 défis":"Défis de la semaine"}</span>
    <span className="jp-inline" data-live={!!game}><Icon name="gamepad" size={19}/>{game?game.name:ctx.activity.choices.detect?"Activité en jeu":"Configurer la détection"}</span>
    <Icon name="arrow-right" size={19}/>
  </button>;
}
export function LevelTag(){
  const ctx=usePlayer();
  return ctx?.stats?<button type="button" className="jp-tag" onClick={ctx.open}><Icon name="trophy" size={14}/>Niv. {levelFor(ctx.stats.xp)}</button>:null;
}
function Activity(){
  const {activity:a,stats}=usePlayer()!;
  const {active,choices,change,response}=a;
  const [now,setNow]=useState(Date.now);
  useEffect(()=>{
    if(!active)return;
    setNow(Date.now());
    const t=setInterval(()=>setNow(Date.now()),10000);
    return ()=>clearInterval(t);
  },[active]);
  const logo=active&&gameArt[active.id][1];
  function toggle(field:keyof typeof choices,title:string,detail:string){
    return <button type="button" role="switch" aria-checked={choices[field]} disabled={field!=="detect"&&!choices.detect}
      aria-label={title} className="jp-switch" onClick={()=>change(field)}>
      <span><strong>{title}</strong><small>{detail}</small></span><i/>
    </button>;
  }
  return <section className="jp-card">
    <header><h2><Icon name="monitor"/>Activité en jeu</h2><span className="jp-label" data-on={!!active}>{active?"En jeu":choices.detect?"Activée":"Désactivée"}</span></header>
    <div className="jp-current">
      <span className="id-art" style={logo!==null?{backgroundImage:"url(/collections/games.webp)",backgroundPosition:(logo%8)*100/7+"% "+Math.floor(logo/8)*100/7+"%"}:undefined}>
        {!active&&<Icon name="gamepad" size={25}/>}
      </span>
      <span><strong>{active?.name??(a.failed?"Détection indisponible":choices.detect?"Aucun jeu reconnu":"Détection sur ce PC")}</strong>
      <small>{active?elapsed((now-active.since)/1000)+" · "+(a.invisible?"Invisible":response?.shared&&!a.offline&&choices.share?"Visible par tes amis":"Privé"):a.failed?"Nouvel essai automatique sous Windows.":choices.detect?"Lance un jeu compatible.":"À toi de choisir ce que tu partages."}</small></span>
    </div>
    {toggle("detect","Détecter mes jeux","Identifie les jeux ouverts sur ce PC.")}
    {toggle("share","Partager avec mes amis","Jeu et durée uniquement. Masqué en mode invisible.")}
    {toggle("bonus","Bonus solo · +10 XP","10 min hors partie de squad. Envoie un signal de jeu sans le titre si le partage est coupé.")}
    {!a.saved&&<p role="alert">Ce choix n’a pas pu être enregistré sur ce PC.</p>}
    {choices.detect&&choices.share&&a.invisible&&<p>Partage suspendu en mode invisible.</p>}
    {active&&a.offline&&<p role="alert">Synchronisation interrompue. Nouvel essai automatique.</p>}
    {active&&choices.share&&!a.invisible&&response&&!response.shared&&<p>Jeu masqué. Vérifie ton statut et la visibilité de tes jeux dans Confidentialité.</p>}
    {choices.bonus&&<div className="jp-bonus"><Icon name="zap" size={16}/>{stats?.solo?"Bonus du jour obtenu":response?.seconds!=null?Math.floor(response.seconds/60)+" / 10 min en solo":"Un bonus par jour, hors partie de squad"}</div>}
    <details><summary>{games.length} jeux reconnus sous Windows</summary>
      <p>La liste des logiciels reste sur ton PC. La détection utilise les jeux ouverts, sans vérifier que tu joues activement. Certaines versions et certains mods peuvent ne pas être reconnus.</p>
      <ul>{games.map(id=><li key={id}>{gameArt[id][0]}</li>)}</ul>
    </details>
  </section>;
}
function Reputation(){
  const {stats,refresh}=usePlayer()!;
  const [busy,working]=useState("");
  const [message,setMessage]=useState("");
  if(!stats)return null;
  const kinds=Object.keys(praise) as (keyof typeof praise)[];
  const icons={team:"users",kind:"sparkles",comms:"mic"} as const;
  async function send(player:string,session:string,category:string,name:string){
    if(busy)return;
    working(player);setMessage("");
    try {
      const {error}=await supabase.rpc("hb_cheer_v33",{mate:player,round_id:session,category});
      if(error)throw error;
      setMessage("Félicitations envoyées à "+name+".");
    }catch{setMessage("Envoi impossible. Vérifie que cette partie est encore éligible.");}
    finally{await refresh();working("");}
  }
  return <section className="jp-card">
    <header><h2><Icon name="star"/>Réputation</h2></header>
    <div className="jp-counts">{kinds.map(k=><div key={k}><Icon name={icons[k]} size={18}/><b>{stats.praise[k]}</b><small>{praise[k]}</small></div>)}</div>
    <h3>Féliciter un coéquipier</h3>
    <p>Après une partie éligible, tu as 7 jours pour féliciter chaque partenaire. Un seul envoi par personne tous les 7 jours.</p>
    {message&&<p className="jp-result" role="status">{message}</p>}
    {!stats.mates.length&&<small className="jp-empty">Aucun coéquipier à féliciter pour le moment.</small>}
    {stats.mates.map(m=><div className="jp-mate" key={m.player}>
      <strong>{m.name}</strong> <small>· {date(m.ended)}</small>
      <div>{kinds.map(k=><button key={k} type="button" disabled={!!busy} aria-label={praise[k]+" pour "+m.name}
        onClick={()=>void send(m.player,m.session_id,k,m.name)}><Icon name={icons[k]} size={14}/>{praise[k]}</button>)}</div>
    </div>)}
  </section>;
}

export function Journey({viewer}:{viewer:Viewer}){
  const ctx=usePlayer();
  useEffect(()=>{void ctx?.refresh();},[ctx?.refresh]);
  if(!ctx?.user)return null;
  const {stats:s,refresh,error}=ctx;
  const level=levelFor(s?.xp??0);
  const title=[...ranks].reverse().find(([n])=>level>=n)![1];
  const quests:[IconName,string,string,number,number,number][]=s?[
    ["play","Coup d’envoi","Termine une partie avec ta squad.",s.week,1,25],
    ["users","Esprit de groupe","Termine "+s.target+" parties en squad.",s.week,s.target,75],
    ["calendar","Au rendez-vous","Joue en squad sur deux jours différents.",s.days,2,50],
  ]:[];
  return <div className="jp">
    {error&&<div className="jp-alert" role="alert">Progression indisponible pour le moment.<button onClick={()=>void refresh()}>Réessayer</button></div>}
    {s?<div className="jp-rank">
      <Medal level={level}/>
      <div className="jp-score">
        <small>Niveau {level} · {s.xp.toLocaleString("fr-FR")} XP au total</small>
        <h1>{title}</h1>
        <div><strong>{s.xp%250} / 250 XP</strong><small>Niveau {level+1}</small></div>
        <progress value={s.xp%250} max="250"/>
      </div>
      <button type="button" onClick={ctx.squad}><Icon name="gamepad" size={19}/>Jouer en squad<Icon name="arrow-right" size={16}/></button>
    </div>:!error&&<p role="status">Chargement de ta progression…</p>}
    {s&&<LevelRewards xp={s.xp} viewer={viewer}/>}
    <div className="jp-grid">
      <div>{s&&<>
        <section className="jp-card">
          <header><h2><Icon name="target"/>Défis de la semaine</h2><small>Jusqu’au {date(s.reset)} à 0 h</small></header>
          {quests.map(([icon,name,copy,count,goal,xp])=><div className="jp-task" data-done={count>=goal} key={name}>
            <i><Icon name={count>=goal?"check":icon} size={19}/></i>
            <div><strong>{name}</strong><small>{copy}</small>
              <span><progress max={goal} value={Math.min(count,goal)}/><small>{Math.min(count,goal)} / {goal}</small></span></div>
            <b>{count>=goal?"Obtenu · ":""}+{xp} XP</b>
          </div>)}
          <details><summary>+50 XP par partie · {s.today}/3 aujourd’hui</summary>
            <p>Dans Squads → Partie, soyez au moins deux à confirmer « Prêt » au départ et à la fin. Le chef doit terminer la partie après 10 min et dans les 12 h. Seules les trois premières parties éligibles par jour comptent. Les bonus sont automatiques. Les défis repartent le lundi à minuit, heure de Paris.</p>
          </details>
        </section>
        <Reputation/>
      </>}</div>
      <div>
        <Activity/>
        {s&&<section className="jp-card">
          <header><h2><Icon name="clock"/>Dernières parties</h2><button aria-label="Actualiser ma progression" onClick={()=>void refresh()}><Icon name="refresh" size={16}/></button></header>
          {s.recent.length?s.recent.map((r,i)=><div className="jp-recent" key={i}><strong>{r.name||"Partie en squad"}</strong><small>{date(r.ended)}</small><b>{r.xp?"+"+r.xp+" XP":"Plafond atteint"}</b></div>):
            <p>Ta première partie de squad éligible apparaîtra ici, avec les XP et les bonus gagnés.</p>}
        </section>}
      </div>
    </div>
  </div>;
}
