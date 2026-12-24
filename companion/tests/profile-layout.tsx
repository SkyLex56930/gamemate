// Offline fixture rendered by the Windows installer checks. No account or network.
import { createRoot } from "react-dom/client";
import { flushSync } from "react-dom";
import ProfileEditor, {
  type Fields,
  type Section,
} from "../src/pages/ProfileEditor";
import "../src/pages/ProfilePage.css";
import "../src/App.css";
import "../src/CompanionV8.css";
import "../src/Companion2026.css";
import "../src/Hushback.css";
import "../src/Interior.css";
import "../src/Hub.css";
import "../src/pages/PlayerProfile.css";
import "../src/pages/ProfileEditor.css";

const panel = document.getElementById("panel")!;
const root = createRoot(panel);
const values: Fields = {
  identity: {
    username: "test",
    display_name: "Joueur",
    bio: "Une partie de temps en temps.",
    language: "Français",
    region: "Bretagne",
  },
  availability: [1, 6, 6].map((day_of_week, i) => ({
    id: String(i),
    day_of_week,
    start_time: i === 2 ? "20:00" : "18:00",
    end_time: i === 1 ? "19:00" : "22:00",
    timezone: "Europe/Paris",
  })),
  games: [],
  preferences: { dna: ["1"], goals: [] },
};
const noop = () => {};
function run() {
  let count = 0;
  for (const width of [1155, 930, 770]) {
    panel.style.width = width + "px";
    for (const section of [
      "identity",
      "games",
      "preferences",
      "availability",
    ] as Section[]) {
      flushSync(() =>
        root.render(
          <ProfileEditor
            section={section}
            select={noop}
            values={values}
            change={noop}
            dirty={{
              identity: true,
              games: false,
              preferences: true,
              availability: true,
            }}
            reset={noop}
            save={noop}
            media={noop}
            banner={{}}
            platforms={[{ id: 1, name: "PC" }]}
            gamesReady
            titles={[
              {
                id: 1,
                name: "VALORANT",
                genre: "Tir",
                aliases: [],
                modes: [],
                roles: [],
                ranks: [],
                platform_ids: [1],
                crossplay_ids: [],
                hint: null,
              },
            ]}
            traits={[{ id: "1", name: "Détente", category: "vibe" }]}
            goals={[{ id: "1", label: "Parties classées en équipe" }]}
            saving={false}
            notice=""
            error=""
            retry={noop}
          />,
        ),
      );
      if (!panel.querySelector("#he-" + section))
        throw Error("Missing " + section);
      const editor = panel.querySelector<HTMLElement>(".he-editor");
      if (!editor || editor.clientWidth < width - 64)
        throw Error("Unexpected editor width " + editor?.clientWidth);
      if (section === "games" && !panel.querySelector(".hp-grid button"))
        throw Error("No games to choose");
      if (
        section === "availability" &&
        (panel.querySelectorAll(".he-period").length !== 3 ||
          panel.querySelectorAll(".he-time").length !== 3 ||
          panel.querySelectorAll(".he-remove").length !== 2)
      )
        throw Error("Missing times");
      const controls = panel.querySelectorAll<HTMLElement>(
        ".he-tabs button,.he-panel label,.he-fields label>span,.he-panel input,.he-panel textarea,.he-panel select,.he-panel button,.he-panel small",
      );
      for (const el of controls) {
        if (!el.getClientRects().length) continue;
        if (parseFloat(getComputedStyle(el).fontSize) < 12)
          throw Error(
            section +
              " small text " +
              el.tagName +
              " " +
              el.className +
              " at " +
              width +
              "px",
          );
      }
      for (const el of panel.querySelectorAll<HTMLElement>(
        ".he-tabs,.he-grid,.he-panel,.he-form,.he-fields,.he-week,.he-period,.he-preview",
      )) {
        if (el.scrollWidth > el.clientWidth + 2)
          throw Error(
            section + " overflow " + el.className + " at " + width + "px",
          );
      }
      if (section === "identity") {
        const labels = panel.querySelectorAll<HTMLElement>(".he-fields label");
        if (labels.length !== 5) throw Error("Missing identity labels");
        const a = labels[0].getBoundingClientRect(),
          b = labels[1].getBoundingClientRect();
        if (a.right > b.left - 8 && a.bottom > b.top - 8)
          throw Error("Overlapping label columns " + width);
      }
      count++;
    }
  }
  return "passed-" + count;
}
try {
  document.body.dataset.layout = run();
} catch (error) {
  document.body.dataset.layout = String(error).slice(0, 160);
}
