/* ADIA — fonctions communes aux documents générés depuis la fiche d'intervention
   (passeport implantaire, traçabilité). La fiche de liaison garde son propre code.
   Aucune donnée ne quitte le poste : tout est lu dans le stockage local du navigateur. */
window.ADIA_FICHES = (function(){
  "use strict";
  /* La version omnipratique (pages « …-omnipratique.html », ou adresse terminée par ?profil=omni)
     dépose ses données à part : elle ne se mélange jamais avec la fiche du cabinet. */
  var OMNI = /omnipratique/i.test(location.pathname) || /[?&]profil=omni\b/.test(location.search);
  var HANDOFF = OMNI ? "adia-omni-handoff-v1" : "adia-fiches-handoff-v1";
  var MOIS = ["janvier","février","mars","avril","mai","juin","juillet","août","septembre","octobre","novembre","décembre"];
  var JOURS = ["dimanche","lundi","mardi","mercredi","jeudi","vendredi","samedi"];

  function load(){ try{ return JSON.parse(localStorage.getItem(HANDOFF)||"null"); }catch(e){ return null; } }
  function esc(s){ return String(s==null?"":s).replace(/[&<>"]/g,function(c){return {"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c];}); }
  function slug(s){ return String(s||"").normalize("NFD").replace(/[\u0300-\u036f]/g,"").replace(/[^A-Za-z0-9]+/g,"_").replace(/^_+|_+$/g,""); }
  function p2(n){ return ("0"+n).slice(-2); }

  function parseDateFr(s){
    s = String(s||"");
    /* « 2027-01-04 » d'abord : lu de gauche à droite, « 27-01-04 » y ressemble à un 27 janvier 2004. Une date impossible n'est pas devinée. */
    function vraie(y,mo,j){ var x=new Date(y,mo-1,j); return (x.getMonth()===mo-1 && x.getDate()===j) ? x : null; }
    var iso = s.match(/(?:^|\D)(\d{4})[\/.\-](\d{1,2})[\/.\-](\d{1,2})(?!\d)/);
    if(iso) return vraie(+iso[1],+iso[2],+iso[3]);
    var m = s.match(/(?:^|\D)(\d{1,2})[\/.\-](\d{1,2})[\/.\-](\d{4}|\d{2})(?!\d)/);
    if(m){ var y=+m[3]; if(y<100) y+=2000; return vraie(y,+m[2],+m[1]); }
    var txt = s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g,"").match(/(\d{1,2})\s+([a-z]+)\s+(\d{4})/);
    if(txt){
      var noms = MOIS.map(function(x){ return x.normalize("NFD").replace(/[\u0300-\u036f]/g,""); });
      var i = noms.indexOf(txt[2]); if(i>=0) return new Date(+txt[3], i, +txt[1]);
    }
    return null;
  }
  function fmtLong(d){ return JOURS[d.getDay()]+" "+d.getDate()+" "+MOIS[d.getMonth()]+" "+d.getFullYear(); }
  function fmtCourt(d){ return p2(d.getDate())+"/"+p2(d.getMonth()+1)+"/"+d.getFullYear(); }
  function fmtJourCourt(d){ return JOURS[d.getDay()]+" "+fmtCourt(d); }
  function fmtIso(d){ return d.getFullYear()+"-"+p2(d.getMonth()+1)+"-"+p2(d.getDate()); }
  function arcade(dent){ var q=+String(dent)[0]; return (q===1||q===2)?"maxillaire":((q===3||q===4)?"mandibule":""); }
  function dentsOf(str){ return String(str||"").match(/\b[1-4][1-8]\b/g)||[]; }

  /* Ø, longueur, réf et lot depuis le texte libre « Ø × L / réf / lot » de la fiche. */
  function parseSpec(spec){
    var s = String(spec||"").replace(/,/g,".");
    var o = {d:null,l:null,ref:null,lot:null,plat:null};
    var xy = s.match(/(\d+(?:\.\d+)?)\s*[x×X]\s*(\d+(?:\.\d+)?)/);
    if(xy){ o.d=+xy[1]; o.l=+xy[2]; }
    var p = s.match(/\b(NP|RP|WP)\b/i); if(p) o.plat=p[1].toUpperCase();
    var ref = s.match(/r[ée]f\.?\s*:?\s*([0-9A-Z][0-9A-Z\-]{3,})/i); if(ref) o.ref=ref[1];
    var lot = s.match(/lot\s*:?\s*([0-9A-Z][0-9A-Z\-]{3,})/i); if(lot) o.lot=lot[1];
    return o;
  }

  /* Un montant tapé à la main : « 1250,50 », « 1 250,50 € », « 1.250,50 », « 1'250 ». Rend { v:nombre ou null, faux:true si ce n'est pas un montant lisible }.
     Jamais deviné : un total faux est pire qu'un total à vérifier. Un texte sans chiffre (« NR », « — ») n'est pas un montant, sans être une erreur. */
  function montant(t){
    var s=String(t==null?"":t).replace(/[\s\u00a0\u202f€'’]/g,"").replace(/eur(os?)?$/i,"");
    if(!/\d/.test(s)) return { v:null, faux:false };
    if(/^\d{1,3}(\.\d{3})+(,\d{1,2})?$/.test(s)) s=s.replace(/\./g,"");          // 1.250  ·  1.250,50
    else if(/^\d{1,3}(,\d{3})+\.\d{1,2}$/.test(s)) s=s.replace(/,/g,"");            // 1,250.50
    if(!/^\d+([.,]\d{1,2})?$/.test(s)) return { v:null, faux:true };
    return { v:parseFloat(s.replace(",",".")), faux:false };
  }

  /* Taux de remboursement de l'Assurance Maladie obligatoire : 60 % jusqu'au 31/12/2026, 50 % à partir du 1er janvier 2027.
     Il est rangé avec l'année où il a été réglé (« 60|2026 »). En 2027, un 60 % réglé avant ne compte plus, d'où qu'il vienne
     (autre praticien, réglages chargés d'un fichier) ; un 60 % écrit en 2027 est un choix, il est gardé. */
  function en2027(){ return Date.now()>=new Date(2027,0,1).getTime(); }
  function lireTaux(cles){
    for(var i=0;i<cles.length;i++){
      var v=null; try{ v=localStorage.getItem(cles[i]); }catch(e){}
      if(v===null || v==="") continue;
      return valeurTaux(v, en2027() ? 50 : 60);
    }
    return en2027() ? 50 : 60;
  }
  function valeurTaux(v, defaut){
    var p=String(v).split("|"), n=parseFloat(p[0].replace(/[\s%]/g,"").replace(",","."));
    if(isNaN(n) || n<0 || n>100) return defaut;
    return (en2027() && n===60 && !(+p[1]>=2027)) ? 50 : n;
  }
  function ecrireTaux(cle, v){ v=String(v||"").trim(); try{ localStorage.setItem(cle, v ? v+"|"+new Date().getFullYear() : ""); }catch(e){} }

  /* Les saisies d'un implant suivent l'implant, pas son rang : retirer le premier ne décale plus les lots des autres.
     Une fiche d'avant cette mise à jour garde ses repères d'origine (rang au moment de la mise à jour). */
  function repereImplant(i, k){ var id=String((i&&i.id)||""); return /^r\d+$/.test(id) ? id.slice(1) : (id ? "_"+slug(id) : String(k)); }
  /* Étiquettes dont l'implant n'est plus dans la fiche : montrées à part, jamais rattachées à un autre. */
  function etiquettesSeules(saisies, prefixe, implants){
    var pris={}, vus={}, re=new RegExp("^"+prefixe+"(_[A-Za-z0-9]+|\\d+)(?:_(?:dent|n|clef|mua))?$");
    (implants||[]).forEach(function(i,k){ pris[repereImplant(i,k)]=1; }); if(!(implants||[]).length) pris["0"]=1;
    Object.keys(saisies||{}).forEach(function(c){ var m=re.exec(c); if(m && !pris[m[1]] && String(saisies[c]||"").trim()) vus[m[1]]=1; });
    var out=Object.keys(vus).map(function(r){
      function v(f){ return String(saisies[prefixe+r+f]||"").trim().replace(/\n+/g," · "); }
      return [v(""), v("_dent")&&"dent "+v("_dent"), v("_n")&&"serrage "+v("_n")+" N", v("_clef")&&"clef "+v("_clef"), v("_mua")&&"pilier "+v("_mua")].filter(Boolean).join(", "); });
    return out.length ? '<div class="hint noprint" style="border:1px solid #f59e0b;background:#fef3d9;border-radius:8px;padding:8px 10px;margin:8px 0"><b>Étiquette d’un implant retiré ou remplacé dans la fiche</b>, non reprise ici : '+out.map(esc).join(" ; ")+'</div>' : "";
  }

  /* Clé de rangement des saisies propres à un patient et une date (lots, étiquettes). */
  function cle(data){
    if(!data) return "";
    var d = parseDateFr(data.date);
    return [slug(data.dossier), slug(data.nom).toUpperCase(), slug(data.prenom), d?fmtIso(d):slug(data.date)].join("|");
  }

  /* Avant la version 84, « 2026-12-15 » était lu 26 décembre 2015 : les saisies rangées sous cette fausse date reviennent sous la vraie. */
  (function(){
    var d=load(), m=d && /^\D*20(\d\d)-(\d\d)-(\d\d)(?!\d)/.exec(String(d.date||"")); if(!m) return;
    var fausse=new Date(2000+(+m[3]),+m[2]-1,+m[1]), k=cle(d), vieille=k.slice(0,k.lastIndexOf("|")+1)+fmtIso(fausse); if(vieille===k) return;
    ["omni-labo-v1","omni-consignes-v1","omni-tracabilite-v1","chir-consignes-v1","adia-tracabilite-v1","adia-passeport-v1"].forEach(function(s){
      try{ var o=JSON.parse(localStorage.getItem(s)||"null"); if(!o || !o[vieille] || o[k]) return; o[k]=o[vieille]; delete o[vieille]; localStorage.setItem(s, JSON.stringify(o)); }catch(e){}
    });
  })();

  function titreFichier(data, suffixe){
    var parts=[]; if(data&&data.dossier) parts.push(slug(data.dossier)); if(data&&data.nom) parts.push(slug(data.nom).toUpperCase());
    var d = data && parseDateFr(data.date); if(d) parts.push(fmtIso(d));
    parts.push(suffixe); return parts.join("_");
  }

  /* ---- sorties : Word, impression, dossier patient, passerelle ADIA ---- */
  function docHTML(titre){
    var css = document.querySelector("style").textContent;
    var body = document.getElementById("doc").cloneNode(true);
    body.querySelectorAll(".noprint").forEach(function(e){ e.remove(); });
    body.querySelectorAll("[contenteditable]").forEach(function(e){ e.removeAttribute("contenteditable"); });
    body.querySelectorAll("input[type=checkbox]").forEach(function(cb){ var s=document.createElement("span"); s.textContent=cb.checked?"☒ ":"☐ "; cb.parentNode.replaceChild(s,cb); });
    return '<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word"><head><meta charset="utf-8"><title>'+esc(titre)+'</title><style>'+css+' body{background:#fff} .page{padding:0}</style></head><body>'+body.innerHTML+'</body></html>';
  }
  function blobWord(titre){ return new Blob(["\ufeff"+docHTML(titre)],{type:"application/msword"}); }

  function idbOpen(){ return new Promise(function(res,rej){ var r=indexedDB.open("fiche-fs",1); r.onupgradeneeded=function(){ r.result.createObjectStore("h"); }; r.onsuccess=function(){res(r.result);}; r.onerror=function(){rej(r.error);}; }); }
  function idbGet(){ return idbOpen().then(function(db){ return new Promise(function(res){ var t=db.transaction("h","readonly").objectStore("h").get("dir"); t.onsuccess=function(){res(t.result||null);}; t.onerror=function(){res(null);}; }); }); }
  function idbPut(h){ return idbOpen().then(function(db){ return new Promise(function(res){ var t=db.transaction("h","readwrite").objectStore("h").put(h,"dir"); t.onsuccess=function(){res();}; t.onerror=function(){res();}; }); }); }
  async function resolveDir(){
    var h = await idbGet();
    if(h){ var p=await h.queryPermission({mode:"readwrite"}); if(p!=="granted"){ p=await h.requestPermission({mode:"readwrite"}); } if(p==="granted") return h; }
    h = await window.showDirectoryPicker({mode:"readwrite"}); await idbPut(h); return h;
  }

  /* Branche la barre d'actions. opts : { titre:function()->nom de fichier, dossier:function()->n° dossier, recharger:function() } */
  function barre(opts){
    var live = document.getElementById("live");
    function dire(t){ if(live) live.textContent=t; }
    var b;
    if((b=document.getElementById("print"))) b.addEventListener("click",function(){ window.print(); });
    if((b=document.getElementById("word"))) b.addEventListener("click",function(){
      var t=opts.titre(), a=document.createElement("a"); a.href=URL.createObjectURL(blobWord(t)); a.download=t+".doc";
      document.body.appendChild(a); a.click(); setTimeout(function(){ URL.revokeObjectURL(a.href); a.remove(); },500);
    });
    if((b=document.getElementById("reload")) && opts.recharger) b.addEventListener("click",function(){ opts.recharger(); });
    if((b=document.getElementById("savefolder")) && window.showDirectoryPicker){
      b.style.display="";
      b.addEventListener("click", async function(){
        try{
          var D=window.ADIADossier, h=D ? await D.cible(opts.dossier&&opts.dossier(), resolveDir) : await resolveDir(); if(!h) return;
          var name;
          if(D) name=await D.ecrire(h, opts.titre(), ".doc", blobWord(opts.titre()));
          else { name=opts.titre()+".doc"; var w=await (await h.getFileHandle(name,{create:true})).createWritable(); await w.write(blobWord(opts.titre())); await w.close(); }
          dire("✓ Enregistré : "+name+" — dossier « "+(h.name||"choisi")+" ».");
        }catch(e){ if(e&&e.name==="AbortError") return; dire("Enregistrement impossible : "+((e&&e.message)||e)); }
      });
    }
    var bc=document.getElementById("classerAdia");
    if(bc) bc.addEventListener("click", function(){ if(bc.disabled) return; bc.disabled=true; classer().catch(function(){}).then(function(){ bc.disabled=false; }); });
    async function classer(){
      dire("Classement dans le dossier du patient…");
      var dossier=opts.dossier&&opts.dossier();
      if(!dossier){ dire("N° de dossier absent : renseignez-le dans la fiche d'intervention (Importer le patient ADIA)."); return; }
      var hosts=["http://127.0.0.1:8765/classer-fiche","http://localhost:8765/classer-fiche"], name=opts.titre()+".doc", blob=blobWord(opts.titre());
      for(var i=0;i<hosts.length;i++){
        try{
          var r=await fetch(hosts[i]+"?folder_id="+encodeURIComponent(dossier)+"&filename="+encodeURIComponent(name),{method:"POST",headers:{"Content-Type":"application/msword"},body:blob});
          if(!r.ok){ var e={}; try{ e=await r.json(); }catch(_){ } throw new Error(e.error||("Erreur du Connecteur (HTTP "+r.status+")")); }
          dire("✓ Classé dans le dossier du patient n° "+dossier+" : "+name); return;
        }catch(e){ if(i===hosts.length-1){ dire(/Failed to fetch|NetworkError|load failed/i.test(String(e&&e.message||e))?"Connecteur ADIA non trouvé. Vérifiez qu'il est lancé (icône dans la barre des tâches, version 0.5.7 ou plus).":"Classement impossible : "+(e&&e.message||e)); } }
      }
    }
    return { dire:dire };
  }

  /* ---- en-tête du cabinet (réglé dans la fiche d'intervention, « Modifier l'en-tête ») ---- */
  function entete(){
    var CO=/(^|\.)jbal2534\.github\.io$/i.test(location.hostname);   /* coordonnées d'origine seulement sur l'adresse d'origine */
    var d={cabinet:CO?"La Clé du Sourire":"Nom du cabinet", dentiste:CO?"Dr Jacques BITTON":"Dr Prénom NOM", specialite:"", adresse:"", telephone:"", email:"", logo:""};
    try{ var v=JSON.parse(localStorage.getItem("adia-entete-v1")); if(v && (v.cabinet||v.dentiste||v.specialite||v.adresse||v.telephone||v.email||v.logo)){ for(var k in d){ if(v[k]!=null) d[k]=v[k]; } } }catch(e){}
    return d;
  }
  /* En-tête enregistré par le praticien (« Modifier l'en-tête »), ou null s'il ne l'a jamais réglé.
     Quand il existe, il remplace les coordonnées écrites d'origine dans les documents (passeport, liaison, traçabilité). */
  function enteteSauvee(){
    try{ var v=JSON.parse(localStorage.getItem("adia-entete-v1")); if(v && (v.cabinet||v.dentiste||v.adresse||v.telephone||v.email)) return v; }catch(e){}
    return null;
  }
  function enteteHtml(){
    var e=entete(), l=[];
    if(e.cabinet) l.push(esc(e.cabinet)+(e.specialite?" · "+esc(e.specialite):""));
    if(e.adresse) l.push(esc(e.adresse));
    var te=[]; if(e.telephone) te.push("Tél. "+esc(e.telephone)); if(e.email) te.push(esc(e.email));
    if(te.length) l.push(te.join(" · "));
    return '<div class="entete">'+(e.logo?'<img src="'+esc(e.logo)+'" alt="">':'')
      +'<div><div class="entete-nom">'+esc(e.dentiste||"")+'</div>'+l.map(function(x){ return '<div class="entete-ligne">'+x+'</div>'; }).join("")+'</div></div>';
  }

  /* ---- lecture d'une étiquette GS1 (DataMatrix / code 128) saisie par une douchette ---- */
  var GS1_FIXE = {"00":18,"01":14,"02":14,"11":6,"13":6,"15":6,"17":6,"20":2};
  var GS1_VAR = ["10","21","22","240","241","30","37"];
  function dateGs1(v){
    if(!/^\d{6}$/.test(v)) return v;
    var aa=+v.slice(0,2), mm=v.slice(2,4), jj=v.slice(4,6);
    if(+mm<1||+mm>12) return v;
    return (jj==="00"?"":jj+"/")+mm+"/20"+p2(aa);
  }
  function dateGs1Vraie(v){ return /^\d{6}$/.test(v) && +v.slice(2,4)>=1 && +v.slice(2,4)<=12 && +v.slice(4,6)<=31; }
  /* Chiffre de contrôle d'un GTIN : le 14e chiffre se calcule à partir des 13 autres. */
  function gtinVrai(v){ if(!/^\d{14}$/.test(v)) return false; var t=0; for(var i=0;i<13;i++) t+=(+v[i])*(i%2?1:3); return (10-t%10)%10===+v[13]; }
  /* Un lot tapé à la main (« 10452 », « 1712A ») n'est PAS une étiquette : on ne l'interprète que si tout le code se lit, sans reste,
     et porte une marque certaine : séparateur ou préfixe de la douchette, parenthèses, GTIN exact, ou date valable suivie d'un lot. */
  function lireGs1(brut){
    var s = String(brut||"").trim(), prefixe=/^\](d2|C1|Q3|e0)/.test(s);
    s = s.replace(/^\](d2|C1|Q3|e0)/,"");
    var champs = {}, m, parentheses=/^\(\d{2,4}\)/.test(s), sep=s.indexOf("\x1d")>=0;
    if(parentheses){
      var re=/\((\d{2,4})\)([^(]*)/g;
      while((m=re.exec(s))) champs[m[1]] = m[2].replace(/[\x1d\s]+$/,"");
    }else{
      var i=0, garde=0;
      while(i<s.length && garde++<30){
        if(s[i]==="\x1d"){ i++; continue; }
        var ai2=s.substr(i,2), ai3=s.substr(i,3);
        if(GS1_FIXE[ai2]){ var n=GS1_FIXE[ai2], val=s.substr(i+2,n); if(val.length!==n || !/^\d+$/.test(val)) return null; champs[ai2]=val; i+=2+n; continue; }
        var ai = GS1_VAR.indexOf(ai3)>=0 ? ai3 : (GS1_VAR.indexOf(ai2)>=0 ? ai2 : null);
        if(!ai) return null;
        var fin=s.indexOf("\x1d", i+ai.length); if(fin<0) fin=s.length;
        if(fin===i+ai.length || /\s/.test(s.slice(i,fin))) return null;
        champs[ai]=s.slice(i+ai.length, fin); i=fin;
      }
      if(["11","13","15","17"].some(function(c){ return champs[c] && !dateGs1Vraie(champs[c]); })) return null;
      if(champs["01"] && !gtinVrai(champs["01"])) return null;
      if(!prefixe && !sep && !champs["01"] && !((champs["17"]||champs["11"]) && (champs["10"]||champs["21"]))) return null;
    }
    if(!champs["01"] && !champs["10"] && !champs["17"]) return null;
    var lignes=[], colle=champs["10"] && !champs["17"] && /17\d{6}$/.test(champs["10"]) && champs["10"].length>8 && dateGs1Vraie(champs["10"].slice(-6));
    if(champs["240"]) lignes.push("REF "+champs["240"]);
    if(champs["01"]) lignes.push("GTIN "+champs["01"]);
    if(champs["10"]) lignes.push("LOT "+champs["10"]);
    if(champs["21"]) lignes.push("N° série "+champs["21"]);
    if(champs["11"]) lignes.push("Fabrication "+dateGs1(champs["11"]));
    if(champs["17"]) lignes.push("Péremption "+dateGs1(champs["17"]));
    return { champs:champs, lot:champs["10"]||"", lignes:lignes, texte:lignes.join("\n"), doute:colle?"Le lot et la date de péremption semblent collés : comparez avec l’étiquette.":"" };
  }

  return { OMNI:OMNI, HANDOFF:HANDOFF, MOIS:MOIS, JOURS:JOURS, load:load, esc:esc, slug:slug, parseDateFr:parseDateFr,
    fmtLong:fmtLong, fmtCourt:fmtCourt, fmtJourCourt:fmtJourCourt, arcade:arcade, dentsOf:dentsOf, parseSpec:parseSpec,
    cle:cle, titreFichier:titreFichier, entete:entete, enteteSauvee:enteteSauvee, enteteHtml:enteteHtml, barre:barre, lireGs1:lireGs1,
    montant:montant, lireTaux:lireTaux, valeurTaux:valeurTaux, ecrireTaux:ecrireTaux, en2027:en2027, repereImplant:repereImplant, etiquettesSeules:etiquettesSeules };
})();
