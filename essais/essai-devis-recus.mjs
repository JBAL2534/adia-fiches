/* Essai du suivi des devis imprimés : un faux Connecteur, deux postes simulés autour d'un même dossier en mémoire.
   Patients fictifs. Lancer : node essais/essai-devis-recus.mjs */
import vm from "node:vm"; import fs from "node:fs"; import assert from "node:assert/strict";
const src=n=>fs.readFileSync(new URL("../"+n, import.meta.url),"utf8");
let heure=new Date("2026-12-23T15:40:00").getTime(); const avance=ms=>{ heure+=ms; }, JOUR=86400000;
class D extends Date{ constructor(...a){ a.length?super(...a):super(heure); } static now(){ return heure; } }
const absent=()=>Object.assign(new Error("absent"),{name:"NotFoundError"});
function dossier(name){ const m=new Map(); return { kind:"directory", name, m,
  queryPermission:async()=>"granted", requestPermission:async()=>"granted",
  async getDirectoryHandle(n,o){ if(!m.has(n)){ if(!o?.create) throw absent(); m.set(n,dossier(n)); } return m.get(n); },
  async getFileHandle(n,o){ if(!m.has(n)){ if(!o?.create) throw absent(); m.set(n,{kind:"file",t:"",lm:0}); } const f=m.get(n);
    return { kind:"file", getFile:async()=>({lastModified:f.lm,size:f.t.length,text:async()=>f.t,nom:n}), createWritable:async()=>{ let b=""; return { write:async x=>{b+=x;}, close:async()=>{ f.t=b; f.lm=++heure; } }; } }; },
  async removeEntry(n){ if(!m.delete(n)) throw absent(); },
  async *entries(){ for(const n of [...m.keys()]) yield [n, m.get(n).kind==="file" ? await this.getFileHandle(n) : m.get(n)]; } }; }
const stock=()=>{ const o={}; return { getItem:k=>k in o?o[k]:null, setItem:(k,v)=>{o[k]=String(v);}, removeItem:k=>{delete o[k];}, o }; };

/* Faux Connecteur : une boîte de devis confirmés, et le dossier des patients où il range. */
function connecteur(racine){
  const boite=[], appels=[]; let panne=null;
  const rep=(status,corps)=>({ ok:status>=200&&status<300, status, json:async()=>corps, blob:async()=>({ size:corps.length||1, type:"application/pdf" }) });
  async function fetch(url, o={}){
    appels.push((o.method||"GET")+" "+url.replace(/^http:\/\/[^/]+/,""));
    if(panne==="absent" || url.startsWith("http://localhost")) throw new TypeError("Failed to fetch");
    const u=new URL(url);
    if(panne==="ancien") return rep(404,{error:"introuvable"});
    if(u.pathname==="/devis/courant"){ const d=boite[0]; return rep(200, d ? { present:true, id:d.id, received_at:d.recu, size:1234, patient_last_name:d.nom, patient_first_name:d.prenom, patient_folder_id:d.dossier, patient_birth_date:"1980-02-01", source_software:"Julie", remaining:boite.length-1, connector_version:"0.7.0" } : { present:false, connector_version:"0.7.0" }); }
    if(u.pathname==="/devis/pdf") return boite.some(d=>d.id===u.searchParams.get("id")) ? rep(200,"%PDF") : rep(404,{});
    const c=JSON.parse(o.body), i=boite.findIndex(d=>d.id===c.id); if(i<0) return rep(409,{ok:false,error:"Ce devis n'attend plus sur ce poste."});
    if(u.pathname==="/devis/acquitter"){ boite.splice(i,1); return rep(200,{ok:true}); }
    if(panne==="dossier") return rep(400,{ok:false,error:"Le dossier des patients n'est pas réglé dans le Connecteur ADIA de ce poste."});
    const d=boite.splice(i,1)[0], nom="Devis Julie "+d.recu.slice(0,10)+" "+d.recu.slice(11,13)+"h"+d.recu.slice(14,16)+".pdf";
    const w=await (await (await racine.getDirectoryHandle(d.dossier,{create:true})).getFileHandle(nom,{create:true})).createWritable(); await w.write("%PDF "+d.id); await w.close();
    return rep(200,{ok:true,folder:d.dossier,file:nom,fichiers:1});
  }
  return { fetch, boite, appels, panne:p=>{ panne=p; } };
}
function poste(racine, nom, C, partage=true){
  const ls=stock(), req=r=>{ const q={result:r}; queueMicrotask(()=>q.onsuccess?.()); return q; };
  const w={ localStorage:ls, Date:D, JSON, Math, Promise, console, navigator:{}, setTimeout, queueMicrotask, URL, Blob, encodeURIComponent, fetch:C.fetch,
    showDirectoryPicker:async()=>racine, indexedDB:{ open:()=>req({ transaction:()=>({ objectStore:()=>({ get:()=>req(racine), put:()=>req() }) }) }) } };
  w.window=w; vm.createContext(w);
  if(partage) ls.setItem("adia-partage-v1", JSON.stringify({ actif:true, poste:nom }));
  vm.runInContext(src("devis-recus.js"),w);
  return { w, ls, V:w.ADIADevisRecus, noms:()=>w.ADIADevisRecus.liste().map(d=>d.nom+" "+d.etat).join(", ") };
}
const tour=async(...p)=>{ for(let i=0;i<3;i++) for(const x of p){ avance(1000); const r=await x.V.synchroniser(); assert.equal(r.etat,"oui",r.erreur?.stack); } };
const ok=t=>console.log("OK  "+t);
const id=n=>String(n).repeat(32).slice(0,32);
const devis=(n,nom,prenom,dos,recu)=>({ id:id(n), nom, prenom, dossier:dos, recu });

