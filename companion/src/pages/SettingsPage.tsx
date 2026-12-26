import {enableKey,prefsKey} from "../overlay/protocol";
import type { SearchTarget } from "../components/SearchDialog";
import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
} from "react";
import type { Session } from "@supabase/supabase-js";
import { supabase } from "../lib/supabase";
import {
  callAlerts,
  callLevel,
  navLevel,
  saveSoundSetting,
  previewSound,
  soundPreferenceKeys,
} from "../lib/audio";
import { audioDevicePreferenceKeys } from "../lib/mediaDevices";
import {
  desktopNotificationPreferenceKeys,
  prepareNativeNotifications,
} from "../lib/nativeNotifications";
import SoundPalette from "../components/SoundPalette";
import AudioDeviceSettings from "../components/AudioDeviceSettings";
import VoiceOverlaySettings from "../components/VoiceOverlaySettings";
import { Icon, type IconName } from "../components/Icon";
import {
  presenceDescription,
  presenceLabel,
  presenceStorageKeys,
  readPresenceCustomStatus,
  readPresenceStatus,
  type OwnPresenceStatus,
} from "../lib/presence";
import { ToolHeader, SearchBox, normalize } from "./PlayerTools";
import "./SettingsPage.css";

type UiScale = "compact" | "normal" | "large" | "xlarge";
type PerfPreset = "eco" | "balanced" | "high" | "ultra" | "custom";
type StartupSection = "home" | "play" | "friends" | "messages";
type NavigationMode = "full" | "compact";
type Accent = "violet" | "cyan" | "magenta" | "emerald";
type Density = "comfortable" | "compact";
type Tab =
  | "overview"
  | "appearance"
  | "performance"
  | "audio"
  | "social"
  | "system";
type PresenceGame = { id: number; name: string };

export type AppearanceSettings = {
  accent: Accent;
  density: Density;
  highContrast: boolean;
  reduceMotion: boolean;
  animatedFrames: boolean;
};

type PerformanceSettings = {
  preset: PerfPreset;
  glow: number;
  blur: number;
  particles: number;
  motion: number;
  reduceWhenInactive: boolean;
};

type Props = {
  quickTarget?:SearchTarget;
  onGuide?: () => void;
  onSupport: () => void;
  onProfile: () => void;
  avatar?: string | null;
  session: Session | null;
  displayName: string;
  uiScale: UiScale;
  performance: PerformanceSettings;
  appearance: AppearanceSettings;
  navigationMode: NavigationMode;
  notificationBadges: boolean;
  onScaleChange: (value: UiScale) => void;
  onPerformanceChange: (value: PerformanceSettings) => void;
  onAppearanceChange: (value: AppearanceSettings) => void;
  onNavigationModeChange: (value: NavigationMode) => void;
  onNotificationBadgesChange: (value: boolean) => void;
  onLogin: () => void;
  onLogout: () => void;
};

const tabs: Array<{ id: Tab; label: string; icon: IconName }> = [
  { id: "overview", label: "Général", icon: "layout-grid" },
  { id: "appearance", label: "Apparence", icon: "palette" },
  { id: "performance", label: "Performances", icon: "gauge" },
  { id: "audio", label: "Audio et alertes", icon: "headphones" },
  { id: "social", label: "Présence et chat", icon: "users" },
  { id: "system", label: "Compte et système", icon: "settings" },
];
const index: [Tab, string, string, string][] = [
  [
    "overview",
    "01",
    "Au démarrage",
    "ouvrir accueil amis jouer conversations lancement page principale",
  ],
  ["overview", "02", "Notifications", "badges compteurs"],
  [
    "appearance",
    "01",
    "Couleur d’accent",
    "thème palette violet magenta rose cyan vert",
  ],
  ["appearance", "02", "Taille de l’interface", "échelle zoom texte grand"],
  [
    "appearance",
    "03",
    "Navigation et accessibilité",
    "menu contraste réduit réduire animations cadres animés effets profil densité compact",
  ],
  [
    "performance",
    "01",
    "Profil de rendu",
    "préréglages économie énergie gpu qualité équilibré éco ultra",
  ],
  [
    "performance",
    "02",
    "Effets visuels",
    "personnalisé arrière plan halo flou mouvements fluidité animations particules intensité luminosité",
  ],
  [
    "audio",
    "05",
    "Identité sonore",
    "sonneries effets audio appels entrants sortants sons prisme aurore classique écouter",
  ],
  [
    "audio",
    "01",
    "Micro et casque",
    "microphone sortie entrée audio test haut parleurs périphériques bruit gain voix écho",
  ],
  [
    "audio",
    "02",
    "Volumes",
    "mixage sons principal sonnerie appels navigation envoyé envoi messages notification",
  ],
  [
    "audio",
    "03",
    "Sons et notifications",
    "windows alertes aperçu badges messages",
  ],
  [
    "audio",
    "04",
    "Overlay et raccourcis du vocal",
    "overlay jeu mute couper touches raccourci",
  ],
  [
    "social",
    "01",
    "Statut et activité",
    "présence social absent invisible en ligne hors ligne confidentialité jeu ne pas déranger personnalisé",
  ],
  ["social", "02", "Messagerie", "touche entrée envoi chat maj"],
  ["system", "01", "Session", "connexion déconnexion email compte identifiant"],
  [
    "system",
    "02",
    "Sauvegarde locale",
    "configuration diagnostic sauvegarde exporter importer transfert fichier",
  ],
  [
    "system",
    "03",
    "Réinitialisation",
    "effacer réinitialiser restaurer défaut",
  ],
];
const colors = {
  violet: "Violet",
  cyan: "Cyan",
  magenta: "Magenta",
  emerald: "Émeraude",
};
const accents = Object.keys(colors) as Accent[];
const presets = ["eco", "balanced", "high", "ultra"] as const;

const performancePresets: Record<
  Exclude<PerfPreset, "custom">,
  PerformanceSettings
