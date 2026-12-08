/* Enregistrement d'un document dans le dossier du patient, sans jamais écraser.
   - Si le dossier « docpatient » est réglé sur ce poste (plan de traitement › Choisir le dossier)
     et que le n° de dossier est connu, le document va dans docpatient/<n° de dossier>/,
     comme le plan : il ne peut plus tomber dans le dossier d'un autre patient.
   - Sinon, on garde le dossier choisi à la main (comportement d'avant).
   - Un fichier du même nom n'est jamais remplacé : « … (2).doc », « … (3).doc »… */
(function(){
  "use strict";
  function idb(){ return new Promise(function(res,rej){ var r=indexedDB.open("fiche-fs",1); r.onupgradeneeded=function(){ r.result.createObjectStore("h"); }; r.onsuccess=function(){res(r.result);}; r.onerror=function(){rej(r.error);}; }); }
  function lireCle(k){ return idb().then(function(db){ return new Promise(function(res){ var t=db.transaction("h","readonly").objectStore("h").get(k); t.onsuccess=function(){res(t.result||null);}; t.onerror=function(){res(null);}; }); }).catch(function(){ return null; }); }
  async function autorise(h){ var o={mode:"readwrite"}; if((await h.queryPermission(o))==="granted") return true; return (await h.requestPermission(o))==="granted"; }

  /* Dossier où écrire. repli : fonction async qui rend le dossier choisi à la main. */
  async function cible(dossier, repli){
    var n=String(dossier||"").trim();
    if(n && window.showDirectoryPicker){
      var r=await lireCle("root");
      if(r){
        // docpatient est réglé : on n'écrit nulle part ailleurs (pas de repli vers le dossier d'un autre patient).
        if(!(await autorise(r))) throw new Error("accès au dossier « "+(r.name||"docpatient")+" » refusé. Autorisez-le (plan de traitement › autoriser l\u2019accès), puis recommencez.");
        try{ return await r.getDirectoryHandle(n,{create:true}); }
        catch(e){ throw new Error("le n° de dossier « "+n+" » ne peut pas servir de nom de dossier. Vérifiez-le."); }
      }
    }
    return repli();
  }

  async function existe(h, nom){ try{ await h.getFileHandle(nom); return true; }catch(e){ return false; } }

  /* Écrit data (Blob ou octets) sous un nom libre ; rend le nom réellement utilisé. */
  async function ecrire(h, base, ext, data){
    var nom=base+ext, i=2;
    while(await existe(h, nom)){ nom=base+" ("+i+")"+ext; i++; if(i>999) throw new Error("trop de versions de ce document dans ce dossier"); }
    var w=await (await h.getFileHandle(nom,{create:true})).createWritable();
    await w.write(data); await w.close();
    return nom;
  }

  window.ADIADossier={ cible:cible, ecrire:ecrire };
})();
