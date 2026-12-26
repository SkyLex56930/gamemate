import { useEffect, useRef, useState } from "react";
import { Icon } from "../components/Icon";
import type { Action, GameVoice, Model, Progress } from "./protocol";
type Emit = (action: Action) => void;
export function Face({
  name,
  url,
  online,
  size = 36,
}: {
  name: string;
  url: string | null;
  online?: boolean;
  size?: number;
}) {
  const [failed, setFailed] = useState("");
  return (
    <i
      className="face"
      style={{ width: size }}
      data-status={online === undefined ? undefined : online ? "on" : "off"}
    >
      {url && url !== failed && /^https:\/\//i.test(url) ? (
        <img src={url} alt="" draggable="false" onError={() => setFailed(url)} />
      ) : (
        name.slice(0, 1).toUpperCase()
      )}
    </i>
  );
}
export function Vocal({ voice, compact, emit }: { voice: GameVoice | null; compact: boolean; emit: Emit }) {
  if (!voice)
    return (
      <div className="centered">
        <span className="purple">
          <Icon name="headphones" size={32} />
        </span>
        <strong>Aucun vocal en cours</strong>
        <p>Rejoins un salon de ta squad ou appelle un ami dans Companion.</p>
        <button className="btn primary" onClick={() => emit({ type: "navigate", page: "squads" })}>
          Ouvrir mes squads <Icon name="arrow-right" size={15} />
        </button>
      </div>
    );
  const self = voice.participants.find((p) => p.self);
  const mute = self?.muted;
  const rows = voice.participants.map((p) => {
    const speaking = p.speaking && !p.muted;
    return (
      <div key={p.id} className={(compact ? "tinyline " : "row ") + (speaking ? "talking" : "")}>
        <Face url={p.avatarUrl} name={p.name} size={compact ? 25 : 36} />
        <span className="info">
          <span className="role">
            <strong>{p.name}</strong>
            {p.self && <span className="me">Toi</span>}
          </span>
        </span>
        {speaking ? (
          <span className="voice-signal" aria-label="Parle">
            {[7, 13, 18, 10, 15, 7].map((h, i) => (
              <i key={i} style={{ height: h, animationDelay: -i * 133 + "ms" }} />
            ))}
          </span>
        ) : (
          <Icon name={p.muted ? "mic-off" : "mic"} size={16} className={p.muted ? "muted" : ""} />
        )}
      </div>
    );
  });
  if (compact) return <div className="compact">{rows}</div>;
  return (
    <>
      <div className="channel">
        <h3 className="ellipsis">{voice.title}</h3>
        <span className="members">· {rows.length}</span>
        <span className="network">
          <Icon name="activity" size={16} /> En direct
        </span>
      </div>
      <div className="v-list">{rows}</div>
      <div className="controls">
        <button
          title="Micro (M)"
          aria-pressed={!mute}
          className={"mkey " + (mute ? "off" : "")}
          onClick={() => emit({ type: "voice", id: voice.sessionId, action: "toggle-mute" })}
        >
          <Icon name={mute ? "mic-off" : "mic"} size={17} />
          {mute ? "Coupé" : "Micro"}
          <kbd>M</kbd>
        </button>
        <button
          title="Son (S)"
          aria-pressed={!voice.deafened}
          className={"mkey " + (voice.deafened ? "off" : "")}
          onClick={() => emit({ type: "voice", id: voice.sessionId, action: "toggle-deafen" })}
        >
          <Icon name={voice.deafened ? "volume-x" : "volume-2"} size={17} />
          {voice.deafened ? "Muet" : "Son"}
          <kbd>S</kbd>
        </button>
        <button
          title="Quitter le vocal"
          aria-label="Quitter le vocal"
          className="btn hang"
          onClick={() => emit({ type: "voice", id: voice.sessionId, action: "leave" })}
        >
          <Icon name="phone-off" size={18} />
        </button>
      </div>
    </>
  );
}
const meter = (progress: number) => (
  <div className="meter">
    <i style={{ width: Math.min(100, progress * 100) + "%" }} />
  </div>
);
export function Experience({ stats, compact }: { stats: Progress | null; compact: boolean }) {
  const [expand, setExpand] = useState(false);
  if (!stats) return <div className="blank">Progression indisponible</div>;
  const level = 1 + Math.floor(stats.xp / 250),
    xp = stats.xp % 250;
  const quests: [string, string, number, number, number][] = [
    ["Coup d’envoi", "Termine une partie en squad.", stats.week, 1, 25],
    ["Esprit de groupe", "Termine " + stats.target + " parties en squad.", stats.week, stats.target, 75],
    ["Au rendez-vous", "Joue en squad sur deux jours différents.", stats.days, 2, 50],
  ];
  if (compact)
    return (
      <div className="compact">
        <div className="tinyline">
          <Icon name="trophy" size={16} />
          Niv. {level} · {xp} / 250 XP
        </div>
        {meter(xp / 250)}
      </div>
    );
  return (
    <>
      <div className="level">
        <div className="lvl">
          <svg viewBox="0 0 60 64">
            <path d="M30 3 55 14v28L30 60 5 42V14Z" fill="#7631ad" stroke="#dc96ff" strokeWidth="2" />
            <path d="M30 9 50 18v21L30 54 10 39V18Z" fill="#25113a" stroke="#c185ff" />
            <path d="M1 22l7 5v12l-6-5Zm58 0-7 5v12l6-5ZM30 0l6 7-6 7-6-7Z" fill="#f3cbff" />
          </svg>
          <b>{level}</b>
        </div>
        <div className="lv-main">
          <div className="tinyline">
            <strong>Niveau {level}</strong>
            <small>{xp} / 250 XP</small>
          </div>
          {meter(xp / 250)}
          <button className="xplink" aria-expanded={expand} onClick={() => setExpand(!expand)}>
            Défis hebdo · {quests.filter((q) => q[2] >= q[3]).length}/3{" "}
            <Icon name={expand ? "chevron-down" : "chevron-right"} size={15} />
          </button>
        </div>
      </div>
      {expand && (
        <div className="quest">
          {quests.map(([name, desc, n, t, amount]) => (
            <div key={name}>
              <strong>{name}</strong>
              <b className={n >= t ? "on" : ""}>
                {n >= t ? <Icon name="check" size={15} /> : n + "/" + t} +{amount} XP
              </b>
              <small>{desc}</small>
              {meter(n / t)}
            </div>
          ))}
        </div>
      )}
    </>
  );
}

