/* Essai du plan proposé par ADIA Clinic : lecture du fichier, choix du plus récent, conversion vers le plan omnipratique.
   Un faux dossier « docpatient » en mémoire, aucun écran. Patient fictif. Lancer : node essais/essai-plan-propose.mjs */
import vm from "node:vm"; import fs from "node:fs"; import assert from "node:assert/strict";
const src=n=>fs.readFileSync(new URL("../"+n, import.meta.url),"utf8");
const absent=()=>Object.assign(new Error("absent"),{name:"NotFoundError"});
let heure=new Date("2026-12-24T10:00:00Z").getTime();
function dossier(name){ const m=new Map(); return { kind:"directory", name, m,
  async getDirectoryHandle(n,o){ if(!m.has(n)){ if(!o?.create) throw absent(); m.set(n,dossier(n)); } return m.get(n); },
  async getFileHandle(n,o){ if(!m.has(n)){ if(!o?.create) throw absent(); m.set(n,{kind:"file",t:"",lm:0}); } const f=m.get(n);
    return { kind:"file", getFile:async()=>({lastModified:f.lm,size:f.t.length,text:async()=>{ if(f.casse) throw new Error("lecture impossible"); return f.t; }}),
      createWritable:async()=>{ let b=""; return { write:async x=>{b+=x;}, close:async()=>{ f.t=b; f.lm=++heure; } }; } }; },
  async *entries(){ for(const n of [...m.keys()]) yield [n, m.get(n).kind==="file" ? await this.getFileHandle(n) : m.get(n)]; } }; }
const poser=async(d,nom,contenu)=>{ const w=await (await d.getFileHandle(nom,{create:true})).createWritable(); await w.write(typeof contenu==="string"?contenu:JSON.stringify(contenu)); await w.close(); };
const ok=t=>console.log("OK  "+t);

/* Le fichier se charge sans écran : seule la première partie (lecture et conversion) s'exécute. */
const w={ JSON, Math, Date, Promise, console }; w.window=w; vm.createContext(w); vm.runInContext(src("plan-propose.js"), w);
const E=w.ADIAPlanPropose; assert(E && typeof E.lire==="function"); ok("plan-propose.js se charge hors navigateur, sans toucher à un écran");
const net=x=>JSON.parse(JSON.stringify(x));                     // objets du bac à sable → objets d'ici, pour les comparer

/* Le fichier du contrat, tel qu'ADIA Clinic l'écrit. */
const CONTRAT={ type:"plan-propose", version:1, source:"ADIA Clinic", dossier:"901", patient:"DURAND Élise", consultation:"2026-12-22", valide_le:"2026-12-24T09:42:00.000Z",
  dents:[ {dent:"36", actes:["CCC"], note:"fissure mésio-distale"}, {dent:"37", actes:["compo"]} ],
  seances:[ {duree:60, actes:"37 compo ; 36 préparation CCC + provisoire"}, {duree:30, actes:"36 pose CCC"} ],
  alertes:["tabac"], allergies:"", antecedents:"", complements:"",
  alternatives:["…"], risques:["…"], questions:[{question:"…", reponse:"…"}] };
const avec=(o)=>Object.assign({}, CONTRAT, o);
const lire=(o,n="901",lm)=>E.lire(typeof o==="string"?o:JSON.stringify(o), n, lm);

/* ---------- lecture ---------- */
let r=lire(CONTRAT); assert.equal(r.ok,true);
assert.deepEqual(net(r.plan.dents),[{dent:"36",actes:"CCC"},{dent:"37",actes:"compo"}]);
assert.deepEqual(net(r.plan.seances),[{duree:"60",actes:"37 compo ; 36 préparation CCC + provisoire"},{duree:"30",actes:"36 pose CCC"}]);
assert.deepEqual(net(r.plan.alertes),["tabac"]); assert.equal(r.plan.ignorees,0); assert.equal(r.plan.valide_le,"2026-12-24T09:42:00.000Z"); assert.equal(r.plan.patient,"DURAND Élise");
assert.equal(E.annonce(r.plan),"ADIA Clinic propose un plan pour ce patient, validé le 24/12/2026 : 2 dents, 2 séances.");
assert.equal(E.jourSimple(r.plan.consultation),"22/12/2026");
ok("le fichier du contrat est lu : 2 dents, 2 séances, validé le 24/12/2026");

