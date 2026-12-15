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
  function numeroter(ou){ var i=0; [].forEach.call(ou.querySelectorAll("#adiaNav a .n, a .n"), function(n){ if(n.parentNode.style.display!=="none" && (ou!==document || n.closest("#adiaNav"))) n.textContent=++i; }); }

  function poser(){
    if(document.getElementById("adiaNav")) return;
    var ici=(location.pathname.split("/").pop()||"index.html").toLowerCase();
    function page(h){ return h.split("?")[0]; }
    var st=document.createElement("style");
    st.textContent=
      "@font-face{font-family:'Inter';font-style:normal;font-weight:100 900;font-display:swap;src:url('fonts/InterVariable.woff2') format('woff2')}"
      +"#adiaNav{position:sticky;top:0;z-index:90;display:flex;gap:6px;padding:6px 8px;background:#123b63;"
      +"font-family:'Inter',system-ui,-apple-system,'Segoe UI',Roboto,Arial,sans-serif;box-shadow:0 2px 8px rgba(0,0,0,.18)}"
      +"#adiaNav a{flex:1 1 0;min-width:0;min-height:44px;display:flex;align-items:center;justify-content:center;"
      +"padding:0 6px;border-radius:9px;color:#dbe7f5;text-decoration:none;font-size:15px;font-weight:600;"
      +"white-space:nowrap;overflow:hidden;text-overflow:ellipsis}"
      +"#adiaNav a:hover{background:rgba(255,255,255,.14);color:#fff}"
      +"#adiaNav a[aria-current=page]{background:#fff;color:#123b63}"
      +"@media (max-width:480px){#adiaNav{gap:3px;padding:5px 4px;overflow-x:auto}#adiaNav a{font-size:13px;padding:0 6px;flex:1 0 auto}}"
      // Grand écran : la barre devient un menu fixe à gauche, avec le nom complet des documents.
      +"#adiaNav .rail{display:none}#adiaNav .long{display:none}"
      +"@media screen and (min-width:1180px){"
      +"html.adiaRail body{padding-left:216px !important}"
      // les petits messages fixés en bas à gauche se décalent pour ne pas recouvrir le menu
      +"html.adiaRail body [style*='position: fixed'][style*='left: 12px'],html.adiaRail body [style*='position: fixed'][style*='left: 16px']{left:228px !important}"
      +"#adiaNav{position:fixed;top:0;left:0;bottom:0;width:216px;flex-direction:column;gap:2px;padding:16px 10px;overflow:auto;box-shadow:none}"
      +"#adiaNav .rail{display:block}#adiaNav a.rail{display:flex}#adiaNav .long{display:inline}#adiaNav .court{display:none}"
      +"#adiaNav a{flex:0 0 auto;justify-content:flex-start;padding:0 10px;font-size:15px;white-space:normal;line-height:1.2;min-height:42px}"
      +"#adiaNav a .n{flex:0 0 22px;width:22px;height:22px;line-height:22px;margin-right:9px;border-radius:50%;background:rgba(255,255,255,.18);font-size:12px;text-align:center}"
      +"#adiaNav a[aria-current=page] .n{background:#123b63;color:#fff}"
      +"#adiaNav a.adiaNavMarque{font-size:17px;font-weight:800;color:#fff;margin-bottom:6px}"
      +"#adiaNav .adiaNavTitre{margin:10px 10px 4px;font-size:11px;letter-spacing:.12em;text-transform:uppercase;color:#a9c3e0;font-weight:700}"
      +"#adiaNav #adiaNavPraticien{margin-top:10px;border-radius:11px !important;padding:8px 10px !important;min-height:0}"
      +"}"
      +"@media not all and (min-width:1180px){#adiaNav a .n{display:none}}"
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
      +"@media print{#adiaBarre{display:none !important}}";
    document.head.appendChild(st);
    /* Boutons flottants des plans → barre fixe en bas, sur écran étroit seulement.
       Ils sont créés après coup par les scripts de la page : on les range à mesure. */
    (function(){
      var etroit=window.matchMedia("(max-width:820px)"), barre=null;
      function flottants(){ return document.querySelectorAll("body > [id^='adia-'][id$='-btn'], #adiaBarre > *"); }
      function ranger(){
        if(!document.body) return;
        var liste=flottants(); if(!liste.length) return;
        if(etroit.matches){
          if(!barre){ barre=document.createElement("div"); barre.id="adiaBarre"; barre.className="noprint"; }
          if(barre.parentNode!==document.body) document.body.appendChild(barre);
          Array.prototype.forEach.call(liste, function(b){ if(b.parentNode!==barre) barre.appendChild(b); });
          document.body.style.paddingBottom=(barre.offsetHeight+8)+"px";
        } else if(barre && barre.parentNode){
          while(barre.firstChild) document.body.appendChild(barre.firstChild);
          barre.parentNode.removeChild(barre); document.body.style.paddingBottom="";
        }
      }
      function suivre(){
        if(!document.getElementById("dc-root") && !document.querySelector("script[type='__bundler/template']")) return;
        ranger();
        new MutationObserver(ranger).observe(document.body,{childList:true});
        if(etroit.addEventListener) etroit.addEventListener("change", ranger); else if(etroit.addListener) etroit.addListener(ranger);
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
    nav.appendChild(marque);
    var titre=document.createElement("div"); titre.className="rail adiaNavTitre"; titre.textContent=OMNI?"Parcours du patient":"Implantologie"; nav.appendChild(titre);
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
      nav.appendChild(a);
    });
    numeroter(nav);
    // Poste partagé : le praticien en service reste visible sur chaque fiche.
    try{
      var pr=JSON.parse(localStorage.getItem("adia-praticiens-v1")||"null");
      if(pr && pr.liste && pr.liste.length>1){
        var nomActif=""; pr.liste.forEach(function(p){ if(p.id===pr.actif) nomActif=p.nom; });
        var puce=document.createElement("a"); puce.id="adiaNavPraticien"; puce.href="index.html#praticiens";
        puce.textContent="👤 "+(nomActif||"?"); puce.title="Praticien en service sur ce poste — changer depuis l\u2019accueil";
        puce.style.cssText="flex:0 0 auto;background:#fff;color:#123b63;border-radius:999px;padding:0 12px;font-size:14px";
        nav.appendChild(puce);
        window.addEventListener("storage", function(ev){
          if(ev.key!=="adia-praticiens-v1") return;
          puce.textContent="⚠ Praticien changé : rechargez la page"; puce.style.background="#fde8ed"; puce.style.color="#be123c";
          puce.href="#"; puce.onclick=function(e){ e.preventDefault(); location.reload(); };
        });
      }
    }catch(e){}
    document.body.insertBefore(nav, document.body.firstChild);
    // Petit écran : l'onglet en cours reste visible quand la barre défile de côté.
    try{ var cur=nav.querySelector("[aria-current]"); if(cur && nav.scrollWidth>nav.clientWidth) nav.scrollLeft=Math.max(0, cur.offsetLeft-(nav.clientWidth-cur.offsetWidth)/2); }catch(e){}
    // Plan de traitement : sa page est centrée autrement, la barre s'y fixe en haut de l'écran.
    var flex=getComputedStyle(document.body).display==="flex", large=window.matchMedia("screen and (min-width:1180px)");
    function ajuster(){
      if(large.matches || !flex){ nav.style.position=""; nav.style.top=""; nav.style.left=""; nav.style.right=""; document.body.style.paddingTop=""; }
      else { nav.style.position="fixed"; nav.style.top="0"; nav.style.left="0"; nav.style.right="0"; document.body.style.paddingTop=nav.offsetHeight+"px"; }
    }
    ajuster(); if(large.addEventListener) large.addEventListener("change", ajuster); else if(large.addListener) large.addListener(ajuster);
  }
  if(document.body) poser(); else document.addEventListener("DOMContentLoaded", poser);

  // Pages gardées en mémoire : après une première ouverture, tout fonctionne sans internet.
  if("serviceWorker" in navigator && /^https?:$/.test(location.protocol)){
    window.addEventListener("load", function(){ navigator.serviceWorker.register("sw.js").catch(function(){}); });
  }
})();
