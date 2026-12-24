import { createAudioPlayer } from "expo-audio";
import { AppState } from "react-native";

// Static asset IDs let Metro bundle these for offline use on either platform.
const prisme = {
  ring: require("../../assets/sounds/prism/ring.wav"),
  aurora: require("../../assets/sounds/prism/aurora.wav"),
  classic: require("../../assets/sounds/notification-bell.wav"),
  outgoing: require("../../assets/sounds/prism/outgoing.wav"),
  offline: require("../../assets/sounds/prism/offline.wav"),
  notice: require("../../assets/sounds/prism/notice.wav"),
  nav: require("../../assets/sounds/prism/nav.wav"),
  send: require("../../assets/sounds/prism/send.wav"),
  start: require("../../assets/sounds/prism/start.wav"),
  stop: require("../../assets/sounds/prism/stop.wav"),
  success: require("../../assets/sounds/prism/success.wav"),
};
const classic = {
  ...prisme,
  outgoing: require("../../assets/sounds/incoming-call.wav"),
  offline: require("../../assets/sounds/incoming-call.wav"),
  notice: prisme.classic,
  send: require("../../assets/sounds/message-send.wav"),
  nav: require("../../assets/sounds/ui-navigate.wav"),
  start: require("../../assets/sounds/voice-start.wav"),
  stop: require("../../assets/sounds/voice-stop.wav"),
  success: require("../../assets/sounds/success.wav"),
};
export type Ringtone = "ring" | "aurora" | "classic";
export type Sound = keyof typeof prisme;
export type SoundSettings = {
  enabled: boolean;
  ringtone: Ringtone;
  effects: "prism" | "classic";
  calls: number;
  notifications: number;
  navigation: number;
  messages: number;
};
const defaults: SoundSettings = {
  enabled: true,
  ringtone: "ring",
  effects: "prism",
  calls: 60,
  notifications: 60,
  navigation: 20,
  messages: 40,
};
export function parseSounds(
  data?: Partial<SoundSettings> | null,
): SoundSettings {
  const number = (n: unknown, fallback: number) =>
    typeof n === "number" && Number.isFinite(n)
      ? Math.min(100, Math.max(0, n))
      : fallback;
  return {
    enabled: data?.enabled !== false,
    ringtone:
      data?.ringtone === "aurora" || data?.ringtone === "classic"
        ? data.ringtone
        : "ring",
    effects: data?.effects === "classic" ? "classic" : "prism",
    calls: number(data?.calls, defaults.calls),
    notifications: number(data?.notifications, defaults.notifications),
    navigation: number(data?.navigation, defaults.navigation),
    messages: number(data?.messages, defaults.messages),
  };
}
const gains = {
  ring: 1,
  aurora: 1,
  classic: 1,
  outgoing: 0.68,
  offline: 0.6,
  nav: 0.5,
  notice: 1,
  send: 1,
  start: 0.76,
  stop: 0.72,
  success: 0.72,
};
const classicGains = {
  ...gains,
  outgoing: 0.42,
  offline: 0.3,
  nav: 0.32,
  start: 0.58,
  stop: 0.52,
  success: 0.62,
};
let settings = defaults;
type Slot = "preview" | "call" | "effect";
let active: { slot: Slot; stop: () => void } | undefined;
let ringing = false;
const quiet = new Set<symbol>();
let lastTap = -Infinity;
function channel(id: Sound) {
  switch (id) {
    case "ring":
    case "aurora":
    case "classic":
    case "outgoing":
    case "offline":
      return "calls";
    case "notice":
      return "notifications";
    case "nav":
      return "navigation";
    default:
      return "messages";
  }
}
export function configureSounds(next: SoundSettings) {
  if (settings !== next) active?.stop();
  settings = next;
}
export function stopPreview() {
  if (active?.slot === "preview") active.stop();
}
export function silenceEffects() {
  const key = Symbol();
  quiet.add(key);
  active?.stop();
  return () => {
    quiet.delete(key);
  };
}
export function watchAppAudio() {
  const sub = AppState.addEventListener("change", (state) => {
    if (state !== "active") active?.stop();
  });
  return () => {
    sub.remove();
    active?.stop();
  };
}

