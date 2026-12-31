/* Essai de la liste des correspondants dans un vrai navigateur : un fichier chargé par « Mes réglages » arrive dans
   la fiche d'intervention ET dans les deux plans, même si un plan existait déjà. Noms fictifs.
   Préparer : npm install --no-save playwright.  Lancer : node essais/essai-correspondants-navigateur.mjs */
import { spawn } from "node:child_process"; import path from "node:path"; import assert from "node:assert/strict"; import { chromium } from "playwright";
const port=8392, B="http://localhost:"+port+"/", srv=spawn("python3",["-m","http.server",String(port),"--bind","127.0.0.1"],{cwd:path.resolve(import.meta.dirname,".."),stdio:"ignore"});
const w=ms=>new Promise(r=>setTimeout(r,ms)), ok=t=>console.log("OK  "+t); await w(900);
const nav=await chromium.launch({executablePath:process.env.ADIA_CHROME||"/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",headless:true});
try{
  const c=await nav.newContext({serviceWorkers:"block",viewport:{width:1280,height:800}}), p=await c.newPage(), errs=[]; p.on("pageerror",e=>errs.push(e.message)); p.on("dialog",d=>d.accept());
  await p.goto(B+"essais/poste-d-essai.html"); await p.click("#ouvrir"); await w(300);
  const LISTE=["FICTIF Alice","FICTIF Bruno","D'ESSAI Chloé"];
  await p.evaluate(()=>{ const plan=(c,n)=>JSON.stringify({teeth:{"11":"CCC"},alerts:{},bprf:"",sessions:[{duree:"",actes:"x"}],correspondents:c,p:{nom:n,dossier:"91001",correspondant:c[0]||"",date:"",allergies:"",atcd:"",complements:""}});
    localStorage.setItem("omni_plan_current",plan([],"ESSAI Un")); localStorage.setItem("bitton_fiche_current",plan(["ANCIEN Paul","ANCIEN Luc"],"ESSAI Deux")); });
  await p.goto(B+"index.html#reglages"); await w(900);
  await p.setInputFiles("input[type=file][accept*=json]",{name:"r.json",mimeType:"application/json",buffer:Buffer.from(JSON.stringify({format:"adia-fiches-reglages",version:1,cles:{"fiche-correspondants-v1":JSON.stringify(LISTE),"bitton_correspondents":JSON.stringify(LISTE)}}))}); await w(1500);
  const choix=async()=>p.evaluate(()=>[...[...document.querySelectorAll("select")].find(s=>/Choisir/.test(s.textContent)).options].slice(1).map(o=>o.textContent));
  const plan=async u=>{ await p.goto(B+u); await w(2500); return choix(); };
  assert.deepEqual(await plan("plan-omnipratique.html"),LISTE); ok("plan qui avait une liste vide : les noms chargés y sont");
  assert.deepEqual(await plan("plan-de-traitement.html"),[...LISTE,"ANCIEN Paul"]);
  assert.equal(await p.evaluate(()=>[...document.querySelectorAll("select")].find(s=>/Choisir/.test(s.textContent)).value),"ANCIEN Paul"); ok("plan d'implantologie : nouvelle liste, et le correspondant déjà choisi reste choisi");
  assert.ok(await p.evaluate(()=>/CCC/.test(localStorage.getItem("bitton_fiche_current"))&&/CCC/.test(localStorage.getItem("omni_plan_current")))); ok("le reste du plan n'a pas bougé");
  await p.goto(B+"fiche-omnipratique.html"); await w(1500); assert.deepEqual(await choix(),LISTE); ok("fiche d'intervention : même liste");
  await plan("plan-omnipratique.html"); const champ=p.locator('input[placeholder*="ajouter un correspondant"]'); await champ.fill("FICTIF Zoé"); await champ.press("Enter"); await w(500);
  assert.ok((await plan("plan-omnipratique.html")).includes("FICTIF Zoé")); ok("nom ajouté dans le plan : gardé après réouverture");
  await p.evaluate(()=>{const s=[...document.querySelectorAll("select")].find(s=>/Choisir/.test(s.textContent)); s.value="FICTIF Zoé"; s.dispatchEvent(new Event("change",{bubbles:true}));}); await w(400);
  await p.locator('button[title^="Supprimer le correspond"]').click(); await w(500);
  assert.deepEqual(await plan("plan-omnipratique.html"),LISTE); ok("nom retiré dans le plan : il ne revient pas");
  await p.goto(B+"tableau.html"); await w(800); await p.evaluate(()=>{ const i=ADIAPatients.ajouter({nom:"ESSAI-TROIS",prenom:"Anne",dossier:"91003"}).id; ADIAPatients.ouvrir(i); });
  assert.deepEqual(await plan("plan-omnipratique.html"),LISTE); ok("nouveau patient : la liste est là");
  assert.deepEqual(errs,[]); ok("aucune erreur de page");
}finally{ await nav.close(); srv.kill(); }
