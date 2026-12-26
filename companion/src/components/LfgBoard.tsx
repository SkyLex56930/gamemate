import { usePlayerLink } from "./PlayerLink";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { Session } from "@supabase/supabase-js";
import { supabase } from "../lib/supabase";
import { Icon } from "./Icon";
import { GameTile } from "./SessionKit";
import "./LfgBoard.css";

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

type Scope = "all" | "mine" | "applications";
type ApplicationState = "none" | "pending" | "accepted" | "declined" | "cancelled";

type LfgApplication = {
  application_id: string;
  applicant_id: string;
  display_name: string | null;
  username: string | null;
  avatar_url: string | null;
  message: string | null;
  status: Exclude<ApplicationState, "none">;
  created_at: string;
};

type LfgPost = {
  post_id: string;
  owner_id: string;
  owner_display_name: string | null;
  owner_username: string | null;
  owner_avatar_url: string | null;
  game_id: number;
  game_name: string;
  game_logo_url: string | null;
  platform_id: number | null;
  platform_name: string | null;
  title: string;
  description: string | null;
  mode_text: string | null;
  rank_text: string | null;
  region: string | null;
  mic_required: boolean;
  crossplay_enabled: boolean;
  starts_at: string;
  expires_at: string;
  post_status: "open" | "closed" | "cancelled";
  max_players: number;
  current_players: number;
  pending_count: number;
  application_state: ApplicationState;
  is_owner: boolean;
  squad_id: string | null;
  applications: LfgApplication[];
  created_at: string;
};

type FormState = {
  gameKey: string;
  title: string;
  description: string;
  mode: string;
  rank: string;
  region: string;
  micRequired: boolean;
  crossplay: boolean;
  startsAt: string;
  scheduled: boolean;
  duration: string;
  maxPlayers: string;
};

type LfgBoardProps = {
  onEditGames: () => void;
  session: Session;
  userGames: UserGame[];
  onOpenProfile: (userId: string) => void;
  onOpenMessages: (userId: string) => void;
  onOpenSquads: () => void;
};

