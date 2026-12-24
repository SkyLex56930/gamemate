import { Icon, type IconName } from "./Icon";
import "./ProfilePrivacyPanel.css";

const groups = [
  {
    name: "Sur mon profil",
    icon: "eye",
    rows: [
      ["show_bio", "Présentation", "Le texte de ta bio.", "edit"],
      ["show_region", "Région", "La zone que tu as renseignée.", "map-pin"],
      ["show_language", "Langue", "Ta langue principale.", "globe"],
      [
        "show_games",
        "Jeux et niveaux",
        "Tes jeux, plateformes, rangs et rôles.",
        "gamepad",
      ],
      [
        "show_gaming_dna",
        "Style de jeu",
        "Les traits que tu as sélectionnés.",
        "sparkles",
      ],
      [
        "show_looking_for",
        "Partenaires recherchés",
        "Tes envies de jeu en équipe.",
        "search",
      ],
    ],
  },
  {
    name: "Activité",
    icon: "clock",
    rows: [
      [
        "show_last_seen",
        "Dernière connexion",
        "Tes amis voient ta dernière activité.",
        "activity",
      ],
      [
        "show_availability",
        "Disponibilités",
        "Tes horaires servent à trouver des partenaires.",
        "calendar-clock",
      ],
    ],
  },
  {
    name: "Qui peut me contacter",
    icon: "users",
    rows: [
      [
        "allow_friend_requests",
        "Demandes d’ami",
        "Les joueurs peuvent t’ajouter.",
        "user-plus",
      ],
      [
        "allow_squad_invites",
        "Invitations en squad",
        "Les chefs de squad peuvent t’inviter.",
        "users",
      ],
      [
        "allow_direct_calls",
        "Appels privés",
        "Tes amis peuvent t’appeler directement.",
        "phone",
      ],
    ],
  },
] as const satisfies readonly {
  name: string;
  icon: IconName;
  rows: readonly (readonly [string, string, string, IconName])[];
}[];
export type PrivacyKey = (typeof groups)[number]["rows"][number][0];
export type PrivacySettings = Record<PrivacyKey, boolean>;
export const keys: PrivacyKey[] = groups.flatMap((g) =>
  g.rows.map((r) => r[0]),
);
export function readPrivacy(data: unknown): PrivacySettings {
  if (
    !data ||
    typeof data !== "object" ||
    !keys.every(
      (k) => typeof (data as Record<string, unknown>)[k] === "boolean",
    )
  )
    throw Error("Incomplete privacy response");
  return Object.fromEntries(
    keys.map((k) => [k, (data as PrivacySettings)[k]]),
  ) as PrivacySettings;
}
type Props = {
  value: PrivacySettings;
  original: PrivacySettings;
  busy: boolean;
  feedback: string;
  error: string;
  toggle: (key: PrivacyKey) => void;
  cancel: () => void;
  save: () => void;
};
export function PrivacyView({
  value,
  original,
  busy,
  feedback,
  error,
  toggle,
  cancel,
  save,
}: Props) {
  const changes = keys.filter((k) => value[k] !== original[k]).length;
  function panel(group: (typeof groups)[number]) {
    return (
      <section className="hpv-panel">
        <header>
          <Icon name={group.icon} size={19} />
          <h3>{group.name}</h3>
          <span>
            {group.rows.filter(([k]) => value[k]).length} / {group.rows.length}
          </span>
        </header>
        {group.rows.map(([key, title, description, icon]) => (
          <button
            key={key}
            type="button"
            className="hpv-row"
            role="switch"
            aria-checked={value[key]}
            aria-label={title}
            aria-describedby={"details-" + key}
            disabled={busy}
            onClick={() => toggle(key)}
          >
            <Icon name={icon} size={19} />
            <span>
              <b>{title}</b>
              <small id={"details-" + key}>{description}</small>
            </span>
            <span className="hpv-state">
              {key.startsWith("allow_") || key === "show_availability"
                ? value[key]
                  ? "Oui"
                  : "Non"
                : value[key]
                  ? "Visible"
                  : "Masqué"}
            </span>
            <span className="hpv-toggle" aria-hidden>
              <i />
            </span>
          </button>
        ))}
      </section>
    );
  }
  return (
    <div className="hpv">
      <div className="hpv-intro">
        <div>
          <h2>Ma confidentialité</h2>
          <p>
            Ton pseudo, ton avatar et ta bannière restent visibles. Tu choisis
            ce que tu partages en plus.
          </p>
        </div>
        <Icon name="shield" size={35} />
      </div>
      <div className="hpv-grid">
        {panel(groups[0])}
        <div>
          {panel(groups[1])}
          {panel(groups[2])}
        </div>
      </div>
      <footer>
        <span
          role={error ? "alert" : "status"}
          className={error ? "hpv-error" : feedback ? "hpv-ok" : ""}
        >
          <Icon
            name={
              error
                ? "alert-circle"
                : feedback
                  ? "check"
                  : changes
                    ? "edit"
                    : "shield"
            }
            size={18}
          />
          {error ||
            feedback ||
            (changes === 0
              ? "Réglages à jour"
              : changes === 1
                ? "1 modification en attente"
                : changes + " modifications en attente")}
        </span>
        <div>
          <button type="button" onClick={cancel} disabled={!changes || busy}>
            Annuler
          </button>
          <button type="button" onClick={save} disabled={!changes || busy}>
            {busy ? "Enregistrement…" : "Enregistrer"}
          </button>
        </div>
      </footer>
    </div>
  );
}
