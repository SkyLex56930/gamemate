import { useState } from "react";
import { type Preferences, type Game, type Catalog, days, same } from "./data";
import { I } from "./shared";
export function Gaming({
  catalog: c,
  value: v,
  initial,
  change,
}: {
  catalog: Catalog;
  value: Preferences;
  initial: Preferences;
  change: (k: keyof Preferences, v: Preferences) => void;
}) {
  const [title, setTitle] = useState(0);
  const [platform, setPlatform] = useState(0);
  const [slot, setSlot] = useState<number | null>(null);
  const [game, setGame] = useState<number | null>(null);
  const locked = (key: keyof Preferences) =>
    (Object.keys(initial) as (keyof Preferences)[]).some(
      (k) => k !== key && !same(initial[k], v[k]),
    );
  function editGame(i: number, update: Partial<Game>) {
    change("games", {
      ...v,
      games: v.games.map((item, k) =>
        k === i
          ? { ...item, ...update }
          : update.is_primary
            ? { ...item, is_primary: false }
            : item,
      ),
    });
  }
  const already = v.games.some(
    (g) => g.game_id === title && g.platform_id === platform,
  );
  function addGame() {
    if (already || !title || !platform) return;
    change("games", {
      ...v,
      games: [
        ...v.games,
        {
          game_id: title,
          platform_id: platform,
          rank_text: null,
          mode_text: null,
          role_text: null,
          mic_enabled: false,
          crossplay_enabled: true,
          is_primary: v.games.length === 0,
        },
      ],
    });
    setGame(v.games.length);
    setTitle(0);
  }
  const scheduleChanged = !same(initial.slots, v.slots);
  const times = ["start_time", "end_time"] as const;
  return (
    <>
      <p className="mb-desc">
        Enregistre chaque rubrique avant de passer à la suivante.
      </p>
      <fieldset disabled={locked("games")}>
        <h3>Mes jeux</h3>
        {v.games.map((g, i) => (
          <div key={g.game_id + "-" + g.platform_id} className="mb-group">
            <button
              className="mb-fold"
              aria-expanded={game === i}
              onClick={() => setGame(game === i ? null : i)}
            >
              <span>
                {c.titles.find((x) => x.id === g.game_id)?.name || "Jeu"}
                <small>
                  {[
                    c.platforms.find((x) => x.id === g.platform_id)?.name,
                    g.rank_text,
                    g.is_primary ? "Jeu principal" : "",
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                </small>
              </span>
              <I n="down" />
            </button>
            {game === i && (
              <>
                <div className="mb-fields">
                  {(["rank_text", "role_text", "mode_text"] as const).map(
                    (field, k) => (
                      <label key={field} className={k === 2 ? "wide" : ""}>
                        {["Rang", "Rôle", "Mode"][k]}
                        <input
                          maxLength={70}
                          value={g[field] || ""}
                          onChange={(e) =>
                            editGame(i, { [field]: e.target.value })
                          }
                        />
                      </label>
                    ),
                  )}
                </div>
                <div className="mb-choices">
                  {(
                    ["is_primary", "mic_enabled", "crossplay_enabled"] as const
                  ).map((field, k) => (
                    <button
                      key={field}
                      aria-pressed={g[field]}
                      onClick={() =>
                        editGame(i, {
                          [field]: field === "is_primary" || !g[field],
                        })
                      }
                    >
                      {g[field] && <I n="check" />}
                      {["Principal", "Micro", "Crossplay"][k]}
                    </button>
                  ))}
                  <button
                    className="danger"
                    onClick={() => {
                      change("games", {
                        ...v,
                        games: v.games.filter((_, k) => k !== i),
                      });
                      setGame(null);
                    }}
                  >
                    Retirer
                  </button>
                </div>
              </>
            )}
          </div>
        ))}
        <div className="mb-fields">
          <label>
            Jeu
            <select value={title} onChange={(e) => setTitle(+e.target.value)}>
              <option value={0}>Choisir</option>
              {c.titles
                .filter((g) => g.is_active)
                .map((g) => (
                  <option key={g.id} value={g.id}>
                    {g.name}
                  </option>
                ))}
            </select>
          </label>
          <label>
            Plateforme
            <select
              value={platform}
              onChange={(e) => setPlatform(+e.target.value)}
            >
              <option value={0}>Choisir</option>
              {c.platforms
                .filter((g) => g.is_active)
                .map((g) => (
                  <option key={g.id} value={g.id}>
                    {g.name}
                  </option>
                ))}
            </select>
          </label>
        </div>
        <button
          className="mb-link"
          disabled={!title || !platform || already}
          onClick={addGame}
        >
          {already ? "Jeu déjà ajouté" : "+ Ajouter ce jeu"}
        </button>
      </fieldset>
      {(["style", "goal"] as const).map((key) => (
        <fieldset className="mb-choices" key={key} disabled={locked(key)}>
          <h3>{key === "style" ? "Mon style de jeu" : "Je recherche"}</h3>
          {(key === "style" ? c.styles : c.goals)
            .filter((x) => x.is_active || v[key].includes(x.id))
            .map((x) => {
              const selected = v[key].includes(x.id);
              return (
                <button
                  key={x.id}
                  aria-pressed={selected}
                  onClick={() =>
                    change(key, {
                      ...v,
                      [key]: selected
                        ? v[key].filter((id) => id !== x.id)
                        : [...v[key], x.id].sort((a, b) => a - b),
                    })
                  }
                >
                  {selected && <I n="check" />}
                  {x.name}
                </button>
              );
            })}
        </fieldset>
      ))}
      <fieldset disabled={locked("slots")}>
        <h3>Mes disponibilités</h3>
        {v.slots.map((s, i) => (
          <div key={s.id ?? "new"} className="mb-group">
            <button
              className="mb-fold"
              disabled={
                scheduleChanged && initial.slots.some((x) => same(x, s))
              }
              aria-expanded={slot === i}
              onClick={() => setSlot(slot === i ? null : i)}
            >
              <span>
                {days[s.day_of_week]} · {s.start_time.slice(0, 5)} –{" "}
                {s.end_time.slice(0, 5)}
                <small>{s.timezone}</small>
              </span>
              <I n="down" />
            </button>
            {slot === i && (
              <>
                <div className="mb-fields">
                  <label className="wide">
                    Jour
                    <select
                      value={s.day_of_week}
                      onChange={(e) =>
                        change("slots", {
                          ...v,
                          slots: v.slots.map((x, k) =>
                            k === i
                              ? { ...x, day_of_week: +e.target.value }
                              : x,
                          ),
                        })
                      }
                    >
                      {[1, 2, 3, 4, 5, 6, 0].map((n) => (
                        <option key={n} value={n}>
                          {days[n]}
                        </option>
                      ))}
                    </select>
                  </label>
                  {times.map((field, k) => (
                    <label key={field}>
                      {k ? "Fin" : "Début"}
                      <input
                        type="time"
                        value={s[field].slice(0, 5)}
                        onChange={(e) =>
                          change("slots", {
                            ...v,
                            slots: v.slots.map((x, j) =>
                              j === i ? { ...x, [field]: e.target.value } : x,
                            ),
                          })
                        }
                      />
                    </label>
                  ))}
                </div>
                <button
                  className="mb-link danger"
                  onClick={() => {
                    change("slots", {
                      ...v,
                      slots: v.slots.filter((_, k) => k !== i),
                    });
                    setSlot(null);
                  }}
                >
                  Retirer le créneau
                </button>
              </>
            )}
          </div>
        ))}
        <button
          disabled={scheduleChanged}
          className="mb-link"
          onClick={() => {
            change("slots", {
              ...v,
              slots: [
                ...v.slots,
                {
                  day_of_week: 1,
                  start_time: "20:00",
                  end_time: "23:00",
                  timezone:
                    Intl.DateTimeFormat().resolvedOptions().timeZone ||
                    "Europe/Paris",
                },
              ],
            });
            setSlot(v.slots.length);
          }}
        >
          + Ajouter un créneau
        </button>
      </fieldset>
    </>
  );
}
