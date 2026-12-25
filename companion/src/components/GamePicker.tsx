import { useState } from "react";
import {
  type Choice,
  type Device,
  type Title,
  crossplay,
  fields,
  findTitles,
  groupNames,
  newChoice,
  supports,
  taken,
  updateChoice,
} from "./gameCatalog";
import "./GamePicker.css";
import { gameArt } from "./gameArt";
function GameIcon({ game }: { game: Title }) {
  const tile = gameArt[game.id];
  if (!tile || tile[0] !== game.name)
    return (
      <b aria-hidden="true" data-tint={game.id % 4}>
        {game.name
          .split(/[ .:-]+/)
          .slice(0, 2)
          .map((w) => w[0])
          .join("")
          .toUpperCase()}
      </b>
    );
  const n = tile[1];
  return (
    <span
      aria-hidden="true"
      className="hp-cover"
      style={{
        backgroundPosition:
          ((n % 8) * 100) / 7 + "% " + (Math.floor(n / 8) * 100) / 7 + "%",
      }}
    />
  );
}

type Props = {
  initialQuery?: string;
  titles: Title[];
  platforms: Device[];
  value: Choice[];
  onChange: (next: Choice[]) => void;
};
export function GamePicker({ initialQuery, titles, platforms, value, onChange }: Props) {
  const [query, search] = useState(initialQuery || "");
  const [genre, filter] = useState("");
  const [device, pick] = useState(0);
  const [limit, more] = useState(6);
  const [candidate, choose] = useState<Title | null>(null);
  const [open, expand] = useState<number | null>(null);
  const [browse, show] = useState(!!initialQuery || !value.length);
  const matches = findTitles(titles, query, device, genre);
  function reset() {
    more(6);
    choose(null);
  }
  function add(g: Title, p: number) {
    if (!p || !supports(g, p) || taken(value, g.id, p) || value.length >= 100)
      return;
    onChange([...value, newChoice(g.id, p, !value.length)]);
    expand(value.length);
    show(false);
    search("");
    reset();
  }
  const devices = platforms.filter((p) =>
    titles.some((g) => supports(g, p.id)),
  );
  return (
    <div className="hb-pick">
      <div className="hb-pick-head">
        <strong>Mes jeux · {value.length}</strong>
        {value.length > 0 && (
          <button
            type="button"
            className="hp-accent"
            aria-expanded={browse}
            onClick={() => {
              show(!browse);
              reset();
              expand(null);
            }}
          >
            {browse ? "Fermer le catalogue" : "＋ Ajouter un jeu"}
          </button>
        )}
      </div>
      {(browse || !value.length) && (
        <div className="hp-browser">
          <input
            type="search"
            value={query}
            aria-label="Rechercher un jeu"
            placeholder="Rechercher un jeu, LoL, CS2…"
            onChange={(e) => {
              search(e.target.value);
              reset();
            }}
          />
          <div className="hp-columns">
            <select
              aria-label="Filtrer par plateforme"
              value={device}
              onChange={(e) => {
                pick(Number(e.target.value));
                reset();
              }}
            >
              <option value={0}>Toutes les plateformes</option>
              {devices.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
            <select
              aria-label="Filtrer par genre"
              value={genre}
              onChange={(e) => {
                filter(e.target.value);
                reset();
              }}
            >
              <option value="">Tous les genres</option>
              {[...new Set(titles.map((t) => t.genre))]
                .sort()
                .map((s) => s && <option key={s}>{s}</option>)}
            </select>
          </div>
          {candidate ? (
            <div className="hp-current">
              <div className="hb-pick-head">
                <strong className="hp-candidate">
                  <GameIcon game={candidate} />
                  {candidate.name}
                </strong>
                <button type="button" onClick={() => choose(null)}>
                  Retour
                </button>
              </div>
              <span>Sur quelle plateforme joues-tu ?</span>
              <div className="hp-tags">
                {devices
                  .filter((p) => supports(candidate, p.id))
                  .map((p) => {
                    const has = taken(value, candidate.id, p.id);
                    return (
                      <button
                        key={p.id}
                        type="button"
                        disabled={has}
                        onClick={() => add(candidate, p.id)}
                      >
                        {p.name}
                        {has ? " ✓" : " ＋"}
                      </button>
                    );
                  })}
              </div>
              {candidate.hint && <small>{candidate.hint}</small>}
            </div>
          ) : (
            <>
              <span role="status">
                {matches.length} jeu{matches.length === 1 ? "" : "x"} ·{" "}
                {device
                  ? "Choisis un titre pour l’ajouter"
                  : "Choisis un titre puis ta plateforme"}
              </span>
              <div className="hp-grid">
                {matches.slice(0, limit).map((g) => {
                  const owned = value.some((row) => row.game_id === g.id);
                  const full = devices
                    .filter(
                      (p) => supports(g, p.id) && (!device || device === p.id),
                    )
                    .every((p) => taken(value, g.id, p.id));
                  return (
                    <button
                      key={g.id}
                      type="button"
                      disabled={full || value.length >= 100}
                      onClick={() => (device ? add(g, device) : choose(g))}
                    >
                      <GameIcon game={g} />
                      <span>
                        {g.name}
                        <small>
                          {full
                            ? "Déjà ajouté"
                            : owned
                              ? "Autre plateforme"
                              : g.genre}
                        </small>
                      </span>
                    </button>
                  );
                })}
              </div>
              {!matches.length && (
                <button
                  type="button"
                  onClick={() => {
                    search("");
                    pick(0);
                    filter("");
                    reset();
                  }}
                >
                  Effacer la recherche et les filtres
                </button>
              )}
              {matches.length > limit && (
                <button type="button" onClick={() => more(limit + 12)}>
                  Voir plus de jeux ({matches.length - limit})
                </button>
              )}
              {value.length >= 100 && (
                <small>Tu as atteint la limite de 100 configurations.</small>
              )}
            </>
          )}
        </div>
      )}
      {value.map((row, i) => {
        const g = titles.find((t) => t.id === row.game_id);
        const available = platforms.filter(
          (p) => !g || supports(g, p.id) || p.id === row.platform_id,
        );
        const platform = platforms.find((p) => p.id === row.platform_id);
        const edit = (patch: Partial<Choice>) =>
          onChange(updateChoice(value, i, patch));
        const compatible = crossplay(g, row.platform_id);
        return (
          <div className="hp-item" key={row.game_id + "-" + i}>
            <button
              type="button"
              className="hp-summary"
              aria-expanded={open === i}
              onClick={() => {
                expand(open === i ? null : i);
                show(false);
              }}
            >
              {g && <GameIcon game={g} />}
              <span className="hp-summary-name">
                {row.is_primary && <em>★ Principal</em>}{" "}
                {g?.name || "Jeu enregistré"}
                <small>
                  {[
                    platform?.name || "Choisis une plateforme",
                    row.mode_text,
                    row.role_text,
                    row.rank_text,
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                </small>
              </span>
              <strong aria-hidden="true">{open === i ? "−" : "＋"}</strong>
            </button>
            {open === i && (
              <div className="hp-details">
                <label>
                  Plateforme
                  <select
                    value={row.platform_id ?? ""}
                    onChange={(e) => {
                      const p = Number(e.target.value);
                      edit({
                        platform_id: p,
                        crossplay_enabled:
                          row.crossplay_enabled && crossplay(g, p),
                      });
                    }}
                  >
                    {!platform && (
                      <option value="" disabled>
                        À préciser
                      </option>
                    )}
                    {available.map((p) => (
                      <option
                        key={p.id}
                        value={p.id}
                        disabled={taken(value, row.game_id, p.id, i)}
                      >
                        {p.name}
                      </option>
                    ))}
                  </select>
                </label>
                <small>
                  Facultatif · Choisis une suggestion ou écris ta réponse.
                </small>
                {fields(g).map(({ key, label, options }) => (
                  <div key={key} className="hp-field">
                    <label>
                      {label}
                      <input
                        maxLength={60}
                        value={row[key] ?? ""}
                        placeholder="À préciser"
                        onChange={(e) => edit({ [key]: e.target.value })}
                      />
                    </label>
                    <div className="hp-tags">
                      {options.map((o) => (
                        <button
                          type="button"
                          key={o}
                          aria-pressed={row[key] === o}
                          onClick={() =>
                            edit({ [key]: row[key] === o ? null : o })
                          }
                        >
                          {o}
                        </button>
                      ))}
                    </div>
                  </div>
                ))}
                <div className="hp-tags">
                  <button
                    type="button"
                    aria-pressed={row.mic_enabled}
                    onClick={() => edit({ mic_enabled: !row.mic_enabled })}
                  >
                    {row.mic_enabled ? "✓ Avec micro" : "Sans micro"}
                  </button>
                  {(compatible || row.crossplay_enabled) && (
                    <button
                      type="button"
                      aria-pressed={row.crossplay_enabled}
                      onClick={() =>
                        edit({ crossplay_enabled: !row.crossplay_enabled })
                      }
                    >
                      {row.crossplay_enabled
                        ? "✓ Crossplay accepté"
                        : "Accepter le crossplay"}
                    </button>
                  )}
                </div>
                {g?.hint && <small>{g.hint}</small>}
                <div className="hb-pick-head">
                  <button
                    type="button"
                    className="hp-accent"
                    disabled={row.is_primary}
                    onClick={() => edit({ is_primary: true })}
                  >
                    {row.is_primary
                      ? "★ Jeu principal"
                      : "Définir comme principal"}
                  </button>
                  <button
                    type="button"
                    className="hp-remove"
                    onClick={() => {
                      onChange(updateChoice(value, i, null));
                      expand(null);
                      if (value.length === 1) show(true);
                    }}
                  >
                    Retirer
                  </button>
                </div>
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}

export function StylePicker({
  options,
  value,
  onChange,
}: {
  options: { id: number; name: string; category?: string }[];
  value: number[];
  onChange: (v: number[]) => void;
}) {
  return (
    <div className="hb-pick">
      {[...new Set(options.map((o) => o.category))].map((group) => (
        <div className="hp-field" key={group || "other"}>
          <strong>{groupNames[group || ""] || "Autres préférences"}</strong>
          <div className="hp-tags">
            {options
              .filter((o) => o.category === group)
              .map((o) => {
                const yes = value.includes(o.id);
                return (
                  <button
                    type="button"
                    key={o.id}
                    aria-pressed={yes}
                    disabled={!yes && value.length >= 8}
                    onClick={() =>
                      onChange(
                        yes
                          ? value.filter((id) => id !== o.id)
                          : [...value, o.id],
                      )
                    }
                  >
                    {yes ? "✓ " : ""}
                    {o.name}
                  </button>
                );
              })}
          </div>
        </div>
      ))}
      {value.length >= 8 && (
        <small>Retire un choix pour en sélectionner un autre.</small>
      )}
    </div>
  );
}
