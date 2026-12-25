import { createRoot } from "react-dom/client";
import type { Session } from "@supabase/supabase-js";
import { supabase } from "../src/lib/supabase";
import "../src/App.css";
import "../src/CompanionV8.css";
import "../src/Companion2026.css";
import "../src/Hushback.css";
import "../src/Interior.css";
import "../src/Hub.css";
import LfgBoard from "../src/components/LfgBoard";

const games = ["PC", "Xbox"].map((platformName, i) => ({
  game_id: "5",
  platform_id: String(i + 1),
  is_primary: i === 0,
  gameName: "Minecraft",
  platformName,
  rank_text: null,
  mode_text: null,
  role_text: null,
  mic_enabled: true,
  crossplay_enabled: false,
}));
const submitted: Record<string, unknown>[] = [];
let owner = "2";
const channel = { on: () => channel, subscribe: () => channel };
Object.assign(supabase, {
  channel: () => channel,
  removeChannel: async () => {},
  async rpc(name: string, params: Record<string, unknown>) {
    if (name === "get_my_squad_state")
      return { data: { active_squad: { owner_id: owner, max_members: 6, members: [{}, {}] } } };
    if (name === "get_lfg_feed_v8") return { data: [] };
    if (name === "create_lfg_post_v8") {
      submitted.push(params);
      if (submitted.length === 1) return { error: { message: "active_post_exists_for_game" } };
      return { data: { status: "created" } };
    }
    throw Error(name);
  },
});
const host = document.getElementById("panel")!;
const noop = () => {};
createRoot(host).render(
  <LfgBoard
    session={{ user: { id: "1" } } as Session}
    userGames={games}
    onOpenProfile={noop}
    onOpenMessages={noop}
    onOpenSquads={noop}
    onEditGames={noop}
  />,
);
const wait = () => new Promise((resolve) => setTimeout(resolve, 45));
const el = (s: string) => host.querySelector<HTMLElement>(s)!;
const check = (value: unknown, reason: string) => {
  if (!value) throw Error(reason);
};
async function click(s: string) {
  el(s).click();
  await wait();
}
async function set(s: string, value: string) {
  const input = el(s);
  Object.getOwnPropertyDescriptor(Object.getPrototypeOf(input), "value")!.set!.call(input, value);
  input.dispatchEvent(new Event(input.tagName === "SELECT" ? "change" : "input", { bubbles: true }));
  await wait();
}
async function run() {
  const open = ".lfg8-hero button",
    save = ".lf-cta .lf-primary",
    title = ".lf-edit input[maxlength='80']";
  for (let i = 0; i < 60 && !el(open); i++) await wait();
  await click(open);
  for (let i = 0; i < 60 && !el(".lf-actions [role=alert]"); i++) await wait();
  check(el(save).matches(":disabled") && el(".lf-actions").textContent?.includes("chef"), "member permissions");
  await click(".lf-close");
  owner = "1";
  await click(open);
  for (let i = 0; i < 60 && !el(".lf-remaining"); i++) await wait();
  check(el(".lf-remaining").textContent?.includes("4 places"), "existing members");
  await set(title, "A");
  check(el(save).matches(":disabled"), "short title");
  await set(title, "Survie en équipe");
  await set(".lf-pick select", "5:2");
  check(
    el(".lf-listing").textContent?.includes("Survie en équipe") && el(".lf-art").textContent?.includes("Xbox"),
    "preview",
  );
  await click(".lf-size button:last-child");
  await click(".lf-switches button:first-child");
  await click(".lf-start button:last-child");
  await set(".lf-edit input[type=datetime-local]", "2001-01-01T10:00");
  check(el(save).matches(":disabled"), "past date");
  await click(".lf-start button:first-child");
  await click(save);
  check(
    el(".lf-actions").textContent?.includes("déjà") && el(".lf-listing").textContent?.includes("Survie en équipe"),
    "duplicate recovery",
  );
  await click(save);
  check(submitted.length === 2 && !el(".lf-dialog") && el(".lfg8-feedback.success"), "publication");
  const p = submitted[1];
  check(
    p.p_starts_at === null && p.p_max_players === 7 && p.p_mic_required === false && p.p_platform_id === 2,
    "post fields",
  );
  document.body.dataset.layout = "passed";
}
run().catch((e) => {
  document.body.dataset.layout = String(e).slice(0, 120);
});
