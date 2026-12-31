/* ADIA Fiches — accès réservé aux praticiens titulaires d'une licence ADIA.

   Fonctionnement (validé par le praticien le 06/12/2026) :
   - première ouverture sur un poste : connexion au compte ADIA + code de licence
     « Fiches » (page acces.html) ; le poste occupe une place de la licence ;
   - ensuite plus rien à saisir : l'accès se renouvelle seul quand internet est là ;
   - sans internet : 30 jours de fonctionnement normal, bandeau dès le 20e jour ;
   - licence expirée ou retirée : LECTURE SEULE — on consulte, imprime et exporte
     ce qui est enregistré, on ne crée plus de document ; rien n'est jamais effacé.

   Ce qui part sur internet (licences.adia-academie.ai) : e-mail et mot de passe à
   la connexion, code de licence, identifiant anonyme du poste, nom du poste.
   AUCUNE donnée de patient : ce fichier ne lit ni n'envoie rien des fiches.

   Le jeton d'accès est aussi posé dans un cookie (« adia_acces ») : l'hébergeur
   (Vercel, middleware.js) le vérifie avant d'envoyer les pages. */
(function(){
  "use strict";

  var JOUR = 24*60*60*1000;
  var CLE_ETAT = "adia-acces-v1";
  var CLE_POSTE = "adia-acces-poste-id";
  var CLE_SERVICE = "adia-acces-service";
  var COOKIE = "adia_acces";
  var APP = "fiches";
  var AVERTIR_APRES_JOURS = 20;
  var BATTEMENT_TOUTES_LES = 6*60*60*1000;

  var local = /^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname);
  // Adresse du service : réglable uniquement sur un poste d'essai local.
  var SERVICE = (local && lire(CLE_SERVICE)) || "https://licences.adia-academie.ai";

  function lire(cle){ try { return localStorage.getItem(cle); } catch(e){ return null; } }
  function ecrire(cle, valeur){ try { localStorage.setItem(cle, valeur); } catch(e){} }

  /* ---------- État local ---------- */

  function etat(){
    try { var e = JSON.parse(lire(CLE_ETAT) || "null"); return (e && e.jeton) ? e : null; } catch(err){ return null; }
  }

  function contenuJeton(jeton){
    try {
      var p = jeton.split(".")[1].replace(/-/g,"+").replace(/_/g,"/");
      while(p.length % 4) p += "=";
      return JSON.parse(decodeURIComponent(escape(atob(p))));
    } catch(e){ return null; }
  }

  function poserCookie(jeton){
    var secure = location.protocol === "https:" ? "; Secure" : "";
    document.cookie = COOKIE + "=" + (jeton || "") + "; Path=/; Max-Age=" + (jeton ? 400*24*60*60 : 0) + "; SameSite=Lax" + secure;
  }

  function enregistrer(reponse){
    var avant = etat() || {};
    var e = {
      jeton: reponse.activation_token,
      etat: reponse.state,
      raison: reponse.readonly_reason || null,
      message: reponse.message || null,
      expire: Date.parse(reponse.expires_at),
      dernierContact: Date.now(),
      licence: reponse.license ? { prefixe: reponse.license.key_prefix, expire: reponse.license.expires_at } : avant.licence || null,
      postes: reponse.seats || avant.postes || null,
      poste: avant.poste || null
    };
    ecrire(CLE_ETAT, JSON.stringify(e));
    poserCookie(e.jeton);
    return e;
  }

  /* Évaluation hors ligne. On retient l'instant le plus tardif connu (horloge du
     poste ou dernier contact) : reculer l'horloge ne rend jamais l'écriture. */
  function evaluer(e){
    if(!e) return { acces: "aucun" };
    var c = contenuJeton(e.jeton);
    if(!c || c.app !== APP) return { acces: "aucun" };
    var maintenant = Math.max(Date.now(), e.dernierContact || 0);
    var jours = Math.floor((maintenant - (e.dernierContact || maintenant)) / JOUR);
    var expire = (c.exp ? c.exp*1000 : e.expire) || 0;
    if(maintenant > expire){
      return { acces: "lecture", jours: jours,
        message: "Ce poste n'a pas pu vérifier sa licence depuis plus de 30 jours. Connectez-le à internet pour retrouver toutes les fonctions." };
    }
    if(e.etat === "readonly"){
      return { acces: "lecture", jours: jours,
        message: e.message || "Votre licence ADIA Fiches n'est plus active." };
    }
    return { acces: "complet", jours: jours, avertir: jours >= AVERTIR_APRES_JOURS,
      resteJours: Math.max(0, Math.ceil((expire - maintenant) / JOUR)) };
  }

  /* ---------- Poste ---------- */

  function idPoste(){
    var id = lire(CLE_POSTE);
    if(!id){
      var o = new Uint8Array(32); crypto.getRandomValues(o);
      id = Array.prototype.map.call(o, function(b){ return ("0"+b.toString(16)).slice(-2); }).join("");
      ecrire(CLE_POSTE, id);
    }
    return id;
  }

  // Empreinte anonyme : condensat d'un nombre tiré au hasard sur ce poste. Ne
  // décrit ni la machine ni son utilisateur.
  function empreinte(){
    var donnees = new TextEncoder().encode("adia-fiches:" + idPoste());
    return crypto.subtle.digest("SHA-256", donnees).then(function(h){
      return Array.prototype.map.call(new Uint8Array(h), function(b){ return ("0"+b.toString(16)).slice(-2); }).join("");
    });
  }

  /* ---------- Service de licences ---------- */

  function appel(chemin, corps, jetonAcces){
    var entetes = { "content-type": "application/json" };
    if(jetonAcces) entetes.authorization = "Bearer " + jetonAcces;
    return fetch(SERVICE + chemin, { method: "POST", headers: entetes, body: JSON.stringify(corps), cache: "no-store", credentials: "omit" })
      .then(function(r){
        return r.json().catch(function(){ return {}; }).then(function(json){ return { statut: r.status, corps: json }; });
      });
  }

  function battement(force){
    var e = etat();
    if(!e) return Promise.resolve(null);
    if(!force && Date.now() - (e.dernierContact || 0) < BATTEMENT_TOUTES_LES) return Promise.resolve(e);
    if(navigator.onLine === false) return Promise.resolve(e);
    return empreinte().then(function(fp){
      return appel("/v1/licenses/heartbeat", { activation_token: e.jeton, machine_fingerprint: fp });
    }).then(function(r){
      if(r.statut === 200) return enregistrer(r.corps);
      if(r.statut === 401 || r.statut === 403 || r.statut === 404){
        // Le service ne reconnaît plus ce poste (libéré ailleurs, jeton refusé) :
        // lecture seule, jamais d'effacement.
        e.etat = "readonly";
        e.message = "Ce poste n'est plus reconnu par votre licence. Reconnectez-le depuis la page Accès ADIA.";
        e.dernierContact = Date.now();
        ecrire(CLE_ETAT, JSON.stringify(e));
        return e;
      }
      return e;
    }).catch(function(){ return e; });
  }

  function connecter(email, motDePasse, codeSecondFacteur, jetonDefi){
    if(jetonDefi){
      return appel("/v1/auth/mfa/challenge", { mfa_token: jetonDefi, code: codeSecondFacteur });
    }
    return appel("/v1/auth/login", { email: email, password: motDePasse });
  }

  function inscrire(email, motDePasse, nomCabinet, adresseCabinet){
    return appel("/v1/auth/register", { email: email, password: motDePasse, organisation: { nom: nomCabinet, adresse: adresseCabinet } });
  }

  function activer(jetonAcces, cleLicence, nomPoste){
    return empreinte().then(function(fp){
      return appel("/v1/licenses/activate", { license_key: cleLicence, machine_fingerprint: fp, machine_label: nomPoste }, jetonAcces);
    }).then(function(r){
      if(r.statut === 200){
        if(!r.corps.license || r.corps.license.app !== APP){
          // Code d'une autre application ADIA : on rend tout de suite la place occupée.
          var erreur = { statut: 400, corps: { error: { message: "Ce code n'est pas une licence ADIA Fiches : vérifiez le code reçu par e-mail (il commence par « ADIA-FICH »)." } } };
          return empreinte().then(function(fp){
            return appel("/v1/licenses/deactivate", { activation_token: r.corps.activation_token, machine_fingerprint: fp });
          }).catch(function(){}).then(function(){ return erreur; });
        }
        var e = enregistrer(r.corps);
        e.poste = nomPoste; ecrire(CLE_ETAT, JSON.stringify(e));
      }
      return r;
    });
  }

  function liberer(){
    var e = etat();
    if(!e) return Promise.resolve({ statut: 200, corps: {} });
    return empreinte().then(function(fp){
      return appel("/v1/licenses/deactivate", { activation_token: e.jeton, machine_fingerprint: fp });
    }).then(function(r){
      if(r.statut === 200 || r.statut === 401 || r.statut === 404){
        try { localStorage.removeItem(CLE_ETAT); } catch(err){}
        poserCookie(null);
      }
      return r;
    });
  }

  /* ---------- Réglages : export et import ----------
     Seuls les réglages du praticien partent dans le fichier (en-tête, listes,
     honoraires, favoris, modèles…). Les fiches en cours, plans, devis, passeports
     et toute donnée de patient restent sur ce poste. */

  var REGLAGES = [
    "adia-entete-v1","adia-mode-cabinet",
    "fiche-alertes-v1","fiche-correspondants-v1","fiche-dernier-systeme-v1","fiche-implants-favoris-v1",
    "fiche-materiel-v1","fiche-prf-v1","fiche-systemes-v1","fiche-systemes-maj-s","fiche-tailles-v1","fiche-vocab-v1",
    "omni-alertes-v1","omni-disciplines-v1","omni-implants-favoris-v1","omni-materiel-v2","omni-prf-v1","omni-systemes-v1",
    "chir-consignes-modeles-v1","omni-consignes-modeles-v1",
    "chir-devis-taux-v1","chir-devis-praticien-v1","omni-devis-taux-v1","omni-devis-praticien-v1",
    "omni-labo-anonymat-v1","omni-labo-codes-v1","omni-labo-nom-v1",
    "adia-gants-v1","omni-gants-v1",
    "bitton_acts","bitton_alerts","bitton_correspondents","omni_plan_acts","omni_plan_alerts"
  ];

  function estReglage(cle){ return REGLAGES.indexOf(cle) >= 0; }

  function exporterReglages(){
    if(window.ADIAReglages) return window.ADIAReglages.exporter();   // liste complète (honoraires, praticiens) tenue dans reglages.js
    var cles = {}, n = 0;
    REGLAGES.forEach(function(cle){
      var v = lire(cle);
      if(v !== null){ cles[cle] = v; n++; }
    });
    var fichier = { format: "adia-fiches-reglages", version: 1, exporte_le: new Date().toISOString(), depuis: location.origin, cles: cles };
    var blob = new Blob([JSON.stringify(fichier, null, 1)], { type: "application/json" });
    var a = document.createElement("a");
    var d = new Date();
    a.href = URL.createObjectURL(blob);
    a.download = "Reglages ADIA Fiches " + d.getFullYear() + "-" + ("0"+(d.getMonth()+1)).slice(-2) + "-" + ("0"+d.getDate()).slice(-2) + ".json";
    document.body.appendChild(a); a.click();
    setTimeout(function(){ URL.revokeObjectURL(a.href); a.remove(); }, 1000);
    return n;
  }

  // Renvoie le nombre de réglages repris, ou lève une erreur lisible.
  function importerReglages(texte){
    if(window.ADIAReglages) return window.ADIAReglages.importer(texte);
    var f;
    try { f = JSON.parse(texte); } catch(e){ throw new Error("Ce fichier n'est pas un fichier de réglages ADIA Fiches."); }
    if(!f || f.format !== "adia-fiches-reglages" || !f.cles || typeof f.cles !== "object"){
      throw new Error("Ce fichier n'est pas un fichier de réglages ADIA Fiches.");
    }
    var n = 0;
    Object.keys(f.cles).forEach(function(cle){
      if(estReglage(cle) && typeof f.cles[cle] === "string"){ ecrire(cle, f.cles[cle]); n++; }
    });
    return n;
  }

  /* ---------- Lecture seule et bandeaux ---------- */

  var MOTS_CREATION = /nouve(au|lle)|vierge|effacer|vider|supprimer|r[ée]initialiser|importer|ajouter|remplir|reprendre|lire le fichier|dict[ée]e/i;

  function verrouiller(racine){
    var champs = (racine || document).querySelectorAll("input, select, textarea, [contenteditable=''], [contenteditable='true']");
    Array.prototype.forEach.call(champs, function(el){
      if(el.closest && el.closest("[data-acces-libre]")) return;
      if(el.hasAttribute("contenteditable")) el.setAttribute("contenteditable", "false");
      else el.disabled = true;
    });
    var boutons = (racine || document).querySelectorAll("button, input[type=button], input[type=submit]");
    Array.prototype.forEach.call(boutons, function(b){
      if(b.closest && b.closest("[data-acces-libre]")) return;
      if(MOTS_CREATION.test(b.textContent || b.value || "")) b.disabled = true;
    });
  }

  /* En lecture seule, seuls les gestes de consultation restent possibles :
     imprimer, produire un PDF ou un Word, classer, envoyer, passer d'un document
     à l'autre. Tout autre bouton est sans effet (clic intercepté avant la page). */
  var GESTES_CONSULTATION = /imprim|pdf|word|classer|envoyer|export|t[ée]l[ée]charg|passeport|tra[çc]abilit|liaison|fiche|consignes|devis|plan|labo|manuel|acc[èe]s|aper[çc]u|fermer|annuler/i;
  var interceptionPosee = false;

  function intercepter(){
    if(interceptionPosee) return;
    interceptionPosee = true;
    document.addEventListener("click", function(ev){
      var cible = ev.target && ev.target.closest ? ev.target.closest("button, input[type=button], input[type=submit], [role=button], [onclick]") : null;
      if(!cible || cible.closest("[data-acces-libre]") || cible.closest("a[href]")) return;
      var texte = (cible.textContent || cible.value || "") + " " + (cible.title || "") + " " + (cible.getAttribute("aria-label") || "");
      if(GESTES_CONSULTATION.test(texte) && !MOTS_CREATION.test(texte)) return;
      ev.preventDefault(); ev.stopImmediatePropagation();
      var b = document.querySelector(".adia-acces-bandeau");
      if(b){ b.animate && b.animate([{ opacity: .4 }, { opacity: 1 }], { duration: 400 }); b.scrollIntoView({ block: "nearest" }); }
    }, true);
  }

  function bandeau(texte, grave){
    var b = document.createElement("div");
    b.setAttribute("data-acces-libre", "");
    b.className = "adia-acces-bandeau no-print";
    b.style.cssText = "position:relative;z-index:99999;padding:10px 16px;font:15px/1.4 system-ui,sans-serif;"
      + "display:flex;gap:12px;align-items:center;justify-content:center;flex-wrap:wrap;"
      + (grave ? "background:#7a1f1f;color:#fff" : "background:#fff4d6;color:#5a4300;border-bottom:1px solid #e6c766");
    var s = document.createElement("span"); s.textContent = texte; b.appendChild(s);
    var a = document.createElement("a"); a.href = "acces.html?retour=" + encodeURIComponent(pageCourante());
    a.textContent = "Accès ADIA"; a.style.cssText = "color:inherit;font-weight:600";
    b.appendChild(a);
    document.body.insertBefore(b, document.body.firstChild);
    var st = document.createElement("style");
    st.textContent = "@media print{.adia-acces-bandeau{display:none!important}}";
    document.head.appendChild(st);
  }

  function pageCourante(){
    return (location.pathname.split("/").pop() || "index.html") + location.search + location.hash;
  }

  function appliquer(ev){
    var texte = null, grave = false;
    if(ev.acces === "lecture"){
      texte = "Lecture seule — " + ev.message + " Vous pouvez consulter, imprimer et exporter ce qui est enregistré.";
      grave = true;
    } else if(ev.avertir){
      texte = "Ce poste n'a pas vérifié sa licence depuis " + ev.jours + " jours. Connectez-le à internet : sans cela, les fiches passeront en lecture seule dans " + ev.resteJours + " jour(s).";
    }
    if(!texte) return;
    var lecture = ev.acces === "lecture";
    function tenir(){
      // Certaines pages reconstruisent leur contenu après le chargement : le
      // bandeau est remis s'il a disparu, et les nouveaux champs sont verrouillés.
      if(!document.querySelector(".adia-acces-bandeau")) bandeau(texte, grave);
      if(lecture){ verrouiller(document); intercepter(); }
    }
    tenir();
    if(window.MutationObserver){
      var attente = null;
      new MutationObserver(function(){
        if(attente) return;
        attente = setTimeout(function(){ attente = null; tenir(); }, 200);
      }).observe(document.body, { childList: true, subtree: true });
    }
  }

  /* ---------- Garde des pages ---------- */

  window.ADIA_ACCES = {
    service: SERVICE, etat: etat, evaluer: evaluer, battement: battement, connecter: connecter, inscrire: inscrire,
    activer: activer, liberer: liberer, poserCookie: poserCookie, contenuJeton: contenuJeton,
    exporterReglages: exporterReglages, importerReglages: importerReglages, REGLAGES: REGLAGES
  };

  if(window.ADIA_ACCES_PAGE) return; // la page acces.html se gère elle-même

  var e = etat();
  var ev = evaluer(e);
  if(ev.acces === "aucun"){
    document.documentElement.style.visibility = "hidden";
    location.replace("acces.html?retour=" + encodeURIComponent(pageCourante()));
    return;
  }
  poserCookie(e.jeton); // le cookie a pu être effacé : on le repose
  if(/^(index|chirurgie)\.html$/.test(location.pathname.split("/").pop() || "index.html")){
    ecrire("adia-acces-accueil", location.pathname.split("/").pop() || "index.html");
  }

  function quandPret(f){
    if(document.readyState === "loading") document.addEventListener("DOMContentLoaded", f);
    else f();
  }

  quandPret(function(){
    appliquer(ev);
    // Renouvellement discret ; le nouvel état vaut pour la page suivante, sauf
    // passage en lecture seule, appliqué tout de suite.
    battement(false).then(function(n){
      var apres = evaluer(n);
      if(apres.acces === "lecture" && ev.acces !== "lecture") appliquer(apres);
    });
  });
})();