export default function LfgBoard({
  onEditGames,
  session,
  userGames,
  onOpenProfile,
  onOpenMessages,
  onOpenSquads,
}: LfgBoardProps) {
  const primaryGame = userGames.find((game) => game.is_primary) ?? userGames[0] ?? null;

  const [scope, setScope] = useState<Scope>("all");
  const [gameFilter, setGameFilter] = useState("");
  const [posts, setPosts] = useState<LfgPost[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [showCreate, setShowCreate] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [expandedApplyId, setExpandedApplyId] = useState<string | null>(null);
  const [applyMessage, setApplyMessage] = useState("");
  const latestFeed = useRef(0);

  const filteredGames = useMemo(() => {
    const unique = new Map<string, UserGame>();
    for (const game of userGames) {
      if (!unique.has(game.game_id)) unique.set(game.game_id, game);
    }
    return [...unique.values()];
  }, [userGames]);

  const loadPosts = useCallback(
    async (background = false) => {
      const request = ++latestFeed.current;
      if (background) setRefreshing(true);
      else setLoading(true);
      setError("");

      const gameId = gameFilter ? Number(gameFilter) : null;
      const { data, error: loadError } = await supabase.rpc("get_lfg_feed_v8", {
        p_game_id: gameId,
        p_scope: scope,
        p_limit: 80,
      });

      if (request !== latestFeed.current) return;
      if (loadError) {
        setPosts([]);
        setError(lfgError(loadError.message));
      } else {
        setPosts((data ?? []) as LfgPost[]);
      }
      setLoading(false);
      setRefreshing(false);
    },
    [gameFilter, scope],
  );

  useEffect(() => {
    void loadPosts();
  }, [loadPosts]);

  useEffect(() => {
    const channel = supabase
      .channel(`gamemate-lfg-v8-${session.user.id}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "lfg_posts_v8" }, () => {
        void loadPosts(true);
      })
      .on("postgres_changes", { event: "*", schema: "public", table: "lfg_applications_v8" }, () => {
        void loadPosts(true);
      })
      .subscribe();

    return () => {
      void supabase.removeChannel(channel);
    };
  }, [loadPosts, session.user.id]);

  function openCreate() {
    setError("");
    setNotice("");
    setShowCreate(true);
  }

  function published() {
    setNotice("Ton annonce est en ligne.");
    setShowCreate(false);
    setExpandedApplyId(null);
    setScope("mine");
    setGameFilter("");
    if (scope === "mine" && !gameFilter) void loadPosts(true);
  }

  async function applyToPost(post: LfgPost) {
    setBusy(`apply-${post.post_id}`);
    setError("");
    setNotice("");
    const { error: applyError } = await supabase.rpc("apply_lfg_post_v8", {
      p_post_id: post.post_id,
      p_message: applyMessage.trim() || null,
    });
    if (applyError) {
      setError(lfgError(applyError.message));
    } else {
      setNotice(`Ta candidature a été envoyée à ${ownerName(post)}.`);
      setExpandedApplyId(null);
      setApplyMessage("");
      await loadPosts(true);
    }
    setBusy(null);
  }

  async function cancelApplication(post: LfgPost) {
    setBusy(`cancel-app-${post.post_id}`);
    setError("");
    const { error: cancelError } = await supabase.rpc("cancel_lfg_application_v8", {
      p_post_id: post.post_id,
    });
    if (cancelError) setError(lfgError(cancelError.message));
    else {
      setNotice("Ta candidature a été retirée.");
      await loadPosts(true);
    }
    setBusy(null);
  }

  async function respond(application: LfgApplication, accept: boolean) {
    setBusy(`${accept ? "accept" : "decline"}-${application.application_id}`);
    setError("");
    setNotice("");
    const { data, error: responseError } = await supabase.rpc("respond_lfg_application_v8", {
      p_application_id: application.application_id,
      p_accept: accept,
    });
    if (responseError) {
      setError(lfgError(responseError.message));
    } else {
      const result = data as { squad_id?: string } | null;
      setNotice(
        accept
          ? `${applicationName(application)} a rejoint ta squad${result?.squad_id ? "" : "."}`
          : `Candidature de ${applicationName(application)} refusée.`,
      );
      await loadPosts(true);
    }
    setBusy(null);
  }

  async function closePost(post: LfgPost) {
    setBusy(`close-${post.post_id}`);
    setError("");
    const { error: closeError } = await supabase.rpc("close_lfg_post_v8", { p_post_id: post.post_id });
    if (closeError) setError(lfgError(closeError.message));
    else {
      setNotice("L’annonce a été fermée.");
      await loadPosts(true);
    }
    setBusy(null);
  }

  return (
    <section className="lfg8">
      <header className="lfg8-hero">
        <div>
          <h2>
            Les annonces{" "}
            <span>
              <i /> En direct
            </span>
          </h2>
          <p>Rejoins une partie ou trouve les joueurs qui manquent à ta squad.</p>
        </div>
        <button type="button" className="lf-primary" onClick={userGames.length ? openCreate : onEditGames}>
          <Icon name="plus" size={19} />
          {userGames.length ? "Créer une annonce" : "Ajouter un jeu au profil"}
        </button>
      </header>

      <div className="lfg8-toolbar">
        <div className="lfg8-scopes" role="group" aria-label="Type d’annonces">
          <ScopeButton active={scope === "all"} onClick={() => setScope("all")} label="Toutes" />
          <ScopeButton active={scope === "mine"} onClick={() => setScope("mine")} label="Mes annonces" />
          <ScopeButton
            active={scope === "applications"}
            onClick={() => setScope("applications")}
            label="Mes candidatures"
          />
        </div>
        <label className="lfg8-game-filter">
          <Icon name="gamepad" size={18} />
          <span>Jeu</span>
          <select
            aria-label="Filtrer par jeu"
            value={gameFilter}
            onChange={(event) => setGameFilter(event.target.value)}
          >
            <option value="">Tous les jeux</option>
            {filteredGames.map((game) => (
              <option key={game.game_id} value={game.game_id}>
                {game.gameName}
              </option>
            ))}
          </select>
        </label>
        <button type="button" className="lfg8-refresh" disabled={refreshing} onClick={() => void loadPosts(true)}>
          {refreshing ? (
            "Actualisation…"
          ) : (
            <>
              <Icon name="refresh" size={15} /> Actualiser
            </>
          )}
        </button>
      </div>

      {showCreate && primaryGame && (
        <CreatePanel
          userId={session.user.id}
          initialGame={userGames.find((g) => String(g.game_id) === gameFilter) ?? primaryGame}
          userGames={userGames}
          onCancel={() => setShowCreate(false)}
          onPublished={published}
        />
      )}

      {notice ? (
        <div className="lfg8-feedback success" role="status">
          <span>
            <Icon name="check" size={16} />
          </span>
          {notice}
          <button type="button" onClick={() => setNotice("")} aria-label="Fermer">
            <Icon name="close" size={15} />
          </button>
        </div>
      ) : null}
      {error ? (
        <div className="lfg8-feedback error" role="alert">
          <span>
            <Icon name="alert-circle" size={16} />
          </span>
          {error}
          <button type="button" onClick={() => setError("")} aria-label="Fermer">
            <Icon name="close" size={15} />
          </button>
        </div>
      ) : null}

      {loading ? (
        <div className="lfg8-state">
          <i className="lfg8-spinner" />
          <h2>Chargement des annonces…</h2>
        </div>
      ) : error && !posts.length ? null : posts.length === 0 ? (
        <div className="lfg8-state">
          <span className="lfg8-state-icon">
            <Icon name={scope === "applications" ? "send" : "gamepad"} size={30} />
          </span>
          <h2>
            {gameFilter
              ? "Aucune annonce pour ce jeu"
              : scope === "all"
                ? "Aucune partie en cours de recrutement"
                : scope === "mine"
                  ? "Tu n’as pas encore publié d’annonce"
                  : "Aucune candidature pour le moment"}
          </h2>
          <p>
            {gameFilter
              ? "Change de jeu ou élargis ta recherche."
              : scope === "applications"
                ? "Tes demandes pour rejoindre une partie apparaîtront ici."
                : !userGames.length
                  ? "Ajoute un jeu à ton profil pour créer une annonce."
                  : "Choisis un jeu et propose une partie à la communauté."}
          </p>
          {gameFilter ? (
            <button onClick={() => setGameFilter("")}>Voir tous les jeux</button>
          ) : scope === "applications" ? (
            <button onClick={() => setScope("all")}>Parcourir les annonces</button>
          ) : null}
        </div>
      ) : (
        <div className="lfg8-grid">
          {posts.map((post) => (
            <LfgCard
              key={post.post_id}
              post={post}
              busy={busy}
              expandedApply={expandedApplyId === post.post_id}
              applyMessage={applyMessage}
              onApplyMessage={setApplyMessage}
              onToggleApply={() => {
                setExpandedApplyId((current) => (current === post.post_id ? null : post.post_id));
                setApplyMessage("");
              }}
              onApply={() => void applyToPost(post)}
              onCancelApplication={() => void cancelApplication(post)}
              onRespond={(application, accept) => void respond(application, accept)}
              onClose={() => void closePost(post)}
              onOpenProfile={onOpenProfile}
              onOpenMessages={onOpenMessages}
              onOpenSquads={onOpenSquads}
            />
          ))}
        </div>
      )}
    </section>
  );
}

function ScopeButton({ active, onClick, label }: { active: boolean; onClick: () => void; label: string }) {
  return (
    <button type="button" aria-pressed={active} className={active ? "active" : ""} onClick={onClick}>
      {label}
    </button>
  );
}

type ListingData = Pick<
  LfgPost,
  | "game_id"
  | "game_name"
  | "platform_name"
  | "title"
  | "description"
  | "mode_text"
  | "rank_text"
  | "region"
  | "mic_required"
  | "crossplay_enabled"
  | "starts_at"
  | "expires_at"
  | "max_players"
>;
function Listing({
  data,
  active = true,
  immediate = false,
}: {
  data: ListingData;
  active?: boolean;
  immediate?: boolean;
}) {
  const hasTags = data.mode_text || data.rank_text || data.region || data.mic_required || data.crossplay_enabled;
  return (
    <div className="lf-listing">
      <div className="lf-art" data-theme={data.game_id % 3}>
        <GameTile id={data.game_id} name={data.game_name} />
        <div>
          <strong>{data.game_name}</strong>
          <span>{data.platform_name || "Toutes plateformes"}</span>
        </div>
      </div>
      <div className="lf-copy">
        <h3>{data.title || "Le titre de ton annonce"}</h3>
        {data.description && <p>{data.description}</p>}
        {hasTags && (
          <div className="lf-tags">
            {data.mode_text && (
              <span>
                <Icon name="gamepad" size={14} />
                {data.mode_text}
              </span>
            )}
            {data.rank_text && (
              <span>
                <Icon name="trophy" size={14} />
                {data.rank_text}
              </span>
            )}
            {data.region && (
              <span>
                <Icon name="map-pin" size={14} />
                {data.region}
              </span>
            )}
            {data.mic_required && (
              <span>
                <Icon name="mic" size={14} />
                Micro requis
              </span>
            )}
            {data.crossplay_enabled && (
              <span>
                <Icon name="link" size={14} />
                Crossplay
              </span>
            )}
          </div>
        )}
        <dl>
          <div>
            <dt>
              <Icon name="users" size={17} />
              Équipe
            </dt>
            <dd>{data.max_players} joueurs</dd>
          </div>
          <div>
            <dt>
              <Icon name="calendar" size={17} />
              Début
            </dt>
            <dd>{immediate ? "Maintenant" : data.starts_at ? timeLabel(data.starts_at) : "À définir"}</dd>
          </div>
          <div>
            <dt>
              <Icon name="clock" size={17} />
              Fin de l’annonce
            </dt>
            <dd>{!active ? "Terminée" : data.expires_at ? timeLabel(data.expires_at) : "À définir"}</dd>
          </div>
        </dl>
      </div>
    </div>
  );
}

type SquadInfo = { owner_id: string; name: string; max_members: number; members: unknown[] };
const defaultTitle = (game: UserGame | null) =>
  game ? `Recherche de joueurs sur ${game.gameName}`.slice(0, 80) : "";
const day = 86400000;
function timingError(form: FormState, now: number) {
  if (!form.scheduled) return "";
  const start = new Date(form.startsAt);
  if (!Number.isFinite(start.getTime()) || toLocalDateTime(start) !== form.startsAt)
    return "Indique une date et une heure valides.";
  if (start.getTime() < now) return "Choisis une heure à venir ou sélectionne « Maintenant ».";
  if (start.getTime() > now + 30 * day) return "Choisis une date dans les 30 prochains jours.";
  return "";
}

function CreatePanel({
  userId,
  initialGame,
  userGames,
  onCancel,
  onPublished,
}: {
  userId: string;
  initialGame: UserGame;
  userGames: UserGame[];
  onCancel: () => void;
  onPublished: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const [form, setForm] = useState(() => makeInitialForm(initialGame));
  const [preview, setPreview] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [squad, setSquad] = useState<SquadInfo | null>();
  const [failed, setFailed] = useState(false);
  const [retry, setRetry] = useState(0);
  const [now, setNow] = useState(Date.now);
  const game = userGames.find((g) => userGameKey(g) === form.gameKey) ?? null;
  const members = Math.max(squad?.members.length ?? 0, 1);
  const minimum = Math.max(2, members);
  const size = Number(form.maxPlayers);
  const canEdit = squad !== undefined && (!squad || squad.owner_id === userId);
  const dateIssue = timingError(form, now);
  const titleLength = Array.from(form.title.trim()).length;
  const start = form.scheduled ? new Date(form.startsAt).getTime() : now;

  useEffect(() => {
    const dialog = ref.current!;
    dialog.showModal();
    const interval = window.setInterval(() => setNow(Date.now()), 15000);
    return () => {
      window.clearInterval(interval);
      dialog.close();
    };
  }, []);

  useEffect(() => {
    let stale = false;
    async function checkSquad() {
      try {
        const { data, error } = await supabase.rpc("get_my_squad_state");
        if (stale) return;
        if (error || !data) throw Error();
        const team: SquadInfo | null = data.active_squad ?? null;
        if (team) {
          const capacity = Math.min(12, Math.max(2, team.max_members, team.members.length));
          setForm((current) => ({ ...current, maxPlayers: String(capacity) }));
        }
        setSquad(team);
      } catch {
        if (!stale) setFailed(true);
      }
    }
    void checkSquad();
    return () => {
      stale = true;
    };
  }, [retry]);

  const set = <K extends keyof FormState>(key: K, value: FormState[K]) => {
    setError("");
    setForm((current) => ({ ...current, [key]: value }));
  };
  function selectGame(key: string) {
    const next = userGames.find((item) => userGameKey(item) === key);
    if (!next) return;
    setError("");
    setForm((old) => ({
      ...old,
      gameKey: key,
      title: old.title === defaultTitle(game) || !old.title.trim() ? defaultTitle(next) : old.title,
      mode: next.mode_text ?? "",
      rank: next.rank_text ?? "",
      micRequired: next.mic_enabled ?? false,
      crossplay: next.crossplay_enabled ?? true,
    }));
  }
  const invalid = !game
    ? "Choisis un jeu configuré dans ton profil."
    : titleLength < 4
      ? "Le titre doit contenir au moins 4 caractères."
      : dateIssue ||
        (size < members
          ? "Ta squad compte déjà plus de membres."
          : size === members
            ? size === 12
              ? "Ta squad est déjà complète (12 joueurs)."
              : "Augmente la taille de l’équipe pour libérer une place."
            : "");
  async function publish() {
    if (invalid || busy || !canEdit || !game) return;
    const instant = Date.now();
    setNow(instant);
    if (timingError(form, instant)) return;
    setBusy(true);
    setError("");
    try {
      const { error: issue } = await supabase.rpc("create_lfg_post_v8", {
        p_game_id: Number(game.game_id),
        p_platform_id: game.platform_id ? Number(game.platform_id) : null,
        p_title: form.title.trim(),
        p_description: form.description.trim() || null,
        p_mode_text: form.mode.trim() || null,
        p_rank_text: form.rank.trim() || null,
        p_region: form.region.trim() || null,
        p_mic_required: form.micRequired,
        p_crossplay_enabled: form.crossplay,
        p_starts_at: form.scheduled ? new Date(form.startsAt).toISOString() : null,
        p_duration_minutes: Number(form.duration),
        p_max_players: size,
      });
      if (issue) setError(lfgError(issue.message));
      else onPublished();
    } catch {
      setError("Publication interrompue. Vérifie ta connexion et tes annonces avant de réessayer.");
    } finally {
      setBusy(false);
    }
  }
  const listing: ListingData = {
    game_id: Number(game?.game_id),
    game_name: game?.gameName ?? "Choisis un jeu",
    platform_name: game?.platformName ?? null,
    title: form.title.trim(),
    description: form.description.trim(),
    mode_text: form.mode.trim(),
    rank_text: form.rank.trim(),
    region: form.region.trim(),
    mic_required: form.micRequired,
    crossplay_enabled: form.crossplay,
    max_players: size,
    starts_at: dateIssue ? "" : new Date(start).toISOString(),
    expires_at: dateIssue ? "" : new Date(start + Number(form.duration) * 60000).toISOString(),
  };
  const warning = failed
    ? "Impossible de vérifier ta squad."
    : squad && !canEdit
      ? "Seul le chef de ta squad peut publier une annonce."
      : invalid || error;
  return (
    <dialog
      ref={ref}
      className="lf-dialog"
      aria-labelledby="lf-name"
      onCancel={(e) => {
        e.preventDefault();
        if (!busy) onCancel();
      }}
    >
      <header className="lf-heading">
        <div className="lf-signal">
          <svg
            width="26"
            height="26"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <path d="M4 8h4l10-5v16L8 14H4a2 2 0 0 1-2-2v-2a2 2 0 0 1 2-2ZM8 8v6m-4 0 2 7h4l-2-7m13-5v4" />
          </svg>
        </div>
        <div>
          <span className="lf-eyebrow">Annonces en direct</span>
          <h2 id="lf-name">Créer une annonce</h2>
        </div>
        <button className="lf-close" type="button" onClick={onCancel} disabled={busy} aria-label="Fermer">
          <Icon name="close" />
        </button>
      </header>
      <div className="lf-views" role="group" aria-label="Affichage">
        <button aria-pressed={!preview} onClick={() => setPreview(false)}>
          <Icon name="edit" size={16} />
          Modifier
        </button>
        <button aria-pressed={preview} onClick={() => setPreview(true)}>
          <Icon name="eye" size={17} />
          Aperçu
        </button>
      </div>
      <div className="lf-main" data-preview={preview}>
        <fieldset className="lf-edit" disabled={busy}>
          <section>
            <h3>
              <Icon name="gamepad" />
              Ta partie
            </h3>
            <div className="lf-row lf-setup">
              <label>
                <span>Jeu et plateforme</span>
                <div className="lf-pick">
                  {game && <GameTile id={game.game_id} name={game.gameName} />}
                  <select
                    aria-label="Jeu et plateforme"
                    value={form.gameKey}
                    onChange={(e) => selectGame(e.target.value)}
                  >
                    {!game && <option value={form.gameKey}>Choisir un jeu</option>}
                    {userGames.map((g) => (
                      <option key={userGameKey(g)} value={userGameKey(g)}>
                        {g.gameName}
                        {g.platformName ? " · " + g.platformName : ""}
                      </option>
                    ))}
                  </select>
                </div>
              </label>
              <div className="lf-size">
                <span>Taille de l’équipe</span>
                <div role="group" aria-label="Taille de l’équipe">
                  <button
                    type="button"
                    aria-label="Réduire la taille"
                    disabled={!canEdit || size <= minimum}
                    onClick={() => set("maxPlayers", String(size - 1))}
                  >
                    <Icon name="minus" size={17} />
                  </button>
                  <output aria-live="polite">{size} joueurs</output>
                  <button
                    type="button"
                    aria-label="Augmenter la taille"
                    disabled={!canEdit || size >= 12}
                    onClick={() => set("maxPlayers", String(size + 1))}
                  >
                    <Icon name="plus" size={17} />
                  </button>
                </div>
              </div>
            </div>
            <label>
              <span>
                Titre de l’annonce <small>{form.title.length}/80</small>
              </span>
              <input
                aria-label="Titre de l’annonce"
                value={form.title}
                maxLength={80}
                onChange={(e) => set("title", e.target.value)}
                aria-invalid={titleLength < 4}
                placeholder="Ex. Deux joueurs pour une session classée"
              />
            </label>
            <label>
              <span>
                Description <small>{form.description.length}/320</small>
              </span>
              <textarea
                aria-label="Description"
                rows={2}
                maxLength={320}
                placeholder="Objectif, ambiance, rôles recherchés…"
                value={form.description}
                onChange={(e) => set("description", e.target.value)}
              />
            </label>
            <div className="lf-row lf-trio">
              <label>
                <span>Mode</span>
                <input
                  value={form.mode}
                  maxLength={60}
                  placeholder="Ex. Classé"
                  onChange={(e) => set("mode", e.target.value)}
                />
              </label>
              <label>
                <span>Rang</span>
                <input
                  value={form.rank}
                  maxLength={60}
                  placeholder="Tous niveaux"
                  onChange={(e) => set("rank", e.target.value)}
                />
              </label>
              <label>
                <span>Région</span>
                <input
                  value={form.region}
                  maxLength={60}
                  placeholder="Ex. EU Ouest"
                  onChange={(e) => set("region", e.target.value)}
                />
              </label>
            </div>
          </section>
          <section>
            <h3>
              <Icon name="calendar-clock" />
              Organisation
            </h3>
            <div className="lf-row lf-time">
              <div className="lf-start">
                <span>Début de la partie</span>
                <div role="group" aria-label="Début de la partie">
                  <button aria-pressed={!form.scheduled} onClick={() => set("scheduled", false)}>
                    <Icon name="zap" size={16} />
                    Maintenant
                  </button>
                  <button aria-pressed={form.scheduled} onClick={() => set("scheduled", true)}>
                    <Icon name="calendar" size={16} />
                    Planifier
                  </button>
                </div>
              </div>
              <label>
                <span>Durée de l’annonce</span>
                <select
                  aria-label="Durée de l’annonce"
                  value={form.duration}
                  onChange={(e) => set("duration", e.target.value)}
                >
                  <option value="30">30 minutes</option>
                  <option value="60">1 heure</option>
                  <option value="120">2 heures</option>
                  <option value="240">4 heures</option>
                  <option value="480">8 heures</option>
                </select>
              </label>
            </div>
            {form.scheduled && (
              <label>
                <span>
                  Date et heure locales <small>Dans les 30 jours</small>
                </span>
                <input
                  type="datetime-local"
                  aria-label="Date et heure locales"
                  min={toLocalDateTime(new Date(now))}
                  max={toLocalDateTime(new Date(now + 30 * day))}
                  aria-invalid={!!dateIssue}
                  value={form.startsAt}
                  onChange={(e) => set("startsAt", e.target.value)}
                />
              </label>
            )}
            <div className="lf-row lf-switches">
              <button
                role="switch"
                aria-checked={form.micRequired}
                onClick={() => set("micRequired", !form.micRequired)}
              >
                <Icon name="mic" size={17} />
                Micro obligatoire
                <i />
              </button>
              <button
                role="switch"
                aria-checked={form.crossplay}
                onClick={() => set("crossplay", !form.crossplay)}
              >
                <Icon name="link" size={17} />
                Crossplay autorisé
                <i />
              </button>
            </div>
          </section>
        </fieldset>
        <aside className="lf-preview" aria-label="Aperçu de l’annonce">
          <h3>
            <Icon name="eye" />
            Aperçu en direct
          </h3>
          <Listing data={listing} immediate={!form.scheduled} />
          {canEdit && (
            <div className="lf-remaining">
              <Icon name="user-plus" size={17} />
              {size - members === 1 ? "1 place à pourvoir" : Math.max(0, size - members) + " places à pourvoir"}
            </div>
          )}
        </aside>
      </div>
      <footer className="lf-actions">
        {warning ? (
          <div role="alert">
            <Icon name="alert-circle" size={18} />
            {warning}
            {failed && (
              <button
                onClick={() => {
                  setFailed(false);
                  setRetry((v) => v + 1);
                }}
              >
                Réessayer
              </button>
            )}
          </div>
        ) : (
          <div>
            <Icon name="info" size={17} />
            <span>
              {squad === undefined
                ? "Vérification de ta squad…"
                : squad
                  ? "Publier mettra à jour le jeu et la taille de ta squad."
                  : form.scheduled
                    ? "L’annonce sera visible dès sa publication."
                    : "L’annonce expirera automatiquement."}
            </span>
          </div>
        )}
        <div className="lf-cta">
          <button onClick={onCancel} disabled={busy}>
            Annuler
          </button>
          <button className="lf-primary" disabled={busy || !canEdit || !!invalid} onClick={() => void publish()}>
            <Icon name="send" size={17} />
            {busy ? "Publication…" : "Publier l’annonce"}
          </button>
        </div>
      </footer>
    </dialog>
  );
}

function LfgCard({
  post,
  busy,
  expandedApply,
  applyMessage,
  onApplyMessage,
  onToggleApply,
  onApply,
  onCancelApplication,
  onRespond,
  onClose,
  onOpenProfile,
  onOpenMessages,
  onOpenSquads,
}: {
  post: LfgPost;
  busy: string | null;
  expandedApply: boolean;
  applyMessage: string;
  onApplyMessage: (value: string) => void;
  onToggleApply: () => void;
  onApply: () => void;
  onCancelApplication: () => void;
  onRespond: (application: LfgApplication, accept: boolean) => void;
  onClose: () => void;
  onOpenProfile: (userId: string) => void;
  onOpenMessages: (userId: string) => void;
  onOpenSquads: () => void;
}) {
  const full = post.current_players >= post.max_players;
  const pendingApplications = (post.applications ?? []).filter((application) => application.status === "pending");
  const peek=usePlayerLink()??onOpenProfile;
  const active = post.post_status === "open" && new Date(post.expires_at).getTime() > Date.now();
  return (
    <article className={`lfg8-card ${post.is_owner ? "owner" : ""} ${active ? "" : "closed"}`}>
      <header>
        <button type="button" className="lfg8-owner" aria-haspopup="dialog" onClick={() => peek(post.owner_id)}>
          <span>
            {post.owner_avatar_url ? (
              <img src={post.owner_avatar_url} alt="" />
            ) : (
              ownerName(post).slice(0, 1).toUpperCase()
            )}
          </span>
          <span>
            <strong>{ownerName(post)}</strong>
            <small>{post.is_owner ? "Ton annonce" : `@${post.owner_username ?? "joueur"}`}</small>
          </span>
        </button>
        {active ? (
          <span className="lf-open">
            {full ? "Complet" : "Ouverte"}
            {post.squad_id ? "" : ` · ${post.current_players}/${post.max_players}`}
          </span>
        ) : (
          <span>Terminée</span>
        )}
      </header>
      <Listing data={post} active={active} />

      {post.is_owner && pendingApplications.length ? (
        <section className="lfg8-applications">
          <header>
            <strong>Candidatures</strong>
            <span>{pendingApplications.length} en attente</span>
          </header>
          {pendingApplications.map((application) => (
            <div key={application.application_id} className="lfg8-applicant">
              <button type="button" className="identity" aria-haspopup="dialog" onClick={() => peek(application.applicant_id)}>
                <span>
                  {application.avatar_url ? (
                    <img src={application.avatar_url} alt="" />
                  ) : (
                    applicationName(application).slice(0, 1).toUpperCase()
                  )}
                </span>
                <span>
                  <strong>{applicationName(application)}</strong>
                  <small>{application.message || "Souhaite rejoindre la partie"}</small>
                </span>
              </button>
              <div>
                <button
                  type="button"
                  className="decline"
                  disabled={busy === `decline-${application.application_id}`}
                  onClick={() => onRespond(application, false)}
                >
                  Refuser
                </button>
                <button
                  type="button"
                  disabled={busy === `accept-${application.application_id}`}
                  onClick={() => onRespond(application, true)}
                >
                  {busy === `accept-${application.application_id}` ? "Ajout…" : "Accepter"}
                </button>
              </div>
            </div>
          ))}
        </section>
      ) : null}

      {expandedApply &&
      active &&
      !full &&
      (post.application_state === "none" || post.application_state === "cancelled") ? (
        <div className="lfg8-apply-box">
          <textarea
            maxLength={180}
            value={applyMessage}
            onChange={(event) => onApplyMessage(event.target.value)}
            placeholder="Petit message pour le chef de squad (facultatif)…"
          />
          <div>
            <button type="button" className="secondary" onClick={onToggleApply}>
              Annuler
            </button>
            <button type="button" disabled={busy === `apply-${post.post_id}`} onClick={onApply}>
              {busy === `apply-${post.post_id}` ? "Envoi…" : "Envoyer ma candidature"}
            </button>
          </div>
        </div>
      ) : null}

      <footer>
        <div>
          <button type="button" className="link" onClick={() => onOpenProfile(post.owner_id)}>
            Profil
          </button>
          {!post.is_owner ? (
            <button type="button" className="link" onClick={() => onOpenMessages(post.owner_id)}>
              Message
            </button>
          ) : null}
        </div>
        <div>
          {post.is_owner ? (
            <>
              {active ? (
                <button
                  type="button"
                  className="secondary"
                  disabled={busy === `close-${post.post_id}`}
                  onClick={onClose}
                >
                  Fermer
                </button>
              ) : (
                <span className="lfg8-status declined">Annonce terminée</span>
              )}
              {post.squad_id ? (
                <button type="button" onClick={onOpenSquads}>
                  Ouvrir la squad
                </button>
              ) : null}
            </>
          ) : null}
          {!post.is_owner &&
          (post.application_state === "none" || post.application_state === "cancelled") &&
          !expandedApply &&
          !full &&
          active ? (
            <button type="button" onClick={onToggleApply}>
              Candidater
            </button>
          ) : null}
          {!post.is_owner && post.application_state === "pending" ? (
            <button
              type="button"
              className="secondary"
              disabled={busy === `cancel-app-${post.post_id}`}
              onClick={onCancelApplication}
            >
              Retirer ma demande
            </button>
          ) : null}
          {!post.is_owner && post.application_state === "accepted" ? (
            <button type="button" onClick={onOpenSquads}>
              Ouvrir ma squad
            </button>
          ) : null}
          {!post.is_owner && post.application_state === "declined" ? (
            <span className="lfg8-status declined">Non retenu</span>
          ) : null}
        </div>
      </footer>
    </article>
  );
}

function makeInitialForm(game: UserGame | null): FormState {
  return {
    gameKey: game ? userGameKey(game) : "",
    title: defaultTitle(game),
    description: "",
    mode: game?.mode_text ?? "",
    rank: game?.rank_text ?? "",
    region: "",
    micRequired: game?.mic_enabled ?? false,
    crossplay: game?.crossplay_enabled ?? true,
    scheduled: false,
    startsAt: toLocalDateTime(new Date(Date.now() + 30 * 60000)),
    duration: "120",
    maxPlayers: "5",
  };
}

function userGameKey(game: Pick<UserGame, "game_id" | "platform_id">) {
  return `${game.game_id}:${game.platform_id ?? "none"}`;
}

function ownerName(post: LfgPost) {
  return post.owner_display_name || post.owner_username || "Joueur HUSHBACK";
}

function applicationName(application: LfgApplication) {
  return application.display_name || application.username || "Joueur HUSHBACK";
}

function toLocalDateTime(date: Date) {
  const offset = date.getTimezoneOffset() * 60_000;
  return new Date(date.getTime() - offset).toISOString().slice(0, 16);
}

function timeLabel(value: string) {
  const date = new Date(value);
  const today = new Date();
  const sameDay = date.toDateString() === today.toDateString();
  return `${sameDay ? "Aujourd’hui" : date.toLocaleDateString("fr-FR", { weekday: "short", day: "numeric" })} · ${date.toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" })}`;
}

function lfgError(message?: string) {
  if (!message) return "Une erreur empêche l’action pour le moment.";
  const errors: Record<string, string> = {
    authentication_required: "Reconnecte-toi pour utiliser les annonces.",
    game_not_configured: "Ajoute ce jeu et cette plateforme à ton profil.",
    active_post_exists_for_game: "Tu as déjà une annonce active pour ce jeu.",
    only_squad_owner_can_publish: "Seul le chef de ta squad peut publier une annonce.",
    already_in_active_squad: "Tu fais déjà partie d’une squad active.",
    applicant_already_in_squad: "Ce joueur a déjà rejoint une autre squad.",
    owner_already_in_another_squad: "Ta squad active ne correspond plus à cette annonce.",
    post_closed: "Cette annonce est terminée ou complète.",
    post_full: "La squad est déjà complète.",
    user_blocked: "Cette action est impossible entre ces deux comptes.",
    max_players_below_current_squad: "La taille choisie est inférieure au nombre de membres de ta squad.",
    invalid_title: "Le titre doit contenir entre 4 et 80 caractères.",
    invalid_game: "Ce jeu n’est plus disponible.",
    invalid_start_time: "Choisis une heure comprise entre maintenant et les 30 prochains jours.",
  };
  const key = Object.keys(errors).find((item) => message.includes(item));
  return key ? errors[key] : "Impossible de terminer cette action. Vérifie ta connexion et réessaie.";
}
