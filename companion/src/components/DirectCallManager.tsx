import { bindOfferedMedia } from "../lib/offeredMedia";
import { useCallback, useEffect, useRef, useState } from "react";
import type { RealtimeChannel, Session } from "@supabase/supabase-js";
import { supabase } from "../lib/supabase";
import { startCallRinging } from "../lib/audio";
import { prepareNativeNotifications, showIncomingCallNotification } from "../lib/nativeNotifications";
import {
  applyPreferredOutput,
  createMicrophoneConstraints,
  friendlyMediaError,
  readAudioDevicePreferences,
} from "../lib/mediaDevices";
import {
  createRtcConfig,
  supportsScreenShare,
  supportsVideoCalls,
  supportsVoiceCalls,
} from "../lib/webrtc";
import { DirectCallPanel, CallFeedbackModal, CallNotice } from "./DirectCallPanel";
import type { VoiceOverlaySnapshot } from "../lib/voiceOverlay";

export type DirectVoiceOverlaySnapshot = VoiceOverlaySnapshot & {sessionId: string; deafened: boolean};

type DirectCallStatus = "ringing" | "active" | "declined" | "missed" | "cancelled" | "ended";
type MediaMode = "audio" | "video";

export type DirectCall = {
  id: string;
  caller_id: string;
  callee_id: string;
  status: DirectCallStatus;
  media_mode: MediaMode;
  started_at: string;
  expires_at: string;
  answered_at: string | null;
  ended_at: string | null;
  ended_by: string | null;
  other_user_id: string;
  other_display_name: string | null;
  other_username: string | null;
  other_avatar_url: string | null;
  recipient_online_at_start: boolean;
  feedback_submitted: boolean;
};

type DirectCallSignal = {
  from: string;
  to: string;
  kind: "offer" | "answer" | "ice" | "leave";
  description?: RTCSessionDescriptionInit;
  candidate?: RTCIceCandidateInit;
};

type DirectMediaState = {
  user_id?: string;
  muted?: boolean;
  camera?: boolean;
  screen?: boolean;
};

type StartCallDetail = {
  userId: string;
  mode?: MediaMode;
  requestId?: string;
};

type Props = {
  dock?: HTMLDivElement | null;
  session: Session | null;
  squadVoiceActive: boolean;
  onOpenMessages: (userId: string) => void;
  currentDisplayName: string;
  currentAvatarUrl: string | null;
  onOverlayStateChange?: (snapshot: DirectVoiceOverlaySnapshot | null) => void;
};