const R=dossier("docpatient"), C=connecteur(R), A=poste(R,"postea001",C), B=poste(R,"posteb002",connecteur(R));

/* 1. le Connecteur */
C.panne("absent"); assert.equal((await A.V.attendu()).etat,"absent"); ok("sans Connecteur : « absent », sans erreur");
C.panne("ancien"); assert.equal((await A.V.attendu()).etat,"ancien"); ok("Connecteur d'avant la 0.7 : « ancien »");
C.panne(null); assert.equal((await A.V.attendu()).etat,"vide"); ok("rien n'attend : « vide »");
C.boite.push(devis("a","ESSAI","Camille","90001","2026-12-23T15:31:07.123456"), devis("b","FICTIF","Jean","90002","2026-12-23T15:35:00.000001"));
let a=await A.V.attendu(); assert.equal(a.etat,"devis"); assert.deepEqual([a.devis.nom,a.devis.prenom,a.devis.dossier,a.devis.recu,a.restants],["ESSAI","Camille","90001","2026-12-23T15:31:07",1]); ok("un devis confirmé attend, un autre suit");
assert.equal((await A.V.apercu(a.devis.id)).type,"application/pdf"); assert.equal(A.V.liste().length,0); ok("regarder le devis ne le classe pas");

/* 2. classer */
C.panne("dossier"); await assert.rejects(A.V.classer(a.devis), /dossier des patients/); assert.equal(A.V.liste().length,0); assert.equal(C.boite.length,2); ok("rangement refusé par le Connecteur : rien dans le suivi, le devis attend toujours");
C.panne(null); let d=await A.V.classer(a.devis);
assert.deepEqual([d.nom,d.etat,d.depuis,d.fichier,d.montant],["ESSAI","presente","2026-12-23","Devis Julie 2026-12-23 15h31.pdf",""]);
assert.equal(R.m.get("90001").m.get(d.fichier).t,"%PDF "+id("a")); assert.equal(C.boite.length,1); ok("classé : PDF dans le dossier 90001, une ligne « en attente », le Connecteur passe au suivant");
await assert.rejects(A.V.classer(a.devis), /n.attend plus/); assert.equal(A.V.liste().length,1); ok("classé deux fois (double clic) : refusé, pas de doublon");
assert.equal((await (await A.V.fichierClasse(d)).text()),"%PDF "+id("a")); ok("le PDF classé se rouvre depuis le dossier du patient");
a=await A.V.attendu(); await A.V.renvoyer(a.devis.id); assert.equal((await A.V.attendu()).etat,"vide"); assert.equal(A.V.liste().length,1); assert(!R.m.has("90002")); ok("mauvais patient : renvoyé au Connecteur, rien de classé ni de suivi");
assert(C.appels.every(x=>!/ESSAI|Camille|FICTIF/.test(x))); ok("aucune identité dans les adresses appelées");

