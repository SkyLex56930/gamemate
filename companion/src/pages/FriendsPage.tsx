import { usePlayerLink } from "../components/PlayerLink";
import { elapsed, usePeers } from "../lib/journey";
import { useCallback, useEffect, useMemo, useState } from "react";
import type { Session } from "@supabase/supabase-js";
import { supabase } from "../lib/supabase";
import { Icon } from "../components/Icon";
import { lastSeenLabel, presenceActivity, presenceLabel, type PresenceSnapshot } from "../lib/presence";
import "./FriendsPage.css";

type Props = {
  session: Session | null;
  onLogin: () => void;
  onOpenProfile: (userId: string) => void;
  onOpenMessages: (userId: string) => void;
  onFind: () => void;
};

type FriendProfile = {
  user_id: string;
  username: string | null;
  display_name: string | null;
  avatar_url: string | null;
  banner_url: string | null;
  bio: string | null;
  region: string | null;
  language: string | null;
  presence: PresenceSnapshot;
};

type FriendshipRow = {
  id: string;
  requester_id: string;
  addressee_id: string;
  status: "pending" | "accepted" | "rejected";
  created_at: string;
  responded_at: string | null;
};

type BlockRow = {
  id: string;
  blocker_id: string;
  blocked_id: string;
  created_at: string;
};

type RequestWithProfile = FriendshipRow & { profile: FriendProfile };
type BlockWithProfile = BlockRow & { profile: FriendProfile };
type Tab = "friends" | "received" | "sent" | "blocked";

