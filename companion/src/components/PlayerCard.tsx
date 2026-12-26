import {ChosenTitle,Trophies} from "./Honours";
import {useEffect,useRef,useState} from "react";
import {supabase} from "../lib/supabase";
import {elapsed,usePeers} from "../lib/journey";
import {bannerClass,frameClass} from "../lib/rewards";
import type {PublicPlayerData} from "../pages/PublicProfilePage";
import {Icon} from "./Icon";
import {gameArt} from "./gameArt";
import {WaveBadge} from "../pages/ProfileCollection";

type Props={target:string; close:()=>void; full:()=>void; message:()=>void};

export function PlayerCard({target,close,full,message}:Props){
  const dialog=useRef<HTMLDialogElement>(null);
  const [record,setRecord]=useState<PublicPlayerData|null>(null);
  const [failed,fail]=useState(false);
  const [broken,setBroken]=useState("");
  const [pending,setPending]=useState(false);
  const [note,setNote]=useState("");
  const [reload,retry]=useState(0);
  const social=record?.social;
  const peer=usePeers(social?.friendship_state==="accepted"&&record?.privacy.games_visible?[target]:[]).get(target);
  useEffect(()=>{
    const el=dialog.current!;
    const prior=document.activeElement;
    el.showModal();
    return ()=>{el.close();if(prior instanceof HTMLElement && prior.isConnected)prior.focus({preventScroll:true});};
  },[]);
  useEffect(()=>{
    let active=true,order=0;
    async function read(){
      const n=++order;
      try{
        const {data,error}=await supabase.rpc("hb_player_card_v35",{p_user_id:target});
        if(!active||n!==order)return;
        if(error||data?.profile?.user_id!==target||!data?.badge||!data?.social||data.social.blocked_by_me)throw Error();
        setRecord(data);fail(false);
      }catch{if(active&&n===order){setRecord(null);fail(true);}}
    }
    void read();
    const update=()=>{if(!document.hidden)void read();};
    const timer=setInterval(update,30000);
    window.addEventListener("focus",update);
    const channel=supabase.channel("mini-blocks:"+target)
      .on("postgres_changes",{event:"*",schema:"public",table:"user_blocks"},update).subscribe();
    return ()=>{active=false;window.removeEventListener("focus",update);clearInterval(timer);void supabase.removeChannel(channel);};
  },[target,reload]);
  async function addFriend(){
    if(pending||social?.friendship_state!=="none"||!social.allow_friend_requests)return;
    setPending(true);
    try{
      const {error}=await supabase.rpc("send_friend_request",{p_target_user_id:target});
      if(error)throw error;
      setRecord(prev=>prev&&{...prev,social:{...prev.social,friendship_state:"pending_outgoing"}});
      setNote("Demande envoyée.");
    }catch{setNote("Demande impossible pour le moment.");}
    finally{setPending(false);}
  }
  const p=record?.profile;
  const name=p?.display_name||p?.username||"Joueur";
  const frame=frameClass(p?.frame?.style?.class),banner=bannerClass(p?.banner_cosmetic?.style?.class);
  const cover=p?.banner_cosmetic?.style?.gradient || (p?.banner_url?"url("+JSON.stringify(p.banner_url)+")":undefined);
  const games=record?.privacy.games_visible?record.games.slice(0,3):[];
  return <dialog className="hb-mini" aria-label="Mini-profil" ref={dialog} onCancel={e=>{e.preventDefault();close();}}
      onClick={e=>{if(e.target===e.currentTarget)close();}}>
    <div className="mp-wrap">
      <button className="mp-close" type="button" onClick={close} aria-label="Fermer le mini-profil"><Icon name="close"/></button>
      {p&&record&&social?<><div className={"mp-banner "+banner} style={{backgroundImage:cover}}/>
        <div className="mp-content">
          <div className="mp-top">
            <div className={"mp-frame "+frame} style={{borderColor:p.frame?.style?.accent}}>
              <span>{p.avatar_url&&broken!==p.avatar_url?<img src={p.avatar_url} alt="" onError={()=>setBroken(p.avatar_url!)}/>:Array.from(name)[0]?.toUpperCase()}</span>
            </div>
            <div className="mp-stats">
              <span><Icon name="trophy" size={16}/>Niv. {record.badge.level}</span>
              <span title="Félicitations reçues"><Icon name="star" size={16}/>{record.badge.praise}<span className="mp-label"> félicitation{record.badge.praise!==1?"s":""}</span></span>
            </div>
          </div>
          {(frame==="wave-frame"||banner==="wave-banner")&&<WaveBadge/>}
          <h2 className={record.badge.light?"lv-light":frame==="wave-frame"||banner==="wave-banner"?"wave-name":""}>{name}</h2>
          <ChosenTitle code={record.title}/>
          {p.username&&<small>@{p.username}</small>}
          {peer?.game&&<div className="mp-live"><Icon name="gamepad" size={19}/>{peer.game} · {elapsed(peer.seconds??0)}</div>}
          {p.bio&&record.privacy.bio_visible&&<p>{p.bio}</p>}
          {games.length>0&&<div className="mp-games">{games.map(game=>{
            const tile=gameArt[game.game_id]?.[1];
            return <span key={game.game_id+"-"+game.platform}>{tile!==undefined&&<i style={{backgroundPosition:(tile%8)*100/7+"% "+Math.floor(tile/8)*100/7+"%"}}/>}{game.name}</span>;
          })}</div>}
          <Trophies awards={record.awards} compact/>
          {note&&<p role="status">{note}</p>}
          <div className="mp-actions">
            {social.can_message&&social.friendship_state==="accepted"?
              <button type="button" className="mp-main" onClick={message}><Icon name="message-circle" size={16}/>Message</button>
              :social.friendship_state==="pending_incoming"?<button type="button" className="mp-main" onClick={full}>Répondre</button>
              :social.friendship_state==="pending_outgoing"?<button disabled>Demande envoyée</button>
              :social.allow_friend_requests&&social.friendship_state==="none"?<button type="button" disabled={pending} className="mp-main" onClick={()=>void addFriend()}><Icon name="user-plus" size={16}/>Ajouter</button>:null}
            <button type="button" onClick={full}>Profil complet<Icon name="arrow-right" size={16}/></button>
          </div>
        </div></>:<div className="mp-empty" role="status">
          <Icon name="user" size={29}/>{failed?"Profil indisponible":"Chargement du profil…"}
          {failed&&<button type="button" onClick={()=>{fail(false);retry(v=>v+1);}}>Réessayer</button>}
        </div>}
    </div>
  </dialog>;
}
