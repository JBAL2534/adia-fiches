/* Essai à deux fenêtres dans un vrai navigateur, avec les vrais boutons : une fenêtre restée sur un patient n'écrit plus
   quand un autre est ouvert ailleurs ; nom, dossier et coches du menu. Patients fictifs.
   Préparer : npm install --no-save playwright.  Lancer : node essais/essai-deux-fenetres-navigateur.mjs */
import { spawn } from "node:child_process"; import path from "node:path"; import assert from "node:assert/strict"; import { chromium } from "playwright";
const port=8391, B="http://localhost:"+port+"/", srv=spawn("python3",["-m","http.server",String(port),"--bind","127.0.0.1"],{cwd:path.resolve(import.meta.dirname,".."),stdio:"ignore"});
const w=ms=>new Promise(r=>setTimeout(r,ms)); await w(900);
const nav=await chromium.launch({executablePath:"/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",headless:true}); const ok=t=>console.log("OK  "+t);
try{
 const c=await nav.newContext({serviceWorkers:"block",viewport:{width:1280,height:800}}), errs=[]; const suivre=p=>p.on("pageerror",e=>errs.push(p.url()+" "+e.message));
 const a=await c.newPage(); suivre(a); await a.goto(B+"essais/poste-d-essai.html"); await a.click("#ouvrir"); await w(400); await a.goto(B+"tableau.html"); await w(800);
 const ids=await a.evaluate(()=>[["ESSAI-UN","Camille","91001"],["ESSAI-DEUX","Louis","91002"]].map(x=>ADIAPatients.ajouter({nom:x[0],prenom:x[1],dossier:x[2],heure:"09:00"}).id));
 await a.reload(); await w(800);
 const choisir=async(p,n)=>{ await p.locator(".patient",{hasText:n}).click(); await p.locator("[data-doc=fiche]").click(); await w(2200); };
 await choisir(a,"ESSAI-UN"); await a.fill("#description","TEXTE UN"); await w(2000);
 assert.match(await a.innerText("#adiaNav .qui"),/ESSAI-UN Camille[\s\S]*91001/); assert.ok(await a.locator("#adiaNav a.fait[data-id=fiche]").count()); ok("nom, dossier et coche dans le menu");
 const d=await c.newPage(); suivre(d); await d.goto(B+"devis-recus.html"); await w(500);
 const b=await c.newPage(); suivre(b); await b.goto(B+"tableau.html"); await w(800); await choisir(b,"ESSAI-DEUX"); 
 assert.equal(await b.locator("#adiaNav a.fait").count(),0); ok("fiche seulement ouverte : pas de coche");
 await a.waitForSelector("#adiaAutrePatient"); assert.match(await a.innerText("#adiaAutrePatient"),/ouvert ailleurs/);
 await a.evaluate(()=>{const e=document.getElementById("description"); e.value="TARDIF"; e.dispatchEvent(new Event("input",{bubbles:true}));}); await w(500);
 assert.ok(!(await b.evaluate(()=>JSON.stringify({...localStorage}))).includes("TARDIF")); ok("fenêtre arrêtée : rien d'écrit chez l'autre");
 assert.equal(await d.locator("#adiaAutrePatient").count(),0); assert.equal(await d.evaluate(()=>{localStorage.setItem("essai-x","1");return localStorage.getItem("essai-x")}),"1"); ok("Suivi des devis : jamais bloqué");
 await b.fill("#description","TEXTE DEUX"); await w(2000);
 await a.getByRole("button",{name:/Retrouver/}).click(); await w(1200); await a.locator("[data-doc=fiche]").click(); await w(2200); assert.equal(await a.inputValue("#description"),"TEXTE UN"); ok("Retrouver : le texte du premier est là");
 await b.waitForSelector("#adiaAutrePatient"); await b.getByRole("button",{name:/Continuer avec/}).click(); await w(2200); assert.equal(await b.inputValue("#description"),"TEXTE UN"); assert.equal(await a.locator("#adiaAutrePatient").count(),0); ok("Continuer : même patient dans les deux fenêtres, pas d'arrêt");
 await a.goto(B+"plan-omnipratique.html"); await w(2500); a.on("dialog",x=>x.accept()); await a.locator("button",{hasText:"Nouveau patient"}).first().click(); await w(1500);
 await w(1500);
 await a.goto(B+"tableau.html"); await w(800);
 const f=await a.evaluate(ids=>ids.map(i=>{ADIAPatients.ouvrir(i);return JSON.parse(localStorage.getItem("omni-fiche-v1")).description}),ids); assert.deepEqual(f,["TEXTE UN","TEXTE DEUX"]); ok("après « Nouveau patient » : chacun a son texte");
 const docs=await a.evaluate(()=>["omni","implanto"].flatMap(e=>ADIAPatients.EXERCICES[e].docs.concat(ADIAPatients.EXERCICES[e].enPlus||[]).map(x=>x.page)));
 const U=[...new Set(docs)]; let m;
 await Promise.all([390,1280].map(async l=>{ const q=await c.newPage(); m=q; suivre(q); await q.setViewportSize({width:l,height:800}); for(const u of U){ await q.goto(B+u); await w(1300); const r=await q.evaluate(()=>[!!document.getElementById("adiaNav"),document.documentElement.scrollWidth>innerWidth+1]); assert.deepEqual(r,[true,false],u+" "+l); } })); ok(U.length+" adresses de documents, téléphone et ordinateur");
 await m.goto(B+"devis-omnipratique.html"); await w(1200); await m.emulateMedia({media:"print"}); assert.equal(await m.locator("#adiaNav").isVisible(),false); ok("barre absente à l'impression");
 assert.deepEqual(errs,[]); ok("aucune erreur de page");
}finally{ await nav.close(); srv.kill(); }
