/* Essai de la copie .html du plan rangée dans le dossier du patient, dans un vrai navigateur.
   Un plan fictif contient des textes qui ressemblent à du code de page (« </script> », « <!-- », une image piégée).
   On clique le VRAI bouton « Classer dans le dossier », on capte la copie envoyée au faux Connecteur, puis on
   la rouvre : aucun de ces textes ne doit s'exécuter, et le plan doit revenir à l'identique.
   Les deux plans sont essayés : omnipratique et implantologie. Patient fictif (DURAND Élise, dossier 901).

   Préparer (une fois, sans rien inscrire dans le dépôt) :   npm install --no-save playwright
   Lancer :                                                  node essais/essai-copie-html-navigateur.mjs
   Garder les copies captées (facultatif) :                  ADIA_COPIES=/chemin/du/dossier node essais/essai-copie-html-navigateur.mjs
   Navigateur : Google Chrome du poste ; autre chemin : ADIA_CHROME=… */
import { spawn } from "node:child_process"; import net from "node:net"; import fs from "node:fs"; import path from "node:path";
import assert from "node:assert/strict"; import { fileURLToPath } from "node:url";
import { chromium } from "playwright";

const RACINE=path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const CHROME=process.env.ADIA_CHROME || "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const ok=t=>console.log("OK  "+t);
const pause=ms=>new Promise(r=>setTimeout(r, ms));

const port=await new Promise(res=>{ const s=net.createServer(); s.listen(0,"127.0.0.1",()=>{ const p=s.address().port; s.close(()=>res(p)); }); });
const serveur=spawn("python3",["-m","http.server",String(port),"--bind","127.0.0.1"],{ cwd:RACINE, stdio:"ignore" });
const B="http://localhost:"+port+"/";
for(let i=0;i<50;i++){ try{ if((await fetch(B+"sw.js")).ok) break; }catch(e){} await pause(100); }

/* Des textes qu'un praticien n'écrirait pas, mais qu'un fichier déposé dans le dossier pourrait contenir. */
const PIEGES={
  seance:'36 CCC </script><script>window.__adiaEssaiInjecte=1</script>',
  dent:'CCC <!-- <script>',
  observations:'Poche < 5 mm. <img data-essai src="x" onerror="window.__adiaEssaiInjecte=2"> </SCRIPT >'
};
const plan=(dent, seance, observations)=>({ teeth:{ "36":dent, "37":"compo" }, alerts:{}, bprf:"", sessions:[{ duree:"60", actes:seance },{ duree:"30", actes:"36 pose CCC }; });" }], activeTooth:null,
  p:{ nom:"DURAND Élise", dossier:"901", correspondant:"", date:"24/12/2026", allergies:"", atcd:"", complements:observations } });
/* Deux plans : dans le premier, un texte ferme le bloc de données et ouvre un programme ; dans le second,
   un « <!-- <script> » avale la suite de la page (la copie se rouvrirait vide). */
const PLANS=[
  { nom:"texte qui ferme le bloc de données", plan:plan("CCC", PIEGES.seance, PIEGES.observations) },
  { nom:"texte qui ouvre un commentaire", plan:plan(PIEGES.dent, PIEGES.seance, "Poche < 5 mm.") }
];
const PAGES=[
  { nom:"plan omnipratique", fichier:"plan-omnipratique.html", cle:"omni_plan_current", proprietaire:"adia-srv-omniplan-proprietaire" },
  { nom:"plan implantologie", fichier:"plan-de-traitement.html", cle:"bitton_fiche_current", proprietaire:"adia-srv-plan-proprietaire" }
];

