import { PlayerLink } from "../components/PlayerLink";
import { useEffect, useRef, useState } from "react";
import type { Session } from "@supabase/supabase-js";
import { supabase } from "../lib/supabase";
import { Icon, type IconName } from "../components/Icon";
import { GameTile, PartySlots } from "../components/SessionKit";
import "./PlayNowPage.css";

type UserGame = {
  game_id: string;
  platform_id: string | null;
  is_primary: boolean;
  rank_text: string | null;
  role_text: string | null;
  mode_text: string | null;
  mic_enabled: boolean;
  crossplay_enabled: boolean;
  gameName: string;
  platformName: string | null;
};

type LookingForOption = { id: string; label: string; slug: string };

type PlayNowProps = {
  session: Session | null;
  userGames: UserGame[];
  lookingFor: LookingForOption[];
  profileCompletion?: number;
  onLogin: () => void;
  onOpenProfile?: (userId: string) => void;
  onOpenSettings?: () => void;
};

type SearchMode = "fast" | "balanced" | "precise";
type SearchStatus = "idle" | "searching" | "results" | "error";

type MateResult = {
  user_id: string;
  username: string | null;
  display_name: string | null;
  avatar_url: string | null;
  bio: string | null;
  region: string | null;
  language: string | null;
  game_id: string | number | null;
  game_name: string | null;
  platform_name: string | null;
  rank_text: string | null;
  role_text: string | null;
  mode_text: string | null;
  mic_enabled: boolean | null;
  crossplay_enabled: boolean | null;
  is_primary: boolean | null;
};

const searchModes: Array<{
  id: SearchMode;
  title: string;
  icon: IconName;
  description: string;
}> = [
  {
    id: "fast",
    title: "Rapide",
    icon: "zap",
    description: "Affiche tous les profils qui respectent tes filtres.",
  },
  {
    id: "balanced",
    title: "Équilibré",
    icon: "gauge",
    description:
      "Priorité aux profils proches de ton rang, de ton rôle et de ton mode de jeu.",
  },
  {
    id: "precise",
    title: "Précis",
    icon: "target",
    description:
      "Écarte les profils dont le rang ou le rôle renseigné diffère du tien.",
  },
];
function gameKey(game: UserGame) {
  return JSON.stringify([game.game_id, game.platform_id ?? game.platformName]);
}