/* ---------- Bandeau rouge « Mise à jour disponible » ----------
   Chaque poste garde une copie des fiches (fonctionnement sans internet), dont le nom porte le
   numéro de version (« adia-fiches-v62 »). Le site en ligne annonce le sien dans sw.js.
   Si le site est plus récent que le poste, un bandeau rouge le dit en haut de chaque page,
   avec un bouton qui installe la mise à jour et recharge la page. Rien d'autre n'est échangé :
   on lit seulement le numéro du fichier sw.js du site. Ce que l'on saisissait reste enregistré
   sur le poste : les fiches enregistrent au fil de la saisie. */
(function(){
  "use strict";
  if(!("serviceWorker" in navigator) || !window.caches || !/^https?:$/.test(location.protocol)) return;
  var montre = false;
  function versionPoste(){
    return caches.keys().then(function(noms){
      var v = 0; noms.forEach(function(n){ var m = /^adia-fiches-v(\d+)$/.exec(n); if(m && +m[1] > v) v = +m[1]; });
      return v;
    });
  }
  function versionEnLigne(){
    return fetch("sw.js", { cache: "no-store", credentials: "same-origin" }).then(function(r){ return r.ok ? r.text() : ""; })
      .then(function(t){ var m = /adia-fiches-v(\d+)/.exec(t || ""); return m ? +m[1] : 0; });
  }
  function installer(bouton){
    bouton.disabled = true; bouton.textContent = "Mise à jour…";
    var fini = false;
    function recharger(){ if(fini) return; fini = true; location.reload(); }
    navigator.serviceWorker.addEventListener("controllerchange", recharger);
    setTimeout(recharger, 6000);                                   // au pire, on recharge : la page en ligne est prise de toute façon
    navigator.serviceWorker.getRegistration().then(function(r){ return r ? r.update() : navigator.serviceWorker.register("sw.js"); })
      .catch(function(){ recharger(); });
  }
  function bandeau(enLigne, poste){
    var b = document.querySelector(".adia-maj");
    if(!b){
      b = document.createElement("div");
      b.className = "adia-maj no-print";
      b.setAttribute("data-acces-libre", "");
      b.setAttribute("role", "status");
      b.style.cssText = "position:relative;z-index:99998;padding:8px 16px;font:600 15px/1.4 system-ui,-apple-system,sans-serif;"
        + "display:flex;gap:12px;align-items:center;justify-content:center;flex-wrap:wrap;background:#b91c1c;color:#fff;text-align:center";
      var s = document.createElement("span"); b.appendChild(s);
      var bt = document.createElement("button"); bt.type = "button"; bt.textContent = "Mettre à jour";
      bt.style.cssText = "appearance:none;border:0;border-radius:8px;background:#fff;color:#b91c1c;font:700 15px/1 system-ui,-apple-system,sans-serif;min-height:40px;padding:0 16px;cursor:pointer";
      bt.addEventListener("click", function(){ installer(bt); });
      b.appendChild(bt);
      document.body.insertBefore(b, document.body.firstChild);
      var st = document.createElement("style");
      st.textContent = "@media print{.adia-maj{display:none!important}}";
      document.head.appendChild(st);
    }
    b.firstChild.textContent = "Version " + enLigne + " disponible";
    b.setAttribute("title", "Ce poste a la version " + poste + ".");
    montre = true;
  }
  function verifier(){
    if(document.hidden) return;
    Promise.all([versionEnLigne(), versionPoste()]).then(function(v){
      var enLigne = v[0], poste = v[1];
      if(enLigne && poste && enLigne > poste) bandeau(enLigne, poste);
      else if(montre){ var b = document.querySelector(".adia-maj"); if(b) b.remove(); montre = false; }
    }).catch(function(){});                                         // sans internet : pas de bandeau
  }
  function demarrer(){
    setTimeout(verifier, 3000);                                     // laisse d'abord la page s'afficher
    setInterval(verifier, 15 * 60 * 1000);
    document.addEventListener("visibilitychange", function(){ if(!document.hidden) verifier(); });
  }
  if(document.readyState === "loading") document.addEventListener("DOMContentLoaded", demarrer); else demarrer();
})();

