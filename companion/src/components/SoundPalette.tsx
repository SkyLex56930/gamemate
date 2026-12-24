import { useEffect, useRef, useState } from "react";
import { Icon, type IconName } from "./Icon";
import {
  selectedRing,
  classicEffects,
  previewSound,
  saveSoundSetting,
  soundPreferenceKeys as keys,
  type Ring,
  type Effect,
} from "../lib/audio";
import "./SoundPalette.css";

// Peak envelopes from the three local ringtones. No audio decoding during render.
const waves = {
  ring: [
    56, 91, 87, 84, 93, 95, 86, 83, 90, 91, 84, 74, 60, 92, 93, 91, 98, 96, 90,
    89, 90, 81, 70, 78, 71, 60, 65, 59, 65, 65, 63, 53, 46, 49, 45, 39, 39, 32,
    32, 30, 29, 23, 20, 20, 17, 15, 15, 13, 12, 12, 9, 6,
  ],
  aurora: [
    63, 70, 72, 70, 71, 98, 97, 89, 89, 86, 75, 94, 88, 80, 79, 73, 67, 86, 87,
    74, 68, 59, 58, 58, 62, 64, 60, 56, 50, 44, 41, 39, 31, 32, 33, 32, 29, 25,
    20, 18, 18, 17, 16, 16, 15, 14, 12, 11, 10, 10, 9, 7,
  ],
  classic: [
    59, 64, 64, 64, 64, 64, 64, 91, 90, 90, 90, 90, 90, 92, 98, 97, 96, 94, 92,
    92, 91, 89, 87, 84, 82, 77, 74, 71, 65, 61, 57, 50, 46, 42, 37, 34, 30, 26,
    22, 18, 15, 12, 10, 8, 6, 5, 5, 5, 5, 5, 5, 5,
  ],
};
const rings: [Ring, string, string][] = [
  ["ring", "Prisme", "Clair et rythmé"],
  ["aurora", "Aurore", "Doux et aérien"],
  ["classic", "Classique", "Cloche d’origine"],
];
const cues: [Effect, string, IconName][] = [
  ["outgoing", "Appel • en ligne", "phone"],
  ["offline", "Appel • hors ligne", "phone-off"],
  ["notice", "Notification", "bell"],
  ["send", "Message envoyé", "send"],
  ["start", "Début du vocal", "mic"],
  ["stop", "Fin du vocal", "mic-off"],
  ["success", "Vocal envoyé", "sparkles"],
  ["nav", "Navigation", "arrow-right"],
];
export default function SoundPalette({
  onNotice,
}: {
  onNotice: (text: string) => void;
}) {
  const [ring, selectRing] = useState(selectedRing);
  const [classic, setClassic] = useState(classicEffects);
  const [playing, setPlaying] = useState<Ring | Effect | null>(null);
  const cancel = useRef<(() => void) | undefined>(undefined);
  useEffect(() => () => cancel.current?.(), []);
  function listen(id: Ring | Effect) {
    cancel.current?.();
    if (playing === id) return;
    setPlaying(id);
    cancel.current = previewSound(id, (error) => {
      cancel.current = undefined;
      setPlaying(null);
      if (error) onNotice(error);
    });
  }
  function player(id: Ring | Effect) {
    return playing === id ? (
      <span className="hb-stop" aria-hidden="true" />
    ) : (
      <Icon name="play" size={20} />
    );
  }
  function label(id: Ring | Effect, name: string) {
    return (playing === id ? "Arrêter " : "Écouter ") + name;
  }
  return (
    <div className="hb-sounds">
      <h3>Sonnerie d’appel</h3>
      <div role="group" aria-label="Sonnerie d’appel" className="hb-tones">
        {rings.map(([id, name, desc]) => (
          <div
            key={id}
            className={"hb-tone hb-" + id}
            data-selected={ring === id}
            data-playing={playing === id}
          >
            <button
              type="button"
              className="hb-choose"
              aria-label={"Choisir " + name}
              aria-pressed={ring === id}
              onClick={() => {
                saveSoundSetting(keys.ringtone, id);
                selectRing(id);
              }}
            >
              <span>
                {name}
                <i aria-hidden="true">
                  {ring === id && <Icon name="check" size={14} />}
                </i>
              </span>
              <small>{desc}</small>
            </button>
            <button
              type="button"
              className="hb-wave"
              aria-label={label(id, name)}
              title={label(id, name)}
              onClick={() => listen(id)}
            >
              {player(id)}
              <span aria-hidden="true">
                {waves[id].map((n, i) => (
                  <i key={i} style={{ height: n + "%" }} />
                ))}
              </span>
            </button>
          </div>
        ))}
      </div>
      <div className="hb-sound-row">
        <h3>Effets sonores</h3>
        <div
          role="group"
          aria-label="Effets sonores"
          className="hb-sound-switch"
        >
          {[false, true].map((old) => (
            <button
              type="button"
              key={String(old)}
              aria-pressed={classic === old}
              onClick={() => {
                if (old === classic) return;
                cancel.current?.();
                saveSoundSetting(keys.effects, old ? "classic" : "prism");
                setClassic(old);
              }}
            >
              {old ? "Classique" : "Prisme"}
            </button>
          ))}
        </div>
      </div>
      <div className="hb-cues">
        {cues.map(([id, name, icon]) => (
          <button
            type="button"
            key={id}
            aria-label={label(id, name)}
            data-playing={playing === id}
            onClick={() => listen(id)}
          >
            <Icon name={icon} size={16} />
            <span>{name}</span>
            {player(id)}
          </button>
        ))}
      </div>
    </div>
  );
}
