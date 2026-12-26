import { useCallback, useEffect, useRef, useState } from "react";
import { supabase } from "../lib/supabase";
import { usePlayer } from "../lib/journey";
import { usePlayerLink } from "./PlayerLink";
import { TrophyCase, honours, type Milestones } from "./Honours";
import { GameTile } from "./SessionKit";
import { Icon } from "./Icon";
import "./Statistics.css";

type Day = { day: string; games: number; seconds: number; xp: number };
type Game = { game_id: number | null; name: string | null; duration: number | null; games: number };
type Mate = {
  player: string;
  nickname: string;
  username: string | null;
  avatar_url: string | null;
  game: string | null;
  games: number;
  ended: string;
  action: "squad" | "invite" | "create" | "profile" | "pending";
};
type Report = {
  days: Day[];
  missing: number;
  previous: number;
  games: Game[];
  mates: Mate[];
  title: string | null;
  awards: Milestones;
};
type Measure = "games" | "seconds" | "xp";
const metrics = [
  { id: "games", label: "Parties", icon: "gamepad" },
  { id: "seconds", label: "En squad", icon: "clock" },
  { id: "xp", label: "XP gagnés", icon: "zap" },
] as const;
const format = (n: number) => n.toLocaleString("fr-FR");
const plays = (n: number) => format(n) + (n === 1 ? " partie" : " parties");
function duration(n: number) {
  const m = Math.floor(n / 60);
  return m >= 60 ? Math.floor(m / 60) + " h " + String(m % 60).padStart(2, "0") : m + " min";
}
function date(iso: string, weekday = false) {
  return new Date(iso).toLocaleDateString(
    "fr-FR",
    weekday
      ? { weekday: "short", timeZone: "Europe/Paris" }
      : { day: "numeric", month: "short", timeZone: "Europe/Paris" },
  );
}
const sum = (days: Day[], key: Measure) => days.reduce((n, d) => n + d[key], 0);
function Chart({ data }: { data: Report }) {
  const [metric, select] = useState<Measure>("games");
  const [point, setPoint] = useState<number | null>(null);
  const { days, previous, missing } = data;
  const total = sum(days, "games");
  const diff = total - previous;
  const size = days.length === 7 ? 1 : 7;
  const bins: { day: string; end: string; games: number; seconds: number; xp: number }[] = [];
  for (let end = days.length; end > 0; end -= size) {
    const part = days.slice(Math.max(0, end - size), end);
    bins.unshift({
      day: part[0].day,
      end: part[part.length - 1].day,
      games: sum(part, "games"),
      seconds: sum(part, "seconds"),
      xp: sum(part, "xp"),
    });
  }
  const max = Math.max(1, ...bins.map((d) => d[metric]));
  const hours = (games: number, seconds: number) =>
    games > 0 && !seconds ? "Durée inconnue" : duration(seconds);
  const label = (bin: (typeof bins)[number]) =>
    (bin.day === bin.end ? date(bin.day) : date(bin.day) + " – " + date(bin.end)) +
    " · " +
    plays(bin.games) +
    " · " +
    hours(bin.games, bin.seconds) +
    " · " +
    format(bin.xp) +
    " XP";
  function value(n: number) {
    if (metric !== "seconds") return String(n);
    return n < 3600
      ? Math.floor(n / 60) + " min"
      : (n / 3600).toLocaleString("fr-FR", { maximumFractionDigits: 1 }) + " h";
  }
  const active = point !== null ? bins[point] : null;
  return (
    <section className="st-panel st-growth">
      <header>
        <h2>
          <Icon name="activity" size={20} />
          Activité
        </h2>
        <span>
          {diff === 0 ? "Autant de parties" : (diff > 0 ? "+" : "−") + plays(Math.abs(diff))} par rapport aux{" "}
          {days.length} jours précédents
        </span>
      </header>
      <div className="st-metrics" role="group" aria-label="Donnée du graphique">
        {metrics.map((m) => (
          <button
            key={m.id}
            type="button"
            aria-pressed={metric === m.id}
            onClick={() => {
              select(m.id);
              setPoint(null);
            }}
          >
            <span>
              <Icon name={m.icon} size={16} />
              {m.label}
            </span>
            <strong>
              {m.id === "seconds"
                ? total && missing === total
                  ? "—"
                  : duration(sum(days, "seconds"))
                : format(sum(days, m.id))}
            </strong>
          </button>
        ))}
      </div>
      <div className="st-chart" data-size={bins.length} aria-label="Évolution sur la période" role="group">
        {bins.map((bin, i) => (
          <button
            type="button"
            key={bin.day}
            aria-label={label(bin)}
            aria-pressed={point === i}
            onFocus={() => setPoint(i)}
            onClick={() => setPoint(i)}
            onMouseEnter={() => setPoint(i)}
          >
            <i>
              <b
                style={{ height: bin[metric] ? Math.max(4, (82 * bin[metric]) / max) + "%" : "3px" }}
                data-empty={!bin[metric]}
              >
                {bin[metric] > 0 && <em>{value(bin[metric])}</em>}
              </b>
            </i>
            <small>{size === 1 ? date(bin.day, true) : date(bin.day)}</small>
          </button>
        ))}
      </div>
      <div className="st-readout" aria-live="polite">
        {active
          ? label(active)
          : !total && !sum(days, "xp")
            ? "Aucune activité enregistrée sur cette période."
            : "Survole une barre pour afficher le détail."}
      </div>
      <small>
        {size === 1 ? "Par jour" : "Par semaine, première période partielle"} · XP de squad et bonus solo.
        {missing > 0 ? " Durée inconnue pour " + plays(missing) + "." : ""}
      </small>
    </section>
  );
}
function GameList({ games, total, join }: { games: Game[]; total: number; join: () => void }) {
  const [more, setMore] = useState(false);
  return (
    <section className="st-panel st-games">
      <header>
        <h2>
          <Icon name="gamepad" size={20} />
          Jeux les plus joués
        </h2>
      </header>
      {!games.length ? (
        <div className="st-blank">
          <Icon name="gamepad" size={38} />
          <strong>Prêt pour une partie ?</strong>
          <p>Termine une partie de squad éligible pour retrouver tes jeux et tes coéquipiers ici.</p>
          <button type="button" className="st-accent" onClick={join}>
            Jouer en squad
            <Icon name="arrow-right" size={16} />
          </button>
        </div>
      ) : (
        <>
          {games.slice(0, more ? games.length : 4).map((game) => (
            <div key={game.game_id ?? "gone"} className="st-game">
              <GameTile id={game.game_id} name={game.name} />
              <div>
                <strong>{game.name ?? "Jeu indisponible"}</strong>
                <div className="st-track">
                  <i style={{ width: (100 * game.games) / total + "%" }} />
                </div>
                <small>
                  {plays(game.games)}
                  {game.duration != null ? " · " + duration(game.duration) : ""}
                </small>
              </div>
              <b>{Math.round((100 * game.games) / total)} %</b>
            </div>
          ))}
          {games.length > 4 && (
            <button type="button" onClick={() => setMore(!more)}>
              {more ? "Réduire" : "Voir les " + games.length + " jeux"}
            </button>
          )}
        </>
      )}
    </section>
  );
}
function History({
  people,
  join,
  reload,
}: {
  people: Mate[];
  join: () => void;
  reload: () => Promise<void>;
}) {
  const show = usePlayerLink();
  const [filter, search] = useState("");
  const [limit, extend] = useState(5);
  const [sending, send] = useState("");
  const [notice, notify] = useState<{ id: string; copy: string } | null>(null);
  const term = filter.trim().toLocaleLowerCase().replace(/^@/, "");
  const matches = people.filter((p) =>
    [p.nickname, p.username, p.game].some((field) => field?.toLocaleLowerCase().includes(term)),
  );
  async function invite(m: Mate) {
    if (sending || !(m.action === "invite" || m.action === "create")) return;
    send(m.player);
    notify(null);
    try {
      const { data, error } = await supabase.rpc("invite_to_squad", {
        p_recipient_id: m.player,
        p_game_id: null,
      });
      if (error || !["invited", "already_pending", "already_member"].includes(data?.status)) throw Error();
      const copy =
        data.status === "already_member"
          ? "Ce joueur fait déjà partie de ta squad."
          : data.status === "already_pending"
            ? "Invitation déjà en attente."
            : "Invitation envoyée à " + m.nickname + ".";
      notify({ id: m.player, copy });
    } catch {
      notify({ id: m.player, copy: "Invitation impossible. Vérifie ta squad et tes droits d’invitation." });
    } finally {
      await reload();
      send("");
    }
  }
  return (
    <section className="st-panel st-history">
      <header>
        <h2>
          <Icon name="users" size={20} />
          Rejouer ensemble
        </h2>
        {people.length > 0 && (
          <label>
            <Icon name="search" size={17} />
            <input
              aria-label="Filtrer les coéquipiers"
              placeholder="Pseudo ou jeu…"
              value={filter}
              onChange={(e) => {
                search(e.target.value);
                extend(5);
              }}
            />
          </label>
        )}
      </header>
      {notice && people.some((p) => p.player === notice.id) && <p role="status">{notice.copy}</p>}
      {!matches.length ? (
        <p>
          {people.length
            ? "Aucun coéquipier ne correspond à la recherche."
            : "Aucun coéquipier sur cette période. Les joueurs bloqués restent masqués."}
        </p>
      ) : (
        matches.slice(0, limit).map((m) => (
          <div className="st-mate" key={m.player}>
            <button
              type="button"
              className="st-person"
              aria-label={"Mini-profil de " + m.nickname}
              onClick={() => show?.(m.player)}
              aria-haspopup="dialog"
            >
              <i>
                {m.avatar_url ? (
                  <img
                    src={m.avatar_url}
                    alt=""
                    onError={(e) => {
                      e.currentTarget.style.display = "none";
                    }}
                  />
                ) : null}
                {Array.from(m.nickname)[0]?.toUpperCase()}
              </i>
              <span>
                <strong>{m.nickname}</strong>
                <small>{m.username ? "@" + m.username : date(m.ended)}</small>
              </span>
            </button>
            <div>
              <strong>{plays(m.games)} ensemble</strong>
              <small>
                {m.game || "Partie en squad"} · {date(m.ended)}
              </small>
            </div>
            {m.action === "squad" ? (
              <button type="button" onClick={join}>
                <Icon name="play" size={15} />
                Ma squad
              </button>
            ) : m.action === "pending" ? (
              <button type="button" disabled>
                <Icon name="clock" size={15} />
                Invité
              </button>
            ) : m.action === "profile" ? (
              <button type="button" onClick={() => show?.(m.player)}>
                Voir le profil
              </button>
            ) : (
              <button type="button" disabled={!!sending} onClick={() => void invite(m)} className="st-accent">
                <Icon name="user-plus" size={15} />
                {sending === m.player ? "Envoi…" : m.action === "create" ? "Créer et inviter" : "Inviter"}
              </button>
            )}
          </div>
        ))
      )}
      {matches.length > limit && (
        <button type="button" onClick={() => extend(limit + 5)}>
          Voir plus de coéquipiers
        </button>
      )}
      {people.length > 0 && (
        <small>
          Jusqu’à 50 coéquipiers récents. Seul le chef peut inviter ses amis. « Créer et inviter » crée une
          squad.
        </small>
      )}
    </section>
  );
}

