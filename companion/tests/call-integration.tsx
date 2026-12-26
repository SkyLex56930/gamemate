import {useState} from "react";
import {createRoot} from "react-dom/client";
import "../src/pages/MessagesPage.css";
import DirectCallManager from "../src/components/DirectCallManager";
import "../src/App.css";
import "../src/CompanionV8.css";
import "../src/Companion2026.css";
import "../src/Hushback.css";
import "../src/Interior.css";
import "../src/Hub.css";

const session = {user:{id:"me"}};
const fakeStream = async () => new MediaStream();
Object.defineProperty(navigator,"mediaDevices",{value:{getUserMedia:fakeStream,getDisplayMedia:fakeStream}});
function Integration() {
 const [dock,setDock]=useState(null);
 const [messages,show]=useState(true);
 return <div className="gm-shell accent-violet reduced-motion">
   <div className="gm-main" style={{position:"fixed",inset:"165px 0 0 230px"}}>
    <main className="gm-content gm-section-messages">
     {messages && <div className="inbox-clean"><section className="inbox-layout thread-open">
      <aside className="inbox-sidebar"/>
      <main className="inbox-thread">
       <header className="inbox-thread-head">Joueur</header>
       <div ref={setDock} className="inbox-call-slot"/>
       <div className="inbox-thread-body"><div className="inbox-flow">Message de test</div></div>
       <div className="inbox-composer"><textarea rows={1}/></div>
      </main>
     </section></div>}
    </main>
   </div>
   <button id="leave" style={{position:"fixed",top:20,left:18}} onClick={()=>show(!messages)}>Navigation</button>
   <DirectCallManager session={session} dock={messages ? dock : null} onOpenMessages={()=>show(true)}
     currentDisplayName="Fixture" currentAvatarUrl={null} squadVoiceActive={false}/>
 </div>;
}
createRoot(document.getElementById("root")).render(<Integration/>);