export default function PlayNowPage({
  session,
  userGames,
  lookingFor,
  profileCompletion = 0,
  onLogin,
  onOpenProfile,
  onOpenSettings,
}: PlayNowProps) {
  const [picked, setPicked] = useState("");
  const selectedGame =
    userGames.find((g) => gameKey(g) === picked) ??
    userGames.find((g) => g.is_primary) ??
    userGames[0] ??
    null;
  const key = selectedGame ? gameKey(selectedGame) : "";
  const [preferences, setPreferences] = useState<{
    key: string;
    mic: boolean;
    cross: boolean;
  } | null>(null);
  const filters =
    preferences?.key === key
      ? preferences
      : {
          key,
          mic: selectedGame?.mic_enabled ?? true,
          cross: selectedGame?.crossplay_enabled ?? true,
        };
  const { mic: micRequired, cross: crossplay } = filters;
  const [intentId, setIntentId] = useState("");
  const selectedIntent =
    lookingFor.find((o) => o.id === intentId) ??
    lookingFor.find((o) => o.slug === "play-now") ??
    lookingFor[0];
  const [partySize, setPartySize] = useState(2);
  const [searchMode, setSearchMode] = useState<SearchMode>("balanced");
  const mode = searchModes.find((m) => m.id === searchMode)!;
  const [status, setStatus] = useState<SearchStatus>("idle");
  const [results, setResults] = useState<MateResult[]>([]);
  const [error, setError] = useState("");
  const request = useRef<AbortController | null>(null);
  useEffect(() => {
    resetSearch();
    return () => request.current?.abort();
  }, [key, session?.user.id]);

  function resetSearch() {
    request.current?.abort();
    request.current = null;
    setStatus("idle");
    setResults([]);
    setError("");
  }

  async function startSearch() {
    if (!session) return onLogin();
    if (!selectedGame || request.current) return;
    const controller = new AbortController();
    request.current = controller;
    setError("");
    setResults([]);
    setStatus("searching");
    try {
      const gameId = Number(selectedGame.game_id);
      if (!Number.isFinite(gameId)) throw Error("Invalid game");
      const { data, error: rpcError } = await supabase
        .rpc("find_mates_profiles", {
          p_game_id: gameId,
          p_allow_crossplay: crossplay,
        })
        .abortSignal(controller.signal);
      if (controller.signal.aborted) return;
      if (rpcError) throw rpcError;
      let candidates = (data ?? []) as MateResult[];
      if (micRequired)
        candidates = candidates.filter((candidate) => candidate.mic_enabled);
      if (!crossplay && selectedGame.platformName) {
        candidates = candidates.filter(
          (candidate) => candidate.platform_name === selectedGame.platformName,
        );
      }
      if (searchMode === "precise") {
        candidates = candidates.filter((candidate) => {
          const sameRank =
            !selectedGame.rank_text ||
            !candidate.rank_text ||
            candidate.rank_text === selectedGame.rank_text;
          const sameRole =
            !selectedGame.role_text ||
            !candidate.role_text ||
            candidate.role_text === selectedGame.role_text;
          return sameRank && sameRole;
        });
      }
      if (searchMode === "balanced") {
        candidates = [...candidates].sort(
          (a, b) =>
            matchSignals(b, selectedGame, micRequired) -
            matchSignals(a, selectedGame, micRequired),
        );
      }

      setResults(candidates.slice(0, Math.max(1, partySize - 1) * 6));

      setStatus("results");
    } catch {
      if (!controller.signal.aborted) {
        setError("Recherche impossible. Vérifie ta connexion et réessaie.");
        setStatus("error");
      }
    } finally {
      if (request.current === controller) request.current = null;
    }
  }

  if (!session)
    return (
      <section className="hb-session hbq hbq-center">
        <Icon name="lock" size={30} />
        <h1>Jouer maintenant</h1>
        <p>
          Connecte-toi pour trouver des joueurs avec tes jeux et tes
          préférences.
        </p>
        <button type="button" onClick={onLogin}>
          Se connecter
        </button>
      </section>
    );
  if (status === "searching")
    return (
      <section className="hb-session hbq hbq-center">
        <div className="hbq-radar">
          <img src="/hushback/ghost.svg" alt="" />
        </div>
        <span className="hb-label" role="status">
          Recherche en cours…
        </span>
        <h1>{selectedGame?.gameName}</h1>
        <p>
          {[selectedIntent?.label, partySize + " joueurs", mode.title]
            .filter(Boolean)
            .join(" · ")}
        </p>
        <button type="button" onClick={resetSearch}>
          Annuler la recherche
        </button>
      </section>
    );
  if (status === "results")
    return (
      <ResultsView
        game={selectedGame}
        results={results}
        onRetry={() => void startSearch()}
        onEdit={resetSearch}
        onOpenProfile={onOpenProfile}
      />
    );

  return (
    <div className="hb-session hbq">
      <header className="hb-heading">
        <div>
          <span className="hb-label">Recherche de joueurs</span>
          <h1>Jouer maintenant</h1>
        </div>
        {profileCompletion < 70 && onOpenSettings && (
          <button
            className="hbq-profile"
            type="button"
            onClick={onOpenSettings}
            title="Ajoute ton rang et ton rôle pour affiner la recherche"
          >
            <span
              style={{
                background:
                  "conic-gradient(var(--hb-accent) " +
                  profileCompletion +
                  "%,#ffffff15 0)",
              }}
            >
              {profileCompletion} %
            </span>
            Compléter mon profil <Icon name="arrow-right" size={15} />
          </button>
        )}
      </header>
      <div className="hb-layout">
        <div className="hb-panel hbq-controls">
          <section>
            <div className="hbq-row">
              <h2>À quoi veux-tu jouer ?</h2>
              {userGames.length > 0 && onOpenSettings && (
                <button
                  type="button"
                  className="hbq-manage"
                  onClick={onOpenSettings}
                >
                  <Icon name="edit" size={15} />
                  Gérer mes jeux
                </button>
              )}
            </div>
            <div className="hbq-games">
              {userGames.map((game) => (
                <button
                  type="button"
                  key={gameKey(game)}
                  aria-pressed={gameKey(game) === key}
                  onClick={() => {
                    if (gameKey(game) !== key) {
                      setPicked(gameKey(game));
                      setPreferences(null);
                      resetSearch();
                    }
                  }}
                >
                  <GameTile id={game.game_id} name={game.gameName} />
                  <span>
                    <strong>{game.gameName}</strong>
                    <small>
                      {[game.platformName, game.is_primary ? "Principal" : null]
                        .filter(Boolean)
                        .join(" · ")}
                    </small>
                  </span>
                  {key === gameKey(game) && (
                    <i>
                      <Icon name="check" size={14} />
                    </i>
                  )}
                </button>
              ))}
              {userGames.length <= 1 && onOpenSettings && (
                <button
                  type="button"
                  className="hbq-add"
                  onClick={onOpenSettings}
                >
                  <Icon name="plus" size={17} />
                  Ajouter un jeu
                </button>
              )}
            </div>
          </section>
          <section className="hbq-session">
            <div>
              <h2>Ambiance</h2>
              <div className="hbq-choices">
                {lookingFor.map((o) => (
                  <button
                    type="button"
                    key={o.id}
                    aria-pressed={o.id === selectedIntent?.id}
                    onClick={() => setIntentId(o.id)}
                  >
                    <Icon name={intentIcon(o.slug)} size={16} />
                    {o.label}
                  </button>
                ))}
                {!lookingFor.length && (
                  <p>Session libre. Ajoute tes préférences dans ton profil.</p>
                )}
              </div>
            </div>
            <div>
              <h2>Taille du groupe</h2>
              <div className="hbq-choices hbq-size">
                {[2, 3, 4, 5].map((n) => (
                  <button
                    key={n}
                    type="button"
                    aria-label={n + " joueurs, toi compris"}
                    aria-pressed={partySize === n}
                    onClick={() => setPartySize(n)}
                  >
                    {n}
                  </button>
                ))}
              </div>
            </div>
          </section>
          <section>
            <h2>Mode de recherche</h2>
            <div className="hbq-choices hbq-modes">
              {searchModes.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setSearchMode(m.id)}
                  aria-pressed={searchMode === m.id}
                >
                  <Icon name={m.icon} size={17} />
                  {m.title}
                </button>
              ))}
            </div>
            <p aria-live="polite">{mode.description}</p>
          </section>
        </div>
        <aside className="hb-panel hbq-summary" aria-label="Ta session">
          <div className="hbq-cover">
            <span className="hb-label">Ta session</span>
            <div>
              <GameTile
                id={selectedGame?.game_id ?? null}
                name={selectedGame?.gameName ?? null}
              />
              <div>
                <h2>{selectedGame?.gameName ?? "Choisis un jeu"}</h2>
                <p>
                  {[selectedGame?.platformName, selectedIntent?.label]
                    .filter(Boolean)
                    .join(" · ")}
                </p>
              </div>
            </div>
          </div>
          <div className="hbq-details">
            <div className="hbq-row">
              <div>
                <strong>{partySize} joueurs</strong>
                <small>Toi compris</small>
              </div>
              <PartySlots size={partySize} />
            </div>
            <div className="hbq-switches">
              <Toggle
                icon="mic"
                label="Micro requis"
                checked={micRequired}
                onChange={() =>
                  setPreferences({ ...filters, mic: !micRequired })
                }
              />
              <Toggle
                icon="globe"
                label="Crossplay"
                checked={crossplay}
                onChange={() =>
                  setPreferences({ ...filters, cross: !crossplay })
                }
              />
            </div>
            {status === "error" && <p role="alert">{error}</p>}
            {selectedGame ? (
              <button
                type="button"
                className="hb-action"
                onClick={() => void startSearch()}
              >
                <Icon name="search" size={18} />
                {status === "error" ? "Réessayer" : "Lancer la recherche"}
              </button>
            ) : (
              <p>Ajoute un jeu à ton profil pour lancer la recherche.</p>
            )}
          </div>
        </aside>
      </div>
    </div>
  );
}

