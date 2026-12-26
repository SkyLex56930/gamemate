import { PlayerLink, usePlayerLink } from "../components/PlayerLink";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { Session } from "@supabase/supabase-js";
import { supabase } from "../lib/supabase";
import { playMessageSendSound, playSuccessSound, playVoiceStartSound, playVoiceStopSound } from "../lib/audio";
import { Icon } from "../components/Icon";
import { presenceActivity, readPresenceStatus, type OwnPresenceStatus, type PresenceSnapshot, type PresenceStatus } from "../lib/presence";
import "./MessagesPage.css";

type Props = {
  onCallDock?: (node: HTMLDivElement | null) => void;
  session: Session | null;
  initialUserId: string | null;
  onInitialUserHandled: () => void;
  onLogin: () => void;
  onOpenProfile: (userId: string) => void;
  onUnreadCountChange: (count: number) => void;
};

type Conversation = {
  id: string;
  user_a: string;
  user_b: string;
  created_at: string;
  updated_at: string;
};

type Message = {
  id: string;
  conversation_id: string;
  sender_id: string;
  body: string;
  created_at: string;
  read_at: string | null;
};

type Profile = {
  id: string;
  username: string | null;
  display_name: string | null;
  avatar_url: string | null;
  region: string | null;
  language: string | null;
};

type ConversationView = {
  conversation: Conversation;
  profile: Profile;
  lastMessage: Message | null;
  unread: number;
  presence: PresenceSnapshot;
};

type SidebarTab = "conversations" | "friends" | "calls";

type FriendWithPresence = {
  user_id: string;
  profile: Profile;
  presence: PresenceSnapshot;
};

type DirectCallHistory = {
  call_id: string;
  other_user_id: string;
  other_display_name: string | null;
  other_username: string | null;
  other_avatar_url: string | null;
  direction: "incoming" | "outgoing";
  media_mode: "audio" | "video";
  status: "ringing" | "active" | "declined" | "missed" | "cancelled" | "ended";
  started_at: string;
  answered_at: string | null;
  ended_at: string | null;
  duration_seconds: number;
};

type VoiceMessagePayload = {
  version: 1;
  path: string;
  duration: number;
  mime: string;
};

const VOICE_BUCKET = "voice-messages";
const VOICE_MARKER = "\n[gm-voice:v1]";
const MAX_VOICE_DURATION_SECONDS = 90;

