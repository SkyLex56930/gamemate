import {
  useEffect,
  useState,
  type CSSProperties,
  type KeyboardEvent,
} from "react";
import { Icon } from "../components/Icon";
import { GamePicker, StylePicker } from "../components/GamePicker";
import type { Choice, Device, Title } from "../components/gameCatalog";
import { gameArt } from "../components/gameArt";

export type Identity = {
  username: string;
  display_name: string;
  bio: string;
  region: string;
  language: string;
};
export type Slot = {
  id?: string;
  day_of_week: number;
  start_time: string;
  end_time: string;
  timezone: string;
};
export type Section = "identity" | "games" | "preferences" | "availability";
export type Fields = {
  identity: Identity;
  games: Choice[];
  preferences: { dna: string[]; goals: string[] };
  availability: Slot[];
};
type Props = {
  gameSearch?: string;
  section: Section;
  select: (id: Section) => void;
  values: Fields;
  change: <K extends Section>(key: K, value: Fields[K]) => void;
  dirty: Record<Section, boolean>;
  reset: () => void;
  save: () => void;
  media: (kind: "avatar" | "banner") => void;
  avatar?: string | null;
  banner: CSSProperties;
  bannerClass?: string;
  light?: boolean;
  frame?: string;
  accent?: string;
  titles: Title[];
  platforms: Device[];
  gamesReady: boolean;
  traits: { id: string; name: string; category: string }[];
  goals: { id: string; label: string }[];
  saving: boolean;
  error: string;
  notice: string;
  retry: () => void;
};
const sections = [
  {
    id: "identity",
    label: "Identité",
    icon: "user",
    title: "Mon identité",
    hint: "Choisis le nom et les informations qui te représentent.",
  },
  {
    id: "games",
    label: "Jeux",
    icon: "gamepad",
    title: "Ma bibliothèque de jeux",
    hint: "Ajoute un jeu par plateforme et précise ton niveau, ton rôle et ton mode préféré.",
  },
  {
    id: "preferences",
    label: "Style de jeu",
    icon: "sparkles",
    title: "Mon style de jeu",
    hint: "Choisis jusqu’à huit traits, puis indique les partenaires que tu recherches.",
  },
  {
    id: "availability",
    label: "Disponibilités",
    icon: "calendar-clock",
    title: "Ma semaine",
    hint: "Sélectionne tes jours de jeu et ajuste les horaires de chacun.",
  },
] as const;
const days = [
  "Dimanche",
  "Lundi",
  "Mardi",
  "Mercredi",
  "Jeudi",
  "Vendredi",
  "Samedi",
];
const week = [1, 2, 3, 4, 5, 6, 0];
const languages: Record<string, string> = {
  fr: "Français",
  en: "Anglais",
  es: "Espagnol",
  de: "Allemand",
  it: "Italien",
  pt: "Portugais",
  nl: "Néerlandais",
  pl: "Polonais",
  ja: "Japonais",
  ko: "Coréen",
  ar: "Arabe",
  tr: "Turc",
};
export function languageLabel(code: string) {
  const key = code.trim().toLowerCase();
  return Object.prototype.hasOwnProperty.call(languages, key)
    ? languages[key]
    : code;
}
function identityError(data: Identity) {
  if (!data.username.trim() || !data.display_name.trim())
    return "Indique ton pseudo et ton nom affiché.";
  return "";
}
function hoursError(slots: Slot[]) {
  if (!slots.length) return "Choisis au moins un jour de jeu.";
  const missing = slots.find(
    (row) => !row.start_time || !row.end_time || !row.timezone.trim(),
  );
  if (missing)
    return (
      days[missing.day_of_week] +
      " · Renseigne les deux heures et le fuseau horaire."
    );
  if (
    slots.some((row, i) =>
      slots.some(
        (other, j) =>
          i < j &&
          row.day_of_week === other.day_of_week &&
          row.start_time === other.start_time &&
          row.end_time === other.end_time,
      ),
    )
  )
    return "Ce créneau existe déjà pour ce jour.";
  const invalid = slots.find((row) => row.end_time <= row.start_time);
  return invalid
    ? days[invalid.day_of_week] +
        " · L’heure de fin doit être après l’heure de début."
    : "";
}
function IdentityForm({
  value,
  onChange,
}: {
  value: Identity;
  onChange: (value: Identity) => void;
}) {
  const field = (key: keyof Identity, text: string) =>
    onChange({ ...value, [key]: text });
  return (
    <div className="he-fields">
      <label>
        <span>Pseudo</span>
        <div className="he-input">
          <b aria-hidden>@</b>
          <input
            autoComplete="username"
            value={value.username}
            onChange={(e) =>
              field("username", e.target.value.replace(/^@/, ""))
            }
            placeholder="Ton pseudo"
            required
          />
        </div>
        <small>Ton identifiant unique sur HUSHBACK.</small>
      </label>
      <label>
        <span>Nom affiché</span>
        <div className="he-input">
          <input
            value={value.display_name}
            onChange={(e) => field("display_name", e.target.value)}
            placeholder="Ton nom de joueur"
            required
          />
        </div>
        <small>Le nom que les joueurs voient en premier.</small>
      </label>
      <label className="he-wide">
        <span>
          Présentation{" "}
          <output>
            {value.bio.length} / {Math.max(240, value.bio.length)}
          </output>
        </span>
        <textarea
          rows={3}
          value={value.bio}
          maxLength={Math.max(240, value.bio.length)}
          onChange={(e) => field("bio", e.target.value)}
          placeholder="Tes jeux du moment, ton ambiance, ce que tu recherches…"
        />
      </label>
      <label>
        <span>Région</span>
        <div className="he-input">
          <Icon name="map-pin" size={18} />
          <input
            value={value.region}
            onChange={(e) => field("region", e.target.value)}
            placeholder="Ex. Bretagne"
          />
        </div>
      </label>
      <label>
        <span>Langue principale</span>
        <div className="he-input">
          <Icon name="globe" size={18} />
          <input
            value={value.language}
            list="he-languages"
            onChange={(e) => field("language", e.target.value)}
            placeholder="Ex. Français"
          />
        </div>
        <datalist id="he-languages">
          {Object.values(languages).map((name) => (
            <option key={name} value={name} />
          ))}
        </datalist>
      </label>
    </div>
  );
}