assert.equal(lire("{ pas du json").raison,"illisible"); assert.equal(lire("").raison,"illisible"); assert.equal(lire("[1,2]").raison,"illisible"); assert.equal(lire("null").raison,"illisible");
assert.equal(lire(avec({type:"plan-de-traitement"})).raison,"type"); assert.equal(lire(avec({type:undefined})).raison,"type");
assert.equal(lire(avec({version:2})).raison,"version"); assert.equal(lire(avec({version:"abc"})).raison,"version"); assert.equal(lire(avec({version:undefined})).ok,true);
ok("JSON illisible, autre type ou version plus récente : fichier ignoré, sans erreur");
assert.equal(lire(CONTRAT,"902").raison,"dossier"); assert.equal(lire(avec({dossier:"902"})).raison,"dossier"); assert.equal(lire(avec({dossier:undefined})).raison,"dossier");
assert.equal(lire(avec({dossier:901})).ok,true); assert.equal(lire(avec({dossier:" 901 "})).ok,true);
ok("fichier d'un autre dossier, ou sans numéro de dossier : ignoré");
assert.equal(lire("\ufeff"+JSON.stringify(CONTRAT)).ok,true); ok("un fichier écrit par Windows (marque en tête) est lu");

r=lire(avec({dents:[ {dent:"36",actes:["CCC"]}, {dent:"19",actes:["compo"]}, {dent:"55",actes:["ext"]}, {dent:"3 6",actes:["x"]}, {dent:"37",actes:[]}, "38", null, {dent:48,actes:"ext"}, {dent:"36",actes:["RTE"," "]} ]}));
assert.deepEqual(net(r.plan.dents),[{dent:"36",actes:"CCC + RTE"},{dent:"48",actes:"ext"}]); assert.equal(r.plan.ignorees,6);
assert.equal(E.lignesIgnorees(1),"1 ligne n’a pas pu être reprise."); assert.equal(E.lignesIgnorees(6),"6 lignes n’ont pas pu être reprises.");
ok("dent hors numérotation (19, 55…), ligne sans acte ou mal formée : ignorée et comptée ; une même dent sur deux lignes est réunie");
for(const d of ["11","18","21","28","31","38","41","48"]) assert.equal(lire(avec({dents:[{dent:d,actes:["x"]}],seances:[]})).ok,true);
for(const d of ["10","19","20","29","30","39","40","49","51","85","0","136"]) assert.equal(lire(avec({dents:[{dent:d,actes:["x"]}],seances:[]})).raison,"vide");
ok("numéros de dents acceptés : 11-18, 21-28, 31-38, 41-48, et rien d'autre");

r=lire(avec({dents:[{dent:"36",actes:Array.from({length:30},(_, i)=>"acte très long numéro "+i)}], seances:Array.from({length:45},(_, i)=>({duree:30,actes:"séance "+(i+1)}))}));
assert(r.plan.dents[0].actes.length<=120); assert.equal(r.plan.seances.length,40); assert.equal(r.plan.ignorees,5); ok("longueurs bornées : 120 caractères par dent, 40 séances au plus (le reste est compté)");
r=lire(avec({seances:[ {duree:0,actes:"36 pose CCC"}, {duree:"45 min",actes:"x"}, {duree:-5,actes:"y"}, {duree:9999,actes:"z"}, {duree:0,actes:""}, {actes:["a","b"]}, "n'importe quoi" ]}));
assert.deepEqual(net(r.plan.seances),[{duree:"",actes:"36 pose CCC"},{duree:"45",actes:"x"},{duree:"",actes:"y"},{duree:"",actes:"z"},{duree:"",actes:"a ; b"}]); assert.equal(r.plan.ignorees,2);
ok("durée 0 (non dite) ou invraisemblable : durée laissée vide, jamais « 0 »");
r=lire({type:"plan-propose",dossier:"901",dents:[{dent:"36",actes:["CCC"]}]},"901",Date.parse("2026-12-20T08:00:00Z"));
assert.equal(r.ok,true); assert.equal(r.plan.valide_le,"2026-12-20T08:00:00.000Z"); assert.equal(r.plan.consultation,""); assert.deepEqual(net(r.plan.seances),[]); assert.equal(r.plan.allergies,"");
assert.equal(lire(avec({consultation:""})).plan.consultation,""); assert.equal(E.jourSimple(""),"");
ok("champs absents tolérés ; sans date de validation, la date du fichier ; consultation vide acceptée");
assert.equal(lire(avec({dents:[],seances:[]})).raison,"vide"); assert.equal(lire(avec({dents:"36",seances:{}})).raison,"vide"); ok("ni dent ni séance : rien à proposer");
r=lire(avec({patient:"DURAND\u0000 Élise\n<script>", allergies:" pénicilline \t", complements:"ligne 1\r\nligne 2", alertes:["tabac","TABAC ","",42,null,"anticoagulant"]}));
assert.equal(r.plan.patient,"DURAND Élise <script>"); assert.equal(r.plan.allergies,"pénicilline"); assert.equal(r.plan.complements,"ligne 1\nligne 2"); assert.deepEqual(net(r.plan.alertes),["tabac","42","anticoagulant"]);
ok("textes nettoyés (caractères de contrôle, espaces), alertes sans doublon");