type SocialProps = { model: Model; emit: Emit };
export function Invitations({ model, emit }: SocialProps) {
  if (!model.social) return <Loading {...{ model, emit }} />;
  if (!model.social.invitations.length) return <div className="blank">Aucune invitation en attente</div>;
  return (
    <>
      {model.social.invitations.map((i) => (
        <div key={i.id}>
          <div className="row">
            <Face name={i.from} url={i.avatar} />
            <span className="info">
              <strong>{i.name}</strong>
              <small>
                {i.from} t’invite{i.game ? " · " + i.game : ""}
              </small>
            </span>
          </div>
          <div className="foot-actions">
            {[false, true].map((accept) => (
              <button
                key={String(accept)}
                disabled={model.pending}
                className={"btn " + (accept ? "primary" : "")}
                onClick={() => emit({ type: "respond", id: i.id, accept })}
              >
                {accept ? "Rejoindre" : "Refuser"}
              </button>
            ))}
          </div>
        </div>
      ))}
    </>
  );
}
function Loading({ model, emit }: SocialProps) {
  return (
    <div className="centered">
      {model.error || "Chargement…"}
      {model.error && (
        <button className="btn" onClick={() => emit({ type: "refresh" })}>
          Réessayer
        </button>
      )}
    </div>
  );
}
export function SocialPanel({
  model,
  emit,
  messages,
  selected,
  setSelected,
  done,
}: {
  messages: boolean;
  selected: string;
  setSelected: (id: string) => void;
  done: { id: string } | null;
} & SocialProps) {
  const [filter, setFilter] = useState("");
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const scroll = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const { chat, social, pending } = model;
  const peer = social?.friends.find((f) => f.id === selected);
  const last = chat?.messages[chat.messages.length - 1]?.id;
  useEffect(() => {
    if (scroll.current) scroll.current.scrollTop = scroll.current.scrollHeight;
  }, [last, selected]);
  useEffect(() => {
    if (done) {
      setDrafts((previous) => ({ ...previous, [done.id]: "" }));
      input.current?.focus();
    }
  }, [done]);
  if (!social) return <Loading model={model} emit={emit} />;
  if (selected) {
    const draft = drafts[selected] || "";
    return (
      <>
        <div className="msg-head">
          <button className="circle" aria-label="Retour" disabled={pending} onClick={() => setSelected("")}>
            <Icon name="arrow-left" />
          </button>
          {peer && (
            <>
              <Face name={peer.name} url={peer.avatar} online={peer.online} size={31} />
              <strong className="ellipsis">{peer.name}</strong>
            </>
          )}
        </div>
        {!peer ? (
          <div className="blank">Cette conversation est indisponible.</div>
        ) : chat?.id !== selected ? (
          <div className="blank">Chargement…</div>
        ) : (
          <>
            <div className="chat-space" ref={scroll}>
              {chat.messages.map((m) => (
                <div key={m.id} className={"bubble " + (m.mine ? "mine" : "")}>
                  <time className="time">
                    {new Date(m.at).toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" })}
                  </time>
                  {m.body}
                </div>
              ))}
              {!last && <small>Écris le premier message.</small>}
            </div>
            <form
              className="msg-entry"
              onSubmit={(e) => {
                e.preventDefault();
                if (!pending && draft.trim()) emit({ type: "send", id: selected, body: draft });
              }}
            >
              <input
                ref={input}
                autoFocus
                autoComplete="off"
                readOnly={pending}
                aria-label="Message"
                placeholder="Ton message…"
                maxLength={1000}
                value={draft}
                onChange={(e) => setDrafts({ ...drafts, [selected]: e.target.value })}
              />
              <button
                type="submit"
                className="square primary"
                disabled={!draft.trim() || pending}
                title="Envoyer"
                aria-label="Envoyer"
              >
                <Icon name="send" size={17} />
              </button>
            </form>
          </>
        )}
      </>
    );
  }
  const friends = social.friends.filter(
    (f) => (!messages || f.thread) && f.name.toLocaleLowerCase().includes(filter.trim().toLocaleLowerCase()),
  );
  if (!messages) friends.sort((a, b) => Number(b.online) - Number(a.online));
  return (
    <>
      <label className="search">
        <Icon name="search" size={16} />
        <input
          autoComplete="off"
          type="search"
          value={filter}
          onChange={(e) => setFilter(e.target.value)}
          aria-label="Rechercher un ami"
          placeholder={messages ? "Rechercher une conversation" : "Rechercher un ami"}
        />
      </label>
      <div className="rolodex">
        {friends.map((f) => (
          <div className="row" key={f.id}>
            <button
              className="identity"
              aria-label={"Écrire à " + f.name}
              disabled={pending}
              onClick={() => setSelected(f.id)}
            >
              <Face url={f.avatar} name={f.name} online={f.online} />
              <span className="info">
                <strong>{f.name}</strong>
                <small className={f.online ? "on" : ""}>{f.status}</small>
              </span>
              <Icon name="message-circle" size={17} />
            </button>
            {!messages && social.canInvite && (
              <button
                className="circle"
                aria-label={"Inviter " + f.name}
                title={f.invited ? "Déjà membre ou invité" : "Inviter dans ma squad"}
                disabled={pending || f.invited}
                onClick={() => emit({ type: "invite", id: f.id })}
              >
                <Icon name={f.invited ? "check" : "user-plus"} size={17} />
              </button>
            )}
          </div>
        ))}
        {!friends.length && (
          <div className="centered">
            <small>
              {filter
                ? "Aucun résultat"
                : messages
                  ? "Aucune conversation avec un ami"
                  : "Ta liste d’amis est vide."}
            </small>
            {!filter && (
              <button className="btn" onClick={() => emit({ type: "navigate", page: "friends" })}>
                Ouvrir mes amis <Icon name="arrow-right" size={14} />
              </button>
            )}
          </div>
        )}
      </div>
    </>
  );
}
