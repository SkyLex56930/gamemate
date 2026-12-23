import { useEffect, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { getCurrentWindow } from "@tauri-apps/api/window";
import "./App.css";

const appWindow = getCurrentWindow();

type CompanionStatus = {
  installed: boolean;
  path: string | null;
  installed_version: string | null;
};

type UpdateStatus = {
  latest_version: string;
  update_available: boolean;
  installed_version: string | null;
};

type LauncherState =
  | "checking"
  | "ready"
  | "installing"
  | "updating"
  | "launching"
  | "error";

const EMPTY_STATUS: CompanionStatus = {
  installed: false,
  path: null,
  installed_version: null,
};

function App() {
  const [launcherState, setLauncherState] =
    useState<LauncherState>("checking");
  const [companion, setCompanion] =
    useState<CompanionStatus>(EMPTY_STATUS);
  const [updateStatus, setUpdateStatus] =
    useState<UpdateStatus | null>(null);
  const [message, setMessage] = useState(
    "Vérification de HUSHBACK Companion…",
  );

  useEffect(() => {
    void refreshStatus();
  }, []);

  async function refreshStatus() {
    setLauncherState("checking");
    setUpdateStatus(null);
    setMessage("Vérification de HUSHBACK Companion…");

    try {
      const status =
        await invoke<CompanionStatus>("companion_status");

      setCompanion(status);

      try {
        const latest =
          await invoke<UpdateStatus>("check_for_updates");

        setUpdateStatus(latest);
        setLauncherState("ready");

        if (!status.installed) {
          setMessage(
            `La version ${latest.latest_version} est disponible pour Windows.`,
          );
        } else if (latest.update_available) {
          setMessage(
            `La version ${latest.latest_version} est disponible.`,
          );
        } else {
          setMessage(
            latest.installed_version ? "À jour. Retrouve tes jeux dans Mon profil." : "Companion détecté. Version locale inconnue.",
          );
        }
      } catch (updateError) {
        console.error(updateError);
        setUpdateStatus(null);
        setLauncherState("ready");
        setMessage(
          status.installed
            ? "La vérification est indisponible. Tu peux lancer ta version locale."
            : "Aucune version HUSHBACK disponible pour le moment. Réessaie plus tard.",
        );
      }
    } catch (error) {
      console.error(error);
      setLauncherState("error");
      setMessage(
        typeof error === "string"
          ? error
          : "Impossible de vérifier l’installation.",
      );
    }
  }

  async function installCompanion() {
    if (launcherState === "installing") return;

    setLauncherState("installing");
    setMessage(
      "Téléchargement de l’installateur officiel HUSHBACK Companion…",
    );

    try {
      const status =
        await invoke<CompanionStatus>("install_companion");

      setCompanion(status);
      setUpdateStatus(null);
      setLauncherState("ready");
      setMessage(
        "Installation terminée. HUSHBACK Companion est prêt.",
      );
    } catch (error) {
      console.error(error);
      setLauncherState("error");
      setMessage(
        typeof error === "string"
          ? error
          : "Impossible d’installer HUSHBACK Companion.",
      );
    }
  }

  async function updateCompanion() {
    if (launcherState === "updating") return;

    setLauncherState("updating");
    setMessage(
      `Téléchargement de la mise à jour ${
        updateStatus?.latest_version ?? ""
      }…`,
    );

    try {
      const status =
        await invoke<CompanionStatus>("update_companion");

      setCompanion(status);

      const latest =
        await invoke<UpdateStatus>("check_for_updates");

      setUpdateStatus(latest);
      setLauncherState("ready");
      setMessage(
        `Mise à jour terminée. HUSHBACK Companion ${latest.latest_version} est à jour.`,
      );
    } catch (error) {
      console.error(error);
      setLauncherState("error");
      setMessage(
        typeof error === "string"
          ? error
          : "Impossible de mettre HUSHBACK Companion à jour.",
      );
    }
  }

  async function launchCompanion() {
    if (launcherState === "launching") return;

    setLauncherState("launching");
    setMessage("Ouverture de HUSHBACK Companion…");

    try {
      await invoke<string>("launch_companion");

      window.setTimeout(() => {
        setLauncherState("ready");
        setMessage(
          "HUSHBACK Companion est installé sur ce PC.",
        );
      }, 1500);
    } catch (error) {
      console.error(error);
      setLauncherState("error");
      setMessage(
        typeof error === "string"
          ? error
          : "Impossible de lancer HUSHBACK Companion.",
      );
    }
  }

  async function handleMinimize() {
    await appWindow.minimize();
  }

  async function handleToggleMaximize() {
    await appWindow.toggleMaximize();
  }

  async function handleClose() {
    await appWindow.close();
  }

  async function handleStartDragging() {
    await appWindow.startDragging();
  }

  const busy =
    launcherState === "checking" ||
    launcherState === "installing" ||
    launcherState === "updating" ||
    launcherState === "launching";

  const canUpdate = Boolean(companion.installed && updateStatus?.update_available);
  const primaryLabel = busy
    ? ({ checking: "Vérification…", installing: "Installation…", launching: "Lancement…", updating: "Mise à jour…" } as Record<string, string>)[launcherState]
    : canUpdate ? "Mettre à jour" : companion.installed ? "Lancer le Companion" : "Installer le Companion";
  const statusLabel = launcherState === "error" ? "Action interrompue" : busy ? primaryLabel :
    canUpdate ? "Mise à jour disponible" : companion.installed ? "Prêt à jouer" : "Installation requise";

  return (
    <div className="launcher-shell">
      <div className="launcher">
        <div
          className="titlebar"
          onMouseDown={(event) => {
            if (event.button === 0) {
              void handleStartDragging();
            }
          }}
          onDoubleClick={() => {
            void handleToggleMaximize();
          }}
        >
          <div className="titlebar-left">
            <img
              src="/hushback/ghost.svg"
              alt=""
              className="titlebar-logo"
            />
            <div className="titlebar-brand">
              <strong>HUSHBACK</strong>
              <span>Launcher</span>
            </div>
          </div>

          <div
            className="window-controls"
            onMouseDown={(event) => event.stopPropagation()}
            onDoubleClick={(event) => event.stopPropagation()}
          >
            <button
              type="button"
              className="window-button"
              onClick={() => void handleMinimize()}
              aria-label="Réduire"
            >
              <span className="minimize-icon" />
            </button>

            <button
              type="button"
              className="window-button"
              onClick={() => void handleToggleMaximize()}
              aria-label="Agrandir ou restaurer"
            >
              <span className="maximize-icon" />
            </button>

            <button
              type="button"
              className="window-button window-close"
              onClick={() => void handleClose()}
              aria-label="Fermer"
            >
              <span className="close-icon">×</span>
            </button>
          </div>
        </div>

        <main className="launcher-main">
          <div className="launcher-copy">
            <img className="wordmark" src="/hushback/logo.svg" alt="HUSHBACK" />
            <div className={`status ${launcherState} ${companion.installed ? "installed" : ""}`}>
              <i />{statusLabel}
            </div>
            <h1>{canUpdate ? <>Nouvelle<br /><em>version.</em></> :
              companion.installed ? <>Retrouve<br /><em>ta squad.</em></> :
              <>Installe<br /><em>HUSHBACK.</em></>}</h1>
            <div className="launcher-actions">
              <button type="button" className="primary"
                onClick={() => void (canUpdate ? updateCompanion() : companion.installed ? launchCompanion() : installCompanion())}
                disabled={busy || (!companion.installed && !updateStatus)}>
                {primaryLabel}
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d={companion.installed && !canUpdate ? "M4 12h16m-7-7 7 7-7 7" : "M12 3v12m-5-5 5 5 5-5M4 17v4h16v-4"} />
                </svg>
              </button>
              <button type="button" className="secondary" disabled={busy}
                onClick={() => void (canUpdate ? launchCompanion() : refreshStatus())}>
                {canUpdate ? "Lancer sans mettre à jour" : "Vérifier les mises à jour"}
              </button>
            </div>
            <div className={`notice ${launcherState}`} role="status">{message}</div>
            {busy && <progress aria-label={primaryLabel} />}
          </div>
        </main>
        <footer>
          <span>Companion <b>{companion.installed ? companion.installed_version ?? "Détecté" : "Non installé"}</b></span>
          {updateStatus && <span>Dernière version <b>{updateStatus.latest_version}</b></span>}
          <span>HUSHBACK Launcher · Windows</span>
        </footer>
      </div>
    </div>
  );
}

export default App;
