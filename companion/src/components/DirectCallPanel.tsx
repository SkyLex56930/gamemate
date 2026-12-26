import { useEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import type { DirectCall } from "./DirectCallManager";
import { Icon, type IconName } from "./Icon";
import "./DirectCallManager.css";

type PanelProps = {
  dock?: HTMLDivElement | null;
  call: DirectCall;
  incoming: boolean;
  otherName: string;
  connectionState: RTCPeerConnectionState | "waiting";
  elapsed: number;
  ringRemaining: number;
  notice: string;
  busy: boolean;
  mediaBusy: boolean;
  muted: boolean;
  deafened: boolean;
  cameraEnabled: boolean;
  screenSharing: boolean;
  remoteCameraEnabled: boolean;
  remoteScreenSharing: boolean;
  remoteMuted: boolean;
  localSpeaking: boolean;
  remoteSpeaking: boolean;
  canVideo: boolean;
  canShare: boolean;
  remoteVideo: ReactNode;
  localPreview: ReactNode;
  onMessages: () => void;
  onAnswer: (video: boolean) => void;
  onDecline: () => void;
  onHangup: () => void;
  onMute: () => void;
  onDeafen: () => void;
  onCamera: () => void;
  onShare: () => void;
};

function Control({ icon, label, text, tone = "", onClick, disabled, pressed }: {
  icon: IconName;
  label: string;
  text?: string;
  tone?: string;
  onClick: () => void;
  disabled?: boolean;
  pressed?: boolean;
}) {
  return (
    <button type="button" className={"hb-call-key " + tone} aria-label={label}
      title={label} aria-pressed={pressed} onClick={onClick} disabled={disabled}>
      <Icon name={icon} size={19} />
      {text && <span>{text}</span>}
    </button>
  );
}

function Avatar({ name, src }: { name: string; src: string | null }) {
  const [failed, setFailed] = useState("");
  return (
    <span className="hb-call-face" aria-hidden="true">
      {src && failed !== src
        ? <img src={src} alt="" onError={() => setFailed(src)} />
        : Array.from(name.trim())[0]?.toUpperCase() || "?"}
    </span>
  );
}

function Modal({ children, label, className, onDismiss }: {
  children: ReactNode;
  label: string;
  className: string;
  onDismiss: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const modal = ref.current!;
    modal.showModal();
    return () => modal.close();
  }, []);
  return (
    <dialog className={className} aria-label={label} ref={ref}
      onCancel={event => { event.preventDefault(); onDismiss(); }}>
      {children}
    </dialog>
  );
}

