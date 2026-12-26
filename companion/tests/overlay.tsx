import { createRoot } from "react-dom/client";
import Manager from "../src/components/VoiceOverlayManager";
import Settings from "../src/components/VoiceOverlaySettings";
import "../src/overlay/view.tsx";
const main = createRoot(document.getElementById("main"));
const people = ["Moi", "Ari", "June"].map((name, i) => ({
  name,
  id: "p" + i,
  avatarUrl: null,
  muted: i === 2,
  speaking: i === 1,
  self: i === 0,
}));
window.$live = { user: "p0", stats: { xp: 2930, week: 3, days: 1, target: 3 } };
window.paint = (user = "p0", kind = "squad") => {
  window.$live.user = user;
  const v = {
    participants: people,
    joined: true,
    channelName: "Équipe du soir",
    deafened: false,
    channelId: "salon",
  };
  const d = {
    participants: people,
    kind: "direct",
    title: "Appel avec Ari",
    sessionId: "appel",
    deafened: false,
  };
  main.render(
    <>
      <Manager
        navigate={() => {}}
        squadSession={kind === "squad" ? v : null}
        directSession={kind === "direct" ? d : null}
      />
      <Settings key={user} user={user} onNotice={() => {}} />
    </>,
  );
};
window.paint();
