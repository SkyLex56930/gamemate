import { applyPreferredOutput } from "./mediaDevices";

export const soundPreferenceKeys = {
  all: "gamemate-sound-enabled",
  receive: "gamemate-notification-sound-enabled",
  send: "gamemate-message-send-sound-enabled",
  calls: "gamemate-call-sound-enabled",
  masterVolume: "gamemate-master-volume",
  receiveVolume: "gamemate-notification-volume",
  sendVolume: "gamemate-message-send-volume",
  callVolume: "gamemate-call-volume",
  navVolume: "gamemate-navigation-volume",
  ringtone: "gamemate-ringtone",
  effects: "gamemate-sound-effects",
} as const;

const keys = soundPreferenceKeys;
export type Ring = "ring" | "aurora" | "classic";
export type Effect =
  | "outgoing"
  | "offline"
  | "notice"
  | "send"
  | "nav"
  | "start"
  | "stop"
  | "success";
type Cue = Ring | Effect;
type CallMode = "incoming" | "outgoing" | "offline";
type Slot = "preview" | "calls" | "receive" | "send" | "nav" | "voice";

function get(key: string) {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}
function volume(key: string, fallback: number) {
  const raw = get(key);
  if (raw === null || !Number.isFinite(Number(raw))) return fallback;
  return Math.max(0, Math.min(100, Number(raw))) / 100;
}
export function selectedRing(): Ring {
  const ring = get(keys.ringtone);
  return ring === "aurora" || ring === "classic" ? ring : "ring";
}
export function classicEffects() {
  return get(keys.effects) === "classic";
}

// Keep the previous mute and volume values until these channels are adjusted separately.
export function callAlerts() {
  return (get(keys.calls) ?? get(keys.receive)) !== "false";
}
export function callLevel() {
  return volume(keys.callVolume, volume(keys.receiveVolume, 0.7));
}
export function navLevel() {
  return volume(
    keys.navVolume,
    get(keys.send) === "false" ? 0 : volume(keys.sendVolume, 0.6),
  );
}
export function saveSoundSetting(
  key: string,
  value: boolean | number | string,
) {
  if (key === keys.receive || key === keys.receiveVolume) {
    localStorage.setItem(keys.calls, String(callAlerts()));
    localStorage.setItem(
      keys.callVolume,
      String(Math.round(callLevel() * 100)),
    );
  }
  if (key === keys.send || key === keys.sendVolume)
    localStorage.setItem(keys.navVolume, String(Math.round(navLevel() * 100)));
  localStorage.setItem(key, String(value));
  refreshSounds();
}

const classic: Record<Effect, string> = {
  outgoing: "incoming-call",
  offline: "incoming-call",
  notice: "notification-bell",
  send: "message-send",
  nav: "ui-navigate",
  start: "voice-start",
  stop: "voice-stop",
  success: "success",
};
const gains: Record<Effect, number> = {
  outgoing: 0.68,
  offline: 0.6,
  notice: 1,
  send: 1,
  nav: 0.5,
  start: 0.76,
  stop: 0.72,
  success: 0.72,
};
const oldGains: Record<Effect, number> = {
  outgoing: 0.42,
  offline: 0.3,
  notice: 1,
  send: 1,
  nav: 0.32,
  start: 0.58,
  stop: 0.52,
  success: 0.62,
};
function source(cue: Cue) {
  if (cue === "classic")
    return { path: "/sounds/notification-bell.wav", gain: 1, rate: 1 };
  if (cue === "ring" || cue === "aurora")
    return { path: "/sounds/prism/" + cue + ".wav", gain: 1, rate: 1 };
  if (classicEffects())
    return {
      path: "/sounds/" + classic[cue] + ".wav",
      gain: oldGains[cue],
      rate: cue === "offline" ? 0.76 : 1,
    };
  return { path: "/sounds/prism/" + cue + ".wav", gain: gains[cue], rate: 1 };
}
function level(cue: Cue, manual: boolean) {
  if (get(keys.all) === "false") return 0;
  const master = volume(keys.masterVolume, 0.8);
  const silent = !manual && get("gamemate-presence-status") === "dnd";
  switch (cue) {
    case "notice":
      return silent || get(keys.receive) === "false"
        ? 0
        : master * volume(keys.receiveVolume, 0.7);
    case "ring":
    case "aurora":
    case "classic":
      return !silent && callAlerts() ? master * callLevel() : 0;
    case "outgoing":
    case "offline":
      return callAlerts() ? master * callLevel() : 0;
    case "nav":
      return master * navLevel();
    default:
      return get(keys.send) === "false"
        ? 0
        : master * volume(keys.sendVolume, 0.6);
  }
}

