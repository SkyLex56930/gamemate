// Only the main window has a Supabase client. Never pass a session to the overlay.
import { supabase } from "../lib/supabase";
import { presenceLabel, type PresenceSnapshot } from "../lib/presence";
import type { Social, Chat, Friend } from "./protocol";

type Invite = {
  invite_id: string;
  squad_name: string;
  sender_display_name: string | null;
  sender_username: string | null;
  sender_avatar_url: string | null;
  game_name: string | null;
};
type Squad = { owner_id: string; max_members: number; members: { user_id: string }[] };
type Profile = { id: string; username: string; display_name: string | null; avatar_url: string | null };
type Thread = { id: string; user_a: string; user_b: string };
type Message = { id: string; sender_id: string; body: string; created_at: string };

export async function allowed(ids: string[]) {
  // hb_peers checks the authenticated account, accepted friendships and both block directions.
  const allowed = new Set<string>();
  for (let i = 0; i < ids.length; i += 100) {
    const peers = await supabase.rpc("hb_peers_v33", { ids: ids.slice(i, i + 100) });
    if (peers.error || !Array.isArray(peers.data)) throw Error();
    for (const row of peers.data) allowed.add(row.player);
  }
  return ids.filter((id) => allowed.has(id));
}
export async function readSocial(user: string): Promise<Social> {
  const [squad, links, conversations] = await Promise.all([
    supabase.rpc("get_my_squad_state"),
    supabase
      .from("friendships")
      .select("requester_id,addressee_id")
      .eq("status", "accepted")
      .or(`requester_id.eq.${user},addressee_id.eq.${user}`),
    supabase
      .from("conversations")
      .select("id,user_a,user_b")
      .or(`user_a.eq.${user},user_b.eq.${user}`)
      .order("updated_at", { ascending: false }),
  ]);
  if (squad.error || links.error || conversations.error) throw Error();
  const ids = await allowed(
    (links.data ?? []).map((r) => String(r.requester_id === user ? r.addressee_id : r.requester_id)),
  );
  const active: Squad | undefined = squad.data?.active_squad;
  const canInvite = !!active && active.owner_id === user && active.members.length < active.max_members;
  const invitations = ((squad.data?.incoming_invites ?? []) as Invite[]).map((i) => ({
    id: i.invite_id,
    name: i.squad_name,
    from: i.sender_display_name || i.sender_username || "Joueur",
    game: i.game_name,
    avatar: i.sender_avatar_url,
  }));
  if (!ids.length) return { invitations, canInvite, friends: [] };
  const [profiles, presence] = await Promise.all([
    supabase.from("profiles").select("id,display_name,username,avatar_url").in("id", ids),
    supabase.rpc("get_presence_v15", { p_user_ids: ids }),
  ]);
  if (profiles.error) throw Error();
  const online = new Map<string, PresenceSnapshot>(
    (presence.data ?? []).map((p: PresenceSnapshot) => [p.user_id, p]),
  );
  const invited = new Set<string>(
    (squad.data?.outgoing_invites ?? []).map((r: { recipient_id: string }) => r.recipient_id),
  );
  active?.members.forEach((m) => invited.add(m.user_id));
  const threads = new Map(
    (conversations.data as Thread[]).map((t) => [t.user_a === user ? t.user_b : t.user_a, t.id]),
  );
  const friends = (profiles.data as Profile[])
    .filter((p) => ids.includes(p.id))
    .map((p) => {
      const status = online.get(p.id)?.status;
      const visible = status === "online" || status === "away" || status === "dnd";
      return {
        id: p.id,
        name: p.display_name || p.username,
        avatar: p.avatar_url,
        online: visible,
        status: visible ? presenceLabel(status) : "Hors ligne",
        thread: threads.get(p.id) ?? null,
        invited: invited.has(p.id),
      };
    });
  const order = [...threads.keys()];
  friends.sort(
    (a, b) =>
      (a.thread ? order.indexOf(a.id) : Infinity) - (b.thread ? order.indexOf(b.id) : Infinity) ||
      Number(b.online) - Number(a.online) ||
      a.name.localeCompare(b.name, "fr"),
  );
  return { invitations, canInvite, friends };
}
export async function readChat(user: string, friend: Friend): Promise<Chat> {
  if (!friend.thread) return { id: friend.id, messages: [] };
  const r = await supabase
    .from("messages")
    .select("id,sender_id,body,created_at")
    .eq("conversation_id", friend.thread)
    .order("created_at", { ascending: false })
    .limit(25);
  if (r.error) throw Error();
  return {
    id: friend.id,
    messages: (r.data as Message[]).reverse().map((m) => ({
      id: m.id,
      mine: m.sender_id === user,
      at: m.created_at,
      body: m.body.includes("[gm-voice:v1]") ? "Message vocal · à écouter dans Companion" : m.body,
    })),
  };
}
export async function send(friend: Friend, body: string, valid: () => boolean) {
  let id = friend.thread;
  if (!id) {
    const r = await supabase.rpc("get_or_create_conversation", { p_other_user_id: friend.id });
    if (r.error || !r.data?.id) throw Error();
    id = r.data.id;
  }
  if (!valid()) return;
  const r = await supabase.rpc("send_message", { p_conversation_id: id, p_body: body });
  if (r.error) throw Error();
}
