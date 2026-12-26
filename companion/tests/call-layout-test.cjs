const {chromium}=require('playwright-core');
const assert=require('node:assert/strict');
const {pathToFileURL}=require('node:url');
const path=require('node:path');
(async()=>{
const browser=await chromium.launch({executablePath:process.env.CHROMIUM || undefined,args:['--disable-gpu','--disable-dev-shm-usage']});
const errors=[];
try {
 const p=await browser.newPage({locale:'fr-FR',reducedMotion:"reduce"});p.setDefaultTimeout(4500);
 const file=pathToFileURL(path.resolve(process.argv[2]||"HUSHBACK-Appels.html")).toString();
 p.on("pageerror",err=>errors.push(err.message));
 p.on("console",m=>{if(m.type()==='error')errors.push(m.text().slice(0,160))});
 p.on("request",r=>{if(/^https?:/.test(r.url()))errors.push(r.url())});
 const at=s=>p.locator(s);
 const choose=m=>at(".lab-modes button").nth(m).click();
 const key=name=>p.getByRole("button",{name,exact:true});
 const txt=async(s,pat)=>assert.match(await at(s).first().textContent(),pat);
 const hit=async name=>key(name).click();
 let views=0;
 for(const [w,h] of [[320,740],[390,844],[690,690],[768,660],[890,700],[1050,700],[1120,920],[1280,768],[1600,920]]){
  await p.setViewportSize({width:w,height:h});
  await p.goto(file+(w===320?"#qa":""));
  await p.evaluate(()=>document.fonts.ready);
  for(const scene of [0,1,2,3,4,5]){
   await choose(scene);
   await at(scene===5?"dialog[open]":".hb-call-inline .hb-call").waitFor();
   const invalid=await p.evaluate(()=>{
    const a=sel=>document.querySelector(sel);
    const rect=sel=>a(sel).getBoundingClientRect();
    const modal=a("dialog[open]");
    const bad=Array.from(document.querySelectorAll(".hb-call,.hb-call-tools,.hb-call-strip,.inbox-layout,.inbox-composer,.inbox-thread,dialog[open],.hb-call-form")).filter(el=>el.clientWidth && el.scrollWidth>el.clientWidth+1).map(el=>el.className+" "+el.scrollWidth+">"+el.clientWidth);
    if(document.documentElement.scrollWidth>innerWidth)bad.push("viewport");
    if(!modal) {
      if(rect(".hb-call").bottom>rect(".inbox-composer").top)bad.push("overlap");
      if(rect(".inbox-composer").bottom>rect(".inbox-thread").bottom+1)bad.push("composer");
      if(rect(".hb-call-tools").bottom>rect(".hb-call").bottom+1)bad.push("controls");
      if(getComputedStyle(a(".hb-call-halo"),"::before").animationName!=="none")bad.push("motion");
    }
    return bad;
   });
   assert.deepEqual(invalid,[],w+" / "+scene+" "+JSON.stringify(invalid));
   if(scene===5) {await p.keyboard.press("Escape");await at("dialog").waitFor({state:"detached"})}
   views++;
  }
 }
 console.log(views+" layouts passed");
 await choose(0);await txt(".hb-call-detail",/Hors ligne/);
 await hit("Annuler l’appel");await txt(".hb-call-kicker",/annulé/);
 await choose(1); await hit("Refuser l’appel");await txt(".hb-call-kicker",/refusé/);
 await choose(1);await hit("Accepter sans caméra");assert.equal(await at(".hb-call-stage").count(),0);
 await hit("Couper le microphone");await hit("Couper le son");
 await at(".inbox-composer textarea").fill("Test local");
 await at(".inbox-composer textarea").press("Enter");
 await txt(".inbox-row:last-child",/Test local/);
 await hit("Fenêtre flottante");await at(".hb-call-float").waitFor();
 await hit("Ouvrir les messages avec Nova");await at(".hb-call-inline").waitFor();
 await hit("Réactiver le microphone");await hit("Réactiver le son");
 await hit("Activer la caméra");await at(".hb-call-stage").waitFor();
 await hit("Masquer la vidéo");await txt(".hb-call-detail",/caméra est active/);
 await hit("Afficher la vidéo");await hit("Agrandir la vidéo");await at(".hb-call-large[open]").waitFor();
 await p.keyboard.press("Escape");await at(".hb-call-inline").waitFor();
 await hit("Couper la caméra");await at(".hb-call-stage").waitFor({state:"detached"});
 await hit("Partager un écran ou une fenêtre");await hit("Masquer la vidéo");await txt(".hb-call-detail",/partages ton écran/);
 await hit("Arrêter le partage d’écran");
 await hit("Raccrocher");await at(".hb-call-feedback[open]").waitFor();
 assert(await key("Envoyer mon avis").isDisabled());
 await p.getByRole("radio",{name:"4 étoiles"}).check();
 await p.keyboard.press("ArrowRight");assert(await p.getByRole("radio",{name:"5 étoiles"}).isChecked());
 await hit("Décalage");assert.equal(await key("Décalage").getAttribute("aria-pressed"),"true");
 await at(".hb-call-comment textarea").fill("A".repeat(501));
 await txt(".hb-call-comment small",/500\/500/);
 await hit("Envoyer mon avis");await txt(".hb-call-toast",/aucun envoi/);
 await choose(1);await hit("Accepter avec la caméra");await at(".hb-call-local").waitFor();
 await hit("Raccrocher");await hit("Ignorer");
 await hit("Rappeler Yuna en vidéo");await txt(".hb-call-kicker",/vidéo sortant/);await txt(".hb-call-copy strong",/Yuna/);
 await choose(4);await txt(".hb-call-cast",/Écran partagé/);
 await p.goto(file+"#qa");await p.reload();
 await p.evaluate(()=>document.getElementById("net").click());await txt(".hb-call-detail",/Reconnexion/);
 await txt(".hb-call-alert",/interrompue/);
 await choose(2);await p.evaluate(()=>document.getElementById("remote").click());await txt(".hb-call-detail",/Micro distant coupé/);
 await p.evaluate(()=>document.getElementById("incomingAudio").click());await hit("Accepter l’appel");
 await txt(".hb-call-kicker",/Appel vocal/);
 assert.deepEqual(errors,[]);
 console.log("Interactions, history, keyboard, reduced motion, notifications, no network or page errors passed");
} finally{await browser.close()}
})().catch(err=>{console.error(err);process.exit(1)});
