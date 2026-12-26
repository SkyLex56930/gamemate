import { changed, enableKey, enabled, test, feedback } from "../overlay/protocol";
import { useState, useEffect } from "react";

import { Icon } from "./Icon";
import {
  readVoiceOverlaySettings,
  saveVoiceOverlaySettings,
  shortcutOptions,
  type VoiceOverlaySettings as OverlaySettings,
} from "../lib/voiceOverlay";

type Props = { user?: string; onNotice: (message: string) => void };

export default function VoiceOverlaySettings({ onNotice, user }: Props) {
  const [game, setGame] = useState(() => enabled(user));
  const [notice, setNotice] = useState(document.documentElement.dataset.overlayStatus || "");
  useEffect(() => {
    const display = (e: Event) => setNotice((e as CustomEvent<string>).detail);
    window.addEventListener(feedback, display);
    return () => window.removeEventListener(feedback, display);
  }, []);
  function toggleGame() {
    if (!user) return;
    localStorage.setItem(enableKey(user), String(!game));
    setNotice("");
    setGame(!game);
    window.dispatchEvent(new Event(changed));
    onNotice(game ? "Réglages du vocal rétablis." : "Overlay interactif activé sur ce PC.");
  }
  const [settings, setSettings] = useState<OverlaySettings>(readVoiceOverlaySettings);

  function update(patch: Partial<OverlaySettings>) {
    const next = { ...settings, ...patch };
    const shortcuts = [next.muteShortcut, next.deafenShortcut, next.visibilityShortcut];
    if (new Set(shortcuts).size !== shortcuts.length) {
      onNotice("Choisis une touche différente pour chaque action.");
      return;
    }
    setSettings(next);
    saveVoiceOverlaySettings(next);
    onNotice("Réglages de l’overlay appliqués.");
  }

  return (
    <div className="voice-overlay-settings">
      <div className="voice-overlay-settings-preview" aria-hidden="true">
        <div className="overlay-preview-title">
          <img src="/hushback/ghost.svg" alt="" />
          <span>
            <strong>Escouade classée</strong>
            <small>APERÇU DU VOCAL</small>
          </span>
        </div>
        {[
          { name: "Toi", status: "mic", color: "cyan" },
          { name: "Nova", status: "speaking", color: "violet" },
          { name: "Kayo", status: "muted", color: "pink" },
        ].map((player) => (
          <div
            key={player.name}
            className={`overlay-preview-player ${player.status === "speaking" ? "speaking" : ""}`}
          >
            <span className={`avatar ${player.color}`}>
              {player.name.slice(0, 1)}
              <i />
            </span>
            <strong>{player.name}</strong>
            {player.status === "speaking" ? (
              <span className="preview-wave">
                <i />
                <i />
                <i />
                <i />
                <i />
              </span>
            ) : (
              <Icon name={player.status === "muted" ? "mic-off" : "mic"} size={16} />
            )}
          </div>
        ))}
      </div>

      <div className="voice-overlay-settings-controls">
        <button
          type="button"
          role="switch"
          aria-label="Overlay interactif"
          disabled={!user}
          aria-checked={game}
          className={`voice-overlay-enable ${game ? "active" : ""}`}
          onClick={toggleGame}
        >
          <span>
            <Icon name="gamepad" size={19} />
          </span>
          <div>
            <strong>Overlay interactif · Bêta</strong>
            <small>
              {user ? "Maj + F2 · Vocal, amis, messages et défis" : "Connecte-toi pour activer l’overlay."}
            </small>
          </div>
          <i>
            <b />
          </i>
        </button>
        {game ? (
          <>
            <p>
              En mode fenêtré ou sans bordure, utilise <b>Maj + F2</b> pour ouvrir ou reprendre. Les touches{" "}
              <b>M</b> (micro) et <b>S</b> (son) fonctionnent uniquement dans l’overlay, hors saisie.
            </p>
            <p>
              Épingle le vocal ou ta progression pour les garder en jeu. Le panneau vocal classique et ses
              raccourcis sont en pause.
            </p>
            <button
              type="button"
              className="hb-test-overlay"
              onClick={() => window.dispatchEvent(new Event(test))}
            >
              <Icon name="play" size={16} /> Essayer l’overlay
            </button>
            {notice && <p role="status">{notice}</p>}
          </>
        ) : (
          <>
            <button
              type="button"
              role="switch"
              aria-label="Vocal classique"
              aria-checked={settings.enabled}
              className={`voice-overlay-enable ${settings.enabled ? "active" : ""}`}
              onClick={() => update({ enabled: !settings.enabled })}
            >
              <span>
                <Icon name="layout-grid" size={19} />
              </span>
              <div>
                <strong>Vocal classique</strong>
                <small>Affiche le vocal au-dessus de ton jeu.</small>
              </div>
              <i>
                <b />
              </i>
            </button>

            <ShortcutSelect
              label="Couper / réactiver le micro"
              value={settings.muteShortcut}
              onChange={(muteShortcut) => update({ muteShortcut })}
            />
            <ShortcutSelect
              label="Couper / réactiver le son"
              value={settings.deafenShortcut}
              onChange={(deafenShortcut) => update({ deafenShortcut })}
            />
            <ShortcutSelect
              label="Afficher / masquer l’overlay"
              value={settings.visibilityShortcut}
              onChange={(visibilityShortcut) => update({ visibilityShortcut })}
            />
            <p>
              <Icon name="info" size={14} /> Ces touches restent actives lorsque le jeu est au premier plan.
            </p>
          </>
        )}
      </div>
    </div>
  );
}

function ShortcutSelect({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
}) {
  return (
    <label className="voice-overlay-shortcut">
      <span>{label}</span>
      <select value={value} onChange={(event) => onChange(event.target.value)}>
        {shortcutOptions.map((shortcut) => (
          <option key={shortcut} value={shortcut}>
            {shortcut.replace("Control", "Ctrl")}
          </option>
        ))}
      </select>
    </label>
  );
}
