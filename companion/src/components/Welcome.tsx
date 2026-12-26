import { useCallback, useEffect, useRef, useState } from "react";
import { supabase } from "../lib/supabase";
import { GamePicker } from "./GamePicker";
import type { Choice, Device, Title } from "./gameCatalog";
import { Icon, type IconName } from "./Icon";
import { WelcomeAudio } from "./WelcomeAudio";
import "./Welcome.css";

type Player = { id: string; name: string; mode: string | null; platform: string | null };
type Snapshot = { stage: number; games: Choice[]; matches: Player[] | null };
type Props = {
  user: string;
  name: string;
  inCall: boolean;
  home: () => void;
  inventory: () => void;
  profile: (id: string) => void;
  play: () => void;
  reloadGames: () => void;
};
const steps: [string, IconName][] = [
  ["Tes jeux", "gamepad"],
  ["Ton audio", "headphones"],
  ["Tes coéquipiers", "users"],
  ["Ta bannière", "sparkles"],
];
export async function welcomeCheck(user: string) {
  const { data, error } = await supabase.rpc("hb_welcome_v38", { p_viewer: user, p_action: "check" });
  return !error && data?.offer === true;
}
const pair = (game: Choice) => game.game_id + "-" + game.platform_id;
export default function Welcome({ user, name, inCall, home, inventory, play, profile, reloadGames }: Props) {
  const [view, setView] = useState(0);
  const [progress, setProgress] = useState<Snapshot | null>(null);
  const [titles, setTitles] = useState<Title[]>([]);
  const [devices, setDevices] = useState<Device[]>([]);
  const [games, setGames] = useState<Choice[]>([]);
  const [selected, select] = useState("");
  const [busy, wait] = useState(false);
  const [issue, warn] = useState("");
  const [conflict, markConflict] = useState(false);
  const [catalogFail, failed] = useState(false);
  const [hits, show] = useState<Player[]>([]);
  const [ran, ranSearch] = useState(false);
  const lock = useRef(false),
    serial = useRef(0);
  const heading = useRef<HTMLHeadingElement>(null);
  const catalog = useCallback(async () => {
    failed(false);
    try {
      const [list, platforms] = await Promise.all([
        supabase.from("hb_game_catalog").select("*").order("sort_order").order("name"),
        supabase.from("platforms").select("id, name").eq("is_active", true).order("id"),
      ]);
      if (list.error || platforms.error || !list.data?.length || !platforms.data?.length) throw Error();
      setTitles(list.data as Title[]);
      setDevices(platforms.data as Device[]);
    } catch {
      failed(true);
    }
  }, []);
  const visit = useCallback(async () => {
    const n = ++serial.current;
    warn("");
    markConflict(false);
    try {
      const { data, error } = await supabase.rpc("hb_welcome_v38", { p_viewer: user, p_action: "visit" });
      if (error || !data) throw error;
      if (n === serial.current) {
        setProgress(data);
        setGames(data.games);
        select("");
      }
    } catch {
      if (n === serial.current) warn("Impossible de charger le guide. Tu peux le rouvrir depuis l’accueil.");
    }
  }, [user]);
  useEffect(() => {
    void visit();
    void catalog();
    return () => {
      serial.current++;
    };
  }, [visit, catalog]);
  useEffect(() => {
    heading.current?.focus({ preventScroll: true });
    heading.current?.closest(".gm-content")?.scrollTo(0, 0);
  }, [view]);
  const validGames = games.filter((g) => g.platform_id && titles.some((t) => t.id === g.game_id));
  const current =
    validGames.find((g) => pair(g) === selected) ?? validGames.find((g) => g.is_primary) ?? validGames[0];
  const label = (g: Choice) =>
    [titles.find((t) => t.id === g.game_id)?.name, devices.find((p) => p.id === g.platform_id)?.name]
      .filter(Boolean)
      .join(" · ");
  const ready = !!titles.length && !!devices.length;
  const complete = progress?.stage === 4;
  const resume = progress && progress.stage > 1 && !complete;
  function back(step: number) {
    warn("");
    markConflict(false);
    setView(step);
  }
  async function move(action: "start" | "games" | "audio" | "search", next: number) {
    if (lock.current || !progress) return;
    lock.current = true;
    wait(true);
    warn("");
    markConflict(false);
    const id = serial.current;
    try {
      const { data, error } = await supabase.rpc("hb_welcome_v38", {
        p_viewer: user,
        p_action: action,
        ...(action === "games" ? { p_games: games, p_previous: progress.games } : {}),
        ...(action === "search" ? { p_game: current?.game_id, p_platform: current?.platform_id } : {}),
      });
      if (id !== serial.current) return;
      if (error || !data || !Array.isArray(data.games)) throw error;
      if (action === "search") {
        if (data.stage !== 4 || !Array.isArray(data.matches)) throw Error();
        show(data.matches);
        ranSearch(true);
      }
      setProgress(data);
      setGames(data.games);
      if (action === "games") {
        select("");
        reloadGames();
      }
      setView(next);
    } catch (error) {
      if (id !== serial.current) return;
      const message = (error as { message?: string })?.message;
      if (message === "games_changed" || message === "invalid_guide_step") {
        warn("Ton profil a changé. Recharge tes jeux pour continuer.");
        markConflict(true);
      } else if (message === "choose_game" || message === "invalid_game_platform")
        warn("Choisis un jeu actif et sa plateforme pour continuer.");
      else warn("Cette étape n’a pas pu être confirmée. Vérifie ta connexion et réessaie.");
    } finally {
      lock.current = false;
      wait(false);
    }
  }
  const title = [
    "Bienvenue sur HUSHBACK",
    "À quoi tu joues ?",
    "On vérifie ton son ?",
    "Trouve tes coéquipiers",
    "Premier signal",
  ][view];
  const info = [
    "",
    "Ajoute un jeu et sa plateforme. Ouvre sa fiche pour choisir ton mode, ton rôle et tes préférences de jeu.",
    "Ces tests sont facultatifs. Tu peux continuer même sans casque ni micro.",
    "Lance une recherche avec l’un de tes jeux. Aucun message ni invitation ne sera envoyé.",
    "Ta bannière est dans Mes objets. Tu peux l’équiper quand tu veux.",
  ][view];
  const earned = complete && view === 4;
  return (
    <section className="ws-guide" aria-label="Guide de bienvenue">
      <div className="ws-top">
        <span className="ws-tag">
          <Icon name="zap" size={15} />{" "}
          {view ? (earned ? "GUIDE TERMINÉ" : "ÉTAPE " + view + " SUR 3") : "PREMIERS PAS"}
        </span>
        <button className="ws-link" onClick={home} disabled={busy}>
          {complete ? "Retour à l’accueil" : "Plus tard"} <Icon name="close" size={16} />
        </button>
      </div>
      <header className={"ws-hero " + (view === 0 ? "ws-intro" : earned ? "ws-earned" : "ws-small")}>
        <div className="ws-copy">
          <span>
            {view === 0 ? "SALUT, " + name : earned ? "BANNIÈRE DÉBLOQUÉE" : "HUSHBACK · PREMIER SIGNAL"}
          </span>
          <h1 tabIndex={-1} ref={heading}>
            {view === 0 ? (
              <>
                Bienvenue sur
                <br />
                <em>Hushback</em>
              </>
            ) : (
              title
            )}
          </h1>
          <p>
            {view
              ? info
              : complete
                ? "Tu as déjà obtenu la bannière Premier signal. Tu peux refaire le guide à tout moment."
                : "Choisis tes jeux, teste ton son et lance ta première recherche pour débloquer la bannière Premier signal."}
          </p>
          {view === 0 && (
            <div className="ws-buttons">
              <button
                className="ws-btn ws-primary"
                disabled={busy || !progress}
                onClick={() => move("start", resume ? progress.stage : 1)}
              >
                {!progress && !issue
                  ? "Chargement…"
                  : complete
                    ? "Refaire le guide"
                    : resume
                      ? "Reprendre le guide"
                      : "Commencer"}{" "}
                <Icon name="arrow-right" size={18} />
              </button>
              {complete ? (
                <button className="ws-btn" onClick={inventory}>
                  Mes objets
                </button>
              ) : (
                <button className="ws-btn" disabled={busy} onClick={home}>
                  Passer le guide
                </button>
              )}
            </div>
          )}
          {earned && (
            <div className="ws-buttons">
              <button className="ws-btn ws-primary" onClick={inventory}>
                <Icon name="palette" size={18} />
                Voir dans Mes objets
              </button>
              <button className="ws-btn" onClick={play}>
                Jouer maintenant
              </button>
            </div>
          )}
        </div>
      </header>
      {!earned && (
        <ol className="ws-steps">
          {steps.map(([text, icon], i) => {
            const done = view ? i < view - 1 : !!progress && progress.stage > i + 1;
            return (
              <li key={text} data-done={done} aria-current={i === view - 1 ? "step" : undefined}>
                <i>
                  <Icon name={done ? "check" : icon} size={20} />
                </i>
                <div>
                  <small>{i === 3 ? "RÉCOMPENSE" : "0" + (i + 1)}</small>
                  <b>{text}</b>
                </div>
              </li>
            );
          })}
        </ol>
      )}
      {view === 0 && (
        <div className="ws-preview">
          <div className="first-signal" />
          <div>
            <span className="ws-tag">{complete ? "DANS TES OBJETS" : "BANNIÈRE OFFERTE"}</span>
            <h2>Premier signal</h2>
            <p>À toi pour toujours, même si ta recherche ne trouve personne.</p>
          </div>
          <Icon name={complete ? "check" : "lock"} size={18} />
        </div>
      )}
      {view === 0 && !complete && (
        <p className="ws-hint">
          <Icon name="info" size={15} />
          Tu pourras reprendre le guide depuis l’accueil ou en cherchant « guide » avec Ctrl + K.
        </p>
      )}
      {view > 0 && !earned && (
        <div className="ws-stage">
          {(view === 1 || view === 3) &&
            !ready &&
            (catalogFail ? (
              <div className="ws-buttons" role="alert">
                Catalogue indisponible.
                <button className="ws-btn" onClick={catalog}>
                  Réessayer
                </button>
              </div>
            ) : (
              <p role="status">Chargement du catalogue…</p>
            ))}
          {view === 1 && ready && (
            <fieldset disabled={busy}>
              <GamePicker titles={titles} platforms={devices} value={games} onChange={setGames} />
              <p className="ws-hint">
                <Icon name="shield" size={15} />
                Ces choix seront enregistrés sur ton profil avec tes règles de confidentialité. L’option micro
                ne l’active pas.
              </p>
            </fieldset>
          )}
          {view === 2 && !busy && <WelcomeAudio inCall={inCall} />}
          {view === 2 && busy && <p role="status">Préparation de la recherche…</p>}
          {view === 3 &&
            ready &&
            (current ? (
              <div className="ws-match">
                <div>
                  <label>
                    Jeu et plateforme
                    <select value={pair(current)} disabled={busy} onChange={(e) => select(e.target.value)}>
                      {validGames.map((g) => (
                        <option key={pair(g)} value={pair(g)}>
                          {label(g)}
                        </option>
                      ))}
                    </select>
                  </label>
                  <p>
                    {current.crossplay_enabled
                      ? "Crossplay autorisé avec les joueurs qui l’acceptent."
                      : "Recherche sur ta plateforme uniquement."}
                  </p>
                  <button className="ws-link" disabled={busy} onClick={() => back(1)}>
                    Modifier mes jeux <Icon name="edit" size={15} />
                  </button>
                </div>
                <div className="ws-radar" aria-hidden="true">
                  <Icon name="users" size={34} />
                </div>
              </div>
            ) : (
              <div className="ws-buttons">
                <p>Ajoute un jeu et une plateforme pour chercher des coéquipiers.</p>
                <button className="ws-btn" onClick={() => back(1)}>
                  Choisir un jeu
                </button>
              </div>
            ))}
          <div className="ws-actions">
            <button className="ws-link" disabled={busy} onClick={() => back(view - 1)}>
              <Icon name="arrow-left" size={16} />
              Retour
            </button>
            <button
              className="ws-btn ws-primary"
              disabled={
                busy ||
                conflict ||
                (view === 1 && (!ready || !games.length || games.some((g) => !g.platform_id))) ||
                (view === 3 && !current)
              }
              onClick={() => move(view === 1 ? "games" : view === 2 ? "audio" : "search", view + 1)}
            >
              {busy
                ? "Un instant…"
                : view === 1
                  ? "Enregistrer et continuer"
                  : view === 2
                    ? "Continuer"
                    : "Lancer la recherche"}{" "}
              <Icon name={view === 3 ? "search" : "arrow-right"} size={17} />
            </button>
          </div>
        </div>
      )}
      {issue && (
        <div className="ws-error" role="alert">
          {issue}
          {(conflict || !progress) && (
            <button
              className="ws-btn"
              onClick={() => {
                if (conflict) back(1);
                void visit();
              }}
            >
              {conflict ? "Recharger mes jeux" : "Réessayer"}
            </button>
          )}
        </div>
      )}
      {earned && ran && (
        <div className="ws-stage">
          <h2>{hits.length ? "Joueurs à découvrir" : "Aucun joueur trouvé pour le moment"}</h2>
          <p>
            {current ? label(current) + " · " : ""}
            {hits.length
              ? "Ouvre un mini-profil pour faire connaissance."
              : "Ta récompense est acquise. Réessaie plus tard ou choisis un autre jeu."}
          </p>
          <div className="ws-hits">
            {hits.map((h) => (
              <button className="ws-btn" key={h.id} onClick={() => profile(h.id)}>
                <Icon name="user" size={18} />
                <span>
                  <b>{h.name}</b>
                  <small>{[h.platform, h.mode].filter(Boolean).join(" · ")}</small>
                </span>
                <Icon name="chevron-right" size={16} />
              </button>
            ))}
          </div>
          <button className="ws-link" onClick={() => back(3)}>
            Nouvelle recherche <Icon name="refresh" size={16} />
          </button>
        </div>
      )}
    </section>
  );
}
