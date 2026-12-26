import { useCallback, useEffect, useRef, useState } from "react";
import { Icon, type IconName } from "./Icon";
import { supabase } from "../lib/supabase";
import { usePlayer } from "../lib/journey";
import "./Season.css";

type Group = "all" | "friends" | "squad";
type Period = "season" | "week" | "month";
type Score = { name: string; self: boolean; place: number; points: number };
type Season = {
  phase: "preview" | "live" | "ended";
  points: number;
  games: number;
  today: number;
  thanks: boolean;
  end: string;
  refresh: string;
  listed: boolean;
  position: number | null;
  rows: Score[];
};
type Props = { user: string; name: string; avatar?: string | null; inventory: () => void };
const grades = [
  { points: 100, rank: "Éclaireur", name: "Arc boréal", frame: "polar-arc", banner: "" },
  { points: 400, rank: "Sentinelle", name: "Fjord de minuit", frame: "", banner: "polar-fjord" },
  { points: 900, rank: "Gardien", name: "Couronne astrale", frame: "polar-crown", banner: "" },
  { points: 1500, rank: "Légende polaire", name: "Loup céleste", frame: "", banner: "polar-wolf" },
];
const labels: Record<Group, string> = { all: "Général", friends: "Amis", squad: "Squad" };
const ranges: Record<Period, string> = { season: "Saison", week: "Semaine", month: "Mois" };
const number = (n: number) => n.toLocaleString("fr-FR");
const date = (v: string) =>
  new Date(v).toLocaleString("fr-FR", {
    day: "numeric",
    month: "long",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "Europe/Paris",
  });
function Medal({ i }: { i: number }) {
  return (
    <span className="sn-medal" aria-hidden="true">
      <svg viewBox="0 0 42 46" fill="none">
        <path d="M21 2 38 11v22L21 44 4 33V11Z" fill="#121127" stroke="currentColor" strokeWidth="1.7" />
        <path
          d="m8 13 13-7 13 7v4L21 10 8 17zm0 15 13 8 13-8v4L21 40 8 32Z"
          fill="currentColor"
          opacity=".65"
        />
      </svg>
      <b>{["I", "II", "III", "IV"][i]}</b>
    </span>
  );
}
function Portrait({ frame, name, avatar }: { frame: string; name: string; avatar?: string | null }) {
  return (
    <span className={"sn-face " + frame}>
      <span>{avatar ? <img alt="" src={avatar} /> : name.slice(0, 1).toUpperCase()}</span>
    </span>
  );
}

