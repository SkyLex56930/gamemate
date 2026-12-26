import { useState, useRef } from "react";
import { Icon } from "../components/Icon";
import type { Cosmetic, Objective, ObjectiveProgress } from "./ProfilePage";

export function WaveBadge() {
  return (
    <span
      className="wave-badge"
      title="Membre de la première vague de HUSHBACK · Édition de lancement"
    >
      <Icon name="star" size={14} />
      Première vague
    </span>
  );
}
const kinds = { frame: "Cadre", banner: "Bannière" };
const filters = {
  all: "Tout",
  frame: "Cadres",
  banner: "Bannières",
  objectives: "Objectifs",
};
const rarities = {
  common: "Commun",
  rare: "Rare",
  epic: "Épique",
  legendary: "Légendaire",
};
type Props = {
  light?:boolean; lightOwned?:boolean; toggleLight?:()=>void;
  name: string;
  avatar?: string | null;
  photo?: string | null;
  frame: Cosmetic | null;
  banner: Cosmetic | null;
  items: Cosmetic[];
  owned: Set<string>;
  objectives: Objective[];
  progress: ObjectiveProgress[];
  busy: string | null;
  loading: boolean;
  shop: () => void;
  equip: (
    item: Cosmetic | null,
    slot: Cosmetic["cosmetic_type"],
  ) => Promise<void>;
  claim: (objective: Objective) => Promise<void>;
};
export function waveStyle(frame: Cosmetic | null, banner: Cosmetic | null) {
  return (
    frame?.style?.class === "wave-frame" ||
    banner?.style?.class === "wave-banner"
  );
}
const wave = (item: Cosmetic) =>
  item.slug === "hb_wave_frame" || item.slug === "hb_wave_banner";