function Schedule({
  pending,
  value,
  onChange,
}: {
  pending: boolean;
  value: Slot[];
  onChange: (v: Slot[]) => void;
}) {
  const [removed, remember] = useState<Record<number, Slot[]>>({});
  useEffect(() => {
    if (!pending) remember({});
  }, [pending]);
  const active = new Set(value.map((s) => s.day_of_week));
  const multiple = active.size !== value.length;
  function toggle(day: number) {
    const slots = value.filter((row) => row.day_of_week === day);
    if (slots.length) {
      remember({ ...removed, [day]: slots });
      onChange(value.filter((row) => row.day_of_week !== day));
    } else {
      const first = value[0];
      const next = removed[day] ?? [
        {
          day_of_week: day,
          start_time: first?.start_time || "18:00",
          end_time: first?.end_time || "22:00",
          timezone:
            first?.timezone ||
            Intl.DateTimeFormat().resolvedOptions().timeZone ||
            "Europe/Paris",
        },
      ];
      onChange(
        [...value, ...next].sort((a, b) => a.day_of_week - b.day_of_week),
      );
    }
  }
  function add(row: Slot) {
    onChange([
      ...value,
      {
        day_of_week: row.day_of_week,
        start_time: "",
        end_time: "",
        timezone: row.timezone,
      },
    ]);
  }
  const set = (slot: Slot, patch: Partial<Slot>) =>
    onChange(value.map((r) => (r === slot ? { ...r, ...patch } : r)));
  const zones = [...new Set(value.map((row) => row.timezone))];
  return (
    <>
      <div className="he-heading">
        <h3>Jours de jeu</h3>
        <span>{active.size} / 7</span>
      </div>
      <div className="he-week" role="group" aria-label="Jours de jeu">
        {week.map((day) => {
          const selected = value.some((row) => row.day_of_week === day);
          return (
            <button
              key={day}
              type="button"
              aria-pressed={selected}
              aria-label={days[day]}
              onClick={() => toggle(day)}
            >
              <Icon name={selected ? "check" : "plus"} size={15} />
              {days[day].slice(0, 3)}
            </button>
          );
        })}
      </div>
      {value.length > 0 && (
        <>
          <div className="he-hours">
            {week.map((day) => {
              const rows = value.filter((r) => r.day_of_week === day);
              return rows.map((row, i) => {
                const name = days[day] + (rows.length > 1 ? " " + (i + 1) : "");
                const invalid =
                  !row.start_time ||
                  !row.end_time ||
                  row.end_time <= row.start_time;
                const copy =
                  "Copier les horaires du " +
                  name.toLowerCase() +
                  " sur les autres jours";
                return (
                  <div
                    key={row.id ?? "new-" + day + "-" + i}
                    className="he-period"
                  >
                    <div className="he-day">
                      <strong>{name}</strong>
                      {i === rows.length - 1 && (
                        <button
                          className="he-add"
                          type="button"
                          aria-label={
                            "Ajouter un créneau le " + days[day].toLowerCase()
                          }
                          onClick={() => add(row)}
                        >
                          <Icon name="plus" size={14} />
                          Créneau
                        </button>
                      )}
                    </div>
                    <label>
                      Début
                      <input
                        aria-label={name + " début"}
                        type="time"
                        required
                        value={row.start_time}
                        onChange={(e) =>
                          set(row, { start_time: e.target.value })
                        }
                      />
                    </label>
                    <label>
                      Fin
                      <input
                        aria-label={name + " fin"}
                        type="time"
                        required
                        value={row.end_time}
                        aria-invalid={invalid}
                        onChange={(e) => set(row, { end_time: e.target.value })}
                      />
                    </label>
                    {rows.length > 1 && (
                      <button
                        className="he-copy he-remove"
                        type="button"
                        aria-label={"Retirer le créneau " + name}
                        onClick={() =>
                          onChange(value.filter((item) => item !== row))
                        }
                      >
                        <Icon name="close" size={16} />
                        Retirer
                      </button>
                    )}
                    {!multiple && value.length > 1 && (
                      <button
                        type="button"
                        aria-label={copy}
                        title={copy}
                        className="he-copy"
                        disabled={invalid}
                        onClick={() =>
                          onChange(
                            value.map((item) => ({
                              ...item,
                              start_time: row.start_time,
                              end_time: row.end_time,
                            })),
                          )
                        }
                      >
                        <Icon name="calendar" size={16} />
                        Appliquer à tous
                      </button>
                    )}
                    {zones.length > 1 && <small>{row.timezone}</small>}
                  </div>
                );
              });
            })}
          </div>
          <label className="he-zone">
            <span>Fuseau horaire</span>
            <div className="he-input">
              <Icon name="globe" size={17} />
              <input
                list="he-zones"
                value={zones.length === 1 ? zones[0] : ""}
                placeholder="Plusieurs fuseaux · modifier tous les jours"
                onChange={(e) =>
                  onChange(
                    value.map((r) => ({ ...r, timezone: e.target.value })),
                  )
                }
              />
            </div>
            <datalist id="he-zones">
              {[
                "Europe/Paris",
                "Europe/Brussels",
                "Europe/Zurich",
                "Europe/London",
                "America/Montreal",
                "Indian/Reunion",
                "America/Guadeloupe",
              ].map((zone) => (
                <option key={zone} value={zone} />
              ))}
            </datalist>
          </label>
        </>
      )}
    </>
  );
}

