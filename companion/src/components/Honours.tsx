import type { CSSProperties } from "react";
import { Icon, type IconName } from "./Icon";
import "./Honours.css";

type Honour = { code: string; name: string; hint: string; icon: IconName; tint: string };
export const honours: Honour[] = [
  {
    code: "debut",
    name: "Éclaireur de squad",
    hint: "Terminer ta première partie en squad",
    icon: "play",
    tint: "#7ee1ff",
  },
  {
    code: "regular",
    name: "Vétéran du lobby",
    hint: "Terminer 10 parties en squad",
    icon: "gamepad",
    tint: "#bd94ff",
  },
  {
    code: "marathon",
    name: "Inarrêtable",
    hint: "Terminer 50 parties en squad",
    icon: "zap",
    tint: "#ffc071",
  },
  {
    code: "rhythm",
    name: "Fidèle au poste",
    hint: "Jouer en squad sur 7 jours distincts",
    icon: "calendar",
    tint: "#9cafff",
  },
  {
    code: "salute",
    name: "Remarqué",
    hint: "Recevoir ta première félicitation",
    icon: "star",
    tint: "#ffdb84",
  },
  {
    code: "anchor",
    name: "Pilier du groupe",
    hint: "Recevoir 5 félicitations « Esprit d’équipe »",
    icon: "shield",
    tint: "#74eccc",
  },
  {
    code: "heart",
    name: "Bonne étoile",
    hint: "Recevoir 5 félicitations « Bienveillance »",
    icon: "sparkles",
    tint: "#ff96cc",
  },
  {
    code: "signal",
    name: "Voix tactique",
    hint: "Recevoir 5 félicitations « Communication »",
    icon: "mic",
    tint: "#89b7ff",
  },
];
export type PublicHonours = { awards?: string[]; title?: string | null };
export type Milestones = Record<string, { value: number; goal: number; unlocked: boolean }>;
const color = (h: Honour) => ({ "--honour": h.tint }) as CSSProperties;

function Emblem({ award, locked = false }: { award: Honour; locked?: boolean }) {
  return (
    <i className="hon-emblem" aria-hidden="true" data-locked={locked} style={color(award)}>
      <svg viewBox="0 0 84 80" fill="none">
        <path
          d="M25 14 42 5l17 9 10 5v27L56 61 42 73 28 61 15 46V19Z"
          fill="#121222"
          stroke="currentColor"
          strokeWidth="2"
        />
        <path d="m18 21 24-12 24 12v24L42 68 18 45Z" fill="currentColor" opacity=".18" />
        <path d="M16 33 3 24l4 15 16 11m45-17 13-9-4 15-16 11" fill="currentColor" />
        <path d="m18 47-11-4 6 8 15 6m38-10 11-4-6 8-15 6" fill="currentColor" opacity=".68" />
        <path d="m21 25 21-10 21 10M29 51l13 11 13-11" stroke="currentColor" strokeWidth="1.5" opacity=".8" />
        <path d="m42 0 5 7-5 7-5-7Z" fill="currentColor" />
      </svg>
      <Icon name={award.icon} size="33%" />
    </i>
  );
}

export function ChosenTitle({ code }: { code?: string | null }) {
  const found = honours.find((h) => h.code === code);
  return found ? (
    <span className="hon-title" style={color(found)}>
      <Icon name={found.icon} size={15} />
      {found.name}
    </span>
  ) : null;
}
export function Trophies({ awards, compact = false }: { awards?: string[]; compact?: boolean }) {
  const list = honours.filter((h) => awards?.includes(h.code));
  if (!list.length) return null;
  return (
    <section className={"hon-show" + (compact ? " hon-small" : "")} aria-label="Succès débloqués">
      <strong>
        Succès débloqués{" "}
        <span>
          {list.length} / {honours.length}
        </span>
      </strong>
      <div>
        {list.map((h) => (
          <span key={h.code} title={h.name + " · " + h.hint} aria-label={h.name}>
            <Emblem award={h} />
            {!compact && <b>{h.name}</b>}
          </span>
        ))}
      </div>
    </section>
  );
}

export function TrophyCase({
  awards,
  title,
  busy,
  choose,
}: {
  awards: Milestones;
  title: string | null;
  busy: boolean;
  choose: (code: string | null) => void;
}) {
  const count = honours.filter((h) => awards[h.code]?.unlocked).length;
  return (
    <section className="st-panel hon-case" aria-label="Mes succès">
      <header>
        <h2>
          <Icon name="trophy" size={20} />
          Mes succès
        </h2>
        <span>
          {count} / {honours.length} débloqués
        </span>
      </header>
      <p>
        Les joueurs qui peuvent voir ton profil voient tous tes succès débloqués. Choisis un titre à afficher
        sous ton pseudo.
      </p>
      <div className="hon-list">
        {honours.map((h) => {
          const item = awards[h.code];
          if (!item) return null;
          const selected = title === h.code;
          return (
            <article key={h.code} style={color(h)} data-selected={selected} data-unlocked={item.unlocked}>
              <Emblem award={h} locked={!item.unlocked} />
              <strong>{h.name}</strong>
              <small>{h.hint}</small>
              {item.unlocked ? (
                <button
                  type="button"
                  aria-pressed={selected}
                  disabled={busy}
                  aria-label={(selected ? "Retirer le titre " : "Afficher le titre ") + h.name}
                  onClick={() => choose(selected ? null : h.code)}
                >
                  <Icon name={selected ? "check" : "plus"} size={15} />
                  {selected ? "Retirer le titre" : "Afficher ce titre"}
                </button>
              ) : (
                <div className="hon-meter">
                  <Icon name="lock" size={13} />
                  <progress aria-label={h.name} max={item.goal} value={item.value} />
                  {item.value} / {item.goal}
                </div>
              )}
            </article>
          );
        })}
      </div>
    </section>
  );
}
