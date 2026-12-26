import type { VoiceOverlaySnapshot } from "../lib/voiceOverlay";

export const enableKey = (user: string) => "hb-game-overlay-enabled-" + user;
export const prefsKey = (user: string) => "hb-game-overlay-prefs-" + user;
export const changed = "hb-overlay-setting",
  test = "hb-overlay-test",
  feedback = "hb-overlay-status";
export const commands = "hb-overlay-action",
  updates = "hb-overlay-update";
export const shortcut = "Shift+F2";
export function enabled(user?: string) {
  return !!user && localStorage.getItem(enableKey(user)) === "true";
}
export type Progress = { xp: number; week: number; days: number; target: number };
export type Friend = {
  id: string;
  name: string;
  avatar: string | null;
  status: string;
  online: boolean;
  thread: string | null;
  invited: boolean;
};
export type Invitation = {
  id: string;
  from: string;
  name: string;
  game: string | null;
  avatar: string | null;
};
export type Chat = { id: string; messages: { id: string; body: string; mine: boolean; at: string }[] };
export type Social = { friends: Friend[]; invitations: Invitation[]; canInvite: boolean };
export type GameVoice = VoiceOverlaySnapshot & { sessionId: string; deafened: boolean };
export type Model = {
  token: string;
  user: string;
  mode: "open" | "pin";
  progress: Progress | null;
  voice: GameVoice | null;
  social: Social | null;
  chat: Chat | null;
  error: string;
  pending: boolean;
};
export type Action =
  | { type: "ready" | "painted" | "close" | "refresh" }
  | { type: "resume"; voice: boolean; xp: boolean }
  | { type: "navigate"; page: "squads" | "friends" | "messages" | "profile" }
  | { type: "voice"; id: string; action: "toggle-mute" | "toggle-deafen" | "leave" }
  | { type: "invite" | "chat"; id: string }
  | { type: "respond"; id: string; accept: boolean }
  | { type: "send"; id: string; body: string };
export type Request = Action & { token: string; mode: Model["mode"] };