function Portrait({
  item,
  name,
  avatar,
}: {
  item: Cosmetic | null;
  name: string;
  avatar?: string | null;
}) {
  return (
    <span
      className={"prc-avatar-frame " + (item?.style?.class ?? "")}
      style={{ borderColor: item?.style?.accent }}
    >
      <span className="prc-avatar">
        {avatar ? <img src={avatar} alt="" /> : name.slice(0, 1).toUpperCase()}
      </span>
    </span>
  );
}
function scene(item: Cosmetic | null, photo?: string | null) {
  return {
    backgroundImage:
      item?.style?.gradient ??
      (photo
        ? "url(" + JSON.stringify(photo) + ")"
        : "url(/hushback/horizon.webp)"),
  };
}
export default function ProfileCollection({
  light, lightOwned, toggleLight,
  name,
  avatar,
  photo,
  frame,
  banner,
  items,
  owned,
  objectives,
  progress,
  busy,
  loading,
  shop,
  equip,
  claim,
}: Props) {
  const stage = useRef<HTMLElement>(null);
  const [filter, choose] = useState<keyof typeof filters>("all");
  const [trying, tryOn] = useState<Cosmetic | null>(null);
  const wardrobe = items
    .filter((item) => owned.has(item.id))
    .sort((a, b) => Number(wave(b)) - Number(wave(a)));
  const visible = wardrobe.filter(
    (x) => filter === "all" || filter === x.cosmetic_type,
  );
  const fitted = trying && owned.has(trying.id) ? trying : null;
  const displayFrame = fitted?.cosmetic_type === "frame" ? fitted : frame;
  const displayBanner = fitted?.cosmetic_type === "banner" ? fitted : banner;
  const special = waveStyle(displayFrame, displayBanner);
  const current = (item: Cosmetic) =>
    (item.cosmetic_type === "frame" ? frame : banner)?.id === item.id;
  const rewardState = (o: Objective) => {
    const p = progress.find((r) => r.objective_id === o.id);
    const target = Math.max(1, o.target_value);
    const count = Math.max(0, Math.min(p?.progress ?? 0, target));
    return {
      count,
      target,
      complete: !!p?.completed_at || count === target,
      claimed:
        !!p?.claimed_at ||
        !!(o.reward_cosmetic_id && owned.has(o.reward_cosmetic_id)),
      reward: items.find((x) => x.id === o.reward_cosmetic_id),
    };
  };
  const available = objectives.filter((o) => {
    const state = rewardState(o);
    return state.complete && !state.claimed;
  }).length;
  function wear(item: Cosmetic) {
    tryOn(null);
    void equip(current(item) ? null : item, item.cosmetic_type);
  }
  return (
    <div className="hc">
      <div className="hc-intro">
        <div>
          <h2>Mes objets</h2>
          <p>Essaie tes cadres et tes bannières sur ton profil.</p>
        </div>
        <button
          type="button"
          className="hc-primary"
          onClick={shop}
          disabled={!!busy}
        >
          <Icon name="sparkles" size={18} />
          Ouvrir la boutique
          <Icon name="chevron-right" size={17} />
        </button>
      </div>
      <section ref={stage} className="hc-stage" aria-label="Ton apparence">
        <div
          className={"hc-art " + (displayBanner?.style?.class ?? "")}
          style={scene(displayBanner, photo)}
        />
        <div className="hc-stage-label">
          <Icon name={fitted ? "eye" : "check"} size={15} />
          {fitted ? "Aperçu privé" : "Sur mon profil"}
        </div>
        <div className="hc-player">
          <Portrait item={displayFrame} name={name} avatar={avatar} />
          <div className="hc-name">
            {special && <WaveBadge />}
            <strong className={light?"lv-light":special ? "wave-name" : ""}>{name}</strong>
          </div>
        </div>
      </section>
      <div className="hc-slots" aria-live="polite">
        {([displayFrame, displayBanner] as const).map((item, i) => (
          <div key={i}>
            <Icon name={i ? "layout-grid" : "user"} size={19} />
            <div>
              <small>{i ? "Bannière" : "Cadre"}</small>
              <strong>
                {item?.name ??
                  (i ? (photo ? "Image personnelle" : "Horizon") : "Classique")}
              </strong>
            </div>
            {item && fitted?.id === item.id ? (
              <button type="button" onClick={() => tryOn(null)}>
                Annuler l’essai
              </button>
            ) : item ? (
              <button
                type="button"
                className="hc-clear"
                aria-label={"Retirer " + item.name}
                title={"Retirer " + item.name}
                disabled={!!busy}
                onClick={() => wear(item)}
              >
                <Icon name="close" size={16} />
              </button>
            ) : null}
          </div>
        ))}
      </div>
      {lightOwned&&<div className="lv-light-slot">
        <b className="lv-light">Aa</b><div><strong>Halo Aurore</strong><small>Pseudo · Niveau 30</small></div>
        <button type="button" disabled={!!busy} aria-pressed={light} onClick={toggleLight}>
          {light?"Retirer le halo":"Équiper le halo"}
        </button>
      </div>}
      {wardrobe.some(wave) && (
        <div className="hc-origin">
          <Icon name="star" size={20} />
          <p>
            <strong>Première vague</strong> · Édition de lancement, acquise à
            vie et hors vente. Équipe un des deux objets pour afficher l’insigne
            et le halo sur ton profil.
          </p>
        </div>
      )}
      <div className="hc-bar" role="group" aria-label="Filtrer ma collection">
        {(Object.keys(filters) as (keyof typeof filters)[]).map((k) => (
          <button
            type="button"
            key={k}
            aria-pressed={filter === k}
            onClick={() => {
              choose(k);
              tryOn(null);
            }}
          >
            {filters[k]}
            {k === "objectives" ? (
              available > 0 && <b>{available}</b>
            ) : (
              <b>
                {k === "all"
                  ? wardrobe.length
                  : wardrobe.filter((i) => i.cosmetic_type === k).length}
              </b>
            )}
          </button>
        ))}
      </div>
      {loading ? (
        <p role="status">Chargement de ta collection…</p>
      ) : filter === "objectives" ? (
        <div className="hc-tasks">
          {objectives.map((o) => {
            const { count, target, complete, claimed, reward } = rewardState(o);
            return (
              <article key={o.id}>
                <div>
                  <h3>{o.title}</h3>
                  <p>{o.description}</p>
                  <div className="hc-progress">
                    <progress
                      aria-label={o.title}
                      value={complete ? target : count}
                      max={target}
                    />
                    <span>
                      {complete ? target : count} / {target}
                    </span>
                  </div>
                </div>
                <div>
                  <small>Récompense</small>
                  <strong>{reward?.name ?? "Objet de profil"}</strong>
                </div>
                <button
                  type="button"
                  disabled={!complete || claimed || !!busy}
                  className={complete && !claimed ? "hc-primary" : ""}
                  onClick={() => void claim(o)}
                >
                  {claimed
                    ? "Obtenu"
                    : busy === "claim-" + o.id
                      ? "En cours…"
                      : complete
                        ? "Récupérer"
                        : "En cours"}
                </button>
              </article>
            );
          })}
          {!objectives.length && (
            <p>Aucun objectif disponible pour le moment.</p>
          )}
        </div>
      ) : visible.length ? (
        <div className="hc-items">
          {visible.map((item) => {
            const active = current(item),
              preview = fitted?.id === item.id;
            return (
              <article
                key={item.id}
                className={
                  (wave(item) ? "hc-rare " : "") +
                  (preview ? "hc-preview" : active ? "hc-active" : "")
                }
              >
                <div className="hc-swatch">
                  {item.cosmetic_type === "frame" ? (
                    <Portrait item={item} name={name} avatar={avatar} />
                  ) : (
                    <div
                      className={"hc-art " + (item.style?.class ?? "")}
                      style={scene(item)}
                    />
                  )}
                  {active && (
                    <span>
                      <Icon name="check" size={15} />
                      Équipé
                    </span>
                  )}
                  {preview && (
                    <span>
                      <Icon name="eye" size={15} />
                      Aperçu
                    </span>
                  )}
                </div>
                <div className="hc-detail">
                  <small>
                    {kinds[item.cosmetic_type]}
                    <span>
                      {" "}
                      · {wave(item) ? "Première vague" : (item.slug.startsWith("hb_level_")||item.slug.startsWith("hb_s1_")||item.slug==="hb_first_signal")?item.unlock_label:rarities[item.rarity]}
                    </span>
                  </small>
                  <h3>{item.name}</h3>
                  <div className="hc-actions">
                    {!active && (
                      <button
                        type="button"
                        disabled={!!busy}
                        aria-pressed={preview}
                        aria-label={
                          (preview ? "Annuler l’essai de " : "Essayer ") +
                          item.name
                        }
                        onClick={() => {
                          tryOn(preview ? null : item);
                          if (!preview)
                            stage.current?.scrollIntoView?.({
                              block: "nearest",
                            });
                        }}
                      >
                        {preview ? "Annuler" : "Essayer"}
                      </button>
                    )}
                    <button
                      type="button"
                      disabled={!!busy}
                      aria-label={
                        (active ? "Déséquiper " : "Équiper ") + item.name
                      }
                      className={active ? "" : "hc-primary"}
                      onClick={() => wear(item)}
                    >
                      {busy === "equip-" + item.cosmetic_type
                        ? "En cours…"
                        : active
                          ? "Déséquiper"
                          : "Équiper"}
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      ) : (
        <div className="hc-empty">
          <Icon name="trophy" size={28} />
          <h3>
            {filter === "frame"
              ? "Aucun cadre"
              : filter === "banner"
                ? "Aucune bannière"
                : "Ta collection t’attend"}
          </h3>
          <p>
            Remplis tes premiers objectifs pour débloquer des objets gratuits.
          </p>
          <button type="button" onClick={() => choose("objectives")}>
            Voir mes objectifs
          </button>
        </div>
      )}
      <div className="hc-shop">
        <div>
          <h3>Explorer la boutique</h3>
          <p>
            Essaie les cadres et les bannières de la boutique sans modifier ton profil public.
          </p>
        </div>
        <button type="button" disabled={!!busy} onClick={shop}>
          Voir les collections
          <Icon name="chevron-right" size={18} />
        </button>
      </div>
    </div>
  );
}
