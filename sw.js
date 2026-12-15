/* ADIA Fiches — fonctionnement sans internet.
   Les pages sont gardées en mémoire sur le poste. Avec internet, on prend toujours
   la version en ligne (donc la plus récente) ; sans internet, ou si le réseau ne
   répond pas en 3 secondes, ou s'il renvoie une page d'erreur (panne de l'hébergeur),
   on sert la copie gardée. Aucune donnée de patient ici :
   seuls les fichiers de l'application sont concernés.
   Le programme de lecture d'image (dossier « ocr/ », 4,6 Mo) n'est pas pris d'avance : il est
   gardé à sa première utilisation, pour ne pas charger chaque téléphone de ce qu'il n'utilise peut-être pas. */
var CACHE="adia-fiches-v69";
var FICHIERS=[
  "./","index.html","tableau.html","patients.js","partage.js","reprise.js","agenda-lecture.js",
  "adia-suite-tokens.css","fonts/InterVariable.woff2",
  "fiche-intervention.html","plan-de-traitement.html","liaison-prothese.html",
  "passeport-implantaire.html","tracabilite.html",
  "fiche-omnipratique.html","plan-omnipratique.html","labo-omnipratique.html","devis-omnipratique.html","devis-a-prevoir.html","manuel.html",
  "consignes-omnipratique.html","tracabilite-omnipratique.html",
  "chirurgie.html","consignes-chirurgie.html","devis-chirurgie.html","manuel-chirurgie.html","chirurgie.webmanifest",
  "fiches-commun.js","fiches-nav.js","references.js","dossier-patient.js","reglages.js","praticiens.js","acces.html","acces.js",
  "accueil.webmanifest","manifest.webmanifest","plan.webmanifest","omni.webmanifest","plan-omni.webmanifest",
  "icon-192.png","icon-512.png","logo-cds.png"
];

/* Mise en mémoire fichier par fichier : sur un poste pas encore activé, l'hébergeur
   refuse les fiches (401) ; on garde alors ce qui est permis (page d'accès, manuels,
   icônes) au lieu d'échouer en bloc, ce qui laisserait l'ancienne version en place.
   Après l'activation, la page d'accès redemande la mise en mémoire (« precharger »). */
function precharger(){
  return caches.open(CACHE).then(function(c){
    return Promise.all(FICHIERS.map(function(f){
      return fetch(f,{cache:"no-cache",credentials:"same-origin"}).then(function(rep){
        if(rep && rep.ok) return c.put(f, rep);
        /* Réponse refusée : on libère tout de suite son contenu. Laissé en attente, il bloque
           les demandes suivantes et l'installation ne se termine jamais. */
        if(rep && rep.body) return rep.body.cancel();
      }).catch(function(){});
    }));
  });
}

self.addEventListener("install", function(e){
  e.waitUntil(precharger().then(function(){ return self.skipWaiting(); }));
});

self.addEventListener("message", function(e){
  if(e.data === "precharger") e.waitUntil(precharger());
});

self.addEventListener("activate", function(e){
  e.waitUntil(caches.keys().then(function(noms){
    return Promise.all(noms.filter(function(n){ return n!==CACHE; }).map(function(n){ return caches.delete(n); }));
  }).then(function(){ return self.clients.claim(); }));
});

function oublier(adresse){
  return caches.keys().then(function(noms){
    return Promise.all(noms.map(function(n){ return caches.open(n).then(function(k){ return k.delete(adresse,{ignoreSearch:true}); }); }));
  }).catch(function(){});
}

self.addEventListener("fetch", function(e){
  var req=e.request;
  if(req.method!=="GET") return;
  var url=new URL(req.url);
  if(url.origin!==self.location.origin) return;       // passerelle locale, serveurs externes : on ne touche à rien

  var copie=function(){ return caches.match(req,{ignoreSearch:true}); };
  // « no-cache » : on redemande toujours au serveur si la page a changé, sans se fier à la mémoire du navigateur
  var reseau=fetch(req.url,{cache:"no-cache",credentials:"same-origin"}).then(function(rep){
    if(rep && rep.ok){ var double=rep.clone(); caches.open(CACHE).then(function(c){ c.put(url.origin+url.pathname, double); }); }
    /* 401 : l'hébergeur refuse la page (poste non activé). Ce n'est pas une panne : on ne sert
       surtout pas la copie gardée, et on l'efface. */
    else if(rep && rep.status===401){ oublier(url.origin+url.pathname); }
    return rep;
  });
  var attente=new Promise(function(res){ setTimeout(res, 3000); }).then(copie);

  /* Une page d'erreur du serveur (panne de GitHub, 5xx…) ne remplace jamais la copie gardée. */
  var reseauBon=reseau.then(function(rep){ return (rep && (rep.ok || rep.status===401)) ? rep : null; }).catch(function(){ return null; });
  e.respondWith(
    Promise.race([reseauBon, attente]).then(function(rep){
      if(rep) return rep;
      return copie().then(function(c){ return c || reseau; });
    })
  );
});
