/* ADIA Fiches — suivi des devis imprimés depuis le logiciel du cabinet.

   Le secrétariat imprime un devis sur l'imprimante « ADIA Devis » ; le Connecteur ADIA (Windows, version 0.7)
   le reçoit, et le secrétariat y confirme le patient. Ce fichier vient alors le chercher :
     - le PDF est rangé par le Connecteur dans le dossier du patient (« docpatient/<n° de dossier>/ ») ;
     - une ligne de suivi est gardée ici : patient, date, montant, puis « accepté », « refusé », relance ;
     - pour un devis accepté : l'acompte convenu, les règlements que le cabinet note comme reçus (au cabinet ou par
       virement) et le rendez-vous à prendre. L'encaissement lui-même se fait et se saisit dans le logiciel du
       cabinet : ici, on note seulement qu'il est reçu.

   Rien n'est deviné : le patient est celui que le secrétariat a confirmé dans le Connecteur, et le montant est
   saisi à la main. Le PDF n'est jamais lu pour en tirer des chiffres.

   Le suivi reste sur ce poste. Si les postes du cabinet partagent déjà leur liste (partage.js), il circule
   par le même dossier du serveur : dans « docpatient/_ADIA Devis recus », CHAQUE poste n'écrit que SON
   fichier et lit ceux des autres. Pour un même devis, la correction la plus récente gagne, séparément pour
   l'état, le montant, la note, les règlements et le rendez-vous : un poste qui note « accepté » n'efface pas le montant corrigé au même
   moment sur un autre. Rien ne passe par internet. */
