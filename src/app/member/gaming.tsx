import { GamePicker, StylePicker } from "./GamePicker";
import { useState } from "react";
import { type Preferences, type Catalog, days, same } from "./data";
import { I } from "./shared";
export function Gaming({
  catalog: c,
  value: v,
  initial,
  startGroup = "games",
  change,
}: {
  catalog: Catalog;
  value: Preferences;
  initial: Preferences;
  startGroup?: keyof Preferences;
  change: (k: keyof Preferences, v: Preferences) => void;
}) {
  const [slot, setSlot] = useState<number | null>(null);
  const [section, select] = useState<keyof Preferences>(startGroup);
  const groups = [
    ["games", "Jeux"],
    ["style", "Style"],
    ["goal", "Objectifs"],
    ["slots", "Horaires"],
  ] as const;
  const locked = (key: keyof Preferences) =>
    (Object.keys(initial) as (keyof Preferences)[]).some(
      (k) => k !== key && !same(initial[k], v[k]),
    );
  const scheduleChanged = !same(initial.slots, v.slots);
  const times = ["start_time", "end_time"] as const;
  return (
    <>
      <div
        className="mb-game-tabs"
        role="group"
        aria-label="Préférences de jeu"
      >
        {groups.map(([id, label]) => (
          <button
            type="button"
            aria-pressed={section === id}
            key={id}
            disabled={locked(id)}
            onClick={() => select(id)}
          >
            {label}
          </button>
        ))}
      </div>
      {groups.some(([id]) => locked(id)) && (
        <p className="mb-desc">
          Enregistre ou annule tes modifications pour changer de rubrique.
        </p>
      )}
      {section === "games" && (
        <fieldset>
          <GamePicker
            titles={c.titles}
            platforms={c.platforms}
            value={v.games}
            onChange={(games) => change("games", { ...v, games })}
          />
          {!v.games.length && initial.games.length > 0 && (
            <p className="mb-desc">
              L’enregistrement retirera tous les jeux de ton profil.
            </p>
          )}
        </fieldset>
      )}
      {section === "style" && (
        <fieldset>
          <h3>Comment tu joues · {v.style.length} / 8</h3>
          <StylePicker
            options={c.styles.filter(
              (x) => x.is_active || v.style.includes(x.id),
            )}
            value={v.style}
            onChange={(style) =>
              change("style", { ...v, style: style.sort((a, b) => a - b) })
            }
          />
        </fieldset>
      )}
      {section === "goal" && (
        <fieldset className="mb-choices">
          <h3>Que recherches-tu ?</h3>
          {c.goals
            .filter((x) => x.is_active || v.goal.includes(x.id))
            .map((x) => {
              const selected = v.goal.includes(x.id);
              return (
                <button
                  type="button"
                  key={x.id}
                  aria-pressed={selected}
                  onClick={() =>
                    change("goal", {
                      ...v,
                      goal: selected
                        ? v.goal.filter((id) => id !== x.id)
                        : [...v.goal, x.id].sort((a, b) => a - b),
                    })
                  }
                >
                  {selected && <I n="check" />}
                  {x.name}
                </button>
              );
            })}
        </fieldset>
      )}
      {section === "slots" && (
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
      )}
    </>
  );
}
