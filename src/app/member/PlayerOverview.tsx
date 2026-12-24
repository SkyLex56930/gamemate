"use client";
import { useState } from "react";
import { I } from "./shared";
import { gameArt } from "./gameArt";
import { days, type Preferences, type Catalog, type Identity } from "./data";
import "./PlayerOverview.css";

export default function PlayerOverview({
  user,
  catalog,
  prefs,
  edit,
  manage,
  failed,
}: {
  user: Identity;
  catalog?: Catalog;
  prefs?: Preferences;
  edit: () => void;
  manage: (group: keyof Preferences) => void;
  failed: boolean;
}) {
  const [expanded, expand] = useState(false);
  const games = [...(prefs?.games ?? [])].sort(
    (a, b) => Number(b.is_primary) - Number(a.is_primary),
  );
  const traits =
    catalog?.styles.filter((x) => prefs?.style.includes(x.id)) ?? [];
  const goals = catalog?.goals.filter((x) => prefs?.goal.includes(x.id)) ?? [];
  const schedule = new Map<string, number[]>();
  for (const slot of prefs?.slots ?? []) {
    const time =
      slot.start_time.slice(0, 5) + " – " + slot.end_time.slice(0, 5);
    schedule.set(time, [...(schedule.get(time) ?? []), slot.day_of_week]);
  }
  const languages: Record<string, string> = {
    fr: "Français",
    en: "Anglais",
    es: "Espagnol",
    it: "Italien",
    de: "Allemand",
    pt: "Portugais",
  };
  return (
    <div className="hb-overview">
      <section>
        <header>
          <h3>
            <I n="profile" />À propos
          </h3>
          <button aria-label="Modifier ma présentation" onClick={edit}>
            <I n="pen" />
          </button>
        </header>
        <p>
          {user.bio || "Ajoute une bio pour te présenter aux autres joueurs."}
        </p>
        {(user.region || user.language) && (
          <div className="ho-tags">
            {user.region && <span>{user.region}</span>}
            {user.language && (
              <span>
                {Object.hasOwn(languages, user.language)
                  ? languages[user.language]
                  : user.language}
              </span>
            )}
          </div>
        )}
      </section>
      {!catalog || !prefs ? (
        <section role="status">
          {failed ? (
            <>
              <p>Chargement des jeux impossible.</p>
              <button onClick={() => manage("games")}>
                Accéder à mes jeux <I n="next" />
              </button>
            </>
          ) : (
            "Chargement des jeux…"
          )}
        </section>
      ) : (
        <>
          <section>
            <header>
              <h3>
                <I n="gaming" />
                Mes jeux <small>{games.length}</small>
              </h3>
              <button onClick={() => manage("games")}>
                Gérer <I n="next" />
              </button>
            </header>
            {games.length ? (
              <div className="ho-games">
                {games.slice(0, expanded ? undefined : 3).map((g) => {
                  const name = catalog.titles.find(
                    (x) => x.id === g.game_id,
                  )?.name;
                  const tile = gameArt[g.game_id];
                  const art = tile && tile[0] === name ? tile[1] : undefined;
                  const info = [
                    catalog.platforms.find((x) => x.id === g.platform_id)?.name,
                    g.rank_text,
                    g.role_text,
                    g.mode_text,
                    g.mic_enabled ? "Micro" : null,
                    g.crossplay_enabled ? "Crossplay" : null,
                  ]
                    .filter(Boolean)
                    .join(" · ");
                  return (
                    <article
                      className={g.is_primary ? "ho-main" : undefined}
                      key={g.game_id + "-" + g.platform_id}
                    >
                      <span
                        aria-hidden
                        className="ho-logo"
                        style={
                          art === undefined
                            ? undefined
                            : {
                                backgroundImage: "url(/collections/games.webp)",
                                backgroundPosition:
                                  ((art % 8) * 100) / 7 +
                                  "% " +
                                  (Math.floor(art / 8) * 100) / 7 +
                                  "%",
                              }
                        }
                      >
                        {art === undefined && <I n="gaming" />}
                      </span>
                      <div>
                        {g.is_primary && <em>★ Jeu principal</em>}
                        <strong>{name || "Jeu indisponible"}</strong>
                        {info && <small>{info}</small>}
                      </div>
                    </article>
                  );
                })}
              </div>
            ) : (
              <button className="ho-add" onClick={() => manage("games")}>
                ＋ Choisir mon premier jeu
              </button>
            )}
            {games.length > 3 && (
              <button
                className="ho-more"
                aria-expanded={expanded}
                onClick={() => expand(!expanded)}
              >
                {expanded
                  ? "Réduire"
                  : "Voir tous mes jeux (" + games.length + ")"}
                <I n="down" />
              </button>
            )}
          </section>
          <section>
            <header>
              <h3>
                <I n="gaming" />
                Mon style de jeu
              </h3>
              <button
                aria-label="Modifier mon style de jeu"
                onClick={() => manage("style")}
              >
                <I n="pen" />
              </button>
            </header>
            {traits.length ? (
              <div className="ho-tags">
                {traits.map((x) => (
                  <span key={x.id}>{x.name}</span>
                ))}
              </div>
            ) : (
              <button onClick={() => manage("style")}>
                Choisir mes préférences
              </button>
            )}
            <div className="ho-goals">
              <button onClick={() => manage("goal")}>
                Je recherche <I n="pen" />
              </button>
              <p>
                {goals.map((x) => x.name).join(" · ") ||
                  "Indique le type de partie que tu recherches."}
              </p>
            </div>
          </section>
          <section>
            <header>
              <h3>
                <I n="clock" />
                Disponibilités
              </h3>
              <button
                onClick={() => manage("slots")}
                aria-label="Modifier mes disponibilités"
              >
                <I n="pen" />
              </button>
            </header>
            {schedule.size ? (
              Array.from(schedule, ([time, week]) => (
                <div key={time} className="ho-schedule">
                  <div>
                    {[1, 2, 3, 4, 5, 6, 0].map((day) => (
                      <span
                        key={day}
                        aria-label={
                          days[day] +
                          (week.includes(day)
                            ? ", disponible"
                            : ", indisponible")
                        }
                        className={week.includes(day) ? "ho-day" : ""}
                      >
                        {days[day]}
                      </span>
                    ))}
                  </div>
                  <strong>
                    <I n="clock" />
                    {time}
                  </strong>
                </div>
              ))
            ) : (
              <button onClick={() => manage("slots")}>
                ＋ Ajouter un créneau
              </button>
            )}
          </section>
        </>
      )}
    </div>
  );
}