/* ---------- signature : reconnaître un même plan redéposé ---------- */
const sig=o=>lire(o).plan.signature;
assert.equal(sig(CONTRAT), sig(avec({valide_le:"2026-12-26T18:00:00.000Z", consultation:"", alertes:[], patient:"Durand E."})));
assert.equal(sig(CONTRAT), sig(avec({dents:[{dent:"37",actes:["COMPO"]},{dent:36,actes:[" ccc "]}]})));
assert.notEqual(sig(CONTRAT), sig(avec({dents:[{dent:"36",actes:["CCC"]},{dent:"37",actes:["inlay"]}]})));
assert.notEqual(sig(CONTRAT), sig(avec({seances:[{duree:60,actes:"37 compo ; 36 préparation CCC + provisoire"}]})));
assert.notEqual(sig(CONTRAT), sig(avec({seances:[{duree:30,actes:"36 pose CCC"},{duree:60,actes:"37 compo ; 36 préparation CCC + provisoire"}]})));
assert.equal(E.aProposer(lire(CONTRAT).plan, []),true); assert.equal(E.aProposer(lire(CONTRAT).plan, undefined),true);
assert.equal(E.aProposer(lire(avec({valide_le:"2027-01-05T08:00:00.000Z"})).plan, [sig(CONTRAT)]),false);
assert.equal(E.aProposer(lire(avec({dents:[{dent:"46",actes:["ext"]}]})).plan, [sig(CONTRAT)]),true);
ok("même contenu redéposé à une autre date : reconnu, pas reproposé ; un contenu différent est proposé");

/* ---------- choix du plus récent, dans le dossier du patient ---------- */
const R=dossier("docpatient"), D=await R.getDirectoryHandle("901",{create:true});
assert.equal((await E.chercher(D,"901")).trouves,0); assert.equal((await E.chercher(D,"901")).plan,null); ok("dossier sans plan proposé : rien");
await poser(D,"ADIA-plan-propose.json",CONTRAT);
await poser(D,"ADIA-plan-propose__20261226_180000_1.json",avec({valide_le:"2026-12-26T18:00:00.000Z",dents:[{dent:"46",actes:["ext"]}]}));
await poser(D,"adia-PLAN-PROPOSE 2026-12-23 08h00.JSON",avec({valide_le:"2026-12-23T08:00:00.000Z",dents:[{dent:"11",actes:["compo"]}]}));
await poser(D,"ADIA-plan-propose.precedent.json",avec({valide_le:"2027-01-01T00:00:00.000Z",dents:[{dent:"12",actes:["compo"]}]}));
await poser(D,"ADIA-plan-omnipratique.json",{type:"plan-de-traitement",version:1,dossier:"901",donnees:{}});
await poser(D,"Plan ADIA-plan-propose.json",avec({valide_le:"2027-02-01T00:00:00.000Z"}));
await poser(D,"ADIA-plan-propose-notes.txt","rien");
await D.getDirectoryHandle("ADIA-plan-propose-dossier.json",{create:true});
r=await E.chercher(D,"901"); assert.equal(r.trouves,3); assert.equal(r.plan.valide_le,"2026-12-26T18:00:00.000Z"); assert.deepEqual(net(r.plan.dents),[{dent:"46",actes:"ext"}]); assert.equal(r.tousIllisibles,false);
ok("plusieurs fichiers (dont le doublon daté du Connecteur) : le plus récemment validé est retenu ; « .precedent » et les autres noms sont laissés");
await poser(D,"ADIA-plan-propose__20261227_090000_2.json","{ coupé"); await poser(D,"ADIA-plan-propose__20261227_090000_3.json",avec({version:3,valide_le:"2027-03-01T00:00:00.000Z"}));
await poser(D,"ADIA-plan-propose__20261227_090000_4.json",avec({dossier:"902",valide_le:"2027-03-02T00:00:00.000Z"}));
r=await E.chercher(D,"901"); assert.equal(r.trouves,6); assert.equal(r.illisibles,2); assert.equal(r.plan.valide_le,"2026-12-26T18:00:00.000Z"); assert.equal(r.tousIllisibles,false);
ok("un fichier illisible, trop récent ou d'un autre dossier n'empêche pas de lire les autres");
const D2=await R.getDirectoryHandle("902",{create:true});
await poser(D2,"ADIA-plan-propose.json","{ coupé"); await poser(D2,"ADIA-plan-propose__20261227_090000_1.json",avec({dossier:"902",version:2}));
r=await E.chercher(D2,"902"); assert.equal(r.plan,null); assert.equal(r.tousIllisibles,true); assert(/^illisible:\d+$/.test(r.repere));
D2.m.get("ADIA-plan-propose.json").casse=true; r=await E.chercher(D2,"902"); assert.equal(r.tousIllisibles,true);
ok("tous les fichiers illisibles : signalé (message discret), sans erreur");
const D3=await R.getDirectoryHandle("903",{create:true}); await poser(D3,"ADIA-plan-propose.json",CONTRAT);
r=await E.chercher(D3,"903"); assert.equal(r.plan,null); assert.equal(r.tousIllisibles,false); ok("seul fichier présent : celui d'un autre dossier → rien, pas même un message");
await poser(D3,"ADIA-plan-propose.json","x".repeat(300001)); r=await E.chercher(D3,"903"); assert.equal(r.tousIllisibles,true); ok("fichier démesuré : pas lu");