export default function MessagesPage({
  onCallDock,
  session,
  initialUserId,
  onInitialUserHandled,
  onLogin,
  onOpenProfile,
  onUnreadCountChange,
}: Props) {
  const [conversations, setConversations] = useState<ConversationView[]>([]);
  const [selectedConversationId, setSelectedConversationId] = useState<string | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const draft = drafts[selectedConversationId ?? ""] ?? "";
  const [onlyUnread, setOnlyUnread] = useState(false);
  const [finding, setFinding] = useState(false);
  const [needle, setNeedle] = useState("");
  const [cursor, setCursor] = useState(0);
  const sideInput = useRef<HTMLInputElement>(null);
  const composer = useRef<HTMLTextAreaElement>(null);
  const hit = useRef<HTMLDivElement>(null);
  const [query, setQuery] = useState("");
  const [sidebarTab, setSidebarTab] = useState<SidebarTab>("conversations");
  const [friends, setFriends] = useState<FriendWithPresence[]>([]);
  const [callHistory, setCallHistory] = useState<DirectCallHistory[]>([]);
  const [loadingCalls, setLoadingCalls] = useState(true);
  const [loadingFriends, setLoadingFriends] = useState(true);
  const [myPresence, setMyPresence] = useState<OwnPresenceStatus>(readPresenceStatus);
  useEffect(() => {
    const syncStatus = () => setMyPresence(readPresenceStatus());
    window.addEventListener("gamemate-presence-status-changed", syncStatus);
    return () => window.removeEventListener("gamemate-presence-status-changed", syncStatus);
  }, []);

  const [loadingList, setLoadingList] = useState(true);
  const [loadingMessages, setLoadingMessages] = useState(false);
  const [sending, setSending] = useState(false);
  const [recording, setRecording] = useState(false);
  const [recordingSeconds, setRecordingSeconds] = useState(0);
  const [sendingVoice, setSendingVoice] = useState(false);
  const [error, setError] = useState("");
  const bottomRef = useRef<HTMLDivElement | null>(null);
  const threadBodyRef = useRef<HTMLDivElement | null>(null);
  const forceBottomRef = useRef(false);
  const stickToBottomRef = useRef(true);
  const selectedConversationIdRef = useRef<string | null>(null);
  const messageRequestIdRef = useRef(0);
  const callRequestIdRef = useRef(0);
  const onUnreadCountChangeRef = useRef(onUnreadCountChange);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const recorderStreamRef = useRef<MediaStream | null>(null);
  const recorderChunksRef = useRef<Blob[]>([]);
  const recorderStartedAtRef = useRef(0);
  const recorderIntervalRef = useRef<number | null>(null);
  const recorderTimeoutRef = useRef<number | null>(null);
  const cancelRecordingRef = useRef(false);

  const peek=usePlayerLink()??onOpenProfile;
  const userId = session?.user?.id ?? null;

  useEffect(() => {
    onUnreadCountChangeRef.current = onUnreadCountChange;
  }, [onUnreadCountChange]);

  useEffect(() => {
    selectedConversationIdRef.current = selectedConversationId;
  }, [selectedConversationId]);

  useEffect(() => () => {
    cancelRecordingRef.current = true;
    if (recorderIntervalRef.current) window.clearInterval(recorderIntervalRef.current);
    if (recorderTimeoutRef.current) window.clearTimeout(recorderTimeoutRef.current);
    if (recorderRef.current?.state === "recording") recorderRef.current.stop();
    recorderStreamRef.current?.getTracks().forEach((track) => track.stop());
  }, []);

  const unreadTotal = useMemo(
    () => conversations.reduce((total, conversation) => total + conversation.unread, 0),
    [conversations]
  );

  useEffect(() => {
    onUnreadCountChangeRef.current(unreadTotal);
  }, [unreadTotal]);

  const loadConversations = useCallback(async (background = false) => {
    if (!userId) {
      setConversations([]);
      setLoadingList(false);
      return;
    }

    if (!background) {
      setLoadingList(true);
      setError("");
    }

    const { data: conversationRows, error: conversationError } = await supabase
      .from("conversations")
      .select("id, user_a, user_b, created_at, updated_at")
      .or(`user_a.eq.${userId},user_b.eq.${userId}`)
      .order("updated_at", { ascending: false });

    if (conversationError) {
      console.error("Messages / conversations:", conversationError);
      if (!background) setError("Impossible de charger les conversations.");
      setLoadingList(false);
      return;
    }

    const rawConversations = (conversationRows ?? []) as Conversation[];

    if (rawConversations.length === 0) {
      setConversations([]);
      setLoadingList(false);
      return;
    }

    const otherIds = Array.from(
      new Set(
        rawConversations.map((conversation) =>
          conversation.user_a === userId ? conversation.user_b : conversation.user_a
        )
      )
    );

    const conversationIds = rawConversations.map((conversation) => conversation.id);

    const [profilesResult, messagesResult, presenceResult] = await Promise.all([
      supabase
        .from("profiles")
        .select("id, username, display_name, avatar_url, region, language")
        .in("id", otherIds),
      supabase
        .from("messages")
        .select("id, conversation_id, sender_id, body, created_at, read_at")
        .in("conversation_id", conversationIds)
        .order("created_at", { ascending: false }),
      supabase.rpc("get_presence_v15", { p_user_ids: otherIds }),
    ]);

    if (profilesResult.error || presenceResult.error) {
      console.error("Messages / profiles:", profilesResult.error);
      if (!background) setError("Impossible de charger les profils.");
      setLoadingList(false);
      return;
    }

    if (messagesResult.error) {
      console.error("Messages / previews:", messagesResult.error);
      if (!background) setError("Impossible de charger les derniers messages.");
      setLoadingList(false);
      return;
    }

    const profileMap = new Map<string, Profile>(
      (profilesResult.data ?? []).map((profile) => [profile.id, profile as Profile])
    );
    const presenceMap = new Map<string, PresenceSnapshot>(
      ((presenceResult.data ?? []) as PresenceSnapshot[]).map((presence) => [presence.user_id, presence])
    );

    const allMessages = (messagesResult.data ?? []) as Message[];
    const latestMap = new Map<string, Message>();
    const unreadMap = new Map<string, number>();

    for (const message of allMessages) {
      if (!latestMap.has(message.conversation_id)) {
        latestMap.set(message.conversation_id, message);
      }

      if (message.sender_id !== userId && !message.read_at) {
        unreadMap.set(
          message.conversation_id,
          (unreadMap.get(message.conversation_id) ?? 0) + 1
        );
      }
    }

    const hydrated = rawConversations
      .map((conversation) => {
        const otherId =
          conversation.user_a === userId ? conversation.user_b : conversation.user_a;
        const profile = profileMap.get(otherId);
        if (!profile) return null;

        return {
          conversation,
          profile,
          lastMessage: latestMap.get(conversation.id) ?? null,
          unread: unreadMap.get(conversation.id) ?? 0,
          presence: presenceMap.get(otherId) ?? offlinePresence(otherId),
        };
      })
      .filter((value): value is ConversationView => Boolean(value))
      .sort((a, b) => {
        const aDate = a.lastMessage?.created_at ?? a.conversation.updated_at;
        const bDate = b.lastMessage?.created_at ?? b.conversation.updated_at;
        return new Date(bDate).getTime() - new Date(aDate).getTime();
      });

    setConversations(hydrated);
    setLoadingList(false);
  }, [userId]);

  const loadFriends = useCallback(async (background = false) => {
    if (!userId) {
      setFriends([]);
      setLoadingFriends(false);
      return;
    }

    if (!background) setLoadingFriends(true);

    const { data: relationships, error: friendshipsError } = await supabase
      .from("friendships")
      .select("requester_id, addressee_id")
      .eq("status", "accepted")
      .or(`requester_id.eq.${userId},addressee_id.eq.${userId}`);

    if (friendshipsError) {
      console.error("Messages / friends:", friendshipsError);
      setLoadingFriends(false);
      return;
    }

    const friendIds = Array.from(
      new Set(
        (relationships ?? []).map((row) =>
          row.requester_id === userId ? row.addressee_id : row.requester_id
        )
      )
    );

    if (friendIds.length === 0) {
      setFriends([]);
      setLoadingFriends(false);
      return;
    }

    const [profilesResult, presenceResult] = await Promise.all([
      supabase
        .from("profiles")
        .select("id, username, display_name, avatar_url, region, language")
        .in("id", friendIds),
      supabase
        .rpc("get_presence_v15", { p_user_ids: friendIds }),
    ]);

    if (profilesResult.error) {
      console.error("Messages / friend profiles:", profilesResult.error);
      setLoadingFriends(false);
      return;
    }

    if (presenceResult.error) {
      console.error("Messages / presence:", presenceResult.error);
    }

    const presenceMap = new Map<string, PresenceSnapshot>(
      ((presenceResult.data ?? []) as PresenceSnapshot[]).map((row) => [row.user_id, row])
    );

    const hydrated: FriendWithPresence[] = (profilesResult.data ?? []).map((profile) => {
      return {
        user_id: profile.id,
        profile: profile as Profile,
        presence: presenceMap.get(profile.id) ?? offlinePresence(profile.id),
      };
    });

    hydrated.sort((a, b) => {
      const statusDiff = presenceRank(a.presence.status) - presenceRank(b.presence.status);
      if (statusDiff !== 0) return statusDiff;
      return profileName(a.profile).localeCompare(profileName(b.profile), "fr");
    });

    setFriends(hydrated);
    setLoadingFriends(false);
  }, [userId]);

  const loadCallHistory = useCallback(async (background = false) => {
    if (!userId) {
      setCallHistory([]);
      setLoadingCalls(false);
      return;
    }

    if (!background) setLoadingCalls(true);
    const { data, error: callsError } = await supabase.rpc("get_my_direct_call_history_v18", {
      p_limit: 40,
    });
    if (callsError) {
      console.error("Messages / direct call history:", callsError);
      setError("Impossible de charger l’historique des appels.");
    } else {
      setCallHistory((data ?? []) as DirectCallHistory[]);
    }
    setLoadingCalls(false);
  }, [userId]);

  const loadMessages = useCallback(
    async (conversationId: string, background = false) => {
      if (!userId || selectedConversationIdRef.current !== conversationId) return;

      const requestId = ++messageRequestIdRef.current;

      if (!background) {
        setMessages([]);
        setLoadingMessages(true);
        setError("");
      }

      const { data, error: messagesError } = await supabase
        .from("messages")
        .select("id, conversation_id, sender_id, body, created_at, read_at")
        .eq("conversation_id", conversationId)
        .order("created_at", { ascending: true });

      if (requestId !== messageRequestIdRef.current || selectedConversationIdRef.current !== conversationId) return;
      if (messagesError) {
        console.error("Messages / thread:", messagesError);
        if (!background) setError("Impossible de charger cette conversation.");
        setLoadingMessages(false);
        return;
      }

      setMessages((data ?? []) as Message[]);
      setLoadingMessages(false);

      const { error: readError } = await supabase.rpc("mark_conversation_read", {
        p_conversation_id: conversationId,
      });

      if (readError) console.error("mark_conversation_read:", readError);

      setConversations((current) =>
        current.map((item) =>
          item.conversation.id === conversationId ? { ...item, unread: 0 } : item
        )
      );
      void loadConversations(true);
    },
    [userId, loadConversations]
  );

  useEffect(() => {
    let cancelled = false;
    queueMicrotask(() => {
      if (!cancelled) void loadConversations();
    });
    return () => {
      cancelled = true;
    };
  }, [loadConversations]);

  useEffect(() => {
    let cancelled = false;
    queueMicrotask(() => {
      if (!cancelled) void loadFriends();
    });
    return () => {
      cancelled = true;
    };
  }, [loadFriends]);

  useEffect(() => {
    let cancelled = false;
    queueMicrotask(() => {
      if (!cancelled) void loadCallHistory();
    });
    const refresh = () => void loadCallHistory(true);
    window.addEventListener("gamemate:direct-call-history-changed", refresh);
    return () => {
      cancelled = true;
      window.removeEventListener("gamemate:direct-call-history-changed", refresh);
    };
  }, [loadCallHistory]);


  useEffect(() => {
    if (!userId || !initialUserId) return;

    let cancelled = false;

    async function openInitialConversation() {
      const { data, error: conversationError } = await supabase.rpc(
        "get_or_create_conversation",
        { p_other_user_id: initialUserId }
      );

      if (cancelled) return;

      if (conversationError || !data?.id) {
        console.error("get_or_create_conversation:", conversationError);
        setError("Impossible d’ouvrir cette conversation.");
        onInitialUserHandled();
        return;
      }

      const conversation = data as Conversation;
      forceBottomRef.current = true;
      stickToBottomRef.current = true;
      setFinding(false); setNeedle(""); setCursor(0);
      setMessages([]);
      selectedConversationIdRef.current = conversation.id;
      setSelectedConversationId(conversation.id);
      onInitialUserHandled();
      await loadConversations();
      await loadMessages(conversation.id);
    }

    void openInitialConversation();

    return () => {
      cancelled = true;
    };
  }, [userId, initialUserId, onInitialUserHandled, loadConversations, loadMessages]);

  useEffect(() => {
    if (!userId) return;

    const channel = supabase
      .channel(`messages-clean:${userId}`)
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "messages" },
        (payload) => {
          const eventType = payload.eventType;
          const record = (eventType === "DELETE" ? payload.old : payload.new) as Partial<Message>;
          const activeConversationId = selectedConversationIdRef.current;

          if (record.id && activeConversationId === record.conversation_id) {
            setMessages((current) => {
              if (eventType === "DELETE") {
                return current.filter((message) => message.id !== record.id);
              }

              if (eventType === "UPDATE") {
                return current.map((message) =>
                  message.id === record.id ? { ...message, ...record } as Message : message
                );
              }

              if (!isCompleteMessage(record)) return current;
              return upsertMessage(current, record);
            });
          }

          if (eventType === "INSERT" && isCompleteMessage(record)) {
            setConversations((current) =>
              updateConversationPreview(current, record, userId, activeConversationId)
            );
          }

          if (
            eventType === "INSERT" &&
            activeConversationId === record.conversation_id &&
            record.sender_id !== userId &&
            !record.read_at
          ) {
            void supabase
              .rpc("mark_conversation_read", { p_conversation_id: activeConversationId })
              .then(({ error: readError }) => {
                if (readError) console.error("mark_conversation_read realtime:", readError);
                void loadConversations(true);
              });
          } else {
            void loadConversations(true);
          }
        }
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "conversations" },
        () => void loadConversations(true)
      )
      .subscribe();

    return () => {
      void supabase.removeChannel(channel);
    };
  }, [userId, loadConversations]);

  useEffect(() => {
    if (!userId) return;

    const channel = supabase
      .channel(`messages-friends-presence:${userId}`)
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "user_presence" },
        () => void loadFriends(true)
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "friendships" },
        () => void loadFriends(true)
      )
      .subscribe();

    const refresh = window.setInterval(() => {
      void loadFriends(true);
    }, 45000);

    return () => {
      window.clearInterval(refresh);
      void supabase.removeChannel(channel);
    };
  }, [userId, loadFriends]);

  useEffect(() => {
    const body = threadBodyRef.current;
    if (!body) return;

    if ((finding && needle.trim()) || (!forceBottomRef.current && !stickToBottomRef.current)) return;
    const frame = requestAnimationFrame(() => {
      body.scrollTop = Math.max(0, body.scrollHeight - body.clientHeight);
    });
    forceBottomRef.current = false;
    return () => cancelAnimationFrame(frame);
  }, [messages, selectedConversationId, loadingMessages, finding, needle]);

  const selectedConversation =
    conversations.find(
      (conversation) => conversation.conversation.id === selectedConversationId
    ) ?? null;

  // Keep the latest message in view as call controls and video resize the thread.
  // Never move someone who scrolled back or is looking for a specific message.
  useEffect(() => {
    const body = threadBodyRef.current;
    if (!body || (finding && needle.trim())) return;
    const observer = new ResizeObserver(() => {
      if (stickToBottomRef.current) body.scrollTop = body.scrollHeight;
    });
    observer.observe(body);
    return () => observer.disconnect();
  }, [selectedConversation?.conversation.id, finding, needle]);

  const matches = useMemo(() => {
    const term = fold(needle);
    return term && finding ? messages.filter(m => !parseVoiceMessage(m.body) && fold(m.body).includes(term)) : [];
  }, [needle, finding, messages]);
  const matchIndex = matches.length ? Math.min(cursor, matches.length - 1) : 0;
  const matchId = matches[matchIndex]?.id;
  useEffect(() => {
    if (matchId) hit.current?.scrollIntoView({ block: "center" });
  }, [matchId]);
  function step(delta: number) {
    if (matches.length) setCursor((matchIndex + delta + matches.length) % matches.length);
  }
  function changeList(tab: SidebarTab) {
    setSidebarTab(tab);
    setOnlyUnread(false);
    setQuery("");
  }
  function newMessage() {
    changeList("friends");
    requestAnimationFrame(() => sideInput.current?.focus());
  }
  const filteredCalls = callHistory.filter(x => fold([x.other_display_name, x.other_username, callHistoryLabel(x)].join(" ")).includes(fold(query).replace(/^@/, "")));
  const filteredConversations = useMemo(() => {
    const normalized = fold(query).replace(/^@/, "");
    const rows = onlyUnread ? conversations.filter(item => item.unread > 0) : conversations;
    if (!normalized) return rows;

    return rows.filter(({ profile, lastMessage }) =>
      [
        profile.display_name,
        profile.username,
        profile.region,
        profile.language,
        lastMessage ? messagePreview(lastMessage.body) : "",
      ]
        .filter(Boolean)
        .join(" ")
        .toLocaleLowerCase("fr").normalize("NFD").replace(/[\u0300-\u036f]/g, "")
        .includes(normalized)
    );
  }, [conversations, query, onlyUnread]);

  const filteredFriends = useMemo(() => {
    const normalized = fold(query).replace(/^@/, "");
    if (!normalized) return friends;

    return friends.filter(({ profile }) =>
      [profile.display_name, profile.username, profile.region, profile.language]
        .filter(Boolean)
        .join(" ")
        .toLocaleLowerCase("fr").normalize("NFD").replace(/[\u0300-\u036f]/g, "")
        .includes(normalized)
    );
  }, [friends, query]);

  async function selectConversation(conversationId: string) {
    if (recording || sendingVoice) { setError("Termine ton vocal avant de changer de discussion."); return; }
    setFinding(false); setNeedle(""); setCursor(0);
    forceBottomRef.current = true;
    stickToBottomRef.current = true;
    selectedConversationIdRef.current = conversationId;
    setSelectedConversationId(conversationId);
    await loadMessages(conversationId);
  }

  async function openFriendConversation(friendUserId: string) {
    if (recording || sendingVoice) { setError("Termine ton vocal avant de changer de discussion."); return; }
    setFinding(false); setNeedle(""); setCursor(0);
    forceBottomRef.current = true;
    setError("");

    const existing = conversations.find((item) => item.profile.id === friendUserId);
    if (existing) {
      changeList("conversations");
      await selectConversation(existing.conversation.id);
      return;
    }

    const { data, error: conversationError } = await supabase.rpc(
      "get_or_create_conversation",
      { p_other_user_id: friendUserId }
    );

    if (conversationError || !data?.id) {
      console.error("get_or_create_conversation:", conversationError);
      setError("Impossible d’ouvrir cette conversation.");
      return;
    }

    const conversation = data as Conversation;
    changeList("conversations");
    setMessages([]);
    selectedConversationIdRef.current = conversation.id;
    setSelectedConversationId(conversation.id);
    await loadConversations();
    await loadMessages(conversation.id);
  }

  async function changeMyPresence(status: OwnPresenceStatus) {
    setMyPresence(status);
    localStorage.setItem("gamemate-presence-status", status);
    window.dispatchEvent(new Event("gamemate-presence-status-changed"));

    const { error: presenceError } = await supabase.rpc("set_my_presence", {
      p_status: status,
    });

    if (presenceError) {
      console.error("set_my_presence:", presenceError);
      setError("Impossible de modifier ton statut.");
    }
  }

  async function sendMessage() {
    if (!selectedConversationId || !draft.trim() || sending) return;

    const conversationId = selectedConversationId;
    setSending(true);
    setFinding(false);
    setError("");

    const body = draft.trim();

    const { error: sendError } = await supabase.rpc("send_message", {
      p_conversation_id: conversationId,
      p_body: body,
    });

    if (sendError) {
      console.error("send_message:", sendError);
      setError(
        sendError.message.includes("messaging_muted")
          ? "Tu ne peux pas envoyer de messages pendant la durée de ton mute."
          : sendError.message.includes("account_restricted")
            ? "Ton compte est actuellement suspendu ou banni."
            : sendError.message.includes("conversation_blocked")
              ? "Impossible d’envoyer le message : cette conversation est bloquée."
              : "Impossible d’envoyer ce message."
      );
      setSending(false);
      return;
    }

    setDrafts(prev => prev[conversationId] === draft ? { ...prev, [conversationId]: "" } : prev);
    if (selectedConversationIdRef.current !== conversationId) {
      setSending(false);
      void loadConversations(true);
      return;
    }
    composer.current?.focus();
    forceBottomRef.current = true;
    stickToBottomRef.current = true;
    playMessageSendSound();
    await loadMessages(conversationId, true);
    setSending(false);
  }

  function clearRecorderTimers() {
    if (recorderIntervalRef.current) window.clearInterval(recorderIntervalRef.current);
    if (recorderTimeoutRef.current) window.clearTimeout(recorderTimeoutRef.current);
    recorderIntervalRef.current = null;
    recorderTimeoutRef.current = null;
  }

  function releaseRecorderStream() {
    recorderStreamRef.current?.getTracks().forEach((track) => track.stop());
    recorderStreamRef.current = null;
  }

  async function sendVoiceBlob(blob: Blob, duration: number, mime: string, conversationId: string) {
    if (!conversationId || !userId) return;
    if (duration < 1 || blob.size < 800) {
      setError("Le message vocal est trop court.");
      return;
    }

    setSendingVoice(true);
    setError("");
    const extension = mime.includes("ogg") ? "ogg" : mime.includes("mp4") ? "m4a" : "webm";
    const path = `${conversationId}/${userId}/${crypto.randomUUID()}.${extension}`;
    const { error: uploadError } = await supabase.storage
      .from(VOICE_BUCKET)
      .upload(path, blob, { cacheControl: "3600", contentType: mime, upsert: false });

    if (uploadError) {
      console.error("Messages / voice upload:", uploadError);
      setError("Impossible d’envoyer le vocal. Vérifie l’autorisation micro puis réessaie.");
      setSendingVoice(false);
      return;
    }

    const payload: VoiceMessagePayload = {
      version: 1,
      path,
      duration: Math.min(MAX_VOICE_DURATION_SECONDS, Math.max(1, Math.round(duration))),
      mime,
    };
    const body = `🎙️ Message vocal${VOICE_MARKER}${JSON.stringify(payload)}`;
    const { error: sendError } = await supabase.rpc("send_message", {
      p_conversation_id: conversationId,
      p_body: body,
    });

    if (sendError) {
      console.error("Messages / voice send:", sendError);
      await supabase.storage.from(VOICE_BUCKET).remove([path]);
      setError(sendError.message.includes("messaging_muted")
        ? "Tu ne peux pas envoyer de vocal pendant la durée de ton mute."
        : "Le vocal a été enregistré mais n’a pas pu être envoyé.");
      setSendingVoice(false);
      return;
    }

    forceBottomRef.current = true;
    stickToBottomRef.current = true;
    playSuccessSound();
    await loadMessages(conversationId, true);
    setSendingVoice(false);
  }

  async function startVoiceRecording() {
    if (!selectedConversationId || recording || sendingVoice) return;
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === "undefined") {
      setError("L’enregistrement vocal n’est pas disponible sur cet appareil.");
      return;
    }

    const recordingConversationId = selectedConversationId;
    try {
      setError("");
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
      });
      const supportedMime = ["audio/webm;codecs=opus", "audio/webm", "audio/ogg;codecs=opus", "audio/mp4"]
        .find((value) => MediaRecorder.isTypeSupported(value));
      const recorder = supportedMime ? new MediaRecorder(stream, { mimeType: supportedMime }) : new MediaRecorder(stream);
      recorderRef.current = recorder;
      recorderStreamRef.current = stream;
      recorderChunksRef.current = [];
      recorderStartedAtRef.current = Date.now();
      cancelRecordingRef.current = false;

      recorder.ondataavailable = (event) => {
        if (event.data.size > 0) recorderChunksRef.current.push(event.data);
      };
      recorder.onstop = () => {
        clearRecorderTimers();
        releaseRecorderStream();
        setRecording(false);
        const duration = (Date.now() - recorderStartedAtRef.current) / 1000;
        const blob = new Blob(recorderChunksRef.current, { type: recorder.mimeType || supportedMime || "audio/webm" });
        recorderChunksRef.current = [];
        if (!cancelRecordingRef.current) void sendVoiceBlob(blob, duration, blob.type || "audio/webm", recordingConversationId);
      };
      recorder.onerror = () => {
        clearRecorderTimers();
        releaseRecorderStream();
        setRecording(false);
        setError("L’enregistrement du vocal a été interrompu.");
      };

      recorder.start(250);
      setRecording(true);
      setRecordingSeconds(0);
      playVoiceStartSound();
      recorderIntervalRef.current = window.setInterval(() => {
        setRecordingSeconds(Math.min(MAX_VOICE_DURATION_SECONDS, Math.floor((Date.now() - recorderStartedAtRef.current) / 1000)));
      }, 250);
      recorderTimeoutRef.current = window.setTimeout(() => {
        if (recorder.state === "recording") {
          playVoiceStopSound();
          recorder.stop();
        }
      }, MAX_VOICE_DURATION_SECONDS * 1000);
    } catch (recordError) {
      console.error("Messages / microphone:", recordError);
      releaseRecorderStream();
      setError("HUSHBACK n’a pas accès au micro. Autorise-le dans Windows puis réessaie.");
    }
  }

  function stopVoiceRecording() {
    const recorder = recorderRef.current;
    if (!recorder || recorder.state !== "recording") return;
    playVoiceStopSound();
    recorder.stop();
  }

  function cancelVoiceRecording() {
    cancelRecordingRef.current = true;
    const recorder = recorderRef.current;
    if (recorder?.state === "recording") recorder.stop();
    else {
      clearRecorderTimers();
      releaseRecorderStream();
      setRecording(false);
    }
  }

  function onComposerKeyDown(event: React.KeyboardEvent<HTMLTextAreaElement>) {
    const enterToSend = localStorage.getItem("gamemate-enter-to-send") !== "false";

    if (enterToSend && event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      void sendMessage();
    }
  }

  function startDirectCall(targetUserId: string, mode: "audio" | "video" = "audio") {
    callRequestIdRef.current += 1;
    const requestId = `call-${callRequestIdRef.current}`;
    let acknowledged = false;
    const onAcknowledged = (event: Event) => {
      const detail = (event as CustomEvent<{ requestId?: string }>).detail;
      if (detail?.requestId !== requestId) return;
      acknowledged = true;
      window.removeEventListener("gamemate:direct-call-ack", onAcknowledged);
    };

    window.addEventListener("gamemate:direct-call-ack", onAcknowledged);
    window.dispatchEvent(new CustomEvent("gamemate:start-direct-call", {
      detail: { userId: targetUserId, mode, requestId },
    }));

    window.setTimeout(() => {
      window.removeEventListener("gamemate:direct-call-ack", onAcknowledged);
      if (!acknowledged) {
        setError("Le module d’appel n’est pas chargé. Redémarre Companion avec le correctif appels.");
      }
    }, 600);
  }

  if (!session) {
    return (
      <section className="inbox-clean locked">
        <div>
          <span className="inbox-kicker">MESSAGES</span>
          <h1>Discute avec tes mates.</h1>
          <p>Connecte-toi pour accéder à tes conversations.</p>
          <button type="button" className="inbox-primary" onClick={onLogin}>
            Se connecter
          </button>
        </div>
      </section>
    );
  }

  return (
    <div className="inbox-clean">
      {error && <div className="inbox-error"><span>{error}</span><button type="button" onClick={() => { setError(""); void loadConversations(); void loadFriends(); void loadCallHistory(); if (selectedConversationId) void loadMessages(selectedConversationId); }}>Réessayer</button></div>}

      <section className={`inbox-layout ${selectedConversation ? "thread-open" : ""}`}>
        <aside className="inbox-sidebar">
          <div className="inbox-top">
            <div className="inbox-heading">
              <h1>Messagerie</h1>
              <button type="button" className="inbox-compose" onClick={newMessage} aria-label="Nouveau message" title="Nouveau message"><Icon name="edit" size={18}/></button>
            </div>
            <div className="inbox-search">
              <Icon name="search" size={16}/>
              <input ref={sideInput} value={query} onChange={event => setQuery(event.target.value)} aria-label="Rechercher dans la liste"
                placeholder={sidebarTab === "friends" ? "Rechercher un ami" : sidebarTab === "calls" ? "Rechercher un appel" : "Pseudo ou dernier message"} />
              {query && <button type="button" onClick={() => setQuery("")} aria-label="Effacer la recherche"><Icon name="close" size={16}/></button>}
            </div>
            <div className="inbox-tabs">
              {(["conversations", "friends", "calls"] as const).map(tab => <button key={tab} type="button"
                aria-pressed={sidebarTab === tab} onClick={() => changeList(tab)}>
                {{ conversations: "Discussions", friends: "Amis", calls: "Appels" }[tab]}
              </button>)}
            </div>
            {sidebarTab === "conversations" && <div className="inbox-filters">
              <button aria-pressed={!onlyUnread} onClick={() => setOnlyUnread(false)}>Toutes</button>
              <button aria-pressed={onlyUnread} onClick={() => setOnlyUnread(true)}>Non lues {unreadTotal > 0 && <b>{conversations.filter(row => row.unread > 0).length}</b>}</button>
            </div>}
          </div>
          {sidebarTab === "conversations" ? (
            <div className="inbox-conversations">
              {loadingList ? (
                <div className="inbox-empty">Chargement...</div>
              ) : filteredConversations.length === 0 ? (
                <div className="inbox-empty">
                  <strong>{query ? "Aucun résultat" : onlyUnread ? "Tout est lu" : "Aucune conversation"}</strong>
                  <button type="button" onClick={query || onlyUnread ? () => changeList("conversations") : newMessage}>
                    {query || onlyUnread ? "Voir toutes les discussions" : "Choisir un ami"}
                  </button>
                </div>
              ) : (
                filteredConversations.map((item) => (
                  <ConversationItem
                    key={item.conversation.id}
                    item={item}
                    active={item.conversation.id === selectedConversationId}
                    currentUserId={userId!}
                    onClick={() => void selectConversation(item.conversation.id)}
                  />
                ))
              )}
            </div>
          ) : sidebarTab === "friends" ? (
            <div className="inbox-friends">
              {loadingFriends ? (
                <div className="inbox-empty">Chargement...</div>
              ) : filteredFriends.length === 0 ? (
                <div className="inbox-empty">
                  <strong>{query ? "Aucun résultat" : "Aucun ami"}</strong>
                  <p>Les amis acceptés apparaîtront ici.</p>
                </div>
              ) : (
                filteredFriends.map((friend) => (
                  <FriendItem
                    key={friend.user_id}
                    friend={friend}
                    onMessage={() => void openFriendConversation(friend.user_id)}
                    onCall={() => startDirectCall(friend.user_id)}
                    onVideoCall={() => startDirectCall(friend.user_id, "video")}
                    onProfile={() => onOpenProfile(friend.user_id)}
                  />
                ))
              )}
            </div>
          ) : (
            <div className="inbox-calls">
              {loadingCalls ? (
                <div className="inbox-empty">Chargement...</div>
              ) : filteredCalls.length === 0 ? (
                <div className="inbox-empty"><strong>{query ? "Aucun résultat" : "Aucun appel"}</strong><p>Tes appels privés apparaîtront ici.</p></div>
              ) : filteredCalls.map((item) => (
                <CallHistoryItem
                  key={item.call_id}
                  item={item}
                  onMessage={() => void openFriendConversation(item.other_user_id)}
                  onCall={() => startDirectCall(item.other_user_id, item.media_mode)}
                />
              ))}
            </div>
          )}
            <div className="inbox-my-presence">
              <span className={`inbox-presence-dot ${myPresence}`} />
              <span>Mon statut</span>
              <select
                value={myPresence}
                onChange={(event) => void changeMyPresence(event.target.value as OwnPresenceStatus)}
                aria-label="Mon statut"
              >
                <option value="online">En ligne</option>
                <option value="away">Absent</option>
                <option value="dnd">Ne pas déranger</option>
                <option value="invisible">Invisible</option>
              </select>
            </div>
        </aside>

        <main className="inbox-thread">
          {selectedConversation ? (
            <>
              <header className="inbox-thread-head">
                <button
                  type="button"
                  className="inbox-mobile-back"
                  onClick={() => {
                    if (recording || sendingVoice) { setError("Termine ton vocal avant de changer de discussion."); return; }
                    selectedConversationIdRef.current = null;
                    setFinding(false); setNeedle(""); setCursor(0);
                    setSelectedConversationId(null);
                  }}
                  aria-label="Retour aux conversations"
                >
                  <Icon name="arrow-left" size={19} />
                </button>

                <button className="inbox-contact" title="Mini-profil" aria-label="Ouvrir le mini-profil" aria-haspopup="dialog" onClick={() => peek(selectedConversation.profile.id)}>
                  <Avatar profile={selectedConversation.profile} size="medium" />
                </button>

                <div className="inbox-thread-person">
                  <strong><PlayerLink id={selectedConversation.profile.id}>{profileName(selectedConversation.profile)}</PlayerLink></strong>
                  <small className={`status-${selectedConversation.presence.status}`}><i className={`inbox-presence-dot ${selectedConversation.presence.status}`} />{presenceActivity(selectedConversation.presence)}</small>
                  <span>
                    {selectedConversation.profile.username
                      ? `@${selectedConversation.profile.username}`
                      : [selectedConversation.profile.region, selectedConversation.profile.language]
                          .filter(Boolean)
                          .join(" · ") || "Profil HUSHBACK"}
                  </span>
                </div>

                <div className="inbox-thread-actions">
                  <button type="button" title="Rechercher dans cette discussion" aria-label="Rechercher dans cette discussion" aria-pressed={finding}
                    onClick={() => { setFinding(!finding); setNeedle(""); setCursor(0); }}><Icon name="search" size={17} /></button>
                  <button type="button" className="inbox-call-btn" onClick={() => startDirectCall(selectedConversation.profile.id)} title="Appeler" aria-label={`Appeler ${profileName(selectedConversation.profile)}`}><Icon name="phone" size={17} /></button>
                  <button type="button" className="inbox-call-btn video" onClick={() => startDirectCall(selectedConversation.profile.id, "video")} title="Appel vidéo" aria-label={`Appeler ${profileName(selectedConversation.profile)} en vidéo`}><Icon name="video" size={17} /></button>
                  <button type="button" className="inbox-profile-btn" title="Voir le profil" aria-label="Voir le profil" onClick={() => onOpenProfile(selectedConversation.profile.id)}><Icon name="user" size={17}/></button>
                </div>
              </header>
              <div className="inbox-call-slot" ref={onCallDock} />
              {finding && <div className="inbox-finder">
                <Icon name="search" size={16}/>
                <input autoFocus aria-label="Texte à retrouver" value={needle} placeholder="Chercher dans les messages chargés"
                  onChange={e => { setNeedle(e.target.value); setCursor(0); }}
                  onKeyDown={e => { if (e.key === "Escape") setFinding(false); if (e.key === "Enter") step(e.shiftKey ? -1 : 1); }} />
                <small aria-live="polite">{needle && (matches.length ? (matchIndex + 1) + " / " + matches.length : "Aucun résultat")}</small>
                <button disabled={!matches.length} onClick={() => step(-1)} aria-label="Précédent"><Icon name="arrow-left" size={17}/></button>
                <button disabled={!matches.length} onClick={() => step(1)} aria-label="Suivant"><Icon name="arrow-right" size={17}/></button>
                <button onClick={() => setFinding(false)} aria-label="Fermer la recherche"><Icon name="close" size={17}/></button>
              </div>}

              <div
                className="inbox-thread-body"
                ref={threadBodyRef}
                onScroll={(event) => {
                  const body = event.currentTarget;
                  stickToBottomRef.current =
                    body.scrollHeight - body.scrollTop - body.clientHeight < 96;
                }}
              >
                {loadingMessages ? (
                  <div className="inbox-thread-empty">Chargement...</div>
                ) : messages.length === 0 ? (
                  <div className="inbox-thread-empty">
                    <Avatar profile={selectedConversation.profile} size="large" />
                    <strong><PlayerLink id={selectedConversation.profile.id}>{profileName(selectedConversation.profile)}</PlayerLink></strong>
                    <p>Envoie le premier message.</p>
                  </div>
                ) : (
                  <div className="inbox-flow">
                    {messages.map((message, index) => {
                      const mine = message.sender_id === userId;
                      const previous = messages[index - 1];
                      const next = messages[index + 1];
                      const showTime = !previous || dayLabel(previous.created_at) !== dayLabel(message.created_at);
                      const last = !next || next.sender_id !== message.sender_id ||
                        dayLabel(next.created_at) !== dayLabel(message.created_at) || Date.parse(next.created_at) - Date.parse(message.created_at) > 180000;
                      return (
                        <MessageBubble key={message.id} message={message} mine={mine} showTime={showTime}
                          profile={selectedConversation.profile} last={last} hitRef={message.id === matchId ? hit : undefined} />
                      );
                    })}
                    <div ref={bottomRef} />
                  </div>
                )}
              </div>

              <footer className={`inbox-composer ${recording ? "is-recording" : ""}`}>
                {recording ? (
                  <div className="inbox-voice-recorder" role="status" aria-live="polite">
                    <button type="button" className="cancel" onClick={cancelVoiceRecording} aria-label="Annuler le vocal"><Icon name="trash" size={17} /></button>
                    <span className="recording-dot" />
                    <strong>{formatVoiceDuration(recordingSeconds)}</strong>
                    <div className="recording-wave" aria-hidden="true">{Array.from({ length: 28 }, (_, index) => <i key={index} />)}</div>
                    <small>90 s max.</small>
                    <button type="button" className="stop" onClick={stopVoiceRecording} aria-label="Terminer et envoyer le vocal"><span /></button>
                  </div>
                ) : (
                  <>
                    <button type="button" className="inbox-mic-btn" disabled={sendingVoice || sending} onClick={() => void startVoiceRecording()} aria-label="Enregistrer un message vocal" title="Message vocal"><Icon name="mic" size={19} /></button>
                    <textarea
                      ref={composer}
                      aria-label="Ton message"
                      value={draft}
                      onChange={event => {
                        const text = event.target.value;
                        const id = selectedConversation.conversation.id;
                        setDrafts(prev => ({ ...prev, [id]: text }));
                      }}
                      onKeyDown={onComposerKeyDown}
                      maxLength={4000}
                      rows={1}
                      placeholder={sendingVoice ? "Envoi du vocal…" : `Écrire à ${profileName(selectedConversation.profile)}...`}
                      disabled={sendingVoice}
                    />
                    <button type="button" disabled={!draft.trim() || sending || sendingVoice} onClick={() => void sendMessage()} aria-label="Envoyer"><Icon name="send" size={18} /></button>
                  </>
                )}
              </footer>
            </>
          ) : (
            <div className="inbox-no-thread">
              <div className="inbox-welcome">
                <img src="/hushback/ghost.svg" alt="" />
                <strong>On se retrouve en jeu ?</strong>
                <p>Reprends une discussion ou écris à un ami.</p>
                <button type="button" className="inbox-primary" onClick={newMessage}><Icon name="edit" size={17}/> Nouveau message</button>
              </div>
            </div>
          )}
        </main>
      </section>
    </div>
  );
}

