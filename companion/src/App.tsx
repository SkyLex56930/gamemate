import type { SquadLook } from "./lib/squadAppearance";
import Shop from "./pages/Shop";
import { StaffDesk } from "./staff/Desk";
import "./pages/AnimatedFrames.css";
import FindMatesScreen from "./pages/FindMatesPage";
import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent } from "react";
import type { Session } from "@supabase/supabase-js";
import { getCurrentWindow } from "@tauri-apps/api/window";

import { supabase } from "./lib/supabase";
import { getProfileCompletion } from "./lib/profileCompletion";
import PlayNowScreen from "./pages/PlayNowPage";
import PublicProfilePage from "./pages/PublicProfilePage";
import ProfilePage from "./pages/ProfilePage";
import SquadsPage from "./pages/SquadsPage";
import FriendsPage from "./pages/FriendsPage";
import MessagesPage from "./pages/MessagesPage";
import SettingsPage, { type AppearanceSettings } from "./pages/SettingsPage";
import SupportPage from "./pages/SupportPage";
import NotificationCenter from "./components/NotificationCenter";
import type { VoiceSessionSnapshot } from "./components/SquadVoiceRoom";
import DirectCallManager, { type DirectVoiceOverlaySnapshot } from "./components/DirectCallManager";
import AccountDialog from "./components/AccountDialog";
import HomeDashboard from "./components/HomeDashboard";
import UpdateCenter from "./components/UpdateCenter";
import VoiceOverlayManager from "./components/VoiceOverlayManager";
import { Icon, type IconName } from "./components/Icon";
import { presenceLabel, presenceStorageKeys, readPresenceCustomStatus, readPresenceStatus, type OwnPresenceStatus } from "./lib/presence";
import { playNavigationSound } from "./lib/audio";

import "./App.css";
import "./CompanionV8.css";
import "./Companion2026.css";
import Startup from "./components/Startup";
import "./Hushback.css";
import "./Interior.css";
import "./Hub.css";
import "./pages/PlayerProfile.css";
import "./pages/ProfileEditor.css";
import "./pages/ProfileCollection.css";

type Section = "home" | "play" | "mates" | "squads" | "friends" | "messages" | "profile" | "shop" | "support" | "settings" | "moderation";
type UiScale = "compact" | "normal" | "large" | "xlarge";
type PerfPreset = "eco" | "balanced" | "high" | "ultra" | "custom";
type NavigationMode = "full" | "compact";

type ModerationSanctionType = "warning" | "mute" | "suspension" | "ban";

type ModerationSanction = {
  id: number;
  type: ModerationSanctionType;
  reason: string;
  starts_at: string;
  ends_at: string | null;
};

type ModerationState = {
  restricted: boolean;
  muted: boolean;
  top_sanction: ModerationSanction | null;
  active_sanctions: ModerationSanction[];
};

const EMPTY_MODERATION_STATE: ModerationState = {
  restricted: false,
  muted: false,
  top_sanction: null,
  active_sanctions: [],
};

function formatSanctionDate(value: string | null) {
  if (!value) return null;
  return new Date(value).toLocaleString("fr-FR", {
    dateStyle: "medium",
    timeStyle: "short",
  });
}


type Profile = {
  username: string | null;
  display_name: string | null;
  avatar_url: string | null;
  banner_url: string | null;
  equipped_frame_id: string | null;
  equipped_banner_cosmetic_id: string | null;
  bio: string | null;
  region: string | null;
  language: string | null;
};

type Game = { id: string; name: string };
type Platform = { id: string; name: string };

type UserGameRow = {
  game_id: string;
  platform_id: string | null;
  is_primary: boolean;
  rank_text: string | null;
  role_text: string | null;
  mode_text: string | null;
  mic_enabled: boolean;
  crossplay_enabled: boolean;
};

type UserGame = UserGameRow & {
  gameName: string;
  platformName: string | null;
};

type GamingDnaTag = { id: string; name: string; category: string };
type AvailabilityRow = { id: string; day_of_week: number; start_time: string; end_time: string; timezone: string };
type LookingForOption = { id: string; label: string; slug: string };

type PerformanceSettings = {
  preset: PerfPreset;
  glow: number;
  blur: number;
  particles: number;
  motion: number;
  reduceWhenInactive: boolean;
};

const appWindow = typeof window !== "undefined" && "__TAURI_INTERNALS__" in window ? getCurrentWindow() : null;
const DEFAULT_PERFORMANCE: PerformanceSettings = {
  preset: "high",
  glow: 82,
  blur: 72,
  particles: 68,
  motion: 80,
  reduceWhenInactive: true,
};

const DEFAULT_APPEARANCE: AppearanceSettings = {
  accent: "violet",
  density: "comfortable",
  highContrast: false,
  reduceMotion: false,
  animatedFrames: true,
};

function readUiScale(): UiScale {
  const saved = localStorage.getItem("gamemate-ui-scale");
  return saved === "compact" || saved === "normal" || saved === "large" || saved === "xlarge" ? saved : "large";
}


function readStartupSection(): Section {
  const saved = localStorage.getItem("gamemate-startup-section");
  return saved === "play" || saved === "friends" || saved === "messages" ? saved : "home";
}

function readNavigationMode(): NavigationMode {
  return localStorage.getItem("gamemate-navigation-mode") === "compact" ? "compact" : "full";
}

function readNotificationBadges() {
  return localStorage.getItem("gamemate-notification-badges-enabled") !== "false";
}

function readAppearanceSettings(): AppearanceSettings {
  try {
    const raw = localStorage.getItem("gamemate-appearance-settings");
    if (!raw) return DEFAULT_APPEARANCE;
    const parsed = JSON.parse(raw) as Partial<AppearanceSettings>;
    return {
      accent: parsed.accent === "cyan" || parsed.accent === "magenta" || parsed.accent === "emerald" ? parsed.accent : "violet",
      density: parsed.density === "compact" ? "compact" : "comfortable",
      highContrast: Boolean(parsed.highContrast),
      reduceMotion: Boolean(parsed.reduceMotion),
      animatedFrames: parsed.animatedFrames !== false,
    };
  } catch {
    return DEFAULT_APPEARANCE;
  }
}

function readPerformanceSettings(): PerformanceSettings {
  try {
    const raw = localStorage.getItem("gamemate-performance-settings");
    if (!raw) return DEFAULT_PERFORMANCE;
    const parsed = JSON.parse(raw) as Partial<PerformanceSettings>;
    return { ...DEFAULT_PERFORMANCE, ...parsed };
  } catch {
    return DEFAULT_PERFORMANCE;
  }
}