export default function DirectCallManager({ dock, session, squadVoiceActive, onOpenMessages, currentDisplayName, currentAvatarUrl, onOverlayStateChange }: Props) {
  const [call, setCall] = useState<DirectCall | null>(null);
  const [muted, setMuted] = useState(false);
  const [deafened, setDeafened] = useState(false);
  const [cameraEnabled, setCameraEnabled] = useState(false);
  const [screenSharing, setScreenSharing] = useState(false);
  const [remoteMuted, setRemoteMuted] = useState(false);
  const [remoteCameraEnabled, setRemoteCameraEnabled] = useState(false);
  const [remoteScreenSharing, setRemoteScreenSharing] = useState(false);
  const [remoteStream, setRemoteStream] = useState<MediaStream | null>(null);
  const [localAudioStream, setLocalAudioStream] = useState<MediaStream | null>(null);
  const [localPreviewStream, setLocalPreviewStream] = useState<MediaStream | null>(null);
  const [connectionState, setConnectionState] = useState<RTCPeerConnectionState | "waiting">("waiting");
  const [elapsed, setElapsed] = useState(0);
  const [ringRemaining, setRingRemaining] = useState(30);
  const [busy, setBusy] = useState(false);
  const [mediaBusy, setMediaBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [feedbackCall, setFeedbackCall] = useState<DirectCall | null>(null);
  const [feedbackRating, setFeedbackRating] = useState(0);
  const [feedbackTags, setFeedbackTags] = useState<string[]>([]);
  const [feedbackComment, setFeedbackComment] = useState("");
  const [feedbackBusy, setFeedbackBusy] = useState(false);
  const [feedbackError, setFeedbackError] = useState("");

  const channelRef = useRef<RealtimeChannel | null>(null);
  const peerRef = useRef<RTCPeerConnection | null>(null);
  const pendingOffer = useRef<RTCPeerConnection | null>(null);
  const audioTransceiverRef = useRef<RTCRtpTransceiver | null>(null);
  const videoTransceiverRef = useRef<RTCRtpTransceiver | null>(null);
  const localStreamRef = useRef<MediaStream | null>(null);
  const remoteStreamRef = useRef<MediaStream | null>(null);
  const cameraTrackRef = useRef<MediaStreamTrack | null>(null);
  const screenStreamRef = useRef<MediaStream | null>(null);
  const pendingIceRef = useRef<RTCIceCandidateInit[]>([]);
  const mutedRef = useRef(false);
  const deafenedRef = useRef(false);
  const cameraEnabledRef = useRef(false);
  const screenSharingRef = useRef(false);
  const autoCameraRef = useRef(false);
  const callRef = useRef<DirectCall | null>(null);
  const clearTimerRef = useRef<number | null>(null);
  const disconnectTimerRef = useRef<number | null>(null);
  const nativeNotifiedCallRef = useRef<string | null>(null);

  const userId = session?.user.id ?? null;
  const otherName = call?.other_display_name || call?.other_username || "Joueur HUSHBACK";
  const incoming = Boolean(call && userId && call.callee_id === userId);

  useEffect(() => {
    callRef.current = call;
  }, [call]);

  useEffect(() => {
    if (userId) void prepareNativeNotifications();
  }, [userId]);

  const stopMedia = useCallback(() => {
    if (disconnectTimerRef.current !== null) window.clearTimeout(disconnectTimerRef.current);
    disconnectTimerRef.current = null;
    if (channelRef.current) {
      void channelRef.current.untrack();
      void supabase.removeChannel(channelRef.current);
    }
    channelRef.current = null;
    if (peerRef.current) {
      peerRef.current.onconnectionstatechange = null;
      peerRef.current.ontrack = null;
      peerRef.current.onicecandidate = null;
      peerRef.current.close();
    }
    peerRef.current = null;
    audioTransceiverRef.current = null;
    videoTransceiverRef.current = null;
    pendingIceRef.current = [];
    screenStreamRef.current?.getTracks().forEach((track) => {
      track.onended = null;
      track.stop();
    });
    screenStreamRef.current = null;
    localStreamRef.current?.getTracks().forEach((track) => track.stop());
    localStreamRef.current = null;
    remoteStreamRef.current?.getTracks().forEach(track => { track.onended = null; track.stop(); });
    remoteStreamRef.current = null;
    cameraTrackRef.current = null;
    mutedRef.current = false;
    deafenedRef.current = false;
    cameraEnabledRef.current = false;
    screenSharingRef.current = false;
    autoCameraRef.current = false;
    setMuted(false);
    setDeafened(false);
    setCameraEnabled(false);
    setScreenSharing(false);
    setRemoteMuted(false);
    setRemoteCameraEnabled(false);
    setRemoteScreenSharing(false);
    setRemoteStream(null);
    setLocalAudioStream(null);
    setLocalPreviewStream(null);
    setConnectionState("waiting");
    setElapsed(0);
  }, []);

  const scheduleClear = useCallback((message: string) => {
    setNotice(message);
    if (clearTimerRef.current !== null) window.clearTimeout(clearTimerRef.current);
    clearTimerRef.current = window.setTimeout(() => {
      setCall(null);
      setNotice("");
      clearTimerRef.current = null;
    }, 4200);
  }, []);

  const loadCall = useCallback(async (callId: string) => {
    const { data, error } = await supabase.rpc("get_direct_call_details_v19", {
      p_call_id: callId,
    });

    if (error || !data) {
      console.error("HUSHBACK direct call details:", error);
      return;
    }

    const next = data as DirectCall;
    // A previous end-of-call banner must never dismiss a new call.
    if (next.status === "ringing" || next.status === "active") {
      if (clearTimerRef.current !== null) {
        window.clearTimeout(clearTimerRef.current);
        clearTimerRef.current = null;
      }
      if (callRef.current?.id !== next.id) setNotice("");
    }
    const skippedKey = `gamemate-call-feedback-skipped:${next.id}`;
    if (
      next.status === "ended"
      && next.answered_at
      && !next.feedback_submitted
      && sessionStorage.getItem(skippedKey) !== "true"
    ) {
      setFeedbackCall(next);
      setFeedbackRating(0);
      setFeedbackTags([]);
      setFeedbackComment("");
      setFeedbackError("");
    }
    callRef.current = next;
    setCall(next);
    window.dispatchEvent(new Event("gamemate:direct-call-history-changed"));

    if (next.status === "declined") {
      stopMedia();
      scheduleClear("Appel refusé");
    } else if (next.status === "missed") {
      stopMedia();
      scheduleClear(next.callee_id === userId ? "Appel manqué" : "Aucune réponse");
    } else if (next.status === "cancelled") {
      stopMedia();
      scheduleClear("Appel annulé");
    } else if (next.status === "ended") {
      stopMedia();
      scheduleClear("Appel terminé");
    }
  }, [scheduleClear, stopMedia, userId]);

  const prepareMicrophone = useCallback(async () => {
    const current = localStreamRef.current;
    if (current?.getAudioTracks().length) return current;
    if (!supportsVoiceCalls()) throw new Error("webrtc_unavailable");

    const microphone = await navigator.mediaDevices.getUserMedia({
      audio: createMicrophoneConstraints(readAudioDevicePreferences()),
      video: false,
    });
    const stream = current ?? new MediaStream();
    microphone.getAudioTracks().forEach((track) => {
      track.enabled = !mutedRef.current;
      stream.addTrack(track);
    });
    localStreamRef.current = stream;
    setLocalAudioStream(new MediaStream(stream.getAudioTracks()));
    return stream;
  }, []);

  const sendBroadcast = useCallback((event: string, payload: unknown) => {
    if (!channelRef.current) return;
    void channelRef.current.send({ type: "broadcast", event, payload });
  }, []);

  const sendMediaState = useCallback(() => {
    if (!userId) return;
    sendBroadcast("direct-media-state", {
      user_id: userId,
      muted: mutedRef.current,
      camera: cameraEnabledRef.current,
      screen: screenSharingRef.current,
    } satisfies DirectMediaState);
  }, [sendBroadcast, userId]);

  const sendSignal = useCallback((signal: Omit<DirectCallSignal, "from">) => {
    if (!userId) return;
    sendBroadcast("direct-voice-signal", { ...signal, from: userId } satisfies DirectCallSignal);
  }, [sendBroadcast, userId]);

  const refreshLocalPreview = useCallback(() => {
    const screenTrack = screenStreamRef.current?.getVideoTracks()[0];
    if (screenTrack && screenSharingRef.current) {
      setLocalPreviewStream(new MediaStream([screenTrack]));
      return;
    }
    const cameraTrack = cameraTrackRef.current;
    setLocalPreviewStream(cameraTrack && cameraEnabledRef.current ? new MediaStream([cameraTrack]) : null);
  }, []);

  const prepareCamera = useCallback(async () => {
    if (!supportsVideoCalls()) throw new Error("webrtc_unavailable");
    let track = cameraTrackRef.current;
    if (!track || track.readyState === "ended") {
      const camera = await navigator.mediaDevices.getUserMedia({
        audio: false,
        video: {
          width: { ideal: 1280 },
          height: { ideal: 720 },
          frameRate: { ideal: 30, max: 60 },
        },
      });
      track = camera.getVideoTracks()[0] ?? null;
      if (!track) throw new DOMException("Aucune caméra détectée", "NotFoundError");
      const stream = localStreamRef.current ?? new MediaStream();
      stream.getVideoTracks().forEach((oldTrack) => {
        stream.removeTrack(oldTrack);
        oldTrack.stop();
      });
      stream.addTrack(track);
      localStreamRef.current = stream;
      cameraTrackRef.current = track;
    }
    cameraEnabledRef.current = true;
    setCameraEnabled(true);
    if (!screenSharingRef.current) await videoTransceiverRef.current?.sender.replaceTrack(track);
    refreshLocalPreview();
    sendMediaState();
    return track;
  }, [refreshLocalPreview, sendMediaState]);

  const prepareLocalMedia = useCallback(async (withCamera: boolean) => {
    await prepareMicrophone();
    if (!withCamera) return;
    try {
      await prepareCamera();
    } catch (error) {
      console.error("HUSHBACK camera:", error);
      setNotice(friendlyVideoError(error));
    }
  }, [prepareCamera, prepareMicrophone]);

  const ensurePeer = useCallback((activeCall: DirectCall) => {
    if (peerRef.current) return peerRef.current;

    const peer = new RTCPeerConnection(createRtcConfig());
    const stream = localStreamRef.current;
    const audioTrack = stream?.getAudioTracks()[0];
    const videoTrack = screenStreamRef.current?.getVideoTracks()[0]
      ?? (cameraEnabledRef.current ? cameraTrackRef.current : null);

    if (activeCall.caller_id === userId) {
      audioTransceiverRef.current = peer.addTransceiver(audioTrack ?? "audio", {
        direction: "sendrecv",
        ...(audioTrack && stream ? { streams: [stream] } : {}),
      });
      videoTransceiverRef.current = peer.addTransceiver(videoTrack ?? "video", {
        direction: "sendrecv",
        ...(videoTrack && stream ? { streams: [stream] } : {}),
      });
    }

    peer.onicecandidate = (event) => {
      if (!event.candidate) return;
      sendSignal({
        to: activeCall.other_user_id,
        kind: "ice",
        candidate: event.candidate.toJSON(),
      });
    };

    peer.ontrack = (event) => {
      const combined = remoteStreamRef.current ?? new MediaStream();
      if (!combined.getTracks().some((track) => track.id === event.track.id)) combined.addTrack(event.track);
      remoteStreamRef.current = combined;
      setRemoteStream(new MediaStream(combined.getTracks()));
      event.track.onended = () => {
        combined.removeTrack(event.track);
        setRemoteStream(combined.getTracks().length ? new MediaStream(combined.getTracks()) : null);
      };
    };

    peer.onconnectionstatechange = () => {
      setConnectionState(peer.connectionState);
      if (peer.connectionState === "disconnected") {
        if (disconnectTimerRef.current !== null) window.clearTimeout(disconnectTimerRef.current);
        disconnectTimerRef.current = window.setTimeout(() => {
          if (peer.connectionState === "disconnected") setNotice("Connexion à l’appel interrompue");
        }, 8000);
      } else if (peer.connectionState === "failed") {
        setNotice("Connexion à l’appel impossible");
        void supabase.rpc("end_direct_call_v16", { p_call_id: activeCall.id }).then(({ error }) => { if (error) console.error(error); });
      } else if (peer.connectionState === "connected" && disconnectTimerRef.current !== null) {
        window.clearTimeout(disconnectTimerRef.current);
        disconnectTimerRef.current = null;
      }
    };

    peerRef.current = peer;
    return peer;
  }, [sendSignal, userId]);

  const flushPendingIce = useCallback(async (peer: RTCPeerConnection) => {
    const queued = pendingIceRef.current;
    pendingIceRef.current = [];
    for (const candidate of queued) {
      try {
        await peer.addIceCandidate(candidate);
      } catch (error) {
        console.error("HUSHBACK direct call ICE:", error);
      }
    }
  }, []);

  const createOffer = useCallback(async (activeCall: DirectCall) => {
    const peer = ensurePeer(activeCall);
    if (peer.signalingState !== "stable" || peer.localDescription || pendingOffer.current === peer) return;
    pendingOffer.current = peer;
    try {
      const offer = await peer.createOffer();
      if (peerRef.current !== peer) return;
      await peer.setLocalDescription(offer);
      if (peerRef.current !== peer) return;
      sendSignal({
        to: activeCall.other_user_id,
        kind: "offer",
        description: { type: offer.type, sdp: offer.sdp },
      });
    } catch (error) {
      console.error("HUSHBACK direct call offer:", error);
      if (peerRef.current === peer) setNotice("La liaison de l’appel n’a pas pu être créée");
    } finally {
      if (pendingOffer.current === peer) pendingOffer.current = null;
    }
  }, [ensurePeer, sendSignal]);

  const handleSignal = useCallback(async (signal: DirectCallSignal) => {
    const activeCall = callRef.current;
    if (!activeCall || !userId || signal.to !== userId || signal.from !== activeCall.other_user_id) return;

    if (signal.kind === "leave") {
      setNotice("Ton ami a quitté l’appel");
      return;
    }

    const peer = ensurePeer(activeCall);
    try {
      if (signal.kind === "offer" && signal.description) {
        await peer.setRemoteDescription(signal.description);
        await flushPendingIce(peer);
        const media = await bindOfferedMedia(peer, localStreamRef.current?.getAudioTracks()[0] ?? null,
          screenStreamRef.current?.getVideoTracks()[0] ?? (cameraEnabledRef.current ? cameraTrackRef.current : null));
        if (peer !== peerRef.current) return;
        audioTransceiverRef.current = media.audio;
        videoTransceiverRef.current = media.video;
        const answer = await peer.createAnswer();
        await peer.setLocalDescription(answer);
        sendSignal({
          to: signal.from,
          kind: "answer",
          description: { type: answer.type, sdp: answer.sdp },
        });
      } else if (signal.kind === "answer" && signal.description) {
        await peer.setRemoteDescription(signal.description);
        await flushPendingIce(peer);
      } else if (signal.kind === "ice" && signal.candidate) {
        if (peer.remoteDescription) await peer.addIceCandidate(signal.candidate);
        else pendingIceRef.current = [...pendingIceRef.current, signal.candidate];
      }
    } catch (error) {
      console.error("HUSHBACK direct call signal:", error);
      setNotice("Erreur pendant la négociation de l’appel");
    }
  }, [ensurePeer, flushPendingIce, sendSignal, userId]);

  const connectMedia = useCallback(async (activeCall: DirectCall, withCamera = autoCameraRef.current) => {
    if (!userId || channelRef.current) return;

    try {
      await prepareLocalMedia(withCamera);
      if (channelRef.current || callRef.current?.id !== activeCall.id || callRef.current.status !== "active") return;
      const channel = supabase.channel(`direct-call:${activeCall.id}`, {
        config: {
          private: true,
          presence: { key: userId },
          broadcast: { self: false },
        },
      } as Parameters<typeof supabase.channel>[1]);
      channelRef.current = channel;

      channel
        .on("broadcast", { event: "direct-voice-signal" }, ({ payload }: { payload: unknown }) => {
          void handleSignal(payload as DirectCallSignal);
        })
        .on("broadcast", { event: "direct-media-state" }, ({ payload }: { payload: unknown }) => {
          const state = payload as DirectMediaState;
          if (state.user_id !== activeCall.other_user_id) return;
          if (typeof state.muted === "boolean") setRemoteMuted(state.muted);
          if (typeof state.camera === "boolean") setRemoteCameraEnabled(state.camera);
          if (typeof state.screen === "boolean") setRemoteScreenSharing(state.screen);
        })
        .on("broadcast", { event: "direct-voice-state" }, ({ payload }: { payload: unknown }) => {
          const state = payload as DirectMediaState;
          if (state.user_id === activeCall.other_user_id && typeof state.muted === "boolean") {
            setRemoteMuted(state.muted);
          }
        })
        .on("presence", { event: "sync" }, () => {
          const presence = channel.presenceState() as Record<string, Array<{ user_id?: string }>>;
          const present = new Set(Object.values(presence).flat().map((entry) => entry.user_id).filter(Boolean));
          if (!present.has(activeCall.other_user_id)) return;
          sendMediaState();
          if (activeCall.caller_id === userId) void createOffer(activeCall);
        })
        .subscribe(async (status, error) => {
          if (status === "SUBSCRIBED") {
            await channel.track({ user_id: userId, joined_at: new Date().toISOString() });
            sendMediaState();
          } else if (status === "CHANNEL_ERROR" || status === "TIMED_OUT") {
            console.error("HUSHBACK direct call channel:", error);
            setNotice("Connexion privée à l’appel impossible");
          }
        });
    } catch (error) {
      setNotice(error instanceof Error && error.message === "webrtc_unavailable"
        ? "Les appels ne sont pas disponibles sur cette version de Windows"
        : friendlyMediaError(error));
    }
  }, [createOffer, handleSignal, prepareLocalMedia, sendMediaState, userId]);

  const requestSquadVoiceExit = useCallback(() => {
    if (!squadVoiceActive) return;
    window.dispatchEvent(new CustomEvent("gamemate:voice-command", { detail: { action: "leave" } }));
  }, [squadVoiceActive]);

  const startCall = useCallback(async (calleeId: string, mode: MediaMode = "audio") => {
    if (!userId) {
      setNotice("Reconnecte-toi à HUSHBACK avant de lancer un appel");
      return;
    }
    if (busy) {
      setNotice("Un appel est déjà en préparation…");
      return;
    }
    if (callRef.current?.status === "ringing" || callRef.current?.status === "active") {
      setNotice("Termine l’appel en cours avant d’en lancer un autre");
      return;
    }

    setBusy(true);
    setNotice(mode === "video" ? "Préparation de l’appel vidéo…" : "Préparation de l’appel…");
    autoCameraRef.current = mode === "video";
    console.info("[HUSHBACK calls] start requested", { calleeId, mode });
    try {
      const { data, error } = await supabase.rpc("start_direct_call_v19", {
        p_callee_id: calleeId,
        p_media_mode: mode,
      });

      if (error || !data) {
        console.error("HUSHBACK start direct call:", error);
        setNotice(callError(error?.message));
        return;
      }

      console.info("[HUSHBACK calls] start accepted", { callId: (data as { id: string }).id });
      setNotice("");
      requestSquadVoiceExit();
      await loadCall((data as { id: string }).id);
    } catch (error) {
      console.error("HUSHBACK start direct call / unexpected:", error);
      setNotice("La demande d’appel a échoué. Vérifie ta connexion puis réessaie.");
    } finally {
      setBusy(false);
    }
  }, [busy, loadCall, requestSquadVoiceExit, userId]);

  const answerCall = useCallback(async (withCamera: boolean) => {
    if (!call || busy) return;
    setBusy(true);
    setNotice("");
    autoCameraRef.current = withCamera;
    try {
      await prepareLocalMedia(withCamera);
      requestSquadVoiceExit();
      const { data, error } = await supabase.rpc("respond_direct_call_v16", {
        p_call_id: call.id,
        p_accept: true,
      });
      if (error || !data) throw error ?? new Error("call_not_found");
      const status = (data as { status: DirectCallStatus }).status;
      if (status !== "active") {
        await loadCall(call.id);
      } else {
        const activeCall: DirectCall = { ...call, status: "active", answered_at: new Date().toISOString() };
        callRef.current = activeCall;
        setCall(activeCall);
        await connectMedia(activeCall, withCamera);
      }
    } catch (error) {
      stopMedia();
      setNotice(error instanceof DOMException
        ? friendlyMediaError(error)
        : callError((error as { message?: string } | null)?.message));
    } finally {
      setBusy(false);
    }
  }, [busy, call, connectMedia, loadCall, prepareLocalMedia, requestSquadVoiceExit, stopMedia]);

  const declineCall = useCallback(async () => {
    if (!call || busy) return;
    setBusy(true);
    const { error } = await supabase.rpc("respond_direct_call_v16", {
      p_call_id: call.id,
      p_accept: false,
    });
    setBusy(false);
    if (error) setNotice(callError(error.message));
    else await loadCall(call.id);
  }, [busy, call, loadCall]);

  const endCall = useCallback(async () => {
    const activeCall = callRef.current;
    if (!activeCall || busy) return;
    setBusy(true);
    sendSignal({ to: activeCall.other_user_id, kind: "leave" });
    const { error } = await supabase.rpc("end_direct_call_v16", {
      p_call_id: activeCall.id,
    });
    setBusy(false);
    if (error) setNotice(callError(error.message));
    else await loadCall(activeCall.id);
  }, [busy, loadCall, sendSignal]);

  const dismissFeedback = useCallback(() => {
    if (feedbackCall) sessionStorage.setItem(`gamemate-call-feedback-skipped:${feedbackCall.id}`, "true");
    setFeedbackCall(null);
    setFeedbackError("");
  }, [feedbackCall]);

  const toggleFeedbackTag = useCallback((tag: string) => {
    setFeedbackTags((current) => current.includes(tag)
      ? current.filter((value) => value !== tag)
      : [...current, tag]);
  }, []);

  const submitFeedback = useCallback(async () => {
    if (!feedbackCall || feedbackRating < 1 || feedbackBusy) return;
    setFeedbackBusy(true);
    setFeedbackError("");
    const { error } = await supabase.rpc("submit_direct_call_feedback_v19", {
      p_call_id: feedbackCall.id,
      p_rating: feedbackRating,
      p_issue_tags: feedbackTags,
      p_comment: feedbackComment.trim() || null,
    });
    setFeedbackBusy(false);

    if (error) {
      console.error("HUSHBACK call feedback:", error);
      setFeedbackError("Ton avis n’a pas pu être envoyé. Réessaie dans un instant.");
      return;
    }

    setFeedbackCall(null);
    setNotice("Merci, ton avis nous aide à améliorer les appels HUSHBACK.");
  }, [feedbackBusy, feedbackCall, feedbackComment, feedbackRating, feedbackTags]);

  const toggleMute = useCallback(() => {
    const next = !mutedRef.current;
    mutedRef.current = next;
    setMuted(next);
    localStreamRef.current?.getAudioTracks().forEach((track) => { track.enabled = !next; });
    sendBroadcast("direct-voice-state", { user_id: userId, muted: next });
    sendMediaState();
  }, [sendBroadcast, sendMediaState, userId]);

  const toggleDeafen = useCallback(() => {
    const next = !deafenedRef.current;
    deafenedRef.current = next;
    setDeafened(next);
  }, []);

  const localSpeaking = useSpeakingActivity(localAudioStream, Boolean(call?.status === "active" && !muted));
  const remoteSpeaking = useSpeakingActivity(remoteStream, Boolean(call?.status === "active" && !remoteMuted));

  useEffect(() => {
    if (!call || call.status !== "active") {
      onOverlayStateChange?.(null);
      return;
    }

    onOverlayStateChange?.({
      kind: "direct",
      sessionId: call.id,
      deafened,
      title: `Appel avec ${otherName}`,
      participants: [
        {
          id: userId ?? "self",
          name: currentDisplayName,
          avatarUrl: currentAvatarUrl,
          muted,
          speaking: localSpeaking,
          self: true,
        },
        {
          id: call.other_user_id,
          name: otherName,
          avatarUrl: call.other_avatar_url,
          muted: remoteMuted,
          speaking: remoteSpeaking,
          self: false,
        },
      ],
    });
  }, [call, currentAvatarUrl, currentDisplayName, deafened, localSpeaking, muted, onOverlayStateChange, otherName, remoteMuted, remoteSpeaking, userId]);

  useEffect(() => {
    const handleGlobalVoiceCommand = (event: Event) => {
      if (callRef.current?.status !== "active") return;
      const {action, callId} = (event as CustomEvent<{ action?: string; callId?: string }>).detail ?? {};
      if (callId && callId !== callRef.current.id) return;
      if (action === "leave" && callId) void endCall();
      if (action === "toggle-mute") toggleMute();
      if (action === "toggle-deafen") toggleDeafen();
    };
    window.addEventListener("gamemate:global-voice-command", handleGlobalVoiceCommand);
    window.addEventListener("hb-direct-command", handleGlobalVoiceCommand);
    return () => {
      window.removeEventListener("gamemate:global-voice-command", handleGlobalVoiceCommand);
      window.removeEventListener("hb-direct-command", handleGlobalVoiceCommand);
    };
  }, [endCall, toggleDeafen, toggleMute]);

  const toggleCamera = useCallback(async () => {
    if (mediaBusy) return;
    setMediaBusy(true);
    try {
      const track = cameraTrackRef.current;
      if (!track || track.readyState === "ended") {
        await prepareCamera();
      } else {
        const next = !cameraEnabledRef.current;
        track.enabled = next;
        cameraEnabledRef.current = next;
        setCameraEnabled(next);
        if (!screenSharingRef.current) await videoTransceiverRef.current?.sender.replaceTrack(next ? track : null);
        refreshLocalPreview();
        sendMediaState();
      }
    } catch (error) {
      setNotice(friendlyVideoError(error));
    } finally {
      setMediaBusy(false);
    }
  }, [mediaBusy, prepareCamera, refreshLocalPreview, sendMediaState]);

  const stopScreenShare = useCallback(async () => {
    const stream = screenStreamRef.current;
    screenStreamRef.current = null;
    screenSharingRef.current = false;
    setScreenSharing(false);
    stream?.getTracks().forEach((track) => {
      track.onended = null;
      track.stop();
    });
    const cameraTrack = cameraEnabledRef.current ? cameraTrackRef.current : null;
    await videoTransceiverRef.current?.sender.replaceTrack(cameraTrack);
    refreshLocalPreview();
    sendMediaState();
  }, [refreshLocalPreview, sendMediaState]);

  const startScreenShare = useCallback(async () => {
    if (mediaBusy || !supportsScreenShare()) return;
    setMediaBusy(true);
    try {
      const display = await navigator.mediaDevices.getDisplayMedia({
        video: { frameRate: { ideal: 30, max: 60 } },
        audio: false,
      });
      const track = display.getVideoTracks()[0];
      if (!track) throw new DOMException("Aucun écran sélectionné", "NotFoundError");
      screenStreamRef.current?.getTracks().forEach((oldTrack) => oldTrack.stop());
      screenStreamRef.current = display;
      screenSharingRef.current = true;
      setScreenSharing(true);
      await videoTransceiverRef.current?.sender.replaceTrack(track);
      track.onended = () => { void stopScreenShare(); };
      refreshLocalPreview();
      sendMediaState();
    } catch (error) {
      if (!(error instanceof DOMException && error.name === "NotAllowedError")) {
        setNotice(friendlyScreenError(error));
      }
    } finally {
      setMediaBusy(false);
    }
  }, [mediaBusy, refreshLocalPreview, sendMediaState, stopScreenShare]);

  useEffect(() => {
    const onStartCall = (event: Event) => {
      const detail = (event as CustomEvent<StartCallDetail>).detail;
      if (!detail?.userId) return;
      window.dispatchEvent(new CustomEvent("gamemate:direct-call-ack", {
        detail: { requestId: detail.requestId },
      }));
      void startCall(detail.userId, detail.mode ?? "audio");
    };
    window.addEventListener("gamemate:start-direct-call", onStartCall);
    return () => window.removeEventListener("gamemate:start-direct-call", onStartCall);
  }, [startCall]);

  useEffect(() => {
    if (!userId) {
      const timer = window.setTimeout(() => {
        stopMedia();
        setCall(null);
      }, 0);
      return () => window.clearTimeout(timer);
    }

    let active = true;
    const refreshFromChange = (payload: { new?: unknown; old?: unknown }) => {
      const row = (payload.new || payload.old) as { id?: string };
      if (row.id) void loadCall(row.id);
    };

    async function restoreOpenCall() {
      await supabase.rpc("expire_my_direct_calls_v16");
      const { data } = await supabase
        .from("direct_calls")
        .select("id, status, started_at")
        .or(`caller_id.eq.${userId},callee_id.eq.${userId}`)
        .in("status", ["ringing", "active"])
        .order("started_at", { ascending: false })
        .limit(1);
      if (active && data?.[0]?.id) await loadCall(data[0].id);
    }

    void restoreOpenCall();

    const callerChannel = supabase
      .channel(`direct-call-caller:${userId}`)
      .on("postgres_changes", {
        event: "*", schema: "public", table: "direct_calls", filter: `caller_id=eq.${userId}`,
      }, refreshFromChange)
      .subscribe();
    const calleeChannel = supabase
      .channel(`direct-call-callee:${userId}`)
      .on("postgres_changes", {
        event: "*", schema: "public", table: "direct_calls", filter: `callee_id=eq.${userId}`,
      }, refreshFromChange)
      .subscribe();

    return () => {
      active = false;
      void supabase.removeChannel(callerChannel);
      void supabase.removeChannel(calleeChannel);
    };
  }, [loadCall, stopMedia, userId]);

  useEffect(() => {
    if (!call || call.status !== "ringing") return;
    const delay = Math.max(0, new Date(call.expires_at).getTime() - Date.now());
    const updateCountdown = () => {
      setRingRemaining(Math.max(0, Math.ceil((new Date(call.expires_at).getTime() - Date.now()) / 1000)));
    };
    updateCountdown();
    const countdown = window.setInterval(updateCountdown, 500);
    const timer = window.setTimeout(async () => {
      await supabase.rpc("expire_my_direct_calls_v16");
      await loadCall(call.id);
    }, delay + 250);
    return () => {
      window.clearTimeout(timer);
      window.clearInterval(countdown);
    };
  }, [call, loadCall]);

  const ringMode = !call || !userId || busy || call.status !== "ringing" ? null
    : incoming ? "incoming"
    : call.caller_id !== userId ? null
    : call.recipient_online_at_start ? "outgoing" : "offline";

  useEffect(() => {
    if (!ringMode || !call?.expires_at) return;
    return startCallRinging(ringMode, Date.parse(call.expires_at));
  }, [call?.id, call?.expires_at, ringMode]);

  useEffect(() => {
    if (!call || call.status !== "ringing" || !incoming) return;
    if (nativeNotifiedCallRef.current === call.id) return;
    nativeNotifiedCallRef.current = call.id;
    void showIncomingCallNotification({ callerName: otherName, mode: call.media_mode });
  }, [call, incoming, otherName]);

  useEffect(() => {
    const id = call?.id;
    if (!id || call?.status !== "active") return;
    const pulse = async () => {
      const { data } = await supabase.rpc("heartbeat_direct_call_v22", { p_call_id: id });
      if (data && data !== "active" && callRef.current?.id === id) await loadCall(id);
    };
    void pulse();
    const timer = window.setInterval(() => void pulse(), 15000);
    return () => window.clearInterval(timer);
  }, [call?.id, call?.status, loadCall]);

  useEffect(() => {
    if (!call || call.status !== "active") return;
    void connectMedia(call);
    const origin = call.answered_at ? new Date(call.answered_at).getTime() : Date.now();
    const update = () => setElapsed(Math.max(0, Math.floor((Date.now() - origin) / 1000)));
    update();
    const timer = window.setInterval(update, 1000);
    return () => window.clearInterval(timer);
  }, [call, connectMedia]);

  useEffect(() => () => {
    if (clearTimerRef.current !== null) window.clearTimeout(clearTimerRef.current);
    stopMedia();
  }, [stopMedia]);

  useEffect(() => {
    if (call || !notice) return;
    const timer = window.setTimeout(() => setNotice(""), 5000);
    return () => window.clearTimeout(timer);
  }, [call, notice]);

  const feedbackLayer = feedbackCall ? (
    <CallFeedbackModal
      call={feedbackCall}
      rating={feedbackRating}
      tags={feedbackTags}
      comment={feedbackComment}
      busy={feedbackBusy}
      error={feedbackError}
      onRating={setFeedbackRating}
      onToggleTag={toggleFeedbackTag}
      onComment={setFeedbackComment}
      onSubmit={() => void submitFeedback()}
      onDismiss={dismissFeedback}
    />
  ) : null;

  const live = call?.status === "ringing" || call?.status === "active";
  return (
    <>
      {/* Keep audio mounted when moving the controls or hiding the video. */}
      {remoteStream && call ? <DirectRemoteMedia stream={remoteStream} muted={deafened} video={false} /> : null}
      {call ? (
        <DirectCallPanel
          key={call.id}
          dock={dock}
          call={call}
          incoming={incoming}
          otherName={otherName}
          connectionState={connectionState}
          elapsed={elapsed}
          ringRemaining={ringRemaining}
          notice={notice}
          busy={busy}
          mediaBusy={mediaBusy}
          muted={muted}
          deafened={deafened}
          cameraEnabled={cameraEnabled}
          screenSharing={screenSharing}
          remoteCameraEnabled={remoteCameraEnabled}
          remoteScreenSharing={remoteScreenSharing}
          remoteMuted={remoteMuted}
          localSpeaking={localSpeaking}
          remoteSpeaking={remoteSpeaking}
          canVideo={supportsVideoCalls()}
          canShare={supportsScreenShare()}
          remoteVideo={<DirectRemoteMedia stream={remoteStream} muted video />}
          localPreview={localPreviewStream ? <LocalPreview stream={localPreviewStream} sharing={screenSharing} /> : null}
          onMessages={() => onOpenMessages(call.other_user_id)}
          onAnswer={(video) => void answerCall(video)}
          onDecline={() => void declineCall()}
          onHangup={() => void endCall()}
          onMute={toggleMute}
          onDeafen={toggleDeafen}
          onCamera={() => void toggleCamera()}
          onShare={() => void (screenSharing ? stopScreenShare() : startScreenShare())}
        />
      ) : notice ? <CallNotice message={notice} /> : null}
      {!live && feedbackLayer}
    </>
  );
}

function useSpeakingActivity(stream: MediaStream | null, enabled: boolean) {
  const [speaking, setSpeaking] = useState(false);

  useEffect(() => {
    if (!stream || !enabled || stream.getAudioTracks().length === 0) {
      setSpeaking(false);
      return undefined;
    }

    const context = new AudioContext();
    const analyser = context.createAnalyser();
    analyser.fftSize = 512;
    analyser.smoothingTimeConstant = 0.68;
    const source = context.createMediaStreamSource(new MediaStream(stream.getAudioTracks()));
    source.connect(analyser);
    const samples = new Uint8Array(analyser.fftSize);
    let frame = 0;
    let lastSpeaking = false;
    let lastChange = 0;

    const measure = (timestamp: number) => {
      analyser.getByteTimeDomainData(samples);
      let energy = 0;
      for (const sample of samples) {
        const normalized = (sample - 128) / 128;
        energy += normalized * normalized;
      }
      const nextSpeaking = Math.sqrt(energy / samples.length) > 0.035;
      if (nextSpeaking !== lastSpeaking && timestamp - lastChange > 220) {
        lastSpeaking = nextSpeaking;
        lastChange = timestamp;
        setSpeaking(nextSpeaking);
      }
      frame = requestAnimationFrame(measure);
    };
    frame = requestAnimationFrame(measure);

    return () => {
      cancelAnimationFrame(frame);
      source.disconnect();
      void context.close();
      setSpeaking(false);
    };
  }, [enabled, stream]);

  return speaking;
}

function DirectRemoteMedia({ stream, muted, video }: { stream: MediaStream | null; muted: boolean; video: boolean }) {
  const ref = useRef<HTMLMediaElement | null>(null);

  useEffect(() => {
    const media = ref.current;
    if (!media || !stream) return undefined;
    media.srcObject = new MediaStream(video ? stream.getVideoTracks() : stream.getAudioTracks());
    void applyPreferredOutput(media).then(() => media.play()).catch(() => undefined);
    const updateOutput = () => void applyPreferredOutput(media).catch(() => undefined);
    window.addEventListener("gamemate-audio-devices-changed", updateOutput);
    return () => {
      window.removeEventListener("gamemate-audio-devices-changed", updateOutput);
      media.pause();
      media.srcObject = null;
    };
  }, [stream, video]);

  useEffect(() => {
    if (ref.current) ref.current.muted = muted;
  }, [muted]);

  return video
    ? <video ref={(node) => { ref.current = node; }} className="hb-call-remote" muted autoPlay playsInline />
    : <audio ref={(node) => { ref.current = node; }} autoPlay />;
}

function LocalPreview({ stream, sharing }: { stream: MediaStream; sharing: boolean }) {
  const ref = useRef<HTMLVideoElement | null>(null);
  useEffect(() => {
    const video = ref.current;
    if (!video) return undefined;
    video.srcObject = stream;
    void video.play().catch(() => undefined);
    return () => {
      video.pause();
      video.srcObject = null;
    };
  }, [stream]);
  return (
    <div className="hb-call-local">
      <video ref={ref} autoPlay muted playsInline />
      <span>{sharing ? "Ton écran" : "Toi"}</span>
    </div>
  );
}

function friendlyVideoError(error: unknown) {
  if (error instanceof DOMException) {
    if (error.name === "NotAllowedError" || error.name === "SecurityError") return "Accès à la caméra refusé dans les paramètres Windows";
    if (error.name === "NotFoundError" || error.name === "DevicesNotFoundError") return "Aucune caméra compatible n’a été détectée";
    if (error.name === "NotReadableError" || error.name === "TrackStartError") return "La caméra est déjà utilisée ou indisponible";
  }
  return "La caméra n’a pas pu être activée";
}

function friendlyScreenError(error: unknown) {
  if (error instanceof DOMException && error.name === "NotReadableError") return "Cet écran ne peut pas être partagé pour le moment";
  return "Le partage d’écran n’a pas pu démarrer";
}

function callError(message?: string) {
  if (!message) return "Impossible de lancer cet appel";
  if (message.includes("direct_calls_disabled")) return "Cet ami n’accepte pas les appels privés";
  if (message.includes("invalid_media_mode")) return "Ce type d’appel n’est pas disponible";
  if (message.includes("recipient_busy")) return "Cet ami est déjà en appel";
  if (message.includes("already_in_call")) return "Tu as déjà un appel en cours";
  if (message.includes("recipient_not_friend")) return "Les appels privés sont réservés aux amis";
  if (message.includes("user_blocked")) return "Cet appel est impossible";
  if (message.includes("call_not_found") || message.includes("call_expired")) return "Cet appel n’est plus disponible";
  return "L’appel n’a pas pu être établi";
}
