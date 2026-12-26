import { useState, useRef, useEffect } from "react";
import { createRoot } from "react-dom/client";
import { Icon, type IconName } from "../src/components/Icon";
import { DirectCallPanel, CallFeedbackModal, CallNotice } from "../src/components/DirectCallPanel";
import type { DirectCall } from "../src/components/DirectCallManager";
import { CallHistoryItem } from "demo:history";
import "../src/pages/MessagesPage.css";
import "./call-layout.css";

const people = ["Nova", "Kael", "Yuna", "Orion"];
const scenes = [
  ["out","phone","Sortant"], ["in","bell","Entrant"], ["voice","mic","Vocal"],
  ["video","video","Vidéo"], ["share","screen-share","Partage"], ["review","star","Avis"]
] as const;
type Mode = typeof scenes[number][0] | "missed" | "cancelled" | "declined" | "idle" | "done" | "callingVideo" | "inAudio" | "wait";
const portraits = ["portrait-image", null, null, null];
const useQA = location.hash === "#qa";
function Demo() {
  const [dock, setDock] = useState<HTMLDivElement | null>(null);
  const [floating, setFloating] = useState(false);
  const [mode, setMode] = useState<Mode>("out");
  const [index, setIndex] = useState(0);
  const [generation, setGeneration] = useState(0);
  const [muted, mute] = useState(false);
  const [silent, silence] = useState(false);
  const [cam, camera] = useState(false);
  const [screen, share] = useState(false);
  const [remoteMuted, setRemoteMuted] = useState(false);
  const [seconds, tick] = useState(0);
  const [rating, rate] = useState(0);
  const [tags, setTags] = useState<string[]>([]);
  const [comment, setComment] = useState("");
  const [draft, setDraft] = useState("");
  const [history, setHistory] = useState<string[][]>(() => people.map(()=>[]));
  const body = useRef<HTMLDivElement>(null);
  const composer = useRef<HTMLTextAreaElement>(null);
  const name = useQA ? "UnPseudonymeAvecBeaucoupDeCaracteresSansEspaces2026" : people[index];
  const portrait = portraits[index];
  const incoming = mode === "in" || mode === "inAudio";
  const active = ["voice","video","share","wait"].includes(mode);
  const ringing = incoming || mode === "out" || mode === "callingVideo";
  const now = new Date();
  const video = ["in","video","callingVideo"].includes(mode);
  const call: DirectCall = {
    id: String(generation), caller_id: incoming ? "other" : "self", callee_id: incoming ? "self" : "other",
    status: active ? "active" : ringing ? "ringing" : mode === "missed" || mode === "declined" || mode === "cancelled" ? mode : "ended",
    media_mode: video ? "video" : "audio", started_at: now.toISOString(), expires_at: now.toISOString(),
    answered_at: new Date(+now - 183000).toISOString(), ended_at: now.toISOString(), ended_by: "self",
    other_user_id: "other", other_display_name: name, other_username: name,
    other_avatar_url: portrait, recipient_online_at_start: mode !== "out", feedback_submitted: false
  };
  function open(next: Mode, who = index, showCamera = next === "video") {
    setMode(next); setIndex(who); setGeneration(v => v + 1);
    tick(0); rate(0); setTags([]); setComment(""); mute(false); silence(false); camera(showCamera);
    share(false); setRemoteMuted(false);
    if(who !== index) setDraft("");
  }
  useEffect(() => {
    if (!active && !ringing) return;
    const id = setInterval(() => tick(t => t + 1), 1000);
    return () => clearInterval(id);
  }, [generation]);
  useEffect(() => {
    if (ringing && seconds >= 30) open("missed");
  }, [seconds]);
  useEffect(() => {
    if (body.current) body.current.scrollTop = body.current.scrollHeight;
  }, [history, index, mode, dock, cam, screen, floating]);
  function send() {
    if (!draft.trim()) return;
    setHistory(list => list.map((items,id) => id===index ? [...items,draft.trim()] : items));
    setDraft(""); composer.current?.focus();
  }
  const jump = () => { setFloating(false); requestAnimationFrame(() => composer.current?.focus()); };
  const display = mode === "callingVideo" ? "out" : mode === "inAudio" ? "in" : mode === "wait" ? "voice" : mode;
  const icon = (id: IconName) => <Icon name={id} size={17} />;
  return (
    <div className="lab">
      <header className="lab-brand"><img src="logo-image" alt="HUSHBACK" /><span>Companion</span>
        <small>{icon("lock")} Démo hors ligne</small>
      </header>
      <section className="lab-title">
        <h1>Les appels<span>.</span></h1>
        <button type="button" className="lab-dock" aria-pressed={floating} onClick={() => setFloating(!floating)}>
          {icon(floating ? "message-circle" : "maximize")}{floating ? "Dans Messages" : "Fenêtre flottante"}
        </button>
      </section>
      <nav className="lab-modes" aria-label="Simulations">
        {scenes.map(([m, glyph, label]) => <button key={m} type="button" aria-pressed={m === display} onClick={() => open(m)}>
          {icon(glyph)}{label}</button>)}
      </nav>
      <div className="inbox-clean">
        <section className="inbox-layout thread-open">
          <aside className="inbox-sidebar">
            <div className="lab-side"><strong>Appels récents</strong><span>Historique fictif</span></div>
            <div className="inbox-calls">
              {people.map((person, i) => <CallHistoryItem key={person}
                item={{other_display_name: person, other_avatar_url: portraits[i], started_at: new Date(+now - [9,20,125,1550][i]*60000).toISOString(),
                direction: i % 2 === 0 ? "outgoing" : "incoming", media_mode: i === 2 ? "video" : "audio",
                status: i === 1 ? "missed" : "ended", duration_seconds: [75,0,254,178][i]}}
                onMessage={() => { open("idle", i); jump(); }}
                onCall={() => open(i === 2 ? "callingVideo" : "out", i)} />)}
            </div>
          </aside>
          <main className="inbox-thread">
            <header className="inbox-thread-head">
              <span className="inbox-avatar medium">{portrait ? <img src={portrait} alt=""/> : name[0]}</span>
              <div className="inbox-thread-person"><strong>{name}</strong><small>{mode === "out" ? "Hors ligne" : "Conversation privée"}</small></div>
              <div className="inbox-thread-actions">
                <button type="button" className="inbox-call-btn" aria-label="Appeler" title="Appeler" onClick={()=>open("out")}>{icon("phone")}</button>
                <button type="button" className="inbox-call-btn video" aria-label="Appeler en vidéo" title="Appeler en vidéo" onClick={()=>open("callingVideo")}>{icon("video")}</button>
              </div>
            </header>
            <div className="inbox-call-slot" ref={setDock}/>
            <div ref={body} className="inbox-thread-body">
              <div className="inbox-flow">
                <div className="inbox-time-divider">Aujourd’hui</div>
                {["On lance une partie ce soir ?", "Oui, je t’appelle !", ...history[index]].map((msg,i) =>
                  <div key={i} className={"inbox-row last "+(i ? "mine" : "theirs")}>
                    {!i && <div className="inbox-thumb"><span className="inbox-avatar">{portrait ? <img src={portrait} alt=""/> : name[0]}</span></div>}
                    <div className="inbox-stack"><div className="inbox-bubble"><p>{msg}</p></div><small>{i<2 ? "20:42" : "À l’instant"}</small></div>
                  </div>)}
              </div>
            </div>
            <form className="inbox-composer" onSubmit={e=>{ e.preventDefault(); send(); }}>
              <textarea aria-label="Message fictif" ref={composer} rows={1} placeholder={"Écrire à " + name + "…"} value={draft} maxLength={500}
                onChange={e=>setDraft(e.target.value)} onKeyDown={e=>{if(e.key==="Enter"&&!e.shiftKey){e.preventDefault(); send();}}}/>
              <button type="submit" disabled={!draft.trim()} aria-label="Ajouter à la démo">{icon("send")}</button>
            </form>
          </main>
        </section>
      </div>
      <footer className="lab-end">Simulation locale · Micro et caméra désactivés · Aucun envoi</footer>
      {mode === "review" ? <CallFeedbackModal call={call} error="" busy={false} comment={comment} tags={tags}
        rating={rating} onRating={rate} onToggleTag={tag=>setTags(tags.includes(tag) ? tags.filter(t=>t!==tag) : [...tags,tag])}
        onComment={setComment} onSubmit={()=>open("done")} onDismiss={()=>open("idle")}/>
        : mode === "done" ? <CallNotice message="Merci ! Avis simulé, aucun envoi."/>
        : mode !== "idle" ? <DirectCallPanel key={generation} call={call} incoming={incoming} otherName={name}
          dock={floating ? null : dock} connectionState={mode === "wait" ? "disconnected" : "connected"} elapsed={183+seconds}
          ringRemaining={Math.max(0,30-seconds)} notice={mode==="missed" && !incoming ? "Aucune réponse" : mode==="wait" ? "Connexion à l’appel interrompue" : ""}
          busy={false} mediaBusy={false} muted={muted} deafened={silent} cameraEnabled={cam} screenSharing={screen}
          remoteCameraEnabled={mode === "video"} remoteScreenSharing={mode === "share"} remoteMuted={remoteMuted}
          localSpeaking={!muted && seconds%7===5} remoteSpeaking={seconds%7<4} canVideo canShare
          remoteVideo={<div className="lab-media"><img className="hb-call-remote" src={mode==="share" ? "scene-image" : "squad-image"} alt="Illustration HUSHBACK" />
            <span>{mode === "share" ? "Partage simulé" : "Vidéo simulée"}</span></div>}
          localPreview={cam || screen ? <div className="hb-call-local"><img src={screen ? "scene-image" : "portrait-image"} alt=""/><span>{screen ? "Ton écran" : "Toi"}</span></div> : null}
          onMessages={jump} onAnswer={withCam=>open(withCam ? "video" : "voice",index,withCam)} onDecline={()=>open("declined")}
          onHangup={()=>open(active ? "review" : "cancelled")} onMute={()=>mute(!muted)} onDeafen={()=>silence(!silent)}
          onCamera={()=>camera(!cam)} onShare={()=>share(!screen)}/> : null}
      {useQA && <div hidden><button id="net" onClick={()=>open("wait")}/><button id="remote" onClick={()=>setRemoteMuted(!remoteMuted)}/>
        <button id="incomingAudio" onClick={()=>open("inAudio")}/></div>}
    </div>
  );
}

createRoot(document.getElementById("root")!).render(<Demo/>);
