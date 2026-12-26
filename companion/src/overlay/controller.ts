import { invoke } from "@tauri-apps/api/core";
import { emitTo, listen } from "@tauri-apps/api/event";
import { supabase } from "../lib/supabase";
import { allowed, readChat, readSocial, send } from "./social";
import {
  commands,
  feedback,
  test,
  updates,
  type GameVoice,
  type Model,
  type Progress,
  type Request,
} from "./protocol";

export type Live = {
  voice: GameVoice | null;
  progress: Progress | null;
  navigate: (page: "friends" | "squads" | "messages" | "profile") => void;
};
const target = { kind: "WebviewWindow", label: "main" } as const;
export function status(message: string) {
  document.documentElement.dataset.overlayStatus = message;
  window.dispatchEvent(new CustomEvent(feedback, { detail: message }));
}
let nativeQueue = Promise.resolve();
function native(mode: string) {
  const operation = nativeQueue.then(() => invoke<void>("game_overlay_mode", { mode }));
  nativeQueue = operation.catch(() => undefined);
  return operation;
}

export function controller(user: string, live: () => Live) {
  let model: Model | null = null,
    disposed = false,
    preparing = false,
    presented = false;
  let followVoice = false,
    followXP = false,
    peer = "",
    revision = 0,
    timer = 0,
    deadline = 0;
  let loading = false,
    writing = false;
  function post() {
    if (preparing || disposed || !model) return;
    const { mode } = model;
    const { progress, voice } = live();
    const data = {
      ...model,
      progress: mode === "open" || followXP ? progress : null,
      voice: mode === "open" || followVoice ? voice : null,
    };
    if (mode === "pin" && !data.voice && !data.progress) {
      close("return");
      return;
    }
    void emitTo("game-overlay", updates, data).catch(fail);
  }
  function stop() {
    revision++;
    clearTimeout(deadline);
    clearInterval(timer);
    peer = "";
    loading = false;
    writing = false;
  }
  function close(mode = "hide") {
    stop();
    model = null;
    preparing = false;
    presented = false;
    void native(mode).catch(() => status("Impossible de fermer l’overlay."));
    void emitTo("game-overlay", updates, null).catch(() => undefined);
  }
  function fail() {
    if (!disposed && model) {
      close();
      status("L’overlay n’a pas pu s’ouvrir. Reviens dans le jeu et réessaie avec Maj + F2.");
    }
  }
  function waitForPaint() {
    clearTimeout(deadline);
    presented = false;
    deadline = window.setTimeout(fail, 8000);
    post();
  }
  async function refresh() {
    if (model?.mode !== "open" || loading || writing) return;
    const ticket = ++revision,
      selected = peer;
    loading = true;
    try {
      const social = await readSocial(user);
      if (ticket !== revision || !model) return;
      const friend = social.friends.find((f) => f.id === selected);
      const chat = friend ? await readChat(user, friend) : null;
      if (ticket !== revision || !model) return;
      if (!friend) peer = "";
      Object.assign(model, { social, chat, error: "" });
    } catch {
      if (ticket !== revision || !model) return;
      Object.assign(model, {
        social: null,
        chat: null,
        error: "Amis indisponibles. Réessaie dans un instant.",
      });
    } finally {
      if (ticket === revision) {
        loading = false;
        post();
      }
    }
  }
  async function open() {
    if (disposed || preparing) return;
    if (model?.mode === "open") {
      if (!presented) {
        close("return");
        return;
      }
      void emitTo("game-overlay", "hb-overlay-resume", model.token).catch(fail);
      return;
    }
    stop();
    preparing = true;
    const token = crypto.randomUUID();
    model = {
      token,
      user,
      mode: "open",
      voice: null,
      progress: null,
      social: null,
      chat: null,
      error: "",
      pending: false,
    };
    try {
      await native("prepare");
      if (disposed || model?.token !== token) return;
      preparing = false;
      waitForPaint();
      void refresh();
      timer = window.setInterval(refresh, 12000);
    } catch {
      fail();
    }
  }
  async function write(r: Extract<Request, { type: "send" | "respond" | "chat" | "invite" }>) {
    if (writing || !model?.social || r.type === "chat") return;
    const friend = model.social.friends.find((f) => f.id === r.id);
    const invitation = model.social.invitations.some((i) => i.id === r.id);
    if (r.type === "respond" ? !invitation : !friend) return;
    if (r.type === "invite" && (!model.social.canInvite || friend?.invited)) return;
    if (r.type === "send" && (r.id !== model.chat?.id || !r.body.trim() || r.body.length > 1000)) return;
    const ticket = ++revision;
    const valid = () => !disposed && model?.mode === "open" && model.token === r.token && ticket === revision;
    loading = false;
    writing = true;
    model.pending = true;
    post();
    let ok = false;
    try {
      if (r.type === "respond") {
        const res = await supabase.rpc("respond_to_squad_invite", { p_invite_id: r.id, p_accept: r.accept });
        if (res.error) throw Error();
      } else if (friend) {
        if (!(await allowed([friend.id])).length || !valid()) throw Error();
        if (r.type === "send") await send(friend, r.body.trim(), valid);
        else if (
          (await supabase.rpc("invite_to_squad", { p_recipient_id: friend.id, p_game_id: null })).error
        )
          throw Error();
      }
      ok = true;
    } catch {
      /* No automatic retries of user actions. */
    }
    if (!valid() || !model) return;
    writing = false;
    model.pending = false;
    void emitTo("game-overlay", "hb-overlay-result", { token: r.token, ok, id: r.id, type: r.type }).catch(
      () => undefined,
    );
    post();
    await refresh();
  }
  function dispatch(r: Request) {
    if (disposed || !model || !r) return;
    if (r.type === "ready") {
      post();
      return;
    }
    if (r.token !== model.token || r.mode !== model.mode || preparing) return;
    if (r.type === "painted" && !presented) {
      presented = true;
      clearTimeout(deadline);
      void native(model.mode).catch(fail);
      return;
    }
    if (!presented || model.mode !== "open") return;
    switch (r.type) {
      case "close":
        close("return");
        break;
      case "resume":
        stop();
        followVoice = !!r.voice;
        followXP = !!r.xp;
        model = { ...model, mode: "pin", social: null, chat: null, error: "", pending: false };
        waitForPaint();
        break;
      case "navigate":
        if (["friends", "squads", "messages", "profile"].includes(r.page)) {
          close("main");
          live().navigate(r.page);
        }
        break;
      case "voice": {
        const v = live().voice;
        if (!v || r.id !== v.sessionId || !["toggle-mute", "toggle-deafen", "leave"].includes(r.action))
          return;
        const direct = v.kind === "direct";
        window.dispatchEvent(
          new CustomEvent(direct ? "hb-direct-command" : "gamemate:voice-command", {
            detail: { action: r.action, [direct ? "callId" : "channelId"]: v.sessionId },
          }),
        );
        break;
      }
      case "refresh":
        void refresh();
        break;
      case "chat":
        if (writing || (r.id && !model.social?.friends.some((f) => f.id === r.id))) return;
        peer = r.id;
        model.chat = null;
        revision++;
        loading = false;
        post();
        void refresh();
        break;
      case "send":
      case "respond":
      case "invite":
        void write(r);
        break;
    }
  }
  const action = listen<Request>(commands, (e) => dispatch(e.payload), { target });
  const dismiss = listen(
    "hb-overlay-dismiss",
    () => {
      if (model) close();
    },
    { target },
  );
  const ready = Promise.all([action, dismiss]);
  const toggle = () => {
    void ready.then(open).catch(() => status("Overlay indisponible. Relance Companion."));
  };
  window.addEventListener(test, toggle);
  return {
    toggle,
    post,
    destroy() {
      disposed = true;
      window.removeEventListener(test, toggle);
      if (model) close();
      void ready.then((releases) => releases.forEach((fn) => fn())).catch(() => undefined);
    },
  };
}
