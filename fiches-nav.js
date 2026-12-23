/* ADIA — barre de passage entre les documents d'une même intervention,
   et mise en mémoire des pages pour un usage sans internet.
   Chargé par la fiche d'intervention et ses documents (version du cabinet et version omnipratique).
   Les données de l'intervention sont déjà partagées (stockage local du navigateur) :
   on passe d'un document à l'autre dans la même fenêtre, sans revenir à la fiche. */
(function(){
  "use strict";
  var OMNI = /omnipratique/i.test(location.pathname) || /[?&]profil=omni\b/.test(location.search);
  var DOCS = OMNI ? [
    ["plan-omnipratique.html","Plan","Plan de traitement"],
    ["devis-omnipratique.html","Devis","Devis"],
    ["devis-a-prevoir.html?profil=omni","À prévoir","Devis prothétique à prévoir"],
    ["fiche-omnipratique.html","Intervention","Fiche d'intervention"],
    ["labo-omnipratique.html","Labo","Fiche de laboratoire"],
    ["consignes-omnipratique.html","Consignes","Consignes au patient"],
    ["tracabilite-omnipratique.html","Traçabilité","Traçabilité"]
  ] : [
    ["plan-de-traitement.html","Plan","Plan de traitement"],
    ["devis-chirurgie.html","Devis","Devis"],
    ["devis-a-prevoir.html","À prévoir","Devis prothétique à prévoir"],
    ["fiche-intervention.html","Intervention","Fiche d'intervention"],
    ["consignes-chirurgie.html","Consignes","Consignes au patient"],
    ["liaison-prothese.html","Liaison","Fiche de liaison"],
    ["passeport-implantaire.html","Passeport","Passeport implantaire"],
    ["tracabilite.html","Traçabilité","Traçabilité"]
  ];
  // Omnipratique : la liaison implantaire et le passeport n'apparaissent que si des implants sont saisis.
  var avecImplants=false;
  if(OMNI){
    try{
      var h=JSON.parse(localStorage.getItem("adia-omni-handoff-v1")||"null");
      avecImplants=!!(h && h.implants && h.implants.length) || /passeport|liaison/i.test(location.pathname);
    }catch(e){}
    DOCS.push(["liaison-prothese.html?profil=omni","Liaison","Fiche de liaison"]);
    DOCS.push(["passeport-implantaire.html?profil=omni","Passeport","Passeport implantaire"]);
  }
  /* Parcours unique : la barre montre les fiches cochées pour ce patient dans « Patients du jour ».
     Sans choix, ou si le plan affiché n'est pas celui du patient ouvert, elle les montre toutes. */
  var choisies=null;
  if(OMNI){
    try{
      var pts=JSON.parse(localStorage.getItem("adia-patients-v1")||"null"), pat=null, pl=JSON.parse(localStorage.getItem("omni_plan_current")||"null");
      pts.liste.forEach(function(p){ if(p.id===pts.actif.omni) pat=p; });
      var ident=(pl&&pl.p)||{}, plat=function(t){ return String(t||"").replace(/\s+/g," ").trim().toLowerCase(); };
      if(pat && pat.fiches && (pat.dossier && ident.dossier ? pat.dossier===ident.dossier : plat(pat.nom+" "+(pat.prenom||""))===plat(ident.nom))) choisies=pat.fiches.split(",");
    }catch(e){}
  }
  var IDS={ "Plan":"plan","Devis":"devis","À prévoir":"aprevoir","Intervention":"fiche","Labo":"labo","Consignes":"consignes","Traçabilité":"tracabilite","Liaison":"liaison","Passeport":"passeport" };
  if(choisies){
    var ouverte=(location.pathname.split("/").pop()||"").toLowerCase();
    DOCS=DOCS.filter(function(d){ return d[1]==="Liaison" || d[1]==="Passeport" || choisies.indexOf(IDS[d[1]])>=0 || d[0].split("?")[0]===ouverte; });
  }
  function cochee(d){ return !!choisies && choisies.indexOf(IDS[d[1]])>=0; }
  // La fiche prévient la barre dès qu'un implant est ajouté ou retiré.
  window.adiaNavPasseport=function(oui){
    avecImplants=!!oui;
    [].forEach.call(document.querySelectorAll("#adiaNav a[data-implants]"), function(a){ a.style.display=avecImplants?"":"none"; });
    numeroter(document);
  };
  /* Les numéros suivent les fiches montrées. */
  function numeroter(ou){ var i=0; [].forEach.call(ou.querySelectorAll("#adiaNav a .n, a .n"), function(n){ if(n.parentNode.style.display!=="none" && (ou!==document || n.closest("#adiaNav"))){ ++i; n.textContent=n.parentNode.classList.contains("fait") ? "✓" : i; } }); }

  /* Le patient affiché (nom et n° de dossier, lus là où la page les range) et ce qui est déjà fait pour lui.
     Mêmes règles que « Patients du jour » : le calcul est celui de patients.js. */
  function patientDuMenu(nav, qui, ici, apres){
    var EX=OMNI?"omni":"implanto", avant="", PLAN=OMNI?"omni_plan_current":"bitton_fiche_current";
    var FICHE=OMNI?"omni-fiche-v1":"fiche-intervention-v1", PASSAGE=OMNI?"adia-omni-handoff-v1":"adia-fiches-handoff-v1";
    function lu(c){ try{ return JSON.parse(localStorage.getItem(c)||"null")||{}; }catch(e){ return {}; } }
    function plat(t){ return String(t||"").replace(/\s+/g," ").trim().toLowerCase(); }
    function maj(){
      if(!nav.isConnected){ clearInterval(suivi); return; }
      if(document.getElementById("adiaAutrePatient")) return;             // fenêtre arrêtée : elle garde ce qu'elle affichait
      var o=/^(plan-|devis-)/.test(ici) || /source=plan/.test(location.search) ? (lu(PLAN).p||{}) : lu(/^fiche-/.test(ici)?FICHE:PASSAGE);
      var nom=[o.nom,o.prenom].filter(Boolean).join(" ").trim(), num=String(o.dossier||"").trim(), faits=[];
      try{
        var P=window.ADIAPatients; if(P) P.garder(EX);
        var e=P && P.etat(), p=null;
        if(e) e.liste.forEach(function(x){ if(x.id===e.actif[EX]) p=x; });
        if(p && (p.dossier && num ? p.dossier===num : plat(p.nom+" "+(p.prenom||""))===plat(nom)))
          faits=P.avancement(p, true).filter(function(d){ return d.fait; }).map(function(d){ return d.id; });
      }catch(e){}
      var etat=nom+"|"+num+"|"+faits.join(","); if(etat===avant) return; avant=etat;
      qui.textContent=nom || (num ? "Patient sans nom" : "");
      if(num){ var s=document.createElement("small"); s.textContent="Dossier n° "+num; qui.appendChild(s); }
      [].forEach.call(nav.querySelectorAll("a[data-id]"), function(a){
        var f=faits.indexOf(a.getAttribute("data-id"))>=0; a.classList.toggle("fait", f);
        if(f) a.setAttribute("aria-label", a.querySelector(".long").textContent+", fait"); else a.removeAttribute("aria-label");
      });
      numeroter(nav); apres();
    }
    var suivi=setInterval(maj, 1500);
    maj();
    if(window.ADIAPatients) return;
    ["saisies.js","patients.js"].forEach(function(f){ var sc=document.createElement("script"); sc.src=f; sc.async=false; sc.onload=maj; document.head.appendChild(sc); });
  }

  function poser(){
    if(document.getElementById("adiaNav")) return;
    var ici=(location.pathname.split("/").pop()||"index.html").toLowerCase();
    function page(h){ return h.split("?")[0]; }
    var st=document.createElement("style");
    st.textContent=
      "@font-face{font-family:'Inter';font-style:normal;font-weight:100 900;font-display:swap;src:url('fonts/InterVariable.woff2') format('woff2')}"
      +"#adiaNav{position:sticky;top:0;z-index:90;background:#123b63;"
      +"font-family:'Inter',system-ui,-apple-system,'Segoe UI',Roboto,Arial,sans-serif;box-shadow:0 2px 8px rgba(0,0,0,.18)}"
      +"#adiaNav .liens{display:flex;gap:6px;padding:6px 8px}"
      +"#adiaNav .qui{padding:7px 14px 1px;color:#fff;font-size:15px;line-height:20px;font-weight:700;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}"
      +"#adiaNav .qui:empty{display:none}#adiaNav .qui small{margin-left:8px;font-size:13px;font-weight:500;color:#cfdded}"
      +"#adiaNav a.fait .n{background:#1a7a3a;color:#fff}"
      +"#adiaNav a{flex:1 1 0;min-width:0;min-height:44px;display:flex;align-items:center;justify-content:center;"
      +"padding:0 6px;border-radius:9px;color:#dbe7f5;text-decoration:none;font-size:15px;font-weight:600;"
      +"white-space:nowrap;overflow:hidden;text-overflow:ellipsis}"
      +"#adiaNav a:hover{background:rgba(255,255,255,.14);color:#fff}"
      +"#adiaNav a[aria-current=page]{background:#fff;color:#123b63}"
      +"@media (max-width:1179px){#adiaNav .liens{overflow-x:auto}#adiaNav a{padding:0 8px;flex:1 0 auto}}"
      +"@media (max-width:480px){#adiaNav .liens{gap:3px;padding:5px 4px}#adiaNav a{font-size:13px;padding:0 6px}}"
      // Grand écran : la barre devient un menu fixe à gauche, avec le nom complet des documents.
      +"#adiaNav .rail{display:none}#adiaNav .long{display:none}"
      +"@media screen and (min-width:1180px){"
      +"html.adiaRail body{padding-left:216px !important}"
      // les petits messages fixés en bas à gauche se décalent pour ne pas recouvrir le menu
      +"html.adiaRail body [style*='position: fixed'][style*='left: 12px'],html.adiaRail body [style*='position: fixed'][style*='left: 16px']{left:228px !important}"
      +"#adiaNav{position:fixed;top:0;left:0;bottom:0;width:216px;display:flex;flex-direction:column;gap:2px;padding:16px 10px;overflow:auto;box-shadow:none}"
      +"#adiaNav .liens{display:contents}#adiaNav a.adiaNavMarque{order:-2}"
      +"#adiaNav .qui{order:-1;margin:4px 0 2px;padding:8px 10px;border-radius:10px;background:rgba(255,255,255,.1);font-size:16px;line-height:1.3;white-space:normal;overflow:visible;overflow-wrap:anywhere}"
      +"#adiaNav .qui small{display:block;margin:2px 0 0}"
      +"#adiaNav .rail{display:block}#adiaNav a.rail{display:flex}#adiaNav .long{display:inline}#adiaNav .court{display:none}"
      +"#adiaNav a{flex:0 0 auto;justify-content:flex-start;padding:0 10px;font-size:15px;white-space:normal;line-height:1.2;min-height:42px}"
      +"#adiaNav a .n{flex:0 0 22px;width:22px;height:22px;line-height:22px;margin-right:9px;border-radius:50%;background:rgba(255,255,255,.18);font-size:12px;text-align:center}"
      +"#adiaNav a[aria-current=page]:not(.fait) .n{background:#123b63;color:#fff}"
      +"#adiaNav a.adiaNavMarque{font-size:17px;font-weight:800;color:#fff;margin-bottom:6px}"
      +"#adiaNav .adiaNavTitre{margin:10px 10px 4px;font-size:13px;color:#a9c3e0;font-weight:600}"
      +"#adiaNav #adiaNavPraticien{margin-top:10px;border-radius:11px !important;padding:8px 10px !important;min-height:0}"
      +"}"
      +"@media not all and (min-width:1180px){#adiaNav a .n{display:none}#adiaNav a.fait .n{display:block;flex:0 0 18px;height:18px;margin-right:5px;border-radius:50%;font-size:11px;line-height:18px;text-align:center}}"
      +"@media print{#adiaNav{display:none !important}}";

    /* ---------- Plans de traitement sur téléphone ----------
       Les deux plans sont des pages dessinées pour un grand écran : une carte de largeur
       fixe, centrée, et des boutons flottants empilés à droite. Sur un écran étroit la
       carte débordait des deux côtés (la partie gauche devenait inatteignable) et les
       boutons recouvraient la saisie. Ici : carte à la largeur de l'écran, champs les uns
       sous les autres, boutons rangés dans une barre fixe en bas. */
    st.textContent+=
      "@media screen and (max-width:820px){"
      +"#dc-root section{display:block !important;padding:8px 6px 16px !important}"
      +"#dc-root section>div{width:auto !important;max-width:100% !important;border-radius:12px !important}"
      +"#dc-root section>div>div{padding-left:12px !important;padding-right:12px !important}"
      +"#dc-root section>div>div:first-child{flex-wrap:wrap !important;gap:10px !important}"
      +"#dc-root section>div>div:first-child>div{flex-wrap:wrap !important}"
      +"#dc-root [style*='grid-template-columns: 1fr 150px 150px'],#dc-root [style*='grid-template-columns: 1fr 1fr']{grid-template-columns:1fr !important}"
      +"#dc-root [style*='grid-template-columns: 58px 120px 1fr 42px']{grid-template-columns:58px 78px minmax(0,1fr) 30px !important;padding-left:8px !important;padding-right:8px !important}"
      /* Actes fréquents : la ligne reste visible pendant qu'on fait défiler les dents, mais
         sur une seule rangée qu'on fait glisser du doigt — sinon elle couvre la moitié de l'écran. */
      +"#dc-root [style*='position: sticky']{padding-top:6px !important;padding-bottom:6px !important;gap:4px !important}"
      +"#dc-root [style*='position: sticky']>span{font-size:10px !important;line-height:1.2 !important}"
      +"#dc-root [style*='position: sticky']>div{flex-wrap:nowrap !important;overflow-x:auto;-webkit-overflow-scrolling:touch;padding-bottom:4px}"
      +"#dc-root [style*='position: sticky']>div>*{flex:none !important}"
      /* 16 px : en dessous, l'iPhone agrandit toute la page dès qu'on touche un champ */
      +"#dc-root input,#dc-root select,#dc-root textarea{max-width:100% !important;min-width:0 !important;font-size:16px !important}"
      +"#adiaBarre{position:fixed;left:0;right:0;bottom:0;z-index:99990;display:flex;flex-wrap:wrap;gap:6px;"
      +"padding:7px 6px calc(7px + env(safe-area-inset-bottom));background:#fff;border-top:1px solid #d3e0ee;box-shadow:0 -2px 10px rgba(11,61,107,.10)}"
      +"#adiaBarre>*{position:static !important;flex:1 1 28%;min-width:0;min-height:46px;margin:0 !important;padding:3px 5px !important;"
      +"font-size:12px !important;line-height:1.15 !important;white-space:normal !important;text-align:center !important;"
      +"border-radius:9px !important;box-shadow:none !important;box-sizing:border-box !important;align-items:center;justify-content:center}"
      +"#adiaBarre>:not([hidden]):not([style*='display: none']){display:flex !important}"
      +"#adia-plan-ver{display:none !important}"
      +"#dossierSrvPlan{position:static !important;max-width:none !important;margin:0 8px 12px !important}"
      +"}"
      /* Grand écran : la même barre, sur une rangée ; « Classer » à droite, comme sur les autres fiches. */
      +"@media screen and (min-width:821px){"
      +"#adiaBarre{position:fixed;left:0;right:0;bottom:0;z-index:99990;display:flex;align-items:center;gap:8px;padding:10px 24px;background:#fff;border-top:1px solid #dbe2ea}"
      +"#adiaBarre>*{position:static !important;display:inline-flex;align-items:center;justify-content:center;min-height:48px;margin:0 !important;padding:0 16px !important;box-sizing:border-box;box-shadow:none !important;white-space:nowrap}"
      +"#adiaBarre #adia-classer-btn{margin-left:auto !important;padding:0 22px !important}"
      +"#adia-plan-ver{display:none !important}"
      +"#dossierSrvPlan{position:static !important;max-width:none !important;box-shadow:none !important;margin:0 40px 16px !important}"
      +"}"
      +"@media screen and (min-width:1180px){html.adiaRail #adiaBarre{left:216px}}"
      /* mêmes boutons que partout : « Classer » en marine, les autres en blanc à contour */
      +"@media screen{#adiaBarre>*{order:2;font-family:'Inter',system-ui,-apple-system,'Segoe UI',sans-serif !important;font-size:15px !important;font-weight:600 !important;line-height:1.2 !important;"
      +"color:#16212e !important;background:#fff !important;border:1px solid #8291a5 !important;border-radius:10px !important}"
      +"#adiaBarre>*:hover{background:#f4f6f9 !important}"
      +"#adiaBarre>#adia-import-btn,#adiaBarre>#adia-entete-btn{order:1}"
      +"#adiaBarre>#adia-classer-btn{order:3;color:#fff !important;background:#123b63 !important;border-color:#123b63 !important}"
      +"#adiaBarre>#adia-classer-btn:hover{background:#0a2036 !important}"
      +"#dc-root ::selection{background:#cfdded;color:#16212e}#dc-root{accent-color:#123b63}}"
      +"@media screen and (max-width:820px){#adiaBarre>*{font-size:13px !important}}"
      +"@media print{#adiaBarre{display:none !important}}";
    document.head.appendChild(st);
    /* Boutons flottants des plans → barre fixe en bas : ils recouvraient la saisie.
       Ils sont créés après coup par les scripts de la page : on les range à mesure. */
    (function(){
      var barre=null;
      function ranger(){
        if(!document.body) return;
        var liste=document.querySelectorAll("body > [id^='adia-'][id$='-btn'], #adiaBarre > *"); if(!liste.length) return;
        if(!barre){ barre=document.createElement("div"); barre.id="adiaBarre"; barre.className="noprint"; }
        if(barre.parentNode!==document.body) document.body.appendChild(barre);
        Array.prototype.forEach.call(liste, function(b){ if(b.parentNode!==barre) barre.appendChild(b); });
        document.body.style.paddingBottom=(barre.offsetHeight+8)+"px";
      }
      function suivre(){
        if(!/^plan-/.test(ici)) return;
        ranger();
        new MutationObserver(ranger).observe(document.body,{childList:true});
        window.addEventListener("resize", ranger);
      }
      if(document.body) suivre(); else document.addEventListener("DOMContentLoaded", suivre);
    })();

    var nav=document.createElement("nav");
    nav.id="adiaNav"; nav.className="noprint"; nav.setAttribute("aria-label","Documents de l'intervention");
    document.documentElement.classList.add("adiaRail");
    var marque=document.createElement("a"); marque.className="rail adiaNavMarque"; marque.href="index.html#"+(OMNI?"omnipratique":"implantologie"); marque.textContent="‹ ADIA Fiches"; marque.title="Retour à l\u2019accueil";
    /* Maquette « patients du jour » : sur un poste où le tableau de bord a été ouvert, on y revient d'un toucher. */
    try{ if(localStorage.getItem("adia-tableau-retour")==="1"){
      marque.className="adiaNavMarque"; marque.href="tableau.html"; marque.textContent="‹ Patients"; marque.title="Retour aux patients du jour";
      marque.style.cssText="flex:0 0 auto;background:rgba(255,255,255,.16);color:#fff";
      marque.addEventListener("click",function(){ try{ if(window.adiaAvantNavigation) window.adiaAvantNavigation(); }catch(e){} });
    } }catch(e){}
    var qui=document.createElement("div"); qui.className="qui"; nav.appendChild(qui);
    var liens=document.createElement("div"); liens.className="liens"; nav.appendChild(liens);
    liens.appendChild(marque);
    var titre=document.createElement("div"); titre.className="rail adiaNavTitre"; titre.textContent=OMNI?"Parcours du patient":"Implantologie"; liens.appendChild(titre);
    DOCS.forEach(function(d,i){
      var a=document.createElement("a"); a.href=d[0];
      a.innerHTML='<span class="n"></span><span class="court"></span><span class="long"></span>';
      a.children[0].textContent=i+1; a.children[1].textContent=d[1]; a.children[2].textContent=d[2]||d[1];
      if(OMNI && (d[1]==="Passeport" || d[1]==="Liaison") && !cochee(d)){ a.setAttribute("data-implants","1"); if(!avecImplants) a.style.display="none"; }
      if(page(d[0])===ici){ a.setAttribute("aria-current","page"); a.addEventListener("click",function(e){ e.preventDefault(); }); }
      else a.addEventListener("click",function(){
        // la fiche d'intervention dépose ses données à jour avant de céder la place
        try{ if(window.adiaAvantNavigation) window.adiaAvantNavigation(); }catch(e){}
      });
      a.setAttribute("data-id", IDS[d[1]]);
      liens.appendChild(a);
    });
    numeroter(nav);
    // Poste partagé : le praticien en service reste visible sur chaque fiche.
    try{
      var pr=JSON.parse(localStorage.getItem("adia-praticiens-v1")||"null");
      if(pr && pr.liste && pr.liste.length>1){
        var nomActif=""; pr.liste.forEach(function(p){ if(p.id===pr.actif) nomActif=p.nom; });
        var puce=document.createElement("a"); puce.id="adiaNavPraticien"; puce.href="index.html#praticiens";
        puce.textContent=nomActif||"Praticien ?"; puce.title="Praticien en service sur ce poste — changer depuis l\u2019accueil";
        puce.style.cssText="flex:0 0 auto;background:#fff;color:#123b63;border-radius:999px;padding:0 12px;font-size:14px";
        liens.appendChild(puce);
        window.addEventListener("storage", function(ev){
          if(ev.key!=="adia-praticiens-v1") return;
          puce.textContent="Praticien changé : rechargez la page"; puce.style.background="#fde8ed"; puce.style.color="#be123c";
          puce.href="#"; puce.onclick=function(e){ e.preventDefault(); location.reload(); };
        });
      }
    }catch(e){}
    document.body.insertBefore(nav, document.body.firstChild);
    // Petit écran : l'onglet en cours reste visible quand la barre défile de côté.
    try{ var cur=nav.querySelector("[aria-current]"); if(cur && liens.scrollWidth>liens.clientWidth) liens.scrollLeft=Math.max(0, cur.offsetLeft-(liens.clientWidth-cur.offsetWidth)/2); }catch(e){}
    // Plan de traitement : sa page est centrée autrement, la barre s'y fixe en haut de l'écran.
    var flex=getComputedStyle(document.body).display==="flex", large=window.matchMedia("screen and (min-width:1180px)");
    function ajuster(){
      if(large.matches || !flex){ nav.style.position=""; nav.style.top=""; nav.style.left=""; nav.style.right=""; document.body.style.paddingTop=""; }
      else { nav.style.position="fixed"; nav.style.top="0"; nav.style.left="0"; nav.style.right="0"; document.body.style.paddingTop=nav.offsetHeight+"px"; }
    }
    ajuster(); if(large.addEventListener) large.addEventListener("change", ajuster); else if(large.addListener) large.addListener(ajuster);
    patientDuMenu(nav, qui, ici, ajuster);
  }
  if(document.body) poser(); else document.addEventListener("DOMContentLoaded", poser);

  /* Patient ancien rouvert sans passer par « Patients du jour » : les saisies de ses documents reviennent de la
     réserve du poste (saisies.js). La page est relue une fois si elle montre un de ces documents. */
  try{
    if(localStorage.getItem("adia-saisies-reserve-v1") && window.indexedDB){
      var sc=document.createElement("script"); sc.src="saisies.js";
      sc.onload=function(){
        ADIASaisies.rendre(ADIASaisies.enPlace()).then(function(r){
          if(r.rendues && !/^(plan-|fiche-)/.test(location.pathname.split("/").pop()||"")) location.reload();
        }).catch(function(){});
      };
      document.head.appendChild(sc);
    }
  }catch(e){}

  // Pages gardées en mémoire : après une première ouverture, tout fonctionne sans internet.
  if("serviceWorker" in navigator && /^https?:$/.test(location.protocol)){
    window.addEventListener("load", function(){ navigator.serviceWorker.register("sw.js").catch(function(){}); });
  }
})();

