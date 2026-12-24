import { Icon } from "./Icon";
import { GameTile, PartySlots } from "./SessionKit";
import "./SquadBuilder.css";

export function SquadsHeading({
  count,
  onFriends,
}: {
  count: number;
  onFriends: () => void;
}) {
  return (
    <header className="hb-session hb-heading">
      <div>
        <span className="hb-label">Espace équipe</span>
        <h1>Mes squads</h1>
      </div>
      {count > 0 ? (
        <strong>
          {count} invitation{count > 1 ? "s" : ""}
        </strong>
      ) : (
        <button type="button" onClick={onFriends}>
          <Icon name="users" size={17} />
          Mes amis
          <Icon name="arrow-right" size={15} />
        </button>
      )}
    </header>
  );
}

type BuilderProps = {
  games: { id: number; name: string }[];
  name: string;
  gameId: string;
  maxMembers: number;
  working: boolean;
  onNameChange: (value: string) => void;
  onGameChange: (value: string) => void;
  onMaxChange: (value: number) => void;
  onCreate: () => void;
};

export function CreateTeam({
  games,
  name,
  gameId,
  maxMembers,
  working,
  onNameChange,
  onGameChange,
  onMaxChange,
  onCreate,
}: BuilderProps) {
  const game = games.find((g) => String(g.id) === gameId);
  const title = name.trim();
  return (
    <div className="hb-session squad-builder">
      <div className="hb-layout">
        <form
          className="hb-panel squad-form"
          onSubmit={(event) => {
            event.preventDefault();
            if (title && !working) onCreate();
          }}
        >
          <h2>Créer une squad</h2>
          <label>
            <span>
              Nom de la squad{" "}
              <small aria-hidden="true">{name.length} / 40</small>
            </span>
            <input
              required
              maxLength={40}
              value={name}
              onChange={(event) => onNameChange(event.target.value)}
              placeholder="Ex. Les Nocturnes"
              autoComplete="off"
              disabled={working}
            />
          </label>
          <label>
            <span>
              Jeu principal <small>Facultatif</small>
            </span>
            <span className="squad-select">
              <GameTile id={gameId} name={game?.name ?? null} />
              <select
                value={gameId}
                onChange={(event) => onGameChange(event.target.value)}
                disabled={working}
              >
                <option value="">Tous les jeux</option>
                {games.map((g) => (
                  <option key={g.id} value={g.id}>
                    {g.name}
                  </option>
                ))}
              </select>
              <Icon name="chevron-down" size={18} />
            </span>
          </label>
          <div className="squad-limit">
            <div>
              <strong>Taille maximale</strong>
              <small>De 2 à 12 membres, toi compris</small>
            </div>
            <div role="group" aria-label="Taille maximale">
              <button
                type="button"
                aria-label="Retirer une place"
                onClick={() => onMaxChange(maxMembers - 1)}
                disabled={working || maxMembers <= 2}
              >
                <Icon name="minus" />
              </button>
              <output aria-label="Nombre maximum de membres">
                {maxMembers}
              </output>
              <button
                type="button"
                aria-label="Ajouter une place"
                onClick={() => onMaxChange(maxMembers + 1)}
                disabled={working || maxMembers >= 12}
              >
                <Icon name="plus" />
              </button>
            </div>
          </div>
          <button
            className="hb-action"
            type="submit"
            disabled={!title || working}
          >
            <Icon name="users" size={19} />
            {working ? "Création en cours…" : "Créer ma squad"}
          </button>
        </form>
        <aside
          className="hb-panel squad-preview"
          aria-label="Aperçu de la squad"
        >
          <div className="squad-poster">
            <span className="hb-label">
              <Icon name="eye" size={15} />
              Aperçu
            </span>
            <div className="squad-crest">
              {title ? (
                Array.from(title).slice(0, 2).join("").toUpperCase()
              ) : (
                <Icon name="shield" size={29} />
              )}
            </div>
          </div>
          <div className="squad-info">
            <h2>{title || "Ta future squad"}</h2>
            <div>
              <GameTile id={gameId} name={game?.name ?? null} />
              {game?.name ?? "Tous les jeux"}
            </div>
            <div className="squad-roster">
              <strong>Membres</strong>
              <span>1 / {maxMembers}</span>
            </div>
            <PartySlots size={maxMembers} />
            <p>
              Tu seras chef de squad. Tu pourras ensuite inviter{" "}
              {maxMembers - 1} {maxMembers === 2 ? "ami" : "amis"} et planifier
              vos parties.
            </p>
          </div>
        </aside>
      </div>
    </div>
  );
}
