import { createRoot } from "react-dom/client";
import SquadsPage from "../src/pages/SquadsPage";
import { supabase } from "../src/lib/supabase";
import "../src/App.css";
import "../src/CompanionV8.css";
import "../src/Companion2026.css";
import "../src/Hushback.css";
import "../src/Interior.css";
import "../src/Hub.css";

const opts = new URLSearchParams(location.search);
const stress = opts.has("stress");
const owner = !opts.has("member");
const activity = opts.get("match");
const text = stress ? "W".repeat(40) : "Night Owls";
const now = new Date();
const members = ["Alex", "Nova", "Kiro", "Maya"].slice(0, opts.has("solo") ? 1 : 4).map((name, i) => ({
  user_id: String(i),
  role: (owner ? 0 : 1) === i ? "owner" : "member",
  display_name: stress ? text : name,
  username: name.toLowerCase(),
  friendship_status: "accepted",
  readiness: i === 1 ? "away" : "ready",
}));
const channels = ["Général", "Stratégie", "Escouade"].slice(0, opts.has("solo") ? 1 : 3).map((name, i) => ({
  name: stress ? text.slice(0, 30) : name,
  id: String(i),
  is_default: !i,
  channel_type: i === 2 ? "voice" : "text",
}));
const messages = opts.has("solo")
  ? []
  : ["On part sur une classée ce soir ?", "Oui, je suis dispo après 20 h !"].map((body, i) => ({
      id: String(i),
      channel_id: "0",
      sender_id: String(1 - i),
      sender_display_name: "Nova",
      body: stress ? "W".repeat(2000) : body,
      created_at: now.toISOString(),
    }));
