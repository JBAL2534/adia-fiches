/* Essai du plan proposé par ADIA Clinic dans un vrai navigateur : on clique les VRAIS boutons du bandeau.
   Le dossier « docpatient » est un dossier privé du navigateur (OPFS), prêté à la page par window.__adiaTestRoot.
   Patient fictif (DURAND Élise, dossier 901). Rien n'est envoyé nulle part.

   Préparer (une fois, sans rien inscrire dans le dépôt) :   npm install --no-save playwright
   Lancer :                                                  node essais/essai-plan-propose-navigateur.mjs
   Captures d'écran (facultatif) :                           ADIA_CAPTURES=/chemin/du/dossier node essais/essai-plan-propose-navigateur.mjs
   Le script sert lui-même le dossier des fiches sur localhost (python3 -m http.server) et arrête ce serveur à la fin.
   Navigateur : Google Chrome du poste (celui de Playwright plante sur ce Mac) ; autre chemin : ADIA_CHROME=… */
import { spawn } from "node:child_process"; import net from "node:net"; import fs from "node:fs"; import path from "node:path";
import assert from "node:assert/strict"; import { fileURLToPath } from "node:url";
import { chromium } from "playwright";

const RACINE=path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const CHROME=process.env.ADIA_CHROME || "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const CAPTURES=process.env.ADIA_CAPTURES || "";
const ok=t=>console.log("OK  "+t);
const pause=ms=>new Promise(r=>setTimeout(r, ms));

/* ---------- serveur local ---------- */
const port=await new Promise(res=>{ const s=net.createServer(); s.listen(0,"127.0.0.1",()=>{ const p=s.address().port; s.close(()=>res(p)); }); });
const serveur=spawn("python3",["-m","http.server",String(port),"--bind","127.0.0.1"],{ cwd:RACINE, stdio:"ignore" });
const B="http://localhost:"+port+"/";
for(let i=0;i<50;i++){ try{ if((await fetch(B+"sw.js")).ok) break; }catch(e){} await pause(100); }

/* ---------- fichiers d'essai ---------- */
const CONTRAT={ type:"plan-propose", version:1, source:"ADIA Clinic", dossier:"901", patient:"DURAND Élise", consultation:"2026-12-22", valide_le:"2026-12-24T09:42:00.000Z",
  dents:[ {dent:"36", actes:["CCC"], note:"fissure mésio-distale"}, {dent:"37", actes:["compo"]} ],
  seances:[ {duree:60, actes:"37 compo ; 36 préparation CCC + provisoire"}, {duree:30, actes:"36 pose CCC"} ],
  alertes:["tabac"], allergies:"", antecedents:"", complements:"", alternatives:["…"], risques:["…"], questions:[{question:"…", reponse:"…"}] };
const SECOND=Object.assign({}, CONTRAT, { valide_le:"2026-12-26T18:00:00.000Z", dents:[ {dent:"46", actes:["ext"]}, {dent:"19", actes:["compo"]} ], seances:[ {duree:0, actes:"46 extraction"} ], alertes:["tabac","anticoagulant à vérifier"] });
const PLAN_VIDE={ teeth:{}, alerts:{}, bprf:"", sessions:[{duree:"",actes:""}], activeTooth:null, p:{nom:"DURAND Élise",dossier:"901",correspondant:"",date:"24/12/2026",allergies:"",atcd:"",complements:""} };
const ANNONCE="ADIA Clinic propose un plan pour ce patient, validé le 24/12/2026 : 2 dents, 2 séances.";
const REPRIS="Plan repris d’ADIA Clinic : à vérifier avant le devis.";