/* Téléphone, lisibilité et clavier, pour toutes les fiches.
   Tout est réservé à l'écran : l'impression, le Word et le PDF ne changent pas. */
(function(){
  "use strict";
  var CSS=
    /* ---- repère de clavier : visible partout, y compris là où la page l'avait retiré ---- */
    "@media screen{"
    +":where(a,button,input,select,textarea,summary,[contenteditable],[tabindex]):focus-visible{outline:3px solid #1b4f82 !important;outline-offset:2px !important}"
    +":where(td)[contenteditable]:focus-visible{outline-offset:-3px !important}"
    +".achip .ax{min-width:24px;min-height:24px}"
    +"#adiaNav a:focus-visible{outline-color:#fff !important;outline-offset:-4px !important}"
    +"#adiaNav a[aria-current=page]:focus-visible{outline-color:#123b63 !important}"
    +"}"
    /* ---- téléphone et tablette tenue droite ---- */
    +"@media screen and (max-width:820px){"
    /* 16 px : en dessous, l'iPhone agrandit toute la page dès qu'on touche un champ */
    +".page input:not([type=checkbox]):not([type=radio]),.page select,.page textarea,.page [contenteditable]{font-size:max(16px,1em) !important}"
    +".page button,.page select,.page input:not([type=checkbox]):not([type=radio]):not([type=file]){min-height:44px}"
    +".page select{max-width:100%}"
    +".page .suppr,.page .del,.page .achip .ax{min-width:44px;min-height:44px;font-size:18px !important;opacity:1}"
    +".page .achip{min-height:44px;padding-top:0;padding-bottom:0}"
    +".page .cases label,.page .natures label,.page .opts label{min-height:40px}"
    +".page .cases input[type=checkbox],.page .natures input[type=checkbox],.page .doc td input[type=checkbox],.page details.regl input[type=checkbox]{width:22px;height:22px;flex:none}"
    +".page details.regl summary,.page details.aide summary{min-height:44px;padding:10px 0}"
    +".page .petitbtn,.page .choix label,.page .ajout .modeles button{min-height:44px}"
    +".page table.odo td{padding:10px 0}"
    /* devis : les cadres passent l'un sous l'autre, seuls les tableaux glissent de côté */
    +".defile-doc{overflow-x:visible !important}"
    +".defile-doc .doc{min-width:0 !important;font-size:15px !important;line-height:1.45}"
    +".defile-doc .deuxcol,.defile-doc .leg,.defile-doc .sign{grid-template-columns:minmax(0,1fr) !important;gap:10px !important}"
    +".defile-doc .titre{margin:0 0 10px !important}.defile-doc .titre span,.defile-doc .avert,.defile-doc .petit,.defile-doc .sign .cadre,.defile-doc .alt p{font-size:13px !important}"
    +".defile-doc .numpage{position:static !important;display:block}.defile-doc .avert{margin:0 0 10px !important}"
    +".defile-doc .petit{margin-top:4px !important}"
    +".defile-doc .cases label{white-space:normal}"
    +".defile-doc table{display:block;overflow-x:auto;-webkit-overflow-scrolling:touch}"
    +".defile-doc table>tbody{display:table;width:760px}"
    +".defile-doc table.actes>tbody{width:1180px}"
    +".defile-doc table td,.defile-doc table th{font-size:13px !important}"
    +".defile-doc table.actes .dm{font-size:12px}"
    +".defile-doc .bandeau::after{content:'Faites glisser le tableau vers la gauche pour voir les montants.';display:block;font-size:13px;color:#3d4a5c}"
    +".page details.regl table{min-width:1240px}"
    /* passeport : la colonne de gauche passe au-dessus */
    +".pp{grid-template-columns:minmax(0,1fr) !important}.pp .titre{min-height:0 !important}.pp .titre .m{margin-top:14px !important}"
    +".pp .zone.obs{min-height:90px !important}.pp .ed,.pp .v{overflow-wrap:anywhere;min-width:0}"
    +"}";

  /* ---- « Classer » rangé dans la barre fixe du bas, avec son message (présentation : fiches.css) ---- */
  function pied(){
    var bouton=document.getElementById("classerAdia"); if(!bouton) return;
    var message=document.getElementById("classerMsg") || document.getElementById("live");
    var barre=document.createElement("div"); barre.id="adiaPied"; barre.className="noprint";
    if(message){ message.setAttribute("role","status"); barre.appendChild(message); }
    barre.appendChild(bouton); document.body.appendChild(barre);
    function hauteur(){
      var h=barre.offsetHeight;
      document.documentElement.style.setProperty("--adia-pied", h+"px");
      document.body.style.paddingBottom=(h+8)+"px";
    }
    hauteur(); window.addEventListener("resize",hauteur);
    if(message) new MutationObserver(hauteur).observe(message,{childList:true,characterData:true,subtree:true});
  }

  /* ---- nom des champs pour les lecteurs d'écran : repris du texte qui les entoure ---- */
  var CHAMPS="[contenteditable=true],input:not([type=hidden]):not([type=button]):not([type=file]),select,textarea";
  function net(t){ return String(t||"").replace(/\s+/g," ").replace(/^[\s:—–-]+|[\s:—–-]+$/g,"").trim(); }
  function avant(e){                                  // texte placé juste avant le champ, jusqu'au champ précédent
    var t="", n=e.previousSibling;
    while(n && !(n.nodeType===1 && (n.matches(CHAMPS) || n.querySelector(CHAMPS)))){ if(n.nodeType===3 || (n.nodeType===1 && n.tagName!=="BUTTON")) t=n.textContent+" "+t; n=n.previousSibling; }
    t=net(net(t).split(/[.!?]\s+/).pop());            // d'une longue explication, on ne garde que la dernière phrase
    return /[A-Za-zÀ-ÿ0-9]/.test(t)?t:"";
  }
  function nom(e){
    if(e.placeholder==="…"){ var d=avant(e); return d?"Dent "+d+", acte":"Acte"; }
    if(e.placeholder==="min") return "Durée de la séance en minutes";
    if(e.placeholder==="clic dent + actes ci-dessous") return "Actes de la séance";
    var t=avant(e); if(t) return t;
    var c=e.closest("td"), l=c && c.parentNode, tab=c && c.closest("table"), h=tab && tab.rows[0]!==l && tab.rows[0].cells[c.cellIndex];
    if(h && h.tagName==="TH" && net(h.textContent)) return net(h.textContent)+", ligne "+l.rowIndex;
    t=net(e.getAttribute("data-ph") || e.getAttribute("placeholder") || e.title); if(t) return t;
    for(var p=e, i=0; p && i<4 && !(p.classList && p.classList.contains("page")); p=p.parentNode, i++){ t=avant(p); if(t) return t; }
    return "Texte modifiable";
  }
  function nommer(){
    [].forEach.call(document.querySelectorAll(CHAMPS), function(e){
      if(e.isContentEditable && !e.hasAttribute("role") && /^(SPAN|DIV)$/.test(e.tagName)) e.setAttribute("role","textbox");
      if(e.hasAttribute("aria-label") || e.hasAttribute("aria-labelledby") || (e.labels && e.labels.length)) return;
      e.setAttribute("aria-label", nom(e).slice(0,120));
    });
  }
  function demarrer(){
    var st=document.createElement("style"); st.id="adiaEcran"; st.textContent=CSS; document.head.appendChild(st);
    pied(); nommer();
    var attente=0;
    new MutationObserver(function(){ if(!attente) attente=setTimeout(function(){ attente=0; nommer(); }, 300); }).observe(document.body,{childList:true,subtree:true});
  }
  if(document.readyState==="loading") document.addEventListener("DOMContentLoaded", demarrer); else demarrer();
})();