/* 3. montant, états, relance */
for(const [v,r] of [["1 250,50",1250.5],["980",980],["1250.5 €",1250.5],[" ",""],[0,0]]) assert.equal(A.V.modifier(d.id,{montant:v}).montant,r);
for(const v of ["mille","12,345","-5","1e9"]) assert.throws(()=>A.V.modifier(d.id,{montant:v}),/Montant/);
A.V.modifier(d.id,{montant:"1 250,50"}); ok("montant : « 1 250,50 » compris, le reste refusé sans rien changer");
assert(!A.V.aRelancer(A.V.trouver(d.id))); avance(14*JOUR); assert(!A.V.aRelancer(A.V.trouver(d.id))); avance(JOUR); assert(A.V.aRelancer(A.V.trouver(d.id))); ok("à relancer après 15 jours sans réponse");
A.V.modifier(d.id,{relance:new D().toISOString().slice(0,10)}); assert(!A.V.aRelancer(A.V.trouver(d.id))); avance(15*JOUR); assert(A.V.aRelancer(A.V.trouver(d.id))); ok("une relance notée repousse de 15 jours");
assert.throws(()=>A.V.modifier(d.id,{relance:"2031-01-01"}),/futur/); assert.throws(()=>A.V.modifier(d.id,{etat:"paye"}),/inconnu/);
d=A.V.modifier(d.id,{etat:"accepte"}); assert.deepEqual([d.etat,d.depuis,d.relance],["accepte","2027-01-22",""]); assert(!A.V.aRelancer(d)); ok("accepté : daté du jour, plus de relance");

/* 4. deux postes */
await tour(A,B); assert.equal(B.noms(),"ESSAI accepte"); assert.equal(B.V.trouver(d.id).montant,1250.5); ok("le suivi fait sur A apparaît sur B");
const av=()=>[...R.m.get("_ADIA Devis recus").m.values()].map(f=>f.lm).join(); let t=av(); await tour(A,B); assert.equal(av(),t); ok("sans changement, plus aucune écriture");
avance(60000); B.V.modifier(d.id,{note:"Commence en février"}); await tour(A,B); assert.equal(A.V.trouver(d.id).note,"Commence en février"); ok("une correction passe d'un poste à l'autre");
avance(60000); A.V.modifier(d.id,{montant:"1300"}); avance(1000); B.V.modifier(d.id,{etat:"refuse"}); await tour(A,B);
for(const x of [A,B]) assert.deepEqual([x.V.trouver(d.id).etat,x.V.trouver(d.id).montant],["refuse",1300]); ok("montant corrigé sur A, « refusé » noté sur B au même moment : les deux sont gardés, des deux côtés");
avance(60000); A.V.modifier(d.id,{note:"Rappeler en mars"}); avance(1000); B.V.modifier(d.id,{note:"Ne plus relancer"}); await tour(A,B);
for(const x of [A,B]) assert.equal(x.V.trouver(d.id).note,"Ne plus relancer"); ok("la même partie corrigée des deux côtés : la plus récente gagne");
B.w.fetch=C.fetch; C.boite.push(devis("c","FICTIF","Jean","90002","2027-01-22T10:05:00")); await B.V.classer((await B.V.attendu()).devis); await tour(A,B);
assert.equal(A.noms(),"FICTIF presente, ESSAI refuse"); ok("un devis classé sur B arrive sur A, le plus récent en tête");
const g=A.V.retirer(id("c")); await tour(A,B); assert.equal(B.noms(),"ESSAI refuse"); assert(R.m.get("90002").m.size===1); ok("retiré sur A : retiré sur B, le PDF reste dans le dossier");
A.V.remettre(g); await tour(A,B); assert.equal(B.noms(),"FICTIF presente, ESSAI refuse"); ok("remis : il revient partout");
const Cc=poste(R,"postec003",C); await tour(A,B,Cc); assert.equal(Cc.noms(),"FICTIF presente, ESSAI refuse"); ok("un troisième poste reçoit tout le suivi");

