/* ADIA Fiches — parcours unique : ce que le poste avait réglé dans les fiches d'implantologie
   (codes d'actes, alertes, matériel, implants favoris…) est repris dans les fiches du parcours unique.

   Une seule fois par poste, et seulement si ce poste travaillait en implantologie.
   On AJOUTE aux listes du parcours unique ce qui y manque ; rien n'y est remplacé ni retiré, et les
   réglages d'implantologie restent intacts pour les patients déjà commencés.
   La grille d'honoraires et les consignes ne sont pas copiées ici : le devis et les consignes lisent
   eux-mêmes celles d'implantologie tant que rien n'a été réglé dans les leurs. */
(function(){
  "use strict";
  var FAIT="adia-reprise-implanto-v1";
  function lire(c){ try{ return JSON.parse(localStorage.getItem(c)||"null"); }catch(e){ return null; } }
  function liste(c){ var a=lire(c); return (Array.isArray(a) && a.length) ? a : null; }
  function ecrire(c,o){ localStorage.setItem(c, JSON.stringify(o)); }
  function norme(t){ return String(t||"").normalize("NFD").replace(/[̀-ͯ]/g,"").toLowerCase().trim(); }
  function implantologie(){
    var ex=null; try{ ex=localStorage.getItem("adia-exercice-v1"); }catch(e){}
    if(ex==="implanto" || ex==="deux") return true;
    if(ex==="omni") return false;
    var g=lire("chir-devis-grille-v1"), p=lire("adia-patients-v1");
    return !!((g && Object.keys(g).length) || liste("bitton_acts") || liste("fiche-materiel-v1")
      || (p && Array.isArray(p.liste) && p.liste.some(function(x){ return x.exercice==="implanto"; })));
  }
  /* Ajoute à « ici » les éléments de « la » qui n'y sont pas encore. */
  function completer(ici, la, nom){
    var vus={}, out=ici.slice(); ici.forEach(function(x){ vus[norme(nom(x))]=1; });
    la.forEach(function(x){ var n=norme(nom(x)); if(n && !vus[n]){ vus[n]=1; out.push(x); } });
    return out;
  }
  function libelle(x){ return x && x.label; }
  function tel(x){ return x; }

  /* Listes d'origine : celles des pages, quand le poste n'a encore rien modifié. */
  var ACTES_OMNI=["dét","surf","compo","inlay","endo","RTE","IC","CCM","CCC","bridge","PAP","PAC","ext","imp","pilier","gouttière"];
  var ACTES_IMPLANTO=["exp","imp","impna","bprf","porcin","bovin","Biobank","pilier","cpri","bridge cpri","ccmi","bridge ccmi","découpe","séparer racines"];
  var ALERTES_PLAN=[["vitd","VIT D"],["tabac","TABAC"],["eliquis","ELIQUIS"],["xarelto","XARELTO"]].map(function(a){ return { key:a[0], label:a[1] }; });

  function reprendre(){
    if(localStorage.getItem(FAIT) || !implantologie()) return false;
    /* 1. le plan : codes d'actes et alertes ; le plan actuellement affiché porte sa propre copie de ces listes */
    var enPlace=lire("omni_plan_current"), planI=lire("bitton_fiche_current")||{};
    var actsI=liste("bitton_acts") || (Array.isArray(planI.actsList) && planI.actsList.length ? planI.actsList : ACTES_IMPLANTO);
    var acts=completer(liste("omni_plan_acts") || (enPlace && enPlace.actsList) || ACTES_OMNI, actsI, tel);
    ecrire("omni_plan_acts", acts);
    var alI=liste("bitton_alerts"), al=null;
    if(alI){ al=completer(liste("omni_plan_alerts") || (enPlace && enPlace.alertsList) || ALERTES_PLAN, alI, libelle); ecrire("omni_plan_alerts", al); }
    if(enPlace && enPlace.p){
      if(enPlace.actsList) enPlace.actsList=completer(enPlace.actsList, actsI, tel);
      if(al && enPlace.alertsList){ enPlace.alertsList=completer(enPlace.alertsList, alI, libelle); }
      ecrire("omni_plan_current", enPlace);
    }
    /* 2. la fiche d'intervention : seulement les listes que le cabinet a modifiées */
    [["fiche-alertes-v1","omni-alertes-v1"],["fiche-prf-v1","omni-prf-v1"]].forEach(function(c){
      var i=liste(c[0]); if(!i) return; var o=liste(c[1]); ecrire(c[1], o ? completer(o, i, libelle) : i);
    });
    var sys=liste("fiche-systemes-v1"); if(sys){ var so=liste("omni-systemes-v1"); ecrire("omni-systemes-v1", so ? completer(so, sys, tel) : sys); }
    var fav=liste("fiche-implants-favoris-v1"); if(fav) ecrire("omni-implants-favoris-v1", completer(liste("omni-implants-favoris-v1")||[], fav, function(f){ return f && [f.sys,f.spec,f.plat||"auto"].join("|"); }));
    /* 3. libellés du devis à prévoir, tailles de gants de la traçabilité : repris seulement s'il n'y en a pas encore */
    [["aprevoir-libelles-v1","omni-aprevoir-libelles-v1"],["adia-gants-v1","omni-gants-v1"]].forEach(function(c){
      var i=localStorage.getItem(c[0]); if(i!==null && localStorage.getItem(c[1])===null) localStorage.setItem(c[1], i);
    });
    localStorage.setItem(FAIT, new Date().toISOString());
    return true;
  }
  /* Le matériel d'implantologie (comblement, membranes, forets…) : groupes ajoutés à ceux du parcours unique,
     montrés quand un implant ou un acte de chirurgie est saisi. La fiche appelle ceci avec sa liste. */
  function materiel(modele){
    var CLE=FAIT+"-materiel"; if(localStorage.getItem(CLE) || !implantologie()) return null;
    var la=liste("fiche-materiel-v1") || MATERIEL;
    var out=modele.slice();
    la.forEach(function(g, n){
      var items=(g.items||[]).filter(function(it){ return it && it.label; }).map(function(it){ return { id:"ci_"+it.id, label:it.label, keys:(it.keys||[]).slice() }; });
      if(!items.length) return;
      var produit=/comblement|membrane|greffe|biomat|suture/i.test(g.title||"");
      out.push({ title:g.title||"Implantologie", type:produit?"produit":"materiel", disc:"Implantologie", items:items });
    });
    localStorage.setItem(CLE, "1");
    return out;
  }
  var MATERIEL=[
    { title:"Comblement", items:[{id:"creos025",label:"Creos 0,25"},{id:"creos05",label:"Creos 0,5"},{id:"purgo025",label:"Purgo 0,25"},{id:"purgo05",label:"Purgo 0,5"},{id:"gto",label:"GTO"},{id:"biobank",label:"Biobank"}] },
    { title:"Membrane", items:[{id:"txt200",label:"TXT-200"},{id:"creos1520",label:"Creos 15×20"},{id:"creos2530",label:"Creos 25×30"}] },
    { title:"Empreintes", items:[{id:"alv",label:"ALV"},{id:"wyart",label:"WYART"}] },
    { title:"Divers", items:[{id:"pilier",label:"pilier provisoire"},{id:"pins",label:"pins"},{id:"cangle",label:"contre-angle rouge"},{id:"piece",label:"pièce à main"},{id:"guide",label:"guide labo"},{id:"versah",label:"Forets Versah"}] }
  ];
  window.ADIAReprise={ reprendre:reprendre, materiel:materiel };
})();
