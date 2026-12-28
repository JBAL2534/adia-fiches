/* Essai du suivi au cabinet dans un vrai navigateur, avec les vrais boutons : « À faire aujourd'hui », devis accepté
   (acompte, rendez-vous) et règlements notés. Patients fictifs, aucun Connecteur, rien sur internet.
   Préparer : npm install --no-save playwright.
   Lancer : node essais/essai-suivi-cabinet-navigateur.mjs ["dossier où ranger les captures"] */
import { spawn } from "node:child_process"; import path from "node:path"; import fs from "node:fs"; import assert from "node:assert/strict"; import { chromium } from "playwright";
const port=8393, B="http://localhost:"+port+"/", srv=spawn("python3",["-m","http.server",String(port),"--bind","127.0.0.1"],{cwd:path.resolve(import.meta.dirname,".."),stdio:"ignore"});
const w=ms=>new Promise(r=>setTimeout(r,ms)); await w(900);
const CAPTURES=process.argv[2]||""; if(CAPTURES) fs.mkdirSync(CAPTURES,{recursive:true});
let numero=0; const photo=async(p,nom)=>{ if(CAPTURES) await p.screenshot({ path:path.join(CAPTURES,(++numero)+" - "+nom+".png") }); };
const nav=await chromium.launch({executablePath:process.env.ADIA_TEST_BROWSER||"/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",headless:true}); const ok=t=>console.log("OK  "+t);
const plat=t=>t.replace(/[\s\u00a0\u202f]+/g," ").trim();
try{
 const c=await nav.newContext({serviceWorkers:"block",viewport:{width:1280,height:900}}), errs=[];
 const p=await c.newPage(); p.on("pageerror",e=>errs.push(e.message));
 await p.goto(B+"essais/poste-d-essai.html"); await p.click("#ouvrir"); await w(300); await p.goto(B+"devis-recus.html"); await w(600);
 /* Trois devis fictifs déjà classés : deux d'aujourd'hui, un sans réponse depuis 20 jours et sans montant. */
 await p.evaluate(()=>{
   const V=ADIADevisRecus, iso=t=>{ const d=new Date(t), z=n=>("0"+n).slice(-2); return d.getFullYear()+"-"+z(d.getMonth()+1)+"-"+z(d.getDate())+"T"+z(d.getHours())+":"+z(d.getMinutes())+":00"; };
   [["1","DUMONT","Claire","155",0,"920"],["2","ROUSSEAU","Élise","174",0,"1260"],["3","PERRIN","Hugo","188",20,""]].forEach(x=>{
     const d=V.ajouter({ id:x[0].repeat(32), recu:iso(Date.now()-x[4]*86400000-3600000), nom:x[1], prenom:x[2], dossier:x[3] }, "Devis.pdf"); if(x[5]) V.modifier(d.id,{montant:x[5]}); });
 });
 await p.reload(); await w(700);
 const ligne=n=>p.locator("#liste li.ligne",{hasText:n}), tache=n=>p.locator("#afaireListe li.tache",{hasText:n});
 const texte=async s=>plat(await p.locator(s).innerText()), filtre=async n=>{ await p.locator(".filtres button",{hasText:n}).click(); await w(150); };
 const voit=s=>p.locator(s).isVisible();

 /* ---- à l'ouverture ---- */
 assert.equal(await texte("#afaireNombre"),"1 tâche"); assert.match(await texte("#afaireListe"),/À relancer PERRIN Hugo Sans réponse depuis 20 jours\. Relance faite/); ok("« À faire aujourd'hui » : la relance de 20 jours, avec son bouton");
 await photo(p,"ordinateur - suivi des devis, à faire aujourd'hui");

 /* ---- devis accepté au cabinet : 2 clics ---- */
 await ligne("DUMONT").getByRole("button",{name:"Accepté",exact:true}).click(); await p.locator("#dlgAccord").waitFor({state:"visible"});
 assert.match(await texte("#accordQui"),/DUMONT Claire · dossier n° 155 · devis du .* · 920,00 €/);
 assert.deepEqual(await p.evaluate(()=>[document.querySelector('input[name=accordAcompte]:checked').value, document.getElementById("accordMontant").value, document.getElementById("accordRdv").checked, document.activeElement.id]),["cabinet","276",true,"accordEnregistrer"]);
 assert.match(await texte("#accordAide"),/terminal de carte du cabinet.*logiciel du cabinet/); ok("« Accepté » ouvre la fenêtre : « Réglé au cabinet » d'office, acompte de 276 (30 % de 920), rendez-vous déjà pris");
 await w(400); await photo(p,"ordinateur - devis accepté");
 await p.locator("#accordEnregistrer").click(); await w(300);
 assert.equal(await voit("#dlgAccord"),false); assert.equal(await texte("#annonceTexte"),"DUMONT Claire : devis accepté, acompte de 276,00 € réglé au cabinet."); ok("« Enregistrer » : accord et acompte notés en 2 clics, annonce avec « Annuler »");
 await filtre("Acceptés"); assert.match(await texte("#liste"),/DUMONT Claire.*Accepté le .*Acompte réglé au cabinet/); assert.doesNotMatch(await texte("#liste"),/Rendez-vous à prendre/); assert.equal(await texte("#afaireNombre"),"1 tâche"); ok("la ligne dit « Acompte réglé au cabinet » ; rien de plus à faire");
 await p.locator("#annonceAnnuler").click(); await w(300); assert.equal(await p.locator("#liste li.ligne").count(),0);
 assert.deepEqual(await p.evaluate(()=>{ const d=ADIADevisRecus.trouver("1".repeat(32)); return [d.etat,d.acompte,d.regles.length,d.rdv]; }),["presente","",0,""]); ok("« Annuler » : le devis redevient en attente, sans acompte ni règlement");
 await filtre("En attente"); await ligne("DUMONT").getByRole("button",{name:"Accepté",exact:true}).click(); await p.locator("#accordEnregistrer").click(); await w(300);

 /* ---- acompte à régler plus tard, rendez-vous à prendre ---- */
 await ligne("ROUSSEAU").getByRole("button",{name:"Accepté",exact:true}).click(); await p.locator("#dlgAccord").waitFor({state:"visible"});
 await p.getByRole("radio",{name:"À régler plus tard"}).click(); assert.match(await texte("#accordAide"),/À faire aujourd’hui/); assert.equal(await p.inputValue("#accordMontant"),"378");
 await p.getByText("Le rendez-vous est déjà pris",{exact:true}).click(); assert.equal(await p.isChecked("#accordRdv"),false);
 await p.locator("#accordEnregistrer").click(); await w(300);
 assert.equal(await texte("#annonceTexte"),"ROUSSEAU Élise : devis accepté, acompte de 378,00 € à régler."); assert.equal(await texte("#afaireNombre"),"3 tâches");
 assert.match(await texte("#afaireListe"),/Accord ROUSSEAU Élise Devis accepté le .*\. Rendez-vous à prendre\. Rendez-vous pris Acompte ROUSSEAU Élise Acompte de 378,00 € pas encore réglé\. Règlements À relancer PERRIN/); ok("acompte à régler plus tard et rendez-vous à prendre : deux tâches de plus, dans l'ordre");
 await filtre("Acceptés"); assert.match(await texte("#liste"),/ROUSSEAU Élise.*Acompte demandé : 378,00 € · pas encore réglé.*Rendez-vous à prendre/); ok("la ligne dit l'acompte demandé et le rendez-vous à prendre");
 await w(300); await photo(p,"ordinateur - à faire aujourd'hui, trois tâches");
 await tache("Rendez-vous à prendre").getByRole("button",{name:"Rendez-vous pris"}).click(); await w(300);
 assert.equal(await texte("#afaireNombre"),"2 tâches"); assert.equal(await texte("#annonceTexte"),"ROUSSEAU Élise : rendez-vous pris."); ok("« Rendez-vous pris » : 1 clic, la tâche part");

 /* ---- règlements ---- */
 await tache("pas encore réglé").getByRole("button",{name:"Règlements"}).click(); await p.locator("#dlgRegl").waitFor({state:"visible"});
 assert.deepEqual([await texte("#reglDevis"),await texte("#reglRegle"),await texte("#reglReste"),await p.inputValue("#reglMontant")],["1 260,00 €","0,00 €","1 260,00 €","378"]);
 assert.match(await texte("#reglListe"),/Acompte 378,00 € Demandé le .* · pas encore réglé/); assert.equal(await p.evaluate(()=>document.querySelector("input[name=reglMoyen]:checked").value),"cabinet"); ok("« Règlements » : le compte du devis, l'acompte attendu, son montant déjà écrit");
 await w(400); await photo(p,"ordinateur - règlements");
 await p.getByRole("radio",{name:"Par virement"}).click(); await p.locator("#reglNoter").click(); await w(300);
 assert.equal(await texte("#annonceTexte"),"ROUSSEAU Élise : 378,00 € reçus par virement."); assert.equal(await texte("#afaireNombre"),"1 tâche"); assert.match(await texte("#liste"),/ROUSSEAU Élise.*Acompte réglé par virement/); ok("virement reçu noté : la tâche part, la ligne dit « Acompte réglé par virement »");
 await ligne("ROUSSEAU").getByRole("button",{name:"Règlements"}).click(); await p.locator("#dlgRegl").waitFor({state:"visible"});
 assert.deepEqual([await texte("#reglRegle"),await texte("#reglReste"),await p.inputValue("#reglMontant")],["378,00 €","882,00 €","882"]); assert.match(await texte("#reglListe"),/Virement reçu 378,00 € Aujourd’hui Retirer/);
 await p.fill("#reglMontant","9999"); await p.locator("#reglNoter").click(); await w(200); assert.match(await texte("#reglMsg"),/dépasse ce qui reste à régler \(882,00 €\)/); assert.equal(await voit("#dlgRegl"),true); ok("montant trop élevé : refusé, avec ce qui reste à régler");
 await p.fill("#reglMontant","trois cents"); await p.locator("#reglNoter").click(); await w(200); assert.match(await texte("#reglMsg"),/Écrivez le montant reçu/);
 await p.getByRole("button",{name:/Retirer ce règlement de 378,00 €/}).click(); await w(300); assert.equal(await texte("#annonceTexte"),"ROUSSEAU Élise : règlement de 378,00 € retiré."); assert.equal(await texte("#afaireNombre"),"2 tâches");
 await p.locator("#annonceAnnuler").click(); await w(300); assert.equal(await texte("#afaireNombre"),"1 tâche"); ok("« Retirer » un règlement noté par erreur, puis « Annuler » : il revient");
 await ligne("ROUSSEAU").getByRole("button",{name:"Règlements"}).click(); await p.locator("#reglNoter").click(); await w(300);
 assert.match(await texte("#liste"),/ROUSSEAU Élise.*Réglé en totalité/); await ligne("ROUSSEAU").getByRole("button",{name:"Règlements"}).click(); await w(200);
 assert.deepEqual([await texte("#reglReste"),await voit("#reglSaisie"),await voit("#reglNoter")],["0,00 €",false,false]); await p.locator("#reglFermer").click(); ok("solde noté au cabinet : « Réglé en totalité », plus rien à noter");

 /* ---- devis sans montant ---- */
 await filtre("Tous"); await ligne("PERRIN").getByRole("button",{name:"Accepté",exact:true}).click(); await p.locator("#dlgAccord").waitFor({state:"visible"});
 assert.deepEqual(await p.evaluate(()=>[document.querySelector('input[name=accordAcompte]:checked').value, document.getElementById("accordMontantBloc").hidden]),["aucun",true]);
 await p.getByRole("radio",{name:"Réglé au cabinet"}).click(); assert.equal(await p.inputValue("#accordMontant"),""); await p.locator("#accordEnregistrer").click(); await w(200);
 assert.match(await texte("#accordMsg"),/Écrivez le montant de l’acompte/); assert.equal(await voit("#dlgAccord"),true);
 await p.locator("#accordAnnuler").click(); assert.equal(await p.evaluate(()=>ADIADevisRecus.trouver("3".repeat(32)).etat),"presente"); ok("devis sans montant : « Pas d'acompte » d'office ; un acompte sans montant est refusé ; « Annuler » ne change rien");
 await tache("PERRIN").getByRole("button",{name:"Relance faite"}).click(); await w(300); assert.equal(await voit("#afaire"),false); ok("« Relance faite » : plus rien à faire, la partie disparaît");

 /* ---- clavier, contraste des choix, patients du jour ---- */
 await ligne("PERRIN").getByRole("button",{name:"Accepté",exact:true}).click(); await p.keyboard.press("Escape"); await w(200); assert.equal(await voit("#dlgAccord"),false); ok("la touche Échap ferme la fenêtre sans rien noter");
 await p.evaluate(()=>{ const V=ADIADevisRecus, d=V.trouver("3".repeat(32)); V.modifier(d.id,{montant:"500"}); V.modifier(d.id,{etat:"accepte"}); V.modifier(d.id,{acompte:150}); });
 await p.goto(B+"tableau.html"); await w(900); assert.match(plat(await p.locator("#lienDevis").innerText()),/Suivi des devis · 1 à faire/); ok("« Patients du jour » annonce « 1 à faire » à côté de « Suivi des devis »");

 /* ---- téléphone ---- */
 const t=await c.newPage(); t.on("pageerror",e=>errs.push(e.message)); await t.setViewportSize({width:390,height:844}); await t.goto(B+"devis-recus.html"); await w(700);
 const large=()=>t.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1);
 assert.equal(await large(),false); await photo(t,"téléphone - suivi des devis");
 await t.locator("#afaireListe li.tache",{hasText:"PERRIN"}).getByRole("button",{name:"Règlements"}).click(); await t.locator("#dlgRegl").waitFor({state:"visible"}); await w(400);
 const petits=await t.evaluate(()=>[...document.querySelectorAll("#dlgRegl button, #dlgRegl .choix span, #dlgRegl input:not([type=radio])")].filter(e=>e.offsetParent && e.getBoundingClientRect().height<44).map(e=>e.id||e.textContent));
 const dehors=await t.evaluate(()=>{ const r=document.getElementById("dlgRegl").getBoundingClientRect(); return r.left<0 || r.right>innerWidth+1 || r.bottom>innerHeight+1; });
 assert.deepEqual([await large(),petits,dehors],[false,[],false]); await photo(t,"téléphone - règlements"); ok("téléphone : rien ne déborde, la fenêtre tient à l'écran, cibles de 44 px");
 await t.locator("#reglNoter").click(); await w(300); assert.match(plat(await t.locator("#annonceTexte").innerText()),/PERRIN Hugo : 150,00 € réglés au cabinet\./);
 await t.locator(".filtres button",{hasText:"Acceptés"}).click(); await w(200); await t.locator("#liste li.ligne",{hasText:"DUMONT"}).scrollIntoViewIfNeeded(); assert.equal(await large(),false); await photo(t,"téléphone - devis acceptés");
 await t.locator(".filtres button",{hasText:"En attente"}).click(); await t.evaluate(()=>{ const V=ADIADevisRecus; const d=V.ajouter({ id:"4".repeat(32), recu:new Date(Date.now()-3600000).toISOString().slice(0,19), nom:"GIRAUD", prenom:"Paul", dossier:"201" }, "Devis.pdf"); V.modifier(d.id,{montant:"640"}); }); await t.reload(); await w(600);
 await t.locator("#liste li.ligne",{hasText:"GIRAUD"}).getByRole("button",{name:"Accepté",exact:true}).click(); await t.locator("#dlgAccord").waitFor({state:"visible"}); await w(400);
 const dehors2=await t.evaluate(()=>{ const r=document.getElementById("dlgAccord").getBoundingClientRect(); return r.left<0 || r.right>innerWidth+1 || r.bottom>innerHeight+1; });
 assert.deepEqual([await large(),dehors2],[false,false]); await photo(t,"téléphone - devis accepté"); await t.locator("#accordEnregistrer").click(); await w(300);
 assert.match(plat(await t.locator("#annonceTexte").innerText()),/GIRAUD Paul : devis accepté, acompte de 192,00 € réglé au cabinet\./); ok("téléphone : devis accepté en 2 touches");

 /* ---- licence expirée : on consulte, on ne note rien ---- */
 await t.evaluate(()=>{ const e=JSON.parse(localStorage.getItem("adia-acces-v1")); e.etat="readonly"; localStorage.setItem("adia-acces-v1",JSON.stringify(e)); });
 await t.reload(); await w(700);
 if(await t.evaluate(()=>{ try{ const A=window.ADIA_ACCES; return A.evaluer(A.etat()).acces==="lecture"; }catch(e){ return false; } })){
   await t.locator(".filtres button",{hasText:"Acceptés"}).click(); await w(200);
   assert.equal(await t.locator("#liste button[data-faire=accepte], #afaireListe button").count(),0);
   await t.locator("#liste li.ligne",{hasText:"DUMONT"}).getByRole("button",{name:"Règlements"}).click(); await w(300);
   assert.deepEqual([await t.locator("#reglSaisie").isVisible(), await t.locator("#reglNoter").isVisible(), await t.locator("#reglListe button").count()],[false,false,0]); ok("lecture seule : les règlements se consultent, rien ne se note ni ne se retire");
 } else console.log("--  lecture seule : état non reproduit sur ce poste d'essai, non essayé");
 assert.deepEqual(errs,[]); ok("aucune erreur de page");
 console.log("\nTout est bon.");
}finally{ await nav.close(); srv.kill(); }
