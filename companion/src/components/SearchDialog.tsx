import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import type { Section } from "../App";
import { supabase } from "../lib/supabase";
import { presenceLabel, type PresenceStatus } from "../lib/presence";
import { Icon, type IconName } from "./Icon";
import { GameTile } from "./SessionKit";
import { normalize } from "./gameCatalog";
import { gameArt } from "./gameArt";
import "./SearchDialog.css";

export type SearchTarget = {
  section: Section;
  setting?: "audio" | "appearance" | "performance" | "social" | "system";
  profileTab?: "privacy" | "library" | "games" | "progress" | "stats";
  gameName?: string;
  gameKey?: string;
  live?: boolean;
  squadTab?: "planning" | "chat" | "session";
};
type Game = {
  game_id: string;
  platform_id: string | null;
  gameName: string;
  platformName: string | null;
  is_primary: boolean;
};
type Title = { id: number; name: string; aliases: string[] };
type Player = {
  id: string;
  username: string;
  display_name: string | null;
  avatar_url: string | null;
  is_friend: boolean;
  status?: PresenceStatus;
};
type Tab = "all" | "players" | "games" | "pages";
type Result = {
  key: string;
  title: string;
  subtitle: string;
  icon: IconName;
  type: Exclude<Tab, "all">;
  badge?: number;
  current?: boolean;
  target?: SearchTarget;
  player?: Player;
  game?: Title;
  action?: () => void;
};
type Props = {
  userId?: string;
  current: Section;
  games: Game[];
  staff: boolean;
  badges: Partial<Record<Section | "notifications", number>>;
  voice: { channelName: string; muted: boolean; participantCount: number } | null;
  onClose: () => void;
  onJump: (target: SearchTarget) => void;
  onLogin: () => void;
  onVoice: () => void;
  onNotifications: () => void;
  onProfile: (id: string) => void;
  onMessage: (id: string) => void;
};
const categories: [Tab, string, IconName][] = [
  ["all", "Tout", "layout-grid"],
  ["players", "Joueurs", "users"],
  ["games", "Jeux", "gamepad"],
  ["pages", "Pages", "arrow-right"],
];
const pages: [SearchTarget, string, IconName, string, string][] = [
  [
    { section: "mates" },
    "Trouver des joueurs",
    "users",
    "Recherche par jeu et préférences",
    "mates équipe partenaires matching",
  ],
  [{ section: "play" }, "Jouer maintenant", "play", "Préparer une partie", "play now session rapide"],
  [{ section: "squads" }, "Squads", "shield", "Équipe et salons", "groupe team squad"],
  [{ section:"welcome" }, "Guide de bienvenue", "zap", "Tes jeux, ton audio et ta première recherche", "tutoriel tuto premier signal audio micro casque commencer premiers pas"],
  [{ section:"beta" }, "Centre de bêta", "flask", "Signaler un bug ou proposer une idée", "suggestions voter votes beta bug problème retour amélioration"],
  [{ section:"season" }, "Saison 1", "trophy","Nuit polaire · Missions et classements","prestige classement saison points défis cadre bannière récompenses quotidiennes"],
  [{ section: "home" }, "Accueil", "home", "Ton tableau de bord", "maison dashboard"],
  [{ section: "friends" }, "Amis", "user-check", "Amis et invitations", "demandes relations bloqués"],
  [
    { section: "messages" },
    "Messages",
    "message-circle",
    "Conversations privées et appels",
    "chat discussion messagerie mp",
  ],
  [
    { section: "profile" },
    "Mon profil",
    "user",
    "Identité et disponibilités",
    "pseudo avatar bannière compte",
  ],
  [
    { section: "profile", profileTab: "progress" },
    "Ma progression",
    "trophy",
    "Activité en jeu, XP, défis et réputation",
    "solo détection partage amis niveau féliciter hebdomadaire",
  ],
  [
    { section: "profile", profileTab: "stats" },
    "Mes statistiques",
    "activity",
    "Parties, coéquipiers récents et succès",
    "temps de jeu heures historique statistiques stats rejouer ensemble succès badge titres trophées récompense graphique",
  ],
  [
    { section: "profile", profileTab: "games" },
    "Mes jeux",
    "gamepad",
    "Modifier ma bibliothèque",
    "profil plateforme ajouter jeu",
  ],
  [
    { section: "profile", profileTab: "privacy" },
    "Confidentialité",
    "lock",
    "Visibilité du profil et contacts",
    "privé sécurité statut",
  ],
  [
    { section: "profile", profileTab: "library" },
    "Mes objets",
    "palette",
    "Cadres et bannières",
    "cosmétiques inventaire collection",
  ],
  [
    { section: "shop" },
    "Boutique",
    "sparkles",
    "Collections et soutien",
    "shop dragon abonnement hushback plus",
  ],
  [
    { section: "support" },
    "Support",
    "life-buoy",
    "Aide, tickets et signalements",
    "problème contact assistance",
  ],
  [
    { section: "mates", live: true },
    "Annonces en direct",
    "activity",
    "Rejoindre un groupe",
    "lfg publier partie",
  ],
  [
    { section: "squads", squadTab: "planning" },
    "Planning de la squad",
    "calendar",
    "Prochaines parties",
    "calendrier agenda horaires",
  ],
  [
    { section: "squads", squadTab: "chat" },
    "Salons de la squad",
    "headphones",
    "Discussion et vocal",
    "texte chat audio voix",
  ],
  [
    { section: "squads", squadTab: "session" },
    "Partie de la squad",
    "gamepad",
    "Créer ou rejoindre la session",
    "lancer",
  ],
  [{ section: "settings" }, "Paramètres", "settings", "Réglages de Companion", "options préférences"],
  [
    { section: "settings", setting: "audio" },
    "Audio et alertes",
    "headphones",
    "Paramètres du micro et des sons",
    "sonneries volume casque sortie haut-parleurs",
  ],
  [
    { section: "settings", setting: "appearance" },
    "Apparence",
    "palette",
    "Thème et taille du texte",
    "paramètres couleurs zoom interface",
  ],
  [
    { section: "settings", setting: "performance" },
    "Performances",
    "gauge",
    "Régler les effets visuels",
    "paramètres fluidité animations",
  ],
  [
    { section: "settings", setting: "social" },
    "Présence et chat",
    "message-circle",
    "Statut et activité",
    "paramètres invisible ligne",
  ],
  [
    { section: "settings", setting: "system" },
    "Compte et système",
    "monitor",
    "Session et démarrage",
    "paramètres déconnexion",
  ],
  [
    { section: "moderation" },
    "Modération",
    "shield",
    "Espace de l’équipe",
    "admin staff signalements tickets réunions",
  ],
];
const localTitles = Object.entries(gameArt).map(([id, [name]]) => ({ id: Number(id), name, aliases: [] }));
const matches = (list: string[], term: string) => {
  const tokens = term.split(/\s+/).map(normalize).filter(Boolean);
  const full = normalize(list.join(" "));
  return !term || (tokens.length > 0 && tokens.every((t) => full.includes(t)));
};
function GameResults(owned: Game[], catalog: Title[], term: string) {
  const rows: Result[] = [];
  for (const item of [...owned].sort((a, b) => Number(b.is_primary) - Number(a.is_primary))) {
    const title = catalog.find((g) => Number(g.id) === Number(item.game_id)) ?? {
      id: Number(item.game_id),
      name: item.gameName,
      aliases: [],
    };
    if (!matches([item.gameName, ...(title.aliases || []), item.platformName || ""], term)) continue;
    const gameKey = item.game_id + ":" + (item.platform_id ?? "none");
    rows.push({
      key: "owned-" + gameKey,
      title: item.gameName,
      subtitle: [item.platformName, "Trouver des joueurs"].filter(Boolean).join(" · "),
      icon: "gamepad",
      type: "games",
      game: title,
      target: { section: "mates", gameKey },
    });
  }
  for (const game of catalog) {
    if (
      owned.some((g) => Number(g.game_id) === Number(game.id)) ||
      !matches([game.name, ...(game.aliases || [])], term)
    )
      continue;
    rows.push({
      key: "game-" + game.id,
      title: game.name,
      subtitle: "Ajouter à mes jeux",
      icon: "plus",
      type: "games",
      game,
      target: { section: "profile", profileTab: "games", gameName: game.name },
    });
  }
  return rows;
}
function Avatar({ player }: { player: Player }) {
  const [failed, setFailed] = useState(false);
  const url = player.avatar_url;
  return (
    <span aria-hidden="true" className="hs-face">
      {url && !failed ? (
        <img src={url} alt="" referrerPolicy="no-referrer" onError={() => setFailed(true)} />
      ) : (
        Array.from(player.display_name || player.username)[0]?.toUpperCase()
      )}
      {player.is_friend && player.status && <i className={player.status} />}
    </span>
  );
}

