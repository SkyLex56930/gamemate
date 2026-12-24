"use client";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import waves from "./waves.json";
import { createPreview, type Preview } from "../../lib/audio";

const rings = [
  ["ring", "Prisme", "Clair et rythmé", "Bright and rhythmic"],
  ["aurora", "Aurore", "Doux et aérien", "Soft and airy"],
  ["classic", "Classique", "Cloche d’origine", "Original chime"],
] as const;
const cues = [
  ["outgoing", "Appel • en ligne", "Calling • online"],
  ["offline", "Appel • hors ligne", "Calling • offline"],
  ["notice", "Notification", "Notification"],
  ["send", "Message envoyé", "Message sent"],
  ["start", "Début du vocal", "Recording started"],
  ["stop", "Fin du vocal", "Recording stopped"],
  ["success", "Vocal envoyé", "Voice message sent"],
  ["nav", "Navigation", "Navigation"],
] as const;

export default function Studio({ english: en }: { english: boolean }) {
  const ref = useRef<Preview | null>(null);
  const [classic, setClassic] = useState(false);
  const [playing, setPlaying] = useState("");
  const [err, setErr] = useState(false);
  const [volume, setVolume] = useState(80);
  const [muted, setMuted] = useState(false);
  const level = muted ? 0 : volume;
  useEffect(() => {
    const stop = () => ref.current?.stop();
    const hide = () => {
      if (document.hidden) stop();
    };
    window.addEventListener("pagehide", stop);
    document.addEventListener("visibilitychange", hide);
    return () => {
      stop();
      window.removeEventListener("pagehide", stop);
      document.removeEventListener("visibilitychange", hide);
    };
  }, []);
  function listen(cue: Parameters<typeof createPreview>[0]) {
    ref.current?.stop();
    setErr(false);
    if (playing === cue || !level) return;
    setPlaying(cue);
    ref.current = createPreview(cue, classic, level, (failed) => {
      setPlaying("");
      setErr(failed);
    });
  }
  function adjust(v: number) {
    setMuted(false);
    setVolume(v);
    setErr(false);
    if (v) ref.current?.setVolume(v);
    else ref.current?.stop();
  }
  const action = (id: string, name: string) =>
    (playing === id ? (en ? "Stop " : "Arrêter ") : en ? "Play " : "Écouter ") +
    name;
  const classicName = en ? "Classic" : "Classique";
  const toggleLabel = level
    ? en
      ? "Mute"
      : "Couper le son"
    : en
      ? "Unmute"
      : "Réactiver le son";
  return (
    <main className="hs-audio" lang={en ? "en" : "fr"}>
      <div className="hs-frame">
        <nav>
          <Link
            className="hs-mark"
            href="/"
            aria-label={en ? "HUSHBACK home" : "Accueil HUSHBACK"}
          />
          <Link href="/#download">
            {en ? "Back to downloads" : "Retour au téléchargement"}{" "}
            <span aria-hidden="true">↗</span>
          </Link>
        </nav>
        <div className="hs-body">
          <header>
            <div>
              <h1>
                {en ? (
                  <>
                    <em>AUDIO</em> STUDIO
                  </>
                ) : (
                  <>
                    STUDIO <em>AUDIO</em>
                  </>
                )}
              </h1>
              <p>
                {en
                  ? "Listen to each ringtone and compare the two sets of effects."
                  : "Écoute les sonneries et compare les deux collections d’effets."}
              </p>
            </div>
            <div className="hs-mix">
              <button
                type="button"
                aria-label={toggleLabel}
                onClick={() => {
                  if (level) {
                    ref.current?.stop();
                    setMuted(true);
                  } else adjust(volume || 80);
                }}
              >
                <svg
                  width="20"
                  height="20"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.8"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <path d="M2 9h4l5-4v14l-5-4H2Z" />
                  <path
                    d={
                      level
                        ? "M15 8q4 4 0 8m3-11q7 7 0 14"
                        : "m16 9 6 6m0-6-6 6"
                    }
                  />
                </svg>
              </button>
              <input
                aria-label={en ? "Preview volume" : "Volume de l’aperçu"}
                type="range"
                min="0"
                max="100"
                value={level}
                onChange={(e) => adjust(+e.target.value)}
              />
              <output>{level} %</output>
            </div>
          </header>
          <section>
            <h2>{en ? "Incoming call" : "Sonnerie d’appel"}</h2>
            <p role="status">
              {!level
                ? en
                  ? "Turn up the volume to listen."
                  : "Remonte le volume pour écouter."
                : err
                  ? en
                    ? "Unable to play this sound. Try again."
                    : "Lecture impossible. Réessaie."
                  : ""}
            </p>
            <div className="hs-rings">
              {rings.map(([id, n, fr, eng]) => {
                const name = id === "classic" ? classicName : n;
                return (
                  <button
                    key={id}
                    type="button"
                    className={"hs-" + id}
                    disabled={!level}
                    aria-label={action(id, name)}
                    aria-pressed={playing === id}
                    onClick={() => listen(id)}
                  >
                    <strong>{name}</strong>
                    <small>{en ? eng : fr}</small>
                    <span className="hs-wave" aria-hidden="true">
                      <i />
                      {waves[id].map((n, i) => (
                        <b key={i} style={{ height: n + "%" }} />
                      ))}
                    </span>
                  </button>
                );
              })}
            </div>
            <div className="hs-row">
              <h2>{en ? "Sound effects" : "Effets sonores"}</h2>
              <div
                className="hs-switch"
                role="group"
                aria-label={en ? "Sound collection" : "Collection sonore"}
              >
                {[false, true].map((old) => (
                  <button
                    type="button"
                    key={String(old)}
                    aria-pressed={classic === old}
                    onClick={() => {
                      if (old !== classic) {
                        ref.current?.stop();
                        setClassic(old);
                        setErr(false);
                      }
                    }}
                  >
                    {old ? classicName : "Prisme"}
                  </button>
                ))}
              </div>
            </div>
            <div className="hs-effects">
              {cues.map(([id, fr, eng]) => {
                const name = en ? eng : fr;
                return (
                  <button
                    key={id}
                    type="button"
                    disabled={!level}
                    aria-label={action(id, name)}
                    aria-pressed={playing === id}
                    onClick={() => listen(id)}
                  >
                    {name}
                    <i aria-hidden="true" />
                  </button>
                );
              })}
            </div>
          </section>
        </div>
        <footer>
          {en
            ? "To save your choices, open Settings → Audio and alerts in the Windows Companion."
            : "Pour garder tes choix, ouvre Paramètres → Audio et alertes dans le Companion Windows."}
        </footer>
      </div>
    </main>
  );
}
