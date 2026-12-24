"use client";

import { useMember } from "./member/menu";
import { useState, useEffect, useRef } from "react";
import { windowsUrl, androidUrl, fileUrl, type PublicStats } from "./downloads";

const copy = {
  fr: {
    skip: "Aller au contenu",
    home: "Accueil",
    features: "Fonctionnalités",
    download: "Téléchargement",
    faq: "FAQ",
    login: "Connexion",
    join: "Créer mon profil",
    language: "Switch to English",
    menu: "Menu",
    navigation: "Navigation principale",
    before: "Trouve ta",
    after: "squad.",
    intro: "Rencontre des joueurs de ton niveau, passe en vocal et lance la partie.",
    windows: "Télécharger pour Windows",
    android: "Android",
    androidLabel: "Télécharger l’APK Android",
    free: "Gratuit",
    windows64: "Windows 64 bits",
    view: "Voir la démo",
    featuresList: [
      ["Recherche de joueurs", "Par jeu, niveau et disponibilités"],
      ["Chat vocal", "En duo ou en salon"],
      ["Squads", "Équipes et sessions"],
      ["PC et mobile", "Un seul compte"],
    ],
    demoKicker: "Comment ça marche",
    demoTitle: "Du premier match",
    demoAccent: "à la prochaine partie.",
    demo: "Démo interactive",
    sample: "Profils fictifs",
    choices: [
      ["Trouve tes mates", "Choisis ton style de jeu pour voir les profils qui te correspondent."],
      [
        "Rejoins le vocal",
        "Discute avec ta squad dans un salon. Essaie les commandes du micro et du casque.",
      ],
      [
        "Prévois la suite",
        "Propose un horaire à ton équipe et retrouve la prochaine session dans le calendrier.",
      ],
    ],
    filters: ["Tous", "Classé", "Détente"],
    time: ["Ce soir · 20 h", "Ce soir · 21 h", "Demain · 19 h"],
    speaks: "En vocal",
    silent: "Micro coupé",
    muted: "Son coupé",
    me: "Toi",
    speakerToggle: "Son du salon",
    micToggle: "Micro",
    demoVoice: "Simulation sans accès au micro",
    choose: "Choisis un créneau",
    session: "Prochaine session",
    schedule: "Planifier la session",
    scheduled: "Session planifiée",
    edit: "Modifier",
    installTitle: "Prêt à jouer ?",
    installCopy:
      "Installe l’appli sur ton PC ou ton téléphone et connecte-toi avec le même compte.",
    legacy: "Ton compte GameMate reste valable. L’APK Android conserve son ancien nom.",
    online: "en ligne",
    total: "téléchargements Windows",
    version: "Version Windows",
    help: "Questions fréquentes",
    more: "Retour en haut",
    answers: [
      [
        "J’ai déjà un compte GameMate. Dois-je en créer un autre ?",
        "Non. Connecte-toi avec ton adresse e-mail et ton mot de passe habituels pour retrouver ton profil, tes amis et tes squads.",
      ],
      [
        "Comment trouver des joueurs disponibles ce soir ?",
        "Dans ton profil, renseigne tes jeux, ton niveau et tes horaires. Dans le Companion, ouvre Trouver des joueurs, choisis ton jeu et utilise les filtres pour repérer les joueurs qui te correspondent.",
      ],
      [
        "Comment installer Hushback sur Android ?",
        "Depuis ton téléphone, sélectionne Android pour télécharger le fichier APK depuis notre dépôt GitHub. Ouvre le fichier et suis les indications du téléphone. L’application porte encore le nom GameMate.",
      ],
      [
        "Hushback est-il disponible sur iPhone ?",
        "L’application iOS n’est pas encore disponible au téléchargement. Depuis ton iPhone, tu peux déjà accéder à ton compte et modifier ton profil sur le site.",
      ],
      [
        "Je peux utiliser Hushback sans micro ?",
        "Oui. Indique que tu joues sans micro dans tes préférences et utilise les messages écrits pour organiser tes parties.",
      ],
    ],
  },
  en: {
    skip: "Skip to content",
    home: "Home",
    features: "Features",
    download: "Download",
    faq: "FAQ",
    login: "Sign in",
    join: "Create my profile",
    language: "Passer en français",
    menu: "Menu",
    navigation: "Main navigation",
    before: "Find your",
    after: "squad.",
    intro:
      "Meet players at your level, hop into voice chat and queue up for your next game together.",
    windows: "Download for Windows",
    android: "Android",
    androidLabel: "Download the Android APK",
    free: "Free",
    windows64: "64-bit Windows",
    view: "Try the demo",
    featuresList: [
      ["Player search", "By game, rank and availability"],
      ["Voice chat", "One-on-one or in a channel"],
      ["Squads", "Teams and sessions"],
      ["PC and mobile", "One account"],
    ],
    demoKicker: "How it works",
    demoTitle: "From first match",
    demoAccent: "to next game.",
    demo: "Interactive demo",
    sample: "Sample profiles",
    choices: [
      ["Find teammates", "Choose a play style to see players who want the same kind of game."],
      ["Join voice chat", "Meet your squad in a channel. Try the microphone and headset controls."],
      [
        "Plan the next session",
        "Set a time with your team and see the next game on your calendar.",
      ],
    ],
    filters: ["All", "Ranked", "Casual"],
    time: ["Tonight · 8 pm", "Tonight · 9 pm", "Tomorrow · 7 pm"],
    speaks: "In voice",
    silent: "Mic muted",
    muted: "Sound off",
    me: "You",
    speakerToggle: "Channel sound",
    micToggle: "Microphone",
    demoVoice: "Simulation only, no mic access",
    choose: "Pick a time",
    session: "Next session",
    schedule: "Schedule session",
    scheduled: "Session scheduled",
    edit: "Edit",
    installTitle: "Ready to play?",
    installCopy: "Install the app on your PC or phone and sign in with the same account.",
    legacy: "Keep using your GameMate account. The Android APK retains its former name.",
    online: "online",
    total: "Windows downloads",
    version: "Windows version",
    help: "Frequently asked questions",
    more: "Back to top",
    answers: [
      [
        "I have a GameMate account. Do I need a new one?",
        "No. Sign in with your usual email and password to access your profile, friends and squads.",
      ],
      [
        "How do I find people to play with tonight?",
        "Add your games, rank and schedule to your profile. Open Play Now in the Companion, choose your game and use the filters to find compatible players.",
      ],
      [
        "How do I install Hushback on Android?",
        "Tap Android on your phone to download the APK file from our GitHub repository. Open the file and follow the instructions on your phone. The app still uses the name GameMate.",
      ],
      [
        "Can I download Hushback on iPhone?",
        "The iOS app isn’t available to download yet. You can already sign in on the website and edit your profile from your iPhone.",
      ],
      [
        "Do I need a microphone?",
        "No. Indicate in your preferences that you play without a mic and use text chat to organize your games.",
      ],
    ],
  },
} as const;