const squad = {
  squad_id: "one",
  owner_id: owner ? "0" : "1",
  name: text,
  members,
  channels,
  messages,
  max_members: opts.has("solo") ? 9 : 6,
  game_id: opts.has("solo") ? null : 1,
  game_name: opts.has("solo") ? null : "VALORANT",
  description: stress ? "W".repeat(280) : "",
};
const friends = ["Raven", "Luna", "Eden"].map((display_name, i) => ({
  id: String(i + 5),
  display_name: stress ? text : display_name,
  region: "Ouest",
}));
const sessions = [0, 1].map((i) => ({
  session_id: String(i),
  title: stress ? text.repeat(2) : i ? "Entraînement en équipe" : "Soirée classée",
  game_name: "VALORANT",
  mode: "Compétitif",
  server_region: "Europe",
  starts_at: new Date(+now + 86400000 * (i + 1)).toISOString(),
  duration_minutes: 90,
  max_players: 5,
  going_count: 3,
  maybe_count: 1,
  my_response: "going",
  notes: stress ? text.repeat(12) : "",
}));
const match = {
  id: "round",
  game_id: 1,
  game_name: "VALORANT",
  status: activity,
  mode: "Compétitif",
  server_region: "Europe",
  duration_seconds: 2100,
};
const tables: Record<string, unknown> = {
  games: [
    { id: 1, name: "VALORANT" },
    { id: 5, name: "Minecraft" },
  ],
  friendships: friends.map((f) => ({ requester_id: "0", addressee_id: f.id, status: "accepted" })),
  profiles: friends,
  squad_game_sessions: activity ? match : null,
  squad_game_session_members: members,
};
const feed: Record<string, () => void> = {};
const noop = () => {};
const calls: string[] = [];
Object.assign(window, { calls, feed, tables });
Object.assign(supabase, {
  from(table: string) {
    let patch: Record<string, unknown> | null = null;
    let version: string | undefined;
    return {
      insert(change: Record<string, unknown>) {
        patch = change;
        return this;
      },
      update(change: Record<string, unknown>) {
        patch = change;
        return this;
      },
      select() {
        return this;
      },
      eq(key: string, value: string) {
        if (key === "version") version = value;
        return this;
      },
      limit() {
        return this;
      },
      order() {
        return this;
      },
      maybeSingle() {
        return this;
      },
      or() {
        return this;
      },
      in() {
        return this;
      },
      then(done: Function) {
        if (table === "squad_appearance" && patch) {
          const old = tables[table] as Record<string, unknown> | undefined;
          if (!owner || opts.has("fail")) return done({ error: { code: "42501" } });
          if (old?.version !== version) return done({ data: null, error: null });
          tables[table] = { ...old, ...patch };
        }
        done({ data: tables[table], error: null });
      },
    };
  },
  channel() {
    return {
      on(_event: string, config: { table: string; event: string }, callback: () => void) {
        feed[config.table || config.event] = callback;
        return this;
      },
      subscribe(cb?: Function) {
        cb?.("SUBSCRIBED");
        return this;
      },
      track() {
        feed.sync?.();
      },
      presenceState() {
        return { "0": [members[0]] };
      },
      send: noop,
      untrack: noop,
    };
  },
  removeChannel: noop,
  async rpc(method: string) {
    calls.push(method);
    const results: Record<string, unknown> = {
      get_my_squad_state: {
        active_squad: opts.has("new") ? null : squad,
        incoming_invites: opts.has("new")
          ? [{ invite_id: "i", squad_name: text, sender_display_name: "Nova" }]
          : [],
        outgoing_invites: opts.has("solo")
          ? []
          : [{ invite_id: "o", recipient_display_name: stress ? text : "Orion", recipient_id: "9" }],
      },
      get_presence_v15: ["online", "online", "away", "offline", "offline", "online", "away", "offline"].map(
        (status, i) => ({ user_id: String(i), status }),
      ),
      get_my_scheduled_sessions_v12: opts.has("solo") ? [] : sessions,
      get_session_hub: { session: match, players: members },
      get_my_recent_game_sessions: [match],
    };
    return { data: results[method] ?? null, error: null };
  },
});
const host = document.getElementById("panel")!;
createRoot(host).render(
  <SquadsPage
    session={opts.has("signedout") ? null : ({ user: { id: "0" } } as never)}
    onOpenFriends={noop}
    onOpenMessages={noop}
    onOpenProfile={noop}
    onLogin={noop}
  />,
);
const wait = async (selector: string) => {
  for (let i = 0; i < 100; i++) {
    const el = host.querySelector<HTMLElement>(selector);
    if (el && el.offsetWidth) return el;
    await new Promise((resolve) => setTimeout(resolve, 16));
  }
  throw Error("missing " + selector);
};
async function run() {
  const displays = [
    ".sq-overview",
    ".schedule-card-v12",
    ".game-session-create",
    ".sq-members",
    ".sq-chat",
    ".sq-invite-layout",
    ".sq-settings",
  ];
  await wait(".sq-overview");
  const tabs = host.querySelectorAll<HTMLButtonElement>(".sq-tabs button");
  if (tabs.length !== displays.length) throw Error("tabs");
  for (const width of [1120, 810, 620, 366]) {
    host.style.width = width + "px";
    for (let i = 0; i < tabs.length; i++) {
      tabs[i].click();
      const page = await wait(displays[i]);
      for (const element of [host, page, host.querySelector<HTMLElement>(".sq-tabs")!]) {
        if (element.scrollWidth > element.clientWidth + 3)
          throw Error("overflow " + width + " " + displays[i]);
      }
    }
  }
  host.style.width = "1120px";
  tabs[6].click();
  (await wait(".sq-scenes button:nth-child(3)")).click();
  await wait('.sq-banner[data-art="true"]');
  (await wait(".sq-studio footer .sq-primary")).click();
  await wait(".sq-studio footer .sq-primary:disabled");
  for (let i = 0; i < 60 && !tables.squad_appearance; i++) await new Promise((r) => setTimeout(r, 16));
  if ((tables.squad_appearance as { preset?: string })?.preset !== "aurora") throw Error("design save");
  tabs[1].click();
  await wait('.sq-banner[data-art="true"]');
  (await wait(".schedule-head-v12 button")).click();
  await wait(".schedule-modal-v12");
  (await wait(".schedule-modal-v12 header button")).click();
  tabs[3].click();
  (await wait(".sq-members .danger")).click();
  await wait(".sq-confirm");
  (await wait(".sq-confirm button")).click();
  tabs[4].click();
  (await wait(".sq-channel-actions button[title=Supprimer]")).click();
  await wait("#sq-delete-title");
  (await wait(".sq-confirm button")).click();
  const rooms = host.querySelectorAll<HTMLButtonElement>(".sq-channel-main");
  rooms[2].click();
  await wait(".voice-room");
  sessions.length = 0;
  tabs[0].click();
  await wait(".sq-next p");
  (await wait(".sq-next .sq-primary")).click();
  await wait(".schedule-modal-v12");
  (await wait(".schedule-modal-v12 header button")).click();
  await wait(".schedule-empty-v12 button");
  if (calls.some((name) => !name.startsWith("get_"))) throw Error("unexpected write");
  document.body.dataset.layout = "passed";
}
if (!opts.has("review"))
  run().catch((error) => {
    document.body.dataset.layout = String(error);
  });