function FriendItem({
  friend,
  onMessage,
  onCall,
  onVideoCall,
  onProfile,
}: {
  friend: FriendWithPresence;
  onMessage: () => void;
  onCall: () => void;
  onVideoCall: () => void;
  onProfile: () => void;
}) {
  return (
    <div className="inbox-friend">
      <button type="button" className="inbox-friend-main" onClick={onMessage}>
        <span className="inbox-friend-avatar-wrap">
          <Avatar profile={friend.profile} size="small" />
          <i className={`inbox-presence-dot ${friend.presence.status}`} />
        </span>

        <span className="inbox-friend-copy">
          <strong>{profileName(friend.profile)}</strong>
          <small className={`status-${friend.presence.status}`}>{presenceActivity(friend.presence)}</small>
        </span>
      </button>

      <div className="inbox-friend-actions">
        <button type="button" onClick={onMessage} title="Envoyer un message" aria-label="Envoyer un message">
          <Icon name="message-circle" size={16} />
        </button>
        <button type="button" onClick={onCall} title="Appeler" aria-label={`Appeler ${profileName(friend.profile)}`}>
          <Icon name="phone" size={16} />
        </button>
        <button type="button" onClick={onVideoCall} title="Appel vidéo" aria-label={`Appeler ${profileName(friend.profile)} en vidéo`}>
          <Icon name="video" size={16} />
        </button>
        <button type="button" onClick={onProfile} title="Voir le profil" aria-label="Voir le profil">
          <Icon name="more-horizontal" size={17} />
        </button>
      </div>
    </div>
  );
}