export function Statistics() {
  const ctx = usePlayer();
  const user = ctx?.user;
  const [span, setSpan] = useState(30);
  const [snapshot, save] = useState<{ owner: string; span: number; data: Report }>();
  const [failed, fail] = useState(false);
  const [busy, working] = useState(false);
  const [note, status] = useState("");
  const request = useRef(0);
  const data = snapshot?.owner === user && snapshot?.span === span ? snapshot.data : null;
  const reload = useCallback(async () => {
    if (!user) return;
    const seq = ++request.current;
    try {
      const { data, error } = await supabase.rpc("hb_stats_v35", { span });
      if (seq !== request.current) return;
      if (
        error ||
        data?.days?.length !== span ||
        !Array.isArray(data.mates) ||
        !Array.isArray(data.games) ||
        !data.awards
      )
        throw Error();
      save({ owner: user, span, data });
      fail(false);
    } catch {
      if (seq === request.current) {
        save(undefined);
        fail(true);
      }
    }
  }, [user, span]);
  useEffect(() => {
    if (!user) return;
    fail(false);
    void reload();
    const update = () => {
      if (!document.hidden) void reload();
    };
    const timer = setInterval(update, 60000);
    window.addEventListener("focus", update);
    window.addEventListener("hb-round-finished", update);
    const channel = supabase
      .channel("statistics:" + user)
      .on("postgres_changes", { event: "*", schema: "public", table: "user_blocks" }, update)
      .subscribe();
    return () => {
      request.current++;
      clearInterval(timer);
      window.removeEventListener("focus", update);
      window.removeEventListener("hb-round-finished", update);
      void supabase.removeChannel(channel);
    };
  }, [user, reload]);
  async function choose(code: string | null) {
    if (busy || !data || (code && !data.awards[code]?.unlocked)) return;
    working(true);
    status("");
    try {
      const { error } = await supabase.rpc("hb_title_v35", { choice: code });
      if (error) throw error;
      await Promise.all([ctx?.refresh(), reload()]);
      status(code ? "Titre affiché sur ton profil." : "Titre retiré de ton profil.");
    } catch {
      status("Le titre n’a pas pu être modifié. Réessaie dans un instant.");
    } finally {
      working(false);
    }
  }
  function go(selector: string) {
    const el = document.querySelector<HTMLElement>(".st-board " + selector);
    if (el) {
      el.scrollIntoView({ block: "start" });
      el.tabIndex = -1;
      el.focus({ preventScroll: true });
    }
  }
  if (!ctx || !user) return null;
  return (
    <div className="st-board">
      <div className="st-hero">
        <div>
          <span>
            <Icon name="lock" size={14} />
            Statistiques et historique privés
          </span>
          <h1>Mes statistiques</h1>
          {data && (
            <div className="st-shortcuts">
              <button type="button" onClick={() => go(".st-history")}>
                <Icon name="users" size={16} />
                Coéquipiers
              </button>
              <button type="button" onClick={() => go(".hon-case")}>
                <Icon name="trophy" size={16} />
                Succès · {honours.filter((h) => data.awards[h.code]?.unlocked).length}/{honours.length}
              </button>
            </div>
          )}
        </div>
        <div className="st-period" role="group" aria-label="Période des statistiques">
          {[7, 30, 90].map((days) => (
            <button
              type="button"
              key={days}
              aria-pressed={span === days}
              disabled={busy}
              onClick={() => setSpan(days)}
            >
              {days} jours
            </button>
          ))}
        </div>
      </div>
      {data ? (
        <>
          <div className="st-primary" key={span}>
            <Chart data={data} />
            <GameList games={data.games} total={sum(data.days, "games")} join={ctx.squad} />
          </div>
          <History key={user + span} people={data.mates} join={ctx.squad} reload={reload} />
          <TrophyCase
            awards={data.awards}
            title={data.title}
            busy={busy}
            choose={(code) => void choose(code)}
          />
          {note && <p role="status">{note}</p>}
        </>
      ) : failed ? (
        <div className="st-panel" role="alert">
          Statistiques indisponibles.{" "}
          <button type="button" onClick={() => void reload()}>
            Réessayer
          </button>
        </div>
      ) : (
        <p role="status">Chargement des statistiques…</p>
      )}
    </div>
  );
}