/* 5. fichier trafiqué, poste sans partage, bilan */
const w=await (await (await R.getDirectoryHandle("_ADIA Devis recus")).getFileHandle("poste-intrus99.json",{create:true})).createWritable();
await w.write(JSON.stringify({ format:"adia-devis-recus", devis:[{ id:"../../x", recu:"2027-01-22T10:00:00", nom:"X", dossier:"1", maj:heure }, { id:id("d"), recu:"pas une date", nom:"X", dossier:"1", maj:heure }, { id:id("e"), recu:"2027-01-22T11:00:00", nom:"<b>GRAS</b>", dossier:"90003", etat:"paye", montant:"beaucoup", maj:heure+1e12 }], retires:{ "pas-un-id":heure } })); await w.close();
await tour(A,B); const e=A.V.trouver(id("e")); assert.equal(A.V.liste().length,3); assert.deepEqual([e.etat,e.montant],["presente",""]); assert(e.maj<=heure+5*60000+3000); ok("fichier d'un autre poste abîmé : lignes fausses écartées, valeurs contrôlées, date future bornée");
const S=poste(R,"",C,false); assert.equal((await S.V.synchroniser()).etat,"non"); assert.equal(S.V.liste().length,0); ok("poste qui ne partage pas : rien ne circule");
const b=A.V.bilan("2027-01"); assert.deepEqual([b.recus,b.attente,b.acceptes,b.sansMontant],[2,2,0,2]); const b2=A.V.bilan("2026-12"); assert.deepEqual([b2.recus,b2.refuses,b2.montantRecus,b2.montantAcceptes],[1,1,1300,0]);
assert(!/ESSAI|FICTIF|9000/.test(JSON.stringify([b,b2]))); ok("bilan du mois : des nombres, aucun nom");
assert.equal(A.V.chercher("camille essai").length,1); assert.equal(A.V.chercher("90002").length,1); assert.equal(A.V.chercher("zzz").length,0); ok("recherche par nom, prénom ou n° de dossier");
avance(700*JOUR); assert.equal(A.V.liste().length,3); avance(40*JOUR); assert.equal(A.V.liste().length,0); await tour(A,B); assert.equal(B.V.liste().length,0); assert(R.m.get("90001").m.size===1); ok("deux ans après le devis, la ligne de suivi disparaît d'elle-même ; le PDF reste dans le dossier");
/* 6. devis accepté : acompte, règlements notés, rendez-vous, « À faire aujourd'hui » (dossier et postes neufs) */
{
  const R2=dossier("docpatient"), C2=connecteur(R2), P=poste(R2,"postep001",C2), Q=poste(R2,"posteq002",C2);
  const jour=()=>new D().toISOString().slice(0,10), recu=()=>new D().toISOString().slice(0,19);
  let x=P.V.ajouter({ id:id("1"), recu:recu(), nom:"ESSAI", prenom:"Camille", dossier:"90001" }, "Devis.pdf");
  assert.deepEqual([x.acompte,x.regles.length,x.rdv],["",0,""]); assert.equal(P.V.acompteConseille(x),""); ok("devis sans montant : aucun acompte proposé");
  x=P.V.modifier(x.id,{montant:"920"}); assert.equal(P.V.acompteConseille(x),276); assert.equal(P.V.aFaire().length,0); ok("acompte proposé : 30 % du devis, à l'euro (276 pour 920)");
  P.V.modifier(x.id,{etat:"accepte"}); P.V.modifier(x.id,{acompte:"276"}); P.V.modifier(x.id,{regle:{q:"cabinet",s:276}}); x=P.V.modifier(x.id,{rdv:jour()});
  assert.deepEqual([P.V.dejaRegle(x),P.V.acompteDu(x),P.V.resteARegler(x),P.V.aFaire().length],[276,0,644,0]); assert.deepEqual(JSON.parse(JSON.stringify(x.regles)),[{q:"cabinet",s:276,j:jour()}]); ok("accepté, acompte réglé au cabinet, rendez-vous pris : rien à faire, 644 restent à régler");
  let y=P.V.ajouter({ id:id("2"), recu:recu(), nom:"FICTIF", prenom:"Jean", dossier:"90002" }, "Devis.pdf"); P.V.modifier(y.id,{montant:"1260"});
  P.V.modifier(y.id,{etat:"accepte"}); P.V.modifier(y.id,{acompte:378}); y=P.V.modifier(y.id,{rdv:P.V.A_PRENDRE});
  assert.deepEqual([...P.V.aFaire()].map(t=>t.type+" "+t.d.nom),["rdv FICTIF","acompte FICTIF"]); assert.equal(P.V.aFaire()[1].somme,378); ok("accepté, acompte à régler plus tard, rendez-vous à prendre : deux choses à faire");
  P.V.modifier(y.id,{rdv:jour()}); assert.deepEqual([...P.V.aFaire()].map(t=>t.type),["acompte"]); ok("« Rendez-vous pris » retire la tâche");
  y=P.V.modifier(y.id,{regle:{q:"virement",s:"100"}}); assert.deepEqual([P.V.dejaRegle(y),P.V.acompteDu(y),P.V.aFaire()[0].somme],[100,278,278]);
  y=P.V.modifier(y.id,{regle:{q:"virement",s:"278"}}); assert.deepEqual([P.V.acompteDu(y),P.V.resteARegler(y),P.V.aFaire().length],[0,882,0]); ok("virements reçus notés en deux fois : l'acompte est soldé, la tâche disparaît");
  const fige=JSON.stringify(P.V.trouver(y.id));
  assert.throws(()=>P.V.modifier(y.id,{regle:{q:"virement",s:"883"}}),/dépasse/); assert.throws(()=>P.V.modifier(y.id,{regle:{q:"cheque",s:"10"}}),/cabinet ou par virement/);
  assert.throws(()=>P.V.modifier(y.id,{regle:{q:"cabinet",s:"zéro"}}),/montant reçu/); assert.throws(()=>P.V.modifier(y.id,{regle:{q:"cabinet",s:0}}),/montant reçu/);
  assert.throws(()=>P.V.modifier(y.id,{regle:{q:"cabinet",s:10,j:"2099-01-01"}}),/futur/); assert.throws(()=>P.V.modifier(y.id,{acompte:"1261"}),/dépasse/); assert.throws(()=>P.V.modifier(y.id,{acompte:"beaucoup"}),/Acompte non compris/);
  assert.throws(()=>P.V.modifier(y.id,{rdv:"2099-01-01"}),/futur/); assert.equal(JSON.stringify(P.V.trouver(y.id)),fige); ok("règlement trop élevé, moyen inconnu, montant ou date faux : refusés sans rien changer");
  y=P.V.modifier(y.id,{regle:{q:"cabinet",s:882}}); assert.equal(P.V.resteARegler(y),0); assert.throws(()=>P.V.modifier(y.id,{regle:{q:"cabinet",s:1}}),/dépasse/); ok("devis réglé en totalité : plus rien à noter");
  /* revenir en arrière, comme « Annuler » */
  P.V.modifier(y.id,{regles:y.regles.slice(0,2)}); assert.equal(P.V.dejaRegle(P.V.trouver(y.id)),378); ok("« Annuler » retire le dernier règlement noté");
  P.V.modifier(y.id,{rdv:P.V.A_PRENDRE}); y=P.V.modifier(y.id,{etat:"presente"}); assert.deepEqual([y.rdv,y.regles.length,P.V.aFaire().length],["",2,0]); ok("devis remis « en attente » : plus de rendez-vous à prendre, les règlements notés restent");
  P.V.modifier(y.id,{etat:"accepte"});
  /* deux postes */
  await tour(P,Q); let q=Q.V.trouver(y.id); assert.deepEqual([q.acompte,Q.V.dejaRegle(q),Q.V.trouver(x.id).rdv],[378,378,jour()]); ok("acompte, règlements et rendez-vous notés sur un poste apparaissent sur l'autre");
  avance(60000); P.V.modifier(x.id,{regle:{q:"virement",s:"44"}}); avance(1000); Q.V.modifier(x.id,{note:"Commence en mars"}); avance(1000); Q.V.modifier(x.id,{rdv:Q.V.A_PRENDRE}); await tour(P,Q);
  for(const z of [P,Q]){ const v=z.V.trouver(x.id); assert.deepEqual([z.V.dejaRegle(v),v.note,v.rdv],[320,"Commence en mars",z.V.A_PRENDRE]); } ok("règlement noté sur un poste, note et rendez-vous sur l'autre au même moment : tout est gardé, des deux côtés");
  /* un poste pas encore à jour : son fichier ne connaît ni l'acompte ni le rendez-vous */
  avance(60000); const vieux=JSON.parse(JSON.stringify(P.V.trouver(x.id))); delete vieux.acompte; delete vieux.regles; delete vieux.rdv; delete vieux.m.a; delete vieux.m.r; vieux.note="Vu sur l'ancien poste"; vieux.maj=heure; vieux.m.n=heure;
  let w2=await (await (await R2.getDirectoryHandle("_ADIA Devis recus")).getFileHandle("poste-ancien01.json",{create:true})).createWritable(); await w2.write(JSON.stringify({ format:"adia-devis-recus", version:1, devis:[vieux], retires:{} })); await w2.close();
  await tour(P,Q); for(const z of [P,Q]){ const v=z.V.trouver(x.id); assert.deepEqual([v.note,v.acompte,z.V.dejaRegle(v),v.rdv],["Vu sur l'ancien poste",276,320,z.V.A_PRENDRE]); } ok("poste pas encore à jour : sa note arrive, l'acompte, les règlements et le rendez-vous ne sont pas effacés");
  /* fichier d'un autre poste abîmé */
  avance(60000); const faux=JSON.parse(JSON.stringify(P.V.trouver(y.id))); faux.maj=heure; faux.m.a=heure; faux.acompte=-5; faux.rdv="demain";
  faux.regles=[{q:"cabinet",s:50,j:jour()},{q:"vol",s:10,j:jour()},{q:"cabinet",s:-3,j:jour()},{q:"virement",s:"abc",j:jour()},{q:"virement",s:20,j:"pas une date"},null].concat(Array.from({length:40},()=>({q:"virement",s:1,j:jour()})));
  w2=await (await (await R2.getDirectoryHandle("_ADIA Devis recus")).getFileHandle("poste-intrus99.json",{create:true})).createWritable(); await w2.write(JSON.stringify({ format:"adia-devis-recus", devis:[faux], retires:{} })); await w2.close();
  await tour(P,Q); const v=P.V.trouver(y.id); assert.equal(v.acompte,""); assert(v.regles.length<=24 && v.regles.every(g=>["cabinet","virement"].includes(g.q) && g.s>0 && /^\d{4}-\d\d-\d\d$/.test(g.j))); assert.equal(v.regles[0].s,50); ok("fichier d'un autre poste abîmé : règlements faux écartés, 24 au plus, rien d'autre qu'un moyen, un montant et un jour");
  assert(C2.appels.length===0); ok("acompte, règlements, rendez-vous : aucun appel au Connecteur, rien sur internet");
}
console.log("\nTout est bon.");