function CallHistoryItem({ item, onMessage, onCall }: { item: DirectCallHistory; onMessage: () => void; onCall: () => void }) {
  const name = item.other_display_name || item.other_username || "Joueur HUSHBACK";
  const missed = item.status === "missed" && item.direction === "incoming";
  return (
    <article className={`inbox-call-item ${missed ? "missed" : ""}`}>
      <button type="button" className="inbox-call-main" onClick={onMessage}>
        <span className="inbox-avatar small">{item.other_avatar_url ? <img src={item.other_avatar_url} alt={name} /> : name.slice(0, 1).toUpperCase()}</span>
        <span className="inbox-call-copy">
          <strong>{name}</strong>
          <small className={item.direction}>
            <Icon name={missed ? "phone-off" : item.direction === "incoming" ? "arrow-left" : "arrow-right"} size={14} />
            <span>{callHistoryLabel(item)}</span>
            <time dateTime={item.started_at}>{formatRelativeTime(item.started_at)}</time>
          </small>
        </span>
      </button>
      <button type="button" className="inbox-call-back" onClick={onCall} title={item.media_mode === "video" ? "Rappeler en vidéo" : "Rappeler"} aria-label={`Rappeler ${name}${item.media_mode === "video" ? " en vidéo" : ""}`}><Icon name={item.media_mode === "video" ? "video" : "phone"} size={16} /></button>
    </article>
  );
}