/* Enregistrement sur le poste en échec (mémoire pleine ou bloquée) : le dire.
   Les pages ignorent l'erreur de localStorage ; sans ce bandeau, une saisie serait perdue
   sans que personne le sache. L'erreur est toujours renvoyée à la page, qui garde son comportement.
   Rien n'est envoyé : les valeurs refusées restent dans la page, le temps d'un nouvel essai. */
(function(){
  "use strict";
  var ID = "adia-stock", refus = Object.create(null), poser = Storage.prototype.setItem, retirer = Storage.prototype.removeItem;
  function estLocal(s){ try { return s === window.localStorage; } catch(e){ return false; } }
  function enAttente(){ return Object.keys(refus).length; }
  function placer(b){
    var nav = document.getElementById("adiaNav"), r = nav && nav.getBoundingClientRect();
    b.style.top = (r && r.top <= 0 && r.bottom > 0 && r.width > r.height ? Math.round(r.bottom) : 0) + "px";
  }
  function afficher(){
    if(!document.body){ document.addEventListener("DOMContentLoaded", afficher, { once:true }); return; }
    var b = document.getElementById(ID);
    if(!enAttente()){ if(b) b.remove(); return; }
    if(b){ placer(b); return; }
    b = document.createElement("div");
    b.id = ID; b.className = "no-print"; b.setAttribute("data-acces-libre", ""); b.setAttribute("role", "alert");
    b.style.cssText = "position:fixed;left:0;right:0;z-index:99999;padding:10px 16px;background:#b91c1c;color:#fff;"
      + "font:600 15px/1.4 system-ui,-apple-system,sans-serif;display:flex;gap:8px 14px;align-items:center;justify-content:center;flex-wrap:wrap;text-align:center";
    b.innerHTML = "<style>@media print{#" + ID + "{display:none!important}}</style><span></span><button type='button'>Réessayer</button>";
    b.querySelector("span").textContent = "Vos dernières modifications ne sont pas enregistrées sur ce poste. "
      + (/(^|\/)((tableau|index|acces|chirurgie)\.html)?$/.test(location.pathname) ? "Réessayez avant de quitter la page." : "Classez ou imprimez ce document avant de quitter la page.");
    var bt = b.querySelector("button");
    bt.style.cssText = "appearance:none;border:0;border-radius:8px;background:#fff;color:#b91c1c;font:700 15px/1 system-ui,-apple-system,sans-serif;min-height:44px;padding:0 16px;cursor:pointer";
    bt.addEventListener("click", function(){
      Object.keys(refus).forEach(function(c){ try { window.localStorage.setItem(c, refus[c]); } catch(e){} });
      if(enAttente()) bt.textContent = "Toujours impossible. Réessayer";
    });
    placer(b); document.body.appendChild(b);
  }
  Storage.prototype.setItem = function(cle, valeur){
    try { poser.call(this, cle, valeur); }
    catch(e){ if(estLocal(this)){ refus[cle] = String(valeur); afficher(); } throw e; }
    if(cle in refus && estLocal(this)){ delete refus[cle]; afficher(); }
  };
  Storage.prototype.removeItem = function(cle){
    retirer.call(this, cle);
    if(cle in refus && estLocal(this)){ delete refus[cle]; afficher(); }
  };
  window.addEventListener("beforeunload", function(e){ if(enAttente()){ e.preventDefault(); e.returnValue = ""; } });
})();

