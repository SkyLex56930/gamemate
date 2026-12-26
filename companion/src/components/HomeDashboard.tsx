import { JourneyStrip } from "./Journey";
import { artwork, type SquadLook } from "../lib/squadAppearance";
import { SquadLogo } from "./SquadAppearance";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { Session } from "@supabase/supabase-js";
import { supabase } from "../lib/supabase";
import type { VoiceSessionSnapshot } from "./SquadVoiceRoom";
import { Icon, type IconName } from "./Icon";
import { presenceActivity, type PresenceSnapshot, type PresenceStatus } from "../lib/presence";


type DashboardGame = {
  game_id: string;
  platform_id: string | null;
  is_primary: boolean;
  gameName: string;
  platformName: string | null;
};

type FriendProfile = {
  id: string;
  username: string | null;
  display_name: string | null;
  avatar_url: string | null;
};

type FriendshipRow = {
  requester_id: string;
  addressee_id: string;
};

type OnlineFriend = FriendProfile & {
  presence: PresenceSnapshot;
};

type ConversationRow = {
  id: string;
  user_a: string;
  user_b: string;
  updated_at: string;
};

type MessageRow = {
  id: string;
  conversation_id: string;
  sender_id: string;
  body: string;
  created_at: string;
  read_at: string | null;
};

type ConversationPreview = {
  conversationId: string;
  profile: FriendProfile;
  message: MessageRow | null;
  unread: number;
  updatedAt: string;
};

type SquadMember = {
  user_id: string;
  display_name: string | null;
  username: string | null;
  avatar_url: string | null;
};

type ActiveSquad = {
  squad_id: string;
  name: string;
  game_name: string | null;
  max_members: number;
  members: SquadMember[];
};

type UpcomingSession = {
  session_id: string;
  squad_id: string;
  squad_name: string;
  game_name: string | null;
  title: string;
  mode: string;
  starts_at: string;
  duration_minutes: number;
  max_players: number;
  going_count: number;
  maybe_count: number;
  my_response: "going" | "maybe" | "declined" | null;
};

type LfgPost = {
  post_id: string;
  owner_id: string;
  owner_display_name: string | null;
  owner_username: string | null;
  owner_avatar_url: string | null;
  game_name: string;
  platform_name: string | null;
  title: string;
  mode_text: string | null;
  rank_text: string | null;
  starts_at: string;
  max_players: number;
  current_players: number;
  is_owner: boolean;
  post_status?: string;
  expires_at?: string;
};

type DashboardData = {
  onlineFriends: OnlineFriend[];
  conversations: ConversationPreview[];
  squad: ActiveSquad | null;
  upcomingSession: UpcomingSession | null;
  recommendations: LfgPost[];
};

type Props = {
  squadLook?: SquadLook | null;
  session: Session;
  displayName: string;
  userGames: DashboardGame[];
  profileCompletion: number;
  pendingFriendRequests: number;
  unreadMessages: number;
  voiceSession: VoiceSessionSnapshot | null;
  onPlay: () => void;
  onFindMates: () => void;
  onSquads: () => void;
  onFriends: () => void;
  onMessages: () => void;
  onOpenMessage: (userId: string) => void;
  onGuide: () => void;
  onProfile: () => void;
};

const EMPTY_DATA: DashboardData = {
  onlineFriends: [],
  conversations: [],
  squad: null,
  upcomingSession: null,
  recommendations: [],
};

