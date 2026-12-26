import { useCallback, useEffect, useRef, useState } from "react";
import { testSelectedOutput } from "../lib/audio";
import {
  createMicrophoneConstraints,
  friendlyMediaError,
  readAudioDevicePreferences,
  saveAudioDevicePreference,
  supportsAudioOutputSelection,
} from "../lib/mediaDevices";
import { Icon } from "./Icon";

// A level meter only. Never connect the local source to a speaker or a recorder.
export function WelcomeAudio({ inCall }: { inCall: boolean }) {
  const [devices, setDevices] = useState<MediaDeviceInfo[]>([]);
  const [prefs, setPrefs] = useState(readAudioDevicePreferences);
  const [mic, setMic] = useState<"off" | "pending" | "on">("off");
  const [note, setNote] = useState("Le test dure 15 secondes maximum.");
  const [heard, setHeard] = useState("");
  const meter = useRef<HTMLMeterElement>(null);
  const audio = useRef<AudioContext | null>(null);
  const stream = useRef<MediaStream | null>(null);
  const animation = useRef(0),
    timer = useRef(0),
    sequence = useRef(0);
  const stop = useCallback(() => {
    sequence.current++;
    window.clearTimeout(timer.current);
    cancelAnimationFrame(animation.current);
    stream.current?.getTracks().forEach((t) => t.stop());
    stream.current = null;
    if (audio.current) void audio.current.close().catch(() => {});
    audio.current = null;
    if (meter.current) meter.current.value = 0;
    setMic("off");
    setNote("Test arrêté. Ton micro est coupé dans le guide.");
  }, []);
  const refresh = useCallback(async () => {
    try {
      const rows = await navigator.mediaDevices?.enumerateDevices();
      if (rows) setDevices(rows);
    } catch {
      /* Keep Windows defaults available. */
    }
  }, []);
  useEffect(() => {
    void refresh();
    const hide = () => {
      if (document.hidden) stop();
    };
    document.addEventListener("visibilitychange", hide);
    navigator.mediaDevices?.addEventListener?.("devicechange", refresh);
    return () => {
      stop();
      document.removeEventListener("visibilitychange", hide);
      navigator.mediaDevices?.removeEventListener?.("devicechange", refresh);
    };
  }, [stop, refresh]);
  useEffect(() => {
    if (inCall) stop();
  }, [inCall, stop]);
  async function testMic() {
    if (mic !== "off") {
      stop();
      return;
    }
    const id = ++sequence.current;
    setMic("pending");
    setNote("En attente de ton autorisation…");
    try {
      const input = await navigator.mediaDevices.getUserMedia({
        video: false,
        audio: createMicrophoneConstraints(prefs),
      });
      if (id !== sequence.current) {
        input.getTracks().forEach((track) => track.stop());
        return;
      }
      stream.current = input;
      const ctx = new AudioContext();
      audio.current = ctx;
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 1024;
      ctx.createMediaStreamSource(input).connect(analyser);
      input.getTracks()[0]?.addEventListener(
        "ended",
        () => {
          if (sequence.current === id) stop();
        },
        { once: true },
      );
      timer.current = window.setTimeout(stop, 15000);
      await ctx.resume();
      if (sequence.current !== id) return;
      setMic("on");
      setNote("Parle normalement. La jauge doit bouger.");
      void refresh();
      const samples = new Uint8Array(analyser.fftSize);
      function tick() {
        if (sequence.current !== id || !meter.current) return;
        analyser.getByteTimeDomainData(samples);
        let sum = 0;
        for (const x of samples) sum += ((x - 128) / 128) ** 2;
        meter.current.value = Math.min(1, Math.sqrt(sum / samples.length) * 5);
        animation.current = requestAnimationFrame(tick);
      }
      tick();
    } catch (error) {
      if (id === sequence.current) {
        stop();
        setNote(friendlyMediaError(error) + " Tu peux continuer sans micro.");
      }
    }
  }
  async function sound() {
    try {
      const ok = await testSelectedOutput();
      setHeard(
        ok
          ? "Tu as entendu le son ? Si besoin, change la sortie et réessaie."
          : "Lecture indisponible. Vérifie le volume et la sortie audio.",
      );
    } catch {
      setHeard("Impossible de jouer le son. Vérifie la sortie audio.");
    }
  }
  function picker(input: boolean) {
    const key = input ? "inputDeviceId" : "outputDeviceId";
    const choices = devices.filter(
      (d) => d.kind === (input ? "audioinput" : "audiooutput") && d.deviceId && d.deviceId !== "default",
    );
    return (
      <select
        aria-label={input ? "Microphone" : "Sortie audio"}
        disabled={inCall || (!input && !supportsAudioOutputSelection())}
        value={prefs[key]}
        onChange={(e) => {
          if (input) stop();
          else setHeard("");
          saveAudioDevicePreference(key, e.target.value);
          setPrefs(readAudioDevicePreferences());
        }}
      >
        <option value="default">Par défaut sous Windows</option>
        {!choices.some((d) => d.deviceId === prefs[key]) && prefs[key] !== "default" && (
          <option value={prefs[key]}>Périphérique enregistré</option>
        )}
        {choices.map((d, i) => (
          <option key={d.deviceId} value={d.deviceId}>
            {d.label || (input ? "Micro " : "Sortie ") + (i + 1)}
          </option>
        ))}
      </select>
    );
  }
  return (
    <>
      {inCall && <p className="ws-info">Un vocal est en cours. Tu peux passer cette étape.</p>}
      <div className="ws-devices">
        <div>
          <h3>
            <Icon name="mic" /> Microphone
          </h3>
          {picker(true)}
          <meter ref={meter} min={0} max={1} aria-label="Niveau du micro" />
          <p role="status">{note}</p>
          <button
            className="ws-btn"
            disabled={inCall || !navigator.mediaDevices?.getUserMedia}
            onClick={testMic}
          >
            <Icon name={mic === "off" ? "mic" : "mic-off"} size={16} />
            {mic === "off" ? "Tester mon micro" : "Arrêter le test"}
          </button>
        </div>
        <div>
          <h3>
            <Icon name="headphones" /> Casque ou enceintes
          </h3>
          {picker(false)}
          <p role="status">
            {heard || "Lance un son court et vérifie que tu l’entends dans le bon appareil."}
          </p>
          <button className="ws-btn" disabled={inCall} onClick={sound}>
            <Icon name="volume-2" size={16} />
            Tester le son
          </button>
        </div>
      </div>
      <p className="ws-hint">
        <Icon name="lock" size={15} />
        Aucun enregistrement ni envoi de ta voix. Tes réglages audio restent sur ce PC.
      </p>
    </>
  );
}