/* ---------- Une fenêtre = un patient ----------
   Toutes les fenêtres du poste partagent les mêmes places (un patient « en service » par exercice). Si un autre
   patient est mis en service ailleurs — autre onglet, appli installée, retour en arrière du navigateur —,
   la fenêtre restée sur l'ancien écrirait chez le nouveau. Un repère (« adia-place-omni », « adia-place-implanto »)
   change à chaque changement de patient (patients.js, ou la fiche elle-même quand on y change de dossier).
   Une fiche dont le repère n'est plus le bon n'écrit plus rien et le dit. */
(function(){
  "use strict";
  var page = (location.pathname.split("/").pop() || "").toLowerCase();
  if(!/^(plan-|fiche-|devis-(?!recus)|labo-|consignes-|tracabilite|liaison-|passeport-)/.test(page)) return;      // « devis-recus » : une liste, pas la fiche d'un patient
  var EX = /omnipratique/.test(page) || /[?&]profil=omni\b/.test(location.search) ? "omni" : "implanto";
  var REPERE = "adia-place-" + EX, PROPRIO = EX === "omni" ? /^adia-srv-omni(plan)?-proprietaire$/ : /^adia-srv-(plan-)?proprietaire$/;
  var S = Storage.prototype, lireS = S.getItem, poserS = S.setItem, retirerS = S.removeItem;
  function local(o){ try { return o === window.localStorage; } catch(e){ return false; } }
  function lire(c){ try { return lireS.call(window.localStorage, c); } catch(e){ return null; } }
  function service(){                                                  // le patient en service, d'après la liste du poste
    try { var e = JSON.parse(lire("adia-patients-v1")), q = null; e.liste.forEach(function(p){ if(p.id === e.actif[EX]) q = p; }); return q; } catch(x){ return null; }
  }
  function nom(p){ return p ? [p.nom, p.prenom].filter(Boolean).join(" ").trim() : ""; }
  /* Le patient que cette page affiche, lu là où elle le range. */
  function affiche(){
    var plan = EX === "omni" ? "omni_plan_current" : "bitton_fiche_current", fiche = EX === "omni" ? "omni-fiche-v1" : "fiche-intervention-v1", o = {};
    try { o = /^(plan-|devis-)/.test(page) ? (JSON.parse(lire(plan)) || {}).p || {} : JSON.parse(lire(fiche)) || {}; } catch(e){}
    return { nom: nom(o), dossier: String(o.dossier || "").trim() };
  }
  function plat(t){ return String(t || "").replace(/\s+/g, " ").trim().toLowerCase(); }
  function pareil(a, b){ return a.dossier && b.dossier ? a.dossier === b.dossier : plat(a.nom) === plat(b.nom); }
  var mien = lire(REPERE), moi = affiche(), liste = service(), perimee = false, cadre = null;
  var monNom = moi.nom, monId = liste && pareil(moi, { nom: nom(liste), dossier: liste.dossier }) ? liste.id : null;

  function verifier(){
    if(!perimee && lire(REPERE) !== mien){ perimee = true; setTimeout(function(){ montrer(); setInterval(montrer, 1000); }, 400); }      // l’arrêt est immédiat ; le message attend que le nouveau patient soit en place, et il est reposé si le plan redessine la page
    return perimee;
  }
  /* La fiche ouverte change elle-même de patient (n° de dossier modifié, « Nouveau patient ») : les AUTRES fenêtres sont prévenues. */
  function change(cle, valeur){
    if(!PROPRIO.test(cle)) return;
    var avant = lire(cle);
    if(avant && avant !== valeur){ mien = Date.now().toString(36) + Math.random().toString(36).slice(2, 6); try { poserS.call(window.localStorage, REPERE, mien); } catch(e){} }
  }
  function refuse(cle){ return !/^adia-acces/.test(cle) && verifier(); }
  S.setItem = function(cle, valeur){
    if(local(this)){ if(refuse(String(cle))) return; change(String(cle), String(valeur)); }
    return poserS.call(this, cle, valeur);
  };
  S.removeItem = function(cle){
    if(local(this)){ if(refuse(String(cle))) return; change(String(cle), null); }
    return retirerS.call(this, cle);
  };
  /* Sans propriétaire connu, l'enregistrement automatique dans « docpatient » s'arrête de lui-même. */
  S.getItem = function(cle){ return local(this) && PROPRIO.test(String(cle)) && verifier() ? null : lireS.call(this, cle); };

  function montrer(){
    if(!document.body || (cadre && cadre.isConnected && cadre.open)) return;
    var la = affiche(), memes = !!(la.nom || la.dossier) && pareil(la, moi), d = document.createElement("dialog"); cadre = d;
    d.className = "no-print noprint"; d.id = "adiaAutrePatient"; d.setAttribute("data-acces-libre", ""); d.setAttribute("aria-labelledby", "adiaAutreTitre");
    d.style.cssText = "max-width:min(480px,calc(100vw - 32px));box-sizing:border-box;margin:auto;padding:24px;border:0;border-radius:14px;background:#fff;color:#16212e;font:400 16px/1.5 'Inter',system-ui,-apple-system,'Segoe UI',sans-serif";
    d.innerHTML = "<style>#adiaAutrePatient::backdrop{background:rgba(10,32,54,.72)}@media print{#adiaAutrePatient{display:none!important}}"
      + "#adiaAutrePatient button{display:block;width:100%;min-height:48px;margin:10px 0 0;padding:8px 14px;border:1px solid #123b63;border-radius:10px;background:#fff;color:#123b63;font-family:inherit;font-size:16px;font-weight:600;line-height:1.3;cursor:pointer}"
      + "#adiaAutrePatient button.plein{background:#123b63;color:#fff}</style><h2 id='adiaAutreTitre' style='margin:0 0 8px;font-size:20px;line-height:1.3;color:#123b63'></h2><p style='margin:0 0 6px'></p>";
    d.querySelector("h2").textContent = memes ? "Ce patient a été modifié dans une autre fenêtre" : "Un autre patient a été ouvert ailleurs";
    d.querySelector("p").textContent = memes ? "Rechargez cette fenêtre pour continuer avec les bonnes informations."
      : "Cette fenêtre " + (monNom ? "était sur " + monNom : "montre l\u2019ancien patient") + ". Elle est arrêtée pour ne rien écrire chez "
        + (la.nom || "l\u2019autre patient") + ". Ce que vous aviez saisi avant est gardé.";
    function bouton(texte, plein, action){ var b = document.createElement("button"); b.type = "button"; if(plein) b.className = "plein"; b.textContent = texte; b.addEventListener("click", action); d.appendChild(b); }
    if(memes) bouton("Recharger", true, function(){ location.reload(); });
    else {
      if(monId) bouton("Retrouver " + (monNom || "mon patient"), true, function(){ try { sessionStorage.setItem("adia-tableau-choisi", monId); } catch(e){} location.href = "tableau.html"; });
      bouton(la.nom ? "Continuer avec " + la.nom : "Voir le patient ouvert", !monId, function(){ location.href = location.pathname + (EX === "omni" && !/omnipratique/.test(page) ? "?profil=omni" : ""); });
    }
    d.addEventListener("cancel", function(e){ e.preventDefault(); });
    document.body.appendChild(d);
    try { d.showModal(); } catch(e){ d.setAttribute("open", ""); }
  }
  window.addEventListener("storage", function(e){ if(e.key === REPERE || e.key === null) verifier(); });
  window.addEventListener("pageshow", verifier); window.addEventListener("focus", verifier);
  document.addEventListener("visibilitychange", verifier);
})();

