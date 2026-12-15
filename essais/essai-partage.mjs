/* Essai de la liste partagée : plusieurs postes simulés autour d'un même dossier en mémoire.
   Patients fictifs. Lancer : node essais/essai-partage.mjs */
import vm from "node:vm"; import fs from "node:fs"; import assert from "node:assert/strict";
const src=n=>fs.readFileSync(new URL("../"+n, import.meta.url),"utf8");
let heure=Date.now(); const avance=ms=>{ heure+=ms; };
class D extends Date{ constructor(...a){ a.length?super(...a):super(heure); } static now(){ return heure; } }
const absent=()=>Object.assign(new Error("absent"),{name:"NotFoundError"});
function dossier(name){ const m=new Map(); return { kind:"directory", name, m,
  queryPermission:async()=>"granted", requestPermission:async()=>"granted",
  async getDirectoryHandle(n,o){ if(!m.has(n)){ if(!o?.create) throw absent(); m.set(n,dossier(n)); } return m.get(n); },
  async getFileHandle(n,o){ if(!m.has(n)){ if(!o?.create) throw absent(); m.set(n,{kind:"file",t:"",lm:0}); } const f=m.get(n);
    return { kind:"file", getFile:async()=>({lastModified:f.lm,size:f.t.length,text:async()=>f.t}), createWritable:async()=>{ let b=""; return { write:async x=>{b+=x;}, close:async()=>{ f.t=b; f.lm=++heure; } }; } }; },
  async removeEntry(n){ if(!m.delete(n)) throw absent(); },
  async *entries(){ for(const n of [...m.keys()]) yield [n, m.get(n).kind==="file" ? await this.getFileHandle(n) : m.get(n)]; } }; }
const stock=()=>{ const o={}; return { getItem:k=>k in o?o[k]:null, setItem:(k,v)=>{o[k]=String(v);}, removeItem:k=>{delete o[k];}, o }; };
function poste(racine, prats){
  const ls=stock(), ss=stock(), req=r=>{ const q={result:r}; queueMicrotask(()=>q.onsuccess?.()); return q; };
  const w={ localStorage:ls, sessionStorage:ss, Date:D, JSON, Math, Promise, console, navigator:{}, setTimeout, queueMicrotask,
    showDirectoryPicker:async()=>racine, indexedDB:{ open:()=>req({ transaction:()=>({ objectStore:()=>({ get:()=>req(racine), put:()=>req() }) }) }) } };
  w.window=w; w.ADIAPraticiens={ liste:()=>prats||[] }; vm.createContext(w);
  vm.runInContext(src("patients.js"),w); vm.runInContext(src("partage.js"),w);
  return { w, ls, ss, P:w.ADIAPatients, S:w.ADIAPartage, noms:()=>w.ADIAPatients.liste().map(p=>p.nom+" "+p.heure).join(", ") };
}
const tour=async(...p)=>{ for(let i=0;i<3;i++) for(const x of p){ avance(1000); const r=await x.S.synchroniser(); assert.equal(r.etat,"oui",r.erreur?.stack); } };
const trouve=(x,nom)=>x.P.liste().find(p=>p.nom===nom);
const ok=t=>console.log("OK  "+t);