export default function FriendsPage({
  session,
  onLogin,
  onOpenProfile,
  onOpenMessages,
  onFind,
}: Props) {
  const [baseFriends, setFriends] = useState<RequestWithProfile[]>([]);
  const peers=usePeers(baseFriends.map(row=>row.profile.user_id));
  const friends=useMemo(()=>baseFriends.map(row=>{
    const peer=peers.get(row.profile.user_id);
    if(!peer?.game || row.profile.presence.status==="offline")return row;
    return {...row,profile:{...row.profile,presence:{...row.profile.presence,custom_status:null,
      activity_game_name:peer.game,activity_text:elapsed(peer.seconds??0)}}};
  }),[baseFriends,peers]);
  const [received, setReceived] = useState<RequestWithProfile[]>([]);
  const [sent, setSent] = useState<RequestWithProfile[]>([]);
  const [blocked, setBlocked] = useState<BlockWithProfile[]>([]);
  const [loading, setLoading] = useState(true);
  const [workingId, setWorkingId] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [query, setQuery] = useState("");
  const [onlineOnly, setOnlineOnly] = useState(false);
  const [compact, setCompact] = useState(false);
  function openTab(value: Tab) {
    setTab(value);
    setOnlineOnly(false);
    setSelectedFriendId(null);
    setQuery("");
    setNotice("");
  }
  const [tab, setTab] = useState<Tab>("friends");
  const [selectedFriendId, setSelectedFriendId] = useState<string | null>(null);
  const [confirmBlock, setConfirmBlock] = useState<RequestWithProfile | null>(null);
  const [confirmRemove, setConfirmRemove] = useState<RequestWithProfile | null>(null);

  useEffect(() => {
    if (!selectedFriendId || confirmBlock || confirmRemove) return;
    function close(e: KeyboardEvent) { if (e.key === "Escape") setSelectedFriendId(null); }
    window.addEventListener("keydown", close);
    return () => window.removeEventListener("keydown", close);
  }, [selectedFriendId, confirmBlock, confirmRemove]);

  const loadAll = useCallback(async (background = false) => {
    if (!session?.user?.id) {
      setFriends([]);
      setReceived([]);
      setSent([]);
      setBlocked([]);
      setLoading(false);
      return;
    }

    if (!background) setLoading(true);
    setError("");

    const userId = session.user.id;

    const [relationshipsResult, blocksResult] = await Promise.all([
      supabase
        .from("friendships")
        .select("id, requester_id, addressee_id, status, created_at, responded_at")
        .or(`requester_id.eq.${userId},addressee_id.eq.${userId}`)
        .order("created_at", { ascending: false }),
      supabase
        .from("user_blocks")
        .select("id, blocker_id, blocked_id, created_at")
        .eq("blocker_id", userId)
        .order("created_at", { ascending: false }),
    ]);

    if (relationshipsResult.error) {
      console.error("Friends / relationships:", relationshipsResult.error);
      setError("Impossible de charger tes amis.");
      setLoading(false);
      return;
    }

    if (blocksResult.error) {
      console.error("Friends / blocks:", blocksResult.error);
      setError("Impossible de charger les utilisateurs bloqués.");
      setLoading(false);
      return;
    }

    const relationships = (relationshipsResult.data ?? []) as FriendshipRow[];
    const blockRows = (blocksResult.data ?? []) as BlockRow[];

    const profileIds = Array.from(
      new Set([
        ...relationships.map((row) =>
          row.requester_id === userId ? row.addressee_id : row.requester_id
        ),
        ...blockRows.map((row) => row.blocked_id),
      ])
    );

    if (profileIds.length === 0) {
      setFriends([]);
      setReceived([]);
      setSent([]);
      setBlocked([]);
      setSelectedFriendId(null);
      setLoading(false);
      return;
    }

    const [profilesResult, presenceResult] = await Promise.all([
      supabase
        .from("profiles")
        .select("id, username, display_name, avatar_url, banner_url, bio, region, language")
        .in("id", profileIds),
      supabase.rpc("get_presence_v15", { p_user_ids: profileIds }),
    ]);

    if (profilesResult.error || presenceResult.error) {
      console.error("Friends / profiles:", profilesResult.error ?? presenceResult.error);
      setError("Impossible de charger les profils.");
      setLoading(false);
      return;
    }

    const presenceMap = new Map<string, PresenceSnapshot>(
      ((presenceResult.data ?? []) as PresenceSnapshot[]).map((presence) => [presence.user_id, presence])
    );

    const profileMap = new Map<string, FriendProfile>(
      (profilesResult.data ?? []).map((profile) => [
        profile.id,
        {
          user_id: profile.id,
          username: profile.username,
          display_name: profile.display_name,
          avatar_url: profile.avatar_url,
          banner_url: profile.banner_url,
          bio: profile.bio,
          region: profile.region,
          language: profile.language,
          presence: presenceMap.get(profile.id) ?? offlinePresence(profile.id),
        },
      ])
    );

    const hydrated = relationships
      .map((row) => {
        const otherId = row.requester_id === userId ? row.addressee_id : row.requester_id;
        const profile = profileMap.get(otherId);
        return profile ? { ...row, profile } : null;
      })
      .filter((row): row is RequestWithProfile => Boolean(row));

    const nextFriends = hydrated.filter((row) => row.status === "accepted");
    setFriends(nextFriends);
    setReceived(
      hydrated.filter((row) => row.status === "pending" && row.addressee_id === userId)
    );
    setSent(
      hydrated.filter((row) => row.status === "pending" && row.requester_id === userId)
    );
    setBlocked(
      blockRows
        .map((row) => {
          const profile = profileMap.get(row.blocked_id);
          return profile ? { ...row, profile } : null;
        })
        .filter((row): row is BlockWithProfile => Boolean(row))
    );

    setSelectedFriendId((current) =>
      current && nextFriends.some((row) => row.profile.user_id === current) ? current : null
    );
    setLoading(false);
  }, [session?.user?.id]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  useEffect(() => {
    if (!session?.user?.id) return;
    const userId = session.user.id;

    const friendshipsChannel = supabase
      .channel(`friends-clean:${userId}`)
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "friendships" },
        (payload) => {
          const next = payload.new as Partial<FriendshipRow> | null;
          const previous = payload.old as Partial<FriendshipRow> | null;
          if (
            next?.requester_id === userId ||
            next?.addressee_id === userId ||
            previous?.requester_id === userId ||
            previous?.addressee_id === userId
          ) {
            void loadAll(true);
          }
        }
      )
      .subscribe();

    const blocksChannel = supabase
      .channel(`friends-blocks-clean:${userId}`)
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "user_blocks" },
        (payload) => {
          const next = payload.new as Partial<BlockRow> | null;
          const previous = payload.old as Partial<BlockRow> | null;
          if (next?.blocker_id === userId || previous?.blocker_id === userId) {
            void loadAll(true);
          }
        }
      )
      .subscribe();

    const presenceChannel = supabase
      .channel(`friends-presence-v15:${userId}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "user_presence" }, () => {
        void loadAll(true);
      })
      .subscribe();

    const freshnessTimer = window.setInterval(() => void loadAll(true), 45_000);

    return () => {
      window.clearInterval(freshnessTimer);
      void supabase.removeChannel(friendshipsChannel);
      void supabase.removeChannel(blocksChannel);
      void supabase.removeChannel(presenceChannel);
    };
  }, [session?.user?.id, loadAll]);

  async function respondRequest(requestId: string, accept: boolean) {
    setWorkingId(requestId);
    setError("");
    setNotice("");

    const { error: actionError } = await supabase.rpc("respond_friend_request", {
      p_request_id: requestId,
      p_accept: accept,
    });

    if (actionError) {
      setError(accept ? "Impossible d’accepter cette demande." : "Impossible de refuser cette demande.");
    } else {
      setNotice(accept ? "Demande acceptée." : "Demande refusée.");
      await loadAll();
    }
    setWorkingId(null);
  }

  async function removeFriendship(row: RequestWithProfile) {
    setWorkingId(row.id);
    setError("");
    setNotice("");

    const { error: actionError } = await supabase.rpc("remove_friendship", {
      p_friendship_id: row.id,
    });

    if (actionError) {
      setError("Impossible de retirer cet ami.");
    } else {
      setNotice("Ami retiré.");
      setConfirmRemove(null);
      setSelectedFriendId(null);
      await loadAll();
    }
    setWorkingId(null);
  }

  async function cancelRequest(row: RequestWithProfile) {
    setWorkingId(row.id);
    setError("");
    setNotice("");

    const { error: actionError } = await supabase.rpc("remove_friendship", {
      p_friendship_id: row.id,
    });

    if (actionError) setError("Impossible d’annuler la demande.");
    else {
      setNotice("Demande annulée.");
      await loadAll();
    }
    setWorkingId(null);
  }

  async function blockUser(row: RequestWithProfile) {
    setWorkingId(row.id);
    setError("");
    setNotice("");

    const { error: actionError } = await supabase.rpc("block_user", {
      p_target_user_id: row.profile.user_id,
    });

    if (actionError) {
      setError("Impossible de bloquer cet utilisateur.");
    } else {
      setNotice("Utilisateur bloqué.");
      setConfirmBlock(null);
      setConfirmRemove(null);
      setSelectedFriendId(null);
      setOnlineOnly(false);
      setQuery("");
      setTab("blocked");
      await loadAll();
    }
    setWorkingId(null);
  }

  async function unblockUser(row: BlockWithProfile) {
    setWorkingId(row.id);
    setError("");
    setNotice("");

    const { error: actionError } = await supabase.rpc("unblock_user", {
      p_target_user_id: row.profile.user_id,
    });

    if (actionError) setError("Impossible de débloquer cet utilisateur.");
    else {
      setNotice("Utilisateur débloqué.");
      await loadAll();
    }
    setWorkingId(null);
  }

  async function inviteFriendToSquad(row: RequestWithProfile) {
    setWorkingId(row.id);
    setError("");
    setNotice("");

    const { data, error: actionError } = await supabase.rpc("invite_to_squad", {
      p_recipient_id: row.profile.user_id,
      p_game_id: null,
    });

    if (actionError) {
      setError(
        actionError.message.includes("only_owner_can_invite")
          ? "Seul le chef de la squad peut inviter."
          : actionError.message.includes("squad_full")
          ? "Ta squad est complète."
          : actionError.message.includes("blocked")
          ? "Cette invitation n’est pas autorisée."
          : actionError.message.includes("squad_invites_disabled")
          ? "Cet ami n’accepte pas les invitations de squad."
          : "Impossible d’envoyer l’invitation."
      );
    } else {
      const result = data as { status?: string } | null;
      setNotice(
        result?.status === "already_pending"
          ? "Une invitation est déjà en attente."
          : "Invitation de squad envoyée."
      );
    }
    setWorkingId(null);
  }

  const source =
    tab === "friends" ? friends :
    tab === "received" ? received :
    tab === "sent" ? sent :
    blocked;

  const available = friends.filter(isConnected).length;
  const filteredRows = useMemo(() => {
    const term = fold(query);
    const rows = source.filter(row => (!onlineOnly || isConnected(row)) &&
      fold([row.profile.display_name, row.profile.username && "@" + row.profile.username,
        row.profile.region, row.profile.language, friendPresenceText(row.profile)].join(" ")).includes(term));
    if (tab === "friends") rows.sort((a,b) => Number(isConnected(b)) - Number(isConnected(a)) ||
      friendName(a.profile).localeCompare(friendName(b.profile), "fr", { sensitivity: "base" }));
    return rows;
  }, [source, query, onlineOnly, tab]);

  const selectedFriend = friends.find(row => row.profile.user_id === selectedFriendId && filteredRows.some(item => item.id === row.id)) ?? null;

  if (!session) {
    return (
      <section className="roster-clean locked">
        <div>
          <span className="roster-kicker">AMIS</span>
          <h1>Retrouve tes mates.</h1>
          <p>Connecte-toi pour accéder à tes amis et à tes demandes.</p>
          <button type="button" className="roster-primary" onClick={onLogin}>Se connecter</button>
        </div>
      </section>
    );
  }

  return (
    <div className="roster-clean">
      <header className="roster-header">
        <div>
          <h1>Mes amis</h1>
          <div className="roster-stats">
            <i className="roster-bulb" /> {available} en ligne <span>·</span> {friends.length} ami{friends.length > 1 ? "s" : ""}
          </div>
        </div>
        <button type="button" className="roster-primary" onClick={onFind}>
          <Icon name="user-plus" size={17} />Trouver des joueurs
        </button>
      </header>
      <nav className="roster-tabs" aria-label="Relations">
        <TabButton active={tab === "friends"} label="Amis" count={friends.length} onClick={() => openTab("friends")} />
        <TabButton active={tab === "received"} label="Demandes reçues" count={received.length} attention={received.length > 0} onClick={() => openTab("received")} />
        <TabButton active={tab === "sent"} label="Envoyées" count={sent.length} onClick={() => openTab("sent")} />
        <TabButton active={tab === "blocked"} label="Bloqués" count={blocked.length} onClick={() => openTab("blocked")} />
      </nav>

      {(error || notice) && (
        <div className={`roster-notice ${error ? "error" : ""}`}>
          <span role={error ? "alert" : "status"}>{error || notice}</span>
          {notice && !error && <button aria-label="Fermer" onClick={() => setNotice("")}><Icon name="close" size={17}/></button>}
          {error && <button type="button" onClick={() => void loadAll()}>Réessayer</button>}
        </div>
      )}

      <div className={`roster-layout ${selectedFriend && tab === "friends" ? "with-detail" : ""}`}>
        <main className="roster-main">
          <div className="roster-toolbar">
            <div className="roster-search">
              <Icon name="search" size={17} />
              <input type="text" value={query} aria-label="Rechercher un joueur"
                placeholder={tab === "friends" ? "Chercher un ami ou un jeu" : "Chercher un joueur"}
                onChange={event => { setQuery(event.target.value); setSelectedFriendId(null); }} />
              {query && <button type="button" onClick={() => setQuery("")} aria-label="Effacer"><Icon name="close" size={16} /></button>}
            </div>
            {tab === "friends" && <>
              <div className="roster-filter">
                <button aria-pressed={!onlineOnly} onClick={() => setOnlineOnly(false)}>Tous</button>
                <button aria-pressed={onlineOnly} onClick={() => setOnlineOnly(true)}>En ligne</button>
              </div>
              <div className="roster-views">
                <button onClick={() => setCompact(false)} title="Cartes" aria-label="Cartes" aria-pressed={!compact}><Icon name="layout-grid" size={17}/></button>
                <button onClick={() => setCompact(true)} title="Liste" aria-label="Liste" aria-pressed={compact}><Icon name="menu" size={18}/></button>
              </div>
            </>}
          </div>

          {loading ? (
            <div className="roster-empty">Chargement...</div>
          ) : filteredRows.length === 0 ? (
            query || onlineOnly ? <div className="roster-empty">
              <strong>{query ? "Aucun joueur trouvé" : "Aucun ami en ligne"}</strong>
              <button onClick={() => {setQuery(""); setOnlineOnly(false);}}>Réinitialiser les filtres</button>
            </div> : <EmptyState tab={tab} />
          ) : (
            <div className={tab === "friends" && !compact ? "roster-list cards" : "roster-list"}>
              {tab === "friends" && (filteredRows as RequestWithProfile[]).map((row) => (
                <FriendRow
                  key={row.id}
                  row={row}
                  selected={row.profile.user_id === selectedFriendId}
                  onSelect={() => setSelectedFriendId(selectedFriendId === row.profile.user_id ? null : row.profile.user_id)}
                  onMessage={() => onOpenMessages(row.profile.user_id)}
                  onProfile={() => onOpenProfile(row.profile.user_id)}
                  working={workingId === row.id}
                  onInvite={() => void inviteFriendToSquad(row)}
                />
              ))}

              {tab === "received" && (filteredRows as RequestWithProfile[]).map((row) => (
                <ReceivedRow
                  key={row.id}
                  row={row}
                  working={workingId === row.id}
                  onAccept={() => void respondRequest(row.id, true)}
                  onReject={() => void respondRequest(row.id, false)}
                  onProfile={() => onOpenProfile(row.profile.user_id)}
                  onBlock={() => setConfirmBlock(row)}
                />
              ))}

              {tab === "sent" && (filteredRows as RequestWithProfile[]).map((row) => (
                <SentRow
                  key={row.id}
                  row={row}
                  working={workingId === row.id}
                  onCancel={() => void cancelRequest(row)}
                  onProfile={() => onOpenProfile(row.profile.user_id)}
                />
              ))}

              {tab === "blocked" && (filteredRows as BlockWithProfile[]).map((row) => (
                <BlockedRow
                  key={row.id}
                  row={row}
                  working={workingId === row.id}
                  onUnblock={() => void unblockUser(row)}
                />
              ))}
            </div>
          )}
        </main>

        {selectedFriend && tab === "friends" && (
          <aside className="roster-detail" aria-label="Fiche de l’ami">
            <button autoFocus className="roster-detail-close" type="button" onClick={() => setSelectedFriendId(null)} aria-label="Fermer"><Icon name="close" size={17} /></button>
            <FriendCover profile={selectedFriend.profile} />
            <Avatar profile={selectedFriend.profile} large />
            <h2>{friendName(selectedFriend.profile)}</h2>
            <span className="roster-handle">
              {selectedFriend.profile.username ? `@${selectedFriend.profile.username}` : "Profil HUSHBACK"}
            </span>

            <div className={`roster-presence-card ${selectedFriend.profile.presence.status}`}>
              <i />
              <span>
                <strong>{presenceLabel(selectedFriend.profile.presence.status)}</strong>
                <small>{friendPresenceText(selectedFriend.profile)}</small>
              </span>
            </div>

            {peers.has(selectedFriend.profile.user_id)&&<p className="jp-peer">Niv. {peers.get(selectedFriend.profile.user_id)?.level} · {peers.get(selectedFriend.profile.user_id)?.praise} félicitations</p>}
            {selectedFriend.profile.bio && <p>{selectedFriend.profile.bio}</p>}

            <div className="roster-meta">
              {selectedFriend.profile.region && <span>{selectedFriend.profile.region}</span>}
              {selectedFriend.profile.language && <span>{selectedFriend.profile.language}</span>}
            </div>

            <div className="roster-detail-actions">
              <button type="button" className="primary" onClick={() => onOpenMessages(selectedFriend.profile.user_id)}>
                Message
              </button>
              <button type="button" onClick={() => onOpenProfile(selectedFriend.profile.user_id)}>
                Voir le profil
              </button>
              <button type="button" disabled={workingId === selectedFriend.id} onClick={() => void inviteFriendToSquad(selectedFriend)}>
                Inviter dans ma squad
              </button>
            </div>

            <div className="roster-danger">
              <button type="button" disabled={workingId === selectedFriend.id} onClick={() => setConfirmRemove(selectedFriend)}>
                Retirer de mes amis
              </button>
              <button type="button" className="danger" disabled={workingId === selectedFriend.id} onClick={() => setConfirmBlock(selectedFriend)}>
                Bloquer
              </button>
            </div>
          </aside>
        )}
      </div>

      {confirmRemove && (
        <ConfirmModal
          title={`Retirer ${friendName(confirmRemove.profile)} ?`}
          text="Cette personne ne sera plus dans ta liste d’amis."
          confirmLabel={workingId === confirmRemove.id ? "Suppression..." : "Retirer"}
          working={workingId === confirmRemove.id}
          onCancel={() => setConfirmRemove(null)}
          onConfirm={() => void removeFriendship(confirmRemove)}
        />
      )}

      {confirmBlock && (
        <ConfirmModal
          title={`Bloquer ${friendName(confirmBlock.profile)} ?`}
          text="La relation d’amitié et les demandes en cours seront supprimées. Cette personne ne pourra plus t’envoyer de demande tant qu’elle est bloquée."
          confirmLabel={workingId === confirmBlock.id ? "Blocage..." : "Bloquer"}
          working={workingId === confirmBlock.id}
          danger
          onCancel={() => setConfirmBlock(null)}
          onConfirm={() => void blockUser(confirmBlock)}
        />
      )}
    </div>
  );
}

function fold(text: string) {
  return text.toLocaleLowerCase("fr").normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim();
}

function isConnected(row: RequestWithProfile | BlockWithProfile) {
  return ["online", "away", "dnd"].includes(row.profile.presence.status);
}

function FriendCover({ profile }: { profile: FriendProfile }) {
  const [failed, setFailed] = useState("");
  const hue = [...profile.user_id].reduce((sum, c) => sum + c.charCodeAt(0), 0) % 6;
  return <div className={"roster-cover tint" + hue} aria-hidden="true">
    {profile.banner_url && profile.banner_url !== failed &&
      <img src={profile.banner_url} alt="" loading="lazy" onError={() => setFailed(profile.banner_url ?? "")} />}
  </div>;
}

function friendName(profile: FriendProfile) {
  return profile.display_name || profile.username || "Joueur HUSHBACK";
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

function friendPresenceText(profile: FriendProfile) {
  if (profile.presence.status === "offline") return lastSeenLabel(profile.presence.last_seen_at);
  return presenceActivity(profile.presence);
}

function Avatar({ profile, large = false }: { profile: FriendProfile; large?: boolean }) {
  const name = friendName(profile);
  const [failed, setFailed] = useState("");
  return (
    <span className={`roster-avatar ${large ? "large" : ""} presence-${profile.presence.status}`}>
      {profile.avatar_url && failed !== profile.avatar_url ? <img src={profile.avatar_url} loading="lazy" onError={() => setFailed(profile.avatar_url ?? "")} alt="" /> : name.slice(0, 1).toUpperCase()}
      <i className="roster-presence-dot" aria-hidden="true" />
    </span>
  );
}

function TabButton({
  active,
  label,
  count,
  attention = false,
  onClick,
}: {
  active: boolean;
  label: string;
  count: number;
  attention?: boolean;
  onClick: () => void;
}) {
  return (
    <button type="button" aria-pressed={active} className={`${active ? "active" : ""} ${attention ? "attention" : ""}`} onClick={onClick}>
      {label}
      <span>{count}</span>
    </button>
  );
}

function FriendRow({
  row,
  selected,
  onSelect,
  onMessage,
  onProfile,
  working,
  onInvite,
}: {
  row: RequestWithProfile;
  selected: boolean;
  onSelect: () => void;
  onMessage: () => void;
  onProfile: () => void;
  working: boolean;
  onInvite: () => void;
}) {
  const show=usePlayerLink();
  const profile = row.profile;
  return (
    <article className={`roster-row ${selected ? "selected" : ""}`}>
      <FriendCover profile={profile} />
      <button type="button" className="roster-person" aria-haspopup="dialog" onClick={()=>show?show(profile.user_id):onSelect()}>
        <Avatar profile={profile} />
        <span className="roster-person-copy">
          <strong>{friendName(profile)}</strong>
          <small>
            {profile.username ? `@${profile.username}` : "HUSHBACK"}
            {profile.region ? ` · ${profile.region}` : ""}
          </small>
          <em>{profile.presence.activity_game_name && <Icon name="gamepad" size={15} />} {friendPresenceText(profile)}</em>
        </span>
      </button>

      <div className="roster-row-actions">
        <button type="button" className="primary" onClick={onMessage}><Icon name="message-circle" size={15} />Message</button>
        <button type="button" disabled={working} onClick={onInvite} title="Inviter dans ma squad"><Icon name="user-plus" size={15} /></button>
        <button type="button" onClick={onProfile} title="Voir le profil" aria-label="Voir le profil"><Icon name="user" size={16}/></button>
        <button type="button" className="more" onClick={onSelect} title="Plus d’actions" aria-expanded={selected} aria-label={"Plus d’actions pour " + friendName(profile)}><Icon name="more-horizontal" size={17} /></button>
      </div>
    </article>
  );
}

function ReceivedRow({
  row,
  working,
  onAccept,
  onReject,
  onProfile,
  onBlock,
}: {
  row: RequestWithProfile;
  working: boolean;
  onAccept: () => void;
  onReject: () => void;
  onProfile: () => void;
  onBlock: () => void;
}) {
  return (
    <article className="roster-row">
      <div className="roster-person static">
        <Avatar profile={row.profile} />
        <span className="roster-person-copy">
          <strong>{friendName(row.profile)}</strong>
          <small>{row.profile.username ? `@${row.profile.username}` : "Souhaite t’ajouter"}</small>
        </span>
      </div>

      <div className="roster-row-actions">
        <button type="button" className="primary" disabled={working} onClick={onAccept}>Accepter</button>
        <button type="button" disabled={working} onClick={onReject}>Refuser</button>
        <button type="button" onClick={onProfile}>Profil</button>
        <button type="button" className="danger-icon" disabled={working} onClick={onBlock} title="Bloquer"><Icon name="ban" size={16} /></button>
      </div>
    </article>
  );
}

function SentRow({
  row,
  working,
  onCancel,
  onProfile,
}: {
  row: RequestWithProfile;
  working: boolean;
  onCancel: () => void;
  onProfile: () => void;
}) {
  return (
    <article className="roster-row">
      <div className="roster-person static">
        <Avatar profile={row.profile} />
        <span className="roster-person-copy">
          <strong>{friendName(row.profile)}</strong>
          <small>Demande en attente</small>
        </span>
      </div>

      <div className="roster-row-actions">
        <button type="button" onClick={onProfile}>Profil</button>
        <button type="button" autoFocus disabled={working} onClick={onCancel}>Annuler</button>
      </div>
    </article>
  );
}

function BlockedRow({
  row,
  working,
  onUnblock,
}: {
  row: BlockWithProfile;
  working: boolean;
  onUnblock: () => void;
}) {
  return (
    <article className="roster-row">
      <div className="roster-person static">
        <Avatar profile={row.profile} />
        <span className="roster-person-copy">
          <strong>{friendName(row.profile)}</strong>
          <small>Utilisateur bloqué</small>
        </span>
      </div>

      <div className="roster-row-actions">
        <button type="button" disabled={working} onClick={onUnblock}>
          {working ? "Déblocage..." : "Débloquer"}
        </button>
      </div>
    </article>
  );
}

function EmptyState({ tab }: { tab: Tab }) {
  const copy = {
    friends: ["Aucun ami pour le moment", "Les joueurs acceptés apparaîtront ici."],
    received: ["Aucune demande reçue", "Tu n’as rien à traiter pour le moment."],
    sent: ["Aucune demande envoyée", "Tes invitations en attente apparaîtront ici."],
    blocked: ["Aucun joueur bloqué", "Ta liste de blocage est vide."],
  }[tab];

  return (
    <div className="roster-empty">
      <span><Icon name={tab === "blocked" ? "ban" : "users"} size={28} /></span>
      <strong>{copy[0]}</strong>
      <p>{copy[1]}</p>
    </div>
  );
}

function ConfirmModal({
  title,
  text,
  confirmLabel,
  working,
  danger = false,
  onCancel,
  onConfirm,
}: {
  title: string;
  text: string;
  confirmLabel: string;
  working: boolean;
  danger?: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  return (
    <div className="roster-modal-backdrop" onMouseDown={working ? undefined : onCancel} onKeyDown={e => { if (!working && e.key === "Escape") onCancel(); }}>
      <section className="roster-modal" role="dialog" aria-modal="true" aria-label={title} onMouseDown={(event) => event.stopPropagation()}>
        <h2>{title}</h2>
        <p>{text}</p>
        <div>
          <button type="button" autoFocus disabled={working} onClick={onCancel}>Annuler</button>
          <button type="button" className={danger ? "danger" : "primary"} disabled={working} onClick={onConfirm}>
            {confirmLabel}
          </button>
        </div>
      </section>
    </div>
  );
}
