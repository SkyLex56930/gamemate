"use client";
import { useEffect, useRef, useState } from "react";
import {
  readPrivacy,
  savePrivacy,
  preferences,
  catalog,
  readProfile,
  saveProfile,
  same,
  avatarType,
  saveGroup,
  explain,
  type Account,
  type Catalog,
  type Preferences,
  type Privacy,
  type Identity,
  switches,
} from "./data";
import { Banner, I, tabs, type Tab, type Page } from "./shared";
import { Security, titles } from "./security";
import { Gaming } from "./gaming";
import PlayerOverview from "./PlayerOverview";

type Props = {
  onGames: (count: number) => void;
  account: Account;
  start: Tab;
  startGroup?: Group;
  onProfile: (p: Identity) => void;
  onLogout: () => void;
  logoutError: boolean;
  close: (menu: boolean) => void;
};
type State<T> = { base: T; value: T };
type Group = keyof Preferences;
const names = ["Profil", "Jeux", "Confidentialité", "Compte"];
const lang: Record<string, string> = {
  fr: "Français",
  en: "Anglais",
  es: "Espagnol",
  de: "Allemand",
  it: "Italien",
  pt: "Portugais",
};
export default function Drawer({
  account,
  start,
  startGroup = "games",
  onProfile,
  onGames,
  onLogout,
  logoutError,
  close,
}: Props) {
  const { id } = account;
  const [page, setPage] = useState<Page>(start);
  const [back, setBack] = useState<Tab>("profile");
  const [pending, setPending] = useState<Page | null | undefined>();
  const [message, setMessage] = useState(
    logoutError ? "Déconnexion impossible. Réessaie dans un instant." : "",
  );
  const [busy, setBusy] = useState(false);
  const [identity, setIdentity] = useState<State<Identity>>();
  const [privacy, setPrivacy] = useState<State<Privacy>>();
  const [prefs, setPrefs] = useState<State<Preferences>>();
  const [group, setGroup] = useState<Group>(startGroup);
  const [editing, setEditing] = useState(false);
  const [choices, setChoices] = useState<Catalog>();
  const [fail, setFail] = useState<string[]>([]);
  const [attempt, setAttempt] = useState(0);
  const [avatar, setAvatar] = useState<{ file: File; url: string }>();
  const dialog = useRef<HTMLDialogElement>(null);
  const area = useRef<HTMLDivElement>(null);
  const running = useRef(false);
  const user = identity?.value;
  const p = privacy?.value;
  const v = prefs?.value;
  const dirty =
    !!avatar ||
    !same(user, identity?.base) ||
    !same(p, privacy?.base) ||
    !same(v, prefs?.base);
  const tab = tabs.find(([key]) => key === page);
  const parent: Page | null =
    page === "view"
      ? back
      : page === "signout"
        ? "sessions"
        : page in titles
          ? "settings"
          : null;
  const title =
    page === "view"
      ? "Vu par un ami"
      : (tab?.[1] ?? titles[page as keyof typeof titles]);
  const profileLink = (
    <button className="mb-link" onClick={() => go("view")}>
      <I n="eye" />
      Voir comme un ami
    </button>
  );
  useEffect(() => {
    let live = true;
    function report(section: string) {
      if (live) setFail((prev) => [...prev, section]);
    }
    void readProfile(id)
      .then((x) => {
        if (live) setIdentity({ base: x, value: x });
      })
      .catch(() => report("profile"));
    void readPrivacy(id)
      .then((x) => {
        if (live) setPrivacy({ base: x, value: x });
      })
      .catch(() => report("privacy"));
    void Promise.all([preferences(id), catalog()])
      .then(([x, c]) => {
        if (live) {
          setChoices(c);
          setPrefs({ base: x, value: x });
        }
      })
      .catch(() => report("gaming"));
    return () => {
      live = false;
    };
  }, [id, attempt]);
  useEffect(() => {
    const modal = dialog.current!;
    modal.showModal();
    const before = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      modal.close();
      document.body.style.overflow = before;
    };
  }, []);
  useEffect(() => {
    area.current?.scrollTo(0, 0);
    dialog.current
      ?.querySelector<HTMLElement>("[data-first]")
      ?.focus({ preventScroll: true });
  }, [page, editing]);
  useEffect(
    () => () => {
      if (avatar) URL.revokeObjectURL(avatar.url);
    },
    [avatar],
  );
  useEffect(() => {
    if (!dirty && !busy) return;
    const confirm = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = true;
    };
    window.addEventListener("beforeunload", confirm);
    return () => window.removeEventListener("beforeunload", confirm);
  }, [dirty, busy]);
  function reset() {
    if (identity) setIdentity({ ...identity, value: identity.base });
    if (privacy) setPrivacy({ ...privacy, value: privacy.base });
    if (prefs) setPrefs({ ...prefs, value: prefs.base });
    setAvatar(undefined);
    setMessage("");
    setPending(undefined);
  }
  function show(target: Page | null) {
    setPending(undefined);
    setMessage("");
    if (target === null) close(false);
    else {
      if (target !== "view" && page !== "view") setEditing(false);
      setPage(target);
    }
  }
  function go(target: Page | null) {
    if (running.current || target === page) return;
    if (target === "view") {
      setBack(page as Tab);
      show(target);
      return;
    }
    if (dirty && !(page === "view" && target === back)) {
      setPending(target);
      return;
    }
    show(target);
  }
  function edit(update: Partial<Identity>) {
    if (identity) {
      setIdentity({ ...identity, value: { ...identity.value, ...update } });
      setMessage("");
    }
  }
  async function run(task: () => Promise<string>) {
    if (running.current) return;
    running.current = true;
    setBusy(true);
    setMessage("");
    try {
      setMessage(await task());
    } catch (e) {
      setMessage(explain(e));
    } finally {
      running.current = false;
      setBusy(false);
    }
  }
  function save() {
    void run(async () => {
      if (page === "profile" && user) {
        const x = await saveProfile(id, user, avatar?.file ?? null);
        setIdentity({ base: x, value: x });
        setAvatar(undefined);
        onProfile(x);
        setEditing(false);
      } else if (page === "privacy" && privacy) {
        const x = await savePrivacy(id, privacy.base, privacy.value);
        setPrivacy({ base: x, value: x });
      } else if (page === "gaming" && prefs) {
        const x = await saveGroup(id, prefs.base, prefs.value, group);
        onGames(x.games.length);
        setPrefs({ base: x, value: x });
      } else return "";
      return "Modifications enregistrées.";
    });
  }
  const required = page === "view" ? ["profile", "privacy", "gaming"] : [page];
  const missing = required.some((k) =>
    k === "profile"
      ? !user
      : k === "privacy"
        ? !p
        : k === "gaming"
          ? !v || !choices
          : false,
  );
  const failed = required.some((k) => fail.includes(k));
  const details =
    user && v && choices
      ? [
          user.bio,
          user.region,
          Object.hasOwn(lang, user.language)
            ? lang[user.language]
            : user.language,
          v.games
            .map((g) =>
              [
                choices.titles.find((x) => x.id === g.game_id)?.name,
                choices.platforms.find((x) => x.id === g.platform_id)?.name,
                g.rank_text,
                g.role_text,
                g.mode_text,
              ]
                .filter(Boolean)
                .join(" · "),
            )
            .join("\n"),
          choices.styles
            .filter((x) => v.style.includes(x.id))
            .map((x) => x.name)
            .join(" · "),
          choices.goals
            .filter((x) => v.goal.includes(x.id))
            .map((x) => x.name)
            .join(" · "),
          v.slots.length
            ? "Créneaux pris en compte pour trouver des partenaires."
            : "",
          "Heure de dernière connexion visible par tes amis.",
        ]
      : [];
  const editable =
    tab && page !== "settings" && !missing && (page !== "profile" || editing);
  const overlay = busy || pending !== undefined;
  return (
    <dialog
      ref={dialog}
      lang="fr"
      aria-labelledby="mb-title"
      className={page === "profile" ? "mb-drawer mb-player" : "mb-drawer"}
      onCancel={(e) => {
        e.preventDefault();
        if (pending !== undefined) setPending(undefined);
        else go(null);
      }}
      onClick={(e) => {
        if (e.target === dialog.current) go(null);
      }}
    >
      <div className="mb-content">
        <div className="mb-top">
          <button
            className="mb-square"
            data-first
            aria-label={parent ? "Retour" : "Menu du compte"}
            disabled={overlay}
            onClick={() => {
              if (parent || dirty) go(parent);
              else close(true);
            }}
          >
            <I n="back" />
          </button>
          <span>Espace personnel</span>
          <button
            className="mb-square"
            disabled={busy}
            aria-label="Fermer"
            onClick={() => go(null)}
          >
            <I n="close" />
          </button>
        </div>
        <div className="mb-scroll" ref={area} inert={overlay}>
          <h2 id="mb-title">{title}</h2>
          {tab && (
            <div className="mb-tabs">
              {tabs.map(([key, label], i) => (
                <button
                  key={key}
                  aria-label={label}
                  aria-pressed={page === key}
                  onClick={() => go(key)}
                >
                  {names[i]}
                </button>
              ))}
            </div>
          )}
          {missing && (
            <div className="mb-info" role="status">
              {failed ? (
                <>
                  <p>
                    Impossible de charger cette rubrique. Tes réglages sont
                    conservés.
                  </p>
                  {!dirty && (
                    <button
                      className="mb-link"
                      onClick={() => {
                        setFail([]);
                        setAttempt((i) => i + 1);
                      }}
                    >
                      Réessayer
                    </button>
                  )}
                </>
              ) : (
                "Chargement…"
              )}
            </div>
          )}
          {page === "profile" && user && (
            <>
              <Banner user={user} pic={avatar?.url} />
              {!editing ? (
                <>
                  <div className="ho-actions">
                    <button
                      className="ho-primary"
                      onClick={() => {
                        setEditing(true);
                        setMessage("");
                      }}
                    >
                      <I n="pen" />
                      Modifier mon profil
                    </button>
                    {profileLink}
                    <a href="/boutique">
                      Boutique <I n="next" />
                    </a>
                  </div>
                  <PlayerOverview
                    user={user}
                    catalog={choices}
                    prefs={v}
                    edit={() => {
                      setEditing(true);
                      setMessage("");
                    }}
                    manage={(group) => {
                      setGroup(group);
                      go("gaming");
                    }}
                    failed={fail.includes("gaming")}
                  />
                </>
              ) : (
                <>
                  <div className="mb-portraits">
                    <label className="mb-link">
                      <I n="pen" />
                      Changer l’avatar
                      <input
                        type="file"
                        className="sr-only"
                        accept="image/jpeg,image/png,image/webp"
                        onChange={(e) => {
                          const file = e.target.files?.[0];
                          e.target.value = "";
                          if (!file) return;
                          try {
                            avatarType(file);
                            setAvatar({ file, url: URL.createObjectURL(file) });
                            setMessage("");
                          } catch (err) {
                            setMessage(explain(err));
                          }
                        }}
                      />
                    </label>
                    {profileLink}
                  </div>
                  <div className="mb-fields">
                    <label>
                      Nom affiché
                      <input
                        maxLength={40}
                        value={user.display_name}
                        onChange={(e) => edit({ display_name: e.target.value })}
                      />
                    </label>
                    <label>
                      Pseudo
                      <input
                        maxLength={30}
                        value={user.username}
                        onChange={(e) =>
                          edit({ username: e.target.value.replace(/^@/, "") })
                        }
                      />
                    </label>
                    <label className="wide">
                      Ma bio
                      <textarea
                        rows={3}
                        maxLength={500}
                        value={user.bio}
                        onChange={(e) => edit({ bio: e.target.value })}
                      />
                      <small>{user.bio.length} / 500</small>
                    </label>
                    <label>
                      Région
                      <input
                        maxLength={60}
                        value={user.region}
                        onChange={(e) => edit({ region: e.target.value })}
                      />
                    </label>
                    <label>
                      Langue
                      <input
                        maxLength={60}
                        list="mb-languages"
                        value={user.language}
                        onChange={(e) => edit({ language: e.target.value })}
                      />
                      <datalist id="mb-languages">
                        {Object.values(lang).map((n) => (
                          <option key={n} value={n} />
                        ))}
                      </datalist>
                    </label>
                  </div>
                </>
              )}
              {!user.complete && !dirty && (
                <a href="/onboarding" className="mb-finish">
                  Compléter mon profil
                  <I n="next" />
                </a>
              )}
            </>
          )}
          {page === "gaming" && prefs && v && choices && (
            <Gaming
              startGroup={group}
              catalog={choices}
              value={v}
              initial={prefs.base}
              change={(key, value) => {
                setGroup(key);
                setPrefs({ ...prefs, value });
                setMessage("");
              }}
            />
          )}
          {page === "privacy" && privacy && p && (
            <>
              <div className="mb-info">
                <p>
                  Choisis les infos affichées sur ton profil de joueur et qui
                  peut te contacter. Ces options concernent l’affichage dans
                  HUSHBACK. Évite de saisir des informations sensibles.
                </p>
                {profileLink}
              </div>
              {(
                [
                  ["Qui peut me contacter", 8, 11],
                  ["Sur mon profil", 0, 8],
                ] as const
              ).map(([label, start, end]) => (
                <div className="mb-options" key={label}>
                  <h3>{label}</h3>
                  {switches.slice(start, end).map(([key, name, detail]) => (
                    <button
                      role="switch"
                      aria-checked={p[key]}
                      aria-label={name}
                      key={key}
                      onClick={() => {
                        setMessage("");
                        setPrivacy({
                          ...privacy,
                          value: { ...p, [key]: !p[key] },
                        });
                      }}
                    >
                      <span>
                        {name}
                        <small>{detail}</small>
                      </span>
                      <i />
                    </button>
                  ))}
                </div>
              ))}
            </>
          )}
          {page === "view" && !missing && user && p && (
            <>
              <Banner user={user} pic={avatar?.url} />
              <p className="mb-desc">
                Aperçu de ton profil pour un ami, avec les réglages sélectionnés
                {dirty ? " avant enregistrement" : ""}.
              </p>
              {details.map(
                (s, i) =>
                  s &&
                  p[switches[i][0]] && (
                    <div className="mb-field" key={i}>
                      <small>{switches[i][1]}</small>
                      {s}
                    </div>
                  ),
              )}
              <div className="mb-choices">
                <h3>Actions disponibles pour un ami</h3>
                {p.allow_squad_invites && <span>Inviter dans ma squad</span>}
                {p.allow_direct_calls && <span>Appeler</span>}
                <span>Envoyer un message</span>
              </div>
            </>
          )}
          {page === "view" && (
            <button className="mb-plain" onClick={() => go(back)}>
              Retour aux réglages
            </button>
          )}
          {(page === "settings" || page in titles) && (
            <Security
              key={page}
              account={account}
              page={page}
              go={go}
              leave={onLogout}
              run={run}
            />
          )}
        </div>
        {pending !== undefined ? (
          <div className="mb-foot" role="alert">
            <b>Quitter sans enregistrer ?</b>
            <div>
              <button
                autoFocus
                className="mb-plain"
                onClick={() => setPending(undefined)}
              >
                Continuer
              </button>
              <button
                className="mb-save"
                onClick={() => {
                  reset();
                  show(pending);
                }}
              >
                Abandonner
              </button>
            </div>
          </div>
        ) : (
          (editable || busy || message) && (
            <div className="mb-foot">
              <small role="status">
                {busy
                  ? "Opération en cours…"
                  : message ||
                    (dirty
                      ? "Modifications en attente"
                      : "Même compte sur le site et dans le Companion")}
              </small>
              {editable && (
                <div>
                  <button
                    className="mb-plain"
                    disabled={busy}
                    onClick={() => {
                      reset();
                      if (page === "profile") setEditing(false);
                      else show(null);
                    }}
                  >
                    Annuler
                  </button>
                  <button
                    className="mb-save"
                    disabled={!dirty || busy}
                    onClick={save}
                  >
                    <I n="check" />
                    Enregistrer
                  </button>
                </div>
              )}
            </div>
          )
        )}
      </div>
    </dialog>
  );
}