> = {
  eco: {
    preset: "eco",
    glow: 20,
    blur: 15,
    particles: 0,
    motion: 20,
    reduceWhenInactive: true,
  },
  balanced: {
    preset: "balanced",
    glow: 50,
    blur: 40,
    particles: 30,
    motion: 55,
    reduceWhenInactive: true,
  },
  high: {
    preset: "high",
    glow: 82,
    blur: 72,
    particles: 68,
    motion: 80,
    reduceWhenInactive: true,
  },
  ultra: {
    preset: "ultra",
    glow: 100,
    blur: 100,
    particles: 100,
    motion: 100,
    reduceWhenInactive: false,
  },
};

const LOCAL_SETTING_KEYS = [
  "gamemate-ui-scale",
  "gamemate-performance-settings",
  "gamemate-appearance-settings",
  "gamemate-startup-section",
  "gamemate-navigation-mode",
  "gamemate-notification-badges-enabled",
  desktopNotificationPreferenceKeys.enabled,
  desktopNotificationPreferenceKeys.messagePreview,
  ...Object.values(soundPreferenceKeys),
  audioDevicePreferenceKeys.input,
  audioDevicePreferenceKeys.output,
  audioDevicePreferenceKeys.echoCancellation,
  audioDevicePreferenceKeys.noiseSuppression,
  audioDevicePreferenceKeys.autoGainControl,
  presenceStorageKeys.status,
  presenceStorageKeys.customStatus,
  presenceStorageKeys.activityGameId,
  presenceStorageKeys.activityText,
  "gamemate-enter-to-send",
  "gamemate-voice-overlay-enabled",
  "gamemate-voice-mute-shortcut",
  "gamemate-voice-deafen-shortcut",
  "gamemate-voice-overlay-shortcut",
];

function readBool(key: string, fallback = true) {
  try {
    const value = localStorage.getItem(key);
    return value === null ? fallback : value !== "false";
  } catch {
    return fallback;
  }
}

function readNumber(key: string, fallback: number) {
  const raw = localStorage.getItem(key);
  if (raw === null) return fallback;
  const value = Number(raw);
  return Number.isFinite(value) ? Math.max(0, Math.min(100, value)) : fallback;
}

function readStartupSection(): StartupSection {
  const value = localStorage.getItem("gamemate-startup-section");
  return value === "play" || value === "friends" || value === "messages"
    ? value
    : "home";
}