/* ---------- La liste des correspondants suit dans le plan ----------
   Le plan garde, avec chaque patient, une copie de la liste (même vide) : une liste chargée par « Mes réglages »
   n'y arrivait pas. À l'ouverture d'un plan, avant son affichage, la liste du poste remplace cette copie.
   Le correspondant déjà choisi pour ce patient reste proposé, même s'il n'est plus dans la liste. */
(function(){
  "use strict";
  var page = (location.pathname.split("/").pop() || "").toLowerCase(), m = /^plan-(omnipratique|de-traitement)(\.html)?$/.exec(page);
  if(!m) return;
  var cle = m[1] === "omnipratique" ? "omni_plan_current" : "bitton_fiche_current";
  try {
    var liste = JSON.parse(localStorage.getItem("bitton_correspondents")), plan = JSON.parse(localStorage.getItem(cle));
    if(!Array.isArray(liste) || !plan || typeof plan !== "object") return;
    var choisi = String((plan.p && plan.p.correspondant) || "");
    if(choisi.trim() && liste.indexOf(choisi) < 0) liste = liste.concat(choisi);
    if(JSON.stringify(plan.correspondents) === JSON.stringify(liste)) return;
    plan.correspondents = liste; localStorage.setItem(cle, JSON.stringify(plan));
  } catch(e){}
})();
