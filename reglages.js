/* Mes réglages : enregistrer dans un fichier, puis charger sur un autre poste.
   Seuls les réglages du cabinet sont concernés (en-tête, listes, honoraires, favoris,
   modèles de consignes). Aucune fiche de patient. */
(function(){
  "use strict";
  var REGLAGES = [
    "adia-entete-v1","adia-exercice-v1","adia-liste-patients-v1","adia-fiches-choisies-v1",
    "adia-reprise-implanto-v1","adia-reprise-implanto-v1-materiel","omni-systemes-maj-s",
    "fiche-alertes-v1","fiche-correspondants-v1","fiche-dernier-systeme-v1","fiche-implants-favoris-v1",
    "fiche-materiel-v1","fiche-prf-v1","fiche-systemes-v1","fiche-systemes-maj-s","fiche-tailles-v1","fiche-vocab-v1",
    "omni-alertes-v1","omni-disciplines-v1","omni-implants-favoris-v1","omni-materiel-v2","omni-prf-v1","omni-systemes-v1",
    "chir-consignes-modeles-v1","omni-consignes-modeles-v1",
    "chir-devis-grille-v1","chir-devis-taux-v1","chir-devis-praticien-v1",
    "omni-devis-grille-v1","omni-devis-taux-v1","omni-devis-praticien-v1",
    "aprevoir-libelles-v1","omni-aprevoir-libelles-v1",
    "omni-labo-anonymat-v1","omni-labo-codes-v1","omni-labo-nom-v1","omni-labo-carnet-v1","omni-labo-choix-v1",
    "adia-gants-v1","omni-gants-v1",
    "bitton_acts","bitton_alerts","bitton_correspondents","omni_plan_acts","omni_plan_alerts",
    "adia-praticiens-v1"
  ];
  function lire(c){ try{ return localStorage.getItem(c); }catch(e){ return null; } }
  function ecrire(c,v){ localStorage.setItem(c,v); }

  function exporter(){
    if(window.ADIAPraticiens) ADIAPraticiens.synchroniser();   // le praticien en service est rangé avec ses derniers réglages
    var cles={}, n=0;
    REGLAGES.forEach(function(c){ var v=lire(c); if(v!==null){ cles[c]=v; n++; } });
    if(!n) return 0;
    var f={ format:"adia-fiches-reglages", version:1, exporte_le:new Date().toISOString(), depuis:location.origin, cles:cles };
    var a=document.createElement("a"), d=new Date();
    a.href=URL.createObjectURL(new Blob([JSON.stringify(f,null,1)],{type:"application/json"}));
    a.download="Reglages ADIA Fiches "+d.getFullYear()+"-"+("0"+(d.getMonth()+1)).slice(-2)+"-"+("0"+d.getDate()).slice(-2)+".json";
    document.body.appendChild(a); a.click();
    setTimeout(function(){ URL.revokeObjectURL(a.href); a.remove(); },1000);
    return n;
  }

  /* Le « mode cabinet » (rien ne sort du poste) et les éléments du patient en cours ne voyagent pas avec les réglages.
     Un fichier peut avoir été modifié : ce qui sert de repère ou d'image est vérifié avant d'être gardé. */
  function sain(c, v){
    if(c!=="adia-praticiens-v1" && c!=="adia-entete-v1") return true;
    function entete(t){ var e=JSON.parse(t); return !!e && typeof e==="object" && (!e.logo || /^data:image\/(png|jpe?g|gif|webp);base64,[A-Za-z0-9+\/=\s]+$/i.test(String(e.logo))); }
    try{
      if(c==="adia-entete-v1") return entete(v);
      var p=JSON.parse(v);
      return !!p && Array.isArray(p.liste) && p.liste.every(function(x){
        return x && /^[A-Za-z0-9_-]{1,40}$/.test(String(x.id)) && typeof x.nom==="string" && (!x.cles || (typeof x.cles==="object" && (typeof x.cles["adia-entete-v1"]!=="string" || entete(x.cles["adia-entete-v1"])))); });
    }catch(e){ return false; }
  }

  // Rend le nombre de réglages repris, ou lève une erreur lisible.
  function importer(texte){
    var f; try{ f=JSON.parse(texte); }catch(e){ f=null; }
    if(!f || f.format!=="adia-fiches-reglages" || !f.cles || typeof f.cles!=="object") throw new Error("Ce fichier n'est pas un fichier de réglages ADIA Fiches.");
    var n=0;
    Object.keys(f.cles).forEach(function(c){
      if(REGLAGES.indexOf(c)>=0 && typeof f.cles[c]==="string" && sain(c,f.cles[c])){ ecrire(c,f.cles[c]); n++; }
    });
    return n;
  }

  window.ADIAReglages={ exporter:exporter, importer:importer, REGLAGES:REGLAGES };
})();