const R=dossier("docpatient"), A=poste(R,[{id:"a1",nom:"Dr Élie NOM"},{id:"a2",nom:"Dr B"}]), B=poste(R,[{id:"b9",nom:"Dr ELIE NOM"},{id:"b2",nom:"Dr B"}]);
A.P.ajouter({nom:"DURAND",prenom:"Élise",heure:"09:00",motif:"Contrôle",exercice:"omni",praticien:"a1"});
await A.S.activer(); await B.S.activer(); await tour(A,B);
assert.equal(B.noms(),"DURAND 09:00"); assert.equal(trouve(B,"DURAND").praticien,"b9"); ok("l'agenda entré sur A apparaît sur B, avec le bon praticien");
B.P.ajouter({nom:"PETIT",prenom:"Hugo",heure:"10:00",exercice:"implanto"}); await tour(A,B);
assert.equal(A.noms(),"DURAND 09:00, PETIT 10:00"); ok("et dans l'autre sens");
const d=dossier=>[...R.m.get("_ADIA Patients du jour").m.values()].map(f=>f.lm).join();
const av=d(); await tour(A,B); assert.equal(d(),av); ok("sans changement, plus aucune écriture (pas de renvoi sans fin)");
avance(60000); B.P.modifier(trouve(B,"DURAND").id,{nom:"DURANT",heure:"09:30",dossier:"901"}); await tour(A,B);
assert.equal(A.noms(),"DURANT 09:30, PETIT 10:00"); assert.equal(trouve(A,"DURANT").dossier,"901"); assert.equal(trouve(A,"DURANT").praticien,"a1"); ok("une correction passe d'un poste à l'autre");
A.P.ajouter({nom:"LEROY",prenom:"Anne",heure:"11:00",exercice:"omni"}); B.P.ajouter({nom:"Leroy",prenom:"anne",heure:"11:00",motif:"Couronne",exercice:"omni"});
await tour(A,B); assert.equal(A.P.liste().length,3); assert.equal(B.P.liste().length,3); assert.equal(trouve(A,A.P.liste()[2].nom).motif,"Couronne"); ok("même agenda déposé sur les deux postes : une seule ligne");
const C=poste(R); C.P.ajouter({nom:"LEROY",prenom:"Anne",heure:"11:00",exercice:"omni"}); await C.S.activer(); await tour(A,B,C);
for(const x of [A,B,C]) assert.equal(x.P.liste().length,3); ok("un troisième poste rejoint sans doublon");
const g=A.P.retirer(trouve(A,"PETIT").id); await tour(A,B,C); assert(!trouve(B,"PETIT")&&!trouve(C,"PETIT")); A.P.remettre(g); await tour(A,B,C); assert(trouve(B,"PETIT")&&trouve(C,"PETIT")); ok("retirer, puis remettre, se voit partout");
/* B commence le plan de PETIT, A le retire : B garde son travail */
B.P.ouvrir(trouve(B,"PETIT").id); const k="bitton_fiche_current", pl=JSON.parse(B.ls.getItem(k)); pl.teeth={36:"Implant"}; B.ls.setItem(k,JSON.stringify(pl)); B.P.ranger();
await tour(A,B,C); let e=A.P.avancement(trouve(A,"PETIT"))[0]; assert(e.fait&&e.ailleurs); ok("le plan fait sur B est coché sur A, « fait sur un autre poste »");
A.P.retirer(trouve(A,"PETIT").id); await tour(A,B,C); assert(trouve(B,"PETIT")); assert.equal(JSON.parse(B.ls.getItem(k)).teeth[36],"Implant"); assert(!trouve(A,"PETIT")&&!trouve(C,"PETIT")); ok("retiré ailleurs, un patient commencé ici n'est jamais effacé");
/* plan rangé dans le dossier 901 depuis B, repris sur A */
const don={ "omni_plan_current":JSON.stringify({teeth:{14:"Couronne"},sessions:[],p:{nom:"DURANT Élise",dossier:"901"}}) };
const w=await (await (await R.getDirectoryHandle("901",{create:true})).getFileHandle("ADIA-plan-omnipratique.json",{create:true})).createWritable(); await w.write(JSON.stringify({enregistre:"2026-12-15T10:00:00.000Z",donnees:don})); await w.close();
const id=trouve(A,"DURANT").id; assert((await A.S.reprendre(id)).repris); A.P.ouvrir(id); assert.equal(JSON.parse(A.ls.getItem("omni_plan_current")).teeth[14],"Couronne"); assert.equal(A.ss.getItem("adia-srv-omniplan-901"),"2026-12-15T10:00:00.000Z"); ok("ouvrir sur A reprend le plan fait sur B, sans faux conflit");
assert(!(await A.S.reprendre(id)).repris); ok("un plan déjà rempli ici n'est pas remplacé");
const x=A.P.ajouter({nom:"AUTRE",prenom:"Paul",dossier:"901",exercice:"omni"}); assert.equal((await A.S.reprendre(x.id)).autre,"DURANT Élise"); A.P.retirer(x.id); ok("numéro de dossier d'un autre patient : signalé, rien n'est repris");
/* fichier abîmé ou malveillant */
const F=R.m.get("_ADIA Patients du jour"); F.m.set("poste-zzz.json",{kind:"file",t:"{abîmé",lm:heure}); F.m.set("poste-yyy.json",{kind:"file",lm:heure,t:JSON.stringify({format:"adia-patients-du-jour",patients:[{pid:"<b>",maj:1,nom:"X",jour:"2026-12-15"},{pid:"ptabcdef",maj:1e99,nom:"",jour:"hier"}],retires:null,faits:{a:"b"}})});
const n=A.P.liste().length; await tour(A,B,C); assert.equal(A.P.liste().length,n); ok("un fichier abîmé est ignoré");
await C.S.arreter(); assert(!C.S.actif()); assert(C.P.liste().length>0); await tour(A,B); assert.equal(A.P.liste().length,n); ok("un poste qui arrête garde sa liste, les autres aussi");