type Playback = {
  stop: () => void;
  update: () => void;
  started: Promise<boolean>;
};
const voices = new Map<Slot, Playback>();
function refreshSounds() {
  for (const voice of voices.values()) voice.update();
}
window.addEventListener("gamemate-presence-status-changed", refreshSounds);
window.addEventListener("storage", refreshSounds);

type Feedback = (error?: string) => void;
function play(
  slot: Slot,
  cue: Cue,
  done?: Feedback,
  expires = Infinity,
  testDevice = false,
) {
  voices.get(slot)?.stop();
  const sample = source(cue);
  // An explicit output-device check is independent of notification preferences.
  const mix = () =>
    testDevice
      ? get(keys.all) === "false"
        ? 0
        : volume(keys.masterVolume, 0.8) * 0.55
      : sample.gain * level(cue, slot === "preview");
  if (!mix()) {
    done?.(
      "Son coupé. Vérifie le volume et les alertes dans les réglages audio.",
    );
    return;
  }
  const audio = new Audio(sample.path);
  audio.playbackRate = sample.rate;
  let stopped = false;
  function finish(error?: string) {
    if (stopped) return;
    stopped = true;
    audio.onended = audio.onerror = null;
    audio.pause();
    voices.delete(slot);
    done?.(error);
  }
  function update() {
    if (stopped) return;
    const value = mix();
    if (
      value === 0 ||
      Date.now() >= expires ||
      source(cue).path !== sample.path
    ) {
      finish();
      return;
    }
    audio.volume = value;
  }
  const fail = () =>
    finish("Lecture impossible. Vérifie la sortie audio sélectionnée.");
  audio.onended = () => finish();
  audio.onerror = fail;
  async function begin() {
    try {
      await applyPreferredOutput(audio);
      update();
      if (stopped) return false;
      await audio.play();
      return true;
    } catch {
      fail();
      return false;
    }
  }
  const voice = { stop: () => finish(), update, started: begin() };
  voices.set(slot, voice);
  return voice;
}

let ringing = false;
export function previewSound(cue: Cue, done?: Feedback) {
  if (ringing) {
    done?.("Un appel est en cours de sonnerie.");
    return;
  }
  return play("preview", cue, done)?.stop;
}
export async function testSelectedOutput() {
  if (ringing) return false;
  return play("preview", "notice", undefined, Infinity, true)?.started ?? false;
}
export function startCallRinging(mode: CallMode, expires: number) {
  if (!Number.isFinite(expires) || expires <= Date.now()) return;
  ringing = true;
  voices.get("preview")?.stop();
  const delay = mode === "incoming" ? 4200 : mode === "outgoing" ? 3200 : 5200;
  let next: number;
  let stopped = false;
  function stop() {
    if (stopped) return;
    stopped = true;
    ringing = false;
    window.clearTimeout(next);
    voices.get("calls")?.stop();
  }
  function tick() {
    const left = expires - Date.now();
    if (left <= 0) {
      stop();
      return;
    }
    play(
      "calls",
      mode === "incoming" ? selectedRing() : mode,
      undefined,
      expires,
    );
    next = window.setTimeout(tick, Math.min(delay, left));
  }
  tick();
  return stop;
}

let lastNavigationSoundAt = -Infinity;
export function playNotificationSound() {
  if (!voices.has("calls")) play("receive", "notice");
}
export function playMessageSendSound() {
  play("send", "send");
}
export function playNavigationSound() {
  const now = Date.now();
  if (now - lastNavigationSoundAt < 140) return;
  lastNavigationSoundAt = now;
  play("nav", "nav");
}
export function playSuccessSound() {
  play("voice", "success");
}
export function playVoiceStartSound() {
  play("voice", "start");
}
export function playVoiceStopSound() {
  play("voice", "stop");
}
