import {useState} from "react";
import {levelRewards} from "../lib/rewards";
import {Icon} from "./Icon";

export type Viewer={name:string;avatar?:string|null;inventory:()=>void};

export function LevelRewards({xp,viewer}:{xp:number;viewer:Viewer}){
  const [picked,select]=useState<number|null>(null);
  const level=1+Math.floor(xp/250);
  const current=levelRewards.find(r=>r.level===picked);
  const next=levelRewards.find(r=>r.level>level);
  const initial=Array.from(viewer.name)[0]?.toUpperCase();
  return <section className="jp-card lv-road" aria-label="Récompenses de niveau">
    <header>
      <h2><Icon name="trophy"/>Récompenses de niveau</h2>
      <small>{next?"Plus que "+((next.level-1)*250-xp).toLocaleString("fr-FR")+" XP avant "+next.title:"Tous les paliers sont atteints"}</small>
    </header>
    <div className="lv-track">
      {levelRewards.map(r=><button type="button" className="lv-prize" key={r.level} aria-pressed={picked===r.level}
        aria-label={"Aperçu de "+r.title+", niveau "+r.level} onClick={()=>select(picked===r.level?null:r.level)}>
        <span className={"lv-sample "+r.banner}>
          {r.frame?<span className={"lv-disc "+r.frame}><span>{initial}</span></span>:r.level===30?<b className="lv-light">Aa</b>:null}
        </span>
        <span className="lv-tier" data-reached={level>=r.level}>
          <Icon name={level>=r.level?"check":"lock"} size={12}/>Niv. {r.level}
        </span>
        <strong>{r.title}</strong>
      </button>)}
    </div>
    {current?<div className="lv-try" aria-live="polite">
      <div className={"lv-scene "+current.banner}>
        <div className={"lv-disc "+current.frame}><span>{viewer.avatar?<img alt="" src={viewer.avatar}/>:initial}</span></div>
        <div><small>Aperçu privé</small><strong className={current.level===30?"lv-light":""}>{viewer.name}</strong></div>
        <button type="button" aria-label="Fermer l’aperçu" onClick={()=>select(null)}><Icon name="close" size={16}/></button>
      </div>
      <div className="lv-caption"><span><strong>{current.title}</strong><small>{current.kind} · {level>=current.level?"Acquis":"Niveau "+current.level}</small></span>
        {level>=current.level?<button type="button" onClick={viewer.inventory}>Mes objets <Icon name="arrow-right" size={15}/></button>:
          <small>{((current.level-1)*250-xp).toLocaleString("fr-FR")} XP restants</small>}
      </div>
    </div>:<p>Choisis un palier pour l’essayer sur ton profil. Les objets gagnés t’appartiennent à vie.</p>}
  </section>;
}
