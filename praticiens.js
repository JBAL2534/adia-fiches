/* Praticiens d'un même poste (poste partagé, par exemple au secrétariat).
   Chaque praticien a son en-tête, son identité sur les devis (RPPS, ADELI…) et ses grilles d'honoraires.
   Les fiches lisent toujours les réglages « en service » : changer de praticien range ceux du
   praticien en cours dans sa fiche, puis met en service ceux du praticien choisi.
   Les patients ne sont pas concernés : ils restent rangés par numéro de dossier. */
(function(){
  "use strict";
  var CLE = "adia-praticiens-v1";
  var PROPRES = [
    "adia-entete-v1","adia-exercice-v1","adia-fiches-choisies-v1",
    "chir-devis-praticien-v1","omni-devis-praticien-v1",
    "chir-devis-grille-v1","chir-devis-taux-v1",
    "omni-devis-grille-v1","omni-devis-taux-v1"
  ];
  var IDENTITE = ["chir-devis-praticien-v1","omni-devis-praticien-v1"];   // jamais recopiées d'un praticien à l'autre

  function lire(c){ try{ return localStorage.getItem(c); }catch(e){ return null; } }
  function etat(){ try{ var e=JSON.parse(lire(CLE)||"null"); if(e && Array.isArray(e.liste) && e.liste.length) return e; }catch(e){} return null; }
  function poser(e){ localStorage.setItem(CLE, JSON.stringify(e)); }
  function photo(){ var o={}; PROPRES.forEach(function(c){ var v=lire(c); if(v!==null) o[c]=v; }); return o; }
  function mettreEnService(cles){ PROPRES.forEach(function(c){ if(cles && typeof cles[c]==="string") localStorage.setItem(c, cles[c]); else localStorage.removeItem(c); }); }
  function nomEntete(){ try{ var v=JSON.parse(lire("adia-entete-v1")||"null"); return (v && v.dentiste) ? String(v.dentiste) : ""; }catch(e){ return ""; } }
  function nouvelId(){ return "p"+Date.now().toString(36)+Math.random().toString(36).slice(2,6); }
  function actif(e){ e=e||etat(); if(!e) return null; for(var i=0;i<e.liste.length;i++) if(e.liste[i].id===e.actif) return e.liste[i]; return e.liste[0]; }

  /* Range les réglages en service dans la fiche du praticien actif. */
  function synchroniser(){
    var e=etat(); if(!e) return;
    var p=actif(e); p.cles=photo(); e.actif=p.id; poser(e);
  }

  /* Ajoute un praticien. Il reprend l'en-tête du cabinet (avec son propre nom) et les grilles
     d'honoraires en service ; son identité sur les devis part vide, à compléter. */
  function ajouter(nom){
    nom=String(nom||"").trim(); if(!nom) throw new Error("Indiquez le nom du praticien.");
    var e=etat();
    if(!e){ e={ actif:null, liste:[{ id:nouvelId(), nom:nomEntete()||"Praticien 1", cles:photo() }] }; e.actif=e.liste[0].id; }
    else { actif(e).cles=photo(); }
    if(e.liste.some(function(p){ return p.nom.toLowerCase()===nom.toLowerCase(); })) throw new Error("Ce nom figure déjà dans la liste.");
    var cles=photo();
    IDENTITE.forEach(function(c){ delete cles[c]; });
    var en={}; try{ en=JSON.parse(cles["adia-entete-v1"]||"{}")||{}; }catch(x){}
    en.dentiste=nom; cles["adia-entete-v1"]=JSON.stringify(en);
    var p={ id:nouvelId(), nom:nom, cles:cles };
    e.liste.push(p); poser(e);
    return p;
  }

  /* Met en service le praticien choisi. */
  function choisir(id){
    var e=etat(); if(!e) return;
    var cible=null; e.liste.forEach(function(p){ if(p.id===id) cible=p; });
    if(!cible || cible.id===e.actif) return;
    actif(e).cles=photo();
    mettreEnService(cible.cles);
    e.actif=cible.id; poser(e);
  }

  function retirer(id){
    var e=etat(); if(!e) return;
    if(id===e.actif) throw new Error("Choisissez d'abord un autre praticien.");
    e.liste=e.liste.filter(function(p){ return p.id!==id; });
    if(e.liste.length<=1){ localStorage.removeItem(CLE); return; }   // un seul praticien : retour au fonctionnement simple
    poser(e);
  }

  function liste(){ var e=etat(); if(!e) return []; return e.liste.map(function(p){ return { id:p.id, nom:p.nom, actif:p.id===e.actif }; }); }

  window.ADIAPraticiens={ liste:liste, ajouter:ajouter, choisir:choisir, retirer:retirer, synchroniser:synchroniser, actif:function(){ var p=actif(); return p?p.nom:""; }, CLE:CLE };
})();