function ConversationItem({
  item,
  active,
  currentUserId,
  onClick,
}: {
  item: ConversationView;
  active: boolean;
  currentUserId: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      className={`inbox-conversation ${active ? "active" : ""}`}
      onClick={onClick}
      aria-current={active ? "true" : undefined}
    >
      <span className="inbox-friend-avatar-wrap">
        <Avatar profile={item.profile} size="small" />
        <i className={`inbox-presence-dot ${item.presence.status}`} />
      </span>

      <span className="inbox-conversation-copy">
        <span className="inbox-conversation-top">
          <strong>{profileName(item.profile)}</strong>
          <small>{formatRelativeTime(item.lastMessage?.created_at ?? item.conversation.updated_at)}</small>
        </span>
        <span className="inbox-preview">
          {item.lastMessage ? (
            <>
              {item.lastMessage.sender_id === currentUserId && <i>Toi : </i>}
              {messagePreview(item.lastMessage.body)}
            </>
          ) : (
            "Nouvelle conversation"
          )}
        </span>
      </span>

      {item.unread > 0 && (
        <span className="inbox-unread">{item.unread > 99 ? "99+" : item.unread}</span>
      )}
    </button>
  );
}

function MessageBubble({ message, mine, showTime, profile, last, hitRef }: {
  message: Message; mine: boolean; showTime: boolean; profile: Profile; last: boolean;
  hitRef?: React.RefObject<HTMLDivElement | null>;
}) {
  const voice = parseVoiceMessage(message.body);
  return <>
    {showTime && <div className="inbox-time-divider">{dayLabel(message.created_at)}</div>}
    <div ref={hitRef} className={["inbox-row", mine ? "mine" : "theirs", last && "last", hitRef && "found"].filter(Boolean).join(" ")}>
      {!mine && <div className="inbox-thumb">{last && <Avatar size="small" profile={profile} />}</div>}
      <div className="inbox-stack">
        <div className="inbox-bubble" title={shortTime(message.created_at)}>
          {voice ? <VoiceMessagePlayer payload={voice} /> : <p>{message.body}</p>}
        </div>
        {last && <small>{shortTime(message.created_at)}{mine && message.read_at ? "  ·  Lu" : ""}</small>}
      </div>
    </div>
  </>;
}

