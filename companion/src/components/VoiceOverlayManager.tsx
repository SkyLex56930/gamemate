import { invoke } from "@tauri-apps/api/core";
import { register, unregister } from "@tauri-apps/plugin-global-shortcut";
import { useEffect, useMemo, useState, useRef } from "react";

import { controller, status, type Live } from "../overlay/controller";
import { enabled, changed, shortcut } from "../overlay/protocol";
import { usePlayer } from "../lib/journey";
import type { DirectVoiceOverlaySnapshot } from "./DirectCallManager";
import type { VoiceSessionSnapshot } from "./SquadVoiceRoom";
import {
  globalVoiceCommandEvent,
  readVoiceOverlaySettings,
  voiceOverlaySettingsEvent,
  type VoiceOverlaySettings,
  type VoiceOverlaySnapshot,
} from "../lib/voiceOverlay";

type Props = {
  navigate: Live["navigate"];
  squadSession: VoiceSessionSnapshot | null;
  directSession: DirectVoiceOverlaySnapshot | null;
};

const isTauri = typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;
let shortcutRegistrationQueue = Promise.resolve();

export default function VoiceOverlayManager({ squadSession, directSession, navigate }: Props) {
  const player = usePlayer();
  const user = player?.user;
  const [version, rerender] = useState(0);
  const interactive = useMemo(() => !!user && enabled(user), [user, version]);
  const host = useRef<ReturnType<typeof controller> | null>(null);
  const live = useRef<Live>({ navigate, progress: null, voice: null });
  const [settings, setSettings] = useState<VoiceOverlaySettings>(readVoiceOverlaySettings);
  const [temporarilyHidden, setTemporarilyHidden] = useState(false);

  useEffect(() => {
    const handleSettings = (event: Event) => {
      setSettings((event as CustomEvent<VoiceOverlaySettings>).detail ?? readVoiceOverlaySettings());
      setTemporarilyHidden(false);
    };
    const onChanged = () => rerender((n) => n + 1);
    window.addEventListener(changed, onChanged);
    window.addEventListener(voiceOverlaySettingsEvent, handleSettings);
    return () => {
      window.removeEventListener(changed, onChanged);
      window.removeEventListener(voiceOverlaySettingsEvent, handleSettings);
    };
  }, []);

  useEffect(() => {
    if (!isTauri) return;
    if (interactive && user) {
      let disposed = false,
        registered = false;
      const game = controller(user, () => live.current);
      host.current = game;
      let pressed = false;
      shortcutRegistrationQueue = shortcutRegistrationQueue.then(async () => {
        if (disposed) return;
        try {
          await register(shortcut, (event) => {
            if (disposed) return;
            if (event.state === "Released") {
              pressed = false;
              return;
            }
            if (!pressed) {
              pressed = true;
              game.toggle();
            }
          });
          registered = true;
          status("");
        } catch {
          if (!disposed) status("Maj + F2 est déjà utilisé. Libère ce raccourci puis réactive l’overlay.");
        }
      });
      return () => {
        disposed = true;
        host.current = null;
        game.destroy();
        shortcutRegistrationQueue = shortcutRegistrationQueue.then(async () => {
          if (registered) await unregister(shortcut).catch(() => undefined);
        });
      };
    }
    const shortcuts = [settings.muteShortcut, settings.deafenShortcut, settings.visibilityShortcut];
    let disposed = false;

    shortcutRegistrationQueue = shortcutRegistrationQueue.then(async () => {
      if (disposed) return;
      try {
        await register(shortcuts, (event) => {
          if (event.state !== "Pressed") return;
          if (event.shortcut === settings.visibilityShortcut) {
            setTemporarilyHidden((hidden) => !hidden);
            return;
          }
          window.dispatchEvent(
            new CustomEvent(globalVoiceCommandEvent, {
              detail: { action: event.shortcut === settings.muteShortcut ? "toggle-mute" : "toggle-deafen" },
            }),
          );
        });
        if (disposed) await unregister(shortcuts).catch(() => undefined);
      } catch (error) {
        if (!disposed) console.error("HUSHBACK global voice shortcuts:", error);
      }
    });
    return () => {
      disposed = true;
      shortcutRegistrationQueue = shortcutRegistrationQueue.then(() =>
        unregister(shortcuts).catch(() => undefined),
      );
    };
  }, [settings, interactive, user]);

  const snapshot = useMemo<VoiceOverlaySnapshot | null>(() => {
    if (directSession) return directSession;
    if (!squadSession?.joined) return null;
    return {
      kind: "squad",
      title: squadSession.channelName,
      participants: squadSession.participants,
    };
  }, [directSession, squadSession]);

  useEffect(() => {
    if (!isTauri) return;
    const visibleSnapshot = !interactive && settings.enabled && !temporarilyHidden ? snapshot : null;
    void invoke("sync_voice_overlay", { snapshot: visibleSnapshot }).catch((error) => {
      console.error("HUSHBACK voice overlay:", error);
    });
  }, [interactive, settings.enabled, snapshot, temporarilyHidden]);

  const stats = player?.stats;
  live.current.navigate = navigate;
  useEffect(() => {
    const voice =
      directSession ??
      (squadSession?.joined
        ? {
            kind: "squad" as const,
            sessionId: squadSession.channelId,
            deafened: squadSession.deafened,
            title: squadSession.channelName,
            participants: squadSession.participants,
          }
        : null);
    live.current = {
      navigate: live.current.navigate,
      voice: voice?.participants.some((p) => p.self && p.id === user) ? voice : null,
      progress: stats ? { xp: stats.xp, week: stats.week, target: stats.target, days: stats.days } : null,
    };
    host.current?.post();
  }, [stats, directSession, squadSession, user]);
  return null;
}
