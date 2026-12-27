/* ADIA Fiches — la liste « Patients du jour » commune à plusieurs postes du cabinet.

   Elle passe par le dossier des patients du serveur (« docpatient »), déjà choisi sur le poste pour
   les plans. Rien ne passe par internet, et aucun serveur de plus n'est nécessaire.

   Dans « docpatient/_ADIA Patients du jour », CHAQUE poste n'écrit que SON fichier et lit ceux des
   autres : deux postes ne peuvent donc jamais s'écraser. Un fichier contient la liste (nom, heure,
   motif, n° de dossier…) et les étapes faites, jamais le plan ni la fiche : ceux-là restent dans le
   dossier du patient, comme avant.

   - Pour un même patient, la correction la plus récente gagne.
   - Le même rendez-vous saisi sur deux postes (même jour, même nom, même heure) ne fait qu'une ligne.
   - Un patient retiré sur un poste est retiré des autres, SAUF là où son plan ou sa fiche a été commencé.
   - Seuls les 30 derniers jours et les jours à venir circulent. */
(function(){
  "use strict";
  var P=window.ADIAPatients; if(!P) return;
  var CLE=P.CLE_PARTAGE, DOSSIER="_ADIA Patients du jour", FORMAT="adia-patients-du-jour";
  var JOUR=86400000, FENETRE=30, OUBLI=60;
  var CHAMPS=["nom","prenom","dossier","exercice","heure","motif","jour","praticien"];
  var possible=!!window.showDirectoryPicker;

  /* ---------- réglage du poste ---------- */
  function reglage(){ var s=null; try{ s=JSON.parse(localStorage.getItem(CLE)||"null"); }catch(e){} s=s||{}; s.retires=s.retires||{}; s.fusions=s.fusions||{}; s.ailleurs=s.ailleurs||{}; return s; }
  function garder(s){ localStorage.setItem(CLE, JSON.stringify(s)); }
  function actif(){ return !!reglage().actif; }
  function refuse(){ return reglage().actif===false; }      // arrêté sur ce poste, ou « je n'ai qu'un poste » : on n'insiste plus
  function allumer(){ var s=reglage(); s.actif=true; if(!s.poste) s.poste=Math.random().toString(36).slice(2,10)+Date.now().toString(36); garder(s); }

  /* ---------- dossier « docpatient » : le même que celui des plans ---------- */
  function idb(){ return new Promise(function(res,rej){ var r=indexedDB.open("fiche-fs",1); r.onupgradeneeded=function(){ r.result.createObjectStore("h"); }; r.onsuccess=function(){ res(r.result); }; r.onerror=function(){ rej(r.error); }; }); }
  async function racine(){
    if(!possible) return null;
    try{ var db=await idb(); return await new Promise(function(res){ var t=db.transaction("h","readonly").objectStore("h").get("root"); t.onsuccess=function(){ res(t.result||null); }; t.onerror=function(){ res(null); }; }); }catch(e){ return null; }
  }
  async function choisirRacine(){
    var h=await window.showDirectoryPicker({ mode:"readwrite", id:"adia-docpatient" }), db=await idb();
    await new Promise(function(res,rej){ var t=db.transaction("h","readwrite").objectStore("h").put(h,"root"); t.onsuccess=function(){ res(); }; t.onerror=function(){ rej(t.error); }; });
    return h;
  }
  async function permis(h, demander){
    var o={ mode:"readwrite" };
    if((await h.queryPermission(o))==="granted") return true;
    return demander ? (await h.requestPermission(o))==="granted" : false;
  }
  async function lireFichier(d, nom){ return JSON.parse(await (await (await d.getFileHandle(nom)).getFile()).text()); }
  async function ecrireFichier(d, nom, texte){ var w=await (await d.getFileHandle(nom,{create:true})).createWritable(); await w.write(texte); await w.close(); }

  /* ---------- petits outils ---------- */
  function iso(t){ var d=new Date(t); return d.getFullYear()+"-"+("0"+(d.getMonth()+1)).slice(-2)+"-"+("0"+d.getDate()).slice(-2); }
  function limite(){ return iso(Date.now()-FENETRE*JOUR); }
  function norme(t){ return String(t||"").normalize("NFD").replace(/[\u0300-\u036f]/g,"").replace(/[^A-Za-z0-9]+/g,"").toUpperCase(); }
  function praticiens(){ try{ return ADIAPraticiens.liste(); }catch(e){ return []; } }
  function nomPrat(id){ var n=""; praticiens().forEach(function(x){ if(x.id===id) n=x.nom; }); return n; }
  function idPrat(nom){ var i="", n=norme(nom); if(n) praticiens().forEach(function(x){ if(norme(x.nom)===n) i=x.id; }); return i; }
  /* « Dr Élie N. » ici, « Dr ELIE N. » là-bas : même praticien, on garde l'écriture reçue pour ne pas se renvoyer la correction sans fin. */
  function quiSoigne(p){ var n=nomPrat(p.praticien), r=p.praticienNom||""; return (n && norme(n)!==norme(r)) ? n : (r||n); }
  /* Ce qui circule d'un patient. Le praticien voyage par son nom : son numéro interne change d'un poste à l'autre. */
  function vue(p){ return { nom:p.nom||"", prenom:p.prenom||"", dossier:p.dossier||"", exercice:p.exercice, heure:p.heure||"", motif:p.motif||"", jour:p.jour||"", praticien:quiSoigne(p), fiches:p.fiches||"" }; }
  /* Les fiches choisies s'ajoutent à la signature seulement s'il y en a : les patients d'avant ne sont pas redatés pour rien. */
  function signe(v){ return JSON.stringify(CHAMPS.map(function(c){ return v[c]||""; }))+(v.fiches ? "|"+v.fiches : ""); }
  /* Un fichier du dossier n'est jamais pris tel quel : chaque valeur est contrôlée. */
  function propre(r){
    if(!r || typeof r.pid!=="string" || !/^pt[a-z0-9]{4,40}$/.test(r.pid) || !(r.maj>0)) return null;
    var v={ pid:r.pid, maj:Math.min(+r.maj, Date.now()+5*60000) };
    CHAMPS.forEach(function(c){ v[c]=String(r[c]==null?"":r[c]).trim().slice(0,200); });
    if(!v.nom || !/^\d{4}-\d\d-\d\d$/.test(v.jour)) return null;
    if(v.heure && !/^\d\d:\d\d$/.test(v.heure)) v.heure="";
    v.exercice=v.exercice==="implanto"?"implanto":"omni";
    if(typeof r.fiches==="string") v.fiches=P.propresFiches(r.fiches);      // absent : poste pas encore à jour, qui ne connaît pas ce choix
    return v;
  }
  function suivre(fusions, pid){ var n=0; while(fusions[pid] && n++<20) pid=fusions[pid][0]; return pid; }
  function memeRendezVous(a, b){
    if(a.jour!==b.jour || a.exercice!==b.exercice) return false;
    if(a.heure && b.heure && a.heure!==b.heure) return false;
    if(a.dossier && b.dossier) return a.dossier===b.dossier;
    return norme(a.nom+a.prenom)===norme(b.nom+b.prenom);
  }

  /* ---------- fusion : sans aucune attente, pour que rien ne change sous nos pieds ---------- */
  function fusionner(fichiers){
    var s=reglage(), lim=limite(), maintenant=Date.now(), change=false;
    fichiers.forEach(function(f){ Object.keys(f.fusions||{}).forEach(function(k){ var x=f.fusions[k]; if(Array.isArray(x) && typeof x[0]==="string" && x[0]<k && !s.fusions[k]) s.fusions[k]=[x[0], +x[1]||maintenant]; }); });

    /* 1. les patients de ce poste : ce qui a changé depuis la dernière fois est daté de maintenant */
    function dater(){
      var e=P.etat(), touche=false;
      e.liste.forEach(function(p){
        var pid=suivre(s.fusions, p.pid||p.id); if(p.pid!==pid){ p.pid=pid; touche=true; }
        var g=signe(vue(p)); if(p.sig!==g){ p.maj=Math.max(maintenant, (p.maj||0)+1); p.sig=g; touche=true; }
      });
      if(touche) P.poser(e);
      return e;
    }
    var e=dater(), parPid={}; e.liste.forEach(function(p){ if(!parPid[p.pid] || p.cles) parPid[p.pid]=p; });

    /* 2. ce que disent les autres postes */
    var recus={}, retires={};
    function noterRetrait(pid, t){ pid=suivre(s.fusions, pid); t=+t||0; if(t>(retires[pid]||0)) retires[pid]=t; }
    Object.keys(s.retires).forEach(function(k){ noterRetrait(k, s.retires[k]); });
    fichiers.forEach(function(f){
      Object.keys(f.retires||{}).forEach(function(k){ noterRetrait(k, Math.min(+f.retires[k]||0, maintenant+5*60000)); });
      (Array.isArray(f.patients)?f.patients:[]).forEach(function(r){
        r=propre(r); if(!r || r.jour<lim) return; r.pid=suivre(s.fusions, r.pid);
        if(!recus[r.pid] || r.maj>recus[r.pid].maj) recus[r.pid]=r;
      });
    });

    function noter(id, champs){ var x=P.etat(); x.liste.forEach(function(p){ if(p.id===id) Object.keys(champs).forEach(function(k){ p[k]=champs[k]; }); }); P.poser(x); }
    function entame(p){ return !!p.reserve || P.avancement(p).some(function(d){ return d.entame || (d.fait && !d.ailleurs && (d.id==="plan"||d.id==="fiche")); }); }
    var entameAilleurs={};
    fichiers.forEach(function(f){ Object.keys(f.faits||{}).forEach(function(k){ if(Array.isArray(f.faits[k]) && (f.faits[k].indexOf("plan")>=0 || f.faits[k].indexOf("fiche")>=0)) entameAilleurs[suivre(s.fusions,k)]=1; }); });
    function appliquer(p, r, maj){
      var d={ nom:r.nom, prenom:r.prenom, dossier:r.dossier, heure:r.heure, motif:r.motif, jour:r.jour, exercice:r.exercice };
      if(r.fiches!==undefined) d.fiches=r.fiches;
      /* Patient déjà commencé ici, passé au parcours unique (ou l'inverse) sur un poste qui n'avait rien fait : l'exercice d'ici l'emporte, et on le redit aux autres. */
      if(r.exercice!==p.exercice && entame(p) && !entameAilleurs[p.pid]){ d.exercice=p.exercice; maj=maintenant; }
      try{
        P.modifier(p.id, d);
        noter(p.id, { praticien:idPrat(r.praticien), praticienNom:r.praticien, maj:maj, sig:d.exercice===r.exercice ? signe(r) : "" });
      }catch(x){ noter(p.id, { seul:"garde" }); }            // ex. exercice changé ailleurs alors qu'un plan existe ici : ce poste garde le sien, sans le partager
      change=true;
    }
    Object.keys(recus).forEach(function(pid){
      var r=recus[pid], p=parPid[pid];
      if((retires[pid]||0)>=r.maj) return;
      if(p){
        if(p.seul==="retire"){ noter(p.id, { seul:"" }); p.seul=""; }       // retiré ailleurs, puis remis
        if(!p.seul && r.maj>p.maj && signe(r)!==p.sig) appliquer(p, r, r.maj);
        else if(!p.seul && r.maj>p.maj) noter(p.id, { maj:r.maj });
        return;
      }
      /* même rendez-vous déjà saisi ici sous un autre numéro : une seule ligne, sous le plus petit des deux numéros */
      var jumeau=null; Object.keys(parPid).forEach(function(k){ var q=parPid[k]; if(!jumeau && !q.seul && !recus[k] && memeRendezVous(vue(q), r)) jumeau=q; });
      if(jumeau){
        var a=jumeau.pid<pid ? jumeau.pid : pid, b=a===pid ? jumeau.pid : pid;
        s.fusions[b]=[a, maintenant];
        var v=vue(jumeau), recent=r.maj>jumeau.maj ? r : v, autre=recent===r ? v : r, m={};
        CHAMPS.concat(["fiches"]).forEach(function(c){ m[c]=recent[c]||autre[c]||""; });
        delete parPid[jumeau.pid]; parPid[a]=jumeau; noter(jumeau.id, { pid:a }); jumeau.pid=a;
        if(signe(m)!==jumeau.sig) appliquer(jumeau, m, signe(m)===signe(r) ? r.maj : maintenant);
        change=true; return;
      }
      try{
        var n=P.ajouter({ nom:r.nom, prenom:r.prenom, dossier:r.dossier, exercice:r.exercice, heure:r.heure, motif:r.motif, jour:r.jour, fiches:r.fiches||"", origine:"partage", praticien:idPrat(r.praticien) });
        noter(n.id, { pid:pid, praticienNom:r.praticien, maj:r.maj, sig:signe(r) }); change=true;
      }catch(x){}
    });

    /* 3. les retraits faits ailleurs */
    P.etat().liste.forEach(function(p){
      var t=retires[p.pid]||0; if(!t || p.seul || t<p.maj) return;
      if(recus[p.pid] && recus[p.pid].maj>t) return;
      if(P.commence(p.id)) noter(p.id, { seul:"retire" });     // un travail existe sur ce poste : on ne l'efface jamais à distance
      else P.retirer(p.id, true);
      change=true;
    });

    /* 4. les étapes faites sur les autres postes */
    var ailleurs={};
    fichiers.forEach(function(f){ Object.keys(f.faits||{}).forEach(function(k){
      if(!Array.isArray(f.faits[k])) return; var pid=suivre(s.fusions, k), o=ailleurs[pid]=ailleurs[pid]||[];
      f.faits[k].forEach(function(d){ d=String(d).slice(0,30); if(o.indexOf(d)<0) o.push(d); });
    }); });
    var s2=reglage();                                          // les retraits ont pu y écrire
    if(JSON.stringify(s2.ailleurs)!==JSON.stringify(ailleurs)) change=true;
    s2.ailleurs=ailleurs; s2.fusions=s.fusions;
    Object.keys(s2.fusions).forEach(function(k){ if(s2.fusions[k][1]<maintenant-OUBLI*JOUR) delete s2.fusions[k]; });
    Object.keys(s2.retires).forEach(function(k){ if(s2.retires[k]<maintenant-OUBLI*JOUR) delete s2.retires[k]; });
    garder(s2);
    dater();
    return change;
  }

  /* ---------- le fichier de ce poste ---------- */
  function contenu(){
    var s=reglage(), lim=limite(), o={ format:FORMAT, version:1, poste:s.poste, patients:[], retires:s.retires, fusions:s.fusions, faits:{} };
    P.etat().liste.forEach(function(p){
      if(p.seul || !p.pid || !p.nom || !(p.jour>=lim)) return;
      var v=vue(p); v.pid=p.pid; v.maj=p.maj; o.patients.push(v);
      var f=P.avancement(p).filter(function(d){ return d.fait && !d.ailleurs; }).map(function(d){ return d.id; });
      if(f.length) o.faits[p.pid]=f;
    });
    return o;
  }

  var etat="", enCours=null, encore=false, dernierTexte=null, memoire={};
  function dit(){ return etat; }
  async function echanger(demander){
    if(!actif()) return { etat:etat="non", change:false };
    if(!possible) return { etat:etat="impossible", change:false };
    var h=await racine(); if(!h) return { etat:etat="choisir", change:false };
    try{
      if(!(await permis(h, demander))) return { etat:etat="autoriser", change:false };
      var d=await h.getDirectoryHandle(DOSSIER,{create:true}), moi="poste-"+reglage().poste+".json", fichiers=[], vieux=[], vus={};
      for await(var paire of d.entries()){
        var nom=paire[0], f=paire[1]; if(f.kind!=="file" || nom===moi || !/^poste-[a-z0-9]+\.json$/.test(nom)) continue;
        vus[nom]=1;
        try{
          var fi=await f.getFile(), cle=fi.lastModified+"|"+fi.size;
          if(!memoire[nom] || memoire[nom].cle!==cle){ var o=JSON.parse(await fi.text()); if(!o || o.format!==FORMAT) continue; memoire[nom]={ cle:cle, o:o }; }
          if(fi.lastModified<Date.now()-OUBLI*JOUR) vieux.push(nom);
        }catch(x){ /* fichier en cours d'écriture : on garde ce qu'on en savait, on relira au prochain tour */ }
        if(memoire[nom]) fichiers.push(memoire[nom].o);
      }
      Object.keys(memoire).forEach(function(n){ if(!vus[n]) delete memoire[n]; });
      if(!actif()) return { etat:etat="non", change:false };
      var change=fusionner(fichiers), c=contenu(), texte=JSON.stringify(c);
      if(texte!==dernierTexte){ c.ecrit=new Date().toISOString(); await ecrireFichier(d, moi, JSON.stringify(c)); dernierTexte=texte; }
      for(var i=0;i<vieux.length;i++){ try{ await d.removeEntry(vieux[i]); }catch(x){} }      // poste disparu depuis deux mois : son fichier ne sert plus
      return { etat:etat="oui", change:change, postes:fichiers.length };
    }catch(x){ return { etat:etat="panne", change:false, erreur:x }; }
  }
  /* Un seul échange à la fois ; une demande arrivée pendant ce temps est faite juste après. */
  function synchroniser(demander){
    if(enCours){ encore=true; return enCours; }
    enCours=echanger(demander).then(function(r){ enCours=null; if(encore){ encore=false; return synchroniser().then(function(r2){ r2.change=r2.change||r.change; return r2; }); } return r; });
    return enCours;
  }

  /* Les postes d'un même cabinet partagent d'office : dès que « docpatient » est choisi sur le poste (pour un plan,
     par exemple), la liste circule, sans réglage. Seul un arrêt demandé sur ce poste l'empêche. */
  async function demarrer(){
    if(!possible || actif() || refuse()) return false;
    if(!(await racine())) return false;
    allumer(); return true;
  }
  async function activer(changer){
    if(!possible) throw new Error("Ce navigateur ne sait pas lire un dossier du serveur. Utilisez Chrome ou Edge sur un ordinateur.");
    var h=changer ? null : await racine(); if(!h) h=await choisirRacine();
    if(!(await permis(h, true))) throw new Error("L’accès au dossier « "+(h.name||"docpatient")+" » n’a pas été autorisé.");
    allumer();
    dernierTexte=null; memoire={};
    return synchroniser();
  }
  async function arreter(){
    var s=reglage(), moi="poste-"+s.poste+".json"; s.actif=false; s.ailleurs={}; garder(s); etat="non"; dernierTexte=null;
    if(enCours) await enCours;
    try{ var h=await racine(); if(h && await permis(h, false)) await (await h.getDirectoryHandle(DOSSIER)).removeEntry(moi); }catch(e){}
  }
  async function nomDossier(){ var h=await racine(); return h ? h.name : ""; }

  /* ---------- ouvrir un patient dont le plan a été commencé sur un autre poste ----------
     Le plan et la fiche sont dans son dossier : on les reprend AVANT d'ouvrir, si ce poste n'a encore rien
     pour lui. Sinon le devis partirait d'un plan vide, et le plan annoncerait un conflit sans objet. */
  var FICHIERS={
    implanto:{ plan:"ADIA-plan-de-traitement.json", fiche:"ADIA-fiche-intervention.json", vu:{ plan:"adia-srv-", fiche:"adia-srv-" } },
    omni:{ plan:"ADIA-plan-omnipratique.json", fiche:"ADIA-fiche-omnipratique.json", vu:{ plan:"adia-srv-omniplan-", fiche:"adia-srv-omni-" } }
  };
  async function reprendre(id){
    var p=null; P.etat().liste.forEach(function(x){ if(x.id===id) p=x; });
    if(!p || !p.dossier || p.reserve) return {};
    var lu={}, F=FICHIERS[p.exercice];
    try{
      var h=await racine(); if(!h || !(await permis(h, true))) return {};
      var d=await h.getDirectoryHandle(p.dossier);
      for(var quoi of ["plan","fiche"]){ try{ var o=await lireFichier(d, F[quoi]); if(o && o.donnees && typeof o.donnees==="object") lu[quoi]=o; }catch(x){} }
    }catch(x){ return {}; }
    if(!lu.plan && !lu.fiche) return {};
    var r=P.accueillir(id, lu.plan&&lu.plan.donnees, lu.fiche&&lu.fiche.donnees);
    if(r.autre) return { autre:r.autre };
    ["plan","fiche"].forEach(function(quoi){
      if(!r[quoi]) return; var c=F.vu[quoi]+p.dossier, t=String(lu[quoi].enregistre||"");
      try{ if(t>(sessionStorage.getItem(c)||"")) sessionStorage.setItem(c, t); }catch(x){}
    });
    return { repris:!!(r.plan||r.fiche) };
  }

  window.ADIAPartage={ possible:possible, actif:actif, refuse:refuse, demarrer:demarrer, activer:activer, arreter:arreter, synchroniser:synchroniser, etat:dit, nomDossier:nomDossier, reprendre:reprendre, DOSSIER:DOSSIER };
})();
