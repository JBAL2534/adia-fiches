/* ADIA Fiches — plusieurs patients sur le poste (maquette du tableau de bord).

   Les fiches ne connaissent qu'UN patient « en cours » par exercice : elles lisent et
   écrivent toujours aux mêmes places du navigateur (plan, fiche d'intervention…).
   On ne touche pas à cela. Ce fichier tient, à côté, une LISTE de patients :
     - ouvrir un patient = ranger dans la liste celui qui occupait les places,
       puis recopier à ces places le plan et la fiche du patient choisi ;
     - revenir au tableau de bord = ranger de nouveau.
   Les fiches fonctionnent donc exactement comme avant, sans modification.

   Les devis, consignes, passeports, fiches de laboratoire et traçabilités rangent déjà
   leurs saisies patient par patient : ils n'ont pas besoin d'être déplacés.

   Tout reste dans le navigateur de ce poste. Rien n'est envoyé. */
(function(){
  "use strict";
  var CLE="adia-patients-v1", CLE_PARTAGE="adia-partage-v1", CLE_FICHES="adia-fiches-choisies-v1";      // le second : liste commune à plusieurs postes (partage.js)
  var EXERCICES={
    implanto:{ nom:"Implantologie", plan:"bitton_fiche_current", fiche:"fiche-intervention-v1", passage:"adia-fiches-handoff-v1",
      places:["bitton_fiche_current","fiche-intervention-v1","fiche-intervention-implants-v1","fiche-intervention-customs-v1","adia-fiches-handoff-v1"],
      proprietaires:["adia-srv-proprietaire","adia-srv-plan-proprietaire"],
      listes:{ actsList:"bitton_acts", correspondents:"bitton_correspondents" },
      docs:[
        { id:"plan", page:"plan-de-traitement.html", titre:"Plan de traitement" },
        { id:"devis", page:"devis-chirurgie.html", titre:"Devis", parPlan:"chir-devis-v1" },
        { id:"aprevoir", page:"devis-a-prevoir.html", titre:"Devis prothétique à prévoir", parPlan:"aprevoir-v1" },
        { id:"fiche", page:"fiche-intervention.html", titre:"Fiche d’intervention" },
        { id:"consignes", page:"consignes-chirurgie.html", titre:"Consignes au patient", parFiche:"chir-consignes-v1" },
        { id:"liaison", page:"liaison-prothese.html", titre:"Fiche de liaison prothèse", apresFiche:true },
        { id:"passeport", page:"passeport-implantaire.html", titre:"Passeport implantaire", parFiche:"adia-passeport-v1" },
        { id:"tracabilite", page:"tracabilite.html", titre:"Traçabilité", parFiche:"adia-tracabilite-v1" }
      ] },
    omni:{ nom:"Omnipratique", plan:"omni_plan_current", fiche:"omni-fiche-v1", passage:"adia-omni-handoff-v1",
      places:["omni_plan_current","omni-fiche-v1","omni-fiche-implants-v1","omni-fiche-customs-v1","omni-fiche-actes-v1","adia-omni-handoff-v1"],
      proprietaires:["adia-srv-omni-proprietaire","adia-srv-omniplan-proprietaire"],
      listes:{ actsList:"omni_plan_acts", correspondents:"bitton_correspondents" },
      docs:[
        { id:"plan", page:"plan-omnipratique.html", titre:"Plan de traitement" },
        { id:"devis", page:"devis-omnipratique.html", titre:"Devis", parPlan:"omni-devis-v1" },
        { id:"aprevoir", page:"devis-a-prevoir.html?profil=omni", titre:"Devis prothétique à prévoir", parPlan:"omni-aprevoir-v1" },
        { id:"fiche", page:"fiche-omnipratique.html", titre:"Fiche d’intervention" },
        { id:"labo", page:"labo-omnipratique.html", titre:"Fiche de laboratoire", parFiche:"omni-labo-v1" },
        { id:"consignes", page:"consignes-omnipratique.html", titre:"Consignes au patient", parFiche:"omni-consignes-v1" },
        { id:"tracabilite", page:"tracabilite-omnipratique.html", titre:"Traçabilité", parFiche:"omni-tracabilite-v1" }
      ],
      /* Implantologie : ces deux documents s'ajoutent d'eux-mêmes dès qu'un implant est saisi ; on peut aussi les cocher. */
      enPlus:[
        { id:"liaison", page:"liaison-prothese.html?profil=omni", titre:"Fiche de liaison prothèse", apresFiche:true },
        { id:"passeport", page:"passeport-implantaire.html?profil=omni", titre:"Passeport implantaire", parFiche:"adia-passeport-v1" }
      ] }
  };

  /* ---------- fiches choisies pour un patient (parcours unique) ----------
     Rangées en texte, « plan,devis,fiche » ; vide = les sept fiches du parcours.
     Un document bâti sur un autre l'entraîne : pas de devis sans plan, pas de traçabilité sans fiche d'intervention. */
  var BESOIN={ devis:"plan", aprevoir:"plan", labo:"fiche", consignes:"fiche", tracabilite:"fiche", liaison:"fiche", passeport:"fiche" };
  var TOUS=EXERCICES.omni.docs.concat(EXERCICES.omni.enPlus), BASE=EXERCICES.omni.docs.map(function(d){ return d.id; });
  function propresFiches(v){
    var o={}; (Array.isArray(v) ? v : String(v||"").split(",")).forEach(function(i){ i=String(i).trim(); if(TOUS.some(function(d){ return d.id===i; })){ o[i]=1; if(BESOIN[i]) o[BESOIN[i]]=1; } });
    var t=TOUS.map(function(d){ return d.id; }).filter(function(i){ return o[i]; }).join(",");
    return t===BASE.join(",") ? "" : t;
  }
  function fichesParDefaut(){ return propresFiches(lire(CLE_FICHES)); }
  function garderParDefaut(v){ v=propresFiches(v); if(v) localStorage.setItem(CLE_FICHES, v); else localStorage.removeItem(CLE_FICHES); }

  function lire(c){ try{ return localStorage.getItem(c); }catch(e){ return null; } }
  function json(c){ try{ return JSON.parse(lire(c)||"null"); }catch(e){ return null; } }
  function slug(s){ return String(s||"").normalize("NFD").replace(/[̀-ͯ]/g,"").replace(/[^A-Za-z0-9]+/g,"_").replace(/^_+|_+$/g,""); }   // même règle que fiches-commun.js
  function norme(s){ return slug(s).toUpperCase(); }
  function aujourdhui(){ var d=new Date(); return d.getFullYear()+"-"+("0"+(d.getMonth()+1)).slice(-2)+"-"+("0"+d.getDate()).slice(-2); }
  /* Le praticien en service sur ce poste (aucun tant que le poste n'a qu'un praticien). */
  function praticienActif(){ var e=json("adia-praticiens-v1"); return (e && Array.isArray(e.liste) && e.liste.length>1 && e.actif) ? String(e.actif) : ""; }
  function nouvelId(){ return "pt"+Date.now().toString(36)+Math.random().toString(36).slice(2,6); }

  function etat(){
    var e=json(CLE);
    if(!e || !Array.isArray(e.liste)) e={ version:1, actif:{}, liste:[] };
    e.actif=e.actif||{};
    return e;
  }
  function poser(e){ localStorage.setItem(CLE, JSON.stringify(e)); }
  function trouver(e, id){ for(var i=0;i<e.liste.length;i++) if(e.liste[i].id===id) return e.liste[i]; return null; }
  function nomComplet(p){ return [p.nom, p.prenom].filter(Boolean).join(" ").trim(); }

  /* ---------- ce qui occupe les places des fiches ---------- */
  function photo(ex){ var o={}; EXERCICES[ex].places.forEach(function(c){ var v=lire(c); if(v!==null) o[c]=v; }); return o; }
  function planDe(cles, ex){ try{ return JSON.parse((cles||{})[EXERCICES[ex].plan]||"null"); }catch(e){ return null; } }
  function ficheDe(cles, ex){ try{ return JSON.parse((cles||{})[EXERCICES[ex].fiche]||"null"); }catch(e){ return null; } }
  function rempli(plan){ return !!(plan && (Object.keys(plan.teeth||{}).length || (plan.sessions||[]).some(function(s){ return String((s&&s.actes)||"").trim(); }))); }
  function ficheRemplie(cles, ex){
    var E=EXERCICES[ex], fi=ficheDe(cles, ex), passage=null, implants=null;
    try{ passage=JSON.parse((cles||{})[E.passage]||"null"); }catch(e){}
    try{ implants=JSON.parse((cles||{})[E.fiche.replace(/-v1$/,"-implants-v1")]||"null"); }catch(e){}
    return !!(passage && (passage.nom||passage.dossier)) || !!(fi && (String(fi.date||"").trim() || String(fi.description||"").trim()))
        || !!(Array.isArray(implants) && implants.length);
  }
  /* Pour la coche verte : le nom et le n° de dossier, déposés dès l'ouverture, ne font pas une fiche remplie.
     (« ficheRemplie », plus prudente, reste la règle pour ne rien écraser.) */
  function ficheRenseignee(cles, ex){
    var E=EXERCICES[ex], fi=ficheDe(cles, ex)||{}, pa=null, a=null, i=null;
    function l(c){ try{ return JSON.parse((cles||{})[c]||"null"); }catch(e){ return null; } }
    function plein(t){ return Array.isArray(t) && t.length>0; }
    pa=l(E.passage)||{}; a=l(E.fiche.replace(/-v1$/,"-actes-v1")); i=l(E.fiche.replace(/-v1$/,"-implants-v1"));
    return !!(String(fi.date||pa.date||"").trim() || String(fi.description||pa.description||"").trim() || pa.avulsion)
        || plein(a) || plein(i) || plein(pa.actes) || plein(pa.implants) || plein(pa.materiel) || plein(pa.prf);
  }
  /* Prévient les autres fenêtres que ce qui occupe les places a changé (acces.js : « Une fenêtre = un patient »). */
  function changerRepere(ex){ localStorage.setItem("adia-place-"+ex, Date.now().toString(36)+Math.random().toString(36).slice(2,6)); }
  function identite(cles, ex){
    var pl=planDe(cles, ex), fi=ficheDe(cles, ex), p=(pl&&pl.p)||{};
    var nom=String(p.nom||"").trim(), dossier=String(p.dossier||"").trim();
    if(!nom && fi) nom=[fi.nom, fi.prenom].filter(Boolean).join(" ").trim();
    if(!dossier && fi) dossier=String(fi.dossier||"").trim();
    return { nom:nom, dossier:dossier };
  }
  /* Ce qui est aux places des fiches est-il bien le patient p ? */
  function estLui(p, cles, ex){
    var id=identite(cles, ex);
    if(!id.nom && !id.dossier) return "vide";
    if(p.dossier && id.dossier) return p.dossier===id.dossier ? "oui" : "non";
    var a=norme(nomComplet(p)), b=norme(id.nom);
    if(a && a===b) return "oui";
    /* Un même nom de famille ne suffit pas (deux patients d'une même famille) : sans n° de dossier,
       seul le nom complet identique, ou un plan identique sous un nom corrigé, désigne le même patient. */
    var avant=planDe(p.cles, ex), apres=planDe(cles, ex);
    if(rempli(avant) && JSON.stringify(avant.teeth)===JSON.stringify(apres&&apres.teeth)) return "oui";   // même plan, nom corrigé
    return "non";
  }

  /* Le n° de dossier a été changé dans le plan (ou dans la fiche) seulement : le plan est à un patient, la fiche à un autre.
     Chacun reprend la sienne, à sa place dans la liste et à l'écran. Rend ce qui occupe les places ensuite. */
  function separer(ex, e){
    var E=EXERCICES[ex], cles=photo(ex), pl=planDe(cles, ex), fi=ficheDe(cles, ex);
    var dp=String((pl&&pl.p&&pl.p.dossier)||"").trim(), df=String((fi&&fi.dossier)||"").trim();
    if(!dp || !df || dp===df) return cles;
    function qui(d){ var q=null; e.liste.forEach(function(p){ if(p.exercice===ex && p.dossier===d && (!q || p.id===e.actif[ex])) q=p; }); return q; }
    var deLaFiche=qui(df), duPlan=qui(dp), autres=E.places.filter(function(c){ return c!==E.plan; });
    if(!deLaFiche){
      deLaFiche={ id:nouvelId(), nom:String(fi.nom||"").trim()||"Dossier "+df, prenom:String(fi.prenom||"").trim(), dossier:df, exercice:ex, heure:"", motif:"", fiches:(ex==="omni" ? fichesParDefaut() : ""),
        jour:aujourdhui(), origine:"fiches", praticien:praticienActif(), cree:Date.now(), modifie:Date.now(), cles:null };
      e.liste.push(deLaFiche);
    }
    var siennes=(deLaFiche.cles && deLaFiche.cles[E.plan]) ? deLaFiche.cles : clesNeuves(deLaFiche, ex);
    autres.forEach(function(c){ if(typeof cles[c]==="string") siennes[c]=cles[c]; else delete siennes[c]; });
    deLaFiche.cles=siennes; deLaFiche.modifie=Date.now();
    var base=(duPlan && duPlan.cles) || {}, neuve={ nom:String(pl.p.nom||"").trim(), prenom:"", dossier:dp };
    if(duPlan){ neuve.nom=duPlan.nom; neuve.prenom=duPlan.prenom; }
    poser(e);                    // la fiche est à l'abri chez son patient avant de quitter les places
    changerRepere(ex);
    autres.forEach(function(c){
      var v=base[c]; if(typeof v!=="string" && c===E.fiche) v=JSON.stringify(neuve);
      if(typeof v==="string") localStorage.setItem(c, v); else localStorage.removeItem(c);
    });
    localStorage.setItem(E.proprietaires[0], dp);
    return photo(ex);
  }
  /* Pendant la saisie : la copie du patient en service suit, pour que rien ne se perde si l'on change de patient dans une fiche.
     Seulement si le plan ET la fiche sont bien les siens ; aucun patient n'est créé ici. */
  function garder(ex){
    var e=etat(), p=trouver(e, e.actif[ex]); if(!p || p.reserve) return;
    var cles=photo(ex), fi=ficheDe(cles, ex)||{}, pl=planDe(cles, ex);
    if(!pl || !pl.p || estLui(p, cles, ex)!=="oui") return;
    if(String(fi.dossier||"").trim()!==String(pl.p.dossier||"").trim()) return;
    if(p.cles && JSON.stringify(p.cles)===JSON.stringify(cles)) return;
    p.cles=cles; p.modifie=Date.now(); poser(e);
  }

  /* Range dans la liste ce qui occupe les places d'un exercice.
     - c'est le patient en service : sa copie est mise à jour ;
     - c'est quelqu'un d'autre (patient saisi directement dans un plan) : il entre dans la liste ;
     - les places sont vides (« Nouveau patient » fait dans le plan) : on ne touche à rien. */
  function ranger(ex, e){
    var seul=!e; e=e||etat();
    var cles=separer(ex, e), actif=trouver(e, e.actif[ex]), id=identite(cles, ex);
    var lui=actif ? estLui(actif, cles, ex) : (id.nom||id.dossier ? "non" : "vide");
    if(lui==="oui"){
      actif.cles=cles; actif.modifie=Date.now();
      if(id.dossier) actif.dossier=id.dossier;
    } else if(lui==="non"){
      var connu=null;
      e.liste.forEach(function(p){ if(!connu && p.exercice===ex && p!==actif && estLui(p, cles, ex)==="oui") connu=p; });
      if(connu){ connu.cles=cles; connu.modifie=Date.now(); if(id.dossier) connu.dossier=id.dossier; e.actif[ex]=connu.id; }
      else {
        var mots=id.nom.split(/\s+/), nom=[], i=0;
        while(i<mots.length && mots[i] && mots[i]===mots[i].toUpperCase()){ nom.push(mots[i]); i++; }
        if(!nom.length && mots[0]){ nom.push(mots[0]); i=1; }
        var n={ id:nouvelId(), nom:nom.join(" "), prenom:mots.slice(i).join(" "), dossier:id.dossier, exercice:ex,
                heure:"", motif:"", fiches:(ex==="omni" ? fichesParDefaut() : ""), jour:aujourdhui(), origine:"fiches", praticien:praticienActif(), cree:Date.now(), modifie:Date.now(), cles:cles };
        e.liste.push(n); e.actif[ex]=n.id;
      }
    } else { e.actif[ex]=null; }
    if(seul) poser(e);
    return e;
  }
  function rangerTout(){ var e=etat(); ranger("implanto", e); ranger("omni", e); poser(e); return e; }

  /* Un plan vierge au nom du patient, avec les listes du cabinet de ce poste (comme « Nouveau patient » dans le plan). */
  function clesNeuves(p, ex){
    var E=EXERCICES[ex], enPlace=json(E.plan)||{};
    var plan={ teeth:{}, alerts:{}, bprf:"", sessions:[{duree:"",actes:""}], activeTooth:null, activeSession:0,
      p:{ nom:nomComplet(p), dossier:p.dossier||"", correspondant:"", date:"", allergies:"", atcd:"", complements:"" } };
    ["actsList","alertsList","correspondents"].forEach(function(k){
      if(enPlace[k]) plan[k]=enPlace[k];
      else if(E.listes[k]){ var a=json(E.listes[k]); if(Array.isArray(a) && a.length) plan[k]=a; }
    });
    var o={}; o[E.plan]=JSON.stringify(plan);
    o[E.fiche]=JSON.stringify({ nom:p.nom||"", prenom:p.prenom||"", dossier:p.dossier||"" });
    return o;
  }

  /* Met un patient « en service » : les fiches s'ouvriront sur lui. */
  function ouvrir(id){
    var e=etat(), p=trouver(e, id); if(!p) throw new Error("Patient introuvable.");
    if(p.reserve) throw new Error("Son plan et sa fiche sont en réserve : ils doivent d’abord être repris.");
    var ex=p.exercice, E=EXERCICES[ex];
    ranger(ex, e);
    poser(e);                    // le patient précédent est rangé AVANT de toucher aux places : si la mémoire est pleine, on s'arrête ici, rien n'est perdu
    p=trouver(e, id);
    if(e.actif[ex]!==p.id){
      var cles=(p.cles && p.cles[E.plan]) ? p.cles : clesNeuves(p, ex);
      changerRepere(ex);         // avant de toucher aux places : une fiche restée ouverte ailleurs n'y écrit plus
      E.places.forEach(function(c){ if(typeof cles[c]==="string") localStorage.setItem(c, cles[c]); else localStorage.removeItem(c); });
      /* Le plan et la fiche vérifient à qui appartient ce qu'ils affichent (n° de dossier) avant d'écrire dans « docpatient ». */
      E.proprietaires.forEach(function(c){ if(p.dossier) localStorage.setItem(c, p.dossier); else localStorage.removeItem(c); });
      p.cles=cles; e.actif[ex]=p.id;
    }
    p.ouvert=Date.now();
    poser(e);
    return p;
  }

  function ajouter(d){
    var e=etat();
    var p={ id:nouvelId(), nom:String(d.nom||"").trim(), prenom:String(d.prenom||"").trim(), dossier:String(d.dossier||"").trim(),
            exercice:d.exercice==="implanto"?"implanto":"omni", heure:String(d.heure||"").trim(), motif:String(d.motif||"").trim(),
            fiches:(d.fiches!==undefined ? propresFiches(d.fiches) : fichesParDefaut()), jour:d.jour||aujourdhui(), origine:d.origine||"saisie", praticien:(d.praticien!==undefined ? String(d.praticien||"") : praticienActif()), cree:Date.now(), modifie:Date.now(), cles:null };
    if(!p.nom) throw new Error("Indiquez le nom du patient.");
    e.liste.push(p); poser(e);
    return p;
  }

  /* Corrige un patient. Nom, prénom ou n° de dossier corrigés suivent dans son plan et sa fiche
     (tant qu'ils portaient l'ancien), et dans les saisies de ses devis et documents. */
  function modifier(id, d){
    var e=etat(), p=trouver(e, id); if(!p) return null;
    if(p.reserve) throw new Error("Son plan et sa fiche sont en réserve : ils doivent d’abord être repris.");
    var ex=p.exercice, E=EXERCICES[ex], enService=e.actif[ex]===p.id;
    if(enService){ ranger(ex, e); p=trouver(e, id); if(!p) return null; enService=e.actif[ex]===p.id; }   // le rangement a pu changer le patient en service
    if(d.praticien!==undefined) p.praticien=String(d.praticien||"");
    if(d.fiches!==undefined) p.fiches=propresFiches(d.fiches);
    var avant={ nom:p.nom, prenom:p.prenom, dossier:p.dossier, complet:nomComplet(p), exercice:p.exercice };
    ["nom","prenom","dossier","heure","motif","jour"].forEach(function(k){ if(d[k]!==undefined) p[k]=String(d[k]).trim(); });
    if(d.exercice && d.exercice!==p.exercice){
      if(p.cles && (rempli(planDe(p.cles, ex)) || ficheRemplie(p.cles, ex))) throw new Error("Ce patient a déjà un plan ou une fiche d\u2019intervention en "+E.nom.toLowerCase()+" : son exercice ne peut plus être changé ici.");
      if(enService){ E.places.concat(E.proprietaires).forEach(function(c){ localStorage.removeItem(c); }); e.actif[ex]=null; enService=false; }
      p.exercice=d.exercice; p.cles=null;
    }
    var identiteChange=(avant.complet!==nomComplet(p) || avant.dossier!==p.dossier) && p.exercice===avant.exercice;
    if(identiteChange && p.cles){
      var pl=planDe(p.cles, ex), fi=ficheDe(p.cles, ex), ancienneCle=null, nouvelleCle=null;
      if(pl && pl.p){
        ancienneCle=[slug(pl.p.dossier), slug(pl.p.nom).toUpperCase()].join("|");
        if(norme(pl.p.nom)===norme(avant.complet) || !pl.p.nom) pl.p.nom=nomComplet(p);
        if((pl.p.dossier||"")===avant.dossier) pl.p.dossier=p.dossier;
        nouvelleCle=[slug(pl.p.dossier), slug(pl.p.nom).toUpperCase()].join("|");
        p.cles[E.plan]=JSON.stringify(pl);
      }
      var debutAvant=null, debutApres=null;
      if(fi){
        debutAvant=[slug(fi.dossier), slug(fi.nom).toUpperCase(), slug(fi.prenom)].join("|")+"|";
        if(norme(fi.nom)===norme(avant.nom) || !fi.nom){ fi.nom=p.nom; fi.prenom=p.prenom; }
        if((fi.dossier||"")===avant.dossier) fi.dossier=p.dossier;
        debutApres=[slug(fi.dossier), slug(fi.nom).toUpperCase(), slug(fi.prenom)].join("|")+"|";
        p.cles[E.fiche]=JSON.stringify(fi);
      }
      /* consignes, passeport, traçabilité, labo : rangés sous « dossier|NOM|prénom|date », ils suivent aussi */
      if(debutAvant && debutApres && debutAvant!==debutApres && debutAvant!=="|||"){
        var vus={};
        E.docs.concat([{ parFiche:"adia-passeport-v1" }]).forEach(function(doc){
          if(!doc.parFiche || vus[doc.parFiche]) return; vus[doc.parFiche]=1;
          var o=json(doc.parFiche), change=false; if(!o) return;
          Object.keys(o).forEach(function(k){
            if(k.indexOf(debutAvant)!==0) return;
            var n=debutApres+k.slice(debutAvant.length);
            if(!(n in o)){ o[n]=o[k]; delete o[k]; change=true; }
          });
          if(change) localStorage.setItem(doc.parFiche, JSON.stringify(o));
        });
      }
      /* les saisies du devis et du devis à prévoir sont rangées sous « dossier|NOM » : elles suivent */
      if(ancienneCle && nouvelleCle && ancienneCle!==nouvelleCle) E.docs.forEach(function(doc){
        if(!doc.parPlan) return;
        var o=json(doc.parPlan); if(o && o[ancienneCle] && !o[nouvelleCle]){ o[nouvelleCle]=o[ancienneCle]; delete o[ancienneCle]; localStorage.setItem(doc.parPlan, JSON.stringify(o)); }
      });
      if(enService){
        changerRepere(ex);
        [E.plan, E.fiche].forEach(function(c){ if(typeof p.cles[c]==="string") localStorage.setItem(c, p.cles[c]); });
        E.proprietaires.forEach(function(c){ if(p.dossier) localStorage.setItem(c, p.dossier); else localStorage.removeItem(c); });
      }
    }
    p.modifie=Date.now();
    poser(e);
    return p;
  }

  /* Retire un patient de la liste de ce poste. Rend de quoi annuler. Les documents déjà enregistrés
     dans son dossier (« docpatient ») ne sont pas touchés. */
  function retirer(id, demandeAilleurs){
    var e=etat(), p=trouver(e, id); if(!p) return null;
    var ex=p.exercice, E=EXERCICES[ex], enService=e.actif[ex]===p.id;
    if(enService){ ranger(ex, e); p=trouver(e, id); if(!p) return null; enService=e.actif[ex]===p.id; }
    var garde={ patient:JSON.parse(JSON.stringify(p)), enService:enService, proprietaires:{} };
    if(enService){
      changerRepere(ex);
      E.proprietaires.forEach(function(c){ garde.proprietaires[c]=lire(c); });
      E.places.concat(E.proprietaires).forEach(function(c){ localStorage.removeItem(c); });
      e.actif[ex]=null;
    }
    e.liste=e.liste.filter(function(x){ return x.id!==id; });
    poser(e);
    /* liste partagée : les autres postes doivent savoir que ce patient a été retiré, sinon il reviendrait */
    var pa=json(CLE_PARTAGE);
    if(!demandeAilleurs && pa && pa.actif && p.pid && !p.seul){ pa.retires=pa.retires||{}; pa.retires[p.pid]=Math.max(Date.now(), (p.maj||0)+1); localStorage.setItem(CLE_PARTAGE, JSON.stringify(pa)); }
    return garde;
  }
  function remettre(garde){
    if(!garde || !garde.patient) return;
    var e=etat(), p=garde.patient, ex=p.exercice, E=EXERCICES[ex];
    if(trouver(e, p.id)) return;
    var pa=json(CLE_PARTAGE);
    if(pa && pa.retires && p.pid && pa.retires[p.pid]){ p.maj=Math.max(Date.now(), pa.retires[p.pid]+1); delete pa.retires[p.pid]; localStorage.setItem(CLE_PARTAGE, JSON.stringify(pa)); }
    e.liste.push(p);
    var enPlace=identite(photo(ex), ex);
    if(garde.enService && !e.actif[ex] && !enPlace.nom && !enPlace.dossier){
      changerRepere(ex);
      E.places.forEach(function(c){ if(p.cles && typeof p.cles[c]==="string") localStorage.setItem(c, p.cles[c]); });
      Object.keys(garde.proprietaires||{}).forEach(function(c){ if(garde.proprietaires[c]!==null) localStorage.setItem(c, garde.proprietaires[c]); });
      e.actif[ex]=p.id;
    }
    poser(e);
  }

  /* ---------- où en est chaque document ---------- */
  function enReserve(sorte){ return window.ADIASaisies ? ADIASaisies.cles(sorte) : []; }
  function avancement(p, toutes){                              // toutes : aussi les fiches non cochées (fenêtre « Choisir les fiches »)
    var e=etat(); p=trouver(e, p.id)||p;                       // la liste montrée à l'écran ne porte pas les copies : on reprend le patient complet
    var ex=p.exercice, E=EXERCICES[ex];
    var cles=(e.actif[ex]===p.id) ? photo(ex) : (p.cles||{});
    var pl=planDe(cles, ex), fi=ficheDe(cles, ex), passage=null;
    try{ passage=JSON.parse(cles[E.passage]||"null"); }catch(x){}
    var fige=(p.reserve && p.fige) ? p.fige : null;            // plan et fiche en réserve : on lit ce qui a été noté au moment de les y ranger
    var pa=json(CLE_PARTAGE), loin=(pa && pa.actif && pa.ailleurs && p.pid && pa.ailleurs[p.pid]) || [];      // étapes faites sur un autre poste du cabinet
    var planIci=fige ? !!fige.plan : rempli(pl), ficheIci=fige ? !!(fige.faite===undefined ? fige.fiche : fige.faite) : ficheRenseignee(cles, ex);
    var entamee=fige ? !!fige.fiche : ficheRemplie(cles, ex);
    var planFait=planIci || loin.indexOf("plan")>=0, ficheFaite=ficheIci || loin.indexOf("fiche")>=0;
    var clePlan=fige ? fige.clePlan : (pl&&pl.p ? [slug(pl.p.dossier), slug(pl.p.nom).toUpperCase()].join("|") : null);
    var debutFiche=p.dossier ? slug(p.dossier)+"|" : "|"+slug(p.nom).toUpperCase()+"|";
    var implants=fige ? !!fige.implants : !!(passage && passage.implants && passage.implants.length);
    var docs=E.docs.concat(E.enPlus||[]), choix=(ex==="omni" && p.fiches) ? p.fiches.split(",") : null;
    return docs.map(function(doc){
      var fait=false, attente="";
      if(doc.id==="plan") fait=planIci;
      else if(doc.id==="fiche") fait=ficheIci;
      else if(doc.parPlan){ var o=json(doc.parPlan)||{}; fait=!!(clePlan && ((o[clePlan] && Object.keys(o[clePlan]).length) || enReserve(doc.parPlan).indexOf(clePlan)>=0)); if(!planFait) attente="après le plan"; }
      else if(doc.parFiche){ var s=json(doc.parFiche)||{}; fait=Object.keys(s).some(function(k){ return k.indexOf(debutFiche)===0 && s[k] && Object.keys(s[k]).length; }) || enReserve(doc.parFiche).some(function(k){ return k.indexOf(debutFiche)===0; }); if(!ficheFaite && doc.id!=="consignes") attente="après l’intervention"; }
      else if(doc.apresFiche){ fait=!!(ficheFaite && p.ouverts && p.ouverts[doc.id]); if(!ficheFaite) attente="après l’intervention"; }      // ce document ne range rien : il est fait une fois ouvert depuis le tableau, intervention saisie
      var ailleurs=!fait && loin.indexOf(doc.id)>=0; if(ailleurs) fait=true;
      var enPlus=(E.enPlus||[]).indexOf(doc)>=0, impose=enPlus && implants;
      return { id:doc.id, page:doc.page, titre:doc.titre, fait:fait, ailleurs:ailleurs, attente:fait?"":attente, impose:impose, entame:doc.id==="fiche" && entamee,
               choisi:choix ? choix.indexOf(doc.id)>=0 : !enPlus };
    }).filter(function(d){ return toutes || d.choisi || d.impose || d.fait; });      // un document déjà fait reste montré, même décoché ensuite
  }

  /* Avant le parcours unique, un patient noté « implantologie » mais jamais commencé n'a rien à perdre : il passe au parcours unique.
     Dès qu'il a un document, ici ou sur un autre poste, il garde ses fiches d'implantologie. */
  function unifier(){
    var pa=json(CLE_PARTAGE), n=0;
    etat().liste.forEach(function(p){
      if(p.exercice!=="implanto" || p.seul || commence(p.id)) return;
      if(pa && pa.actif && pa.ailleurs && p.pid && (pa.ailleurs[p.pid]||[]).length) return;
      try{ modifier(p.id, { exercice:"omni", fiches:fichesParDefaut() }); n++; }catch(x){}
    });
    return n;
  }

  /* Un travail a-t-il commencé pour ce patient sur ce poste ? Patient ouvert en ce moment : oui, par prudence. */
  function commence(id){
    var e=etat(), p=trouver(e, id); if(!p) return false;
    return e.actif[p.exercice]===id || !!p.reserve || avancement(p).some(function(d){ return (d.fait && !d.ailleurs) || d.entame; });
  }

  /* Reprend le plan et la fiche trouvés dans le dossier du patient, seulement à la place d'un plan ou d'une
     fiche encore vides ici. Rend { plan, fiche } (repris ou non), ou { autre:"NOM" } si le dossier est au nom de quelqu'un d'autre. */
  function accueillir(id, donneesPlan, donneesFiche){
    var e=etat(), p=trouver(e, id), res={ plan:false, fiche:false }; if(!p || p.reserve) return res;
    var ex=p.exercice, E=EXERCICES[ex], enService=e.actif[ex]===id;
    if(enService){ ranger(ex, e); p=trouver(e, id); if(e.actif[ex]!==id) return res; }
    var cles=(p.cles && p.cles[E.plan]) ? p.cles : clesNeuves(p, ex);
    var qui=null, recu={};
    [donneesPlan, donneesFiche].forEach(function(d){ if(d) Object.keys(d).forEach(function(c){ if(E.places.indexOf(c)>=0 && typeof d[c]==="string") recu[c]=d[c]; }); });
    qui=identite(recu, ex);
    var a=norme(p.nom), b=norme(qui.nom);
    if(a && b && (b+"_").indexOf(a+"_")<0 && (a+"_").indexOf(b+"_")<0) return { autre:qui.nom };
    if(recu[E.plan] && !rempli(planDe(cles, ex))){
      var pl=planDe(recu, ex), ici=planDe(cles, ex)||{};
      if(pl){ ["actsList","alertsList","correspondents"].forEach(function(k){ if(ici[k]) pl[k]=ici[k]; }); cles[E.plan]=JSON.stringify(pl); res.plan=true; }      // les listes du cabinet restent celles de ce poste
    }
    if(recu[E.fiche] && !ficheRemplie(cles, ex)){
      Object.keys(recu).forEach(function(c){ if(c!==E.plan) cles[c]=recu[c]; }); res.fiche=true;
    }
    if(res.plan || res.fiche){
      p.cles=cles; p.modifie=Date.now(); poser(e);
      if(enService) changerRepere(ex);
      if(enService) E.places.forEach(function(c){ if(typeof cles[c]==="string") localStorage.setItem(c, cles[c]); });
    }
    return res;
  }

  /* Note qu'un document sans saisie propre (fiche de liaison) a été ouvert pour ce patient. */
  function marquer(id, doc){
    var e=etat(), p=trouver(e, id); if(!p) return;
    p.ouverts=p.ouverts||{}; p.ouverts[doc]=Date.now(); poser(e);
  }

  function liste(){
    var e=etat();
    return e.liste.map(function(p){
      return { id:p.id, nom:p.nom, prenom:p.prenom, dossier:p.dossier, exercice:p.exercice, heure:p.heure, motif:p.motif, jour:p.jour, fiches:p.fiches||"",
               origine:p.origine, modifie:p.modifie, praticien:p.praticien||"", reserve:!!p.reserve, enService:e.actif[p.exercice]===p.id };
    }).sort(function(a,b){ return (a.jour||"").localeCompare(b.jour||"") || (a.heure||"99").localeCompare(b.heure||"99") || a.nom.localeCompare(b.nom); });
  }

  /* ---------- douze mois sur le poste ----------
     La mémoire courante du navigateur est petite (environ 5 Mo). Pour garder un an de patients :
       - au bout de 30 jours sans activité, le plan et la fiche d'un patient (et les saisies de ses documents, saisies.js) passent dans la RÉSERVE
         du navigateur (bien plus grande, toujours sur ce poste) ; le patient reste dans la liste
         et tout revient à sa place dès qu'on le rouvre ;
       - au bout de 12 mois sans activité, rien n'est retiré d'office (certains traitements durent plus
         d'un an) : le tableau pose la question, patient par patient — le garder un an de plus, ou le retirer.
     Rien n'est envoyé nulle part. */
  var RESERVE_JOURS=30, DUREE_MOIS=12, JOUR=86400000;
  function dernier(p){ var j=p.jour ? new Date(p.jour+"T12:00:00").getTime() : 0; return Math.max(j||0, p.ouvert||0, p.modifie||0, p.cree||0, p.prolonge||0); }
  function limiteAnciens(){ var d=new Date(); d.setMonth(d.getMonth()-DUREE_MOIS); return d.getTime(); }
  /* Les patients sans activité depuis plus de 12 mois, à qui la question est à poser. */
  function anciens(){
    var e=etat(), lim=limiteAnciens();
    return e.liste.filter(function(p){ return e.actif[p.exercice]!==p.id && dernier(p)<lim; })
      .map(function(p){ return { id:p.id, nom:p.nom, prenom:p.prenom, dossier:p.dossier, exercice:p.exercice, praticien:p.praticien||"", dernier:dernier(p) }; })
      .sort(function(a,b){ return a.dernier-b.dernier; });
  }
  /* « On continue » : ces patients restent, et la question ne reviendra que dans 12 mois. */
  function prolonger(ids){
    var e=etat(), n=0;
    (ids||[]).forEach(function(id){ var p=trouver(e, id); if(p){ p.prolonge=Date.now(); n++; } });
    if(n) poser(e);
    return n;
  }
  function figer(p){
    var ex=p.exercice, E=EXERCICES[ex], cles=p.cles||{}, pl=planDe(cles, ex), passage=null;
    try{ passage=JSON.parse(cles[E.passage]||"null"); }catch(x){}
    return { plan:rempli(pl), fiche:ficheRemplie(cles, ex), faite:ficheRenseignee(cles, ex), clePlan:(pl&&pl.p ? [slug(pl.p.dossier), slug(pl.p.nom).toUpperCase()].join("|") : null),
             implants:!!(passage && passage.implants && passage.implants.length) };
  }
  function base(){
    return new Promise(function(res, rej){
      try{
        var r=indexedDB.open("adia-fiches-reserve", 1);
        r.onupgradeneeded=function(){ r.result.createObjectStore("patients"); };
        r.onsuccess=function(){ res(r.result); };
        r.onerror=function(){ rej(r.error||new Error("La réserve de ce poste n’est pas disponible.")); };
      }catch(x){ rej(x); }
    });
  }
  function enBase(mode, fn){
    return base().then(function(db){
      return new Promise(function(res, rej){
        var tx=db.transaction("patients", mode), out=fn(tx.objectStore("patients"));
        tx.oncomplete=function(){ db.close(); res(out ? out.result : undefined); };
        tx.onerror=tx.onabort=function(){ db.close(); rej(tx.error||new Error("La réserve de ce poste n’est pas disponible.")); };
      });
    });
  }
  /* À appeler à l'ouverture du tableau. Rend { reserves }. Ne retire jamais personne. */
  function entretenir(){
    var e=etat(), maintenant=Date.now();
    var res={ reserves:0 };
    if(!window.indexedDB) return Promise.resolve(res);
    try{ if(navigator.storage && navigator.storage.persist) navigator.storage.persist(); }catch(x){}      // demande au navigateur de ne pas vider ce poste de lui-même
    var aRanger=e.liste.filter(function(p){ return p.cles && !p.reserve && e.actif[p.exercice]!==p.id && dernier(p)<maintenant-RESERVE_JOURS*JOUR; })
                       .map(function(p){ return { id:p.id, cles:p.cles, modifie:p.modifie }; });
    var etape=aRanger.length ? enBase("readwrite", function(s){ aRanger.forEach(function(a){ s.put(a.cles, a.id); }); }).then(function(){
      /* la copie est écrite dans la réserve : alors seulement, on l'enlève de la mémoire courante */
      var e2=etat();
      aRanger.forEach(function(a){
        var p=trouver(e2, a.id);
        if(p && p.cles && !p.reserve && p.modifie===a.modifie && e2.actif[p.exercice]!==p.id){ p.fige=figer(p); p.cles=null; p.reserve=true; res.reserves++; }
      });
      if(res.reserves) poser(e2);
    }) : Promise.resolve();
    return etape.then(function(){ return enBase("readonly", function(s){ return s.getAllKeys(); }); }).then(function(cles){
      var e3=etat(), garder={}; e3.liste.forEach(function(p){ if(p.reserve) garder[p.id]=1; });
      var enTrop=(cles||[]).filter(function(k){ return !garder[k]; });
      if(enTrop.length) return enBase("readwrite", function(s){ enTrop.forEach(function(k){ s.delete(k); }); });
    }).catch(function(){}).then(rangerSaisies).then(function(){ return res; }, function(){ return res; });
  }
  /* Les saisies des documents suivent le plan et la fiche de leur patient. */
  function rangerSaisies(){
    if(!window.ADIASaisies) return;
    var e=etat(), anciens=[], autres=ADIASaisies.enPlace();
    e.liste.forEach(function(p){ (p.reserve && e.actif[p.exercice]!==p.id ? anciens : autres).push(p); });
    return ADIASaisies.ranger(anciens, autres);
  }
  /* Ramène de la réserve le plan et la fiche d'un patient. Rend une promesse. */
  function reprendre(id){
    var e=etat(), p=trouver(e, id);
    if(!p || !p.reserve) return Promise.resolve(false);
    var saisies=window.ADIASaisies ? ADIASaisies.rendre([p]) : Promise.resolve({ manquantes:0 }), manque=0;
    return saisies.then(function(r){ manque=r.manquantes; return enBase("readonly", function(s){ return s.get(id); }); }).then(function(cles){
      var e2=etat(), q=trouver(e2, id); if(!q || !q.reserve) return false;
      delete q.reserve; delete q.fige;
      if(!cles){ poser(e2); throw new Error("Son plan et sa fiche n’ont pas été retrouvés sur ce poste. Il s’ouvrira avec un plan vierge ; ce qui est classé dans son dossier n’est pas touché."); }
      /* Patient rouvert entre-temps sans passer par le tableau : ce qui vient d'être fait l'emporte sur la réserve. */
      var recentes=q.cles, ex=q.exercice, plan=EXERCICES[ex].plan;
      if(recentes){
        var planFait=rempli(planDe(recentes, ex)), ficheFaite=ficheRemplie(recentes, ex);
        if(ficheFaite) Object.keys(cles).forEach(function(c){ if(c!==plan) delete cles[c]; });
        Object.keys(recentes).forEach(function(c){ if(c===plan ? planFait : ficheFaite) cles[c]=recentes[c]; });
      }
      q.cles=cles; poser(e2);
      return enBase("readwrite", function(s){ s.delete(id); }).then(null, function(){}).then(function(){
        if(manque) throw new Error("Son plan et sa fiche sont revenus, mais les saisies de certains documents n’ont pas été retrouvées sur ce poste. Ce qui est classé dans son dossier n’est pas touché.");
        return true;
      });
    });
  }

  /* Poids de la liste dans la mémoire du navigateur (en caractères), pour prévenir avant qu'elle ne soit pleine. */
  function poids(){ return (lire(CLE)||"").length; }

  window.ADIAPatients={ liste:liste, ajouter:ajouter, modifier:modifier, retirer:retirer, remettre:remettre, ouvrir:ouvrir, marquer:marquer, entretenir:entretenir, reprendre:reprendre, anciens:anciens, prolonger:prolonger,
    ranger:rangerTout, garder:garder, avancement:avancement, commence:commence, accueillir:accueillir, unifier:unifier, propresFiches:propresFiches, fichesParDefaut:fichesParDefaut, garderParDefaut:garderParDefaut, BESOIN:BESOIN,
    etat:etat, poser:poser, CLE_PARTAGE:CLE_PARTAGE, poids:poids, aujourdhui:aujourdhui, EXERCICES:EXERCICES, CLE:CLE };
})();
