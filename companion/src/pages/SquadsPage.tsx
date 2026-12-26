import { PlayerLink, usePlayerLink } from "../components/PlayerLink";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { Session } from "@supabase/supabase-js";
import { supabase } from "../lib/supabase";
import { playMessageSendSound } from "../lib/audio";
import SquadGameSession from "../components/SquadGameSession";
import SquadDialog from "../components/SquadDialog";
import SquadSchedule, { useSquadSchedule } from "../components/SquadSchedule";
import SquadVoiceRoom, { type VoiceSessionSnapshot } from "../components/SquadVoiceRoom";
import { Icon, type IconName } from "../components/Icon";
import { presenceActivity, type PresenceSnapshot, type PresenceStatus } from "../lib/presence";
import "./SquadsPage.css";
import { SquadLogo, SquadStudio } from "../components/SquadAppearance";
import { artwork, customArt, defaults, useSquadAppearance, type Appearance, type SquadLook } from "../lib/squadAppearance";
import { CreateTeam, SquadsHeading } from "../components/SquadBuilder";
import { GameTile } from "../components/SessionKit";

type Props = {
  session: Session | null;
  onLogin: () => void;
  onOpenFriends: () => void;
  onOpenMessages: (userId: string) => void;
  onOpenProfile: (userId: string) => void;
  onAppearanceChange?: (look: SquadLook | null) => void;
  onVoiceStateChange?: (snapshot: VoiceSessionSnapshot | null) => void;
};

type Game = {
  id: number;
  name: string;
};

type Member = {
  user_id: string;
  display_name: string | null;
  username: string | null;
  avatar_url: string | null;
  role: "owner" | "member";
  joined_at: string;
  presence: PresenceSnapshot;
};

type SquadChannel = {
  id: string;
  name: string;
  position: number;
  is_default: boolean;
  channel_type: "text" | "voice";
  created_at: string;
};

type SquadMessage = {
  id: string;
  channel_id: string;
  sender_id: string;
  sender_display_name: string | null;
  sender_username: string | null;
  sender_avatar_url: string | null;
  body: string;
  created_at: string;
};

type ActiveSquad = {
  squad_id: string;
  owner_id: string;
  name: string;
  description: string | null;
  game_id: number | null;
  game_name: string | null;
  max_members: number;
  created_at: string;
  members: Member[];
  channels: SquadChannel[];
  messages: SquadMessage[];
};

type IncomingInvite = {
  invite_id: string;
  squad_id: string;
  squad_name: string;
  sender_id: string;
  sender_display_name: string | null;
  sender_username: string | null;
  sender_avatar_url: string | null;
  game_id: number | null;
  game_name: string | null;
  max_members: number;
  created_at: string;
};

type OutgoingInvite = {
  invite_id: string;
  recipient_id: string;
  recipient_display_name: string | null;
  recipient_username: string | null;
  recipient_avatar_url: string | null;
  created_at: string;
};

type SquadState = {
  active_squad: ActiveSquad | null;
  incoming_invites: IncomingInvite[];
  outgoing_invites: OutgoingInvite[];
};

type FriendProfile = {
  id: string;
  username: string | null;
  display_name: string | null;
  avatar_url: string | null;
  region: string | null;
  presence: PresenceSnapshot;
};

type Friendship = {
  requester_id: string;
  addressee_id: string;
  status: string;
};

type Tab = "overview" | "planning" | "session" | "members" | "chat" | "invite" | "settings";

const SQUAD_TAB_REQUEST_KEY = "gamemate-open-squad-tab";

function readInitialSquadTab(): Tab {
  const requested = sessionStorage.getItem(SQUAD_TAB_REQUEST_KEY);
  if (requested === "session" || requested === "planning") {
    sessionStorage.removeItem(SQUAD_TAB_REQUEST_KEY);
    return requested;
  }
  return "overview";
}

const EMPTY_STATE: SquadState = {
  active_squad: null,
  incoming_invites: [],
  outgoing_invites: [],
};

