// The public studio is a sandbox. Its controls never change a player's account or device settings.
const effects = {
  outgoing: ["incoming-call", 0.68, 0.42],
  offline: ["incoming-call", 0.6, 0.3],
  notice: ["notification-bell", 1, 1],
  send: ["message-send", 1, 1],
  start: ["voice-start", 0.76, 0.58],
  stop: ["voice-stop", 0.72, 0.52],
  success: ["success", 0.72, 0.62],
  nav: ["ui-navigate", 0.5, 0.32],
} as const;
type Cue = "ring" | "aurora" | "classic" | keyof typeof effects;
export type Preview = { stop: () => void; setVolume: (level: number) => void };
export function createPreview(
  id: Cue,
  classic: boolean,
  level: number,
  end: (failed: boolean) => void,
): Preview {
  const effect =
    id === "ring" || id === "aurora" || id === "classic" ? null : effects[id];
  const file =
    id === "classic"
      ? "notification-bell"
      : effect && classic
        ? effect[0]
        : "prism/" + id;
  const gain = effect ? effect[classic ? 2 : 1] : 1;
  const player = new Audio("/sounds/" + file + ".wav");
  let done = false;
  function finish(failed = false) {
    if (done) return;
    done = true;
    player.onerror = player.onended = null;
    player.pause();
    end(failed);
  }
  const setVolume = (v: number) => {
    player.volume = Math.min(1, Math.max(0, (v / 100) * gain));
  };
  setVolume(level);
  if (classic && id === "offline") player.playbackRate = 0.76;
  player.onerror = () => finish(true);
  player.onended = () => finish();
  void player.play().catch(() => finish(true));
  return { stop: () => finish(), setVolume };
}