type Reply = { key: string; rows: Player[]; error: boolean };
function usePlayers(enabled: boolean, term: string, onlyFriends: boolean, retry: number) {
  const [reply, setReply] = useState<Reply | null>(null);
  const key = JSON.stringify([term, onlyFriends, retry]);
  useEffect(() => {
    if (!enabled) {
      setReply(null);
      return;
    }
    let active = true;
    const controller = new AbortController();
    async function load() {
      try {
        const response = await supabase
          .rpc("hb_search_players_v32", { p_query: term, p_friends_only: onlyFriends })
          .abortSignal(controller.signal);
        if (!active) return;
        if (response.error) throw response.error;
        const rows: Player[] = response.data ?? [];
        setReply({ key, rows, error: false });
        const friends = rows.filter((p) => p.is_friend).map((p) => p.id);
        if (!friends.length) return;
        const presence = await supabase
          .rpc("get_presence_v15", { p_user_ids: friends })
          .abortSignal(controller.signal)
          .then(
            (result) => result,
            () => null,
          );
        if (!active || !presence?.data || presence.error) return;
        const statuses = new Map<string, PresenceStatus>(
          presence.data.map((p: { user_id: string; status: PresenceStatus }) => [p.user_id, p.status]),
        );
        setReply({ key, error: false, rows: rows.map((p) => ({ ...p, status: statuses.get(p.id) })) });
      } catch {
        if (active) setReply({ key, rows: [], error: true });
      }
    }
    const timer = window.setTimeout(() => void load(), term ? 280 : 0);
    return () => {
      active = false;
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [key, enabled, term, onlyFriends]);
  return enabled && reply?.key === key ? reply : null;
}

export default function SearchDialog({
  userId,
  current,
  games,
  staff,
  badges,
  voice,
  onClose,
  onJump,
  onLogin,
  onVoice,
  onNotifications,
  onProfile,
  onMessage,
}: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const [query, setQuery] = useState("");
  const [tab, setTab] = useState<Tab>("all");
  const [picked, setPicked] = useState("");
  const [friendsOnly, setFriendsOnly] = useState(false);
  const [online, setOnline] = useState(false);
  const [retry, setRetry] = useState(0);
  const [catalog, setCatalog] = useState<Title[]>(localTitles);
  const trimmed = query.trim();
  const handle = trimmed.startsWith("@");
  const term = trimmed.replace(/^@/, "").trim();
  const view = handle ? "players" : tab;
  const contacts = !term && !handle;
  const canSearch =
    !!userId && (view === "all" || view === "players") && (contacts || Array.from(term).length >= 3);
  const onlyFriends = contacts || (view === "players" && (friendsOnly || online));
  const response = usePlayers(canSearch, term.toLowerCase(), onlyFriends, retry);
  const waiting = canSearch && !response;
  useEffect(() => {
    const el = dialog.current!;
    el.showModal();
    input.current?.focus();
    return () => el.close();
  }, []);
  useEffect(() => {
    if (!userId) return;
    let active = true;
    void supabase
      .from("hb_game_catalog")
      .select("id,name,aliases")
      .order("sort_order")
      .then(({ data, error }) => {
        if (active && !error && data?.length) setCatalog(data);
      });
    return () => {
      active = false;
    };
  }, [userId]);
  useEffect(() => {
    list.current?.scrollTo(0, 0);
  }, [view, term, online, friendsOnly]);
  const actions: Result[] = [];
  function special(
    key: string,
    title: string,
    icon: IconName,
    subtitle: string,
    action: () => void,
    badge?: number,
  ) {
    if (matches([title, subtitle], term))
      actions.push({ key, title, icon, subtitle, action, type: "pages", badge });
  }
  if (!userId) special("login", "Se connecter", "log-in", "Accéder à mon compte", onLogin);
  if (voice)
    special(
      "voice",
      "Revenir au vocal",
      "headphones",
      voice.channelName + " · " + (voice.muted ? "Micro coupé" : voice.participantCount + " en ligne"),
      onVoice,
    );
  for (const [target, title, icon, subtitle, keywords] of pages) {
    if (target.section === "moderation" && !staff) continue;
    if (!userId && (target.section==="season" || target.section==="beta" || target.section==="welcome" || target.squadTab || target.profileTab || target.live)) continue;
    if (!matches([title, subtitle, keywords], term)) continue;
    const basic = Object.keys(target).length === 1;
    actions.push({
      key: "page-" + title,
      type: "pages",
      title,
      icon,
      subtitle,
      target,
      current: basic && target.section === current,
      badge: basic ? badges[target.section] : undefined,
    });
  }
  if (userId)
    special(
      "notifications",
      "Notifications",
      "bell",
      "Alertes et invitations",
      onNotifications,
      badges.notifications,
    );
  if (term)
    actions.sort(
      (a, b) =>
        Number(normalize(b.title).startsWith(normalize(term))) -
        Number(normalize(a.title).startsWith(normalize(term))),
    );
  const people: Result[] = (response?.rows ?? [])
    .filter(
      (p) =>
        view !== "players" ||
        ((!friendsOnly || p.is_friend) && (!online || (p.is_friend && p.status === "online"))),
    )
    .map((p) => ({
      key: "player-" + p.id,
      title: p.display_name || p.username,
      icon: "user",
      type: "players",
      player: p,
      subtitle:
        "@" + p.username + (p.is_friend ? " · Ami" + (p.status ? " · " + presenceLabel(p.status) : "") : ""),
    }));
  const titles = userId ? GameResults(games, catalog, term) : [];
  const groups: { label: string; rows: Result[] }[] = [];
  function add(label: string, rows: Result[]) {
    if (rows.length) groups.push({ label, rows });
  }
  if (view === "all") {
    if (term) {
      add("Joueurs", people.slice(0, 4));
      add("Jeux", titles.slice(0, 4));
      add("Pages et actions", actions);
    } else {
      add("Accès rapide", actions.slice(0, 3));
      add("Mes amis", people.slice(0, 3));
      add(
        games.length ? "Mes jeux" : "Découvrir des jeux",
        games.length ? titles.filter((t) => t.target?.gameKey).slice(0, 3) : titles.slice(0, 3),
      );
      add("Pages et actions", actions.slice(3));
    }
  } else if (view === "players") add(contacts ? "Mes amis" : "Joueurs", people);
  else if (view === "games") {
    add(
      "Mes jeux",
      titles.filter((t) => t.target?.gameKey),
    );
    add(
      "Catalogue",
      titles.filter((t) => !t.target?.gameKey),
    );
  } else add("Pages et actions", actions);
  const results = groups.flatMap((g) => g.rows);
  const selected = results.find((r) => r.key === picked) ?? results[0];
  function selectTab(next: Tab) {
    if (handle && next !== "players") setQuery(term);
    setTab(next);
    setPicked("");
    setOnline(false);
    setFriendsOnly(false);
    input.current?.focus();
  }
  function choose(row: Result) {
    onClose();
    if (row.player) onProfile(row.player.id);
    else if (row.target) onJump(row.target);
    else row.action?.();
  }
  function chat(p: Player) {
    if (p.is_friend) {
      onClose();
      onMessage(p.id);
    }
  }
  function shortcuts(e: KeyboardEvent<HTMLInputElement>) {
    if (e.nativeEvent.isComposing) return;
    if (e.key === "Enter" && selected) {
      e.preventDefault();
      if ((e.ctrlKey || e.metaKey) && selected.player?.is_friend) chat(selected.player);
      else choose(selected);
    }
    if (e.key === "ArrowUp" || e.key === "ArrowDown") {
      e.preventDefault();
      if (!selected) return;
      const next =
        (results.indexOf(selected) + (e.key === "ArrowUp" ? -1 : 1) + results.length) % results.length;
      setPicked(results[next].key);
      list.current?.querySelector("#hs-row-" + next)?.scrollIntoView({ block: "nearest" });
    }
  }
  const showHint = view === "players" && !contacts && Array.from(term).length < 3;
  const noLogin = !userId && (view === "players" || view === "games");
  const empty = !results.length && !waiting;
  const failed = response?.error;
  return (
    <dialog
      className="hs-dialog"
      ref={dialog}
      aria-label="Recherche HUSHBACK"
      onCancel={onClose}
      onClick={(e) => {
        if (e.target === dialog.current) onClose();
      }}
    >
      <div className="hs-inner">
        <header className="hs-header">
          <div className="hs-search">
            <Icon name="search" size={23} />
            <input
              ref={input}
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setPicked("");
              }}
              maxLength={65}
              type="text"
              autoComplete="off"
              spellCheck={false}
              role="combobox"
              aria-expanded="true"
              aria-autocomplete="list"
              aria-label="Rechercher dans HUSHBACK"
              aria-controls="hs-results"
              aria-activedescendant={selected ? "hs-row-" + results.indexOf(selected) : undefined}
              placeholder={
                view === "players"
                  ? "Chercher un pseudo…"
                  : view === "games"
                    ? "Un jeu, LoL, CS2…"
                    : view === "pages"
                      ? "Une page ou un réglage…"
                      : "Un pseudo, un jeu, une page…"
              }
              onKeyDown={shortcuts}
            />
            {query && (
              <button
                className="hs-clear"
                type="button"
                onClick={() => {
                  setQuery("");
                  setPicked("");
                  input.current?.focus();
                }}
              >
                Effacer
              </button>
            )}
            <button className="hs-close" aria-label="Fermer la recherche" onClick={onClose}>
              Échap
            </button>
          </div>
          <nav aria-label="Catégories de recherche">
            {categories.map(([id, label, icon]) => (
              <button key={id} aria-pressed={view === id} onClick={() => selectTab(id)}>
                <Icon name={icon} size={16} />
                {label}
              </button>
            ))}
          </nav>
        </header>
        {view === "players" && userId && (
          <div className="hs-filters">
            <button
              aria-pressed={friendsOnly}
              onClick={() => {
                setFriendsOnly(!friendsOnly);
                setOnline(false);
                setPicked("");
              }}
            >
              <Icon name="user-check" size={15} />
              Mes amis
            </button>
            <button
              aria-pressed={online}
              onClick={() => {
                setOnline(!online);
                setPicked("");
              }}
            >
              <i />
              Amis en ligne
            </button>
          </div>
        )}
        {view === "all" && !trimmed && userId && (
          <button className="hs-invite" onClick={() => selectTab("players")}>
            <span className="hs-at">@</span>
            <span>
              <strong>Retrouve un joueur</strong>
              <small>Commence par @ et saisis au moins 3 caractères de son pseudo.</small>
            </span>
            <Icon name="arrow-right" size={18} />
          </button>
        )}
        <div className="hs-scroll" ref={list}>
          {waiting && (
            <div className="hs-feedback" role="status">
              Recherche de joueurs…
            </div>
          )}
          {failed && (
            <div className="hs-feedback" role="alert">
              Recherche de joueurs indisponible.<button onClick={() => setRetry(retry + 1)}>Réessayer</button>
            </div>
          )}
          {empty && !failed && (
            <div className="hs-empty">
              <Icon name={noLogin ? "lock" : view === "players" ? "users" : "search"} size={32} />
              <strong>
                {noLogin
                  ? "Connecte-toi pour continuer"
                  : showHint
                    ? "Saisis au moins 3 caractères"
                    : contacts && view === "players"
                      ? online
                        ? "Aucun ami en ligne"
                        : "Retrouve tes amis"
                      : "Aucun résultat"}
              </strong>
              <span>
                {noLogin
                  ? "Retrouve tes amis et ta bibliothèque."
                  : showHint || view === "players"
                    ? "Recherche par pseudo, par exemple @Nova."
                    : "Essaie un autre mot ou change de catégorie."}
              </span>
              {noLogin ? (
                <button
                  onClick={() => {
                    onClose();
                    onLogin();
                  }}
                >
                  Se connecter
                </button>
              ) : view === "players" && (online || friendsOnly) ? (
                <button
                  onClick={() => {
                    setOnline(false);
                    setFriendsOnly(false);
                  }}
                >
                  Enlever les filtres
                </button>
              ) : (
                view === "players" && (
                  <button
                    onClick={() => {
                      onClose();
                      onJump({ section: "mates" });
                    }}
                  >
                    Trouver des joueurs par jeu
                  </button>
                )
              )}
            </div>
          )}
          <div id="hs-results" role="listbox" aria-label="Résultats">
            {groups.map((group) => (
              <div role="group" key={group.label} aria-label={group.label} className="hs-group">
                <h3>{group.label}</h3>
                <div className={group.label === "Accès rapide" ? "hs-grid" : "hs-stack"}>
                  {group.rows.map((row) => {
                    const active = row === selected;
                    return (
                      <div className={"hs-line" + (active ? " is-active" : "")} key={row.key}>
                        <button
                          className="hs-choice"
                          type="button"
                          role="option"
                          aria-selected={active}
                          id={"hs-row-" + results.indexOf(row)}
                          tabIndex={-1}
                          onPointerMove={() => {
                            if (!active) setPicked(row.key);
                          }}
                          onClick={() => choose(row)}
                        >
                          {row.player ? (
                            <Avatar player={row.player} />
                          ) : row.game ? (
                            <GameTile id={row.game.id} name={row.game.name} />
                          ) : (
                            <span className="hs-icon">
                              <Icon name={row.icon} size={19} />
                            </span>
                          )}
                          <span className="hs-text">
                            <strong>{row.title}</strong>
                            <small>{row.subtitle}</small>
                          </span>
                          {row.badge ? (
                            <b>{row.badge > 99 ? "99+" : row.badge}</b>
                          ) : row.current ? (
                            <em>Page ouverte</em>
                          ) : null}
                          <Icon name={row.game && !row.target?.gameKey ? "plus" : "arrow-right"} size={17} />
                        </button>
                        {row.player?.is_friend && (
                          <button
                            className="hs-write"
                            aria-label={"Écrire à " + row.title}
                            title="Envoyer un message"
                            onClick={() => chat(row.player!)}
                          >
                            <Icon name="message-circle" size={16} />
                            Message
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
          {!!userId && view === "all" && term && Array.from(term).length < 3 && (
            <p className="hs-tip">Dès 3 caractères, recherche aussi par pseudo.</p>
          )}
          {view === "all" && term && (people.length > 4 || titles.length > 4) && (
            <div className="hs-more">
              {people.length > 4 && <button onClick={() => selectTab("players")}>Voir les joueurs</button>}
              {titles.length > 4 && <button onClick={() => selectTab("games")}>Voir les jeux</button>}
            </div>
          )}
        </div>
        <footer>
          <span>
            <kbd>↑</kbd>
            <kbd>↓</kbd>Naviguer
          </span>
          <span>
            <kbd>Entrée</kbd>
            {selected?.player ? "Voir le profil" : "Ouvrir"}
          </span>
          {selected?.player?.is_friend && (
            <span>
              <kbd>Ctrl ↵</kbd>Message
            </span>
          )}
          <small role="status">
            {waiting ? "Recherche…" : results.length + " résultat" + (results.length > 1 ? "s" : "")}
          </small>
        </footer>
      </div>
    </dialog>
  );
}