/* ---------- un poste d'essai : une fenêtre de 1280 px, son propre rangement, son propre dossier ---------- */
const erreurs=[];
const nav=await chromium.launch({ executablePath:CHROME, headless:true });
async function poste(nom, { acces=true, plan=PLAN_VIDE, dossier=true }={}){
  const ctx=await nav.newContext({ viewport:{ width:1280, height:900 }, locale:"fr-FR" });
  const page=await ctx.newPage();
  /* Toute erreur de console compte, sauf l'icône d'onglet que le petit serveur d'essai n'a pas (favicon.ico). */
  page.on("console", m=>{ if(m.type()==="error" && !/favicon\.ico/.test(m.location().url||"")) erreurs.push("["+nom+"] "+m.text()); });
  page.on("pageerror", e=>erreurs.push("["+nom+"] "+e.message));
  if(dossier) await page.addInitScript(()=>{ navigator.storage.getDirectory().then(r=>r.getDirectoryHandle("docpatient",{create:true})).then(h=>{ window.__adiaTestRoot=h; }); });
  await page.goto(B+"essais/poste-d-essai.html");
  await page.click("#ouvrir");                                       // le vrai bouton « Ouvrir l'accès sur ce poste d'essai »
  await page.evaluate(({plan, acces})=>{
    if(plan){ localStorage.setItem("omni_plan_current", JSON.stringify(plan)); localStorage.setItem("adia-srv-omniplan-proprietaire", plan.p.dossier); }
    if(!acces){ const e=JSON.parse(localStorage.getItem("adia-acces-v1")); e.etat="readonly"; localStorage.setItem("adia-acces-v1", JSON.stringify(e)); }
  }, { plan, acces });
  const P={ ctx, page, nom,
    deposer:(n, fichier, contenu)=>page.evaluate(async ({n, fichier, contenu})=>{
      const d=await (await (await navigator.storage.getDirectory()).getDirectoryHandle("docpatient",{create:true})).getDirectoryHandle(n,{create:true});
      const w=await (await d.getFileHandle(fichier,{create:true})).createWritable(); await w.write(contenu); await w.close();
    }, { n, fichier, contenu:typeof contenu==="string" ? contenu : JSON.stringify(contenu) }),
    lire:(n, fichier)=>page.evaluate(async ({n, fichier})=>{
      try{ const d=await (await (await navigator.storage.getDirectory()).getDirectoryHandle("docpatient")).getDirectoryHandle(n);
        return await (await (await d.getFileHandle(fichier)).getFile()).text(); }catch(e){ return null; }
    }, { n, fichier }),
    planDuDossier:async n=>{ const t=await P.lire(n,"ADIA-plan-omnipratique.json"); if(!t) return null; const o=JSON.parse(t); return Object.assign(JSON.parse(o.donnees.omni_plan_current), { _enregistre:o.enregistre, _dossier:o.dossier, _type:o.type }); },
    planPrecedent:async n=>{ const t=await P.lire(n,"ADIA-plan-omnipratique.precedent.json"); return t ? JSON.parse(JSON.parse(t).donnees.omni_plan_current) : null; },
    ouvrir:async()=>{ await page.goto(B+"plan-omnipratique.html"); await page.waitForSelector('input[placeholder="Julie"]'); },
    recharger:async()=>{ await page.reload(); await page.waitForSelector('input[placeholder="Julie"]'); },
    /* ce que l'écran montre vraiment : les cases des dents et les lignes de séances */
    champDent:n=>page.evaluateHandle(n=>{ const s=[...document.querySelectorAll("#dc-root span")].find(x=>x.textContent.trim()===n && x.nextElementSibling && x.nextElementSibling.placeholder==="…"); return s ? s.nextElementSibling : null; }, n),
    dent:n=>page.evaluate(n=>{ const s=[...document.querySelectorAll("#dc-root span")].find(x=>x.textContent.trim()===n && x.nextElementSibling && x.nextElementSibling.placeholder==="…"); return s ? s.nextElementSibling.value : null; }, n),
    seances:()=>page.evaluate(()=>{ const d=[...document.querySelectorAll('#dc-root input[placeholder="min"]')], a=[...document.querySelectorAll('#dc-root input[placeholder="clic dent + actes ci-dessous"]')]; return d.map((x,i)=>x.value+" | "+a[i].value); }),
    alerteCochee:libelle=>page.evaluate(l=>{ const b=[...document.querySelectorAll("#dc-root button")].find(x=>x.textContent.trim()===l); return !!b && /rgb\(192, 57, 43\)/.test(b.style.border+getComputedStyle(b).borderColor); }, libelle),
    bandeau:()=>page.evaluate(()=>{ const b=document.querySelector("#adiaPlanPropose .pp-carte"); return b ? b.innerText.replace(/\s*\n\s*/g," | ") : ""; }),
    attendreBandeau:(classe="")=>page.waitForSelector("#adiaPlanPropose .pp-carte"+classe, { timeout:15000 }),
    sansBandeau:async(ms=4000)=>{ await pause(ms); assert.equal(await P.bandeau(),"", "["+nom+"] aucun bandeau attendu"); },
    cliquer:libelle=>page.locator("#adiaPlanPropose button", { hasText:new RegExp("^"+libelle+"$") }).click(),
    capture:async(fichier, entier)=>{ if(!CAPTURES) return; fs.mkdirSync(CAPTURES,{recursive:true}); const c=path.join(CAPTURES, fichier); await page.screenshot({ path:c, fullPage:!!entier }); console.log("    capture : "+c); },
    fermer:()=>ctx.close() };
  return P;
}

