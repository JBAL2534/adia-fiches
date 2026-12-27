/* Essai « un patient ne passe jamais chez l'autre » : le moteur de la liste (patients.js) et la garde des fenêtres (acces.js).
   Patients fictifs, mémoire simulée. Lancer : node essais/essai-melange.mjs */
import vm from "node:vm"; import fs from "node:fs"; import assert from "node:assert/strict";
const src=n=>fs.readFileSync(new URL("../"+n, import.meta.url),"utf8"), ok=t=>console.log("OK  "+t);
class Storage{ constructor(m){ Object.defineProperty(this,"m",{value:m}); } getItem(k){ return this.m.has(k)?this.m.get(k):null; } setItem(k,v){ this.m.set(k,String(v)); } removeItem(k){ this.m.delete(k); } }
const proto=Object.getOwnPropertyDescriptors(Storage.prototype);
const garde=src("acces.js").split("/* ---------- Une fenêtre = un patient")[1].replace(/^[\s\S]*?\*\//,"");
/* une fenêtre : sa propre page, la mémoire commune du poste */
function fenetre(m, page){
  class St extends Storage{} ; ["getItem","setItem","removeItem"].forEach(k=>Object.defineProperty(St.prototype,k,proto[k]));
  const w={ Storage:St, localStorage:new St(m), sessionStorage:new St(new Map()), location:{ pathname:"/"+page, search:"" }, document:{ addEventListener(){}, body:null }, addEventListener(){}, setTimeout(){}, setInterval(){}, console };
  w.window=w; vm.createContext(w); vm.runInContext(garde, w); return w; }
function tableau(m){ const w=fenetre(m,"tableau.html"); w.setTimeout=setTimeout; vm.runInContext(src("patients.js"), w); return w.ADIAPatients; }
const fiche=(w,o)=>w.localStorage.setItem("omni-fiche-v1",JSON.stringify(o)), lit=(m,k)=>JSON.parse(m.get(k)||"{}");
const deux=()=>{ const m=new Map(), P=tableau(m); return { m, P, a:P.ajouter({nom:"ESSAI-A",prenom:"Un",dossier:"91001"}).id, b:P.ajouter({nom:"ESSAI-B",prenom:"Deux",dossier:"91002"}).id }; };

{ const {m,P,a,b}=deux();
  P.ouvrir(b); fiche(fenetre(m,"fiche-omnipratique.html"),{nom:"ESSAI-B",prenom:"Deux",dossier:"91002",description:"texte B"});
  P.ouvrir(a); const W=fenetre(m,"fiche-omnipratique.html"), L=fenetre(m,"plan-omnipratique.html"); fiche(W,{nom:"ESSAI-A",prenom:"Un",dossier:"91001",description:"texte A"});
  P.ouvrir(b); fiche(W,{nom:"ESSAI-A",dossier:"91001",description:"texte A tardif"}); L.localStorage.setItem("omni_plan_current",'{"p":{"nom":"ESSAI-A Un"}}'); W.localStorage.removeItem("omni-fiche-v1");
  assert.equal(lit(m,"omni-fiche-v1").description,"texte B"); assert.equal(lit(m,"omni_plan_current").p.nom,"ESSAI-B Deux");
  assert.equal(W.localStorage.getItem("adia-srv-omni-proprietaire"),null); ok("fenêtre restée sur A : plus rien ne s'écrit chez B, ni dans docpatient");
  P.ouvrir(a); assert.equal(lit(m,"omni-fiche-v1").description,"texte A"); P.ouvrir(b); assert.equal(lit(m,"omni-fiche-v1").description,"texte B"); ok("chacun retrouve son texte"); }

{ const {m,P,a}=deux(); P.ouvrir(a); const W=fenetre(m,"fiche-omnipratique.html"), L=fenetre(m,"plan-omnipratique.html"); P.ouvrir(a);
  fiche(W,{nom:"ESSAI-A",dossier:"91001",description:"x"}); assert.equal(lit(m,"omni-fiche-v1").description,"x"); L.localStorage.setItem("omni_plan_current",'{"p":{"nom":"ESSAI-A Un","dossier":"91001"},"teeth":{"11":"CCC"}}');
  assert.ok(m.get("omni_plan_current").includes("CCC")); ok("même patient dans deux fenêtres : on écrit normalement"); }

{ const {m,P,a}=deux(); P.ouvrir(a); const W=fenetre(m,"fiche-omnipratique.html"), L=fenetre(m,"plan-omnipratique.html");
  L.localStorage.setItem("adia-srv-omniplan-proprietaire","95555"); L.localStorage.setItem("omni_plan_current",'{"p":{"nom":"AUTRE","dossier":"95555"}}'); fiche(W,{nom:"ESSAI-A",description:"tardif"});
  assert.notEqual(lit(m,"omni-fiche-v1").description,"tardif"); assert.ok(m.get("omni_plan_current").includes("AUTRE")); ok("dossier changé dans le plan : la fiche ouverte ailleurs s'arrête, le plan continue"); }

{ const {m,P,a}=deux(), av=()=>P.avancement(P.liste().find(p=>p.id===a)).find(d=>d.id==="fiche"); P.ouvrir(a); const W=fenetre(m,"fiche-omnipratique.html");
  W.localStorage.setItem("adia-omni-handoff-v1",'{"nom":"ESSAI-A","prenom":"Un","dossier":"91001","date":"","description":"","actes":[],"implants":[],"materiel":[],"prf":[]}');
  assert.equal(av().fait,false); assert.equal(av().entame,true); assert.equal(P.commence(a),true); ok("fiche seulement ouverte : pas cochée, mais protégée");
  W.localStorage.setItem("omni-fiche-actes-v1",'[{"acte":"Composite"}]'); assert.equal(av().fait,true); ok("un acte saisi : cochée"); }

/* une seule fenêtre : le n° de dossier est changé dans le plan, la fiche du patient précédent est encore en place */
{ const {m,P,a,b}=deux(); P.ouvrir(b); fiche(fenetre(m,"fiche-omnipratique.html"),{nom:"ESSAI-B",prenom:"Deux",dossier:"91002",description:"texte B"});
  P.ouvrir(a); fiche(fenetre(m,"fiche-omnipratique.html"),{nom:"ESSAI-A",prenom:"Un",dossier:"91001",description:"texte A"});
  const L=fenetre(m,"plan-omnipratique.html"); L.localStorage.setItem("omni_plan_current",'{"p":{"nom":"ESSAI-B Deux","dossier":"91002"}}'); L.localStorage.setItem("adia-srv-omniplan-proprietaire","91002");
  P.ranger(); P.ouvrir(b); P.ouvrir(a);
  P.ouvrir(b); assert.equal(lit(m,"omni-fiche-v1").description,"texte B"); P.ouvrir(a); assert.equal(lit(m,"omni-fiche-v1").description,"texte A"); ok("dossier changé dans le plan : chacun garde sa fiche"); }

/* même chose, le n° changé dans la fiche ; puis une fiche d'un patient absent de la liste */
{ const {m,P,a,b}=deux(); P.ouvrir(a); const W=fenetre(m,"fiche-omnipratique.html"); m.set("omni_plan_current",'{"p":{"nom":"ESSAI-A Un","dossier":"91001"},"teeth":{"11":"CCC"}}');
  fiche(W,{nom:"ESSAI-B",prenom:"Deux",dossier:"91002",description:"texte B"}); P.ranger(); P.ouvrir(b); assert.equal(lit(m,"omni-fiche-v1").description,"texte B"); assert.ok(!m.get("omni_plan_current").includes("CCC"));
  P.ouvrir(a); assert.equal(lit(m,"omni-fiche-v1").description,undefined); assert.ok(m.get("omni_plan_current").includes("CCC")); ok("dossier changé dans la fiche : chacun garde la sienne");
  fiche(fenetre(m,"fiche-omnipratique.html"),{nom:"INCONNU",prenom:"Test",dossier:"97777",description:"texte I"}); P.ranger(); const i=P.liste().find(p=>p.dossier==="97777"); assert.ok(i); P.ouvrir(i.id); assert.equal(lit(m,"omni-fiche-v1").description,"texte I"); assert.equal(P.liste().length,3); ok("fiche d'un patient absent de la liste : il y entre, rien n'est perdu"); }

/* « Nouveau patient » dans le plan : le travail du patient précédent a été suivi pendant la saisie */
{ const {m,P,a}=deux(); P.ouvrir(a); fiche(fenetre(m,"fiche-omnipratique.html"),{nom:"ESSAI-A",prenom:"Un",dossier:"91001",description:"texte A"}); P.garder("omni");
  m.set("omni_plan_current",'{"p":{"nom":"","dossier":""}}'); m.delete("omni-fiche-v1"); P.garder("omni"); P.ranger(); P.ouvrir(a); assert.equal(lit(m,"omni-fiche-v1").description,"texte A"); ok("« Nouveau patient » : la fiche du précédent est gardée"); }
{ const {m,P,a}=deux(); P.ouvrir(a); m.set("omni_plan_current",'{"p":{"nom":"DUR","dossier":""}}'); P.garder("omni"); assert.equal(P.liste().length,2); ok("nom en cours de frappe : aucun patient créé"); }