/* ---------- conversion vers le plan omnipratique ---------- */
const POSTE={ actsList:["dét","compo","CCC","ma couronne"], alertsList:[{key:"vitd",label:"VIT D"},{key:"tabac",label:"TABAC"},{key:"eliquis",label:"ELIQUIS"},{key:"xarelto",label:"XARELTO"},{key:"c_mb1x2",label:"Diabète"}], correspondents:["Dr Fictif"] };
const VIDE=Object.assign({ teeth:{}, alerts:{}, bprf:"", sessions:[{duree:"",actes:""}], activeTooth:null, p:{nom:"DURAND Élise",dossier:"901",correspondant:"Dr Fictif",date:"24/12/2026",allergies:"",atcd:"",complements:""} }, POSTE);
let c=E.convertir(lire(CONTRAT).plan, VIDE), o=net(c.plan);
assert.deepEqual(o.teeth,{"36":"CCC","37":"compo"});
assert.deepEqual(o.sessions,[{duree:"60",actes:"37 compo ; 36 préparation CCC + provisoire"},{duree:"30",actes:"36 pose CCC"}]);
assert.deepEqual(o.alerts,{tabac:true}); assert.deepEqual(o.p,{nom:"DURAND Élise",dossier:"901",correspondant:"Dr Fictif",date:"24/12/2026",allergies:"",atcd:"",complements:""});
assert.deepEqual(o.actsList,POSTE.actsList); assert.deepEqual(o.alertsList,POSTE.alertsList); assert.deepEqual(o.correspondents,POSTE.correspondents); assert.equal(o.activeTooth,null); assert.equal(net(c.alertesLibres).length,0);
ok("conversion du contrat : dents en texte libre, séances, alerte « tabac » cochée, patient et listes du poste gardés");
assert.deepEqual(net(E.compter(VIDE)),{dents:0,seances:0}); assert.deepEqual(net(E.compter(o)),{dents:2,seances:2}); assert.deepEqual(net(E.compter({teeth:{"11":"  "},sessions:[{duree:" ",actes:""},{duree:"30",actes:""}]})),{dents:0,seances:1});
assert.equal(E.deja({dents:3,seances:1}),"Le plan actuel contient déjà 3 dents et 1 séance."); assert.equal(E.deja({dents:0,seances:2}),"Le plan actuel contient déjà 2 séances.");
ok("plan affiché vide ou rempli : compté sur les dents et les séances réellement remplies");