export default function SettingsPage({
  quickTarget,
  session,
  displayName,
  avatar,
  onGuide,
  onSupport,
  onProfile,
  uiScale,
  performance,
  appearance,
  navigationMode,
  notificationBadges,
  onScaleChange,
  onPerformanceChange,
  onAppearanceChange,
  onNavigationModeChange,
  onNotificationBadgesChange,
  onLogin,
  onLogout,
}: Props) {
  const [query, setQuery] = useState("");
  const reset = useRef<HTMLDialogElement>(null);
  const root = useRef<HTMLDivElement>(null);
  const matches = index.filter(([key, , label, words]) => {
    const candidates = normalize(
      [label, words, tabs.find((t) => t.id === key)?.label].join(" "),
    );
    return normalize(query)
      .split(" ")
      .every((part) => candidates.includes(part));
  });
  function jump(key: Tab, panel?: string) {
    setTab(key);
    setQuery("");
    setNotice("");
    window.requestAnimationFrame(() => {
      const section = root.current?.querySelector<HTMLElement>(
        panel ? "#pref-" + panel : ".pref-content",
      );
      if (section) {
        section.focus({ preventScroll: true });
        const holder = root.current?.closest(".gm-content");
        if (!panel && holder && holder.scrollHeight > holder.clientHeight)
          holder.scrollTop = 0;
        else if (panel || section.getBoundingClientRect().top < 0)
          section.scrollIntoView?.({ block: "start" });
      }
    });
  }
  const [tab, setTab] = useState<Tab>("overview");
  useEffect(() => {
    if (quickTarget) jump(quickTarget.setting ?? "overview");
  }, [quickTarget]);
  const [startupSection, setStartupSection] =
    useState<StartupSection>(readStartupSection);
  const [presence, setPresence] =
    useState<OwnPresenceStatus>(readPresenceStatus);
  useEffect(() => {
    const syncStatus = () => setPresence(readPresenceStatus());
    window.addEventListener("gamemate-presence-status-changed", syncStatus);
    return () => window.removeEventListener("gamemate-presence-status-changed", syncStatus);
  }, []);

  const [customStatus, setCustomStatus] = useState(readPresenceCustomStatus);
  const [activityGameId, setActivityGameId] = useState(
    () => localStorage.getItem(presenceStorageKeys.activityGameId) ?? "",
  );
  const [activityText, setActivityText] = useState(
    () => localStorage.getItem(presenceStorageKeys.activityText) ?? "",
  );
  const [presenceGames, setPresenceGames] = useState<PresenceGame[]>([]);
  const [savingPresence, setSavingPresence] = useState(false);
  const [soundEnabled, setSoundEnabled] = useState(() =>
    readBool(soundPreferenceKeys.all),
  );
  const [notificationSound, setNotificationSound] = useState(() =>
    readBool(soundPreferenceKeys.receive),
  );
  const [callsEnabled, setCallsEnabled] = useState(callAlerts);
  const [callVolume, setCallVolume] = useState(() =>
    Math.round(callLevel() * 100),
  );
  const [navVolume, setNavVolume] = useState(() =>
    Math.round(navLevel() * 100),
  );
  const [desktopNotifications, setDesktopNotifications] = useState(() =>
    readBool(desktopNotificationPreferenceKeys.enabled),
  );
  const [desktopMessagePreview, setDesktopMessagePreview] = useState(() =>
    readBool(desktopNotificationPreferenceKeys.messagePreview, false),
  );
  const [messageSendSound, setMessageSendSound] = useState(() =>
    readBool(soundPreferenceKeys.send),
  );
  const [masterVolume, setMasterVolume] = useState(() =>
    readNumber(soundPreferenceKeys.masterVolume, 80),
  );
  const [notificationVolume, setNotificationVolume] = useState(() =>
    readNumber(soundPreferenceKeys.receiveVolume, 70),
  );
  const [sendVolume, setSendVolume] = useState(() =>
    readNumber(soundPreferenceKeys.sendVolume, 60),
  );
  const [enterToSend, setEnterToSend] = useState(() =>
    readBool("gamemate-enter-to-send"),
  );
  const [notice, setNotice] = useState("");
  const importInput = useRef<HTMLInputElement>(null);

  const accountEmail = session?.user?.email ?? null;
  const activePreset = useMemo(() => performance.preset, [performance.preset]);

  useEffect(() => {
    let active = true;

    async function loadPresenceSettings() {
      const statusAtLoad = readPresenceStatus();
      const [gamesResult, presenceResult] = await Promise.all([
        supabase
          .from("games")
          .select("id, name")
          .eq("is_active", true)
          .order("name"),
        session
          ? supabase.rpc("get_my_presence_v15")
          : Promise.resolve({ data: null, error: null }),
      ]);

      if (!active) return;
      if (!gamesResult.error)
        setPresenceGames((gamesResult.data ?? []) as PresenceGame[]);
      if (!session) return;

      const { data, error } = presenceResult;
      if (!active || error || !data) return;
      const row = data as {
        status?: string;
        custom_status?: string | null;
        activity_game_id?: number | null;
        activity_text?: string | null;
      };
      const nextStatus: OwnPresenceStatus =
        row.status === "away" ||
        row.status === "dnd" ||
        row.status === "invisible"
          ? row.status
          : "online";
      setPresence(readPresenceStatus() !== statusAtLoad ? readPresenceStatus() : nextStatus);
      setCustomStatus(row.custom_status ?? "");
      setActivityGameId(
        row.activity_game_id != null ? String(row.activity_game_id) : "",
      );
      setActivityText(row.activity_text ?? "");
    }

    void loadPresenceSettings();
    return () => {
      active = false;
    };
  }, [session]);

  function announce(message: string) {
    setNotice(message);
    window.setTimeout(
      () => setNotice((current) => (current === message ? "" : current)),
      3600,
    );
  }

  function saveStartup(value: StartupSection) {
    setStartupSection(value);
    localStorage.setItem("gamemate-startup-section", value);
    announce("Page de démarrage enregistrée.");
  }

  function setSound(
    key: string,
    value: boolean,
    setter: (value: boolean) => void,
  ) {
    setter(value);
    saveSoundSetting(key, value);
  }

  function setVolume(
    key: string,
    value: number,
    setter: (value: number) => void,
  ) {
    setter(value);
    saveSoundSetting(key, value);
  }

  async function changePresence(value: OwnPresenceStatus) {
    setPresence(value);
    localStorage.setItem(presenceStorageKeys.status, value);
    window.dispatchEvent(new Event("gamemate-presence-status-changed"));

    if (session) {
      const { error } = await supabase.rpc("update_my_presence_v15", {
        p_status: value,
        p_custom_status: customStatus.trim() || null,
        p_activity_game_id: activityGameId ? Number(activityGameId) : null,
        p_activity_text: activityText.trim() || null,
      });
      if (error) {
        console.error("set_my_presence:", error);
        announce(
          "La présence locale est enregistrée, mais la synchronisation a échoué.",
        );
        return;
      }
    }
    announce(
      session
        ? "Statut de présence synchronisé."
        : "Statut enregistré sur ce PC.",
    );
  }

  async function savePresenceProfile() {
    setSavingPresence(true);
    localStorage.setItem(presenceStorageKeys.status, presence);
    localStorage.setItem(presenceStorageKeys.customStatus, customStatus.trim());
    localStorage.setItem(presenceStorageKeys.activityGameId, activityGameId);
    localStorage.setItem(presenceStorageKeys.activityText, activityText.trim());

    if (session) {
      const { error } = await supabase.rpc("update_my_presence_v15", {
        p_status: presence,
        p_custom_status: customStatus.trim() || null,
        p_activity_game_id: activityGameId ? Number(activityGameId) : null,
        p_activity_text: activityText.trim() || null,
      });
      if (error) {
        console.error("update_my_presence_v15:", error);
        announce("Impossible de synchroniser ton activité.");
        setSavingPresence(false);
        return;
      }
    }

    window.dispatchEvent(new Event("gamemate-presence-status-changed"));
    announce(
      session
        ? "Présence et activité synchronisées."
        : "Présence enregistrée sur cet appareil.",
    );
    setSavingPresence(false);
  }

  function exportConfiguration() {
    const settings = Object.fromEntries(
      LOCAL_SETTING_KEYS.map((key) => [key, localStorage.getItem(key)]),
    );
    const blob = new Blob(
      [
        JSON.stringify(
          { version: 15, exportedAt: new Date().toISOString(), settings },
          null,
          2,
        ),
      ],
      { type: "application/json" },
    );
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = "hushback-companion-settings.json";
    anchor.click();
    URL.revokeObjectURL(url);
    announce("Configuration exportée.");
  }

  async function importConfiguration(file: File | undefined) {
    if (!file) return;
    try {
      const payload = JSON.parse(await file.text()) as {
        settings?: Record<string, unknown>;
      };
      if (!payload.settings || typeof payload.settings !== "object")
        throw new Error("Format invalide");
      for (const key of LOCAL_SETTING_KEYS) {
        const value = payload.settings[key];
        if (typeof value === "string") localStorage.setItem(key, value);
      }
      window.location.reload();
    } catch {
      announce("Ce fichier de configuration n’est pas valide.");
    }
  }

  async function copyDiagnostics() {
    const details = [
      "HUSHBACK Companion",
      `Compte: ${session ? "connecté" : "déconnecté"}`,
      `Interface: ${uiScale} / ${navigationMode}`,
      `Accent: ${appearance.accent}`,
      `Performance: ${performance.preset}`,
      `Plateforme: ${navigator.platform}`,
      `Agent: ${navigator.userAgent}`,
    ].join("\n");
    try {
      await navigator.clipboard.writeText(details);
      announce("Diagnostic copié dans le presse-papiers.");
    } catch {
      announce("Impossible d’accéder au presse-papiers.");
    }
  }

  function resetCompanionSettings() {
    if(session){localStorage.removeItem(enableKey(session.user.id));localStorage.removeItem(prefsKey(session.user.id));}
    LOCAL_SETTING_KEYS.forEach((key) => localStorage.removeItem(key));
    window.location.reload();
  }

  const connectedLabel = session ? "Connecté" : "Mode invité";
  const setMaster = (value: number) =>
    setVolume(soundPreferenceKeys.masterVolume, value, setMasterVolume);
  const changeColor = (accent: Accent) =>
    onAppearanceChange({ ...appearance, accent });

  return (
    <div ref={root} className="hx pref">
      <ToolHeader />
      <div className="pref-layout">
        <aside className="hx-pane pref-sidebar">
          <SearchBox
            label="Chercher un réglage"
            value={query}
            onChange={setQuery}
            choose={() => {
              if (matches.length) jump(matches[0][0], matches[0][1]);
            }}
          />
          <nav aria-label="Rubriques des paramètres">
            {query.trim() ? (
              <>
                <p role="status">
                  {matches.length} résultat{matches.length > 1 ? "s" : ""}
                </p>
                {matches.map(([key, no, label]) => (
                  <button
                    type="button"
                    className="pref-result"
                    key={key + no}
                    onClick={() => jump(key, no)}
                  >
                    <span>
                      <small>{tabs.find((t) => t.id === key)?.label}</small>
                      {label}
                    </span>
                    <Icon name="arrow-right" size={15} />
                  </button>
                ))}
                {!matches.length && (
                  <button type="button" onClick={() => setQuery("")}>
                    Afficher les rubriques
                  </button>
                )}
              </>
            ) : (
              tabs.map((item) => (
                <button
                  type="button"
                  key={item.id}
                  aria-current={tab === item.id ? "page" : undefined}
                  onClick={() => jump(item.id)}
                >
                  <Icon name={item.icon} size={19} />
                  {item.label}
                  <Icon name="chevron-right" size={15} />
                </button>
              ))
            )}
          </nav>
          <div className="pref-help">
            {session && onGuide && <button type="button" aria-label="Guide de bienvenue" title="Guide de bienvenue" onClick={onGuide}>
              <Icon name="zap" size={18} />
              Guide de bienvenue
              <Icon name="arrow-right" size={16} />
            </button>}
            <button
              aria-label="Centre d’aide"
              title="Centre d’aide"
              type="button"
              onClick={onSupport}
            >
              <Icon name="life-buoy" size={18} />
              Centre d’aide
              <Icon name="arrow-right" size={16} />
            </button>
          </div>
        </aside>
        <div
          className="pref-content"
          tabIndex={-1}
          aria-label={tabs.find((t) => t.id === tab)?.label}
        >
          {notice && (
            <div
              className="hx-flash"
              role={
                /impossible|échoué|pas valide|erreur/i.test(notice)
                  ? "alert"
                  : "status"
              }
            >
              <Icon name="info" size={17} />
              {notice}
              <button
                type="button"
                aria-label="Fermer"
                onClick={() => setNotice("")}
              >
                <Icon name="close" size={16} />
              </button>
            </div>
          )}
          {tab === "overview" && (
            <>
              <section className="hx-pane pref-quick">
                <div className="hx-flex">
                  <h2>Réglages rapides</h2>
                  <span className="pref-local">
                    <Icon name="check" size={14} />
                    Enregistrement automatique
                  </span>
                </div>
                <div className="pref-shortcuts">
                  <article>
                    <button
                      type="button"
                      className="pref-open"
                      onClick={() => jump("appearance")}
                    >
                      <Icon name="palette" size={18} />
                      Couleur d’accent
                      <Icon name="chevron-right" size={16} />
                    </button>
                    <div className="pref-swatches">
                      {accents.map((c) => (
                        <button
                          key={c}
                          type="button"
                          title={colors[c]}
                          aria-label={colors[c]}
                          aria-pressed={appearance.accent === c}
                          className={c}
                          onClick={() => changeColor(c)}
                        >
                          {appearance.accent === c && (
                            <Icon name="check" size={15} />
                          )}
                        </button>
                      ))}
                      <span>{colors[appearance.accent]}</span>
                    </div>
                  </article>
                  <article>
                    <button
                      type="button"
                      className="pref-open"
                      onClick={() => jump("audio", "02")}
                    >
                      <Icon name="volume-2" size={18} />
                      Volume principal
                      <Icon name="chevron-right" size={16} />
                    </button>
                    <div className="pref-sound">
                      <button
                        aria-label={
                          soundEnabled ? "Couper le son" : "Activer le son"
                        }
                        type="button"
                        onClick={() =>
                          setSound(
                            soundPreferenceKeys.all,
                            !soundEnabled,
                            setSoundEnabled,
                          )
                        }
                      >
                        <Icon
                          name={soundEnabled ? "volume-2" : "volume-x"}
                          size={17}
                        />
                      </button>
                      <Slider
                        title="Volume principal"
                        value={masterVolume}
                        disabled={!soundEnabled}
                        onChange={setMaster}
                      />
                      <b>{soundEnabled ? masterVolume + " %" : "Muet"}</b>
                    </div>
                  </article>
                  <article>
                    <button
                      type="button"
                      className="pref-open"
                      onClick={() => jump("performance")}
                    >
                      <Icon name="gauge" size={18} />
                      Performances
                      <Icon name="chevron-right" size={16} />
                    </button>
                    <select
                      aria-label="Profil de rendu"
                      value={performance.preset}
                      onChange={(e) =>
                        onPerformanceChange(
                          performancePresets[
                            e.target.value as keyof typeof performancePresets
                          ],
                        )
                      }
                    >
                      {activePreset === "custom" && (
                        <option disabled value="custom">
                          Personnalisé
                        </option>
                      )}
                      {presets.map((k) => (
                        <option key={k} value={k}>
                          {presetLabel(k)}
                        </option>
                      ))}
                    </select>
                  </article>
                  <article>
                    <button
                      type="button"
                      className="pref-open"
                      onClick={() => jump("social")}
                    >
                      <Icon name="users" size={18} />
                      Mon statut
                      <Icon name="chevron-right" size={16} />
                    </button>
                    <div className="pref-status">
                      <i className={presence} />
                      <select
                        aria-label="Mon statut"
                        value={presence}
                        onChange={(e) =>
                          void changePresence(
                            e.target.value as OwnPresenceStatus,
                          )
                        }
                      >
                        {(["online", "away", "dnd", "invisible"] as const).map(
                          (v) => (
                            <option key={v} value={v}>
                              {presenceLabel(v)}
                            </option>
                          ),
                        )}
                      </select>
                    </div>
                  </article>
                </div>
              </section>
              <SettingsPanel
                index="01"
                kicker="DÉMARRAGE"
                title="Au démarrage"
                description="Quelle page veux-tu ouvrir en lançant HUSHBACK ?"
              >
                <ChoiceGrid>
                  <Choice
                    active={startupSection === "home"}
                    icon="home"
                    title="Accueil"
                    subtitle="Vue d’ensemble"
                    onClick={() => saveStartup("home")}
                  />
                  <Choice
                    active={startupSection === "play"}
                    icon="play"
                    title="Jouer"
                    subtitle="Lancer une session"
                    onClick={() => saveStartup("play")}
                  />
                  <Choice
                    active={startupSection === "friends"}
                    icon="users"
                    title="Amis"
                    subtitle="Activité sociale"
                    onClick={() => saveStartup("friends")}
                  />
                  <Choice
                    active={startupSection === "messages"}
                    icon="message-circle"
                    title="Messages"
                    subtitle="Conversations"
                    onClick={() => saveStartup("messages")}
                  />
                </ChoiceGrid>
              </SettingsPanel>
              <SettingsPanel
                index="02"
                kicker="SIGNAL"
                title="Notifications"
                description="Choisis ce qui apparaît dans le menu."
              >
                <Toggle
                  title="Badges de notifications"
                  description="Affiche les demandes, messages et alertes non lus."
                  checked={notificationBadges}
                  onChange={onNotificationBadgesChange}
                />
              </SettingsPanel>
            </>
          )}

          {tab === "appearance" && (
            <>
              <SettingsPanel
                index="01"
                kicker="SIGNATURE"
                title="Couleur d’accent"
                description="L’accent s’applique à la navigation, aux actions et aux états actifs."
              >
                <div className="pref-accent-grid">
                  {accents.map((accent) => (
                    <button
                      key={accent}
                      type="button"
                      aria-pressed={appearance.accent === accent}
                      className={`pref-accent ${accent} ${appearance.accent === accent ? "active" : ""}`}
                      onClick={() =>
                        onAppearanceChange({ ...appearance, accent })
                      }
                    >
                      <i />
                      <span>
                        <strong>{colors[accent]}</strong>
                      </span>
                      <b>
                        <Icon name="check" size={15} />
                      </b>
                    </button>
                  ))}
                </div>
              </SettingsPanel>
              <SettingsPanel
                index="02"
                kicker="ÉCHELLE"
                title="Taille de l’interface"
                description="Ajuste la densité d’information à ton écran."
              >
                <ChoiceGrid>
                  {(["compact", "normal", "large", "xlarge"] as UiScale[]).map(
                    (scale) => (
                      <Choice
                        key={scale}
                        active={uiScale === scale}
                        title={scaleLabel(scale)}
                        subtitle={scalePercent(scale)}
                        onClick={() => onScaleChange(scale)}
                      />
                    ),
                  )}
                </ChoiceGrid>
              </SettingsPanel>
              <SettingsPanel
                index="03"
                kicker="ERGONOMIE"
                title="Navigation et accessibilité"
                description="Adapte le menu et les effets à ton confort."
              >
                <ChoiceGrid>
                  <Choice
                    active={navigationMode === "full"}
                    title="Navigation complète"
                    subtitle="Icônes et libellés"
                    onClick={() => onNavigationModeChange("full")}
                  />
                  <Choice
                    active={navigationMode === "compact"}
                    title="Navigation compacte"
                    subtitle="Icônes uniquement"
                    onClick={() => onNavigationModeChange("compact")}
                  />
                  <Choice
                    active={appearance.density === "comfortable"}
                    title="Densité confort"
                    subtitle="Plus d’espace"
                    onClick={() =>
                      onAppearanceChange({
                        ...appearance,
                        density: "comfortable",
                      })
                    }
                  />
                  <Choice
                    active={appearance.density === "compact"}
                    title="Densité pro"
                    subtitle="Plus d’informations"
                    onClick={() =>
                      onAppearanceChange({ ...appearance, density: "compact" })
                    }
                  />
                </ChoiceGrid>
                <Toggle
                  title="Contraste renforcé"
                  description="Accentue les textes, bordures et séparations."
                  checked={appearance.highContrast}
                  onChange={(highContrast) =>
                    onAppearanceChange({ ...appearance, highContrast })
                  }
                />
                <Toggle
                  title="Cadres animés"
                  description="Anime les contours d’avatar sur cet appareil. La réduction des animations reste prioritaire."
                  checked={appearance.animatedFrames}
                  onChange={(animatedFrames) =>
                    onAppearanceChange({ ...appearance, animatedFrames })
                  }
                />
                <Toggle
                  title="Réduire les animations"
                  description="Désactive les mouvements décoratifs et transitions longues."
                  checked={appearance.reduceMotion}
                  onChange={(reduceMotion) =>
                    onAppearanceChange({ ...appearance, reduceMotion })
                  }
                />
              </SettingsPanel>
            </>
          )}

          {tab === "performance" && (
            <>
              <SettingsPanel
                index="01"
                kicker="PRÉRÉGLAGES"
                title="Profil de rendu"
                description="Chaque profil agit sur les effets du Companion."
              >
                <ChoiceGrid>
                  {(["eco", "balanced", "high", "ultra"] as const).map(
                    (preset) => (
                      <Choice
                        key={preset}
                        active={activePreset === preset}
                        icon={
                          preset === "eco"
                            ? "gauge"
                            : preset === "ultra"
                              ? "sparkles"
                              : "zap"
                        }
                        title={presetLabel(preset)}
                        subtitle={presetDescription(preset)}
                        onClick={() =>
                          onPerformanceChange(performancePresets[preset])
                        }
                      />
                    ),
                  )}
                </ChoiceGrid>
              </SettingsPanel>
              <SettingsPanel
                index="02"
                kicker="MOTEUR VISUEL"
                title="Effets visuels"
                description="Un ajustement manuel active automatiquement le profil personnalisé."
              >
                <Range
                  title="Intensité lumineuse"
                  description="Halo sur les actions et cartes"
                  value={performance.glow}
                  onChange={(glow) =>
                    onPerformanceChange({
                      ...performance,
                      preset: "custom",
                      glow,
                    })
                  }
                />
                <Range
                  title="Flou de l’interface"
                  description="Flou des surfaces translucides"
                  value={performance.blur}
                  onChange={(blur) =>
                    onPerformanceChange({
                      ...performance,
                      preset: "custom",
                      blur,
                    })
                  }
                />
                <Range
                  title="Particules ambiantes"
                  description="Densité du décor animé"
                  value={performance.particles}
                  onChange={(particles) =>
                    onPerformanceChange({
                      ...performance,
                      preset: "custom",
                      particles,
                    })
                  }
                />
                <Range
                  title="Fluidité des animations"
                  description="Amplitude et vitesse des mouvements"
                  value={performance.motion}
                  onChange={(motion) =>
                    onPerformanceChange({
                      ...performance,
                      preset: "custom",
                      motion,
                    })
                  }
                />
                <Toggle
                  title="Économie en arrière-plan"
                  description="Réduit automatiquement les effets quand HUSHBACK n’est pas actif."
                  checked={performance.reduceWhenInactive}
                  onChange={(reduceWhenInactive) =>
                    onPerformanceChange({
                      ...performance,
                      preset: "custom",
                      reduceWhenInactive,
                    })
                  }
                />
              </SettingsPanel>
            </>
          )}

          {tab === "audio" && (
            <>
              <SettingsPanel
                index="05"
                kicker="SONNERIES"
                title="Identité sonore"
                description="Écoute les sons avant de choisir. Tes préférences restent sur ce PC."
              >
                <SoundPalette onNotice={announce} />
              </SettingsPanel>
              <SettingsPanel
                index="01"
                kicker="PÉRIPHÉRIQUES"
                title="Micro et casque"
                description="Choisis tes périphériques Windows et vérifie leur fonctionnement en direct."
              >
                <AudioDeviceSettings onNotice={announce} />
              </SettingsPanel>
              <SettingsPanel
                index="02"
                kicker="MIXAGE"
                title="Volumes"
                description="Règle les sons du Companion sans modifier le volume des voix."
              >
                <Range
                  title="Volume principal"
                  description="Niveau global de tous les sons"
                  value={masterVolume}
                  disabled={!soundEnabled}
                  onChange={(value) =>
                    setVolume(
                      soundPreferenceKeys.masterVolume,
                      value,
                      setMasterVolume,
                    )
                  }
                />
                <Range
                  title="Appels"
                  description="Sonnerie et tonalités d’attente"
                  value={callVolume}
                  disabled={!soundEnabled || !callsEnabled}
                  onChange={(value) =>
                    setVolume(
                      soundPreferenceKeys.callVolume,
                      value,
                      setCallVolume,
                    )
                  }
                />
                <Range
                  title="Navigation"
                  description="Passage d’une rubrique à l’autre"
                  value={navVolume}
                  disabled={!soundEnabled}
                  onChange={(value) =>
                    setVolume(
                      soundPreferenceKeys.navVolume,
                      value,
                      setNavVolume,
                    )
                  }
                />
                <Range
                  title="Notifications"
                  description="Alertes reçues et événements sociaux"
                  value={notificationVolume}
                  disabled={!soundEnabled || !notificationSound}
                  onChange={(value) =>
                    setVolume(
                      soundPreferenceKeys.receiveVolume,
                      value,
                      setNotificationVolume,
                    )
                  }
                />
                <Range
                  title="Envois et messages vocaux"
                  description="Envoi, début et fin d’enregistrement"
                  value={sendVolume}
                  disabled={!soundEnabled || !messageSendSound}
                  onChange={(value) =>
                    setVolume(
                      soundPreferenceKeys.sendVolume,
                      value,
                      setSendVolume,
                    )
                  }
                />
              </SettingsPanel>
              <SettingsPanel
                index="03"
                kicker="ROUTAGE"
                title="Sons et notifications"
                description="Choisis les alertes que tu veux recevoir."
              >
                <Toggle
                  title="Audio du Companion"
                  description="Interrupteur principal de tous les sons."
                  checked={soundEnabled}
                  onChange={(value) =>
                    setSound(soundPreferenceKeys.all, value, setSoundEnabled)
                  }
                />
                <Toggle
                  title="Sons des appels"
                  description="Sonnerie des appels entrants et tonalités d’attente. Le mode Ne pas déranger coupe la sonnerie."
                  checked={callsEnabled}
                  disabled={!soundEnabled}
                  onChange={(value) =>
                    setSound(soundPreferenceKeys.calls, value, setCallsEnabled)
                  }
                />
                <Toggle
                  title="Son de notification"
                  description="Joué à la réception d’une notification, sauf en mode Ne pas déranger."
                  checked={notificationSound}
                  disabled={!soundEnabled}
                  actionLabel="Tester"
                  onAction={() => {
                    previewSound("notice", (msg) => {
                      if (msg) announce(msg);
                    });
                  }}
                  onChange={(value) =>
                    setSound(
                      soundPreferenceKeys.receive,
                      value,
                      setNotificationSound,
                    )
                  }
                />
                <Toggle
                  title="Notifications Windows"
                  description="Affiche les messages et invitations quand HUSHBACK n’est pas au premier plan, sauf en mode Ne pas déranger."
                  checked={desktopNotifications}
                  onChange={(value) => {
                    setSound(
                      desktopNotificationPreferenceKeys.enabled,
                      value,
                      setDesktopNotifications,
                    );
                    if (value) void prepareNativeNotifications();
                  }}
                />
                <Toggle
                  title="Aperçu des messages"
                  description="Affiche le texte des messages dans les notifications Windows."
                  checked={desktopMessagePreview}
                  disabled={!desktopNotifications}
                  onChange={(value) =>
                    setSound(
                      desktopNotificationPreferenceKeys.messagePreview,
                      value,
                      setDesktopMessagePreview,
                    )
                  }
                />
                <Toggle
                  title="Envois et messages vocaux"
                  description="Confirme l’envoi d’un message et indique le début et la fin d’un vocal."
                  checked={messageSendSound}
                  disabled={!soundEnabled}
                  actionLabel="Tester"
                  onAction={() => {
                    previewSound("send", (msg) => {
                      if (msg) announce(msg);
                    });
                  }}
                  onChange={(value) =>
                    setSound(
                      soundPreferenceKeys.send,
                      value,
                      setMessageSendSound,
                    )
                  }
                />
                <Toggle
                  title="Badges visuels"
                  description="Complète les sons avec les compteurs dans l’interface."
                  checked={notificationBadges}
                  onChange={onNotificationBadgesChange}
                />
              </SettingsPanel>
              <SettingsPanel
                index="04"
                kicker="EN JEU"
                title="Overlay et raccourcis du vocal"
                description="Garde ton équipe visible et pilote ton micro sans quitter le jeu."
              >
                <VoiceOverlaySettings key={session?.user.id} user={session?.user.id} onNotice={announce} />
              </SettingsPanel>
            </>
          )}

          {tab === "social" && (
            <>
              <SettingsPanel
                index="01"
                kicker="PRÉSENCE"
                title="Statut et activité"
                description="Ton statut se synchronise sur tes appareils quand tu es connecté."
              >
                <div className="pref-presence-grid">
                  {(
                    [
                      "online",
                      "away",
                      "dnd",
                      "invisible",
                    ] as OwnPresenceStatus[]
                  ).map((status) => (
                    <button
                      key={status}
                      type="button"
                      aria-pressed={presence === status}
                      className={presence === status ? "active" : ""}
                      onClick={() => void changePresence(status)}
                    >
                      <i className={status} />
                      <span>
                        <strong>{presenceLabel(status)}</strong>
                        <small>{presenceDescription(status)}</small>
                      </span>
                      <b>
                        <Icon name="check" size={15} />
                      </b>
                    </button>
                  ))}
                </div>
                <div className="pref-presence-profile">
                  <label>
                    <span>Statut personnalisé</span>
                    <input
                      value={customStatus}
                      maxLength={80}
                      placeholder="Ex. Disponible pour du classé"
                      onChange={(event) => setCustomStatus(event.target.value)}
                    />
                    <small>{customStatus.length}/80</small>
                  </label>
                  <label>
                    <span>Jeu actuel</span>
                    <select
                      value={activityGameId}
                      onChange={(event) =>
                        setActivityGameId(event.target.value)
                      }
                    >
                      <option value="">Aucun jeu affiché</option>
                      {presenceGames.map((game) => (
                        <option key={game.id} value={game.id}>
                          {game.name}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label>
                    <span>Activité</span>
                    <input
                      value={activityText}
                      maxLength={80}
                      placeholder="Ex. Recherche 2 joueurs"
                      onChange={(event) => setActivityText(event.target.value)}
                    />
                    <small>{activityText.length}/80</small>
                  </label>
                  <button
                    type="button"
                    className="hx-cta"
                    disabled={savingPresence}
                    onClick={() => void savePresenceProfile()}
                  >
                    {savingPresence
                      ? "Synchronisation…"
                      : "Enregistrer ma présence"}
                  </button>
                </div>
              </SettingsPanel>
              <SettingsPanel
                index="02"
                kicker="MESSAGERIE"
                title="Messagerie"
                description="Personnalise la saisie sans changer tes conversations."
              >
                <Toggle
                  title="Entrée pour envoyer"
                  description="Entrée envoie. Maj + Entrée ajoute une nouvelle ligne."
                  checked={enterToSend}
                  onChange={(value) => {
                    setEnterToSend(value);
                    localStorage.setItem(
                      "gamemate-enter-to-send",
                      String(value),
                    );
                  }}
                />
              </SettingsPanel>
            </>
          )}

          {tab === "system" && (
            <>
              <SettingsPanel
                index="01"
                kicker="COMPTE"
                title="Ma session"
                description={connectedLabel}
              >
                <div className="pref-account-card">
                  <div className="pref-account-avatar">
                    {session && avatar ? (
                      <img src={avatar} alt="" />
                    ) : (
                      displayName.slice(0, 1).toUpperCase()
                    )}
                  </div>
                  <div>
                    <strong>{session ? displayName : "Invité"}</strong>
                    <small>
                      {accountEmail ??
                        "Tes réglages restent disponibles sur ce PC."}
                    </small>
                    {session && (
                      <details>
                        <summary>Identifiant du compte</summary>
                        {session.user.id}
                      </details>
                    )}
                  </div>
                  {session && (
                    <button
                      type="button"
                      className="hx-btn"
                      onClick={onProfile}
                    >
                      Mon profil
                    </button>
                  )}
                  <button
                    type="button"
                    className={session ? "hx-warn" : "hx-cta"}
                    onClick={session ? onLogout : onLogin}
                  >
                    {session ? "Se déconnecter" : "Se connecter"}
                  </button>
                </div>
              </SettingsPanel>
              <SettingsPanel
                index="02"
                kicker="CONFIGURATION"
                title="Sauvegarde locale"
                description="Transfère tes préférences sur un autre poste sans exporter tes données de compte."
              >
                <div className="pref-action-grid">
                  <button type="button" onClick={exportConfiguration}>
                    <span>
                      <Icon name="download" />
                    </span>
                    <strong>Exporter</strong>
                    <small>Télécharger un fichier JSON</small>
                  </button>
                  <button
                    type="button"
                    onClick={() => importInput.current?.click()}
                  >
                    <span>
                      <Icon name="upload" />
                    </span>
                    <strong>Importer</strong>
                    <small>Restaurer une configuration</small>
                  </button>
                  <button type="button" onClick={() => void copyDiagnostics()}>
                    <span>
                      <Icon name="terminal" />
                    </span>
                    <strong>Diagnostic</strong>
                    <small>Copier les informations système</small>
                  </button>
                </div>
                <input
                  ref={importInput}
                  className="pref-file-input"
                  type="file"
                  accept="application/json,.json"
                  onChange={(event) =>
                    void importConfiguration(event.target.files?.[0])
                  }
                />
              </SettingsPanel>
              <SettingsPanel
                index="03"
                kicker="ZONE SENSIBLE"
                title="Réinitialiser le Companion"
                description="Tes préférences sur ce PC reviendront aux valeurs par défaut. Ton compte et tes conversations seront conservés."
              >
                <button
                  type="button"
                  className="hx-warn"
                  onClick={() => reset.current?.showModal()}
                >
                  Réinitialiser les réglages…
                </button>
                <dialog ref={reset} aria-labelledby="pref-confirm">
                  <h2 id="pref-confirm">Réinitialiser les réglages ?</h2>
                  <p>
                    Les préférences locales de cet appareil seront effacées et
                    HUSHBACK va redémarrer. Ton profil et tes messages resteront
                    intacts.
                  </p>
                  <div className="hx-dialog-actions">
                    <button
                      type="button"
                      className="hx-btn"
                      onClick={() => reset.current?.close()}
                    >
                      Annuler
                    </button>
                    <button
                      type="button"
                      className="hx-warn"
                      onClick={resetCompanionSettings}
                    >
                      Confirmer la réinitialisation
                    </button>
                  </div>
                </dialog>
              </SettingsPanel>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

function SettingsPanel({
  index,
  kicker,
  title,
  description,
  children,
}: {
  index: string;
  kicker: string;
  title: string;
  description: string;
  children: ReactNode;
}) {
  const icons: Record<string, IconName> = {
    DÉMARRAGE: "play",
    SIGNAL: "bell",
    SIGNATURE: "palette",
    ÉCHELLE: "maximize",
    ERGONOMIE: "eye",
    PRÉRÉGLAGES: "gauge",
    "MOTEUR VISUEL": "sparkles",
    PÉRIPHÉRIQUES: "headphones",
    SONNERIES: "music",
    MIXAGE: "volume-2",
    ROUTAGE: "bell",
    "EN JEU": "gamepad",
    PRÉSENCE: "users",
    MESSAGERIE: "message-circle",
    COMPTE: "user",
    CONFIGURATION: "download",
    "ZONE SENSIBLE": "alert-circle",
  };
  return (
    <section id={"pref-" + index} tabIndex={-1} className="hx-pane pref-panel">
      <header>
        <span className="hx-icon">
          <Icon name={icons[kicker] || "settings"} />
        </span>
        <div>
          <h2>{title}</h2>
          <p>{description}</p>
        </div>
      </header>
      <div className="pref-panel-body">{children}</div>
    </section>
  );
}

function ChoiceGrid({ children }: { children: ReactNode }) {
  return <div className="pref-choice-grid">{children}</div>;
}

function Choice({
  active,
  icon,
  title,
  subtitle,
  onClick,
}: {
  active: boolean;
  icon?: IconName;
  title: string;
  subtitle: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      aria-pressed={active}
      className={`pref-choice ${active ? "active" : ""}`}
      onClick={onClick}
    >
      {icon && (
        <span>
          <Icon name={icon} />
        </span>
      )}
      <div>
        <strong>{title}</strong>
        <small>{subtitle}</small>
      </div>
      <b>
        <Icon name="check" size={15} />
      </b>
    </button>
  );
}

function Toggle({
  title,
  description,
  checked,
  disabled = false,
  actionLabel,
  onAction,
  onChange,
}: {
  title: string;
  description: string;
  checked: boolean;
  disabled?: boolean;
  actionLabel?: string;
  onAction?: () => void;
  onChange: (value: boolean) => void;
}) {
  return (
    <div className={`pref-toggle ${disabled ? "disabled" : ""}`}>
      <div>
        <strong>{title}</strong>
        <small>{description}</small>
      </div>
      <div className="pref-toggle-actions">
        {actionLabel && onAction && (
          <button type="button" onClick={onAction} disabled={disabled}>
            {actionLabel}
          </button>
        )}
        <button
          type="button"
          className={`pref-switch ${checked ? "on" : ""}`}
          role="switch"
          aria-label={title}
          aria-checked={checked}
          disabled={disabled}
          onClick={() => onChange(!checked)}
        >
          <i />
        </button>
      </div>
    </div>
  );
}

function Range({
  title,
  description,
  value,
  disabled = false,
  onChange,
}: {
  title: string;
  description: string;
  value: number;
  disabled?: boolean;
  onChange: (value: number) => void;
}) {
  return (
    <label className={`pref-range ${disabled ? "disabled" : ""}`}>
      <span>
        <strong>{title}</strong>
        <small>{description}</small>
      </span>
      <Slider
        title={title}
        value={value}
        disabled={disabled}
        onChange={onChange}
      />
      <b>
        {value}
        <small>%</small>
      </b>
    </label>
  );
}

function Slider({
  title,
  value,
  disabled,
  onChange,
}: {
  title: string;
  value: number;
  disabled: boolean;
  onChange: (v: number) => void;
}) {
  return (
    <input
      type="range"
      aria-label={title}
      aria-valuetext={value + " %"}
      min="0"
      max="100"
      value={value}
      disabled={disabled}
      style={{ "--range-progress": `${value}%` } as CSSProperties}
      onChange={(event) => onChange(Number(event.target.value))}
    />
  );
}
function scaleLabel(value: UiScale) {
  return value === "compact"
    ? "Compact"
    : value === "normal"
      ? "Normal"
      : value === "large"
        ? "Grand"
        : "Très grand";
}
function scalePercent(value: UiScale) {
  return value === "compact"
    ? "90 %"
    : value === "normal"
      ? "100 %"
      : value === "large"
        ? "115 %"
        : "130 %";
}
function presetLabel(value: Exclude<PerfPreset, "custom">) {
  return value === "eco"
    ? "Éco"
    : value === "balanced"
      ? "Équilibré"
      : value === "high"
        ? "Élevé"
        : "Ultra";
}
function presetDescription(value: Exclude<PerfPreset, "custom">) {
  return value === "eco"
    ? "Effets réduits"
    : value === "balanced"
      ? "Qualité et fluidité"
      : value === "high"
        ? "Effets détaillés"
        : "Tous les effets";
}