function VoiceMessagePlayer({ payload }: { payload: VoiceMessagePayload }) {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [url, setUrl] = useState("");
  const [playing, setPlaying] = useState(false);
  const [progress, setProgress] = useState(0);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let cancelled = false;
    async function loadUrl() {
      const { data, error } = await supabase.storage.from(VOICE_BUCKET).createSignedUrl(payload.path, 3600);
      if (cancelled) return;
      if (error || !data?.signedUrl) setFailed(true);
      else setUrl(data.signedUrl);
    }
    void loadUrl();
    return () => { cancelled = true; };
  }, [payload.path]);

  async function togglePlayback() {
    const audio = audioRef.current;
    if (!audio || !url) return;
    if (audio.paused) {
      try { await audio.play(); setPlaying(true); } catch { setFailed(true); }
    } else {
      audio.pause();
      setPlaying(false);
    }
  }

  return (
    <div className={`inbox-voice-player ${failed ? "failed" : ""}`}>
      <button type="button" onClick={() => void togglePlayback()} disabled={!url || failed} aria-label={playing ? "Mettre le vocal en pause" : "Lire le message vocal"}><Icon name={playing ? "minus" : "play"} size={16} /></button>
      <div className="voice-waveform" style={{ "--voice-progress": `${progress}%` } as React.CSSProperties}>{Array.from({ length: 24 }, (_, index) => <i key={index} />)}</div>
      <span>{failed ? "Indisponible" : formatVoiceDuration(Math.max(0, Math.round(payload.duration * (1 - progress / 100))))}</span>
      {url && <audio ref={audioRef} src={url} preload="metadata" onTimeUpdate={(event) => { const audio = event.currentTarget; setProgress(audio.duration ? (audio.currentTime / audio.duration) * 100 : 0); }} onEnded={() => { setPlaying(false); setProgress(0); }} onPause={() => setPlaying(false)} />}
    </div>
  );
}

