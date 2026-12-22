/* ADIA Fiches — saisies des documents (devis, laboratoire, consignes, traçabilité, passeport, à prévoir)
   des patients en réserve.
   La mémoire courante du navigateur est petite (environ 5 Mo) et ces pages la relisent à chaque frappe.
   Quand le plan et la fiche d'un patient passent en réserve (patients.js, 30 jours sans activité), les
   saisies de ses documents les suivent ici, dans la grande mémoire du même poste. Un petit répertoire
   reste dans la mémoire courante : il dit ce qui est en réserve, pour que le tableau montre toujours
   les documents faits et que tout revienne dès que le patient est rouvert.
   Rien n'est effacé, rien n'est envoyé. */
(function(){
  "use strict";
  var REPERTOIRE="adia-saisies-reserve-v1";
  /* saisies rangées sous « dossier|NOM Prénom » (d'après le plan), et sous « dossier|NOM|prénom|date » (d'après la fiche) */
  var PLANS=["omni-devis-v1","omni-aprevoir-v1","chir-devis-v1","aprevoir-v1"];
  var FICHES=["omni-labo-v1","omni-consignes-v1","omni-tracabilite-v1","chir-consignes-v1","adia-tracabilite-v1","adia-passeport-v1"];

  function json(c){ try{ return JSON.parse(localStorage.getItem(c)||"null"); }catch(e){ return null; } }
  function objet(c){ var o=json(c); return (o && typeof o==="object" && !Array.isArray(o)) ? o : {}; }
  function slug(s){ return String(s||"").normalize("NFD").replace(/[̀-ͯ]/g,"").replace(/[^A-Za-z0-9]+/g,"_").replace(/^_+|_+$/g,""); }   // même règle que fiches-commun.js
  function haut(s){ return slug(s).toUpperCase(); }

  /* Cette saisie est-elle, à coup sûr, celle du patient p ? (pour la mettre en réserve) */
  function deLui(p, cle, parPlan){
    var a=cle.split("|"), d=slug(p.dossier), nom=haut(p.nom); if(!nom) return false;
    if(d) return a[0]===d && (a[1]===nom || a[1].indexOf(nom+"_")===0);
    if(a[0]) return false;
    return parPlan ? a[1]===haut([p.nom,p.prenom].filter(Boolean).join(" ")) : (a[1]===nom && a[2]===slug(p.prenom));
  }
  /* Pourrait-elle être celle du patient q ? (dans le doute : elle reste, ou elle revient) */
  function peutEtre(q, cle){
    var a=cle.split("|"), d=slug(q.dossier), nom=haut(q.nom);
    if(d && a[0]===d) return true;
    if(d && a[0]) return false;
    return !!nom && !!a[1] && ((a[1]+"_").indexOf(nom+"_")===0 || (nom+"_").indexOf(a[1]+"_")===0);
  }

  function enBase(mode, fn){
    return new Promise(function(res, rej){
      var r=indexedDB.open("adia-fiches-saisies", 1);
      r.onupgradeneeded=function(){ r.result.createObjectStore("saisies"); };
      r.onerror=function(){ rej(r.error||new Error("La réserve de ce poste n’est pas disponible.")); };
      r.onsuccess=function(){
        var db=r.result, tx=db.transaction("saisies", mode), out=fn(tx.objectStore("saisies"));
        tx.oncomplete=function(){ db.close(); res(out); };
        tx.onerror=tx.onabort=function(){ db.close(); rej(tx.error||new Error("La réserve de ce poste n’est pas disponible.")); };
      };
    });
  }
  function adresse(s, k){ return s+"\n"+k; }

  /* Clés en réserve pour une sorte de document. */
  function cles(s){ return Object.keys(objet(REPERTOIRE)[s]||{}); }

  /* Met en réserve les saisies des patients « anciens », sauf si elles peuvent concerner un des « autres ».
     Rend une promesse : combien de saisies ont été rangées. */
  function ranger(anciens, autres){
    var rep=objet(REPERTOIRE), aRanger=[];
    if(!anciens.length) return Promise.resolve(0);
    PLANS.concat(FICHES).forEach(function(s, i){
      var o=objet(s);
      Object.keys(o).forEach(function(k){
        if(!o[k] || typeof o[k]!=="object" || !Object.keys(o[k]).length || (rep[s] && rep[s][k])) return;
        if(!anciens.some(function(p){ return deLui(p, k, i<PLANS.length); })) return;
        if(autres.some(function(q){ return peutEtre(q, k); })) return;
        aRanger.push({ s:s, k:k, v:o[k], t:JSON.stringify(o[k]) });
      });
    });
    if(!aRanger.length) return Promise.resolve(0);
    return enBase("readwrite", function(b){ aRanger.forEach(function(a){ b.put(a.v, adresse(a.s, a.k)); }); }).then(function(){
      /* la copie est écrite : alors seulement on allège la mémoire courante, si rien n'a changé entre-temps */
      var rep2=objet(REPERTOIRE), parSorte={}, n=0;
      aRanger.forEach(function(a){
        var o=parSorte[a.s]=parSorte[a.s]||objet(a.s);
        if(JSON.stringify(o[a.k])!==a.t) return;
        delete o[a.k]; (rep2[a.s]=rep2[a.s]||{})[a.k]=1; n++;
      });
      if(!n) return 0;
      localStorage.setItem(REPERTOIRE, JSON.stringify(rep2));        // le répertoire d'abord : s'il ne peut pas être écrit, rien n'est retiré
      Object.keys(parSorte).forEach(function(s){ localStorage.setItem(s, JSON.stringify(parSorte[s])); });
      return n;
    });
  }

  /* Ramène de la réserve les saisies qui peuvent être celles d'un des patients. Ce qui aurait été saisi
     entre-temps l'emporte. Rend une promesse : { rendues, manquantes }. */
  function rendre(patients){
    var rep=objet(REPERTOIRE), voulues=[];
    Object.keys(rep).forEach(function(s){ Object.keys(rep[s]).forEach(function(k){
      if(patients.some(function(q){ return peutEtre(q, k); })) voulues.push({ s:s, k:k });
    }); });
    if(!voulues.length) return Promise.resolve({ rendues:0, manquantes:0 });
    return enBase("readonly", function(b){ return voulues.map(function(a){ return b.get(adresse(a.s, a.k)); }); }).then(function(lues){
      var rep2=objet(REPERTOIRE), parSorte={}, r={ rendues:0, manquantes:0 }, faites=[];
      voulues.forEach(function(a, i){
        if(!rep2[a.s] || !rep2[a.s][a.k]) return;                    // déjà revenue par une autre fenêtre
        var v=lues[i].result, o=parSorte[a.s]=parSorte[a.s]||objet(a.s);
        if(v){ o[a.k]=Object.assign({}, v, o[a.k]||{}); r.rendues++; faites.push(a); } else r.manquantes++;
        delete rep2[a.s][a.k]; if(!Object.keys(rep2[a.s]).length) delete rep2[a.s];
      });
      /* les saisies d'abord : si la mémoire est pleine, le répertoire ne bouge pas et rien n'est perdu */
      Object.keys(parSorte).forEach(function(s){ localStorage.setItem(s, JSON.stringify(parSorte[s])); });
      if(Object.keys(rep2).length) localStorage.setItem(REPERTOIRE, JSON.stringify(rep2)); else localStorage.removeItem(REPERTOIRE);
      if(!faites.length) return r;
      return enBase("readwrite", function(b){ faites.forEach(function(a){ b.delete(adresse(a.s, a.k)); }); }).then(function(){ return r; }, function(){ return r; });
    });
  }

  /* Les patients dont le plan ou la fiche sont ouverts en ce moment sur ce poste. */
  function enPlace(){
    var l=[];
    ["omni_plan_current","bitton_fiche_current"].forEach(function(c){ var p=objet(c).p; if(p && (p.nom||p.dossier)) l.push({ nom:p.nom, prenom:"", dossier:p.dossier }); });
    ["omni-fiche-v1","adia-omni-handoff-v1","fiche-intervention-v1","adia-fiches-handoff-v1"].forEach(function(c){ var f=objet(c); if(f.nom||f.dossier) l.push({ nom:f.nom, prenom:f.prenom, dossier:f.dossier }); });
    return l;
  }

  window.ADIASaisies={ cles:cles, ranger:ranger, rendre:rendre, enPlace:enPlace, REPERTOIRE:REPERTOIRE };
})();