function play(id: Sound, slot: Slot, done?: (message?: string) => void) {
  const volume = settings.enabled ? settings[channel(id)] : 0;
  if (
    AppState.currentState !== "active" ||
    quiet.size ||
    (ringing && slot !== "call")
  ) {
    done?.("Écoute indisponible pendant un appel ou un enregistrement.");
    return;
  }
  if (!volume) {
    done?.("Remonte le volume de cette catégorie pour l’écouter.");
    return;
  }
  if (slot === "effect" && active?.slot === "preview") return;
  active?.stop();
  const old = settings.effects === "classic";
  let player: ReturnType<typeof createAudioPlayer> | undefined;
  let listener: { remove: () => void } | undefined;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let ended = false;
  function finish(message?: string) {
    if (ended) return;
    ended = true;
    if (active?.stop === finish) active = undefined;
    if (timer !== undefined) clearTimeout(timer);
    try {
      listener?.remove();
      player?.pause();
    } catch {
      /* Already stopped by the system. */
    }
    try {
      player?.release();
    } catch {
      /* Already released. */
    }
    done?.(message);
  }
  const fail = () => finish("Lecture impossible sur cet appareil.");
  try {
    player = createAudioPlayer((old ? classic : prisme)[id], {
      updateInterval: 70,
    });
    player.volume = (volume / 100) * (old ? classicGains : gains)[id];
    if (old && id === "offline") player.playbackRate = 0.76;
    listener = player.addListener("playbackStatusUpdate", (status) => {
      if (status.didJustFinish) finish();
      else if (status.playbackState === "error") fail();
    });
    active = { slot, stop: finish };
    timer = setTimeout(fail, 4000);
    player.play();
  } catch {
    fail();
  }
}
export function preview(id: Sound, done: (message?: string) => void) {
  play(id, "preview", done);
}
export function playEffect(
  id: Exclude<Sound, Ringtone | "outgoing" | "offline">,
) {
  if (id === "nav") {
    if (Date.now() - lastTap < 160) return;
    lastTap = Date.now();
  }
  play(id, "effect");
}
// Never let the start cue bleed into the microphone. A stalled output cannot block recording.
export function beforeVoiceNote() {
  return new Promise<void>((resolve) => {
    if (
      quiet.size ||
      ringing ||
      active?.slot === "preview" ||
      !settings.enabled ||
      !settings.messages
    ) {
      resolve();
      return;
    }
    let timer: ReturnType<typeof setTimeout> | undefined;
    play("start", "effect", () => {
      if (timer !== undefined) clearTimeout(timer);
      resolve();
    });
    const current = active;
    if (current) timer = setTimeout(current.stop, 420);
  });
}
export function ringUntil(
  mode: "incoming" | "outgoing" | "offline",
  expires: number,
) {
  if (!Number.isFinite(expires) || expires <= Date.now()) return;
  ringing = true;
  active?.stop();
  let timer: ReturnType<typeof setTimeout> | undefined;
  let stopped = false;
  function stop() {
    if (stopped) return;
    stopped = true;
    ringing = false;
    if (timer !== undefined) clearTimeout(timer);
    sub.remove();
    if (active?.slot === "call") active.stop();
  }
  function tick() {
    if (stopped) return;
    if (timer !== undefined) clearTimeout(timer);
    const left = expires - Date.now();
    if (left <= 0) {
      stop();
      return;
    }
    if (AppState.currentState === "active")
      play(mode === "incoming" ? settings.ringtone : mode, "call");
    else if (active?.slot === "call") active.stop();
    timer = setTimeout(
      tick,
      Math.min(
        left,
        mode === "incoming" ? 4200 : mode === "outgoing" ? 3200 : 5200,
      ),
    );
  }
  const sub = AppState.addEventListener("change", tick);
  tick();
  return stop;
}