function parseVoiceMessage(body: string): VoiceMessagePayload | null {
  const markerIndex = body.indexOf(VOICE_MARKER);
  if (markerIndex < 0) return null;
  try {
    const value = JSON.parse(body.slice(markerIndex + VOICE_MARKER.length)) as Partial<VoiceMessagePayload>;
    if (value.version !== 1 || typeof value.path !== "string" || typeof value.duration !== "number" || typeof value.mime !== "string") return null;
    return value as VoiceMessagePayload;
  } catch {
    return null;
  }
}

function messagePreview(body: string) {
  return parseVoiceMessage(body) ? "🎙️ Message vocal" : body;
}

function formatVoiceDuration(seconds: number) {
  const safe = Math.max(0, Math.floor(seconds));
  return `${Math.floor(safe / 60)}:${String(safe % 60).padStart(2, "0")}`;
}

function Avatar({
  profile,
  size,
}: {
  profile: Profile;
  size: "small" | "medium" | "large";
}) {
  const name = profileName(profile);
  const [failed, setFailed] = useState("");
  return (
    <span className={`inbox-avatar ${size}`}>
      {profile.avatar_url && failed !== profile.avatar_url ? <img src={profile.avatar_url} onError={() => setFailed(profile.avatar_url ?? "")} alt="" /> : name.slice(0, 1).toUpperCase()}
    </span>
  );
}