export function DirectCallPanel(p: PanelProps) {
  const { call, incoming, otherName, dock, connectionState, notice } = p;
  const [view, setView] = useState<"inline" | "large" | "hidden">("inline");
  const ringing = call.status === "ringing";
  const active = call.status === "active";
  const connected = active && connectionState === "connected";
  const offline = ringing && !incoming && !call.recipient_online_at_start;
  const video = call.media_mode === "video";
  const hasStage = active && (video || p.cameraEnabled || p.screenSharing || p.remoteCameraEnabled || p.remoteScreenSharing);
  const expanded = hasStage && view === "large";
  const remoteVisible = p.remoteCameraEnabled || p.remoteScreenSharing;
  const speaking = connected && !p.remoteMuted && p.remoteSpeaking;
  const liveLabel = p.screenSharing || p.remoteScreenSharing ? "Partage d’écran" : hasStage ? "Appel vidéo" : "Appel vocal";
  const heading = ringing
    ? (video ? "Appel vidéo " : "Appel ") + (incoming ? "entrant" : "sortant")
    : active ? liveLabel : notice || callStatusLabel(call.status);
  const detail = ringing
    ? incoming ? (video ? "Avec ou sans caméra" : "Appel vocal") : offline ? "Hors ligne · En attente" : "Sonnerie…"
    : active ? [
        connectionLabel(connectionState),
        p.remoteMuted && "Micro distant coupé",
        p.remoteScreenSharing && "Écran reçu",
        p.screenSharing && "Tu partages ton écran",
        p.cameraEnabled && "Ta caméra est active"
      ].filter(Boolean).join(" · ")
    : "";
  const avatar = <Avatar name={otherName} src={call.other_avatar_url} />;
  useEffect(() => {
    if (!hasStage) setView("inline");
  }, [hasStage]);

  const card = (
    <aside className="hb-call" aria-label="Appel privé"
      data-state={ringing ? "ring" : connected ? "live" : active ? "waiting" : "end"}>
      {hasStage && view !== "hidden" && (
        <div className="hb-call-stage">
          {p.remoteVideo}
          {!remoteVisible && (
            <div className="hb-call-placeholder">
              {avatar}
              <strong>{otherName}</strong>
              <span>{connected ? "Caméra désactivée" : connectionLabel(connectionState)}</span>
            </div>
          )}
          {p.remoteScreenSharing && <span className="hb-call-cast"><Icon name="screen-share" size={16}/> Écran partagé</span>}
          <div className="hb-call-view">
            <Control icon={expanded ? "arrow-left" : "maximize"} label={expanded ? "Quitter le grand écran" : "Agrandir la vidéo"}
              onClick={() => setView(expanded ? "inline" : "large")} />
            <Control icon="minus" label="Masquer la vidéo" onClick={() => setView("hidden")} />
          </div>
          {p.localPreview}
        </div>
      )}
      <div className="hb-call-strip">
        <button type="button" className="hb-call-person" aria-label={"Ouvrir les messages avec " + otherName}
          title={"Messages avec " + otherName} onClick={() => { if (expanded) setView("inline"); p.onMessages(); }}>
          <span className="hb-call-halo" data-speaking={speaking}>
            {avatar}
            <span className="hb-call-mark">
              {speaking ? <span className="hb-call-wave" aria-hidden="true"><i/><i/><i/></span>
                : <Icon name={active && p.remoteMuted ? "mic-off" : video || hasStage ? "video" : ringing || active ? "phone" : "phone-off"} size={13} />}
            </span>
          </span>
          <span className="hb-call-copy">
            <span className="hb-call-kicker">{heading}</span>
            <strong title={otherName}>{otherName}</strong>
            {detail && <span className="hb-call-detail">{detail}</span>}
          </span>
        </button>
        {(active || ringing) && (
          <span className="hb-call-clock" role="timer" aria-label={ringing ? "Temps restant pour décrocher" : "Durée de l’appel"}>
            <Icon name={ringing ? "clock" : "activity"} size={15} />
            {formatDuration(ringing ? p.ringRemaining : p.elapsed)}
          </span>
        )}
        <span className="hb-call-sr" role="status">{heading} · {otherName} {detail}</span>
        {(ringing || active) && (
          <div className="hb-call-tools" role="group" aria-label="Commandes de l’appel">
            {ringing && incoming ? (
              <>
                {video && p.canVideo && <Control icon="video" label="Accepter avec la caméra" text="Vidéo" tone="camera"
                  disabled={p.busy} onClick={() => p.onAnswer(true)} />}
                <Control icon="phone" label={video ? "Accepter sans caméra" : "Accepter l’appel"} text={video ? "Audio" : "Répondre"}
                  tone="answer" disabled={p.busy} onClick={() => p.onAnswer(false)} />
                <Control icon="phone-off" label="Refuser l’appel" tone="hang" disabled={p.busy} onClick={p.onDecline} />
              </>
            ) : ringing ? (
              <Control icon="phone-off" label="Annuler l’appel" text="Annuler" tone="hang" disabled={p.busy} onClick={p.onHangup} />
            ) : (
              <>
                {hasStage && view === "hidden" &&
                  <Control icon="maximize" label="Afficher la vidéo" onClick={() => setView("inline")} />}
                <Control icon={p.muted ? "mic-off" : "mic"} pressed={p.muted}
                  tone={p.muted ? "cut" : p.localSpeaking && connected ? "talk" : ""}
                  label={p.muted ? "Réactiver le microphone" : "Couper le microphone"} onClick={p.onMute} />
                <Control icon={p.deafened ? "volume-x" : "headphones"} pressed={p.deafened}
                  tone={p.deafened ? "cut" : ""} label={p.deafened ? "Réactiver le son" : "Couper le son"} onClick={p.onDeafen} />
                {p.canVideo && <Control icon={p.cameraEnabled ? "video" : "video-off"} pressed={p.cameraEnabled}
                  tone={p.cameraEnabled ? "camera" : ""} disabled={p.mediaBusy}
                  label={p.cameraEnabled ? "Couper la caméra" : "Activer la caméra"} onClick={p.onCamera} />}
                {p.canShare && <Control icon={p.screenSharing ? "screen-share-off" : "screen-share"} pressed={p.screenSharing}
                  tone={p.screenSharing ? "camera" : ""} disabled={p.mediaBusy}
                  label={p.screenSharing ? "Arrêter le partage d’écran" : "Partager un écran ou une fenêtre"} onClick={p.onShare} />}
                <Control icon="phone-off" label="Raccrocher" tone="hang" disabled={p.busy} onClick={p.onHangup} />
              </>
            )}
          </div>
        )}
      </div>
      {notice && (active || ringing) && <div className="hb-call-alert" role="status"><Icon name="info" size={16} />{notice}</div>}
    </aside>
  );

  if (expanded) {
    return <Modal label={"Appel avec " + otherName} className="hb-call-large" onDismiss={() => setView("inline")}>{card}</Modal>;
  }
  return dock
    ? createPortal(<div className="hb-call-inline">{card}</div>, dock)
    : <div className="hb-call-float">{card}</div>;
}