try{
  /* ===== 1. Plan vide : bandeau, « Reprendre ce plan », plan à l'écran ET dans le dossier ===== */
  let A=await poste("plan vide");
  await A.deposer("901","ADIA-plan-propose.json",CONTRAT);
  await A.ouvrir(); await A.attendreBandeau();
  assert.equal(await A.bandeau(), ANNONCE+" | Consultation du 22/12/2026. | Ne pas reprendre | Plus tard | Reprendre ce plan");
  ok("à l'ouverture du plan du dossier 901, le bandeau annonce le plan proposé : « "+ANNONCE+" »");
  /* charte : un seul bouton marine sur l'écran (« Classer »), boutons de 48 px, texte de 14 px au moins, bandeau au-dessus du plan */
  const mesures=await A.page.evaluate(()=>{ const c=document.querySelector("#adiaPlanPropose .pp-carte"), p=document.querySelector("#dc-root section > div").getBoundingClientRect(), r=c.getBoundingClientRect();
    return { boutons:[...c.querySelectorAll("button")].map(b=>({ t:b.textContent, h:b.getBoundingClientRect().height, f:parseFloat(getComputedStyle(b).fontSize), fond:getComputedStyle(b).backgroundColor })),
      textes:[...c.querySelectorAll("p")].map(x=>parseFloat(getComputedStyle(x).fontSize)), police:getComputedStyle(c).fontFamily, bas:r.bottom, hautPlan:p.top, gauche:[r.left,p.left], droite:[r.right,p.right], visible:r.top>=0 && r.bottom<=innerHeight,
      hautCorps:document.body.getBoundingClientRect().top+scrollY,
      marines:[...document.querySelectorAll("button, a")].filter(b=>getComputedStyle(b).backgroundColor==="rgb(18, 59, 99)" && !b.closest("#adiaNav") && b.getBoundingClientRect().width>0).map(b=>b.textContent.trim()) }; });
  assert(mesures.boutons.every(b=>b.h>=(b.t==="Ne pas reprendre"?44:48) && b.f>=14), JSON.stringify(mesures.boutons)); assert(mesures.textes.every(f=>f>=14)); assert(/Inter/.test(mesures.police));
  assert.equal(mesures.boutons.find(b=>b.t==="Reprendre ce plan").fond,"rgb(231, 238, 246)"); assert.deepEqual(mesures.marines,["Classer dans le dossier"]);
  assert.equal(mesures.hautCorps, 0, "le bandeau ne doit pas décaler le corps de la page (le fond d'origine apparaîtrait au-dessus)");
  assert(mesures.visible && mesures.bas<=mesures.hautPlan && Math.abs(mesures.gauche[0]-mesures.gauche[1])<1 && Math.abs(mesures.droite[0]-mesures.droite[1])<1, JSON.stringify(mesures));
  ok("le bandeau est visible sans défiler, aligné au-dessus du plan ; boutons de 48 px, police Inter, « Classer » reste le seul bouton marine");
  await A.capture("1-bandeau-plan-propose.png");
  assert.equal(await A.planDuDossier("901"), null);
  await A.cliquer("Reprendre ce plan");                              // le VRAI bouton
  await A.attendreBandeau(".pp-repris");
  assert.equal(await A.bandeau(), REPRIS+" | Fermer");
  assert.equal(await A.dent("36"),"CCC"); assert.equal(await A.dent("37"),"compo"); assert.equal(await A.dent("46"),"");
  assert.deepEqual(await A.seances(),["60 | 37 compo ; 36 préparation CCC + provisoire","30 | 36 pose CCC"]);
  assert.equal(await A.alerteCochee("TABAC"),true); assert.equal(await A.alerteCochee("ELIQUIS"),false);
  assert.equal(await A.page.inputValue('input[placeholder="Nom Prénom"]'),"DURAND Élise"); assert.equal(await A.page.inputValue('input[placeholder="Julie"]'),"901"); assert.equal(await A.page.inputValue('input[placeholder="jj/mm/aaaa"]'),"24/12/2026");
  ok("clic sur « Reprendre ce plan » (plan vide) : dents 36 et 37, les 2 séances et l'alerte TABAC sont à l'écran ; nom, n° et date inchangés");
  let f=await A.planDuDossier("901");
  assert.deepEqual(f.teeth,{"36":"CCC","37":"compo"}); assert.deepEqual(f.sessions,[{duree:"60",actes:"37 compo ; 36 préparation CCC + provisoire"},{duree:"30",actes:"36 pose CCC"}]);
  assert.equal(f.alerts.tabac,true); assert.equal(f.p.dossier,"901"); assert.equal(f.p.nom,"DURAND Élise"); assert.equal(f._dossier,"901"); assert.equal(f._type,"plan-de-traitement");
  assert.equal(await A.planPrecedent("901"), null);
  assert.equal(await A.page.evaluate(()=>localStorage.getItem("adia-srv-omniplan-proprietaire")),"901");
  ok("le fichier ADIA-plan-omnipratique.json du dossier 901 contient le nouveau plan, sans attendre une autre modification (plan vide : pas de copie « précédent »)");
  await A.capture("2-plan-repris.png", true);
  const enr=f._enregistre; await pause(3500);
  assert.equal((await A.planDuDossier("901"))._enregistre, enr); assert.match(await A.page.textContent("#dossierSrvPlan"), /Plan du dossier n° 901 à jour/);
  assert.equal(await A.bandeau(), REPRIS+" | Fermer");
  ok("après la reprise : le dossier est annoncé « à jour », rien n'est réécrit, le bandeau ambre reste");
  /* « Classer dans le dossier » (vrai bouton, faux Connecteur) : la copie .html rangée dans le dossier ne garde pas le bandeau */
  const classes=[];
  await A.page.route(/^http:\/\/(127\.0\.0\.1|localhost):8765\//, async route=>{
    const q=route.request(), cors={ "access-control-allow-origin":"*", "access-control-allow-headers":"*", "access-control-allow-methods":"*", "access-control-allow-private-network":"true" };
    if(q.method()==="OPTIONS") return route.fulfill({ status:204, headers:cors });
    classes.push({ nom:new URL(q.url()).searchParams.get("filename"), corps:q.postData()||"" });
    return route.fulfill({ status:200, headers:cors, contentType:"application/json", body:'{"ok":true}' });
  });
  await A.page.click("#adia-classer-btn");
  for(let i=0;i<50 && classes.length<2;i++) await pause(100);
  const copie=classes.find(c=>/\.html$/.test(c.nom||""));
  assert(copie && copie.corps.length>10000 && /adia-copie/.test(copie.corps), "copie .html classée attendue : "+JSON.stringify(classes.map(c=>c.nom)));
  assert(!/adiaPlanPropose|Plan repris d/.test(copie.corps)); assert(/DURAND/.test(copie.corps));
  await A.page.unroute(/^http:\/\/(127\.0\.0\.1|localhost):8765\//);
  ok("« Classer dans le dossier » pendant que le bandeau est affiché : la copie .html classée ne contient pas le bandeau");
  await A.recharger(); await A.attendreBandeau(".pp-repris"); ok("le bandeau ambre revient si la page est rechargée sans modification");
  await (await A.champDent("37")).asElement().fill("compo + RTE");    // première modification
  await A.page.waitForFunction(()=>!document.querySelector("#adiaPlanPropose .pp-carte"), null, { timeout:5000 });
  ok("première modification du plan : le bandeau ambre s'efface");
  await pause(3200); assert.equal((await A.planDuDossier("901")).teeth["37"],"compo + RTE");
  await A.recharger(); await A.sansBandeau(); ok("plan déjà repris : il n'est plus proposé à l'ouverture suivante");
  await A.deposer("901","ADIA-plan-propose__20261225_101500_1.json",Object.assign({}, CONTRAT, { valide_le:"2026-12-25T10:15:00.000Z" }));
  await A.recharger(); await A.sansBandeau(); ok("le même plan redéposé par ADIA Clinic à une autre date (doublon daté du Connecteur) n'est pas reproposé");

  /* ===== 2. Plan déjà rempli : confirmation sur place, puis copie « précédent » ===== */
  await A.deposer("901","ADIA-plan-propose__20261226_180000_2.json",SECOND);
  await A.recharger(); await A.attendreBandeau();
  assert.equal(await A.bandeau(),"ADIA Clinic propose un plan pour ce patient, validé le 26/12/2026 : 1 dent, 1 séance. | Consultation du 22/12/2026. | 1 ligne n’a pas pu être reprise. | Ne pas reprendre | Plus tard | Reprendre ce plan");
  ok("un plan différent, validé plus tard, est proposé ; la ligne « dent 19 » est annoncée : « 1 ligne n’a pas pu être reprise. »");
  let dialogues=0; A.page.on("dialog", d=>{ dialogues++; d.dismiss(); });
  await A.cliquer("Reprendre ce plan");
  assert.equal(await A.bandeau(),"Le plan actuel contient déjà 2 dents et 2 séances. | Le plan d’ADIA Clinic prendra sa place. L’ancien plan sera gardé en copie dans le dossier du patient. | Annuler | Remplacer le plan actuel");
  assert.equal(await A.dent("36"),"CCC"); assert.deepEqual((await A.planDuDossier("901")).teeth,{"36":"CCC","37":"compo + RTE"});
  ok("plan déjà rempli : la confirmation s'affiche sur place (« Le plan actuel contient déjà 2 dents et 2 séances. »), rien n'est encore changé");
  await A.cliquer("Annuler");
  assert.match(await A.bandeau(), /Reprendre ce plan$/); await pause(1200); assert.equal(await A.dent("36"),"CCC"); assert.deepEqual((await A.planDuDossier("901")).teeth,{"36":"CCC","37":"compo + RTE"});
  ok("« Annuler » : retour à la proposition, plan intact à l'écran et dans le dossier");
  await (await A.champDent("36")).asElement().fill("CCC + IC");       // saisie de dernière seconde, pas encore enregistrée par la page
  await A.cliquer("Reprendre ce plan"); await A.cliquer("Remplacer le plan actuel");
  await A.attendreBandeau(".pp-repris");
  assert.equal(await A.bandeau(), REPRIS+" | 1 ligne n’a pas pu être reprise. | 1 alerte n’est pas dans votre liste : elle est notée dans les observations, en bas du plan. | Fermer");
  assert.equal(await A.dent("46"),"ext"); assert.equal(await A.dent("36"),""); assert.equal(await A.dent("37"),""); assert.deepEqual(await A.seances(),[" | 46 extraction"]);
  assert.equal(await A.page.inputValue("#dc-root textarea"),"Alerte signalée : anticoagulant à vérifier"); assert.equal(await A.alerteCochee("TABAC"),true);
  f=await A.planDuDossier("901"); assert.deepEqual(f.teeth,{"46":"ext"}); assert.deepEqual(f.sessions,[{duree:"",actes:"46 extraction"}]); assert.equal(f.p.complements,"Alerte signalée : anticoagulant à vérifier");
  const prec=await A.planPrecedent("901");
  assert.deepEqual(prec.teeth,{"36":"CCC + IC","37":"compo + RTE"}); assert.equal(prec.sessions.length,2); assert.equal(prec.p.dossier,"901");
  assert.equal(dialogues,0);
  ok("« Remplacer le plan actuel » : le nouveau plan est à l'écran et dans le dossier ; l'ancien, saisie de dernière seconde comprise, est dans ADIA-plan-omnipratique.precedent.json ; aucune fenêtre du navigateur");
  await A.cliquer("Fermer"); assert.equal(await A.bandeau(),""); await A.recharger(); await A.sansBandeau();
  ok("« Fermer » retire le bandeau ambre ; rien n'est reproposé ensuite");
  await A.fermer();

  /* ===== 3. Lecture seule : rien n'est proposé ; et la licence est revue au clic ===== */
  let L=await poste("lecture seule", { acces:false });
  await L.deposer("901","ADIA-plan-propose.json",CONTRAT);
  await L.ouvrir(); await L.page.waitForSelector(".adia-acces-bandeau"); await L.sansBandeau(5000);
  assert.equal(await L.planDuDossier("901"), null);
  ok("poste en lecture seule : aucun bandeau, rien n'est écrit");
  await L.fermer();
  L=await poste("lecture seule au clic");
  await L.deposer("901","ADIA-plan-propose.json",CONTRAT);
  await L.ouvrir(); await L.attendreBandeau();
  await L.page.evaluate(()=>{ const e=JSON.parse(localStorage.getItem("adia-acces-v1")); e.etat="readonly"; localStorage.setItem("adia-acces-v1", JSON.stringify(e)); });   // la licence s'arrête pendant que le bandeau est affiché
  await L.cliquer("Reprendre ce plan");
  assert.match(await L.bandeau(), /Ce poste est en lecture seule : le plan ne peut pas être repris\./); await pause(1500);
  assert.equal(await L.dent("36"),""); assert.equal(await L.planDuDossier("901"), null);
  ok("licence passée en lecture seule entre l'affichage et le clic : le clic ne reprend rien et le dit");
  await L.fermer();

  /* ===== 4. Fichier d'un autre dossier ===== */
  let D=await poste("autre dossier");
  await D.deposer("901","ADIA-plan-propose.json",Object.assign({}, CONTRAT, { dossier:"902", patient:"MARTIN Paule" }));
  await D.ouvrir(); await D.sansBandeau(5000); assert.equal(await D.planDuDossier("901"), null);
  ok("fichier rangé dans le dossier 901 mais écrit pour le dossier 902 : rien n'est proposé");
  /* nom sans rapport, bon numéro : proposé, avec une mise en garde */
  await D.deposer("901","ADIA-plan-propose__20261226_180000_1.json",Object.assign({}, CONTRAT, { patient:"MARTIN Paule" }));
  await D.recharger(); await D.attendreBandeau();
  assert.match(await D.bandeau(), /Nom noté dans ADIA Clinic : MARTIN Paule\. Vérifiez que c’est bien ce patient\./);
  ok("bon numéro de dossier mais autre nom : proposé avec « Vérifiez que c’est bien ce patient. »");
  await D.fermer();

  /* ===== 5. « Plus tard », « Ne pas reprendre », « Remettre » ===== */
  let T=await poste("plus tard");
  await T.deposer("901","ADIA-plan-propose.json",CONTRAT);
  await T.ouvrir(); await T.attendreBandeau();
  await T.cliquer("Plus tard"); assert.equal(await T.bandeau(),""); await T.sansBandeau(2500); assert.equal(await T.dent("36"),"");
  await T.recharger(); await T.attendreBandeau(); ok("« Plus tard » : le bandeau s'en va, et revient à l'ouverture suivante");
  await T.cliquer("Ne pas reprendre"); assert.equal(await T.bandeau(),"Ce plan ne sera plus proposé pour ce patient. | Remettre");
  await T.cliquer("Remettre"); assert.match(await T.bandeau(), /Reprendre ce plan$/);
  await T.cliquer("Ne pas reprendre"); await T.recharger(); await T.sansBandeau();
  assert.equal(await T.dent("36"),""); assert.equal(await T.planDuDossier("901"), null);
  ok("« Ne pas reprendre » : ce plan n'est plus proposé (« Remettre » pour se raviser), et rien n'a été repris");
  await T.fermer();

  /* ===== 6. Fichier illisible : une ligne discrète, une fois ===== */
  let I=await poste("illisible");
  await I.deposer("901","ADIA-plan-propose.json","{ fichier coupé");
  await I.ouvrir(); await I.attendreBandeau(".pp-note");
  assert.equal(await I.bandeau(),"Un plan proposé par ADIA Clinic est dans le dossier de ce patient, mais il n’a pas pu être lu. | Fermer");
  await I.cliquer("Fermer"); await I.recharger(); await I.sansBandeau();
  ok("seul fichier présent illisible : une ligne discrète, qui ne revient pas une fois fermée");
  await I.fermer();

  /* ===== 7. Sans accès au dossier « docpatient » : rien, sans erreur ===== */
  let S=await poste("sans dossier", { dossier:false });
  await S.ouvrir(); await S.sansBandeau(4000); ok("poste sans dossier « docpatient » choisi : rien n'est affiché");
  await S.fermer();

  /* ===== 8. Le n° de dossier est saisi après l'ouverture ===== */
  let N=await poste("numéro saisi", { plan:null });
  await N.deposer("901","ADIA-plan-propose.json",CONTRAT);
  await N.ouvrir(); await N.sansBandeau(2500);
  await N.page.fill('input[placeholder="Julie"]',"901"); await N.page.keyboard.press("Tab");
  await N.attendreBandeau(); assert.match(await N.bandeau(), new RegExp("^"+ANNONCE.replace(/[.]/g,"\\.")));
  await N.cliquer("Reprendre ce plan"); await N.attendreBandeau(".pp-repris");
  assert.equal(await N.dent("36"),"CCC"); assert.deepEqual((await N.planDuDossier("901")).teeth,{"36":"CCC","37":"compo"}); assert.equal((await N.planDuDossier("901")).p.dossier,"901");
  ok("n° de dossier saisi après l'ouverture : le plan est proposé dès que le numéro est validé, puis repris");
  await N.fermer();

  assert.deepEqual(erreurs, [], "erreurs dans la console :\n"+erreurs.join("\n"));
  ok("aucune erreur dans la console du navigateur, sur l'ensemble des cas");
  console.log("\nTout est bon.");
} finally {
  await nav.close().catch(()=>{});
  serveur.kill();
}