function isCompleteMessage(message: Partial<Message>): message is Message {
  return (
    typeof message.id === "string" &&
    typeof message.conversation_id === "string" &&
    typeof message.sender_id === "string" &&
    typeof message.body === "string" &&
    typeof message.created_at === "string" &&
    (typeof message.read_at === "string" || message.read_at === null)
  );
}

function upsertMessage(current: Message[], incoming: Message) {
  const existingIndex = current.findIndex((message) => message.id === incoming.id);
  const next = [...current];

  if (existingIndex >= 0) next[existingIndex] = incoming;
  else next.push(incoming);

  return next.sort(
    (a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime()
  );
}

function updateConversationPreview(
  current: ConversationView[],
  incoming: Message,
  currentUserId: string,
  activeConversationId: string | null
) {
  return current
    .map((item) => {
      if (item.conversation.id !== incoming.conversation_id) return item;

      const isActive = activeConversationId === incoming.conversation_id;
      const isUnreadIncoming =
        incoming.sender_id !== currentUserId && !incoming.read_at && !isActive;
      const currentLastDate = item.lastMessage?.created_at ?? item.conversation.updated_at;
      const isLatest =
        new Date(incoming.created_at).getTime() >= new Date(currentLastDate).getTime();

      return {
        ...item,
        lastMessage: isLatest ? incoming : item.lastMessage,
        unread: isActive
          ? 0
          : item.unread + (isUnreadIncoming ? 1 : 0),
      };
    })
    .sort((a, b) => {
      const aDate = a.lastMessage?.created_at ?? a.conversation.updated_at;
      const bDate = b.lastMessage?.created_at ?? b.conversation.updated_at;
      return new Date(bDate).getTime() - new Date(aDate).getTime();
    });
}

function profileName(profile: Profile) {
  return profile.display_name || profile.username || "Joueur HUSHBACK";
}

function offlinePresence(userId: string): PresenceSnapshot {
  return { user_id: userId, status: "offline", custom_status: null, activity_game_id: null, activity_game_name: null, activity_text: null, last_seen_at: null };
}

function presenceRank(status: PresenceStatus) {
  return status === "online" ? 0 : status === "away" ? 1 : status === "dnd" ? 2 : 3;
}

function callHistoryLabel(call: DirectCallHistory) {
  const kind = call.media_mode === "video" ? "Appel vidéo" : "Appel";
  if (call.status === "ringing") return call.direction === "incoming" ? `${kind} entrant` : `${kind} en cours`;
  if (call.status === "missed") return call.direction === "incoming" ? `${kind} manqué` : "Sans réponse";
  if (call.status === "declined") return call.direction === "incoming" ? `${kind} refusé` : "Refusé";
  if (call.status === "cancelled") return `${kind} annulé`;
  if (call.status === "active") return `${kind} en cours`;
  if (call.duration_seconds > 0) return `${kind} · ${formatCallDuration(call.duration_seconds)}`;
  return `${kind} terminé`;
}

function formatCallDuration(totalSeconds: number) {
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return minutes > 0 ? `${minutes} min ${seconds.toString().padStart(2, "0")} s` : `${seconds} s`;
}

function shortTime(value: string) {
  return new Intl.DateTimeFormat("fr-FR", {
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(value));
}

function fold(value: string) {
  return value.trim().toLocaleLowerCase("fr").normalize("NFD").replace(/[\u0300-\u036f]/g, "");
}

function dayLabel(value: string) {
  const stamp = new Date(value);
  const today = new Date();
  if (stamp.toDateString() === today.toDateString()) return "Aujourd’hui";
  today.setDate(today.getDate() - 1);
  if (stamp.toDateString() === today.toDateString()) return "Hier";
  return stamp.toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric" });
}

function formatRelativeTime(value: string) {
  const date = new Date(value);
  const diff = Date.now() - date.getTime();
  const minute = 60_000;
  const hour = 60 * minute;
  const day = 24 * hour;

  if (diff < minute) return "maintenant";
  if (diff < hour) return `${Math.floor(diff / minute)} min`;
  if (diff < day) return `${Math.floor(diff / hour)} h`;

  return new Intl.DateTimeFormat("fr-FR", {
    day: "2-digit",
    month: "2-digit",
  }).format(date);
}
