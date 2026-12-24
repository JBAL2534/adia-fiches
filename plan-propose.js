/* ADIA Fiches — plan proposé par ADIA Clinic.

   ADIA Clinic dépose dans le dossier du patient (« docpatient/<n° de dossier>/ ») un fichier
   « ADIA-plan-propose.json » : le plan de traitement tiré de la consultation, déjà validé par le praticien
   dans Clinic. Quand ce fichier existe pour le patient affiché, le plan omnipratique propose de le reprendre.
   Rien ne se fait sans un clic, et un plan déjà rempli n'est remplacé qu'après une confirmation ; l'ancien
   plan reste alors à côté, dans le dossier (« ADIA-plan-omnipratique.precedent.json »).

   Ce fichier a deux parties :
     1. la lecture et la conversion, sans écran (essayées par essais/essai-plan-propose.mjs) ;
     2. le bandeau de plan-omnipratique.html. L'accès au dossier et l'enregistrement restent dans la page
        (« adiaPlanPont ») : ici, on lit le dossier qu'elle prête, sans jamais rien demander au navigateur.

   Rien ne passe par internet : le fichier est lu sur le poste, dans le dossier du cabinet. */
(function(){
  "use strict";

  /* ================= 1. Lecture et conversion ================= */

  var NOM=/^ADIA-plan-propose.*\.json$/i, PRECEDENT=/\.precedent/i;   // le Connecteur garde aussi des copies datées, de même début de nom
  var FDI=/^[1-4][1-8]$/;                                             // dents définitives : 11-18, 21-28, 31-38, 41-48
  var MAX={ fichiers:60, octets:300000, dents:64, actes:12, acte:40, dent:120, seances:40, seance:300, duree:600,
            alertes:20, alerte:60, champ:300, complements:2000, nom:120, dossier:40 };
  var ALERTES_ORIGINE=[{key:"vitd",label:"VIT D"},{key:"tabac",label:"TABAC"},{key:"eliquis",label:"ELIQUIS"},{key:"xarelto",label:"XARELTO"}];
  var CIVILITES=["m","mr","mme","mlle","dr","pr","madame","monsieur"];

  /* ---------- petits outils ---------- */
  function texte(v, n){ return (typeof v==="string" || typeof v==="number") ? String(v).replace(/[\u0000-\u001f\u007f]+/g," ").replace(/\s+/g," ").trim().slice(0, n) : ""; }
  function texteLong(v, n){ return typeof v==="string" ? v.replace(/\r\n?/g,"\n").replace(/[\u0000-\u0009\u000b-\u001f\u007f]+/g," ").trim().slice(0, n) : ""; }
  function liste(v){ return Array.isArray(v) ? v : []; }
  function plat(t){ return String(t==null?"":t).normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase(); }
  function cle(t){ return plat(t).replace(/[^a-z0-9]+/g,""); }
  function deux(n){ return ("0"+n).slice(-2); }
  function compte(n, mot){ return n ? n+" "+mot+(n>1?"s":"") : "aucune "+mot; }
  function condense(t){                                               // deux sommes courtes du texte : assez pour reconnaître un même plan
    var a=0x811c9dc5, b=0x01234567;
    for(var i=0;i<t.length;i++){ var c=t.charCodeAt(i); a=Math.imul(a^c, 0x01000193); b=Math.imul(b^c, 0x5bd1e995)^(b>>>15); }
    return ("0000000"+(a>>>0).toString(16)).slice(-8)+("0000000"+(b>>>0).toString(16)).slice(-8);
  }
  /* Signature du contenu utile d'un plan proposé : dents, actes et séances, sans tenir compte des majuscules,
     des accents ni des espaces. ADIA Clinic peut redéposer le même plan avec une autre date de validation
     (reclassement depuis un autre appareil) : c'est à cette signature qu'on reconnaît un plan déjà repris ou écarté. */
  function signature(dents, seances){
    function net(t){ return plat(t).replace(/\s+/g," ").trim(); }
    return condense(JSON.stringify([
      dents.map(function(d){ return [d.dent, net(d.actes)]; }).sort(function(x, y){ return x[0]<y[0] ? -1 : x[0]>y[0] ? 1 : 0; }),
      seances.map(function(s){ return [s.duree, net(s.actes)]; })
    ]));
  }

  /* ---------- lire un fichier ----------
     Renvoie { ok:true, plan } ou { ok:false, raison } ; raison : « illisible », « type », « version », « vide »
     (rien à reprendre) ou « dossier » (fichier d'un autre patient). Tout champ absent est toléré. */
  function lire(contenu, dossier, modifie){
    var o;
    try{ o=JSON.parse(String(contenu==null?"":contenu).replace(/^\ufeff/,"")); }catch(e){ return { ok:false, raison:"illisible" }; }
    if(!o || typeof o!=="object" || Array.isArray(o)) return { ok:false, raison:"illisible" };
    if(o.type!=="plan-propose") return { ok:false, raison:"type" };
    if(o.version!=null && !(Number(o.version)<=1)) return { ok:false, raison:"version" };
    /* Le numéro de dossier écrit dans le fichier doit être celui du patient affiché : un fichier rangé
       par erreur dans le dossier d'un autre patient n'est jamais proposé. */
    var n=texte(o.dossier, MAX.dossier);
    if(!n || n!==texte(dossier, MAX.dossier)) return { ok:false, raison:"dossier" };

    var ignorees=0, dents=[], parDent={}, seances=[], alertes=[];
    liste(o.dents).forEach(function(l){
      var objet=l && typeof l==="object";
      var d=objet ? texte(l.dent, 4) : "";
      var a=objet ? (Array.isArray(l.actes) ? l.actes : (typeof l.actes==="string" ? [l.actes] : [])) : [];
      a=a.slice(0, MAX.actes).map(function(x){ return texte(x, MAX.acte); }).filter(Boolean);
      if(!FDI.test(d) || !a.length || (!parDent[d] && dents.length>=MAX.dents)){ ignorees++; return; }
      var t=a.join(" + ");
      if(parDent[d]) parDent[d].actes=(parDent[d].actes+" + "+t).slice(0, MAX.dent);       // même dent sur deux lignes : une seule ligne au plan
      else { parDent[d]={ dent:d, actes:t.slice(0, MAX.dent) }; dents.push(parDent[d]); }
    });
    liste(o.seances).forEach(function(s){
      var duree="", actes="";
      if(s && typeof s==="object"){
        var m=typeof s.duree==="number" ? s.duree : parseInt(texte(s.duree, 8), 10);
        if(isFinite(m) && m>0 && m<=MAX.duree) duree=String(Math.round(m));
        actes=Array.isArray(s.actes) ? s.actes.map(function(x){ return texte(x, MAX.seance); }).filter(Boolean).join(" ; ").slice(0, MAX.seance) : texte(s.actes, MAX.seance);
      }
      if((!duree && !actes) || seances.length>=MAX.seances){ ignorees++; return; }
      seances.push({ duree:duree, actes:actes });
    });
    liste(o.alertes).slice(0, MAX.alertes).forEach(function(a){
      a=texte(a, MAX.alerte);
      if(a && !alertes.some(function(x){ return cle(x)===cle(a); })) alertes.push(a);
    });
    if(!dents.length && !seances.length) return { ok:false, raison:"vide" };

    var t=Date.parse(typeof o.valide_le==="string" ? o.valide_le : "");
    if(isNaN(t) && modifie>0) t=Number(modifie);                       // sans date de validation : la date du fichier
    var c=/^(\d{4})-(\d{2})-(\d{2})/.exec(typeof o.consultation==="string" ? o.consultation : "");
    return { ok:true, plan:{
      dossier:n, patient:texte(o.patient, MAX.nom), consultation:c ? c[0] : "",
      valide_le:isNaN(t) ? "" : new Date(t).toISOString(), instant:isNaN(t) ? 0 : t,
      dents:dents, seances:seances, alertes:alertes,
      allergies:texte(o.allergies, MAX.champ), antecedents:texte(o.antecedents, MAX.champ), complements:texteLong(o.complements, MAX.complements),
      ignorees:ignorees, signature:signature(dents, seances)
    } };
  }

  /* ---------- parmi plusieurs lectures, la plus récemment validée ---------- */
  function choisir(lectures){
    var m=null;
    liste(lectures).forEach(function(l){ if(l && l.ok && (!m || l.plan.instant>m.instant)) m=l.plan; });
    return m;
  }

  /* ---------- chercher dans le dossier du patient ----------
     « dir » : le dossier du patient (File System Access). Tous les fichiers « ADIA-plan-propose….json » sont lus,
     sauf les copies « .precedent ». Aucune erreur ne remonte : un fichier illisible est seulement compté. */
  async function chercher(dir, dossier){
    var lectures=[], recent=0;
    for await (var e of dir.entries()){
      var nom=e[0], h=e[1];
      if(!h || h.kind!=="file" || !NOM.test(nom) || PRECEDENT.test(nom)) continue;
      if(lectures.length>=MAX.fichiers) break;
      try{
        var f=await h.getFile(); recent=Math.max(recent, f.lastModified||0);
        lectures.push(f.size>MAX.octets ? { ok:false, raison:"illisible" } : lire(await f.text(), dossier, f.lastModified));
      }catch(x){ lectures.push({ ok:false, raison:"illisible" }); }
    }
    var illisibles=lectures.filter(function(l){ return !l.ok && l.raison!=="dossier"; }).length;
    return { plan:choisir(lectures), trouves:lectures.length, illisibles:illisibles,
             tousIllisibles:lectures.length>0 && illisibles===lectures.length, repere:"illisible:"+recent };
  }

  /* ---------- faut-il encore le proposer ? ----------
     « connues » : les signatures des plans déjà repris ou écartés pour ce dossier, sur ce poste.
     La date de validation ne compte pas ici : elle sert à choisir le plus récent et à l'afficher. */
  function aProposer(plan, connues){ return liste(connues).indexOf(plan.signature)<0; }

  /* ---------- ce que contient le plan affiché ---------- */
  function compter(o){
    o=(o && typeof o==="object") ? o : {};
    var t=(o.teeth && typeof o.teeth==="object") ? o.teeth : {};
    return {
      dents:Object.keys(t).filter(function(k){ return String(t[k]||"").trim(); }).length,
      seances:liste(o.sessions).filter(function(s){ return s && (String(s.actes||"").trim() || String(s.duree||"").trim()); }).length
    };
  }

  /* ---------- conversion vers le plan omnipratique ----------
     Les dents et les séances viennent du plan proposé. Le patient, la date, le correspondant et les listes du
     poste sont gardés ; allergies, antécédents et observations ne sont remplis que s'ils étaient vides ; une
     alerte déjà cochée reste cochée. Une alerte que le poste ne connaît pas est écrite dans les observations. */
  function convertir(plan, actuel){
    actuel=(actuel && typeof actuel==="object") ? actuel : {};
    var p0=(actuel.p && typeof actuel.p==="object") ? actuel.p : {};
    function garde(c, propose){ return String(p0[c]||"").trim() ? String(p0[c]) : propose; }
    var teeth={}; plan.dents.forEach(function(d){ teeth[d.dent]=d.actes; });
    var sessions=plan.seances.map(function(s){ return { duree:s.duree, actes:s.actes }; });
    if(!sessions.length) sessions=[{ duree:"", actes:"" }];
    var connues=Array.isArray(actuel.alertsList) ? actuel.alertsList : ALERTES_ORIGINE, alerts={}, libres=[];
    Object.keys(actuel.alerts||{}).forEach(function(k){ alerts[k]=!!actuel.alerts[k]; });
    plan.alertes.forEach(function(a){
      var c=cle(a), trouvee=null;
      connues.forEach(function(x){ if(!trouvee && x && x.key && (String(x.key).toLowerCase()===a.toLowerCase() || cle(x.key)===c || cle(x.label)===c)) trouvee=x; });
      if(trouvee) alerts[trouvee.key]=true; else libres.push(a);
    });
    var complements=garde("complements", plan.complements);
    libres.forEach(function(a){
      var l="Alerte signalée : "+a;
      if(complements.indexOf(l)<0) complements=complements.replace(/\s+$/,"")+(complements.trim()?"\n":"")+l;
    });
    var o={
      teeth:teeth, alerts:alerts, bprf:actuel.bprf||"", sessions:sessions, activeTooth:null, activeSession:0,
      p:{ nom:p0.nom||"", dossier:p0.dossier||"", correspondant:p0.correspondant||"", date:p0.date||"",
          allergies:garde("allergies", plan.allergies), atcd:garde("atcd", plan.antecedents), complements:complements }
    };
    ["actsList","alertsList","correspondents"].forEach(function(k){ if(actuel[k]) o[k]=actuel[k]; });
    return { plan:o, alertesLibres:libres };
  }

  /* ---------- empreinte du contenu repris : sert à voir la première modification ----------
     Le nom, le numéro, la date et le correspondant n'en font pas partie : les compléter n'est pas relire le plan. */
  function empreinte(o){
    o=(o && typeof o==="object") ? o : {};
    var t=o.teeth||{}, a=o.alerts||{}, p=o.p||{};
    return JSON.stringify([
      Object.keys(t).filter(function(k){ return String(t[k]||"")!==""; }).sort().map(function(k){ return [k, String(t[k])]; }),
      liste(o.sessions).map(function(s){ return [String((s&&s.duree)||""), String((s&&s.actes)||"")]; }),
      Object.keys(a).filter(function(k){ return a[k]; }).sort(),
      [String(p.allergies||""), String(p.atcd||""), String(p.complements||"")]
    ]);
  }

  /* ---------- les phrases du bandeau ---------- */
  function jour(iso){ var d=new Date(iso||NaN); return isNaN(d) ? "" : deux(d.getDate())+"/"+deux(d.getMonth()+1)+"/"+d.getFullYear(); }
  function jourSimple(aaaammjj){ var c=/^(\d{4})-(\d{2})-(\d{2})$/.exec(aaaammjj||""); return c ? c[3]+"/"+c[2]+"/"+c[1] : ""; }
  function annonce(plan){
    var j=jour(plan.valide_le);
    return "ADIA Clinic propose un plan pour ce patient"+(j?", validé le "+j:"")+" : "+compte(plan.dents.length,"dent")+", "+compte(plan.seances.length,"séance")+".";
  }
  function deja(c){
    var m=[]; if(c.dents) m.push(compte(c.dents,"dent")); if(c.seances) m.push(compte(c.seances,"séance"));
    return "Le plan actuel contient déjà "+m.join(" et ")+".";
  }
  function lignesIgnorees(n){ return n>1 ? n+" lignes n\u2019ont pas pu être reprises." : "1 ligne n\u2019a pas pu être reprise."; }
  function alertesNotees(n){
    return n>1 ? n+" alertes ne sont pas dans votre liste : elles sont notées dans les observations, en bas du plan."
               : "1 alerte n\u2019est pas dans votre liste : elle est notée dans les observations, en bas du plan.";
  }
  /* Deux noms sans aucun mot commun : on le signale, sans rien bloquer (le numéro de dossier fait foi). */
  function nomDifferent(a, b){
    function mots(t){ return plat(t).split(/[^a-z0-9]+/).filter(function(m){ return m.length>1 && CIVILITES.indexOf(m)<0; }); }
    var A=mots(a), B=mots(b);
    return !!A.length && !!B.length && !A.some(function(m){ return B.indexOf(m)>=0; });
  }

  var E={ lire:lire, choisir:choisir, chercher:chercher, aProposer:aProposer, signature:signature, compter:compter, convertir:convertir, empreinte:empreinte,
          annonce:annonce, deja:deja, lignesIgnorees:lignesIgnorees, alertesNotees:alertesNotees, nomDifferent:nomDifferent,
          jour:jour, jourSimple:jourSimple, NOM:NOM, MAX:MAX };
  window.ADIAPlanPropose=E;


  /* ================= 2. Le bandeau de la page du plan ================= */

  if(typeof document==="undefined") return;                            // essais hors navigateur : la première partie suffit

  var CLE_RETENU="adia-plan-propose-v1";      // ce poste : par dossier, les signatures des plans déjà repris ou écartés
  var CLE_SUITE="adia-plan-propose-repris";   // cette fenêtre : une reprise vient d'être faite, bandeau « à vérifier » à montrer
  var GARDES=400, PAR_DOSSIER=12;             // dossiers retenus au plus, et signatures par dossier
  var boite=null, affiche=null, cherche="", plusTard={}, occupe=false, dernierePasse=0, minuterie=0;

  var CSS=
    /* « padding » en haut, et non « margin » : une marge traverserait le corps de la page et laisserait voir le fond d'origine */
    "#adiaPlanPropose{margin:0 40px -28px;padding-top:16px;font-family:'Inter',system-ui,-apple-system,'Segoe UI',Roboto,Arial,sans-serif;font-size:16px;line-height:24px;color:#16212e}"
    +"#adiaPlanPropose:empty{display:none}"
    +"#adiaPlanPropose .pp-carte{display:flex;flex-wrap:wrap;align-items:center;gap:12px 16px;padding:16px 20px;background:#fff;border:1px solid #dbe2ea;border-radius:14px;box-shadow:0 1px 2px rgba(22,33,46,.05),0 4px 14px rgba(22,33,46,.06)}"
    +"#adiaPlanPropose .pp-texte{flex:1 1 340px;min-width:0}"
    +"#adiaPlanPropose p{margin:0;overflow-wrap:anywhere}"
    +"#adiaPlanPropose .pp-phrase{font-weight:600}"
    +"#adiaPlanPropose .pp-aide{margin-top:4px;font-size:14px;line-height:20px;font-weight:400;color:#3d4a5c}"
    +"#adiaPlanPropose .pp-verifier{display:table;margin-top:8px;padding:4px 10px;border-radius:6px;background:#fef3d9;color:#8a5a00;font-size:14px;line-height:20px}"
    +"#adiaPlanPropose .pp-erreur{margin-top:8px;font-size:14px;line-height:20px;font-weight:600;color:#be123c}"
    +"#adiaPlanPropose .pp-boutons{display:flex;flex-wrap:wrap;align-items:center;justify-content:flex-end;gap:8px;margin-left:auto}"
    +"#adiaPlanPropose button{display:inline-flex;align-items:center;justify-content:center;min-height:48px;padding:0 20px;border-radius:10px;font:600 16px/1.2 'Inter',system-ui,-apple-system,'Segoe UI',Roboto,Arial,sans-serif;cursor:pointer;transition:background .12s ease-out}"
    +"#adiaPlanPropose button:active{transform:scale(.98)}"
    +"#adiaPlanPropose button:disabled{color:#b4bfcc;background:#e9edf2;border-color:#e9edf2;cursor:default;transform:none}"
    +"#adiaPlanPropose .pp-discret{color:#123b63;background:#e7eef6;border:1px solid #e7eef6}"
    +"#adiaPlanPropose .pp-discret:hover:not(:disabled){background:#d8e4f0;border-color:#d8e4f0}"
    +"#adiaPlanPropose .pp-secondaire{color:#16212e;background:#fff;border:1px solid #8291a5}"
    +"#adiaPlanPropose .pp-secondaire:hover:not(:disabled){background:#f4f6f9}"
    +"#adiaPlanPropose .pp-danger{color:#be123c;background:#fff;border:1px solid #be123c}"
    +"#adiaPlanPropose .pp-danger:hover:not(:disabled){background:#fde8ed}"
    +"#adiaPlanPropose .pp-lien{min-height:44px;padding:0 10px;color:#3d4a5c;background:transparent;border:0;font-size:14px;font-weight:400;text-decoration:underline}"
    +"#adiaPlanPropose .pp-lien:hover:not(:disabled){color:#16212e}"
    +"#adiaPlanPropose .pp-carte.pp-repris{background:#fef3d9;border-color:#f0d9a3;box-shadow:none;color:#8a5a00}"
    +"#adiaPlanPropose .pp-carte.pp-repris .pp-aide{color:#8a5a00}"
    +"#adiaPlanPropose .pp-carte.pp-note{padding:10px 16px;box-shadow:none;font-size:14px;line-height:20px;color:#3d4a5c}"
    +"#adiaPlanPropose .pp-carte.pp-note .pp-phrase{font-weight:400}"
    +"@media screen and (max-width:820px){#adiaPlanPropose{margin:0 6px;padding-top:8px}#adiaPlanPropose .pp-boutons{margin-left:0;justify-content:flex-start}}"
    +"@media (prefers-reduced-motion:reduce){#adiaPlanPropose button{transition:none}#adiaPlanPropose button:active{transform:none}}"
    +"@media print{#adiaPlanPropose{display:none !important}}";

  /* ---------- ce que la page sait ---------- */
  function pont(){ return window.adiaPlanPont||null; }
  function planActuel(){ try{ return JSON.parse(localStorage.getItem("omni_plan_current")||"{}")||{}; }catch(e){ return {}; } }
  function lectureSeule(){ try{ var A=window.ADIA_ACCES; return !!A && A.evaluer(A.etat()).acces==="lecture"; }catch(e){ return false; } }

  /* ---------- ce que le poste retient ---------- */
  function memoire(){
    try{ var m=JSON.parse(localStorage.getItem(CLE_RETENU)||"null"); if(m && Array.isArray(m.plans) && Array.isArray(m.illisibles)) return m; }catch(e){}
    return { plans:[], illisibles:[] };
  }
  function valeur(l, n){ var v=""; l.forEach(function(x){ if(x && x[0]===n) v=x[1]; }); return v; }
  function noter(quoi, n, v){
    var m=memoire();
    m[quoi]=m[quoi].filter(function(x){ return x && x[0]!==n; });
    if(v) m[quoi].push([n, v]);
    m[quoi]=m[quoi].slice(-GARDES);
    try{ localStorage.setItem(CLE_RETENU, JSON.stringify(m)); }catch(e){}
  }
  function connues(n){ return liste(valeur(memoire().plans, n)); }
  function retenir(n, sig){ var l=connues(n).filter(function(x){ return x!==sig; }); l.push(sig); noter("plans", n, l.slice(-PAR_DOSSIER)); }
  function oublier(n, sig){ var l=connues(n).filter(function(x){ return x!==sig; }); noter("plans", n, l.length ? l : null); }
  function suite(){ try{ var s=JSON.parse(sessionStorage.getItem(CLE_SUITE)||"null"); return (s && s.dossier) ? s : null; }catch(e){ return null; } }
  function noterSuite(s){ try{ if(s) sessionStorage.setItem(CLE_SUITE, JSON.stringify(s)); else sessionStorage.removeItem(CLE_SUITE); }catch(e){} }

  /* ---------- le bandeau : posé au-dessus du plan, dans le fil de la page ---------- */
  function el(nom, classe, contenu){ var e=document.createElement(nom); if(classe) e.className=classe; if(contenu!=null) e.textContent=contenu; return e; }
  function bouton(classe, libelle, action, aide){ var b=el("button", classe, libelle); b.type="button"; if(aide) b.title=aide; b.addEventListener("click", action); return b; }
  function poser(){
    if(!document.getElementById("adiaPlanProposeStyle")){ var st=el("style"); st.id="adiaPlanProposeStyle"; st.textContent=CSS; document.head.appendChild(st); }
    if(!boite){
      boite=el("div"); boite.id="adiaPlanPropose"; boite.className="noprint";
      boite.setAttribute("role","region"); boite.setAttribute("aria-label","Plan proposé par ADIA Clinic"); boite.setAttribute("aria-live","polite");
    }
    if(boite.parentNode!==document.body){
      var plan=document.getElementById("dc-root");
      document.body.insertBefore(boite, (plan && plan.parentNode===document.body) ? plan : document.body.firstChild);
    }
  }
  /* « lignes » : [classe, texte] ; « boutons » : de gauche à droite, l'action attendue à droite. */
  function montrer(classe, lignes, boutons, aViser){
    poser(); clearTimeout(minuterie);
    var carte=el("div","pp-carte"+(classe?" "+classe:"")), t=el("div","pp-texte"), b=el("div","pp-boutons");
    lignes.forEach(function(l){ if(l && l[1]) t.appendChild(el("p", l[0], l[1])); });
    boutons.forEach(function(x){ b.appendChild(x); });
    carte.appendChild(t); carte.appendChild(b);
    boite.textContent=""; boite.appendChild(carte);
    if(aViser) try{ aViser.focus(); }catch(e){}
  }
  function retirer(){ clearTimeout(minuterie); affiche=null; occupe=false; if(boite) boite.textContent=""; }

  /* ---------- 1. la proposition ---------- */
  function montrerOffre(n, plan, erreur, viser){
    affiche={ genre:"offre", dossier:n, plan:plan };
    var c=jourSimple(plan.consultation), reprise=bouton("pp-discret","Reprendre ce plan", reprendre);
    montrer("", [
      ["pp-phrase", annonce(plan)],
      ["pp-aide", c ? "Consultation du "+c+"." : ""],
      ["pp-verifier", nomDifferent(plan.patient, (planActuel().p||{}).nom) ? "Nom noté dans ADIA Clinic : "+plan.patient+". Vérifiez que c\u2019est bien ce patient." : ""],
      ["pp-verifier", plan.ignorees ? lignesIgnorees(plan.ignorees) : ""],
      ["pp-erreur", erreur||""]
    ], [
      bouton("pp-lien","Ne pas reprendre", ecarter, "Ne plus proposer ce plan pour ce patient"),
      bouton("pp-secondaire","Plus tard", function(){ if(occupe) return; plusTard[n]=plan.signature; retirer(); }, "Le proposer de nouveau à la prochaine ouverture"),
      reprise
    ], viser ? reprise : null);
  }

  /* Le patient et la licence sont revus à chaque clic : rien n'est repris pour un autre patient, ni en lecture seule. */
  function encoreBon(){
    if(occupe || !affiche || affiche.genre!=="offre") return false;
    var P=pont(), n=affiche.dossier;
    if(!P || P.patient()!==n || (planActuel().p||{}).dossier!==n){ retirer(); return false; }
    if(lectureSeule()){ montrerOffre(n, affiche.plan, "Ce poste est en lecture seule : le plan ne peut pas être repris."); return false; }
    return true;
  }

  function reprendre(){
    if(!encoreBon()) return;
    var c=compter(planActuel());
    if(!c.dents && !c.seances){ appliquer(); return; }
    /* Plan déjà rempli : on demande sur place, et rien n'est remplacé sans ce second clic. */
    var n=affiche.dossier, plan=affiche.plan, non=bouton("pp-secondaire","Annuler", function(){ if(!occupe) montrerOffre(n, plan, "", true); });
    montrer("", [
      ["pp-phrase", deja(c)],
      ["pp-aide", "Le plan d\u2019ADIA Clinic prendra sa place. L\u2019ancien plan sera gardé en copie dans le dossier du patient."]
    ], [ non, bouton("pp-danger","Remplacer le plan actuel", appliquer) ], non);
  }

  async function appliquer(){
    if(!encoreBon()) return;
    var n=affiche.dossier, plan=affiche.plan, conv=convertir(plan, planActuel());
    occupe=true;
    [].forEach.call(boite.querySelectorAll("button"), function(b){ b.disabled=true; });
    noterSuite({ dossier:n, signature:plan.signature, ignorees:plan.ignorees, alertes:conv.alertesLibres.length, empreinte:empreinte(conv.plan) });
    var r=null;
    try{ r=await pont().reprendre(conv.plan); }catch(e){}
    if(r && r.ok) return;                                              // le dossier a le nouveau plan : la page se recharge et l'affiche
    noterSuite(null); occupe=false;
    if(r && r.raison==="patient"){ retirer(); return; }
    montrerOffre(n, plan, (r && r.raison==="conflit")
      ? "Le plan de ce dossier a été modifié sur un autre poste. Choisissez d\u2019abord la version à garder, tout en bas de la page."
      : "Le plan n\u2019a pas pu être enregistré dans le dossier du patient : rien n\u2019a été changé. Réessayez dans un instant.", true);
  }

  /* « Ne pas reprendre » : ce plan-là n'est plus proposé sur ce poste, même redéposé à une autre date. Trente secondes pour se raviser. */
  function ecarter(){
    if(occupe || !affiche || affiche.genre!=="offre") return;
    var n=affiche.dossier, plan=affiche.plan, dejaConnue=connues(n).indexOf(plan.signature)>=0;
    retenir(n, plan.signature);
    affiche={ genre:"ecarte", dossier:n };
    var remettre=bouton("pp-secondaire","Remettre", function(){ if(!dejaConnue) oublier(n, plan.signature); montrerOffre(n, plan, "", true); });
    montrer("pp-note", [["pp-phrase","Ce plan ne sera plus proposé pour ce patient."]], [remettre], remettre);
    minuterie=setTimeout(function(){ if(affiche && affiche.genre==="ecarte") retirer(); }, 30000);
  }

  /* ---------- 2. après la reprise : « à vérifier », jusqu'à la fermeture ou la première modification ---------- */
  function montrerRepris(s){
    affiche={ genre:"repris", dossier:s.dossier, empreinte:s.empreinte };
    montrer("pp-repris", [
      ["pp-phrase","Plan repris d\u2019ADIA Clinic : à vérifier avant le devis."],
      ["pp-aide", s.ignorees ? lignesIgnorees(s.ignorees) : ""],
      ["pp-aide", s.alertes ? alertesNotees(s.alertes) : ""]
    ], [ bouton("pp-secondaire","Fermer", function(){ noterSuite(null); retirer(); }) ]);
  }

  /* ---------- 3. fichier présent mais illisible : une ligne discrète, une seule fois ---------- */
  function montrerIllisible(n, repere){
    affiche={ genre:"illisible", dossier:n };
    montrer("pp-note", [["pp-phrase","Un plan proposé par ADIA Clinic est dans le dossier de ce patient, mais il n\u2019a pas pu être lu."]],
      [ bouton("pp-secondaire","Fermer", function(){ noter("illisibles", n, repere); retirer(); }) ]);
  }

  /* ---------- regarder le dossier du patient affiché ---------- */
  async function regarder(n){
    dernierePasse=Date.now();
    var s=suite();
    if(s){
      if(s.dossier===n && empreinte(planActuel())===s.empreinte){ if(s.signature) retenir(n, s.signature); montrerRepris(s); return; }
      noterSuite(null);
    }
    if(lectureSeule()) return;                                         // lecture seule : rien n'est proposé
    var r=null;
    try{ var dir=await pont().dossier(n); if(!dir) return; r=await chercher(dir, n); }catch(e){ return; }   // pas d'accès au dossier : rien, sans erreur
    var P=pont();
    if(!P || P.patient()!==n || lectureSeule()) return;                // le patient a changé pendant la lecture
    if(affiche && affiche.genre!=="illisible") return;                 // un bandeau attend déjà une réponse
    if(r.plan){
      if(aProposer(r.plan, connues(n)) && plusTard[n]!==r.plan.signature) montrerOffre(n, r.plan);
      else if(affiche) retirer();
    }
    else if(r.tousIllisibles && valeur(memoire().illisibles, n)!==r.repere){ if(!affiche) montrerIllisible(n, r.repere); }
    else if(affiche) retirer();
  }

  /* À l'ouverture, puis quand le numéro de dossier change. La page ne donne le numéro qu'une fois le plan
     de ce patient à l'écran : pendant la frappe ou un changement de patient, rien n'est cherché. */
  function tour(){
    var P=pont(); if(!P || !document.body) return;
    var n=P.patient();
    if(affiche && affiche.dossier!==n) retirer();                      // autre patient : le bandeau n'a plus lieu d'être
    if(affiche && affiche.genre==="repris" && empreinte(planActuel())!==affiche.empreinte){ noterSuite(null); retirer(); }
    if(affiche && boite && !boite.isConnected) poser();
    if(!n){ cherche=""; return; }
    if(n!==cherche){ cherche=n; regarder(n); }
  }
  /* De retour sur la fenêtre (ADIA Clinic vient peut-être de déposer le plan) : on regarde de nouveau. */
  function revoir(){ if(Date.now()-dernierePasse>5000 && (!affiche || affiche.genre==="illisible")) cherche=""; }
  window.addEventListener("focus", revoir);
  document.addEventListener("visibilitychange", function(){ if(!document.hidden) revoir(); });
  setInterval(tour, 700);
})();