function Toggle({
  icon,
  label,
  checked,
  onChange,
}: {
  icon: IconName;
  label: string;
  checked: boolean;
  onChange: () => void;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      onClick={onChange}
    >
      <Icon name={icon} size={18} />
      {label}
      <i />
    </button>
  );
}

function ResultsView({
  game,
  results,
  onRetry,
  onEdit,
  onOpenProfile,
}: {
  game: UserGame | null;
  results: MateResult[];
  onRetry: () => void;
  onEdit: () => void;
  onOpenProfile?: (userId: string) => void;
}) {
  return (
    <div className="hb-session hbq">
      <header className="hb-heading">
        <div>
          <span className="hb-label">Résultats</span>
          <h1>
            {results.length
              ? `${results.length} joueur${results.length > 1 ? "s" : ""} à découvrir`
              : "Aucun profil trouvé"}
          </h1>
          <p>{game?.gameName ?? "Recherche HUSHBACK"}</p>
        </div>
        <div>
          <button type="button" onClick={onEdit}>
            Modifier
          </button>
          <button type="button" className="hbq-retry" onClick={onRetry}>
            Relancer
          </button>
        </div>
      </header>
      {results.length === 0 ? (
        <section className="hbq-center">
          <span>
            <Icon name="search" size={28} />
          </span>
          <h2>Essaie d’autres critères</h2>
          <p>
            Tu peux changer de jeu, activer le crossplay ou assouplir les
            filtres.
          </p>
          <button type="button" onClick={onEdit}>
            Modifier les paramètres
          </button>
        </section>
      ) : (
        <div className="hbq-result-grid">
          {results.map((mate) => {
            const name =
              mate.display_name || mate.username || "Joueur HUSHBACK";
            const reasons = buildReasons(mate, game);
            return (
              <article className="hb-panel" key={mate.user_id}>
                <div className="hbq-result-top">
                  <span className="hbq-result-avatar">
                    {mate.avatar_url ? (
                      <img src={mate.avatar_url} alt={name} />
                    ) : (
                      name.slice(0, 1).toUpperCase()
                    )}
                  </span>
                  <div>
                    <strong><PlayerLink id={mate.user_id}>{name}</PlayerLink></strong>
                    <small>
                      {[mate.platform_name, mate.rank_text]
                        .filter(Boolean)
                        .join(" · ") || "Profil HUSHBACK"}
                    </small>
                  </div>
                </div>
                <p>{mate.bio || "Aucune présentation pour le moment."}</p>
                <div className="hbq-result-reasons">
                  {reasons.map((reason) => (
                    <span key={reason}>
                      <Icon name="check" size={12} /> {reason}
                    </span>
                  ))}
                </div>
                {onOpenProfile && (
                  <button
                    type="button"
                    onClick={() => onOpenProfile(mate.user_id)}
                  >
                    Voir le profil <Icon name="arrow-right" size={14} />
                  </button>
                )}
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}

function matchSignals(
  candidate: MateResult,
  game: UserGame,
  micRequired: boolean,
) {
  let value = 0;
  if (game.rank_text && candidate.rank_text === game.rank_text) value += 2;
  if (game.role_text && candidate.role_text === game.role_text) value += 2;
  if (game.mode_text && candidate.mode_text === game.mode_text) value += 1;
  if (candidate.mic_enabled === micRequired) value += 1;
  return value;
}

function buildReasons(candidate: MateResult, game: UserGame | null) {
  return [
    game?.platformName && candidate.platform_name === game.platformName
      ? "Même plateforme"
      : null,
    game?.rank_text && candidate.rank_text === game.rank_text
      ? "Même rang"
      : null,
    game?.role_text && candidate.role_text === game.role_text
      ? "Même rôle"
      : null,
    candidate.mic_enabled ? "Micro" : null,
  ].filter(Boolean) as string[];
}

function intentIcon(slug: string): IconName {
  if (slug.includes("rank") || slug.includes("compet")) return "trophy";
  if (slug.includes("friend")) return "user-plus";
  if (slug.includes("team") || slug.includes("squad")) return "users";
  return "play";
}