export function CallNotice({ message }: { message: string }) {
  return <div className="hb-call-toast" role="status"><Icon name="phone" size={18}/>{message}</div>;
}

const FEEDBACK_TAGS = [
  ["audio", "Son"],
  ["video", "Vidéo"],
  ["connection", "Connexion"],
  ["delay", "Décalage"],
  ["screen_share", "Partage d’écran"],
  ["notification", "Notification"],
] as const;

export function CallFeedbackModal({
  call,
  rating,
  tags,
  comment,
  busy,
  error,
  onRating,
  onToggleTag,
  onComment,
  onSubmit,
  onDismiss,
}: {
  call: DirectCall;
  rating: number;
  tags: string[];
  comment: string;
  busy: boolean;
  error: string;
  onRating: (rating: number) => void;
  onToggleTag: (tag: string) => void;
  onComment: (comment: string) => void;
  onSubmit: () => void;
  onDismiss: () => void;
}) {
  const name = call.other_display_name || call.other_username || "Joueur HUSHBACK";
  const duration = call.answered_at && call.ended_at
    ? Math.max(0, Math.floor((new Date(call.ended_at).getTime() - new Date(call.answered_at).getTime()) / 1000))
    : 0;

  const [hover, setHover] = useState(0);
  const notes = ["", "Très mauvais", "Mauvais", "Moyen", "Bon", "Excellent"];
  return (
    <Modal label="Qualité de l’appel" className="hb-call-feedback" onDismiss={() => { if (!busy) onDismiss(); }}>
      <header>
        <Control icon="close" label="Fermer" disabled={busy} onClick={onDismiss} />
        <span className="hb-call-kicker">Appel terminé</span>
        <h2>Comment était l’appel ?</h2>
        <p>Avec <strong>{name}</strong> · {formatDuration(duration)}</p>
      </header>
      <div className="hb-call-form">
        <fieldset disabled={busy}>
          <legend>Qualité de l’appel</legend>
          <div className="hb-call-stars" onMouseLeave={() => setHover(0)}>
            {[1, 2, 3, 4, 5].map(n => (
              <label key={n} onMouseEnter={() => setHover(n)} data-on={n <= (hover || rating)}>
                <input type="radio" name="call-rating" value={n} checked={rating === n}
                  aria-label={n + (n === 1 ? " étoile" : " étoiles")} onChange={() => onRating(n)} />
                <Icon name="star" size={25}/>
              </label>
            ))}
            <span>{notes[hover || rating]}</span>
          </div>
        </fieldset>
        <fieldset disabled={busy}>
          <legend>Un problème pendant l’appel ?</legend>
          <div className="hb-call-tags">
            {FEEDBACK_TAGS.map(([tag, label]) => (
              <button type="button" key={tag} aria-pressed={tags.includes(tag)} onClick={() => onToggleTag(tag)}>
                {tags.includes(tag) && <Icon name="check" size={14} />}{label}
              </button>
            ))}
          </div>
        </fieldset>
        <label className="hb-call-comment">
          <span>Commentaire facultatif <small>{comment.length}/500</small></span>
          <textarea maxLength={500} rows={3} disabled={busy} value={comment} onChange={event => onComment(event.target.value)}
            placeholder="Son coupé, image saccadée…" />
        </label>
        {error && <div role="alert" className="hb-call-alert">{error}</div>}
        <footer>
          <button type="button" disabled={busy} onClick={onDismiss}>Ignorer</button>
          <button type="button" disabled={busy || !rating} onClick={onSubmit}>{busy ? "Envoi…" : "Envoyer mon avis"}</button>
        </footer>
      </div>
    </Modal>
  );
}

function callStatusLabel(status: DirectCall["status"]) {
  if (status === "active") return "Connecté";
  if (status === "declined") return "Appel refusé";
  if (status === "missed") return "Appel manqué";
  if (status === "cancelled") return "Appel annulé";
  if (status === "ended") return "Appel terminé";
  return "Sonnerie…";
}

function connectionLabel(state: RTCPeerConnectionState | "waiting") {
  if (state === "connected") return "Connecté";
  if (state === "failed") return "Connexion impossible";
  if (state === "disconnected") return "Reconnexion";
  return "Connexion…";
}

function formatDuration(totalSeconds: number) {
  totalSeconds = Number.isFinite(totalSeconds) ? Math.max(0, Math.floor(totalSeconds)) : 0;
  const minutes = Math.floor(totalSeconds / 60).toString().padStart(2, "0");
  const seconds = (totalSeconds % 60).toString().padStart(2, "0");
  return `${minutes}:${seconds}`;
}