function App() {
  const [squadLook, setSquadLook] = useState<SquadLook | null>(null);
  const [section, setSection] = useState<Section>(readStartupSection);
  const [session, setSession] = useState<Session | null>(null);
  const [staffId, setStaffId] = useState("");
  const accountId = session?.user.id;
  const isStaff = !!accountId && staffId === accountId;
  useEffect(() => {
    let alive = true, seq = 0;
    if (!accountId) {
      setStaffId("");
      setSection(s => s === "moderation" ? "home" : s);
      return;
    }
    function checkAccess() {
      const current = ++seq;
      void supabase.rpc("get_my_admin_access").then(({data, error}) => {
        if (!alive || current !== seq) return;
        const id = !error && data?.allowed ? accountId : "";
        setStaffId(id || "");
        if (!id) setSection(s => s === "moderation" ? "home" : s);
      });
    }
    checkAccess();
    const timer = window.setInterval(checkAccess, 90000);
    window.addEventListener("focus", checkAccess);
    return () => {
      alive=false;
      window.clearInterval(timer);
      window.removeEventListener("focus", checkAccess);
    }
  }, [accountId]);
  const currentUserId = useRef<string | null>(null);
  const leaving = useRef(false);
  const [logoutFailed, setLogoutFailed] = useState(false);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [loadedGamesFor, setLoadedGamesFor] = useState("");
  const [startInCollection, setStartInCollection] = useState(false);
  const [startWithGames, setStartWithGames] = useState(false);
  const [skippedGamesFor, skipGamesFor] = useState("");
  const [userGames, setUserGames] = useState<UserGame[]>([]);
  const [gamingDna, setGamingDna] = useState<GamingDnaTag[]>([]);
  const [availability, setAvailability] = useState<AvailabilityRow[]>([]);
  const [lookingFor, setLookingFor] = useState<LookingForOption[]>([]);
  const [authLoading, setAuthLoading] = useState(true);
  const [profileLoading, setProfileLoading] = useState(false);
  const [showLogin, setShowLogin] = useState<false | "login" | "signup">(false);
  const [publicProfileUserId, setPublicProfileUserId] = useState<string | null>(null);
  const [pendingFriendRequests, setPendingFriendRequests] = useState(0);
  const [unreadMessages, setUnreadMessages] = useState(0);
  const [notificationCounts, setNotificationCounts] = useState({ squads: 0, mates: 0 });
  const [openSupportTickets, setOpenSupportTickets] = useState(0);
  const [messageTargetUserId, setMessageTargetUserId] = useState<string | null>(null);
  const clearMessageTarget = useCallback(() => setMessageTargetUserId(null), []);
  const [uiScale, setUiScale] = useState<UiScale>(readUiScale);
  const [navOpen, setNavOpen] = useState(false);
  const [navigationMode, setNavigationMode] = useState<NavigationMode>(readNavigationMode);
  const [notificationBadges, setNotificationBadges] = useState(readNotificationBadges);
  const [performance, setPerformance] = useState<PerformanceSettings>(readPerformanceSettings);
  const [appearance, setAppearance] = useState<AppearanceSettings>(readAppearanceSettings);
  const [windowActive, setWindowActive] = useState(true);
  const [moderationState, setModerationState] = useState<ModerationState>(EMPTY_MODERATION_STATE);
  const [voiceSession, setVoiceSession] = useState<VoiceSessionSnapshot | null>(null);
  const [directVoiceSession, setDirectVoiceSession] = useState<DirectVoiceOverlaySnapshot | null>(null);
  const [showQuickAccess, setShowQuickAccess] = useState(false);
  const [presenceDevice] = useState(() => "pc:" + crypto.randomUUID());
  const [myPresenceStatus, setMyPresenceStatus] = useState<OwnPresenceStatus>(readPresenceStatus);
  const [myPresenceText, setMyPresenceText] = useState(readPresenceCustomStatus);

  const handleVoiceStateChange = useCallback((snapshot: VoiceSessionSnapshot | null) => {
    setVoiceSession(snapshot && (snapshot.joined || snapshot.connecting) ? snapshot : null);
  }, []);

  useEffect(() => {
    const handleQuickAccessShortcut = (event: globalThis.KeyboardEvent) => {
      if (document.querySelector("dialog[open]")) return;
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setShowQuickAccess((current) => !current);
      }
    };

    window.addEventListener("keydown", handleQuickAccessShortcut);
    return () => window.removeEventListener("keydown", handleQuickAccessShortcut);
  }, []);

  useEffect(() => {
    let mounted = true;
    let observed = false;

    function applySession(next: Session | null) {
      if (!mounted) return;
      const userId = next?.user.id ?? null;
      if (currentUserId.current !== userId) {
        currentUserId.current = userId;
        clearUserData();
        setLogoutFailed(false);
      }
      setSession(next);
      setAuthLoading(false);
      if (userId) setShowLogin(false);
    }

    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, next) => {
      observed = true;
      applySession(next);
    });
    // An older storage read must never supersede a newer auth event.
    void supabase.auth.getSession().then(({ data, error }) => {
      if (!observed) applySession(error ? null : data.session);
    }).catch(() => {
      if (!observed) applySession(null);
    });

    return () => {
      mounted = false;
      subscription.unsubscribe();
    };
  }, []);

  useEffect(() => {
    localStorage.setItem("gamemate-ui-scale", uiScale);
  }, [uiScale]);


  useEffect(() => {
    localStorage.setItem("gamemate-navigation-mode", navigationMode);
  }, [navigationMode]);

  useEffect(() => {
    localStorage.setItem("gamemate-notification-badges-enabled", String(notificationBadges));
  }, [notificationBadges]);

  useEffect(() => {
    localStorage.setItem("gamemate-appearance-settings", JSON.stringify(appearance));
  }, [appearance]);


  useEffect(() => {
    if (!session?.user?.id) return;

    let stopped = false;

    const publishPresence = async () => {
      if (stopped) return;
      const status = readPresenceStatus();
      const { error } = await supabase.rpc("set_my_presence", { p_status: status });
      if (error) console.error("Presence:", error);
      if (!stopped) await supabase.rpc("set_my_device_presence", { p_device_id: presenceDevice, p_platform: "pc" });
    };

    const hydrateAndPublishPresence = async () => {
      const presenceRequest = supabase.rpc("get_my_presence_v15");
      const publishRequest = publishPresence();
      const { data } = await presenceRequest;
      if (!stopped && data) {
        const row = data as {
          custom_status?: string | null;
          activity_game_id?: number | null;
          activity_text?: string | null;
        };
        const customStatus = row.custom_status ?? "";
        setMyPresenceText(customStatus);
        localStorage.setItem(presenceStorageKeys.customStatus, customStatus);
        localStorage.setItem(presenceStorageKeys.activityGameId, row.activity_game_id != null ? String(row.activity_game_id) : "");
        localStorage.setItem(presenceStorageKeys.activityText, row.activity_text ?? "");
      }
      await publishRequest;
    };

    void hydrateAndPublishPresence();

    const heartbeat = window.setInterval(() => {
      void publishPresence();
    }, 30000);

    const onPresenceStatusChanged = () => {
      setMyPresenceStatus(readPresenceStatus());
      setMyPresenceText(readPresenceCustomStatus());
      void publishPresence();
    };

    const onBeforeUnload = () => {
      void supabase.rpc("clear_my_device_presence_v22", { p_device_id: presenceDevice }).then(() => undefined);
    };

    window.addEventListener("gamemate-presence-status-changed", onPresenceStatusChanged);
    window.addEventListener("beforeunload", onBeforeUnload);

    return () => {
      stopped = true;
      window.clearInterval(heartbeat);
      window.removeEventListener("gamemate-presence-status-changed", onPresenceStatusChanged);
      window.removeEventListener("beforeunload", onBeforeUnload);
      void supabase.rpc("clear_my_device_presence_v22", { p_device_id: presenceDevice }).then(() => undefined);
    };
  }, [session?.user?.id, presenceDevice]);


  useEffect(() => {
    const refresh = () => {
      if (session?.user?.id) void loadAllUserData(session.user.id);
    };
    window.addEventListener("gamemate-profile-updated", refresh);
    return () => window.removeEventListener("gamemate-profile-updated", refresh);
  }, [session?.user?.id]);

  useEffect(() => {
    localStorage.setItem("gamemate-performance-settings", JSON.stringify(performance));
  }, [performance]);

  useEffect(() => {
    const markActive = () => setWindowActive(true);
    const markInactive = () => setWindowActive(false);
    window.addEventListener("focus", markActive);
    window.addEventListener("blur", markInactive);
    return () => {
      window.removeEventListener("focus", markActive);
      window.removeEventListener("blur", markInactive);
    };
  }, []);

  useEffect(() => {
    if (!session?.user?.id) return;
    const userId = session.user.id;
    void loadAllUserData(userId);
    let refreshTimer: ReturnType<typeof setTimeout> | null = null;

    const refreshData = () => {
      if (refreshTimer) clearTimeout(refreshTimer);
      refreshTimer = setTimeout(() => void loadAllUserData(userId), 250);
    };

    const channel = supabase
      .channel(`gamemate-user-sync-${userId}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "profiles", filter: `id=eq.${userId}` }, refreshData)
      .on("postgres_changes", { event: "*", schema: "public", table: "user_games", filter: `user_id=eq.${userId}` }, refreshData)
      .on("postgres_changes", { event: "*", schema: "public", table: "user_gaming_dna", filter: `user_id=eq.${userId}` }, refreshData)
      .on("postgres_changes", { event: "*", schema: "public", table: "user_availability", filter: `user_id=eq.${userId}` }, refreshData)
      .on("postgres_changes", { event: "*", schema: "public", table: "user_looking_for", filter: `user_id=eq.${userId}` }, refreshData)
      .subscribe();

    const refreshOnFocus = () => void loadAllUserData(userId);
    const refreshOnVisibility = () => {
      if (document.visibilityState === "visible") void loadAllUserData(userId);
    };

    window.addEventListener("focus", refreshOnFocus);
    document.addEventListener("visibilitychange", refreshOnVisibility);

    return () => {
      if (refreshTimer) clearTimeout(refreshTimer);
      window.removeEventListener("focus", refreshOnFocus);
      document.removeEventListener("visibilitychange", refreshOnVisibility);
      void supabase.removeChannel(channel);
    };
  }, [session?.user?.id]);

  function clearUserData() {
    setProfileLoading(false);
    setPendingFriendRequests(0);
    setUnreadMessages(0);
    setNotificationCounts({ squads: 0, mates: 0 });
    setOpenSupportTickets(0);
    setMessageTargetUserId(null);
    setPublicProfileUserId(null);
    setModerationState(EMPTY_MODERATION_STATE);
    setProfile(null);
    setLoadedGamesFor("");
    setStartWithGames(false);
    setUserGames([]);
    setGamingDna([]);
    setAvailability([]);
    setLookingFor([]);
  }

  async function loadAllUserData(userId: string) {
    if (currentUserId.current !== userId) return;
    setProfileLoading(true);
    try {
      await Promise.all([
        loadProfile(userId),
        loadGames(userId),
        loadGamingDna(userId),
        loadAvailability(userId),
        loadLookingFor(userId),
      ]);
    } finally {
      if (currentUserId.current === userId) setProfileLoading(false);
    }
  }

  async function loadProfile(userId: string) {
    const { data, error } = await supabase
      .from("profiles")
      .select("username, display_name, avatar_url, banner_url, equipped_frame_id, equipped_banner_cosmetic_id, bio, region, language")
      .eq("id", userId)
      .single();

    if (error) {
      console.error("Erreur profil :", error);
      return;
    }
    if (currentUserId.current === userId) setProfile(data);
  }

  async function loadGames(userId: string) {
    const { data: userGameRows, error: userGamesError } = await supabase
      .from("user_games")
      .select("game_id, platform_id, is_primary, rank_text, role_text, mode_text, mic_enabled, crossplay_enabled")
      .eq("user_id", userId);

    if (userGamesError) {
      console.error("Erreur user_games :", userGamesError);
      return;
    }

    const rows = userGameRows ?? [];
    const gameIds = [...new Set(rows.map((row) => row.game_id))];
    const platformIds = [...new Set(rows.map((row) => row.platform_id).filter(Boolean))] as string[];
    let games: Game[] = [];
    let platforms: Platform[] = [];

    if (gameIds.length > 0) {
      const { data, error } = await supabase.from("games").select("id, name").in("id", gameIds);
      if (error) console.error("Erreur games :", error);
      else games = data ?? [];
    }

    if (platformIds.length > 0) {
      const { data, error } = await supabase.from("platforms").select("id, name").in("id", platformIds);
      if (error) console.error("Erreur platforms :", error);
      else platforms = data ?? [];
    }

    const mapped: UserGame[] = rows.map((row) => {
      const game = games.find((item) => item.id === row.game_id);
      const platform = platforms.find((item) => item.id === row.platform_id);
      return {
        ...row,
        gameName: game?.name ?? "Jeu inconnu",
        platformName: platform?.name ?? null,
      };
    });

    mapped.sort((a, b) => a.is_primary !== b.is_primary ? (a.is_primary ? -1 : 1) : a.gameName.localeCompare(b.gameName));
    if (currentUserId.current === userId) {
      setLoadedGamesFor(userId);
      setUserGames(prev => JSON.stringify(prev) === JSON.stringify(mapped) ? prev : mapped);
    }
  }

  async function loadGamingDna(userId: string) {
    const { data: relations, error: relationError } = await supabase
      .from("user_gaming_dna")
      .select("tag_id")
      .eq("user_id", userId);

    if (relationError) {
      console.error("Erreur user_gaming_dna :", relationError);
      return;
    }

    const ids = (relations ?? []).map((row) => row.tag_id);
    if (ids.length === 0) {
      if (currentUserId.current === userId) setGamingDna(prev => prev.length ? [] : prev);
      return;
    }

    const { data, error } = await supabase
      .from("gaming_dna_tags")
      .select("id, name:label, category")
      .in("id", ids);

    if (error) {
      console.error("Erreur gaming_dna_tags :", error);
      return;
    }
    if (currentUserId.current === userId) setGamingDna(prev => JSON.stringify(prev) === JSON.stringify(data ?? []) ? prev : data ?? []);
  }

  async function loadAvailability(userId: string) {
    const { data, error } = await supabase
      .from("user_availability")
      .select("id, day_of_week, start_time, end_time, timezone")
      .eq("user_id", userId)
      .order("day_of_week", { ascending: true }).order("start_time", {ascending:true});

    if (error) {
      console.error("Erreur availability :", error);
      return;
    }
    if (currentUserId.current === userId) setAvailability(prev => JSON.stringify(prev) === JSON.stringify(data ?? []) ? prev : data ?? []);
  }

  async function loadLookingFor(userId: string) {
    const { data: relations, error: relationError } = await supabase
      .from("user_looking_for")
      .select("option_id")
      .eq("user_id", userId);

    if (relationError) {
      console.error("Erreur user_looking_for :", relationError);
      return;
    }

    const ids = (relations ?? []).map((row) => row.option_id);
    if (ids.length === 0) {
      if (currentUserId.current === userId) setLookingFor(prev => prev.length ? [] : prev);
      return;
    }

    const { data, error } = await supabase
      .from("looking_for_options")
      .select("id, label, slug")
      .in("id", ids);

    if (error) {
      console.error("Erreur looking_for_options :", error);
      return;
    }
    if (currentUserId.current === userId) setLookingFor(prev => JSON.stringify(prev) === JSON.stringify(data ?? []) ? prev : data ?? []);
  }

  async function handleLogout() {
    if (leaving.current) return;
    leaving.current = true;
    setLogoutFailed(false);
    try {
      window.dispatchEvent(new CustomEvent("gamemate:voice-command", { detail: { action: "leave" } }));
      await supabase.rpc("clear_my_device_presence_v22", { p_device_id: presenceDevice });
      const { error } = await supabase.auth.signOut({ scope: "local" });
      if (error) throw error;
      setShowLogin(false);
      navigateTo("home");
    } catch {
      setLogoutFailed(true);
    } finally {
      leaving.current = false;
    }
  }

  async function minimizeWindow() { if (appWindow) await appWindow.minimize(); }
  async function toggleMaximizeWindow() { if (appWindow) await appWindow.toggleMaximize(); }
  async function closeWindow() { if (appWindow) await appWindow.close(); }
  async function startDragging() { if (appWindow) await appWindow.startDragging(); }


  useEffect(() => {
    if (!session?.user?.id) {
      setPendingFriendRequests(0);
      return;
    }

    const userId = session.user.id;
    let mounted = true;

    async function loadPendingFriendRequests() {
      const { count, error } = await supabase
        .from("friendships")
        .select("id", { count: "exact", head: true })
        .eq("addressee_id", userId)
        .eq("status", "pending");

      if (!mounted) return;

      if (error) {
        console.error("Pending friend requests:", error);
        return;
      }

      setPendingFriendRequests(count ?? 0);
    }

    void loadPendingFriendRequests();

    const channel = supabase
      .channel(`friend-request-badge:${userId}`)
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "friendships",
        },
        (payload) => {
          const next = payload.new as
            | { addressee_id?: string; status?: string }
            | null;
          const previous = payload.old as
            | { addressee_id?: string; status?: string }
            | null;

          const concernsUser =
            next?.addressee_id === userId ||
            previous?.addressee_id === userId;

          if (concernsUser) {
            void loadPendingFriendRequests();
          }
        }
      )
      .subscribe();

    return () => {
      mounted = false;
      void supabase.removeChannel(channel);
    };
  }, [session?.user?.id]);


  useEffect(() => {
    if (!session?.user?.id) {
      setUnreadMessages(0);
      return;
    }

    const userId = session.user.id;
    let mounted = true;

    async function loadUnreadMessages() {
      const { data: conversations, error: conversationsError } = await supabase
        .from("conversations")
        .select("id")
        .or(`user_a.eq.${userId},user_b.eq.${userId}`);

      if (!mounted) return;

      if (conversationsError) {
        console.error("Unread messages / conversations:", conversationsError);
        return;
      }

      const conversationIds = (conversations ?? []).map((row) => row.id);

      if (conversationIds.length === 0) {
        setUnreadMessages(0);
        return;
      }

      const { count, error } = await supabase
        .from("messages")
        .select("id", { count: "exact", head: true })
        .in("conversation_id", conversationIds)
        .neq("sender_id", userId)
        .is("read_at", null);

      if (!mounted) return;

      if (error) {
        console.error("Unread messages:", error);
        return;
      }

      setUnreadMessages(count ?? 0);
    }

    void loadUnreadMessages();

    const channel = supabase
      .channel(`message-badge:${userId}`)
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "messages" },
        () => {
          void loadUnreadMessages();
        }
      )
      .subscribe();

    return () => {
      mounted = false;
      void supabase.removeChannel(channel);
    };
  }, [session?.user?.id]);


  useEffect(() => {
    if (!session?.user?.id) {
      setModerationState(EMPTY_MODERATION_STATE);
      return;
    }

    const userId = session.user.id;
    let mounted = true;

    const loadModerationState = async () => {
      const { data, error } = await supabase.rpc("get_my_moderation_state");

      if (!mounted) return;

      if (error) {
        console.error("Moderation state:", error);
        return;
      }

      setModerationState((data ?? EMPTY_MODERATION_STATE) as ModerationState);
    };

    void loadModerationState();

    const channel = supabase
      .channel(`moderation-state:${userId}`)
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "moderation_sanctions",
          filter: `user_id=eq.${userId}`,
        },
        () => void loadModerationState()
      )
      .subscribe();

    const timer = window.setInterval(() => {
      void loadModerationState();
    }, 30000);

    const onVisible = () => {
      if (document.visibilityState === "visible") {
        void loadModerationState();
      }
    };

    document.addEventListener("visibilitychange", onVisible);

    return () => {
      mounted = false;
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisible);
      void supabase.removeChannel(channel);
    };
  }, [session?.user?.id]);


  useEffect(() => {
    if (!session?.user?.id) {
      setOpenSupportTickets(0);
      return;
    }

    let mounted = true;

    const loadOpenSupportTickets = async () => {
      const { count, error } = await supabase
        .from("support_tickets")
        .select("id", { count: "exact", head: true })
        .eq("user_id", session.user.id)
        .not("status", "in", '("resolved","closed")');

      if (!mounted) return;
      if (error) {
        console.error("Support badge:", error);
        return;
      }

      setOpenSupportTickets(count ?? 0);
    };

    void loadOpenSupportTickets();

    const channel = supabase
      .channel(`support-ticket-badge:${session.user.id}`)
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "support_tickets", filter: `user_id=eq.${session.user.id}` },
        () => void loadOpenSupportTickets()
      )
      .subscribe();

    return () => {
      mounted = false;
      void supabase.removeChannel(channel);
    };
  }, [session?.user?.id]);

  function navigateTo(nextSection: Section) {
    if (nextSection !== section) playNavigationSound();
    setPublicProfileUserId(null);
    setStartWithGames(false);
    setStartInCollection(false);
    setSection(nextSection);
    setNavOpen(false);
  }

  const handleNotificationCountsChange = useCallback((counts: { squads: number; mates: number }) => {
    setNotificationCounts((current) => current.squads === counts.squads && current.mates === counts.mates ? current : counts);
  }, []);

  function openSectionNotifications(nextSection: "mates" | "squads") {
    navigateTo(nextSection);
    if (notificationCounts[nextSection] > 0) {
      window.dispatchEvent(new Event("gamemate:open-notifications"));
    }
  }

  const displayName = profile?.display_name || profile?.username || session?.user.email || "Invité";
  const avatarLetter = displayName.slice(0, 1).toUpperCase();
  const profileCompletion = getProfileCompletion({ profile, userGames, gamingDna, availability, lookingFor });

  const performanceStyle = {
    "--gm-glow": `${performance.glow / 100}`,
    "--gm-blur": `${Math.round(6 + (performance.blur / 100) * 18)}px`,
    "--gm-particles": `${performance.particles / 100}`,
    "--gm-motion": `${performance.motion / 100}`,
    "--gm-aurora-duration": `${Math.max(10, 30 - performance.motion * 0.18)}s`,
    "--gm-particle-duration": `${Math.max(16, 44 - performance.motion * 0.24)}s`,
    "--gm-scan-duration": `${Math.max(4, 10 - performance.motion * 0.055)}s`,
    "--gm-pulse-duration": `${Math.max(1.1, 2.5 - performance.motion * 0.012)}s`,
    "--gm-orbit-duration": `${Math.max(12, 34 - performance.motion * 0.18)}s`,
  } as CSSProperties;

  const shouldThrottleEffects = performance.reduceWhenInactive && !windowActive;
  const frameMotion = appearance.animatedFrames && !appearance.reduceMotion && performance.motion > 0 && !shouldThrottleEffects;

  const blockingSanction = moderationState.active_sanctions.find(
    (sanction) => sanction.type === "ban" || sanction.type === "suspension"
  ) ?? null;

  const muteSanction = moderationState.active_sanctions.find(
    (sanction) => sanction.type === "mute"
  ) ?? null;

  const warningSanction = moderationState.active_sanctions.find(
    (sanction) => sanction.type === "warning"
  ) ?? null;

  const visibleNoticeSanction = muteSanction ?? warningSanction;

  return (
    <div
      className={`gm-shell ${frameMotion ? "frames-on" : ""} ui-scale-${uiScale} nav-mode-${navigationMode} accent-${appearance.accent} density-${appearance.density} ${appearance.highContrast ? "contrast-high" : ""} ${appearance.reduceMotion ? "reduced-motion" : ""} ${shouldThrottleEffects ? "is-paused" : ""}`}
      style={performanceStyle}
    >
      <header
        className="gm-windowbar"
        onMouseDown={(event) => {
          if (event.button === 0) void startDragging();
        }}
        onDoubleClick={() => void toggleMaximizeWindow()}
      >
        <div className="gm-windowbar-brand">
          <img src="/hushback/ghost.svg" alt="" />
          <strong>HUSHBACK</strong>
          <span>Companion</span>
        </div>
        <div className="gm-windowbar-spacer" />
        <div
          className="gm-window-controls"
          onMouseDown={(event) => event.stopPropagation()}
          onDoubleClick={(event) => event.stopPropagation()}
        >
          <button type="button" onClick={() => void minimizeWindow()} aria-label="Réduire"><Icon name="minus" size={14} /></button>
          <button type="button" onClick={() => void toggleMaximizeWindow()} aria-label="Agrandir"><Icon name="maximize" size={11} /></button>
          <button type="button" className="close" onClick={() => void closeWindow()} aria-label="Fermer"><Icon name="close" size={14} /></button>
        </div>
      </header>

      <Startup disabled={appearance.reduceMotion || performance.motion === 0} />
      <div className="gm-app">
        <aside className={`gm-sidebar ${navOpen ? "open" : ""}`}>
          <button className="gm-brand" type="button" aria-label="Accueil HUSHBACK" onClick={() => navigateTo("home")}>
            <img className="hb-wide" src="/hushback/logo.svg" alt="" />
            <img className="hb-small" src="/hushback/ghost.svg" alt="" />
          </button>

          <nav className="gm-nav">
            <div className="gm-nav-group">
              <span className="gm-nav-label">PRINCIPAL</span>
              <NavItem active={section === "home"} icon="home" label="Accueil" onClick={() => navigateTo("home")} />
              <NavItem active={section === "play"} icon="play" label="Jouer maintenant" onClick={() => navigateTo("play")} />
              <NavItem active={section === "mates"} icon="search" label="Trouver des joueurs" onClick={() => navigateTo("mates")} />
            </div>

            <div className="gm-nav-group">
              <span className="gm-nav-label">SOCIAL</span>
              <NavItem active={section === "squads"} icon="users" label="Squads" badge={notificationBadges ? notificationCounts.squads : 0} onClick={() => openSectionNotifications("squads")} />
              {session && <NavItem active={false} icon="bell" label="Notifications" badge={notificationBadges ? notificationCounts.mates : 0} onClick={()=>{
                setNavOpen(false);
                window.dispatchEvent(new Event("gamemate:open-notifications"));
              }} />}
              <NavItem active={section === "friends"} icon="user-check" label="Amis" badge={notificationBadges ? pendingFriendRequests : 0} onClick={() => navigateTo("friends")} />
              <NavItem
                active={section === "messages"}
                icon="message-circle"
                label="Messages"
                badge={notificationBadges ? unreadMessages : 0}
                onClick={() => {
                  setMessageTargetUserId(null);
                  navigateTo("messages");
                }}
              />
            </div>

            <div className="gm-nav-group">
              <span className="gm-nav-label">COMPTE</span>
              <NavItem active={section === "profile"} icon="user" label="Mon profil" onClick={() => navigateTo("profile")} />
              <NavItem active={section === "shop"} icon="sparkles" label="Boutique" onClick={() => navigateTo("shop")} />
              {isStaff && <NavItem active={section === "moderation"} icon="shield" label="Modération" onClick={() => navigateTo("moderation")} />}
              <NavItem active={section === "support"} icon="life-buoy" label="Support" badge={notificationBadges ? openSupportTickets : 0} onClick={() => navigateTo("support")} />
              <NavItem active={section === "settings"} icon="settings" label="Paramètres" onClick={() => navigateTo("settings")} />
            </div>
          </nav>

          <div className="gm-sidebar-bottom">
            <button
              type="button"
              className="gm-account-card"
              onClick={() => session ? navigateTo("profile") : setShowLogin("login")}
            >
              <span className="gm-account-avatar">
                {authLoading ? "…" : profile?.avatar_url ? (
                  <img src={profile.avatar_url} alt={displayName} />
                ) : (
                  avatarLetter
                )}
              </span>
              <span>
                <strong>{authLoading ? "Chargement..." : displayName}</strong>
                <small>{session ? (myPresenceText || presenceLabel(myPresenceStatus)) : "Se connecter"}</small>
              </span>
            </button>
          </div>
        </aside>

        {navOpen && <button className="gm-mobile-overlay" type="button" onClick={() => setNavOpen(false)} aria-label="Fermer le menu" />}

        <section className="gm-main">
          <header className="gm-topbar">
            <strong className="hb-section">{publicProfileUserId ? "Profil" : ({
              home: "Accueil", play: "Jouer maintenant", mates: "Trouver des joueurs",
              squads: "Squads", friends: "Amis", messages: "Messages",
              profile: "Mon profil", moderation: "Modération", shop: "Boutique", support: "Support", settings: "Paramètres",
            })[section]}</strong>
            <button
              type="button"
              className="gm-mobile-menu"
              onClick={() => setNavOpen((value) => !value)}
              aria-label="Ouvrir le menu"
            >
              <Icon name="menu" />
            </button>

            <button type="button" className="gm-search" onClick={() => setShowQuickAccess(true)} aria-label="Ouvrir l’accès rapide">
              <Icon name="search" size={17} />
              <span>Rechercher dans HUSHBACK…</span>
              <kbd>Ctrl K</kbd>
            </button>

            <div className="gm-top-actions">
              <UpdateCenter />

              <NotificationCenter
                key={session?.user.id ?? "guest"}
                onOpenInbox={() => { setMessageTargetUserId(null); navigateTo("messages"); }}
                session={session}
                totalCount={pendingFriendRequests + unreadMessages}
                showBell={false}
                onCountsChange={handleNotificationCountsChange}
                onOpenFriends={() => navigateTo("friends")}
                onOpenMessage={(userId) => {
                  setMessageTargetUserId(userId);
                  navigateTo("messages");
                }}
                onOpenSquads={() => navigateTo("squads")}
                onOpenFindMates={() => navigateTo("mates")}
              />

              <button
                type="button"
                className={`gm-top-profile presence-${session ? myPresenceStatus : "offline"}`}
                onClick={() => session ? navigateTo("profile") : setShowLogin("login")}
              >
                <span className="gm-top-avatar">
                  {authLoading ? "…" : profile?.avatar_url ? (
                    <img src={profile.avatar_url} alt={displayName} />
                  ) : (
                    avatarLetter
                  )}
                  {session && <i className="gm-presence-dot" aria-hidden="true" />}
                </span>
                <span>
                  <strong>{displayName}</strong>
                  <small>{session ? (myPresenceText || presenceLabel(myPresenceStatus)) : "Connexion"}</small>
                </span>
              </button>

              <button type="button" className="gm-icon-btn" onClick={() => navigateTo("settings")} aria-label="Paramètres"><Icon name="settings" /></button>
            </div>
          </header>

          {!moderationState.restricted && visibleNoticeSanction && (
            <div className={`gm-sanction-banner ${visibleNoticeSanction.type}`}>
              <div>
                <strong>
                  {visibleNoticeSanction.type === "mute"
                    ? "Messagerie temporairement désactivée"
                    : "Avertissement de modération"}
                </strong>
                <span>{visibleNoticeSanction.reason}</span>
              </div>

              <div className="gm-sanction-banner-meta">
                {visibleNoticeSanction.ends_at && (
                  <span>
                    Jusqu’au {formatSanctionDate(visibleNoticeSanction.ends_at)}
                  </span>
                )}
                <button type="button" onClick={() => navigateTo("support")}>
                  Support
                </button>
              </div>
            </div>
          )}

          <main className={`gm-content gm-section-${section}`}>
            <div
              className={`gm-persistent-squads ${section === "squads" && !publicProfileUserId ? "" : "is-hidden"}`}
              aria-hidden={section !== "squads" || Boolean(publicProfileUserId)}
            >
              <SquadsPage
                onAppearanceChange={setSquadLook}
                key={session?.user.id ?? "guest"}
                session={session}
                onLogin={() => setShowLogin("login")}
                onOpenFriends={() => navigateTo("friends")}
                onOpenMessages={(userId) => {
                  setMessageTargetUserId(userId);
                  navigateTo("messages");
                }}
                onOpenProfile={(userId) => setPublicProfileUserId(userId)}
                onVoiceStateChange={handleVoiceStateChange}
              />
            </div>

            {publicProfileUserId ? (
              <PublicProfilePage
                userId={publicProfileUserId}
                onBack={() => setPublicProfileUserId(null)}
                onOpenMessages={(userId) => {
                  setPublicProfileUserId(null);
                  setMessageTargetUserId(userId);
                  navigateTo("messages");
                }}
                onOpenFriends={() => {
                  setPublicProfileUserId(null);
                  navigateTo("friends");
                }}
                onOpenSquads={() => {
                  setPublicProfileUserId(null);
                  navigateTo("squads");
                }}
                onOpenOwnProfile={() => {
                  setPublicProfileUserId(null);
                  navigateTo("profile");
                }}
              />
            ) : (
              <>
                {section === "home" && session && session.user.id === loadedGamesFor && !userGames.length && skippedGamesFor !== loadedGamesFor && (
                  <section className="hb-welcome">
                    <div><strong>À quoi tu joues ?</strong><small>Ajoute tes jeux, ton niveau et tes envies pour trouver des partenaires.</small></div>
                    <button className="hub-primary" type="button" onClick={()=>{navigateTo("profile");setStartWithGames(true)}}>Choisir mes jeux</button>
                    <button className="hub-more" type="button" onClick={()=>skipGamesFor(loadedGamesFor)}>Plus tard</button>
                  </section>
                )}
                {section === "home" && (
                  <CleanHome
                    squadLook={squadLook}
                    session={session}
                    displayName={displayName}
                    userGames={userGames}
                    profileCompletion={profileCompletion.percent}
                    pendingFriendRequests={pendingFriendRequests}
                    unreadMessages={unreadMessages}
                    voiceSession={voiceSession}
                    onLogin={() => setShowLogin("login")}
                    onSignup={() => setShowLogin("signup")}
                    onPlay={() => navigateTo("play")}
                    onFindMates={() => navigateTo("mates")}
                    onSquads={() => navigateTo("squads")}
                    onFriends={() => navigateTo("friends")}
                    onMessages={() => navigateTo("messages")}
                    onOpenMessage={(userId) => {
                      setMessageTargetUserId(userId);
                      navigateTo("messages");
                    }}
                    onProfile={() => navigateTo("profile")}
                  />
                )}

                {section === "play" && (
                  <PlayNowScreen
                    session={session}
                    userGames={userGames}
                    lookingFor={lookingFor}
                    profileCompletion={profileCompletion.percent}
                    onLogin={() => setShowLogin("login")}
                    onOpenProfile={(userId) => setPublicProfileUserId(userId)}
                    onOpenSettings={() => navigateTo("profile")}
                  />
                )}

                {section === "mates" && (
                  <FindMatesScreen
                    session={session}
                    userGames={userGames}
                    gamingDna={gamingDna}
                    lookingFor={lookingFor}
                    availability={availability}
                    profileCompletion={profileCompletion.percent}
                    onLogin={() => setShowLogin("login")}
                    onOpenProfile={(userId) => setPublicProfileUserId(userId)}
                    onOpenMessages={(userId) => {
                      setMessageTargetUserId(userId);
                      navigateTo("messages");
                    }}
                    onOpenFriends={() => navigateTo("friends")}
                    onOpenSquads={() => navigateTo("squads")}
                    onOpenSettings={() => navigateTo("profile")}
                  />
                )}

                {section === "friends" && (
                  <FriendsPage
                    onFind={() => navigateTo("mates")}
                    session={session}
                    onLogin={() => setShowLogin("login")}
                    onOpenProfile={(userId) => setPublicProfileUserId(userId)}
                    onOpenMessages={(userId) => {
                      setMessageTargetUserId(userId);
                      navigateTo("messages");
                    }}
                  />
                )}

                {section === "messages" && (
                  <MessagesPage
                    session={session}
                    initialUserId={messageTargetUserId}
                    onInitialUserHandled={clearMessageTarget}
                    onLogin={() => setShowLogin("login")}
                    onOpenProfile={(userId) => setPublicProfileUserId(userId)}
                    onUnreadCountChange={setUnreadMessages}
                  />
                )}

                {section === "moderation" && isStaff && accountId && (
                  <StaffDesk key={accountId} client={supabase} userId={accountId} desktop />
                )}
                {section === "shop" && (
                  <Shop motionAllowed={frameMotion} key={session?.user.id ?? "guest"} userId={session?.user.id} onBack={() => {navigateTo("profile");setStartInCollection(true)}} onLogin={() => setShowLogin("login")} />
                )}
                {section === "profile" && (
                  <ProfilePage
                    onShop={() => navigateTo("shop")}
                    key={session?.user.id}
                    gamesReady={session?.user.id===loadedGamesFor}
                    startInCollection={startInCollection}
                    startWithGames={startWithGames}
                    session={session}
                    profile={profile}
                    displayName={displayName}
                    avatarLetter={avatarLetter}
                    userGames={userGames}
                    gamingDna={gamingDna}
                    availability={availability}
                    lookingFor={lookingFor}
                    loading={profileLoading}
                    onLogin={() => setShowLogin("login")}
                  />
                )}

                {section === "support" && (
                  <SupportPage
                    key={session?.user.id ?? "guest"}
                    onSettings={() => navigateTo("settings")}
                    session={session}
                    onLogin={() => setShowLogin("login")}
                  />
                )}

                {section === "settings" && (
                  <SettingsPage
                    key={session?.user.id ?? "guest"}
                    avatar={profile?.avatar_url}
                    onSupport={() => navigateTo("support")}
                    onProfile={() => navigateTo("profile")}
                    session={session}
                    displayName={displayName}
                    uiScale={uiScale}
                    performance={performance}
                    appearance={appearance}
                    navigationMode={navigationMode}
                    notificationBadges={notificationBadges}
                    onScaleChange={setUiScale}
                    onPerformanceChange={setPerformance}
                    onAppearanceChange={setAppearance}
                    onNavigationModeChange={setNavigationMode}
                    onNotificationBadgesChange={setNotificationBadges}
                    onLogin={() => setShowLogin("login")}
                    onLogout={() => void handleLogout()}
                  />
                )}

              </>
            )}
          </main>
        </section>
      </div>

      {voiceSession && (
        <VoiceSessionDock
          session={voiceSession}
          onOpen={() => {
            navigateTo("squads");
            window.dispatchEvent(new CustomEvent("gamemate:open-squad-tab", {
              detail: { tab: "chat", channelId: voiceSession.channelId },
            }));
          }}
        />
      )}

      {/* Hôte global : doit rester monté sur toutes les pages pour recevoir les actions d’appel. */}
      <DirectCallManager
        key="gamemate-global-direct-call-host"
        session={session}
        squadVoiceActive={Boolean(voiceSession)}
        currentDisplayName={displayName}
        currentAvatarUrl={profile?.avatar_url ?? null}
        onOverlayStateChange={setDirectVoiceSession}
        onOpenMessages={(userId) => {
          setMessageTargetUserId(userId);
          navigateTo("messages");
        }}
      />

      <VoiceOverlayManager squadSession={voiceSession} directSession={directVoiceSession} />

      {session && moderationState.restricted && blockingSanction && section !== "support" && (
        <div className="gm-sanction-lock">
          <section className={`gm-sanction-lock-card ${blockingSanction.type}`}>
            <div className="gm-sanction-lock-icon">
              <Icon name={blockingSanction.type === "ban" ? "ban" : "alert-circle"} size={28} />
            </div>

            <span className="gm-sanction-lock-kicker">MODÉRATION HUSHBACK</span>

            <h1>
              {blockingSanction.type === "ban"
                ? "Compte banni"
                : "Compte temporairement suspendu"}
            </h1>

            <p className="gm-sanction-lock-reason">
              {blockingSanction.reason}
            </p>

            <div className="gm-sanction-lock-details">
              <div>
                <small>Sanction</small>
                <strong>
                  {blockingSanction.type === "ban"
                    ? "Bannissement"
                    : "Suspension"}
                </strong>
              </div>

              <div>
                <small>Fin prévue</small>
                <strong>
                  {blockingSanction.ends_at
                    ? formatSanctionDate(blockingSanction.ends_at)
                    : "Durée indéterminée"}
                </strong>
              </div>
            </div>

            <p className="gm-sanction-lock-help">
              Le Support reste accessible si tu souhaites demander des explications
              ou signaler une erreur.
            </p>

            <div className="gm-sanction-lock-actions">
              <button
                type="button"
                className="primary"
                onClick={() => navigateTo("support")}
              >
                Contacter le support
              </button>

              <button
                type="button"
                className="secondary"
                onClick={() => void handleLogout()}
              >
                Se déconnecter
              </button>
            </div>
          </section>
        </div>
      )}

      {logoutFailed && session && (
        <div className="hb-logout-notice" role="alert">
          Déconnexion impossible. Vérifie ta connexion Internet.
          <button type="button" onClick={() => void handleLogout()}>Réessayer</button>
          <button type="button" onClick={() => setLogoutFailed(false)}>Fermer</button>
        </div>
      )}

      {showLogin && !session && (
        <AccountDialog initialMode={showLogin} onClose={() => setShowLogin(false)} />
      )}

      {showQuickAccess && (
        <QuickAccessModal
          currentSection={section}
          connected={Boolean(session)}
          pendingFriendRequests={notificationBadges ? pendingFriendRequests : 0}
          unreadMessages={notificationBadges ? unreadMessages : 0}
          squadNotifications={notificationBadges ? notificationCounts.squads : 0}
          openSupportTickets={notificationBadges ? openSupportTickets : 0}
          voiceSession={voiceSession}
          onClose={() => setShowQuickAccess(false)}
          onLogin={() => {
            setShowQuickAccess(false);
            setShowLogin("login");
          }}
          onOpenVoice={() => {
            setShowQuickAccess(false);
            navigateTo("squads");
            if (voiceSession) {
              window.dispatchEvent(new CustomEvent("gamemate:open-squad-tab", {
                detail: { tab: "chat", channelId: voiceSession.channelId },
              }));
            }
          }}
          onNavigate={(nextSection) => {
            setShowQuickAccess(false);
            if (nextSection === "messages") setMessageTargetUserId(null);
            if (nextSection === "squads") openSectionNotifications(nextSection);
            else navigateTo(nextSection);
          }}
        />
      )}
    </div>
  );
}

type QuickAccessAction = {
  id: string;
  label: string;
  description: string;
  keywords: string;
  icon: IconName;
  section?: Section;
  badge?: number;
  accent?: "cyan" | "violet" | "magenta";
  onSelect?: () => void;
};

function QuickAccessModal({
  currentSection,
  connected,
  pendingFriendRequests,
  unreadMessages,
  squadNotifications,
  openSupportTickets,
  voiceSession,
  onClose,
  onLogin,
  onOpenVoice,
  onNavigate,
}: {
  currentSection: Section;
  connected: boolean;
  pendingFriendRequests: number;
  unreadMessages: number;
  squadNotifications: number;
  openSupportTickets: number;
  voiceSession: VoiceSessionSnapshot | null;
  onClose: () => void;
  onLogin: () => void;
  onOpenVoice: () => void;
  onNavigate: (section: Section) => void;
}) {
  const [query, setQuery] = useState("");
  const [selectedIndex, setSelectedIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement | null>(null);

  const actions = useMemo<QuickAccessAction[]>(() => {
    const navigation: QuickAccessAction[] = [
      { id: "home", section: "home", icon: "home", label: "Accueil", description: "Tableau de bord personnalisé", keywords: "accueil dashboard maison" },
      { id: "play", section: "play", icon: "play", label: "Play Now", description: "Préparer une nouvelle session", keywords: "jouer recherche session rapide" },
      { id: "mates", section: "mates", icon: "search", label: "Trouver des joueurs", description: "Matching et annonces en direct", keywords: "joueurs lfg matching recherche" },
      { id: "squads", section: "squads", icon: "users", label: "Squads", description: "Groupe, chat, vocal et planning", keywords: "equipe groupe vocal planning", badge: squadNotifications },
      { id: "friends", section: "friends", icon: "user-check", label: "Amis", description: "Amis et demandes reçues", keywords: "amis demandes relations", badge: pendingFriendRequests },
      { id: "messages", section: "messages", icon: "message-circle", label: "Messages", description: "Conversations privées", keywords: "messages chat conversation", badge: unreadMessages },
      { id: "shop", section: "shop", icon: "sparkles", label: "Boutique", description: "Cadres et bannières · Stripe Test", keywords: "boutique collection dragon soutien abonnement style" },
      { id: "profile", section: "profile", icon: "user", label: "Mon profil", description: "Identité, jeux et disponibilités", keywords: "profil compte jeux disponibilité" },
      { id: "support", section: "support", icon: "life-buoy", label: "Support", description: "Aide et tickets", keywords: "support aide ticket problème", badge: openSupportTickets },
      { id: "settings", section: "settings", icon: "settings", label: "Paramètres", description: "Audio, apparence et système", keywords: "réglages paramètres audio micro apparence" },
    ];

    if (voiceSession) {
      navigation.unshift({
        id: "active-voice",
        section: "squads",
        icon: voiceSession.muted ? "mic-off" : "headphones",
        label: `Revenir au vocal · ${voiceSession.channelName}`,
        description: `${voiceSession.participantCount || 1} connecté${voiceSession.participantCount > 1 ? "s" : ""}${voiceSession.muted ? " · micro coupé" : ""}`,
        keywords: "vocal salon micro actif rejoindre",
        accent: "cyan",
        onSelect: onOpenVoice,
      });
    }

    if (!connected) {
      navigation.unshift({
        id: "login",
        icon: "log-in",
        label: "Se connecter",
        description: "Ouvrir la connexion HUSHBACK",
        keywords: "connexion compte login",
        accent: "violet",
        onSelect: onLogin,
      });
    }

    return navigation;
  }, [connected, onLogin, onOpenVoice, openSupportTickets, pendingFriendRequests, unreadMessages, squadNotifications, voiceSession]);

  const filteredActions = useMemo(() => {
    const normalizedQuery = normalizeSearch(query.trim());
    if (!normalizedQuery) return actions;
    return actions.filter((action) => normalizeSearch(`${action.label} ${action.description} ${action.keywords}`).includes(normalizedQuery));
  }, [actions, query]);

  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  useEffect(() => {
    setSelectedIndex(0);
  }, [query]);

  const selectAction = (action: QuickAccessAction) => {
    if (action.onSelect) action.onSelect();
    else if (action.section) onNavigate(action.section);
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === "Escape") {
      event.preventDefault();
      onClose();
      return;
    }
    if (event.key === "ArrowDown") {
      event.preventDefault();
      setSelectedIndex((current) => filteredActions.length ? (current + 1) % filteredActions.length : 0);
      return;
    }
    if (event.key === "ArrowUp") {
      event.preventDefault();
      setSelectedIndex((current) => filteredActions.length ? (current - 1 + filteredActions.length) % filteredActions.length : 0);
      return;
    }
    if (event.key === "Enter" && filteredActions[selectedIndex]) {
      event.preventDefault();
      selectAction(filteredActions[selectedIndex]);
    }
  };

  return (
    <div className="gm-quick-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <section className="gm-quick-modal" role="dialog" aria-modal="true" aria-labelledby="gm-quick-title">
        <header className="gm-quick-searchbar">
          <Icon name="search" size={20} />
          <input
            ref={inputRef}
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            onKeyDown={handleKeyDown}
            placeholder="Page, action ou réglage..."
            aria-label="Rechercher dans HUSHBACK"
            aria-controls="gm-quick-results"
            aria-activedescendant={filteredActions[selectedIndex] ? `gm-quick-${filteredActions[selectedIndex].id}` : undefined}
          />
          <kbd>Échap</kbd>
        </header>

        <div className="gm-quick-heading">
          <div><span>ACCÈS RAPIDE</span><h2 id="gm-quick-title">Où veux-tu aller ?</h2></div>
          <small>{filteredActions.length} résultat{filteredActions.length > 1 ? "s" : ""}</small>
        </div>

        <div id="gm-quick-results" className="gm-quick-results" role="listbox">
          {filteredActions.length ? filteredActions.map((action, index) => (
            <button
              id={`gm-quick-${action.id}`}
              key={action.id}
              type="button"
              role="option"
              aria-selected={index === selectedIndex}
              className={`${index === selectedIndex ? "selected" : ""} ${action.section === currentSection ? "current" : ""} ${action.accent ? `accent-${action.accent}` : ""}`}
              onMouseEnter={() => setSelectedIndex(index)}
              onClick={() => selectAction(action)}
            >
              <span className="gm-quick-icon"><Icon name={action.icon} /></span>
              <span className="gm-quick-copy"><strong>{action.label}</strong><small>{action.description}</small></span>
              {action.badge ? <b className="gm-quick-badge">{action.badge > 99 ? "99+" : action.badge}</b> : action.section === currentSection ? <em>OUVERT</em> : null}
              <Icon name="arrow-right" size={16} />
            </button>
          )) : (
            <div className="gm-quick-empty"><Icon name="search" size={28} /><strong>Aucun résultat</strong><p>Essaie « audio », « amis », « vocal » ou « profil ».</p></div>
          )}
        </div>

        <footer className="gm-quick-footer">
          <span><kbd>↑</kbd><kbd>↓</kbd> Naviguer</span>
          <span><kbd>Entrée</kbd> Ouvrir</span>
          <span><kbd>Ctrl K</kbd> Afficher / masquer</span>
        </footer>
      </section>
    </div>
  );
}

function normalizeSearch(value: string) {
  return value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
}


function NavItem({
  active,
  icon,
  label,
  badge = 0,
  onClick,
}: {
  active: boolean;
  icon: IconName;
  label: string;
  badge?: number;
  onClick: () => void;
}) {
  return (
    <button type="button" title={label} aria-label={label} aria-current={active ? "page" : undefined} className={`gm-nav-item ${active ? "active" : ""}`} onClick={onClick}>
      <span className="gm-nav-icon"><Icon name={icon} size={18} /></span>
      <span className="gm-nav-text">{label}</span>
      {badge > 0 && <b className="gm-nav-badge">{badge > 99 ? "99+" : badge}</b>}
    </button>
  );
}

function CleanHome({
  squadLook,
  session,
  displayName,
  userGames,
  profileCompletion,
  pendingFriendRequests,
  unreadMessages,
  voiceSession,
  onLogin,
  onSignup,
  onPlay,
  onFindMates,
  onSquads,
  onFriends,
  onMessages,
  onOpenMessage,
  onProfile,
}: {
  squadLook: SquadLook | null;
  session: Session | null;
  displayName: string;
  userGames: UserGame[];
  profileCompletion: number;
  pendingFriendRequests: number;
  unreadMessages: number;
  voiceSession: VoiceSessionSnapshot | null;
  onLogin: () => void;
  onSignup: () => void;
  onPlay: () => void;
  onFindMates: () => void;
  onSquads: () => void;
  onFriends: () => void;
  onMessages: () => void;
  onOpenMessage: (userId: string) => void;
  onProfile: () => void;
}) {
  if (session) {
    return (
      <HomeDashboard
        squadLook={squadLook}
        session={session}
        displayName={displayName}
        userGames={userGames}
        profileCompletion={profileCompletion}
        pendingFriendRequests={pendingFriendRequests}
        unreadMessages={unreadMessages}
        voiceSession={voiceSession}
        onPlay={onPlay}
        onFindMates={onFindMates}
        onSquads={onSquads}
        onFriends={onFriends}
        onMessages={onMessages}
        onOpenMessage={onOpenMessage}
        onProfile={onProfile}
      />
    );
  }

  return (
    <div className="hb-guest">
      <section className="hb-hero">
        <div className="hb-copy">
          <span className="hb-overline">HUSHBACK COMPANION</span>
          <h1>Trouve ta <em>squad.</em></h1>
          <p>Choisis ton jeu, trouve des mates et rejoins le vocal.</p>
          <div className="hb-actions">
            <button type="button" onClick={onLogin}>Se connecter <Icon name="arrow-right" size={18} /></button>
            <button type="button" onClick={onSignup}>Créer mon compte</button>
          </div>
        </div>
      </section>
      <section className="hb-discover">
        <button type="button" onClick={onPlay}><Icon name="gamepad" /><strong>Jouer maintenant</strong><small>Choisis ton jeu et tes préférences.</small></button>
        <button type="button" onClick={onFindMates}><Icon name="search" /><strong>Trouver des mates</strong><small>Repère les joueurs qui te correspondent.</small></button>
        <button type="button" onClick={onSquads}><Icon name="headphones" /><strong>Mes squads</strong><small>Retrouve tes invitations et tes salons vocaux.</small></button>
      </section>
    </div>
  );
}

export default App;

function VoiceSessionDock({
  session,
  onOpen,
}: {
  session: VoiceSessionSnapshot;
  onOpen: () => void;
}) {
  const sendCommand = (action: "toggle-mute" | "toggle-deafen" | "leave") => {
    window.dispatchEvent(new CustomEvent("gamemate:voice-command", {
      detail: { action, channelId: session.channelId },
    }));
  };

  return (
    <aside className={`gm-voice-dock ${session.speaking ? "is-speaking" : ""}`} aria-label="Salon vocal actif">
      <button type="button" className="gm-voice-dock-main" onClick={onOpen}>
        <span className="gm-voice-dock-signal"><i /><i /><i /></span>
        <span className="gm-voice-dock-copy">
          <small>{session.connecting ? "CONNEXION AU VOCAL" : "VOCAL CONNECTÉ"}</small>
          <strong>{session.channelName}</strong>
          <em>{session.participantCount || 1} connecté{session.participantCount > 1 ? "s" : ""} · Cliquer pour revenir</em>
        </span>
      </button>

      <div className="gm-voice-dock-actions">
        <button
          type="button"
          className={session.muted ? "is-active" : ""}
          onClick={() => sendCommand("toggle-mute")}
          aria-label={session.muted ? "Réactiver le microphone" : "Couper le microphone"}
          title={session.muted ? "Réactiver le microphone" : "Couper le microphone"}
        >
          <Icon name={session.muted ? "mic-off" : "mic"} />
        </button>
        <button
          type="button"
          className={session.deafened ? "is-active" : ""}
          onClick={() => sendCommand("toggle-deafen")}
          aria-label={session.deafened ? "Réactiver le son" : "Couper le son"}
          title={session.deafened ? "Réactiver le son" : "Mode sourd"}
        >
          <Icon name={session.deafened ? "volume-x" : "headphones"} />
        </button>
        <button
          type="button"
          className="leave"
          onClick={() => sendCommand("leave")}
          aria-label="Quitter le salon vocal"
          title="Quitter le vocal"
        >
          <Icon name="log-out" />
        </button>
      </div>
    </aside>
  );
}