type Language = keyof typeof copy;
type Texts = (typeof copy)[Language];
const icons = {
  windows: (
    <path
      stroke="none"
      fill="currentColor"
      d="M1 4l9.4-1.3v8.4H1zm11-1.5L23 1v10.1H12zm-11 10h9.4v8.6L1 19.8zm11 0h11V23l-11-1.6z"
    />
  ),
  android: (
    <>
      <path d="M1 17.5C1 11.6 5.9 7 12 7s11 4.6 11 10.5Z" fill="currentColor" stroke="none" />
      <path d="m7 9-2.5-4m12.5 4 2.5-4" />
      <g fill="#14111c" stroke="none">
        <circle cx="7" cy="13" r="1.1" />
        <circle cx="17" cy="13" r="1.1" />
      </g>
    </>
  ),
  menu: <path d="M3 5h18M3 12h18M3 19h18" />,
  close: <path d="m5 5 14 14M19 5 5 19" />,
  globe: (
    <>
      <circle cx="12" cy="12" r="10" />
      <ellipse cx="12" cy="12" rx="4" ry="10" />
      <path d="M2 12h20" />
    </>
  ),
  wave: <path strokeWidth="2.4" d="M2 10v4m4-8v12m4-15v18m4-13v8m4-11v14m4-9v4" />,
  search: (
    <>
      <circle cx="12" cy="12" r="8.5" />
      <path d="M12 1v5m0 12v5M1 12h5m12 0h5" />
      <circle cx="12" cy="12" r="2" fill="currentColor" />
    </>
  ),
  voice: (
    <>
      <path d="M2.5 14v-2a9.5 9.5 0 0 1 19 0v5a3 3 0 0 1-3 3H15" />
      <rect x="2.5" y="12" width="4.5" height="7" rx="1.6" />
      <rect x="17" y="12" width="4.5" height="7" rx="1.6" />
      <path d="M15 20h-3" />
    </>
  ),
  squad: (
    <>
      <circle cx="12" cy="8" r="3.5" />
      <path d="M5.5 20v-1a6.5 5 0 0 1 13 0v1M4.6 6a3 3 0 0 0 0 6M1 19v-1q0-3 3-3.5M19.4 6a3 3 0 0 1 0 6M23 19v-1q0-3-3-3.5" />
    </>
  ),
  devices: (
    <>
      <path d="M13 16H3a1 1 0 0 1-1-1V5q0-1 1-1h15q1 0 1 1v1M9 16v4m-3 0h6" />
      <rect x="15" y="9" width="7" height="12" rx="1.4" />
      <path d="M18 18.5h1" />
    </>
  ),
  mic: (
    <>
      <rect x="8.5" y="2" width="7" height="13" rx="3.5" />
      <path d="M5 11a7 7 0 0 0 14 0m-7 7v4m-3 0h6" />
    </>
  ),
  play: <path fill="currentColor" stroke="none" d="M7 3.8 21 12 7 20.2Z" />,
  add: <path d="M12 5v14M5 12h14" />,
  check: <path d="m4 12 5 5 11-11" />,
  calendar: (
    <>
      <rect x="3" y="5" width="18" height="16" rx="2" />
      <path d="M7 3v4m10-4v4M3 11h18m-14 5 2 2 4-4" />
    </>
  ),
};
function Icon({ name, off = false }: { name: keyof typeof icons; off?: boolean }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeLinecap="round"
      strokeLinejoin="round"
      strokeWidth="1.8"
      aria-hidden="true"
    >
      {icons[name]}
      {off && <path d="M2 2l20 20" strokeWidth="2.4" />}
    </svg>
  );
}