const nav=await chromium.launch({ executablePath:CHROME, headless:true });
let echecs=0;
try{
  for(const P of PAGES) for(const C of PLANS){
    const PLAN=C.plan, ici="["+P.nom+", "+C.nom+"] ";
    try{
      const ctx=await nav.newContext({ viewport:{ width:1280, height:900 }, locale:"fr-FR" });
      const page=await ctx.newPage();
      await page.addInitScript(()=>{ navigator.storage.getDirectory().then(r=>r.getDirectoryHandle("docpatient",{create:true})).then(h=>{ window.__adiaTestRoot=h; }); });
      await page.goto(B+"essais/poste-d-essai.html");
      await page.click("#ouvrir");
      await page.evaluate(({plan, cle, proprietaire})=>{ localStorage.setItem(cle, JSON.stringify(plan)); localStorage.setItem(proprietaire, plan.p.dossier); }, { plan:PLAN, cle:P.cle, proprietaire:P.proprietaire });
      const classes=[];
      await page.route(/^http:\/\/(127\.0\.0\.1|localhost):8765\//, async route=>{
        const q=route.request(), cors={ "access-control-allow-origin":"*", "access-control-allow-headers":"*", "access-control-allow-methods":"*", "access-control-allow-private-network":"true" };
        if(q.method()==="OPTIONS") return route.fulfill({ status:204, headers:cors });
        classes.push({ nom:new URL(q.url()).searchParams.get("filename"), corps:q.postData()||"" });
        return route.fulfill({ status:200, headers:cors, contentType:"application/json", body:'{"ok":true}' });
      });
      await page.goto(B+P.fichier);
      await page.waitForSelector('input[placeholder="Nom Prénom"]');
      await page.waitForSelector("#adia-classer-btn");
      await page.click("#adia-classer-btn");                              // le VRAI bouton « Classer dans le dossier »
      for(let i=0;i<80 && classes.length<2;i++) await pause(100);
      const copie=classes.find(c=>/\.html$/.test(c.nom||""));
      assert(copie && copie.corps.length>10000, ici+"copie .html classée attendue : "+JSON.stringify(classes.map(c=>c.nom)));
      const word=classes.find(c=>/\.doc$/.test(c.nom||""));
      assert(word && /36 pose CCC \}; \}\);/.test(word.corps), ici+"le Word doit partir aussi, avec le texte des séances (même s'il contient « }; »)");
      ok(ici+"« Classer dans le dossier » : la copie .html et le Word partent vers le dossier 901");

      if(process.env.ADIA_COPIES){ fs.mkdirSync(process.env.ADIA_COPIES,{recursive:true}); fs.writeFileSync(path.join(process.env.ADIA_COPIES, PLANS.indexOf(C)+"-"+P.fichier), copie.corps); }
      /* On rouvre la copie telle qu'elle est rangée dans le dossier. */
      /* Une fenêtre neuve, sans le cache de l'application : c'est bien la copie captée qui s'ouvre, pas une page du cache. */
      const ctxLecteur=await nav.newContext({ viewport:{ width:1280, height:900 }, locale:"fr-FR", serviceWorkers:"block" });
      const lecteur=await ctxLecteur.newPage(), executions=[];
      /* Un texte du plan qui s'exécuterait écrit dans « __adiaEssaiInjecte » : on le voit ici, même si la page se redessine ensuite. */
      lecteur.on("console", m=>{ const t=m.text(); if(/^ADIA-ESSAI-INJECTE /.test(t)) executions.push(t.slice(19)); });
      await lecteur.addInitScript(()=>{ try{ Object.defineProperty(window,"__adiaEssaiInjecte",{ configurable:true, get(){ return undefined; }, set(v){ console.log("ADIA-ESSAI-INJECTE "+v); } }); }catch(e){} });
      await lecteur.route(B+"essais/__copie-classee.html", route=>route.fulfill({ status:200, contentType:"text/html; charset=utf-8", body:copie.corps }));
      await lecteur.goto(B+"essais/__copie-classee.html", { waitUntil:"domcontentloaded" });
      await pause(1500);
      const vu=await lecteur.evaluate(()=>({ donnees:window.__FICHE_DATA__||null, copie:!!document.getElementById("adia-copie"),
        images:document.querySelectorAll("img[data-essai]").length, scripts:[...document.scripts].filter(s=>/__adiaEssaiInjecte/.test(s.textContent) && !s.hasAttribute("data-fiche-data")).length }));
      assert(vu.copie, ici+"la page rouverte doit être la copie classée (bandeau « Copie du plan »)");
      assert.deepEqual(executions, [], ici+"un texte du plan s'est exécuté à l'ouverture de la copie");
      assert.equal(vu.images, 0, ici+"un texte du plan est devenu une image dans la copie");
      assert.equal(vu.scripts, 0, ici+"un texte du plan est devenu un programme dans la copie");
      ok(ici+"copie rouverte : aucun texte du plan ne s'exécute ni ne devient un élément de la page");
      assert(vu.donnees, ici+"la copie doit porter le plan");
      assert.deepEqual(vu.donnees.teeth, PLAN.teeth); assert.deepEqual(vu.donnees.sessions, PLAN.sessions); assert.equal(vu.donnees.p.complements, PLAN.p.complements);
      ok(ici+"copie rouverte : le plan revient à l'identique, signes « < » compris");
      await ctxLecteur.close(); await ctx.close();
    }catch(e){ echecs++; console.log("ÉCHEC  "+(e.message||e).split("\n")[0]); }
  }
} finally { await nav.close(); serveur.kill(); }
if(echecs){ console.log("\n"+echecs+" cas en échec."); process.exit(1); }
console.log("\nTout est bon.");