(function(){
  "use strict";
  var CLE="adia-devis-recus-v1", CLE_PARTAGE="adia-partage-v1", DOSSIER="_ADIA Devis recus", FORMAT="adia-devis-recus";
  var JOUR=86400000, RELANCE=15, GARDE=730, OUBLI=60;      // jours : relance proposée, durée du suivi (2 ans), fichier d'un poste disparu
  var ETATS=["presente","accepte","refuse","sans-suite"];
  var PARTIES=["e","s","n","a","r"], CHAMPS={ e:["etat","depuis","relance"], s:["montant"], n:["note"], a:["acompte","regles"], r:["rdv"] };
  /* Parties ajoutées après la première version : un poste pas encore à jour ne les connaît pas. Ce qu'il écrit ne dit
     donc rien d'elles, et ne doit jamais effacer ce qu'un poste à jour a noté. */
  var RECENTES={ a:1, r:1 };
  var MOYENS=["cabinet","virement"], PART_ACOMPTE=0.3, MAX_REGLES=24, A_PRENDRE="a-prendre";
  var NOMS={ "presente":"En attente", "accepte":"Accepté", "refuse":"Refusé", "sans-suite":"Sans suite" };
  var BASES=["http://127.0.0.1:8765","http://localhost:8765"];
  var possible=typeof window.showDirectoryPicker==="function";

  /* ---------- petits outils ---------- */
  function lireJson(c){ try{ return JSON.parse(localStorage.getItem(c)||"null"); }catch(e){ return null; } }
  function iso(t){ var d=new Date(t); return d.getFullYear()+"-"+("0"+(d.getMonth()+1)).slice(-2)+"-"+("0"+d.getDate()).slice(-2); }
  function aujourdhui(){ return iso(Date.now()); }
  function texte(v, n){ return String(v==null?"":v).replace(/[\u0000-\u001f]+/g," ").trim().slice(0, n||120); }
  function jourValide(v){ return /^\d{4}-\d\d-\d\d$/.test(v) && !isNaN(new Date(v+"T12:00:00").getTime()); }
  /* « 1 250,50 », « 1250.5 € » : un montant en euros, ou rien. Jamais négatif, jamais absurde. */
  function montant(v){
    if(typeof v==="number") return (isFinite(v) && v>=0 && v<1e7) ? Math.round(v*100)/100 : "";
    var t=String(v==null?"":v).replace(/[\s\u00a0\u202f€]/g,"").replace(",",".");
    if(!/^\d+(\.\d{1,2})?$/.test(t)) return "";
    var n=parseFloat(t); return n<1e7 ? n : "";
  }
  function cents(n){ return Math.round(n*100)/100; }
  function dire(n){ return Number(n).toLocaleString("fr-FR",{ style:"currency", currency:"EUR" }); }
  /* Les règlements notés : au cabinet ou par virement, un montant, un jour. Rien d'autre n'est gardé. */
  function reglesPropres(l){
    var s=[]; if(!Array.isArray(l)) return s;
    l.slice(0, MAX_REGLES).forEach(function(x){
      var m=x ? montant(x.s) : "";
      if(!x || MOYENS.indexOf(x.q)<0 || !(m>0) || !jourValide(x.j)) return;
      s.push({ q:x.q, s:m, j:x.j });
    });
    return s;
  }
  function norme(t){ return String(t||"").normalize("NFD").replace(/[\u0300-\u036f]/g,"").replace(/[^A-Za-z0-9]+/g,"").toUpperCase(); }

  /* Une ligne n'est jamais prise telle quelle, qu'elle vienne du Connecteur, de ce poste ou d'un autre. */
  function propre(r){
    if(!r || typeof r.id!=="string" || !/^[0-9a-f]{32}$/.test(r.id)) return null;
    var recu=texte(r.recu, 19); if(!/^\d{4}-\d\d-\d\dT\d\d:\d\d(:\d\d)?$/.test(recu) || !jourValide(recu.slice(0,10))) return null;
    var d={ id:r.id, recu:recu, nom:texte(r.nom), prenom:texte(r.prenom), dossier:texte(r.dossier, 40), logiciel:texte(r.logiciel, 30),
            fichier:texte(r.fichier, 160), etat:ETATS.indexOf(r.etat)>=0 ? r.etat : "presente",
            depuis:jourValide(r.depuis) ? r.depuis : recu.slice(0,10), relance:jourValide(r.relance) ? r.relance : "",
            montant:montant(r.montant), note:texte(r.note, 200), maj:Math.min(+r.maj||0, Date.now()+5*60000) };
    var ac=montant(r.acompte); d.acompte=ac>0 ? ac : ""; d.regles=reglesPropres(r.regles);
    d.rdv=(r.rdv===A_PRENDRE || jourValide(r.rdv)) ? r.rdv : "";
    if(!d.nom || !d.dossier || !(d.maj>0)) return null;
    /* Date de la dernière correction de chaque partie : état (avec sa date et la relance), montant, note. */
    var m=(r.m && typeof r.m==="object") ? r.m : {}; d.m={};
    PARTIES.forEach(function(k){ var t=Math.min(+m[k]||0, Date.now()+5*60000); d.m[k]=t>0 ? t : (RECENTES[k] ? 0 : d.maj); if(d.m[k]>d.maj) d.maj=d.m[k]; });
    return d;
  }

  /* ---------- ce que ce poste garde ---------- */
  function etat(){
    var e=lireJson(CLE);
    if(!e || !Array.isArray(e.liste)) e={ version:1, liste:[], retires:{} };
    e.retires=(e.retires && typeof e.retires==="object") ? e.retires : {};
    /* Une ligne de suivi est gardée deux ans après le devis, puis elle disparaît d'elle-même. Le PDF, lui, reste dans le dossier du patient. */
    var limite=iso(Date.now()-GARDE*JOUR);
    e.liste=e.liste.map(propre).filter(function(d){ return d && d.recu.slice(0,10)>=limite; });
    return e;
  }
  function poser(e){ localStorage.setItem(CLE, JSON.stringify(e)); }
  function liste(){ return etat().liste.sort(function(a,b){ return a.recu<b.recu ? 1 : a.recu>b.recu ? -1 : 0; }); }
  function trouver(id){ var d=null; etat().liste.forEach(function(x){ if(x.id===id) d=x; }); return d; }

  /* Le devis que le Connecteur vient de ranger : une ligne « en attente de réponse ». */
  function ajouter(recu, fichier){
    var d=propre({ id:recu.id, recu:String(recu.recu||"").slice(0,19), nom:recu.nom, prenom:recu.prenom, dossier:recu.dossier, logiciel:recu.logiciel,
                   fichier:fichier, etat:"presente", maj:Date.now() });
    if(!d) throw new Error("Ce devis est incomplet : il n’a pas été ajouté au suivi.");
    var e=etat();
    if(e.liste.some(function(x){ return x.id===d.id; })) return trouver(d.id);      // déjà là (double clic, deux onglets)
    delete e.retires[d.id]; e.liste.push(d); poser(e);
    return d;
  }
  function modifier(id, champs){
    var e=etat(), d=null; e.liste.forEach(function(x){ if(x.id===id) d=x; });
    if(!d) throw new Error("Ce devis n’est plus dans le suivi.");
    var avant=JSON.stringify(d);
    if("etat" in champs){
      if(ETATS.indexOf(champs.etat)<0) throw new Error("État inconnu.");
      if(champs.etat!==d.etat){
        d.etat=champs.etat; d.depuis=champs.etat==="presente" ? d.recu.slice(0,10) : aujourdhui(); if(champs.etat!=="presente") d.relance="";
        if(champs.etat!=="accepte") d.rdv="";            // plus d'accord : plus de rendez-vous à prendre. Les règlements notés, eux, restent.
      }
    }
    if("depuis" in champs){ if(!jourValide(champs.depuis) || champs.depuis>aujourdhui()) throw new Error("Vérifiez la date : elle ne peut pas être dans le futur."); d.depuis=champs.depuis; }
    if("relance" in champs){ if(champs.relance && (!jourValide(champs.relance) || champs.relance>aujourdhui())) throw new Error("Vérifiez la date de relance : elle ne peut pas être dans le futur."); d.relance=champs.relance||""; }
    if("montant" in champs){
      var m=montant(champs.montant);
      if(m==="" && String(champs.montant==null?"":champs.montant).trim()!=="") throw new Error("Montant non compris. Écrivez par exemple 1250 ou 1250,50.");
      d.montant=m;
    }
    if("note" in champs) d.note=texte(champs.note, 200);
    if("acompte" in champs){
      var ac=montant(champs.acompte);
      if(ac==="" && String(champs.acompte==null?"":champs.acompte).trim()!=="") throw new Error("Acompte non compris. Écrivez par exemple 300 ou 300,50.");
      if(ac!=="" && d.montant!=="" && ac>d.montant) throw new Error("L’acompte dépasse le montant du devis ("+dire(d.montant)+").");
      d.acompte=ac>0 ? ac : "";
    }
    if("regles" in champs) d.regles=reglesPropres(champs.regles);                 // sert à revenir en arrière
    if("regle" in champs){                                                         // un règlement reçu, ajouté aux autres
      var x=champs.regle||{}, somme=montant(x.s), jour=x.j||aujourdhui();
      if(MOYENS.indexOf(x.q)<0) throw new Error("Indiquez si le règlement est reçu au cabinet ou par virement.");
      if(!(somme>0)) throw new Error("Écrivez le montant reçu, par exemple 300 ou 300,50.");
      if(!jourValide(jour) || jour>aujourdhui()) throw new Error("Vérifiez la date : elle ne peut pas être dans le futur.");
      if(d.montant!=="" && cents(dejaRegle(d)+somme)>d.montant) throw new Error("Ce règlement dépasse ce qui reste à régler ("+dire(Math.max(0, cents(d.montant-dejaRegle(d))))+").");
      if(d.regles.length>=MAX_REGLES) throw new Error("Ce devis compte déjà "+MAX_REGLES+" règlements : retirez-en un avant d’en noter un autre.");
      d.regles=d.regles.concat([{ q:x.q, s:somme, j:jour }]);
    }
    if("rdv" in champs){
      if(champs.rdv && champs.rdv!==A_PRENDRE && (!jourValide(champs.rdv) || champs.rdv>aujourdhui())) throw new Error("Vérifiez la date du rendez-vous pris : elle ne peut pas être dans le futur.");
      d.rdv=d.etat==="accepte" ? (champs.rdv||"") : "";
    }
    if(JSON.stringify(d)!==avant){
      var vieux=JSON.parse(avant), t=Math.max(Date.now(), d.maj+1);
      PARTIES.forEach(function(k){ if(CHAMPS[k].some(function(c){ return JSON.stringify(d[c])!==JSON.stringify(vieux[c]); })) d.m[k]=t; });
      d.maj=t; poser(e);
    }
    return d;
  }
  /* Retirer une ligne du suivi. Le PDF rangé dans le dossier du patient n'est pas touché. */
  function retirer(id){
    var e=etat(), d=null; e.liste=e.liste.filter(function(x){ if(x.id===id){ d=x; return false; } return true; });
    if(!d) return null;
    e.retires[id]=Math.max(Date.now(), d.maj+1); poser(e);
    return d;
  }
  function remettre(d){
    d=propre(d); if(!d) return;
    var e=etat(); if(e.liste.some(function(x){ return x.id===d.id; })) return;
    d.maj=Math.max(Date.now(), (e.retires[d.id]||0)+1, d.maj+1); delete e.retires[d.id]; e.liste.push(d); poser(e);
  }

  /* ---------- lecture du suivi ---------- */
  function joursDepuis(jour, maintenant){ return Math.floor((new Date(iso(maintenant||Date.now())+"T12:00:00")-new Date(jour+"T12:00:00"))/JOUR); }
  /* Sans réponse depuis 15 jours (comptés depuis le devis, ou depuis la dernière relance). */
  function aRelancer(d, maintenant){ return d.etat==="presente" && joursDepuis(d.relance>d.depuis ? d.relance : d.depuis, maintenant)>=RELANCE; }
  /* ---------- l'argent et le rendez-vous d'un devis accepté ---------- */
  function dejaRegle(d){ return cents((d.regles||[]).reduce(function(t,x){ return t+x.s; }, 0)); }
  /* Ce qui reste à régler sur le devis ; "" si son montant n'est pas saisi. */
  function resteARegler(d){ return d.montant==="" ? "" : Math.max(0, cents(d.montant-dejaRegle(d))); }
  /* Ce qui manque encore à l'acompte convenu. 0 s'il n'y en a pas, ou s'il est réglé. */
  function acompteDu(d){ return (d.etat==="accepte" && d.acompte!=="") ? Math.max(0, cents(d.acompte-dejaRegle(d))) : 0; }
  /* L'acompte proposé à l'accord : 30 % du devis, à l'euro. "" si le montant n'est pas saisi. Toujours modifiable. */
  function acompteConseille(d){ return d.montant==="" ? "" : Math.max(1, Math.round(d.montant*PART_ACOMPTE)); }
  /* « À faire aujourd'hui » : un rendez-vous à prendre, un acompte attendu, une relance. Une tâche par devis et par raison. */
  function aFaire(maintenant){
    var rdv=[], acompte=[], relance=[];
    liste().forEach(function(d){
      if(d.etat==="accepte" && d.rdv===A_PRENDRE) rdv.push({ type:"rdv", d:d });
      if(acompteDu(d)>0) acompte.push({ type:"acompte", d:d, somme:acompteDu(d) });
      if(aRelancer(d, maintenant)) relance.push({ type:"relance", d:d, jours:joursDepuis(d.relance>d.depuis ? d.relance : d.depuis, maintenant) });
    });
    relance.sort(function(a,b){ return b.jours-a.jours; });
    return rdv.concat(acompte, relance);
  }
  /* Les devis REÇUS pendant un mois, et ce qu'ils sont devenus. Aucun nom ici : seulement des nombres. */
  function bilan(mois){
    var b={ mois:mois, recus:0, acceptes:0, refuses:0, attente:0, montantRecus:0, montantAcceptes:0, sansMontant:0 };
    liste().forEach(function(d){
      if(d.recu.slice(0,7)!==mois) return;
      b.recus++; if(d.montant==="") b.sansMontant++; else b.montantRecus+=d.montant;
      if(d.etat==="accepte"){ b.acceptes++; if(d.montant!=="") b.montantAcceptes+=d.montant; }
      else if(d.etat==="presente") b.attente++; else b.refuses++;
    });
    b.montantRecus=Math.round(b.montantRecus*100)/100; b.montantAcceptes=Math.round(b.montantAcceptes*100)/100;
    return b;
  }
  function chercher(mots){
    var n=norme(mots); if(!n) return liste();
    return liste().filter(function(d){ return norme(d.nom+d.prenom).indexOf(n)>=0 || norme(d.prenom+d.nom).indexOf(n)>=0 || norme(d.dossier)===n; });
  }

  /* ---------- le Connecteur ADIA de ce poste ----------
     « absent » : aucun Connecteur ne répond. « ancien » : il répond, mais ne reçoit pas les devis (avant la 0.7).
     « vide » : rien n'attend. « devis » : un devis confirmé attend, avec le nombre de ceux qui suivent. */
  async function demander(chemin, options){
    var derniere=null;
    for(var i=0;i<BASES.length;i++){
      try{ return await fetch(BASES[i]+chemin, options||{ cache:"no-store" }); }catch(e){ derniere=e; }
    }
    throw derniere||new Error("absent");
  }
  async function attendu(){
    var r; try{ r=await demander("/devis/courant"); }catch(e){ return { etat:"absent" }; }
    if(!r.ok) return { etat:"ancien" };
    var o; try{ o=await r.json(); }catch(e){ return { etat:"ancien" }; }
    if(!o || !o.present) return { etat:"vide", version:texte(o&&o.connector_version, 20) };
    var d={ id:String(o.id||""), recu:texte(o.received_at, 19), nom:texte(o.patient_last_name), prenom:texte(o.patient_first_name),
            dossier:texte(o.patient_folder_id, 40), logiciel:texte(o.source_software, 30), naissance:texte(o.patient_birth_date, 10), taille:+o.size||0 };
    if(!propre({ id:d.id, recu:d.recu, nom:d.nom, dossier:d.dossier, maj:1 })) return { etat:"illisible" };
    return { etat:"devis", devis:d, restants:Math.max(0, +o.remaining||0), version:texte(o.connector_version, 20) };
  }
  /* Le PDF qui attend dans le Connecteur, pour le regarder avant de le classer. */
  async function apercu(id){
    var r=await demander("/devis/pdf?id="+encodeURIComponent(id));
    if(!r.ok) throw new Error("Ce devis n’attend plus dans le Connecteur.");
    var b=await r.blob(); if(!b.size) throw new Error("Le devis reçu est vide.");
    return b.type==="application/pdf" ? b : new Blob([b], { type:"application/pdf" });
  }
  async function envoyer(chemin, corps){
    var r; try{ r=await demander(chemin, { method:"POST", cache:"no-store", headers:{ "Content-Type":"application/json" }, body:JSON.stringify(corps) }); }
    catch(e){ throw new Error("Connecteur ADIA non trouvé. Vérifiez qu’il est lancé sur ce poste, puis recommencez."); }
    var o={}; try{ o=await r.json(); }catch(e){}
    if(!r.ok || !o.ok) throw new Error(texte(o.error, 300) || "Ce devis n’attend plus dans le Connecteur. Il a peut-être déjà été classé depuis un autre onglet.");
    return o;
  }
  /* Classer : le Connecteur range le PDF dans le dossier du patient, puis l'efface de sa boîte ; la ligne de suivi est créée ici. */
  async function classer(devis){
    var o=await envoyer("/devis/classer", { id:devis.id });
    return ajouter(devis, texte(o.file, 160));
  }
  /* Mauvais patient : le devis retourne dans la fenêtre du Connecteur, sans patient, pour être confirmé de nouveau. */
  function renvoyer(id){ return envoyer("/devis/acquitter", { id:id, issue:"refuse" }); }

  /* ---------- le dossier « docpatient » de ce poste (le même que celui des plans) ---------- */
  function idb(){ return new Promise(function(res,rej){ var r=indexedDB.open("fiche-fs",1); r.onupgradeneeded=function(){ r.result.createObjectStore("h"); }; r.onsuccess=function(){ res(r.result); }; r.onerror=function(){ rej(r.error); }; }); }
  async function racine(){
    if(!possible) return null;
    try{ var db=await idb(); return await new Promise(function(res){ var t=db.transaction("h","readonly").objectStore("h").get("root"); t.onsuccess=function(){ res(t.result||null); }; t.onerror=function(){ res(null); }; }); }catch(e){ return null; }
  }
  async function permis(h, demanderAcces){
    var o={ mode:"readwrite" };
    if((await h.queryPermission(o))==="granted") return true;
    return demanderAcces ? (await h.requestPermission(o))==="granted" : false;
  }
  /* Le PDF déjà classé, relu dans le dossier du patient. null si ce poste n'a pas accès au dossier. */
  async function fichierClasse(d){
    if(!d || !d.fichier) return null;
    var h=await racine(); if(!h || !(await permis(h, true))) return null;
    try{ return await (await (await h.getDirectoryHandle(d.dossier)).getFileHandle(d.fichier)).getFile(); }
    catch(e){ throw new Error("Le fichier « "+d.fichier+" » n’est plus dans le dossier n° "+d.dossier+"."); }
  }

  /* ---------- le suivi commun aux postes ---------- */
  function partage(){ var s=lireJson(CLE_PARTAGE)||{}; return { actif:!!s.actif, poste:/^[a-z0-9]{6,40}$/.test(s.poste||"") ? s.poste : "" }; }
  /* Ce que disent les autres postes, fondu dans ce que ce poste garde. Rend true si quelque chose a changé ici. */
  function fusionner(fichiers){
    var e=etat(), parId={}, change=false, limite=iso(Date.now()-GARDE*JOUR), maintenant=Date.now();
    e.liste.forEach(function(d){ parId[d.id]=d; });
    fichiers.forEach(function(f){
      Object.keys((f && f.retires)||{}).forEach(function(id){
        var t=Math.min(+f.retires[id]||0, maintenant+5*60000); if(/^[0-9a-f]{32}$/.test(id) && t>(e.retires[id]||0)){ e.retires[id]=t; change=true; }
      });
    });
    fichiers.forEach(function(f){
      (Array.isArray(f && f.devis) ? f.devis : []).forEach(function(r){
        r=propre(r); if(!r || r.recu.slice(0,10)<limite) return;
        var ici=parId[r.id];
        if(!ici){ parId[r.id]=r; change=true; return; }
        PARTIES.forEach(function(k){
          if(r.m[k]>ici.m[k]){ CHAMPS[k].forEach(function(c){ ici[c]=r[c]; }); ici.m[k]=r.m[k]; change=true; }
        });
        if(r.maj>ici.maj){ ici.maj=r.maj; change=true; }
        if(!ici.fichier && r.fichier){ ici.fichier=r.fichier; change=true; }
      });
    });
    var garde=[]; Object.keys(parId).forEach(function(id){ var d=parId[id]; if((e.retires[id]||0)>=d.maj){ change=true; return; } garde.push(d); });
    Object.keys(e.retires).forEach(function(id){ if(e.retires[id]<maintenant-GARDE*JOUR) delete e.retires[id]; });
    if(change){ e.liste=garde; poser(e); }
    return change;
  }
  function contenu(){
    var e=etat(), limite=iso(Date.now()-GARDE*JOUR);
    return { format:FORMAT, version:1, poste:partage().poste, devis:e.liste.filter(function(d){ return d.recu.slice(0,10)>=limite; }), retires:e.retires };
  }
  var dit="", enCours=null, encore=false, dernierTexte=null, memoire={};
  async function echanger(demanderAcces){
    var s=partage();
    if(!s.actif || !s.poste) return { etat:dit="non", change:false };
    if(!possible) return { etat:dit="impossible", change:false };
    var h=await racine(); if(!h) return { etat:dit="choisir", change:false };
    try{
      if(!(await permis(h, demanderAcces))) return { etat:dit="autoriser", change:false };
      var d=await h.getDirectoryHandle(DOSSIER,{create:true}), moi="poste-"+s.poste+".json", fichiers=[], vieux=[], vus={};
      for await(var paire of d.entries()){
        var nom=paire[0], f=paire[1]; if(f.kind!=="file" || nom===moi || !/^poste-[a-z0-9]+\.json$/.test(nom)) continue;
        vus[nom]=1;
        try{
          var fi=await f.getFile(), cle=fi.lastModified+"|"+fi.size;
          if(!memoire[nom] || memoire[nom].cle!==cle){ var o=JSON.parse(await fi.text()); if(!o || o.format!==FORMAT) continue; memoire[nom]={ cle:cle, o:o }; }
          if(fi.lastModified<Date.now()-OUBLI*JOUR && !(memoire[nom].o.devis||[]).length) vieux.push(nom);      // poste disparu ET sans devis : son fichier ne sert plus
        }catch(x){ /* fichier en cours d'écriture : on garde ce qu'on en savait */ }
        if(memoire[nom]) fichiers.push(memoire[nom].o);
      }
      Object.keys(memoire).forEach(function(n){ if(!vus[n]) delete memoire[n]; });
      var change=fusionner(fichiers), c=contenu(), t=JSON.stringify(c);
      if(t!==dernierTexte){
        c.ecrit=new Date().toISOString();
        var w=await (await d.getFileHandle(moi,{create:true})).createWritable(); await w.write(JSON.stringify(c)); await w.close();
        dernierTexte=t;
      }
      for(var i=0;i<vieux.length;i++){ try{ await d.removeEntry(vieux[i]); }catch(x){} }
      return { etat:dit="oui", change:change, postes:fichiers.length };
    }catch(x){ return { etat:dit="panne", change:false, erreur:x }; }
  }
  /* Un seul échange à la fois ; une demande arrivée pendant ce temps est faite juste après. */
  function synchroniser(demanderAcces){
    if(enCours){ encore=true; return enCours; }
    enCours=echanger(demanderAcces).then(function(r){ enCours=null; if(encore){ encore=false; return synchroniser().then(function(r2){ r2.change=r2.change||r.change; return r2; }); } return r; });
    return enCours;
  }

  window.ADIADevisRecus={
    CLE:CLE, DOSSIER:DOSSIER, RELANCE:RELANCE, ETATS:ETATS, NOMS:NOMS,
    liste:liste, trouver:trouver, chercher:chercher, ajouter:ajouter, modifier:modifier, retirer:retirer, remettre:remettre,
    aRelancer:aRelancer, joursDepuis:joursDepuis, bilan:bilan, montant:montant,
    MOYENS:MOYENS, A_PRENDRE:A_PRENDRE, dejaRegle:dejaRegle, resteARegler:resteARegler, acompteDu:acompteDu, acompteConseille:acompteConseille, aFaire:aFaire,
    attendu:attendu, apercu:apercu, classer:classer, renvoyer:renvoyer, fichierClasse:fichierClasse,
    synchroniser:synchroniser, etatPartage:function(){ return dit; }
  };
})();