export default function Season({ user, name, avatar, inventory }: Props) {
  const ctx = usePlayer();
  const [group, scope] = useState<Group>("all"),
    [period, range] = useState<Period>("season");
  const [data, setData] = useState<Season | null>(null);
  const [failed, fail] = useState(false),
    [busy, pending] = useState(false),
    [error, note] = useState("");
  const [board, tab] = useState(false);
  const [worn, tryOn] = useState({ frame: "polar-arc", banner: "polar-fjord" });
  const [modal, open] = useState<"art" | "rules" | null>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const seq = useRef(0);
  const preview = data?.phase === "preview",
    ended = data?.phase === "ended",
    live = data?.phase === "live";
  const read = useCallback(async () => {
    const n = ++seq.current;
    try {
      const { data: result, error } = await supabase.rpc("hb_season_v36", { audience: group, period });
      if (error || !result || !["preview", "live", "ended"].includes(result.phase)) throw Error();
      if (result.phase !== "preview" && (!Array.isArray(result.rows) || !Number.isFinite(result.points)))
        throw Error();
      if (n !== seq.current) return;
      fail(false);
      setData(result);
    } catch {
      if (n === seq.current) {
        fail(true);
        setData(null);
      }
    }
  }, [group, period]);
  useEffect(() => {
    void read();
    const tick = () => {
      if (!document.hidden) void read();
    };
    const interval = setInterval(tick, 60000);
    document.addEventListener("visibilitychange", tick);
    window.addEventListener("focus", tick);
    window.addEventListener("hb-round-finished", tick);
    return () => {
      ++seq.current;
      clearInterval(interval);
      window.removeEventListener("focus", tick);
      window.removeEventListener("hb-round-finished", tick);
      document.removeEventListener("visibilitychange", tick);
    };
  }, [read, user]);
  useEffect(() => {
    if (!data?.refresh || data.phase !== "live") return;
    const ms = Date.parse(data.refresh) - Date.now();
    if (ms <= 0 || ms > 86400000) return;
    const timeout = setTimeout(read, ms + 650);
    return () => clearTimeout(timeout);
  }, [data?.refresh, data?.phase, read]);
  useEffect(() => {
    const el = dialog.current;
    if (modal && !el?.open) el?.showModal();
  }, [modal]);
  async function optIn() {
    if (!data || busy) return;
    pending(true);
    note("");
    try {
      const next = !data.listed;
      const r = await supabase.rpc("hb_season_visibility_v36", { listed: next });
      if (r.error || r.data !== next) throw Error();
      await read();
    } catch {
      note("Modification impossible. Actualise le classement puis réessaie.");
    } finally {
      pending(false);
    }
  }
  function tryPrize(i: number) {
    const g = grades[i];
    tryOn((before) => ({ frame: g.frame || before.frame, banner: g.banner || before.banner }));
    open("art");
  }
  const points = data?.points ?? 0;
  const tier = grades.filter((g) => points >= g.points).length;
  const next = grades[tier];
  const previous = grades[tier - 1];
  const games = data?.games ?? 0;
  const missions: [IconName, string, string, boolean, number][] = [
    ["gamepad", "Premier pas", "Termine une partie en squad.", games >= 1, 40],
    ["users", "On enchaîne", "Termine une deuxième partie en squad.", games >= 2, 30],
    [
      "sparkles",
      "Esprit d’équipe",
      "Félicite un coéquipier d’une partie du jour ou termine une troisième partie.",
      !!data?.thanks || games >= 3,
      30,
    ],
  ];
  const active = grades.filter((g) => g.frame === worn.frame || g.banner === worn.banner);
  return (
    <div className="sn-page">
      <section className="sn-hero polar-wolf">
        <div>
          <span className="sn-tag">
            <Icon name="sparkles" size={15} /> Saison 01 <i />{" "}
            {preview ? "Aperçu" : ended ? "Terminée" : live ? "En cours" : "Nuit polaire"}
          </span>
          <h1>Nuit polaire</h1>
          <p>
            {preview
              ? "60 jours dès l’ouverture. Quatre grades de prestige et quatre objets gratuits à garder à vie."
              : ended
                ? "La saison est terminée. Tes objets débloqués restent dans ta collection."
                : live
                  ? "Fin le " + date(data.end) + " · heure de Paris"
                  : "Missions quotidiennes et récompenses de saison"}
          </p>
          <div className="sn-actions">
            <button className="sn-primary" onClick={() => open("art")}>
              <Icon name="palette" size={17} />
              Essayer la collection
            </button>
            <button onClick={() => open("rules")}>
              <Icon name="info" size={16} />
              Règles
            </button>
          </div>
        </div>
      </section>
      <div className="sn-tabs">
        <button aria-pressed={!board} onClick={() => tab(false)}>
          <Icon name="target" size={17} />
          Mon parcours
        </button>
        <button aria-pressed={board} onClick={() => tab(true)}>
          <Icon name="trophy" size={17} />
          Classements
        </button>
        <button
          className="sn-refresh"
          title="Actualiser"
          aria-label="Actualiser la saison"
          onClick={() => void read()}
        >
          <Icon name="refresh" size={16} />
        </button>
      </div>
      {failed ? (
        <div role="alert" className="sn-box sn-empty">
          Saison indisponible pour le moment.<button onClick={() => void read()}>Réessayer</button>
        </div>
      ) : !data ? (
        <div className="sn-box sn-empty" role="status">
          Chargement de la saison…
        </div>
      ) : board ? (
        <section className="sn-box sn-board">
          <header>
            <h2>Classements</h2>
            {!preview && (
              <span>
                {data.position
                  ? "Ta place · " + data.position + (data.position === 1 ? "er" : "e")
                  : data.listed
                    ? "Aucun point sur cette période"
                    : "Participation privée"}
              </span>
            )}
          </header>
          <div className="sn-filters">
            <div>
              {(Object.keys(labels) as Group[]).map((g) => (
                <button
                  key={g}
                  disabled={busy}
                  aria-pressed={group === g}
                  onClick={() => {
                    if (group !== g) {
                      if (!preview) setData(null);
                      scope(g);
                    }
                  }}
                >
                  {labels[g]}
                </button>
              ))}
            </div>
            <label>
              Période{" "}
              <select
                disabled={busy}
                aria-label="Période"
                value={period}
                onChange={(e) => {
                  if (!preview) setData(null);
                  range(e.target.value as Period);
                }}
              >
                {(Object.keys(ranges) as Period[]).map((v) => (
                  <option key={v} value={v}>
                    {ranges[v]}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <div className="sn-consent">
            <Icon name="shield" />
            <div>
              <strong>
                {data.listed ? "Tu apparais dans les classements" : "Ta participation est privée"}
              </strong>
              <p>
                Sur inscription, ton pseudo et tes points apparaissent dans le classement général et ceux de
                tes amis et de ta squad. Tu peux te retirer sans perdre tes points.
              </p>
            </div>
            {!preview && (!ended || data.listed) && (
              <button disabled={busy} onClick={optIn}>
                {data.listed ? "Me retirer" : "Participer au classement"}
              </button>
            )}
          </div>
          {error && <p role="alert">{error}</p>}
          {preview || !data.rows?.length ? (
            <div className="sn-empty">
              <Icon name="trophy" size={34} />
              <strong>
                {preview ? "Le classement s’ouvrira au lancement" : "Aucun joueur classé pour cette période"}
              </strong>
              <p>
                {preview
                  ? "Les 60 jours n’ont pas encore commencé."
                  : group === "squad"
                    ? "Retrouve ici les membres inscrits de ta squad."
                    : "Il faut au moins un point et une inscription pour apparaître ici."}
              </p>
            </div>
          ) : (
            <>
              <ol>
                {data.rows.map((r, i) => (
                  <li key={i} data-self={r.self}>
                    <span>#{r.place}</span>
                    <strong>
                      {r.name}
                      {r.self && <small>Toi</small>}
                    </strong>
                    <b>{number(r.points)} pts</b>
                  </li>
                ))}
              </ol>
              <p>Les 50 premiers joueurs inscrits sont affichés. À score égal, la place est partagée.</p>
            </>
          )}
        </section>
      ) : (
        <>
          <section className="sn-box sn-rewards">
            <header>
              <h2>{preview ? "Grades de prestige" : previous?.rank || "Début de parcours"}</h2>
              <span>
                {preview ? "Clique sur un objet pour l’essayer" : number(points) + " points de saison"}
              </span>
            </header>
            {!preview && (
              <div className="sn-track">
                <progress
                  value={next ? points - (previous?.points || 0) : 1}
                  max={next ? next.points - (previous?.points || 0) : 1}
                  aria-label="Progression du grade"
                />
                <p>
                  {!next
                    ? "Collection complète"
                    : ended
                      ? "Parcours terminé"
                      : number(next.points - points) + " points avant le grade " + next.rank}
                </p>
              </div>
            )}
            <div className="sn-grid">
              {grades.map((g, i) => (
                <button
                  key={g.name}
                  className="sn-prize"
                  onClick={() => tryPrize(i)}
                  aria-label={"Essayer " + g.name}
                >
                  <div className={"sn-sample " + g.banner}>
                    <Medal i={i} />
                    {g.frame && <Portrait frame={g.frame} name={name} avatar={avatar} />}
                    <span>
                      <Icon name="eye" size={15} />
                    </span>
                  </div>
                  <div className="sn-caption">
                    <div>
                      <strong>{g.rank}</strong>
                      <b>
                        {i < tier ? (
                          <>
                            <Icon name="check" size={14} /> Acquis
                          </>
                        ) : (
                          number(g.points) + " pts"
                        )}
                      </b>
                    </div>
                    <small>
                      {g.frame ? "Cadre" : "Bannière"} · {g.name}
                    </small>
                  </div>
                </button>
              ))}
            </div>
            {(tier > 0 || preview) && (
              <footer>
                {preview ? (
                  <>
                    <Icon name="clock" size={15} />
                    Tu pourras gagner tes premiers points dès le lancement.
                  </>
                ) : (
                  <button onClick={inventory}>
                    Mes objets <Icon name="arrow-right" size={14} />
                  </button>
                )}
              </footer>
            )}
          </section>
          {!ended && (
            <section className="sn-box sn-daily">
              <header>
                <h2>Missions du jour</h2>
                <span>
                  {preview
                    ? "100 points maximum par jour"
                    : data.today + " / 100 pts · Jusqu’au " + date(data.refresh)}
                </span>
              </header>
              <div className="sn-tasks">
                {missions.map(([icon, title, desc, done, reward]) => (
                  <article key={title} data-done={done}>
                    <div>
                      <span>
                        <Icon name={done ? "check" : icon} size={19} />
                      </span>
                      <strong>{title}</strong>
                      <b>{done ? "Validé" : "+" + reward + " pts"}</b>
                    </div>
                    <p>{desc}</p>
                  </article>
                ))}
              </div>
              {live && (
                <div className="sn-actions">
                  <button className="sn-primary" onClick={ctx?.squad}>
                    Jouer en squad <Icon name="arrow-right" size={16} />
                  </button>
                  {games > 0 && !data.thanks && games < 3 && (
                    <button onClick={ctx?.open}>Féliciter un coéquipier</button>
                  )}
                </div>
              )}
            </section>
          )}
        </>
      )}
      <dialog className="sn-dialog" ref={dialog} onClose={() => open(null)} aria-labelledby="sn-modal-title">
        <header>
          <h2 id="sn-modal-title">{modal === "rules" ? "Règles de la saison" : "Essayer la collection"}</h2>
          <button
            aria-label={modal === "rules" ? "Fermer les règles" : "Fermer l’aperçu"}
            onClick={() => dialog.current?.close()}
          >
            <Icon name="close" />
          </button>
        </header>
        {modal === "rules" ? (
          <div className="sn-rules">
            <p>
              <strong>60 jours de jeu</strong>Les points de saison sont comptés pendant 60 jours après
              l’ouverture officielle. Ils ne modifient ni ton niveau, ni tes XP, ni tes succès.
            </p>
            <p>
              <strong>Jusqu’à 100 points par jour</strong>Termine des parties de squad de 10 minutes à 12
              heures, avec au moins deux joueurs prêts du début à la fin. Les missions se renouvellent à
              minuit, heure de Paris.
            </p>
            <p>
              <strong>Un grade, un objet</strong>Chaque palier atteint débloque son objet à vie dans Mon
              profil → Mes objets. Tu choisis quand l’équiper. Les objets de la saison sont gratuits et hors
              vente.
            </p>
            <p>
              <strong>Classements facultatifs</strong>Les périodes suivent l’heure de Paris. La semaine
              commence le lundi, le mois le 1er. Tes points déjà gagnés comptent si tu t’inscris en cours de
              saison.
            </p>
          </div>
        ) : (
          <>
            <div className={"sn-fitting " + worn.banner}>
              <Portrait name={name} avatar={avatar} frame={worn.frame} />
              <div>
                <small>Aperçu privé</small>
                <strong>{name}</strong>
              </div>
            </div>
            <div className="sn-picker">
              {grades.map((g, i) => (
                <button key={i} aria-pressed={active.includes(g)} onClick={() => tryPrize(i)}>
                  <Icon name={g.frame ? "user" : "palette"} size={16} />
                  <span>
                    <small>
                      {g.frame ? "Cadre" : "Bannière"} · {number(g.points)} pts
                    </small>
                    {g.name}
                  </span>
                  {active.includes(g) && <Icon name="check" size={16} />}
                </button>
              ))}
            </div>
            <p>Essaie les combinaisons librement. Tes objets équipés restent inchangés.</p>
          </>
        )}
      </dialog>
    </div>
  );
}