const players = [
  { name: "Ghost", role: "Controller", style: 1 },
  { name: "Nova", role: "Duelist", style: 2 },
  { name: "Kairo", role: "Sentinel", style: 1 },
];
const demoIcons = ["search", "voice", "calendar"] as const;
const featureIcons = ["search", "voice", "squad", "devices"] as const;

function Demo({ t, tab, select }: { t: Texts; tab: number; select: (value: number) => void }) {
  const [filter, setFilter] = useState(0);
  const [mic, setMic] = useState(true);
  const [sound, setSound] = useState(true);
  const [slot, setSlot] = useState(0);
  const [scheduled, setScheduled] = useState(false);
  return (
    <section className="hb-demo hb-wrap" id="how">
      <div className="hb-steps">
        <p className="hb-label">
          <Icon name="wave" />
          {t.demoKicker}
        </p>
        <h2>
          {t.demoTitle}
          <br />
          <em>{t.demoAccent}</em>
        </h2>
        <div className="hb-options">
          {t.choices.map(([title, detail], i) => (
            <button
              key={i}
              aria-pressed={i === tab}
              aria-controls="hb-preview"
              onClick={() => select(i)}
            >
              <Icon name={demoIcons[i]} />
              <span>
                <b>{title}</b>
                <small>{detail}</small>
              </span>
            </button>
          ))}
        </div>
      </div>
      <div className="hb-panel" id="hb-preview" role="region" aria-label={t.demo}>
        <div className="hb-panel-top">
          <span>
            <i className="hb-ghost" />
            {t.demo}
          </span>
          <small>{t.sample}</small>
        </div>
        <div className="hb-panel-inner">
          <h3>{tab === 0 ? "Valorant" : tab === 1 ? "Night Shift" : t.session}</h3>
          {tab === 0 && (
            <div className="hb-filters">
              {t.filters.map((s, i) => (
                <button key={i} aria-pressed={filter === i} onClick={() => setFilter(i)}>
                  {s}
                </button>
              ))}
            </div>
          )}
          {tab !== 2 ? (
            <div className="hb-list" aria-live="polite">
              {players.map((person, i) =>
                tab === 0 && filter && filter !== person.style ? null : (
                  <div key={i} className="hb-player">
                    <span className={"hb-avatar face-" + i} />
                    <div>
                      <b>
                        {person.name}
                        {i === 1 && tab === 1 && " · " + t.me}
                      </b>
                      <small>
                        {tab === 0
                          ? (t === copy.fr
                              ? ["Contrôleur", "Duelliste", "Sentinelle"][i]
                              : person.role) +
                            " · " +
                            t.filters[person.style]
                          : !sound
                            ? t.muted
                            : i === 1 && !mic
                              ? t.silent
                              : t.speaks}
                      </small>
                    </div>
                    {tab === 0 ? (
                      <span>{t.time[i]}</span>
                    ) : (
                      <i className={sound && (i !== 1 || mic) ? "hb-talking" : ""}>
                        <Icon name={i === 1 ? "mic" : "wave"} off={!sound || (i === 1 && !mic)} />
                      </i>
                    )}
                  </div>
                ),
              )}
            </div>
          ) : (
            <div className="hb-schedule">
              <div className="hb-faces">
                {players.map((p, i) => (
                  <span className={"hb-avatar face-" + i} key={p.name} />
                ))}
              </div>
              <b>Night Shift · Valorant</b>
              {scheduled ? (
                <p role="status">
                  <Icon name="check" />
                  {t.scheduled} · {t.time[slot]}
                </p>
              ) : (
                <fieldset>
                  <legend>{t.choose}</legend>
                  {t.time.map((time, i) => (
                    <label key={i}>
                      <input
                        type="radio"
                        name="session"
                        checked={slot === i}
                        onChange={() => setSlot(i)}
                      />
                      {time}
                    </label>
                  ))}
                </fieldset>
              )}
              <button className="hb-action" onClick={() => setScheduled(!scheduled)}>
                {scheduled ? t.edit : t.schedule}
              </button>
            </div>
          )}
          {tab === 1 && (
            <div className="hb-controls">
              <button onClick={() => setMic(!mic)} aria-pressed={mic} aria-label={t.micToggle}>
                <Icon name="mic" off={!mic} />
              </button>
              <button
                onClick={() => setSound(!sound)}
                aria-pressed={sound}
                aria-label={t.speakerToggle}
              >
                <Icon name="voice" off={!sound} />
              </button>
              <small>{t.demoVoice}</small>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}

function Downloads({ t, stats }: { t: Texts; stats: PublicStats | null }) {
  return (
    <div className="hb-actions">
      <a className="hb-action" href={fileUrl(stats?.downloadUrl, windowsUrl)}>
        <Icon name="windows" />
        {t.windows}
      </a>
      <a
        className="hb-action hb-android"
        href={fileUrl(stats?.androidDownloadUrl, androidUrl)}
        aria-label={t.androidLabel}
      >
        <Icon name="android" />
        {t.android}
      </a>
    </div>
  );
}

const key = "gamemate-site-language";
export default function Landing({
  accountOrigin = "",
  release,
}: {
  accountOrigin?: string;
  release?: PublicStats;
}) {
  const [language, setLanguage] = useState<Language>("fr");
  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState(0);
  const [stats, setStats] = useState<PublicStats | null>(release ?? null);
  const [active, setActive] = useState("home");
  const menuButton = useRef<HTMLButtonElement>(null);
  const member = useMember(language, () => setOpen(false), !!accountOrigin);
  const t = copy[language];
  const links = [
    ["home", t.home],
    ["features", t.features],
    ["download", t.download],
    ["boutique", language === "fr" ? "Boutique" : "Shop"],
    ["faq", t.faq],
  ];
  const fmt = new Intl.NumberFormat(language === "fr" ? "fr-FR" : "en-GB");
  const label = stats?.publishedAt ? new Date(stats.publishedAt) : null;

  useEffect(() => {
    let pref: string | null = null;
    try {
      pref = localStorage.getItem(key);
    } catch {}
    const timer = window.setTimeout(() => {
      if (pref === "en" || pref === "fr") setLanguage(pref);
      else if (!accountOrigin && navigator.language?.toLowerCase().startsWith("en"))
        setLanguage("en");
    }, 0);
    return () => window.clearTimeout(timer);
  }, [accountOrigin]);
  useEffect(() => {
    document.documentElement.lang = language;
    return () => {
      document.documentElement.lang = "fr";
    };
  }, [language]);
  useEffect(() => {
    const ids = ["home", "features", "download", "faq"];
    const update = () => {
      let current = "home";
      for (const id of ids) {
        const node = document.getElementById(id);
        if (node && node.getBoundingClientRect().top <= Math.max(108, innerHeight * 0.27))
          current = id;
      }
      if (scrollY + innerHeight >= document.documentElement.scrollHeight - 4) current = "faq";
      setActive(current);
    };
    const close = (e: KeyboardEvent) => {
      if (e.key === "Escape" && open) {
        setOpen(false);
        menuButton.current?.focus();
      }
    };
    update();
    window.addEventListener("keydown", close);
    window.addEventListener("scroll", update, { passive: true });
    window.addEventListener("resize", update);
    return () => {
      window.removeEventListener("scroll", update);
      window.removeEventListener("keydown", close);
      window.removeEventListener("resize", update);
    };
  }, [open]);
  useEffect(() => {
    if (accountOrigin) return;
    const controller = new AbortController();
    async function refresh() {
      if (document.hidden) return;
      try {
        const res = await fetch("/api/public-stats", {
          cache: "no-store",
          signal: controller.signal,
        });
        if (!res.ok) return;
        const data = await res.json();
        if (!controller.signal.aborted && data && typeof data.latestVersion === "string")
          setStats(data);
      } catch {
        /* Keep the verified release links. */
      }
    }
    void refresh();
    const timer = window.setInterval(refresh, 60000);
    return () => {
      controller.abort();
      window.clearInterval(timer);
    };
  }, [accountOrigin]);
  function switchLanguage() {
    const next = language === "fr" ? "en" : "fr";
    setLanguage(next);
    try {
      localStorage.setItem(key, next);
    } catch {}
  }
  const brand = (
    <a
      className="hb-logo"
      href="#home"
      aria-label={"Hushback · " + t.home}
      onClick={() => setOpen(false)}
    />
  );
  const accountLinks = (
    <>
      <a className="hb-login" href={accountOrigin + "/login"}>
        {t.login}
      </a>
      <a className="hb-action hb-join" href={accountOrigin + "/signup"}>
        {t.join}
      </a>
    </>
  );
  const nav = links.map(([id, text]) => (
    <a
      key={id}
      href={id==="boutique"?accountOrigin+"/boutique":"#" + id}
      onClick={() => setOpen(false)}
      aria-current={active === id ? "location" : undefined}
    >
      {text}
    </a>
  ));
  return (
    <div className="hb" id="home">
      <a className="hb-skip" href="#product">
        {t.skip}
      </a>
      <header className="hb-head">
        <div className="hb-wrap hb-row">
          {brand}
          <nav className="hb-nav" aria-label={t.navigation}>
            {nav}
          </nav>
          <div className="hb-tools">
            <button
              className="hb-lang"
              aria-label={t.language}
              title={t.language}
              onClick={switchLanguage}
            >
              <Icon name="globe" />
              {language.toUpperCase()}
            </button>
            {member.header ?? accountLinks}
            <button
              className="hb-burger"
              aria-controls="hb-small"
              aria-expanded={open}
              ref={menuButton}
              onClick={() => setOpen(!open)}
              aria-label={t.menu}
            >
              <Icon name={open ? "close" : "menu"} />
            </button>
          </div>
        </div>
        <nav className="hb-mobile" id="hb-small" hidden={!open} aria-label={t.navigation}>
          {nav}
          {member.mobile ?? accountLinks}
        </nav>
      </header>
      {member.modal}
      <main onClick={() => setOpen(false)}>
        <section id="product" className="hb-hero">
          <picture>
            <source media="(max-width: 700px)" srcSet="/hushback/squad-sm.webp" />
            <img alt="" fetchPriority="high" src="/hushback/squad.webp" width="1837" height="856" />
          </picture>
          <div className="hb-wrap hb-copy">
            <p className="hb-label">
              <Icon name="wave" />
              {member.greeting ?? (language === "fr" ? "Matchmaking & chat vocal" : "Matchmaking & voice chat")}
            </p>
            <h1>
              <span>{t.before}</span>{" "}
              <em>
                {t.after}
                <svg className="hb-paint" viewBox="0 0 399 38" aria-hidden="true">
                  <path
                    fill="currentColor"
                    d="M1 34Q90 8 198 5L188 3Q276-3 383 7L366 9l26 5-65-3 14 2Q152 9 2 38l54-13ZM87 32Q205 10 324 17Q223 15 87 32Z"
                  />
                </svg>
              </em>
            </h1>
            <p className="hb-intro">{t.intro}</p>
            {member.controls ?? <Downloads t={t} stats={stats} />}
            <div className="hb-note">
              <span>{t.free}</span>
              <i />
              {t.windows64}
              <i />
              Android APK
            </div>
          </div>
          <a href="#how" className="hb-watch">
            <span>
              <Icon name="play" />
            </span>
            {t.view}
          </a>
        </section>
        <section id="features" className="hb-strip" aria-label={t.features}>
          <div className="hb-wrap">
            {t.featuresList.map(([title, subtitle], i) => (
              <a
                key={i}
                href={i === 3 ? "#download" : "#how"}
                onClick={() => {
                  if (i < 3) setTab(i);
                }}
              >
                <Icon name={featureIcons[i]} />
                <div>
                  <h3>{title}</h3>
                  <span>{subtitle}</span>
                </div>
              </a>
            ))}
          </div>
        </section>
        <Demo t={t} tab={tab} select={setTab} />
        <section className="hb-get" id="download">
          <div className="hb-wrap">
            <div className="hb-get-copy">
              <h2>{t.installTitle}</h2>
              <p>{t.installCopy}</p>
              <Downloads t={t} stats={stats} />
              <small>{t.legacy}</small>
              <a className="hb-listen" href={accountOrigin + "/audio" + (language === "en" ? "?lang=en" : "")}>
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
                  <path d="M3 10v4m4-8v12m5-15v18m5-13v8m4-6v4"/>
                </svg>
                {language === "fr" ? "Écouter les sons du Companion" : "Listen to Companion sounds"}
                <span aria-hidden="true">→</span>
              </a>
            </div>
            <div className="hb-stamp" aria-hidden="true" />
          </div>
        </section>
        {stats && stats.latestVersion !== "—" && (
          <div className="hb-stats hb-wrap">
            <span>
              {t.version} <b>{stats.latestVersion}</b>
              {label && Number.isFinite(label.getTime())
                ? " · " + label.toLocaleDateString(language === "fr" ? "fr-FR" : "en-GB")
                : ""}
            </span>
            {!accountOrigin && Number.isFinite(stats.downloads) && (
              <span>
                <b>{fmt.format(stats.downloads)}</b> {t.total}
              </span>
            )}
            {!accountOrigin && Number.isFinite(stats.onlineUsers) && (
              <span>
                <b>{fmt.format(stats.onlineUsers)}</b> {t.online}
              </span>
            )}
          </div>
        )}
        <section id="faq" className="hb-faq hb-wrap">
          <h2>{t.help}</h2>
          <div>
            {t.answers.map(([q, a], i) => (
              <details key={i}>
                <summary>
                  {q}
                  <Icon name="add" />
                </summary>
                <p>{a}</p>
              </details>
            ))}
          </div>
        </section>
      </main>
      <footer>
        <div className="hb-wrap">
          {brand}
          <span>© {new Date().getFullYear()} Hushback</span>
          <noscript><a href={accountOrigin + "/login"}>{t.login}</a> · <a href={accountOrigin + "/signup"}>{t.join}</a></noscript>
          {member.footer ?? <>
            <a href={accountOrigin + "/login"}>{t.login}</a>
            <a href={accountOrigin + "/signup"}>{t.join}</a>
          </>}
          <a href="#home">{t.more}</a>
        </div>
      </footer>
    </div>
  );
}