const PLEIN=Object.assign({}, VIDE, { teeth:{"11":"compo","12":""}, alerts:{vitd:true,eliquis:false}, bprf:"forfait", sessions:[{duree:"20",actes:"11 compo"}],
  p:{nom:"DURAND Élise",dossier:"901",correspondant:"Dr Fictif",date:"24/12/2026",allergies:"latex",atcd:"",complements:"Panoramique du 01/12"} });
c=E.convertir(lire(avec({alertes:["TABAC","diabete","anticoagulant à vérifier","Vit D"], allergies:"pénicilline", antecedents:"HTA", complements:"Cone beam à prévoir"})).plan, PLEIN); o=net(c.plan);
assert.deepEqual(o.teeth,{"36":"CCC","37":"compo"}); assert.equal(o.sessions.length,2);
assert.deepEqual(o.alerts,{vitd:true,eliquis:false,tabac:true,c_mb1x2:true});
assert.equal(o.p.allergies,"latex"); assert.equal(o.p.atcd,"HTA"); assert.equal(o.p.complements,"Panoramique du 01/12\nAlerte signalée : anticoagulant à vérifier"); assert.equal(o.bprf,"forfait");
assert.deepEqual(net(c.alertesLibres),["anticoagulant à vérifier"]); assert.equal(E.alertesNotees(1),"1 alerte n’est pas dans votre liste : elle est notée dans les observations, en bas du plan.");
ok("allergies et observations déjà notées gardées, antécédents vides remplis, alerte cochée gardée, alerte du poste reconnue par son nom, alerte inconnue écrite dans les observations");
c=E.convertir(lire(avec({alertes:["tabac","xarelto"],complements:"Cone beam"})).plan, {p:{dossier:"901"}}); o=net(c.plan);
assert.deepEqual(o.alerts,{tabac:true,xarelto:true}); assert.equal(o.p.complements,"Cone beam"); assert.equal("alertsList" in o,false); assert.equal(o.p.nom,"");
c=E.convertir(lire(avec({alertes:["tabac"]})).plan, Object.assign({},VIDE,{alertsList:[{key:"vitd",label:"VIT D"}]})); assert.equal(net(c.plan).p.complements,"Alerte signalée : tabac"); assert.deepEqual(net(c.plan).alerts,{});
ok("poste sans liste d'alertes : les quatre d'origine ; alerte retirée de la liste du poste : écrite dans les observations");
c=E.convertir(lire(avec({seances:[]})).plan, VIDE); assert.deepEqual(net(c.plan).sessions,[{duree:"",actes:""}]); ok("plan proposé sans séance : une ligne de séance vide, comme un plan neuf");

/* ---------- empreinte du plan repris : voir la première modification ---------- */
const P1=net(E.convertir(lire(CONTRAT).plan, VIDE).plan), e1=E.empreinte(P1);
assert.equal(E.empreinte(JSON.parse(JSON.stringify(P1))),e1);
assert.equal(E.empreinte(Object.assign({},P1,{p:Object.assign({},P1.p,{nom:"DURAND É.",date:"26/12/2026",correspondant:""}),alerts:{tabac:true,vitd:false},activeTooth:"36",actsList:[]})),e1);
assert.notEqual(E.empreinte(Object.assign({},P1,{teeth:{"36":"CCC","37":"compo + RTE"}})),e1);
assert.notEqual(E.empreinte(Object.assign({},P1,{sessions:P1.sessions.concat([{duree:"",actes:""}])})),e1);
assert.notEqual(E.empreinte(Object.assign({},P1,{alerts:{tabac:false}})),e1); assert.notEqual(E.empreinte(Object.assign({},P1,{p:Object.assign({},P1.p,{allergies:"latex"})})),e1);
ok("empreinte : stable à la relecture, change dès qu'une dent, une séance, une alerte ou une observation change");

/* ---------- nom du patient : signalé s'il n'a rien de commun ---------- */
assert.equal(E.nomDifferent("DURAND Élise","Durand Elise"),false); assert.equal(E.nomDifferent("Mme DURAND Élise","DURAND"),false); assert.equal(E.nomDifferent("DURAND Élise",""),false); assert.equal(E.nomDifferent("","DURAND"),false);
assert.equal(E.nomDifferent("Mme MARTIN Paule","Mme DURAND Élise"),true); ok("nom noté dans Clinic sans rien de commun avec le plan affiché : signalé");

console.log("\nTout est bon.");