export default function SquadsPage({
  session,
  onLogin,
  onOpenFriends,
  onOpenMessages,
  onOpenProfile,
  onVoiceStateChange,
  onAppearanceChange,
}: Props) {
  const [state, setState] = useState<SquadState>(EMPTY_STATE);
  const [games, setGames] = useState<Game[]>([]);
  const [friends, setFriends] = useState<FriendProfile[]>([]);
  const [tab, setTab] = useState<Tab>(readInitialSquadTab);
  const [planFromOverview, setPlanFromOverview] = useState(false);
  const [loading, setLoading] = useState(true);
  const [working, setWorking] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const [createName, setCreateName] = useState("");
  const [createGameId, setCreateGameId] = useState("");
  const [createMax, setCreateMax] = useState(6);

  const [editName, setEditName] = useState("");
  const [editDescription, setEditDescription] = useState("");
  const [editGameId, setEditGameId] = useState("");
  const [editMax, setEditMax] = useState(6);

  const [friendQuery, setFriendQuery] = useState("");
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [selectedChannelId, setSelectedChannelId] = useState("");
  const [newChannelName, setNewChannelName] = useState("");
  const [newChannelType, setNewChannelType] = useState<"text" | "voice">("text");
  const [editingChannelId, setEditingChannelId] = useState<string | null>(null);
  const [editingChannelName, setEditingChannelName] = useState("");
  const [confirmAction, setConfirmAction] = useState<
    | { type: "dissolve" }
    | { type: "leave" }
    | { type: "kick"; member: Member }
    | { type: "transfer"; member: Member }
    | null
  >(null);

  const [deleteTarget, setDeleteTarget] = useState<SquadChannel | null>(null);
  const chatBottomRef = useRef<HTMLDivElement | null>(null);

  const userId = session?.user?.id ?? null;
  const draftKey = [userId, selectedChannelId].join("/");
  const chatDraft = drafts[draftKey] || "";
  const setChatDraft = (value: string) => setDrafts((old) => ({ ...old, [draftKey]: value }));
  useEffect(() => setDrafts({}), [userId]);
  const squad = state.active_squad;
  const isOwner = Boolean(squad && squad.owner_id === userId);
  const design = useSquadAppearance(squad?.squad_id, userId, onAppearanceChange);
  const [preview,setPreview] = useState<SquadLook|null>(null);
  const look = (isOwner && tab === "settings" && preview?.squad_id === squad?.squad_id ? preview : null) ?? design.saved ?? defaults;

  useEffect(() => {
    if (tab !== "planning") setPlanFromOverview(false);
  }, [tab]);
  useEffect(() => {
    setConfirmAction(null);
    setDeleteTarget(null);
    setEditingChannelId(null);
    setNewChannelName("");
    setFriendQuery("");
  }, [squad?.squad_id, isOwner]);
  useEffect(() => {
    if (!notice) return;
    const timeout = setTimeout(() => setNotice(""), 4000);
    return () => clearTimeout(timeout);
  }, [notice]);
  useEffect(() => {
    if (squad && !isOwner && tab === "invite") setTab("overview");
  }, [squad, isOwner, tab]);
  // Background messages and presence events must not reset partially edited settings.
  useEffect(() => {
    setEditName(squad?.name ?? "");
    setEditDescription(squad?.description ?? "");
    setEditGameId(squad?.game_id == null ? "" : String(squad.game_id));
    setEditMax(squad?.max_members ?? 6);
  }, [squad?.squad_id, squad?.name, squad?.description, squad?.game_id, squad?.max_members]);

  const loadState = useCallback(
    async (background = false) => {
      if (!userId) {
        setState(EMPTY_STATE);
        setFriends([]);
        setLoading(false);
        return;
      }

      if (!background) setLoading(true);
      setError("");

      const [stateResult, gamesResult, friendshipsResult] = await Promise.all([
        supabase.rpc("get_my_squad_state"),
        supabase.from("games").select("id, name").order("name"),
        supabase
          .from("friendships")
          .select("requester_id, addressee_id, status")
          .eq("status", "accepted")
          .or(`requester_id.eq.${userId},addressee_id.eq.${userId}`),
      ]);

      if (stateResult.error) {
        console.error("Squad state:", stateResult.error);
        setError("Impossible de charger ta squad.");
        setLoading(false);
        return;
      }

      const nextState = (stateResult.data ?? EMPTY_STATE) as SquadState;

      if (!gamesResult.error) {
        setGames((gamesResult.data ?? []) as Game[]);
      }

      const friendIds = friendshipsResult.error
        ? []
        : ((friendshipsResult.data ?? []) as Friendship[]).map((row) =>
            row.requester_id === userId ? row.addressee_id : row.requester_id,
          );
      const memberIds = nextState.active_squad?.members.map((member) => member.user_id) ?? [];
      const presenceIds = Array.from(new Set([...friendIds, ...memberIds]));
      const presenceResult =
        presenceIds.length > 0
          ? await supabase.rpc("get_presence_v15", { p_user_ids: presenceIds })
          : { data: [], error: null };
      const presenceMap = new Map<string, PresenceSnapshot>(
        ((presenceResult.data ?? []) as PresenceSnapshot[]).map((presence) => [presence.user_id, presence]),
      );

      const hydratedSquad = nextState.active_squad
        ? {
            ...nextState.active_squad,
            members: nextState.active_squad.members.map((member) => ({
              ...member,
              presence: presenceMap.get(member.user_id) ?? offlinePresence(member.user_id),
            })),
          }
        : null;

      setState({
        active_squad: hydratedSquad,
        incoming_invites: nextState.incoming_invites ?? [],
        outgoing_invites: nextState.outgoing_invites ?? [],
      });

      if (!friendshipsResult.error) {
        const ids = friendIds;

        if (ids.length > 0) {
          const { data: profiles } = await supabase
            .from("profiles")
            .select("id, username, display_name, avatar_url, region")
            .in("id", ids);

          setFriends(
            (profiles ?? []).map((profile) => ({
              ...profile,
              presence: presenceMap.get(profile.id) ?? offlinePresence(profile.id),
            })) as FriendProfile[],
          );
        } else {
          setFriends([]);
        }
      }

      if (nextState.active_squad) {
        const channels = nextState.active_squad.channels ?? [];
        setSelectedChannelId((current) => {
          if (current && channels.some((channel) => channel.id === current)) return current;
          return channels.find((channel) => channel.is_default)?.id ?? channels[0]?.id ?? "";
        });
      }

      setLoading(false);
    },
    [userId],
  );

  useEffect(() => {
    void loadState();
  }, [loadState]);

  useEffect(() => {
    function openRequestedTab(event: Event) {
      const requested = (event as CustomEvent<string | { tab: string; channelId?: string }>).detail;
      const requestedTab = typeof requested === "string" ? requested : requested?.tab;
      if (requestedTab === "session" || requestedTab === "planning") {
        sessionStorage.removeItem(SQUAD_TAB_REQUEST_KEY);
        setTab(requestedTab);
      } else if (requestedTab === "chat") {
        setTab("chat");
        if (typeof requested !== "string" && requested.channelId) {
          setSelectedChannelId(requested.channelId);
        }
      }
    }

    window.addEventListener("gamemate:open-squad-tab", openRequestedTab);
    return () => window.removeEventListener("gamemate:open-squad-tab", openRequestedTab);
  }, []);

  useEffect(() => {
    if (!userId) return;

    const channel = supabase
      .channel(`squads-clean:${userId}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "squads" }, () => void loadState(true))
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "squad_members" },
        () => void loadState(true),
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "squad_invites" },
        () => void loadState(true),
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "user_presence" },
        () => void loadState(true),
      )
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "squad_messages" },
        () => void loadState(true),
      )
      .subscribe();

    return () => {
      void supabase.removeChannel(channel);
    };
  }, [userId, loadState]);

  useEffect(() => {
    if (tab === "chat") {
      requestAnimationFrame(() => {
        const log = chatBottomRef.current?.parentElement;
        if (log) log.scrollTop = log.scrollHeight;
      });
    }
  }, [tab, selectedChannelId, squad?.messages?.[squad.messages.length - 1]?.id]);

  const availableFriends = useMemo(() => {
    if (!squad) return friends;

    const memberIds = new Set(squad.members.map((member) => member.user_id));
    const pendingIds = new Set(state.outgoing_invites.map((invite) => invite.recipient_id));
    const q = friendQuery.trim().toLowerCase();

    return friends
      .filter((friend) => !memberIds.has(friend.id) && !pendingIds.has(friend.id))
      .filter((friend) => {
        if (!q) return true;
        return [friend.display_name, friend.username, friend.region]
          .filter(Boolean)
          .join(" ")
          .toLowerCase()
          .includes(q);
      })
      .sort((a, b) => presenceRank(a.presence.status) - presenceRank(b.presence.status));
  }, [friends, squad, state.outgoing_invites, friendQuery]);

  async function createSquad() {
    if (!createName.trim() || working === "create") return;
    setWorking("create");
    setError("");
    setNotice("");

    const { error: createError } = await supabase.rpc("create_squad", {
      p_name: createName.trim(),
      p_game_id: createGameId ? Number(createGameId) : null,
      p_max_members: createMax,
    });

    if (createError) {
      setError(
        createError.message.includes("already_in_active_squad")
          ? "Tu es déjà dans une squad active."
          : "Impossible de créer la squad.",
      );
    } else {
      setNotice("Squad créée.");
      setTab("overview");
      await loadState(true);
    }

    setWorking(null);
  }

  async function respondInvite(inviteId: string, accept: boolean) {
    setWorking(inviteId);
    setError("");
    setNotice("");

    const { error: responseError } = await supabase.rpc("respond_to_squad_invite", {
      p_invite_id: inviteId,
      p_accept: accept,
    });

    if (responseError) {
      setError(
        responseError.message.includes("already_in_active_squad")
          ? "Quitte d’abord ta squad actuelle."
          : responseError.message.includes("squad_full")
            ? "Cette squad est complète."
            : "Impossible de répondre à l’invitation.",
      );
    } else {
      setNotice(accept ? "Tu as rejoint la squad." : "Invitation refusée.");
      await loadState(true);
    }

    setWorking(null);
  }

  async function inviteFriend(friendId: string) {
    setWorking(friendId);
    setError("");
    setNotice("");

    const { data, error: inviteError } = await supabase.rpc("invite_to_squad", {
      p_recipient_id: friendId,
      p_game_id: squad?.game_id ?? null,
    });

    if (inviteError) {
      setError(
        inviteError.message.includes("squad_full")
          ? "Ta squad est complète."
          : inviteError.message.includes("only_owner_can_invite")
            ? "Seul le chef peut inviter."
            : inviteError.message.includes("squad_invites_disabled")
              ? "Cet ami n’accepte pas les invitations de squad."
              : "Impossible d’envoyer l’invitation.",
      );
    } else {
      const result = data as { status?: string } | null;
      setNotice(
        result?.status === "already_pending"
          ? "Cette invitation est déjà en attente."
          : "Invitation envoyée.",
      );
      await loadState(true);
    }

    setWorking(null);
  }

  async function cancelInvite(inviteId: string) {
    setWorking(inviteId);
    setError("");
    setNotice("");

    const { error: actionError } = await supabase.rpc("cancel_squad_invite", {
      p_invite_id: inviteId,
    });

    if (actionError) setError("Impossible d’annuler l’invitation.");
    else {
      setNotice("Invitation annulée.");
      await loadState(true);
    }

    setWorking(null);
  }

  async function saveSettings() {
    if (!squad) return;

    setWorking("settings");
    setError("");
    setNotice("");

    const { error: actionError } = await supabase.rpc("update_squad_settings_v2", {
      p_squad_id: squad.squad_id,
      p_name: editName.trim() || "Ma squad",
      p_description: editDescription.trim() || null,
      p_game_id: editGameId ? Number(editGameId) : null,
      p_max_members: editMax,
    });

    if (actionError) {
      setError(
        actionError.message.includes("max_members_below_current_count")
          ? "La limite ne peut pas être inférieure au nombre de membres."
          : actionError.message.includes("not_squad_owner")
            ? "Seul le chef peut modifier la squad."
            : "Impossible d’enregistrer les modifications.",
      );
    } else {
      setNotice("Modifications enregistrées.");
      await loadState(true);
    }

    setWorking(null);
  }

  async function executeConfirmedAction() {
    if (!squad || !confirmAction) return;

    setWorking("confirm");
    setError("");
    setNotice("");

    let result;

    if (confirmAction.type === "dissolve") {
      result = await supabase.rpc("dissolve_squad", {
        p_squad_id: squad.squad_id,
      });
    } else if (confirmAction.type === "leave") {
      result = await supabase.rpc("leave_temp_squad", {
        p_squad_id: squad.squad_id,
      });
    } else if (confirmAction.type === "kick") {
      result = await supabase.rpc("kick_squad_member", {
        p_squad_id: squad.squad_id,
        p_user_id: confirmAction.member.user_id,
      });
    } else {
      result = await supabase.rpc("transfer_squad_owner", {
        p_squad_id: squad.squad_id,
        p_new_owner_id: confirmAction.member.user_id,
      });
    }

    if (result.error) {
      setError("L’action n’a pas pu être effectuée.");
    } else {
      setNotice(
        confirmAction.type === "dissolve"
          ? "Squad dissoute."
          : confirmAction.type === "leave"
            ? "Tu as quitté la squad."
            : confirmAction.type === "kick"
              ? "Membre exclu."
              : "Rôle de chef transféré.",
      );
      setConfirmAction(null);
      setTab("overview");
      await loadState(true);
    }

    setWorking(null);
  }

  async function createChannel() {
    if (!squad || !newChannelName.trim()) return;

    setWorking("channel-create");
    setError("");
    setNotice("");

    const { data, error: channelError } = await supabase.rpc("create_team_channel_v2", {
      p_squad_id: squad.squad_id,
      p_name: newChannelName.trim(),
      p_type: newChannelType,
    });

    if (channelError) {
      setError(
        channelError.message.includes("channel_limit_reached")
          ? "Une squad est limitée à 5 salons."
          : channelError.message.includes("channel_name_exists")
            ? "Un salon porte déjà ce nom."
            : "Impossible de créer le salon.",
      );
    } else {
      const result = data as { channel_id?: string } | null;
      setNewChannelName("");
      setNewChannelType("text");
      await loadState(true);
      if (result?.channel_id) setSelectedChannelId(result.channel_id);
      setNotice("Salon créé.");
    }

    setWorking(null);
  }

  async function renameChannel(channelId: string) {
    if (!editingChannelName.trim()) return;

    setWorking(`channel-rename-${channelId}`);
    setError("");
    setNotice("");

    const { error: channelError } = await supabase.rpc("rename_team_channel", {
      p_channel_id: channelId,
      p_name: editingChannelName.trim(),
    });

    if (channelError) {
      setError(
        channelError.message.includes("channel_name_exists")
          ? "Un salon porte déjà ce nom."
          : "Impossible de renommer le salon.",
      );
    } else {
      setEditingChannelId(null);
      setEditingChannelName("");
      setNotice("Salon renommé.");
      await loadState(true);
    }

    setWorking(null);
  }

  async function deleteChannel(channel: SquadChannel) {
    if (!squad || channel.is_default) return;

    setWorking(`channel-delete-${channel.id}`);
    setError("");
    setNotice("");

    const { error: channelError } = await supabase.rpc("delete_team_channel", {
      p_channel_id: channel.id,
    });

    if (channelError) {
      setError(
        channelError.message.includes("cannot_delete_default_channel")
          ? "Le salon Général ne peut pas être supprimé."
          : "Impossible de supprimer le salon.",
      );
    } else {
      if (selectedChannelId === channel.id) {
        const fallback = squad.channels.find((item) => item.is_default) ?? squad.channels[0];
        setSelectedChannelId(fallback?.id ?? "");
      }
      setDeleteTarget(null);
      setNotice("Salon supprimé.");
      await loadState(true);
    }

    setWorking(null);
  }

  async function sendChatMessage() {
    if (
      !squad ||
      !selectedChannelId ||
      !chatDraft.trim() ||
      working ||
      !squad.channels?.some((room) => room.id === selectedChannelId && room.channel_type === "text")
    )
      return;

    setWorking("chat");
    setError("");

    const { error: messageError } = await supabase.rpc("send_squad_channel_message", {
      p_squad_id: squad.squad_id,
      p_channel_id: selectedChannelId,
      p_body: chatDraft.trim(),
    });

    if (messageError) {
      setError(
        messageError.message.includes("messaging_muted")
          ? "Tu ne peux pas écrire dans les salons pendant la durée de ton mute."
          : messageError.message.includes("account_restricted")
            ? "Ton compte est actuellement suspendu ou banni."
            : "Impossible d’envoyer le message.",
      );
    } else {
      setDrafts((old) => (old[draftKey] === chatDraft ? { ...old, [draftKey]: "" } : old));
      playMessageSendSound();
      await loadState(true);
    }

    setWorking(null);
  }

  if (!session) {
    return (
      <section className="team-page squad-space locked">
        <div>
          <span className="sq-kicker">SQUADS</span>
          <h1>Crée ton équipe.</h1>
          <p>Connecte-toi pour créer ou rejoindre une squad HUSHBACK.</p>
          <button type="button" className="sq-primary" onClick={onLogin}>
            Se connecter
          </button>
        </div>
      </section>
    );
  }

  if (loading) {
    return <section className="team-page squad-space loading">Chargement de ta squad…</section>;
  }

  return (
    <div className="team-page squad-space" style={artwork(look)}>
      {!squad && <SquadsHeading count={state.incoming_invites.length} onFriends={onOpenFriends} />}

      {error && (
        <div className="sq-notice error" role="alert">
          <span>{error}</span>
          <button type="button" onClick={() => void loadState()}>
            Réessayer
          </button>
        </div>
      )}
      {notice && (
        <div className="sq-notice" role="status">
          <Icon name="check" size={17} />
          {notice}
        </div>
      )}

      {state.incoming_invites.length > 0 && (
        <section className="sq-incoming">
          <div className="sq-section-head">
            <div>
              <span className="sq-kicker">INVITATIONS</span>
              <h2>Rejoindre une squad</h2>
            </div>
          </div>

          <div className="sq-invite-list">
            {state.incoming_invites.map((invite) => (
              <article key={invite.invite_id}>
                <Avatar
                  url={invite.sender_avatar_url}
                  name={invite.sender_display_name || invite.sender_username || "Joueur"}
                />
                <div>
                  <strong>{invite.squad_name}</strong>
                  <small>
                    {invite.game_name || "Tous les jeux"} · par{" "}
                    {invite.sender_display_name || invite.sender_username || "Joueur"}
                  </small>
                </div>
                <div>
                  <button
                    type="button"
                    className="primary"
                    disabled={working === invite.invite_id}
                    onClick={() => void respondInvite(invite.invite_id, true)}
                  >
                    Rejoindre
                  </button>
                  <button
                    type="button"
                    disabled={working === invite.invite_id}
                    onClick={() => void respondInvite(invite.invite_id, false)}
                  >
                    Refuser
                  </button>
                </div>
              </article>
            ))}
          </div>
        </section>
      )}

      {!squad ? (
        <CreateTeam
          games={games}
          name={createName}
          gameId={createGameId}
          maxMembers={createMax}
          working={working === "create"}
          onNameChange={setCreateName}
          onGameChange={setCreateGameId}
          onMaxChange={setCreateMax}
          onCreate={() => void createSquad()}
        />
      ) : (
        <>
          <SquadBanner look={look} onEdit={() => setTab("settings")} squad={squad} isOwner={isOwner} compact={tab !== "overview"} />
          <nav className="sq-tabs" aria-label="Navigation de la squad">
            <Tab
              icon="layout-grid"
              active={tab === "overview"}
              label="Aperçu"
              onClick={() => setTab("overview")}
            />
            <Tab
              icon="calendar"
              active={tab === "planning"}
              label="Planning"
              onClick={() => setTab("planning")}
            />
            <Tab icon="gamepad" active={tab === "session"} label="Partie" onClick={() => setTab("session")} />
            <Tab
              icon="users"
              active={tab === "members"}
              label="Membres"
              count={squad.members.length}
              onClick={() => setTab("members")}
            />
            <Tab
              icon="message-circle"
              active={tab === "chat"}
              label="Salons"
              onClick={() => setTab("chat")}
            />
            {isOwner && (
              <Tab
                icon="user-plus"
                active={tab === "invite"}
                label="Inviter"
                count={state.outgoing_invites.length}
                onClick={() => setTab("invite")}
              />
            )}
            <Tab
              icon="settings"
              active={tab === "settings"}
              label="Paramètres"
              onClick={() => setTab("settings")}
            />
          </nav>

          <section className="sq-body" key={squad.squad_id}>
            {tab === "overview" && (
              <Overview
                key={squad.squad_id}
                onSession={() => setTab("session")}
                onChannel={(id) => {
                  setSelectedChannelId(id);
                  setTab("chat");
                }}
                onSchedule={(plan) => {
                  setPlanFromOverview(plan);
                  setTab("planning");
                }}
                onPerson={onOpenProfile}
                squad={squad}
                isOwner={isOwner}
                onMembers={() => setTab("members")}
                onChat={() => setTab("chat")}
                onInvite={() => setTab("invite")}
                onSettings={() => setTab("settings")}
              />
            )}

            {tab === "planning" && (
              <SquadSchedule
                key={squad.squad_id}
                initialCreate={planFromOverview}
                squadId={squad.squad_id}
                isOwner={isOwner}
                games={games}
                defaultGameId={squad.game_id}
                squadMaxMembers={squad.max_members}
                onOpenLiveSession={() => setTab("session")}
              />
            )}

            {tab === "session" && (
              <SquadGameSession
                key={squad.squad_id}
                squadId={squad.squad_id}
                currentUserId={userId!}
                isOwner={isOwner}
                members={squad.members}
                games={games}
                defaultGameId={squad.game_id}
                onOpenChat={() => setTab("chat")}
                onOpenFriends={onOpenFriends}
                onOpenMessages={onOpenMessages}
                onOpenProfile={onOpenProfile}
              />
            )}

            {tab === "members" && (
              <Members
                onPerson={onOpenProfile}
                onInvite={() => setTab("invite")}
                squad={squad}
                currentUserId={userId!}
                isOwner={isOwner}
                working={working}
                onKick={(member) => {
                  setError("");
                  setConfirmAction({ type: "kick", member });
                }}
                onTransfer={(member) => {
                  setError("");
                  setConfirmAction({ type: "transfer", member });
                }}
              />
            )}

            <div
              className={`sq-persistent-chat ${tab === "chat" ? "" : "is-hidden"}`}
              aria-hidden={tab !== "chat"}
            >
              <TeamChat
                squadId={squad.squad_id}
                members={squad.members}
                channels={squad.channels ?? []}
                selectedChannelId={selectedChannelId}
                messages={(squad.messages ?? []).filter(
                  (message) => message.channel_id === selectedChannelId,
                )}
                currentUserId={userId!}
                isOwner={isOwner}
                draft={chatDraft}
                working={working}
                bottomRef={chatBottomRef}
                newChannelName={newChannelName}
                newChannelType={newChannelType}
                editingChannelId={editingChannelId}
                editingChannelName={editingChannelName}
                onSelectChannel={setSelectedChannelId}
                onDraft={setChatDraft}
                onSend={() => void sendChatMessage()}
                onNewChannelName={setNewChannelName}
                onNewChannelType={setNewChannelType}
                onCreateChannel={() => void createChannel()}
                onStartRename={(channel) => {
                  setEditingChannelId(channel.id);
                  setEditingChannelName(channel.name);
                }}
                onEditingChannelName={setEditingChannelName}
                onRenameChannel={(channelId) => void renameChannel(channelId)}
                onCancelRename={() => {
                  setEditingChannelId(null);
                  setEditingChannelName("");
                }}
                onDeleteChannel={(channel) => {
                  setError("");
                  setDeleteTarget(channel);
                }}
                onVoiceStateChange={onVoiceStateChange}
              />
            </div>

            {tab === "invite" && isOwner && (
              <InviteFriends
                remaining={Math.max(0, squad.max_members - squad.members.length)}
                onFriends={onOpenFriends}
                friends={availableFriends}
                pending={state.outgoing_invites}
                query={friendQuery}
                working={working}
                onQuery={setFriendQuery}
                onInvite={(id) => void inviteFriend(id)}
                onCancel={(id) => void cancelInvite(id)}
              />
            )}

            {tab === "settings" && isOwner && <SquadStudio model={design} onPreview={setPreview} />}
            {tab === "settings" && (
              <TeamSettings look={look}
                squad={squad}
                games={games}
                isOwner={isOwner}
                name={editName}
                description={editDescription}
                gameId={editGameId}
                maxMembers={editMax}
                working={working === "settings"}
                onName={setEditName}
                onDescription={setEditDescription}
                onGame={setEditGameId}
                onMax={setEditMax}
                onSave={() => void saveSettings()}
                onLeave={() => {
                  setError("");
                  setConfirmAction({ type: "leave" });
                }}
                onDissolve={() => {
                  setError("");
                  setConfirmAction({ type: "dissolve" });
                }}
              />
            )}
          </section>
        </>
      )}

      {deleteTarget && isOwner && squad?.channels.some((c) => c.id === deleteTarget.id && !c.is_default) && (
        <SquadDialog titleId="sq-delete-title" busy={Boolean(working)} onClose={() => setDeleteTarget(null)}>
          <div className="sq-confirm">
            <Icon name="trash" size={26} />
            <h2 id="sq-delete-title">Supprimer « {deleteTarget.name} » ?</h2>
            <p>Ce salon disparaîtra pour tous les membres de la squad.</p>
            {error && <div role="alert">{error}</div>}
            <footer>
              <button disabled={Boolean(working)} onClick={() => setDeleteTarget(null)}>
                Annuler
              </button>
              <button
                className="danger"
                disabled={Boolean(working)}
                onClick={() => void deleteChannel(deleteTarget)}
              >
                Supprimer le salon
              </button>
            </footer>
          </div>
        </SquadDialog>
      )}
      {confirmAction && squad && (
        <ConfirmModal
          action={confirmAction}
          error={error}
          working={working === "confirm"}
          onClose={() => setConfirmAction(null)}
          onConfirm={() => void executeConfirmedAction()}
        />
      )}
    </div>
  );
}

function isPresent(member: Member) {
  return member.presence.status !== "offline" && member.presence.status !== "invisible";
}

function SquadBanner({
  look, onEdit,
  squad,
  isOwner,
  compact,
}: {
  squad: ActiveSquad;
  isOwner: boolean;
  look: Appearance;
  onEdit: () => void;
  compact: boolean;
}) {
  const online = squad.members.filter(isPresent).length;
  return (
    <header className={compact ? "sq-banner compact" : "sq-banner"} data-art={customArt(look)}>
      <SquadLogo look={look} name={squad.name} />
      {isOwner && !compact && <button className="sq-customize" onClick={onEdit}><Icon name="palette" size={16}/>Personnaliser</button>}
      <div className="sq-id">
        <span className="sq-kicker">
          <Icon name={isOwner ? "star" : "users"} size={14} />
          {isOwner ? "Chef de squad" : "Membre de la squad"}
        </span>
        <h1>{squad.name}</h1>
        <div className="sq-meta">
          <span>
            <GameTile name={squad.game_name} id={squad.game_id} />
            {squad.game_name || "Tous les jeux"}
          </span>
          <span>
            <Icon name="users" size={16} />
            {squad.members.length}/{squad.max_members} membres
          </span>
          <span>
            <i className="sq-presence-dot online" />
            {online} en ligne
          </span>
        </div>
        {!compact && squad.description && <p>{squad.description}</p>}
      </div>
    </header>
  );
}

function MemberLink({ member, onPerson }: { member: Member; onPerson: (id: string) => void }) {
  const peek=usePlayerLink()??onPerson;
  return (
    <button
      className="sq-person" aria-haspopup="dialog"
      onClick={() => peek(member.user_id)}
      title={"Voir le profil de " + memberName(member)}
    >
      <span className="sq-face">
        <Avatar url={member.avatar_url} name={memberName(member)} />
        <i className={"sq-presence-dot " + member.presence.status} />
      </span>
      <span>
        <strong>{memberName(member)}</strong>
        <small>{isPresent(member) ? presenceActivity(member.presence) : "Hors ligne"}</small>
      </span>
    </button>
  );
}

function Overview({
  onChannel,
  onSchedule,
  onSession,
  onPerson,
  squad,
  isOwner,
  onMembers,
  onChat,
  onInvite,
  onSettings,
}: {
  onChannel: (id: string) => void;
  onSchedule: (plan: boolean) => void;
  onSession: () => void;
  onPerson: (id: string) => void;
  squad: ActiveSquad;
  isOwner: boolean;
  onMembers: () => void;
  onChat: () => void;
  onInvite: () => void;
  onSettings: () => void;
}) {
  const members = [...squad.members].sort(
    (a, b) => presenceRank(a.presence.status) - presenceRank(b.presence.status),
  );
  const channels = squad.channels ?? [];
  const { loading, error, nextSession: next } = useSquadSchedule(squad.squad_id);
  const free = Math.max(0, squad.max_members - members.length);
  const date = next
    ? new Date(next.starts_at).toLocaleString("fr-FR", {
        weekday: "long",
        day: "numeric",
        month: "long",
        hour: "2-digit",
        minute: "2-digit",
      })
    : "";
  return (
    <div className="sq-columns sq-overview">
      <div className="sq-stack">
        <section className="sq-next sq-card">
          <span className="sq-kicker">
            <Icon name="calendar-clock" size={16} />
            Prochaine partie
          </span>
          <h2>
            {next?.title ??
              (loading ? "Chargement…" : error ? "Planning indisponible" : "Aucune partie programmée")}
          </h2>
          {next ? (
            <p>
              {date} · {next.game_name || squad.game_name || "Tous les jeux"} · {next.going_count}/
              {next.max_players} confirmés
            </p>
          ) : (
            !loading &&
            !error && (
              <p>
                {isOwner
                  ? "Choisis une date ou retrouve ta squad en jeu dès maintenant."
                  : "Retrouve ta squad dans les salons en attendant la prochaine date."}
              </p>
            )
          )}
          <div className="sq-actions">
            <button className="sq-primary" onClick={() => onSchedule(!next && isOwner && !loading && !error)}>
              <Icon name="calendar" size={17} />
              {!next && isOwner && !loading && !error ? "Planifier une partie" : "Voir le planning"}
            </button>
            <button onClick={onSession}>
              <Icon name="play" size={17} />
              Partie en direct
            </button>
          </div>
        </section>
        <section className="sq-card">
          <header className="sq-head">
            <h2>
              <Icon name="message-circle" />
              Salons
            </h2>
            <button className="sq-link" onClick={onChat}>
              {isOwner ? "Gérer" : "Ouvrir"} <Icon name="arrow-right" size={16} />
            </button>
          </header>
          {channels.map((channel) => {
            const voice = channel.channel_type === "voice";
            const message =
              !voice &&
              (squad.messages ?? [])
                .filter((m) => m.channel_id === channel.id)
                .sort((a, b) => b.created_at.localeCompare(a.created_at))[0];
            return (
              <button key={channel.id} className="sq-channel-link" onClick={() => onChannel(channel.id)}>
                <span className={voice ? "sq-symbol voice" : "sq-symbol"}>
                  {voice ? <Icon name="headphones" /> : "#"}{" "}
                </span>
                <span>
                  <strong>{channel.name}</strong>
                  <small>
                    {voice
                      ? "Salon vocal"
                      : message
                        ? (message.sender_display_name || message.sender_username || "Joueur") +
                          " · " +
                          message.body
                        : "Commencer la discussion"}
                  </small>
                </span>
                {message && <time dateTime={message.created_at}>{formatTime(message.created_at)}</time>}
                <Icon name="chevron-right" size={17} />
              </button>
            );
          })}
          {!channels.length && (
            <button className="sq-link" onClick={onChat}>
              {isOwner ? "Créer un salon" : "Voir les salons"}
            </button>
          )}
        </section>
      </div>
      <section className="sq-card sq-roster">
        <header className="sq-head">
          <h2>
            <Icon name="users" />
            Membres
          </h2>
          <button className="sq-link" onClick={onMembers}>
            Voir tout <Icon name="arrow-right" size={16} />
          </button>
        </header>
        <div className="sq-capacity" aria-hidden="true">
          {Array.from({ length: squad.max_members }, (_, i) => (
            <i key={i} className={i < members.length ? "filled" : ""} />
          ))}
        </div>
        <small>
          {free === 0 ? "Squad complète" : free === 1 ? "1 place disponible" : free + " places disponibles"}
        </small>
        {members.slice(0, 5).map((member) => (
          <div key={member.user_id} className="sq-person-row">
            <MemberLink member={member} onPerson={onPerson} />
            {member.role === "owner" && (
              <span className="sq-role owner">
                <Icon name="star" size={14} />
                Chef
              </span>
            )}
          </div>
        ))}
        {members.length > 5 && (
          <button className="sq-link" onClick={onMembers}>
            Voir les {members.length - 5} autres
          </button>
        )}
        {isOwner && (
          <div className="sq-actions">
            {free > 0 && (
              <button className="sq-primary" onClick={onInvite}>
                <Icon name="user-plus" size={17} />
                Inviter un ami
              </button>
            )}
            <button onClick={onSettings}>
              <Icon name="settings" size={17} />
              Modifier
            </button>
          </div>
        )}
      </section>
    </div>
  );
}

function Members({
  squad,
  currentUserId,
  isOwner,
  working,
  onKick,
  onTransfer,
  onInvite,
  onPerson,
}: {
  squad: ActiveSquad;
  currentUserId: string;
  isOwner: boolean;
  working: string | null;
  onKick: (member: Member) => void;
  onTransfer: (member: Member) => void;
  onInvite: () => void;
  onPerson: (id: string) => void;
}) {
  const [onlyOnline, setOnlyOnline] = useState(false);
  const online = squad.members.filter(isPresent);
  const visible = onlyOnline ? online : squad.members;
  return (
    <section className="sq-card sq-members">
      <header className="sq-head">
        <h2>
          <Icon name="users" />
          Membres de la squad
        </h2>
        {isOwner && squad.members.length < squad.max_members && (
          <button className="sq-primary" onClick={onInvite}>
            <Icon name="user-plus" size={17} />
            Inviter un ami
          </button>
        )}
      </header>
      <div className="sq-filter" role="group" aria-label="Filtrer les membres">
        <button aria-pressed={!onlyOnline} onClick={() => setOnlyOnline(false)}>
          Tous ({squad.members.length})
        </button>
        <button aria-pressed={onlyOnline} onClick={() => setOnlyOnline(true)}>
          <i className="sq-presence-dot online" />
          En ligne ({online.length})
        </button>
      </div>
      {visible.length === 0 && <div className="sq-empty">Personne en ligne pour le moment.</div>}
      {visible.map((member) => (
        <article key={member.user_id}>
          <MemberLink member={member} onPerson={onPerson} />
          {member.user_id === currentUserId && <small>Toi</small>}
          <span className={"sq-role " + member.role}>
            {member.role === "owner" ? (
              <>
                <Icon name="star" size={14} />
                Chef
              </>
            ) : (
              "Membre"
            )}
          </span>
          {isOwner && member.user_id !== currentUserId && (
            <div className="sq-actions">
              <button disabled={Boolean(working)} onClick={() => onTransfer(member)}>
                <Icon name="shield" size={16} />
                Nommer chef
              </button>
              <button className="danger" disabled={Boolean(working)} onClick={() => onKick(member)}>
                <Icon name="user-x" size={16} />
                Exclure
              </button>
            </div>
          )}
        </article>
      ))}
    </section>
  );
}

function InviteFriends({
  remaining,
  onFriends,
  friends,
  pending,
  query,
  working,
  onQuery,
  onInvite,
  onCancel,
}: {
  remaining: number;
  onFriends: () => void;
  friends: FriendProfile[];
  pending: OutgoingInvite[];
  query: string;
  working: string | null;
  onQuery: (value: string) => void;
  onInvite: (id: string) => void;
  onCancel: (id: string) => void;
}) {
  return (
    <div className="sq-invite-layout">
      <section className="sq-card">
        <div className="sq-section-head">
          <div>
            <span className="sq-kicker">AMIS</span>
            <h3>Inviter un ami</h3>
            <p>
              {remaining === 0
                ? "Squad complète"
                : remaining === 1
                  ? "1 place disponible"
                  : remaining + " places disponibles"}
            </p>
          </div>
        </div>

        <label className="sq-search-box">
          <Icon name="search" size={17} />
          <input
            aria-label="Rechercher un ami"
            className="sq-search"
            value={query}
            onChange={(event) => onQuery(event.target.value)}
            placeholder="Pseudo, nom ou région…"
          />
        </label>

        <div className="sq-friend-list">
          {friends.length === 0 ? (
            <div className="sq-empty">
              <Icon name="users" size={26} />
              {query.trim() ? "Aucun résultat pour cette recherche." : "Aucun ami disponible à inviter."}
              {query.trim() ? (
                <button onClick={() => onQuery("")}>Effacer la recherche</button>
              ) : (
                <button onClick={onFriends}>Voir mes amis</button>
              )}
            </div>
          ) : (
            friends.map((friend) => (
              <div key={friend.id} className="sq-friend-row">
                <Avatar url={friend.avatar_url} name={profileName(friend)} />
                <div>
                  <strong><PlayerLink id={friend.id}>{profileName(friend)}</PlayerLink></strong>
                  <small>
                    <i className={`sq-presence-dot ${friend.presence.status}`} />
                    {friend.presence.status === "invisible"
                      ? "Hors ligne"
                      : presenceActivity(friend.presence)}
                  </small>
                </div>
                <button
                  type="button"
                  className="sq-primary"
                  disabled={!!working || !remaining}
                  onClick={() => onInvite(friend.id)}
                >
                  <Icon name="user-plus" size={16} />
                  {working === friend.id ? "Envoi…" : "Inviter"}
                </button>
              </div>
            ))
          )}
        </div>
      </section>

      <section className="sq-card">
        <div className="sq-section-head">
          <div>
            <span className="sq-kicker">EN ATTENTE</span>
            <h3>Invitations envoyées ({pending.length})</h3>
          </div>
        </div>

        <div className="sq-friend-list">
          {pending.length === 0 ? (
            <div className="sq-empty">
              <Icon name="send" size={26} />
              Aucune invitation en attente.
            </div>
          ) : (
            pending.map((invite) => (
              <div key={invite.invite_id} className="sq-friend-row">
                <Avatar
                  url={invite.recipient_avatar_url}
                  name={invite.recipient_display_name || invite.recipient_username || "Joueur"}
                />
                <div>
                  <strong>{invite.recipient_display_name || invite.recipient_username || "Joueur"}</strong>
                  <small>Invitation en attente</small>
                </div>
                <button
                  type="button"
                  disabled={working === invite.invite_id}
                  onClick={() => onCancel(invite.invite_id)}
                >
                  Annuler
                </button>
              </div>
            ))
          )}
        </div>
      </section>
    </div>
  );
}

function TeamChat({
  squadId,
  members,
  channels,
  selectedChannelId,
  messages,
  currentUserId,
  isOwner,
  draft,
  working,
  bottomRef,
  newChannelName,
  newChannelType,
  editingChannelId,
  editingChannelName,
  onSelectChannel,
  onDraft,
  onSend,
  onNewChannelName,
  onNewChannelType,
  onCreateChannel,
  onStartRename,
  onEditingChannelName,
  onRenameChannel,
  onCancelRename,
  onDeleteChannel,
  onVoiceStateChange,
}: {
  squadId: string;
  members: Member[];
  channels: SquadChannel[];
  selectedChannelId: string;
  messages: SquadMessage[];
  currentUserId: string;
  isOwner: boolean;
  draft: string;
  working: string | null;
  bottomRef: React.RefObject<HTMLDivElement | null>;
  newChannelName: string;
  newChannelType: "text" | "voice";
  editingChannelId: string | null;
  editingChannelName: string;
  onSelectChannel: (value: string) => void;
  onDraft: (value: string) => void;
  onSend: () => void;
  onNewChannelName: (value: string) => void;
  onNewChannelType: (value: "text" | "voice") => void;
  onCreateChannel: () => void;
  onStartRename: (channel: SquadChannel) => void;
  onEditingChannelName: (value: string) => void;
  onRenameChannel: (channelId: string) => void;
  onCancelRename: () => void;
  onDeleteChannel: (channel: SquadChannel) => void;
  onVoiceStateChange?: (snapshot: VoiceSessionSnapshot | null) => void;
}) {
  const [retainedVoiceChannelId, setRetainedVoiceChannelId] = useState<string | null>(null);
  const selectedChannel = channels.find((channel) => channel.id === selectedChannelId) ?? channels[0] ?? null;

  const textChannels = channels.filter((channel) => channel.channel_type === "text");
  const voiceChannels = channels.filter((channel) => channel.channel_type === "voice");
  const retainedVoiceChannel = retainedVoiceChannelId
    ? (voiceChannels.find((channel) => channel.id === retainedVoiceChannelId) ?? null)
    : null;
  const selectedVoiceChannel = selectedChannel?.channel_type === "voice" ? selectedChannel : null;
  const voiceChannelToRender = retainedVoiceChannel ?? selectedVoiceChannel;
  const showVoicePanel = Boolean(selectedVoiceChannel);

  const handleVoiceStateChange = useCallback(
    (snapshot: VoiceSessionSnapshot | null) => {
      setRetainedVoiceChannelId((current) => {
        if (snapshot?.joined || snapshot?.connecting) return snapshot.channelId;
        if (!snapshot || snapshot.channelId === current) return null;
        return current;
      });
      onVoiceStateChange?.(snapshot);
    },
    [onVoiceStateChange],
  );

  return (
    <div className="sq-chat-shell">
      <aside className="sq-channels">
        <div className="sq-channels-head">
          <div>
            <h2>Salons</h2>
            <strong>{channels.length}/5</strong>
          </div>
        </div>

        <ChannelGroup
          title="Salons textuels"
          channels={textChannels}
          selectedChannelId={selectedChannelId}
          isOwner={isOwner}
          working={working}
          editingChannelId={editingChannelId}
          editingChannelName={editingChannelName}
          onSelectChannel={onSelectChannel}
          onStartRename={onStartRename}
          onEditingChannelName={onEditingChannelName}
          onRenameChannel={onRenameChannel}
          onCancelRename={onCancelRename}
          onDeleteChannel={onDeleteChannel}
        />

        <ChannelGroup
          title="Salons vocaux"
          channels={voiceChannels}
          selectedChannelId={selectedChannelId}
          isOwner={isOwner}
          working={working}
          editingChannelId={editingChannelId}
          editingChannelName={editingChannelName}
          onSelectChannel={onSelectChannel}
          onStartRename={onStartRename}
          onEditingChannelName={onEditingChannelName}
          onRenameChannel={onRenameChannel}
          onCancelRename={onCancelRename}
          onDeleteChannel={onDeleteChannel}
        />

        {isOwner && channels.length < 5 && (
          <div className="sq-channel-create">
            <select
              aria-label="Type du salon"
              value={newChannelType}
              onChange={(event) => onNewChannelType(event.target.value as "text" | "voice")}
            >
              <option value="text">Texte</option>
              <option value="voice">Vocal</option>
            </select>
            <input
              aria-label="Nom du salon"
              value={newChannelName}
              maxLength={30}
              placeholder={newChannelType === "voice" ? "Nom du vocal…" : "Nom du salon…"}
              onChange={(event) => onNewChannelName(event.target.value)}
              onKeyDown={(event) => {
                if (
                  event.key === "Enter" &&
                  !event.nativeEvent.isComposing &&
                  working !== "channel-create" &&
                  newChannelName.trim()
                )
                  onCreateChannel();
              }}
            />
            <button
              type="button"
              className="sq-primary"
              disabled={!newChannelName.trim() || working === "channel-create"}
              onClick={onCreateChannel}
            >
              <Icon name="plus" size={16} />
              Créer le salon
            </button>
          </div>
        )}

        {isOwner && channels.length >= 5 && (
          <small className="sq-channel-limit">Ta squad a atteint la limite de 5 salons.</small>
        )}
      </aside>

      {voiceChannelToRender && (
        <div
          className={`sq-persistent-voice ${showVoicePanel ? "" : "is-hidden"}`}
          aria-hidden={!showVoicePanel}
        >
          <SquadVoiceRoom
            squadId={squadId}
            channelId={voiceChannelToRender.id}
            channelName={voiceChannelToRender.name}
            currentUserId={currentUserId}
            members={members}
            onStateChange={handleVoiceStateChange}
          />
        </div>
      )}

      {!showVoicePanel && (
        <div className="sq-chat">
          <header className="sq-chat-head">
            <div>
              <span>#</span>
              <div>
                <strong>{selectedChannel?.name ?? "Salon"}</strong>
                <small>
                  {messages.length} message{messages.length > 1 ? "s" : ""}
                </small>
              </div>
            </div>
          </header>

          <div className="sq-chat-log">
            {messages.length === 0 ? (
              <div className="sq-chat-empty">
                <Icon name="message-circle" size={34} />
                <strong>
                  {selectedChannel ? "Bienvenue dans #" + selectedChannel.name : "Aucun salon sélectionné"}
                </strong>
                <p>
                  {selectedChannel
                    ? "Envoie le premier message à la squad."
                    : "Choisis un salon pour commencer."}
                </p>
              </div>
            ) : (
              messages.map((message) => {
                const mine = message.sender_id === currentUserId;

                return (
                  <div key={message.id} className={`sq-chat-row ${mine ? "mine" : ""}`}>
                    {!mine && (
                      <Avatar
                        url={message.sender_avatar_url}
                        name={message.sender_display_name || message.sender_username || "Joueur"}
                      />
                    )}

                    <div className="sq-chat-bubble">
                      {!mine && (
                        <strong><PlayerLink id={message.sender_id}>{message.sender_display_name || message.sender_username || "Joueur"}</PlayerLink></strong>
                      )}
                      <p>{message.body}</p>
                      <small>{formatTime(message.created_at)}</small>
                    </div>
                  </div>
                );
              })
            )}

            <div ref={bottomRef} />
          </div>

          <div className="sq-chat-composer">
            <textarea
              aria-label="Message à la squad"
              disabled={!selectedChannel}
              value={draft}
              maxLength={2000}
              placeholder={selectedChannel ? `Écrire dans #${selectedChannel.name}…` : "Choisis un salon…"}
              onChange={(event) => onDraft(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
                  event.preventDefault();
                  onSend();
                }
              }}
            />
            <button
              type="button"
              className="sq-primary"
              aria-label="Envoyer le message"
              disabled={working === "chat" || !selectedChannel || !draft.trim()}
              onClick={onSend}
            >
              <Icon name="send" size={20} />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

function ChannelGroup({
  title,
  channels,
  selectedChannelId,
  isOwner,
  working,
  editingChannelId,
  editingChannelName,
  onSelectChannel,
  onStartRename,
  onEditingChannelName,
  onRenameChannel,
  onCancelRename,
  onDeleteChannel,
}: {
  title: string;
  channels: SquadChannel[];
  selectedChannelId: string;
  isOwner: boolean;
  working: string | null;
  editingChannelId: string | null;
  editingChannelName: string;
  onSelectChannel: (value: string) => void;
  onStartRename: (channel: SquadChannel) => void;
  onEditingChannelName: (value: string) => void;
  onRenameChannel: (channelId: string) => void;
  onCancelRename: () => void;
  onDeleteChannel: (channel: SquadChannel) => void;
}) {
  return (
    <div className="sq-channel-group">
      <span className="sq-channel-group-title">{title}</span>

      {channels.length === 0 ? (
        <small className="sq-channel-empty">Aucun salon.</small>
      ) : (
        channels.map((channel) => (
          <div
            key={channel.id}
            className={`sq-channel-row ${channel.id === selectedChannelId ? "active" : ""}`}
          >
            {editingChannelId === channel.id ? (
              <div className="sq-channel-edit">
                <input
                  aria-label="Renommer le salon"
                  value={editingChannelName}
                  maxLength={30}
                  autoFocus
                  onChange={(event) => onEditingChannelName(event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key === "Enter") onRenameChannel(channel.id);
                    if (event.key === "Escape") onCancelRename();
                  }}
                />
                <button type="button" onClick={() => onRenameChannel(channel.id)} aria-label="Enregistrer">
                  <Icon name="check" size={15} />
                </button>
                <button type="button" onClick={onCancelRename} aria-label="Annuler">
                  <Icon name="close" size={15} />
                </button>
              </div>
            ) : (
              <>
                <button
                  type="button"
                  className="sq-channel-main"
                  aria-pressed={channel.id === selectedChannelId}
                  title={channel.name}
                  onClick={() => onSelectChannel(channel.id)}
                >
                  <span>
                    {channel.channel_type === "voice" ? (
                      <Icon name="volume-2" size={16} />
                    ) : (
                      <Icon name="message-circle" size={16} />
                    )}
                  </span>
                  <strong>{channel.name}</strong>
                </button>

                {isOwner && (
                  <div className="sq-channel-actions">
                    <button
                      type="button"
                      title="Renommer"
                      aria-label={"Renommer " + channel.name}
                      onClick={() => onStartRename(channel)}
                    >
                      <Icon name="edit" size={15} />
                    </button>
                    {!channel.is_default && (
                      <button
                        type="button"
                        title="Supprimer"
                        aria-label={"Supprimer " + channel.name}
                        disabled={working === `channel-delete-${channel.id}`}
                        onClick={() => onDeleteChannel(channel)}
                      >
                        <Icon name="trash" size={15} />
                      </button>
                    )}
                  </div>
                )}
              </>
            )}
          </div>
        ))
      )}
    </div>
  );
}

function TeamSettings({
  look,
  squad,
  games,
  isOwner,
  name,
  description,
  gameId,
  maxMembers,
  working,
  onName,
  onDescription,
  onGame,
  onMax,
  onSave,
  onLeave,
  onDissolve,
}: {
  look: Appearance;
  squad: ActiveSquad;
  games: Game[];
  isOwner: boolean;
  name: string;
  description: string;
  gameId: string;
  maxMembers: number;
  working: boolean;
  onName: (value: string) => void;
  onDescription: (value: string) => void;
  onGame: (value: string) => void;
  onMax: (value: number) => void;
  onSave: () => void;
  onLeave: () => void;
  onDissolve: () => void;
}) {
  return (
    <div className="sq-settings">
      <section className="sq-card">
        <div className="sq-section-head">
          <div>
            <span className="sq-kicker">{isOwner ? "PARAMÈTRES" : "INFORMATIONS"}</span>
            <h3>{isOwner ? "Informations de la squad" : squad.name}</h3>
          </div>
        </div>

        {isOwner ? (
          <div className="sq-settings-form">
            <label>
              <span>Nom de la squad</span>
              <input value={name} maxLength={40} onChange={(event) => onName(event.target.value)} />
              <small>{name.length}/40</small>
            </label>

            <label>
              <span>Description</span>
              <textarea
                value={description}
                maxLength={280}
                rows={4}
                placeholder="Décris l’ambiance, les objectifs ou le type de joueurs recherchés…"
                onChange={(event) => onDescription(event.target.value)}
              />
              <small>{description.length}/280</small>
            </label>

            <div className="sq-settings-grid">
              <label>
                <span>Jeu principal</span>
                <select value={gameId} onChange={(event) => onGame(event.target.value)}>
                  <option value="">Tous les jeux</option>
                  {games.map((game) => (
                    <option key={game.id} value={game.id}>
                      {game.name}
                    </option>
                  ))}
                </select>
              </label>

              <label>
                <span>Capacité</span>
                <select value={maxMembers} onChange={(event) => onMax(Number(event.target.value))}>
                  {[2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].map((value) => (
                    <option key={value} value={value} disabled={value < squad.members.length}>
                      {value} membres
                    </option>
                  ))}
                </select>
              </label>
            </div>

            <button
              type="button"
              className="sq-primary"
              disabled={working || !name.trim() || maxMembers < squad.members.length}
              onClick={onSave}
            >
              {working ? "Enregistrement…" : "Enregistrer les informations"}
            </button>
          </div>
        ) : (
          <div className="sq-readonly">
            <div>
              <span>Description</span>
              <strong>{squad.description || "Aucune description"}</strong>
            </div>
            <div>
              <span>Jeu</span>
              <strong>{squad.game_name || "Multi-jeux"}</strong>
            </div>
            <div>
              <span>Capacité</span>
              <strong>{squad.max_members} membres</strong>
            </div>
          </div>
        )}
      </section>

      <div className="sq-stack">
        <section className="sq-card sq-preview" data-art={customArt(look)}>
          <SquadLogo look={look} name={name} />
          <h3>{name.trim() || squad.name}</h3>
          <div className="sq-meta">
            <span>
              <GameTile id={gameId} name={games.find((g) => String(g.id) === gameId)?.name ?? null} />
              {games.find((g) => String(g.id) === gameId)?.name || "Tous les jeux"}
            </span>
            <span>
              {squad.members.length}/{maxMembers} membres
            </span>
          </div>
          {description.trim() && <p>{description}</p>}
        </section>
        <section className="sq-card danger-card">
          <span className="sq-kicker">GESTION DE LA SQUAD</span>
          <h3>{isOwner ? "Dissoudre la squad" : "Quitter la squad"}</h3>
          <p>
            {isOwner
              ? "Si tu veux partir sans fermer la squad, transfère d’abord le rôle de chef à un autre membre."
              : "Tu pourras rejoindre ou créer une autre squad après ton départ."}
          </p>

          <button type="button" className="sq-danger" onClick={isOwner ? onDissolve : onLeave}>
            {isOwner ? "Dissoudre définitivement" : "Quitter la squad"}
          </button>
        </section>
      </div>
    </div>
  );
}

function Tab({
  icon,
  active,
  label,
  count,
  onClick,
}: {
  icon: IconName;
  active: boolean;
  label: string;
  count?: number;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      aria-current={active ? "page" : undefined}
      className={active ? "active" : ""}
      onClick={onClick}
    >
      <Icon name={icon} size={17} />
      {label}
      {typeof count === "number" && count > 0 && <span>{count}</span>}
    </button>
  );
}

function Avatar({ url, name, large = false }: { url: string | null; name: string; large?: boolean }) {
  return (
    <span className={`sq-avatar ${large ? "large" : ""}`}>
      {url ? <img src={url} alt={name} /> : name.slice(0, 1).toUpperCase()}
    </span>
  );
}

function ConfirmModal({
  error,
  action,
  working,
  onClose,
  onConfirm,
}: {
  error: string;
  action:
    | { type: "dissolve" }
    | { type: "leave" }
    | { type: "kick"; member: Member }
    | { type: "transfer"; member: Member };
  working: boolean;
  onClose: () => void;
  onConfirm: () => void;
}) {
  const content =
    action.type === "dissolve"
      ? ["Dissoudre la squad ?", "La squad sera fermée pour tous les membres.", "Dissoudre"]
      : action.type === "leave"
        ? ["Quitter la squad ?", "Tu ne seras plus membre de cette squad.", "Quitter"]
        : action.type === "kick"
          ? [`Exclure ${memberName(action.member)} ?`, "Ce membre sera retiré immédiatement.", "Exclure"]
          : [
              `Nommer ${memberName(action.member)} chef ?`,
              "Cette personne prendra le contrôle de la squad.",
              "Transférer",
            ];

  return (
    <SquadDialog titleId="sq-confirm-title" busy={working} onClose={onClose}>
      <section className="sq-confirm">
        <Icon name={action.type === "transfer" ? "shield" : "alert-circle"} size={28} />
        <h2 id="sq-confirm-title">{content[0]}</h2>
        <p>{content[1]}</p>
        {error && <div role="alert">{error}</div>}
        <footer>
          <button type="button" disabled={working} onClick={onClose}>
            Annuler
          </button>
          <button
            type="button"
            className={action.type === "transfer" ? "sq-primary" : "danger"}
            disabled={working}
            onClick={onConfirm}
          >
            {working ? "En cours…" : content[2]}
          </button>
        </footer>
      </section>
    </SquadDialog>
  );
}

function memberName(member: Member) {
  return member.display_name || member.username || "Joueur HUSHBACK";
}

function offlinePresence(userId: string): PresenceSnapshot {
  return {
    user_id: userId,
    status: "offline",
    custom_status: null,
    activity_game_id: null,
    activity_game_name: null,
    activity_text: null,
    last_seen_at: null,
  };
}

function presenceRank(status: PresenceStatus) {
  return status === "online" ? 0 : status === "away" ? 1 : status === "dnd" ? 2 : 3;
}

function profileName(profile: FriendProfile) {
  return profile.display_name || profile.username || "Joueur HUSHBACK";
}

function formatTime(value: string) {
  return new Intl.DateTimeFormat("fr-FR", {
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(value));
}