export default function HomeDashboard({
  squadLook,
  session,
  displayName,
  userGames,
  profileCompletion,
  pendingFriendRequests,
  unreadMessages,
  voiceSession,
  onPlay,
  onFindMates,
  onSquads,
  onFriends,
  onMessages,
  onOpenMessage,
  onProfile,
  onGuide,
}: Props) {
  const [activity, setActivity] = useState<"messages" | "friends">("messages");
  const [data, setData] = useState<DashboardData>(EMPTY_DATA);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");
  const requestIdRef = useRef(0);
  const userId = session.user.id;
  const firstName = displayName.split(" ")[0] || displayName;
  const primaryGame = useMemo(
    () => userGames.find((game) => game.is_primary) ?? userGames[0] ?? null,
    [userGames]
  );

  const loadDashboard = useCallback(async (background = false) => {
    const requestId = ++requestIdRef.current;
    if (background) setRefreshing(true);
    else setLoading(true);
    setError("");

    const [friendshipsResult, conversationsResult, squadResult, lfgResult, scheduleResult] = await Promise.all([
      supabase
        .from("friendships")
        .select("requester_id, addressee_id")
        .eq("status", "accepted")
        .or(`requester_id.eq.${userId},addressee_id.eq.${userId}`),
      supabase
        .from("conversations")
        .select("id, user_a, user_b, updated_at")
        .or(`user_a.eq.${userId},user_b.eq.${userId}`)
        .order("updated_at", { ascending: false })
        .limit(8),
      supabase.rpc("get_my_squad_state"),
      supabase.rpc("get_lfg_feed_v8", {
        p_game_id: primaryGame ? Number(primaryGame.game_id) : null,
        p_scope: "all",
        p_limit: 8,
      }),
      supabase.rpc("get_my_scheduled_sessions_v12", {
        p_squad_id: null,
        p_limit: 1,
      }),
    ]);

    if (requestId !== requestIdRef.current) return;

    const errors = [
      friendshipsResult.error,
      conversationsResult.error,
      squadResult.error,
      lfgResult.error,
      scheduleResult.error,
    ].filter(Boolean);

    const friendships = (friendshipsResult.data ?? []) as FriendshipRow[];
    const conversations = (conversationsResult.data ?? []) as ConversationRow[];
    const friendIds = Array.from(new Set(friendships.map((row) => (
      row.requester_id === userId ? row.addressee_id : row.requester_id
    ))));
    const conversationUserIds = conversations.map((conversation) => (
      conversation.user_a === userId ? conversation.user_b : conversation.user_a
    ));
    const profileIds = Array.from(new Set([...friendIds, ...conversationUserIds]));
    const conversationIds = conversations.map((conversation) => conversation.id);

    let profiles: FriendProfile[] = [];
    let presenceRows: PresenceSnapshot[] = [];
    let messages: MessageRow[] = [];

    const [profilesResult, presenceResult, messagesResult] = await Promise.all([
      profileIds.length > 0
        ? supabase.from("profiles").select("id, username, display_name, avatar_url").in("id", profileIds)
        : Promise.resolve({ data: [], error: null }),
      friendIds.length > 0
        ? supabase.rpc("get_presence_v15", { p_user_ids: friendIds })
        : Promise.resolve({ data: [], error: null }),
      conversationIds.length > 0
        ? supabase
          .from("messages")
          .select("id, conversation_id, sender_id, body, created_at, read_at")
          .in("conversation_id", conversationIds)
          .order("created_at", { ascending: false })
          .limit(160)
        : Promise.resolve({ data: [], error: null }),
    ]);

    if (requestId !== requestIdRef.current) return;

    if (profilesResult.error || presenceResult.error || messagesResult.error) {
      errors.push(profilesResult.error, presenceResult.error, messagesResult.error);
    }

    profiles = (profilesResult.data ?? []) as FriendProfile[];
    presenceRows = (presenceResult.data ?? []) as PresenceSnapshot[];
    messages = (messagesResult.data ?? []) as MessageRow[];

    const profileMap = new Map(profiles.map((profile) => [profile.id, profile]));
    const presenceMap = new Map(presenceRows.map((presence) => [presence.user_id, presence]));
    const onlineFriends = friendIds
      .map((friendId) => {
        const profile = profileMap.get(friendId);
        const presence = presenceMap.get(friendId);
        if (!profile || !presence || presence.status === "offline") return null;
        return { ...profile, presence } as OnlineFriend;
      })
      .filter((friend): friend is OnlineFriend => Boolean(friend))
      .sort((a, b) => presenceRank(a.presence.status) - presenceRank(b.presence.status));

    const latestMap = new Map<string, MessageRow>();
    const unreadMap = new Map<string, number>();
    for (const message of messages) {
      if (!latestMap.has(message.conversation_id)) latestMap.set(message.conversation_id, message);
      if (message.sender_id !== userId && !message.read_at) {
        unreadMap.set(message.conversation_id, (unreadMap.get(message.conversation_id) ?? 0) + 1);
      }
    }

    const conversationPreviews = conversations
      .map((conversation) => {
        const otherId = conversation.user_a === userId ? conversation.user_b : conversation.user_a;
        const profile = profileMap.get(otherId);
        if (!profile) return null;
        return {
          conversationId: conversation.id,
          profile,
          message: latestMap.get(conversation.id) ?? null,
          unread: unreadMap.get(conversation.id) ?? 0,
          updatedAt: latestMap.get(conversation.id)?.created_at ?? conversation.updated_at,
        };
      })
      .filter((preview): preview is ConversationPreview => Boolean(preview))
      .sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime());

    const squadPayload = squadResult.data as { active_squad?: ActiveSquad | null } | null;
    const lfgPosts = (lfgResult.data ?? []) as LfgPost[];
    const scheduledSessions = (scheduleResult.data ?? []) as UpcomingSession[];
    const externalPosts = lfgPosts.filter((post) => !post.is_owner && post.current_players < post.max_players
      && (!post.post_status || post.post_status === "open")
      && (!post.expires_at || Date.parse(post.expires_at) > Date.now()));

    setData({
      onlineFriends,
      conversations: conversationPreviews,
      squad: squadPayload?.active_squad ?? null,
      upcomingSession: scheduledSessions[0] ?? null,
      recommendations: externalPosts.slice(0, 4),
    });
    setError(errors.length > 0 ? "Certaines informations n’ont pas pu être actualisées." : "");
    setLoading(false);
    setRefreshing(false);
  }, [primaryGame, userId]);

  useEffect(() => {
    void loadDashboard();
    return () => {
      requestIdRef.current += 1;
    };
  }, [loadDashboard]);

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | null = null;
    const refreshSoon = () => {
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => void loadDashboard(true), 260);
    };

    const channel = supabase
      .channel(`home-dashboard-v11:${userId}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "friendships" }, refreshSoon)
      .on("postgres_changes", { event: "*", schema: "public", table: "user_presence" }, refreshSoon)
      .on("postgres_changes", { event: "*", schema: "public", table: "conversations" }, refreshSoon)
      .on("postgres_changes", { event: "*", schema: "public", table: "messages" }, refreshSoon)
      .on("postgres_changes", { event: "*", schema: "public", table: "squads" }, refreshSoon)
      .on("postgres_changes", { event: "*", schema: "public", table: "squad_members" }, refreshSoon)
      .on("postgres_changes", { event: "*", schema: "public", table: "squad_scheduled_sessions" }, refreshSoon)
      .on("postgres_changes", { event: "*", schema: "public", table: "squad_scheduled_session_responses" }, refreshSoon)
      .on("postgres_changes", { event: "*", schema: "public", table: "lfg_posts_v8" }, refreshSoon)
      .on("postgres_changes", { event: "*", schema: "public", table: "lfg_applications_v8" }, refreshSoon)
      .subscribe();

    const refreshOnFocus = () => void loadDashboard(true);
    window.addEventListener("focus", refreshOnFocus);

    return () => {
      if (timer) clearTimeout(timer);
      window.removeEventListener("focus", refreshOnFocus);
      void supabase.removeChannel(channel);
    };
  }, [loadDashboard, userId]);

  function openPlanning() {
    sessionStorage.setItem("gamemate-open-squad-tab", "planning");
    window.dispatchEvent(new CustomEvent("gamemate:open-squad-tab", { detail: "planning" }));
    onSquads();
  }

  function openListings() {
    sessionStorage.setItem("gamemate-find-mates-mode", "live");
    onFindMates();
  }

  const squad = data.squad;
  const look = squadLook && squadLook.viewer === session.user.id && squad?.squad_id === squadLook.squad_id ? squadLook : null;
  const next = data.upcomingSession;
  return (
    <div className="hub-home">
      {error && <div role="alert" className="hub-warning">{error}<button onClick={() => void loadDashboard()}>Réessayer</button></div>}
      <div className="hub-grid">
        <section className="hb-hero">
          <div className="hb-copy">
            <span className="hb-overline">{primaryGame ? [primaryGame.gameName,primaryGame.platformName].filter(Boolean).join(" · ") : "Hushback"}</span>
            <h1 title={firstName}>Salut, <em>{firstName} !</em></h1>
            <p>{primaryGame ? "Avec qui tu joues aujourd’hui ?" : "Choisis tes jeux pour découvrir des joueurs."}</p>
            <div className="hb-actions">
              <button onClick={primaryGame ? onPlay : onProfile}><Icon name={primaryGame ? "play" : "plus"} size={17}/>{primaryGame ? "Jouer maintenant" : "Ajouter un jeu"}</button>
              <button onClick={onFindMates}><Icon name="search" size={16}/>Trouver des mates</button>
            </div>
          </div>
        </section>

        <section className="hub-box hub-squad" style={look ? artwork(look) : undefined} data-art={!!look}>
          <header><h2>Ma squad</h2><button onClick={onSquads}>Ouvrir <Icon name="arrow-right" size={15}/></button></header>
          {loading ? <DashboardSkeleton rows={2}/> : squad ? <>
            <button className="hub-row" onClick={onSquads}>
              {look ? <SquadLogo name={squad.name} look={look}/> : <b className="hub-symbol">{squad.name.slice(0,2).toUpperCase()}</b>}
              <span><strong>{squad.name}</strong><small>{squad.game_name || "Multi-jeux"}</small></span>
            </button>
            <div className="hub-stack">{squad.members.slice(0,6).map(m => <DashboardAvatar key={m.user_id} profile={{...m,id:m.user_id}}/>)}
              <small>{squad.members.length}/{squad.max_members} membres</small>
            </div>
          </> : <DashboardEmpty icon="users" title="Pas encore de squad" text="Invite tes amis à jouer ensemble." action="Créer ou rejoindre" onAction={onSquads}/>}
          {(voiceSession || next || squad) && <button className="hub-row hub-schedule" onClick={voiceSession ? onSquads : openPlanning}>
            <Icon name={voiceSession ? "headphones" : "calendar"} size={20}/>
            <span><strong>{voiceSession?.channelName || next?.title || "Planifier une partie"}</strong>
              <small>{voiceSession ? (voiceSession.participantCount || 1) + " en vocal · " + (voiceSession.muted ? "Micro coupé" : "Micro actif") : next ? scheduleDateLabel(next.starts_at) : "Voir le calendrier"}</small></span>
            <Icon name="chevron-right" size={15}/>
          </button>}
        </section>

        <JourneyStrip/>

        <section className="hub-box hub-feed">
          <header><h2>Parties à rejoindre</h2><button onClick={openListings}>Toutes les annonces <Icon name="arrow-right" size={15}/></button></header>
          {loading ? <DashboardSkeleton rows={3}/> : data.recommendations.length ? data.recommendations.map(post =>
            <button key={post.post_id} className="hub-row" onClick={openListings}>
              <b className="hub-symbol">{post.game_name.slice(0,2).toUpperCase()}</b>
              <span><strong>{post.title}</strong><small>{[post.game_name,post.platform_name,post.mode_text,post.rank_text].filter(Boolean).join(" · ")}</small></span>
              <i><Icon name="users" size={15}/>{post.current_players}/{post.max_players}</i>
              <time>{startLabel(post.starts_at)}</time><Icon name="chevron-right" size={16}/>
            </button>) : <DashboardEmpty icon="gamepad" title="Aucune annonce pour le moment" text={primaryGame ? "Lance la première partie sur " + primaryGame.gameName + "." : "Renseigne ton jeu principal pour personnaliser cette sélection."} action={primaryGame ? "Ouvrir les annonces" : "Mon profil"} onAction={primaryGame ? openListings : onProfile}/>}
        </section>

        <section className="hub-box hub-social">
          <div className="hub-tabs">
            <button aria-pressed={activity==="messages"} onClick={()=>setActivity("messages")}>Messages {unreadMessages>0 && <b>{unreadMessages}</b>}</button>
            <button aria-pressed={activity==="friends"} onClick={()=>setActivity("friends")}><i/>{data.onlineFriends.length} en ligne</button>
          </div>
          {loading ? <DashboardSkeleton rows={3}/> : activity === "messages" ? data.conversations.length ? data.conversations.slice(0,4).map(c =>
            <button className="hub-row" key={c.conversationId} onClick={()=>onOpenMessage(c.profile.id)}>
              <DashboardAvatar profile={c.profile}/><span><strong>{profileName(c.profile)}</strong><small>{c.message ? messagePreview(c.message.body) : "Écrire un message"}</small></span>
              {c.unread ? <b>{c.unread}</b> : <time>{relativeTime(c.updatedAt)}</time>}
            </button>) : <DashboardEmpty icon="message-circle" title="Aucune discussion" text="Choisis un ami pour commencer." action="Voir mes amis" onAction={onFriends}/>
           : data.onlineFriends.length ? data.onlineFriends.slice(0,4).map(f =>
            <button className="hub-row" key={f.id} onClick={()=>onOpenMessage(f.id)}>
              <DashboardAvatar profile={f} status={f.presence.status}/><span><strong>{profileName(f)}</strong><small>{presenceActivity(f.presence)}</small></span><Icon name="message-circle" size={16}/>
            </button>) : <DashboardEmpty icon="users" title="Aucun ami en ligne" text="Trouve des joueurs disponibles." action="Découvrir" onAction={onFindMates}/>}
          <button className="hub-more" onClick={activity==="friends" ? onFriends : onMessages}>{activity==="friends" ? "Tous mes amis" : "Toutes les discussions"} <Icon name="arrow-right" size={15}/></button>
        </section>
      </div>
      <footer>
        <button onClick={onProfile}><Icon name="user" size={18}/>{profileCompletion===100 ? "Profil complet" : profileAction(profileCompletion,userGames.length)}<progress value={profileCompletion} max="100"/>{profileCompletion}%</button>
        <button onClick={onFriends}><Icon name="user-plus" size={17}/>{pendingFriendRequests} {pendingFriendRequests === 1 ? "demande reçue" : "demandes reçues"}</button>
        <button onClick={onGuide}><Icon name="zap" size={16}/>Guide de bienvenue</button>
        <button disabled={refreshing} onClick={()=>void loadDashboard(true)}><Icon name="refresh" size={15}/>{refreshing ? "Actualisation…" : "Actualiser"}</button>
      </footer>
    </div>
  );
}

function DashboardAvatar({ profile, status }: { profile: FriendProfile; status?: PresenceStatus }) {
  return (
    <span className="hub-avatar">
      {profile.avatar_url ? <img src={profile.avatar_url} alt="" /> : profileName(profile).slice(0, 1).toUpperCase()}
      {status && <i className={status} />}
    </span>
  );
}

function presenceRank(status: PresenceStatus) {
  return status === "online" ? 0 : status === "away" ? 1 : status === "dnd" ? 2 : 3;
}

function DashboardEmpty({ icon, title, text, action, onAction }: { icon: IconName; title: string; text: string; action: string; onAction: () => void }) {
  return (
    <div className="hub-empty"><span><Icon name={icon} /></span><strong>{title}</strong><p>{text}</p><button type="button" onClick={onAction}>{action}</button></div>
  );
}

function DashboardSkeleton({ rows }: { rows: number }) {
  return <div className="hub-loading">{Array.from({ length: rows }, (_, index) => <i key={index} />)}</div>;
}

function profileName(profile: FriendProfile) {
  return profile.display_name || profile.username || "Joueur";
}

function messagePreview(body: string) {
  return body.includes("\n[gm-voice:v1]") ? "🎙️ Message vocal" : body;
}

function relativeTime(value: string) {
  const minutes = Math.max(0, Math.floor((Date.now() - new Date(value).getTime()) / 60_000));
  if (minutes < 1) return "maintenant";
  if (minutes < 60) return `${minutes} min`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours} h`;
  return `${Math.floor(hours / 24)} j`;
}

function startLabel(value: string) {
  const start = new Date(value);
  const minutes = Math.round((start.getTime() - Date.now()) / 60_000);
  if (minutes <= 0) return "Maintenant";
  if (minutes < 60) return `Dans ${minutes} min`;
  if (minutes < 24 * 60) return `Dans ${Math.round(minutes / 60)} h`;
  return start.toLocaleDateString("fr-FR", { day: "2-digit", month: "short" });
}

function scheduleDateLabel(value: string) {
  const date = new Date(value);
  const today = new Date();
  const tomorrow = new Date(today);
  tomorrow.setDate(today.getDate() + 1);
  const sameDay = (left: Date, right: Date) => left.toDateString() === right.toDateString();
  const day = sameDay(date, today) ? "Aujourd’hui" : sameDay(date, tomorrow) ? "Demain" : date.toLocaleDateString("fr-FR", { weekday: "short", day: "2-digit", month: "short" });
  return `${day} à ${date.toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" })}`;
}

function profileAction(completion: number, gameCount: number) {
  if (gameCount === 0) return "Ajoute ton premier jeu";
  if (completion < 50) return "Continue la configuration";
  if (completion < 80) return "Précise ton style de jeu";
  return "Finalise les derniers détails";
}
