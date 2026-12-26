import { createRoot } from "react-dom/client";
import { supabase } from "../src/lib/supabase";
import "../src/App.css";
import "../src/CompanionV8.css";
import "../src/Companion2026.css";
import "../src/Hushback.css";
import "../src/Interior.css";
import "../src/Hub.css";
import SearchDialog, { type SearchTarget } from "../src/components/SearchDialog";

const requests: string[] = [];
const contacts = [
  { id: "1", username: "nova", is_friend: false },
  { id: "2", username: "supernova", is_friend: true },
];
const catalog = [
  { id: 5, name: "Minecraft", aliases: ["mc"] },
  { id: 12, name: "Counter-Strike 2", aliases: ["cs2"] },
];
Object.assign(supabase, {
  from: () => ({ select: () => ({ order: () => Promise.resolve({ data: catalog }) }) }),
  rpc(method: string, p: { p_query: string; p_friends_only: boolean }) {
    if (method === "hb_search_players_v32") requests.push(p.p_query);
    const data =
      method === "get_presence_v15"
        ? [{ user_id: "2", status: "online" }]
        : contacts.filter((c) => (!p.p_friends_only || c.is_friend) && c.username.includes(p.p_query));
    return { abortSignal: () => Promise.resolve({ data, error: null }) };
  },
});
const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
function check(ok: unknown, reason: string) {
  if (!ok) throw new Error(reason);
}
const noop = () => {};
let user = "",
  chat = "",
  jump: SearchTarget | undefined;
createRoot(document.getElementById("panel")!).render(
  <SearchDialog
    userId="0"
    current="home"
    games={[{ game_id: "5", platform_id: "1", platformName: "PC", gameName: "Minecraft", is_primary: true }]}
    badges={{}}
    staff={false}
    voice={null}
    onLogin={noop}
    onClose={noop}
    onNotifications={noop}
    onVoice={noop}
    onProfile={(id) => (user = id)}
    onMessage={(id) => (chat = id)}
    onJump={(target) => (jump = target)}
  />,
);
async function run() {
  const first = () => document.querySelector(".hs-choice")?.textContent;
  for (let i = 0; i < 80 && !document.querySelector(".hs-dialog[open] .hs-choice"); i++) await wait(25);
  const input = document.querySelector<HTMLInputElement>(".hs-dialog input")!;
  const enter = async (key = "Enter", ctrlKey = false) => {
    input.dispatchEvent(new KeyboardEvent("keydown", { key, ctrlKey, bubbles: true, cancelable: true }));
    await wait(60);
  };
  const type = async (s: string) => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(input, s);
    input.dispatchEvent(new Event("input", { bubbles: true }));
    await wait(500);
  };
  check(input && document.activeElement === input, "search focus");
  await type("@no");
  check(!requests.some(Boolean) && !first(), "short handle");
  await type("@nov");
  check(first()?.includes("@nova") && document.querySelectorAll(".hs-write").length === 1, "player results");
  await enter();
  check(user === "1" && !chat, "open profile");
  await enter("ArrowDown");
  await enter("Enter", true);
  check(chat === "2", "friend message");
  await type("mc");
  check(first()?.includes("Minecraft"), "alias");
  await enter();
  check(jump?.section === "mates" && jump.gameKey, "owned game");
  await type("cs2");
  await enter();
  check(jump?.gameName === "Counter-Strike 2", "add game");
  await type("confidentialite");
  await enter();
  check(jump?.profileTab === "privacy", "privacy");
  await type("statistiques");
  await enter();
  check(jump?.profileTab === "stats", "private statistics");
  await type("moderation");
  check(!document.querySelector("#hs-results")?.textContent?.includes("Modération"), "permissions");
  document.body.dataset.layout = "passed";
}
run().catch((e) => {
  document.body.dataset.layout = String(e).slice(0, 120);
});