function Preview({
  section,
  values,
  avatar,
  banner,
  bannerClass,
  light,
  frame,
  accent,
  media,
  titles,
  platforms,
  traits,
  goals,
  saving,
}: Props) {
  const user = values.identity;
  const name = user.display_name.trim() || user.username.trim() || "Mon profil";
  const games = [...values.games].sort(
    (a, b) => Number(b.is_primary) - Number(a.is_primary),
  );
  const chosen = traits.filter((t) => values.preferences.dna.includes(t.id));
  const wants = goals.filter((t) => values.preferences.goals.includes(t.id));
  return (
    <aside className="he-preview" aria-label="Aperçu de la rubrique">
      <div className={"he-banner " + (bannerClass ?? "")} style={banner}>
        <span>
          <Icon name="eye" size={15} />
          Aperçu
        </span>
      </div>
      <div className="he-player">
        <div
          className={"prc-avatar-frame " + (frame ?? "")}
          style={accent ? { borderColor: accent } : undefined}
        >
          <div className="prc-avatar">
            {avatar ? (
              <img src={avatar} alt="" />
            ) : (
              name.slice(0, 1).toUpperCase()
            )}
          </div>
        </div>
        <strong className={light ? "lv-light" : ""}>{name}</strong>
        {user.username.trim() && <span>@{user.username.trim()}</span>}
      </div>
      {section === "identity" && (
        <>
          {user.bio.trim() && <p className="he-bio">{user.bio.trim()}</p>}
          {(user.region || user.language) && (
            <div className="he-pills">
              {user.region && (
                <span>
                  <Icon name="map-pin" size={15} />
                  {user.region}
                </span>
              )}
              {user.language && (
                <span>
                  <Icon name="globe" size={15} />
                  {languageLabel(user.language)}
                </span>
              )}
            </div>
          )}
          <div className="he-media">
            <button
              type="button"
              disabled={saving}
              title="Changer l’avatar dès la sélection du fichier"
              onClick={() => media("avatar")}
            >
              <Icon name="edit" size={15} />
              Avatar
            </button>
            <button
              type="button"
              disabled={saving}
              title="Changer la bannière dès la sélection du fichier"
              onClick={() => media("banner")}
            >
              <Icon name="edit" size={15} />
              Bannière
            </button>
          </div>
          <small className="he-upload-hint">
            Les images sont enregistrées dès leur sélection.
          </small>
        </>
      )}
      {section === "games" && (
        <div className="he-summary">
          <h3>Ma sélection</h3>
          {games.slice(0, 4).map((game) => {
            const title = titles.find((t) => t.id === game.game_id);
            const art = gameArt[game.game_id];
            const tile = art && art[0] === title?.name ? art[1] : undefined;
            return (
              <div
                className="he-game"
                key={game.game_id + "-" + game.platform_id}
              >
                <span
                  aria-hidden
                  style={
                    tile === undefined
                      ? undefined
                      : {
                          backgroundImage: "url(/collections/games.webp)",
                          backgroundPosition:
                            ((tile % 8) * 100) / 7 +
                            "% " +
                            (Math.floor(tile / 8) * 100) / 7 +
                            "%",
                        }
                  }
                >
                  {tile === undefined && <Icon name="gamepad" />}
                </span>
                <div>
                  <b>{title?.name || "Jeu enregistré"}</b>
                  <small>
                    {[
                      platforms.find((p) => p.id === game.platform_id)?.name,
                      game.rank_text,
                      game.mode_text,
                      game.role_text,
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                  </small>
                </div>
                {game.is_primary && (
                  <Icon name="star" size={17} label="Jeu principal" />
                )}
              </div>
            );
          })}
          {games.length > 4 && <small>+ {games.length - 4} autres</small>}
          {!games.length && <p>Ton premier jeu deviendra ton jeu principal.</p>}
        </div>
      )}
      {section === "preferences" && (
        <div className="he-summary">
          <h3>Mon style</h3>
          {chosen.length ? (
            <div className="he-pills">
              {chosen.map((t) => (
                <span key={t.id}>{t.name}</span>
              ))}
            </div>
          ) : (
            <p>Choisis les traits qui te ressemblent.</p>
          )}
          <h3>Je recherche</h3>
          <p>{wants.map((t) => t.label).join(" · ") || "Aucune préférence"}</p>
        </div>
      )}
      {section === "availability" && (
        <div className="he-summary">
          <h3>Mes créneaux</h3>
          {!values.availability.length && (
            <p>Sélectionne les jours où tu joues.</p>
          )}
          {week.map((day) => {
            return values.availability
              .filter((s) => s.day_of_week === day)
              .map((row, i) => (
                <div className="he-time" key={row.id ?? day + "-" + i}>
                  <span>{days[day]}</span>
                  <b>
                    {row.start_time || "—"} – {row.end_time || "—"}
                  </b>
                </div>
              ));
          })}
        </div>
      )}
    </aside>
  );
}

export default function ProfileEditor(props: Props) {
  const {
    section,
    values,
    dirty,
    select,
    change,
    saving,
    traits,
    goals,
    notice,
    error,
  } = props;
  const current = sections.find((s) => s.id === section)!;
  const pending = dirty[section];
  const prefs = values.preferences;
  const ready =
    section === "games"
      ? props.gamesReady &&
        props.titles.length > 0 &&
        props.platforms.length > 0
      : section === "preferences"
        ? !!traits.length && !!goals.length
        : true;
  const invalid =
    section === "identity"
      ? identityError(values.identity)
      : section === "availability"
        ? hoursError(values.availability)
        : "";
  function keyboard(event: KeyboardEvent<HTMLButtonElement>, i: number) {
    const position: { [key: string]: number } = {
      ArrowRight: (i + 1) % 4,
      ArrowLeft: (i + 3) % 4,
      Home: 0,
      End: 3,
    };
    if (!Object.prototype.hasOwnProperty.call(position, event.key)) return;
    event.preventDefault();
    const target = sections[position[event.key]].id;
    select(target);
    document.getElementById("he-tab-" + target)?.focus();
  }
  return (
    <div className="he-editor">
      <div role="tablist" aria-label="Modifier mon profil" className="he-tabs">
        {sections.map(({ id, icon, label }, i) => (
          <button
            type="button"
            key={id}
            role="tab"
            id={"he-tab-" + id}
            aria-controls={id === section ? "he-" + id : undefined}
            aria-selected={section === id}
            tabIndex={section === id ? 0 : -1}
            onKeyDown={(event) => keyboard(event, i)}
            disabled={saving}
            onClick={() => select(id)}
          >
            <Icon name={icon} size={19} />
            {label}
            {dirty[id] && <i aria-label="Modifications en attente" />}
          </button>
        ))}
      </div>
      <div className="he-grid">
        <section
          role="tabpanel"
          key={section}
          id={"he-" + section}
          aria-labelledby={"he-tab-" + section}
          className={"he-panel he-" + section}
        >
          <header>
            <h2>{current.title}</h2>
            <p>{current.hint}</p>
          </header>
          <fieldset disabled={saving} className="he-form">
            {section === "identity" && (
              <IdentityForm
                value={values.identity}
                onChange={(data) => change("identity", data)}
              />
            )}
            {!ready && (
              <div className="he-wait">
                <p>Chargement des options…</p>
                <button type="button" onClick={props.retry}>
                  <Icon name="refresh" size={16} />
                  Actualiser
                </button>
              </div>
            )}
            {section === "games" && ready && (
              <GamePicker
                key={props.gameSearch}
                initialQuery={props.gameSearch}
                titles={props.titles}
                platforms={props.platforms}
                value={values.games}
                onChange={(rows) => change("games", rows)}
              />
            )}
            {section === "preferences" && ready && (
              <>
                <div className="he-heading">
                  <h3>Comment je joue</h3>
                  <span>{prefs.dna.length} / 8</span>
                </div>
                <StylePicker
                  options={traits.map((t) => ({ ...t, id: Number(t.id) }))}
                  value={prefs.dna.map(Number)}
                  onChange={(ids) =>
                    change("preferences", {
                      ...prefs,
                      dna: traits
                        .filter((t) => ids.includes(Number(t.id)))
                        .map((t) => t.id),
                    })
                  }
                />
                <div className="he-heading he-target">
                  <h3>Je recherche</h3>
                  <span>{prefs.goals.length}</span>
                </div>
                <div className="he-goals">
                  {goals.map((item) => {
                    const checked = prefs.goals.includes(item.id);
                    return (
                      <button
                        key={item.id}
                        type="button"
                        aria-pressed={checked}
                        onClick={() =>
                          change("preferences", {
                            ...prefs,
                            goals: checked
                              ? prefs.goals.filter((k) => k !== item.id)
                              : [...prefs.goals, item.id],
                          })
                        }
                      >
                        <Icon name={checked ? "check" : "target"} size={17} />
                        {item.label}
                      </button>
                    );
                  })}
                </div>
              </>
            )}
            {section === "availability" && (
              <Schedule
                pending={pending}
                value={values.availability}
                onChange={(rows) => change("availability", rows)}
              />
            )}
          </fieldset>
          <footer>
            <div
              role={error ? "alert" : "status"}
              className={
                error || (pending && invalid)
                  ? "he-error"
                  : notice && !pending
                    ? "he-saved"
                    : ""
              }
            >
              <Icon
                name={
                  error || (pending && invalid)
                    ? "alert-circle"
                    : pending
                      ? "edit"
                      : notice
                        ? "check"
                        : "info"
                }
                size={16}
              />
              {error ||
                (pending
                  ? invalid || "Modifications en attente"
                  : notice || "Aucune modification")}
            </div>
            <div className="he-buttons">
              <button
                type="button"
                disabled={saving || !pending}
                onClick={props.reset}
              >
                Annuler
              </button>
              <button
                type="button"
                className="he-save"
                disabled={saving || !ready || !pending || !!invalid}
                onClick={props.save}
              >
                <Icon name="check" size={17} />
                {saving ? "Enregistrement…" : "Enregistrer"}
              </button>
            </div>
          </footer>
        </section>
        <Preview {...props} />
      </div>
    </div>
  );
}
