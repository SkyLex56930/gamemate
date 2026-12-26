// Local test fixture. It never authenticates, stores a status or installs software.
import { createRoot } from "react-dom/client";
import { useState } from "react";
import { CompanionHeader, WindowBar } from "../src/components/CompanionHeader";
import "../src/pages/AnimatedFrames.css";
import "../src/pages/ProfilePage.css";
import "../src/pages/ProfileCollection.css";
import "../src/App.css";
import "../src/CompanionV8.css";
import "../src/Companion2026.css";
import "../src/Hushback.css";
import "../src/Interior.css";
import "../src/Hub.css";

function TestShell() {
  const [props, set] = useState({ section: "home", name: "Nova", status: "online", signedIn: true, loading:false });
  window.configure = (options) => set(old=>({...old,...options}));
  const signal = value => window.action = value;
  return <div className="gm-shell frames-on nav-mode-normal accent-violet ui-scale-normal">
    <WindowBar drag={()=>signal("drag")} minimize={()=>signal("minus")} maximize={()=>signal("maximize")} close={()=>signal("close")} />
    <div className="gm-app">
      <aside className="gm-sidebar">
        <button className="gm-brand"><img className="hb-wide" src="/hushback/logo.svg" alt="HUSHBACK"/><img className="hb-small" src="/hushback/ghost.svg" alt=""/></button>
      </aside>
      <section className="gm-main">
        <CompanionHeader {...props} customStatus="" publicProfile={false} navOpen={false}
          onNavigation={()=>signal("nav")} onSearch={()=>signal("search")} onLogin={()=>signal("login")}
          onJump={target=>signal(target)} onStatus={async status=>{
            if (window.fail) throw new Error("offline");
            window.configure({status});signal(status);
          }}/>
        <main className="gm-content"><button id="outside">Contenu</button></main>
      </section>
    </div>
  </div>;
}
createRoot(document.getElementById("root")).render(<TestShell/>);
