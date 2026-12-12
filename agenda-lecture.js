/* ADIA Fiches — lecture d'une image d'écran d'agenda, entièrement sur le poste.
   L'image choisie est lue dans le navigateur (Tesseract.js, fichiers du dossier « ocr/ »
   servis par ce site). Rien n'est envoyé sur internet, l'image n'est pas conservée :
   elle est dessinée en mémoire le temps de la lecture, puis oubliée.

   Aucun logiciel de cabinet n'est supposé : on cherche seulement, ligne par ligne,
   une heure, un nom, un motif. Le résultat est TOUJOURS montré pour vérification
   avant d'entrer dans la liste des patients. */
(function(){
  "use strict";
  var BASE = (function(){ var s=document.currentScript; return (s && s.src) ? s.src.replace(/[^\/]*$/,"") : ""; })() + "ocr/";

  /* ---------- 1. image → page « recomposée » ----------
     Un agenda à l'écran, ce sont de petits caractères dans des blocs de couleur, sur une
     grille : lu tel quel, un rendez-vous sur deux est ignoré (mesuré sur les images d'essai).
     On prépare donc l'image nous-mêmes :
       a. le fond autour de chaque point (blanc, bloc jaune, bloc bleu foncé…) devient blanc,
          ce qui s'en écarte (le texte, clair ou foncé) devient noir ;
       b. les longs traits (grille, bords des blocs) sont retirés ;
       c. chaque bout de texte est repéré, puis recopié, agrandi, sur une page blanche,
          une ligne par bout de texte. C'est cette page, très lisible, qui est lue. */
  function charger(fichier){
    if(window.createImageBitmap) return createImageBitmap(fichier).catch(function(){ return parBalise(fichier); });
    return parBalise(fichier);
  }
  function parBalise(fichier){
    return new Promise(function(res, rej){
      var u=URL.createObjectURL(fichier), im=new Image();
      im.onload=function(){ URL.revokeObjectURL(u); res(im); };
      im.onerror=function(){ URL.revokeObjectURL(u); rej(new Error("Cette image ne peut pas être ouverte.")); };
      im.src=u;
    });
  }
  function mediane(a){ if(!a.length) return 0; a=a.slice().sort(function(x,y){ return x-y; }); return a[Math.floor(a.length/2)]; }

  var HAUT=40, PAS=72, MARGE=30;      // page recomposée : texte de 40 points de haut, une ligne tous les 72

  function recomposer(im){
    var l=im.width, h=im.height;
    /* Grande image (photo d'écran prise au téléphone) : ramenée à 6 millions de points au plus.
       Au-delà, la mémoire demandée fait recharger la page sur iPhone. */
    var SURFACE=6e6; if(l*h>SURFACE){ var r=Math.sqrt(SURFACE/(l*h)); l=Math.max(1,Math.round(l*r)); h=Math.max(1,Math.round(h*r)); }
    var c=document.createElement("canvas"); c.width=l; c.height=h;
    var x=c.getContext("2d", { willReadFrequently:true }); x.fillStyle="#fff"; x.fillRect(0,0,l,h); x.drawImage(im,0,0,l,h);
    var d=x.getImageData(0,0,l,h), p=d.data;

    /* a. fond ou texte ? Les points de couleur voisine sont regroupés en plages. Une grande plage
          (page, bloc de rendez-vous, trait de grille) est du fond ; une petite plage est du texte.
          Chaque point de texte est ensuite noirci selon son écart avec le fond le plus proche. */
    var N=l*h, etat=new Uint8Array(N), file=new Int32Array(N), TOL=28, X, y, j;
    for(var dep=0;dep<N;dep++){
      if(etat[dep]) continue;
      var r0=p[dep*4], g0=p[dep*4+1], b0=p[dep*4+2], tete=0, queue=0, xmin=l, xmax=0, ymin=h, ymax=0;
      file[queue++]=dep; etat[dep]=3;
      while(tete<queue){
        var q=file[tete++], qx=q%l, qy=(q-qx)/l, v, o;
        if(qx<xmin) xmin=qx; if(qx>xmax) xmax=qx; if(qy<ymin) ymin=qy; if(qy>ymax) ymax=qy;
        if(qx>0){ v=q-1; if(!etat[v]){ o=v*4; if(Math.abs(p[o]-r0)<=TOL && Math.abs(p[o+1]-g0)<=TOL && Math.abs(p[o+2]-b0)<=TOL){ etat[v]=3; file[queue++]=v; } } }
        if(qx<l-1){ v=q+1; if(!etat[v]){ o=v*4; if(Math.abs(p[o]-r0)<=TOL && Math.abs(p[o+1]-g0)<=TOL && Math.abs(p[o+2]-b0)<=TOL){ etat[v]=3; file[queue++]=v; } } }
        if(qy>0){ v=q-l; if(!etat[v]){ o=v*4; if(Math.abs(p[o]-r0)<=TOL && Math.abs(p[o+1]-g0)<=TOL && Math.abs(p[o+2]-b0)<=TOL){ etat[v]=3; file[queue++]=v; } } }
        if(qy<h-1){ v=q+l; if(!etat[v]){ o=v*4; if(Math.abs(p[o]-r0)<=TOL && Math.abs(p[o+1]-g0)<=TOL && Math.abs(p[o+2]-b0)<=TOL){ etat[v]=3; file[queue++]=v; } } }
      }
      var grand=(queue>=300 || xmax-xmin>=50 || ymax-ymin>=40) ? 1 : 2;      // 1 = fond, 2 = texte possible
      for(var z=0;z<queue;z++) etat[file[z]]=grand;
    }
    file=null;
    var gris=new Uint8Array(N), encre=new Uint8Array(N), PORTEE=12;
    for(y=0;y<h;y++) for(X=0;X<l;X++){
      j=y*l+X;
      if(etat[j]===1){ gris[j]=255; continue; }
      var ref=-1;
      for(var k=1;k<=PORTEE && ref<0;k++){
        if(X-k>=0 && etat[j-k]===1) ref=j-k;
        else if(X+k<l && etat[j+k]===1) ref=j+k;
        else if(y-k>=0 && etat[j-k*l]===1) ref=j-k*l;
        else if(y+k<h && etat[j+k*l]===1) ref=j+k*l;
      }
      if(ref<0){ gris[j]=255; continue; }
      var e=Math.max(Math.abs(p[j*4]-p[ref*4]), Math.abs(p[j*4+1]-p[ref*4+1]), Math.abs(p[j*4+2]-p[ref*4+2]));
      gris[j]=e<22 ? 255 : Math.max(0, 255-Math.round((e-22)*3.2));
      if(e>=45) encre[j]=1;
    }
    etat=null;

    /* b. longs traits (grille, bords des blocs) : retirés du repérage ET de l'image à lire */
    var X0, n0;
    function sansTraits(LH, LV){
      for(y=0;y<h;y++){ n0=-1; for(X0=0;X0<=l;X0++){ var on=X0<l && encre[y*l+X0]; if(on){ if(n0<0) n0=X0; } else if(n0>=0){ if(X0-n0>=LH) for(j=n0;j<X0;j++){ encre[y*l+j]=0; gris[y*l+j]=255; } n0=-1; } } }
      for(X0=0;X0<l;X0++){ n0=-1; for(y=0;y<=h;y++){ var on2=y<h && encre[y*l+X0]; if(on2){ if(n0<0) n0=y; } else if(n0>=0){ if(y-n0>=LV) for(j=n0;j<y;j++){ encre[j*l+X0]=0; gris[j*l+X0]=255; } n0=-1; } } }
    }
    /* c. bouts de texte : traits d'encre voisins réunis (écart ≤ 7 points), puis regroupés de ligne en ligne */
    function composantes(){
      var runs=[], parLigne=[], pere=[];
      function racine(i){ while(pere[i]!==i){ pere[i]=pere[pere[i]]; i=pere[i]; } return i; }
      for(y=0;y<h;y++){
        var ici=[], deb=-1, fin=-1;
        for(X=0;X<l;X++){ if(encre[y*l+X]){ if(deb<0){ deb=X; } else if(X-fin>7){ ici.push(runs.length); runs.push([deb,fin,y]); pere.push(pere.length); deb=X; } fin=X; } }
        if(deb>=0){ ici.push(runs.length); runs.push([deb,fin,y]); pere.push(pere.length); }
        var avant=y?parLigne[y-1]:[], a=0;
        ici.forEach(function(ri){
          var r=runs[ri];
          while(a<avant.length && runs[avant[a]][1]<r[0]) a++;
          for(var b=a;b<avant.length && runs[avant[b]][0]<=r[1];b++){ var ra=racine(avant[b]), rb=racine(ri); if(ra!==rb) pere[rb]=ra; }
        });
        parLigne.push(ici);
      }
      var boites={}, liste=[];
      runs.forEach(function(r,i){ var k=racine(i), b=boites[k]; if(!b){ b=boites[k]={x0:r[0],x1:r[1],y0:r[2],y1:r[2]}; liste.push(b); } if(r[0]<b.x0) b.x0=r[0]; if(r[1]>b.x1) b.x1=r[1]; if(r[2]>b.y1) b.y1=r[2]; });
      return liste;
    }
    function hauteur(liste){ return mediane(liste.filter(function(b){ var bh=b.y1-b.y0+1, bl=b.x1-b.x0+1; return bh>=6 && bh<=90 && bl>=bh*1.5; }).map(function(b){ return b.y1-b.y0+1; })) || 12; }
    /* Premier passage : seuls les très longs traits partent, ce qui donne la hauteur habituelle du texte.
       Second passage : tout trait nettement plus long qu'une lettre part aussi (bords des petits blocs). */
    sansTraits(Math.max(90, Math.round(l*0.07)), 60);
    var hm=hauteur(composantes());
    sansTraits(Math.max(36, Math.round(hm*5)), Math.max(14, Math.round(hm*1.6)));
    var liste=composantes();
    hm=hauteur(liste);
    /* accents et points détachés : rattachés au texte juste en dessous ou au-dessus */
    var grandes=liste.filter(function(b){ var bh=b.y1-b.y0+1; return bh>=hm*0.5 && bh<=hm*2.4 && (b.x1-b.x0)>=3; });
    liste.forEach(function(s){
      var sh=s.y1-s.y0+1; if(sh>=hm*0.5 || sh<2 || (s.x1-s.x0)>hm*1.5) return;
      for(var i=0;i<grandes.length;i++){ var b=grandes[i];
        if(s.x0>=b.x0-2 && s.x1<=b.x1+2 && ((s.y1<b.y0 && b.y0-s.y1<=hm*0.35) || (s.y0>b.y1 && s.y0-b.y1<=hm*0.3))){ b.y0=Math.min(b.y0,s.y0); b.y1=Math.max(b.y1,s.y1); return; } }
    });
    /* morceaux d'une même ligne, proches l'un de l'autre : un seul bout de texte */
    grandes.sort(function(a,b){ return a.x0-b.x0; });
    var fusion=true;
    while(fusion){ fusion=false;
      for(var i=0;i<grandes.length && !fusion;i++) for(var k=i+1;k<grandes.length;k++){
        var A=grandes[i], B=grandes[k], rec=Math.min(A.y1,B.y1)-Math.max(A.y0,B.y0)+1, mh=Math.min(A.y1-A.y0, B.y1-B.y0)+1;
        var ecart=Math.max(A.x0,B.x0)-Math.min(A.x1,B.x1);
        if(rec>=mh*0.5 && ecart<=hm*1.5){ A.x0=Math.min(A.x0,B.x0); A.x1=Math.max(A.x1,B.x1); A.y0=Math.min(A.y0,B.y0); A.y1=Math.max(A.y1,B.y1); grandes.splice(k,1); fusion=true; break; }
      }
    }
    grandes=grandes.filter(function(b){ return (b.x1-b.x0+1)>=hm*0.8 && (b.y1-b.y0+1)<=hm*2.6; });
    grandes.sort(function(a,b){ return (a.y0-b.y0) || (a.x0-b.x0); });
    if(grandes.length>500) grandes.length=500;

    /* page recomposée */
    for(j=0;j<N;j++){ p[j*4]=p[j*4+1]=p[j*4+2]=gris[j]; p[j*4+3]=255; }
    x.putImageData(d,0,0);
    var largeur=200;
    grandes.forEach(function(b){ b.ech=Math.min(6, HAUT/(b.y1-b.y0+1)); largeur=Math.max(largeur, Math.ceil((b.x1-b.x0+7)*b.ech)); });
    var page=document.createElement("canvas"); page.width=largeur+2*MARGE; page.height=Math.max(1,grandes.length)*PAS+2*MARGE;
    var px=page.getContext("2d"); px.fillStyle="#fff"; px.fillRect(0,0,page.width,page.height); px.imageSmoothingEnabled=true; px.imageSmoothingQuality="high";
    grandes.forEach(function(b,i){
      var sx=Math.max(0,b.x0-3), sy=Math.max(0,b.y0-2), sl=Math.min(l,b.x1+4)-sx, sh=Math.min(h,b.y1+3)-sy;
      b.sx=sx; px.drawImage(c, sx, sy, sl, sh, MARGE, MARGE+i*PAS+(PAS-HAUT)/2-2*b.ech, sl*b.ech, sh*b.ech);
    });
    c.width=c.height=1;
    return { page:page, boites:grandes, hm:hm };
  }

  /* ---------- 2. lecture du texte ---------- */
  var moteur=null;
  function demarrer(progres){
    if(moteur) return moteur;
    if(!window.Tesseract) return Promise.reject(new Error("La lecture d'image n'est pas chargée sur ce poste."));
    moteur=Tesseract.createWorker("fra", 1, {
      workerPath: BASE+"worker.min.js", corePath: BASE, langPath: BASE, gzip: true,
      workerBlobURL: false,                      // le programme de lecture est pris sur ce site, pas fabriqué à la volée
      logger: function(m){ if(progres && m && m.status==="recognizing text") progres(m.progress||0); }
    }).then(function(w){
      return w.setParameters({ tessedit_pageseg_mode: "6", preserve_interword_spaces: "1", user_defined_dpi: "300", debug_file: "/dev/null" }).then(function(){ return w; });
    });
    moteur.catch(function(){ moteur=null; });
    return moteur;
  }
  function fermer(){ var m=moteur; moteur=null; if(m) m.then(function(w){ return w.terminate(); }).catch(function(){}); }

  function motsDe(data, prep){
    var out=[];
    (data.blocks||[]).forEach(function(b){ (b.paragraphs||[]).forEach(function(p){ (p.lines||[]).forEach(function(l){ (l.words||[]).forEach(function(w){
      var t=String(w.text||"").trim(); if(!t) return;
      var i=Math.floor(((w.bbox.y0+w.bbox.y1)/2-MARGE)/PAS), bo=prep.boites[i]; if(!bo) return;
      out.push({ t:t, x0:bo.sx+(w.bbox.x0-MARGE)/bo.ech, x1:bo.sx+(w.bbox.x1-MARGE)/bo.ech, y0:bo.y0, y1:bo.y1, c:w.confidence });
    }); }); }); });
    return out;
  }

  /* ---------- 3. des mots aux rendez-vous ---------- */
  function enLignes(mots){
    var hm=mediane(mots.map(function(m){ return m.y1-m.y0; })) || 12;
    var tri=mots.slice().sort(function(a,b){ return (a.y0+a.y1)-(b.y0+b.y1); }), lignes=[];
    tri.forEach(function(m){
      var yc=(m.y0+m.y1)/2, l=null;
      for(var i=lignes.length-1;i>=0 && i>=lignes.length-4;i--){ if(Math.abs(lignes[i].yc-yc) <= hm*0.55){ l=lignes[i]; break; } }
      if(!l){ l={ yc:yc, mots:[] }; lignes.push(l); }
      l.mots.push(m); l.yc=(l.yc*(l.mots.length-1)+yc)/l.mots.length;
    });
    lignes.forEach(function(l){ l.mots.sort(function(a,b){ return a.x0-b.x0; }); l.h=hm; });
    return lignes;
  }

  function heureDe(t){
    var m=/^[\[(|]?(\d{1,2})\s?[hH:.]\s?(\d{2})[\])|,;]?$/.exec(t) || /^(\d{1,2})[hH]()$/.exec(t);
    if(!m) return null;
    var h=+m[1], mn=+(m[2]||0);
    if(h<6 || h>22 || mn>59) return null;
    return ("0"+h).slice(-2)+":"+("0"+mn).slice(-2);
  }
  var LETTRE=/[A-Za-zÀ-ÖØ-öø-ÿ]/;
  function majuscules(t){ var s=t.replace(/[^A-Za-zÀ-ÖØ-öø-ÿ]/g,""); return s.length>=1 && s===s.toUpperCase() && LETTRE.test(t); }
  function separateur(t){ return /^[—–\-|:;•·_=~]+$/.test(t); }
  function nettoyer(t){ return t.replace(/^[|\[\](){}«»"“”.,;:_~]+|[|\[\](){}«»"“”,;:_~]+$/g,""); }

  /* Une ligne (ou un bout de ligne commençant par une heure) → un rendez-vous. */
  function rdvDe(heure, mots, h){
    var blocs=[[]], prec=null;
    mots.forEach(function(m){
      var t=nettoyer(m.t);
      if(separateur(m.t) || !t){ if(blocs[blocs.length-1].length) blocs.push([]); prec=m; return; }
      if(prec && blocs[blocs.length-1].length && (m.x0-prec.x1) > h*2.2) blocs.push([]);
      blocs[blocs.length-1].push({ t:t, c:m.c }); prec=m;
    });
    blocs=blocs.filter(function(b){ return b.length; });
    if(!blocs.length) return null;
    var tete=blocs[0], i=0, nom=[], prenom=[], reste=[];
    if(tete.length>1 && /^[A-Z0-9]{1,3}[:.][A-Z0-9]{2}$/.test(tete[0].t)) tete=tete.slice(1);      // heure répétée dans le bloc, mal lue : ce n'est pas le nom
    while(i<tete.length && majuscules(tete[i].t) && !/^\d/.test(tete[i].t)){ nom.push(tete[i]); i++; }
    if(!nom.length){ if(!heure) return null; nom.push(tete[0]); i=1; }      // pas de nom en capitales : premier mot, à vérifier
    if(blocs.length>1){ prenom=tete.slice(i); }
    else {                                                                    // tout est d'un seul tenant : un prénom, puis le motif
      if(i<tete.length && /^[A-ZÀ-ÖØ-Þ][a-zà-öø-ÿ'’\-A-ZÀ-ÖØ-Þ]*$/.test(tete[i].t)){ prenom.push(tete[i]); i++; }
      reste=tete.slice(i);
    }
    var motif=reste.map(function(x){ return x.t; });
    blocs.slice(1).forEach(function(b){
      var s=b.map(function(x){ return x.t; }).join(" ");
      if(/^\d{1,3}\s?(min|mn|')?\.?$/i.test(s)) return;                      // durée, numéro de fauteuil
      if(motif.length) motif.push("·");
      motif.push(s);
    });
    var nomTxt=nom.map(function(x){ return x.t; }).join(" ");
    if(nomTxt.replace(/[^A-Za-zÀ-ÖØ-öø-ÿ]/g,"").length<2) return null;
    var conf=Math.min.apply(null, nom.concat(prenom).map(function(x){ return x.c==null?100:x.c; }));
    return { heure:heure||"", nom:nomTxt, prenom:prenom.map(function(x){ return x.t; }).join(" "),
             motif:motif.join(" ").replace(/\s+\d{1,3}\s?(min|mn)\b.*$/i,"").trim(), confiance:Math.round(conf), heureEstimee:false };
  }

  function analyser(mots){
    var lignes=enLignes(mots), rdv=[], reperes=[];
    lignes.forEach(function(l){
      var courant=null, sans=[];
      l.mots.forEach(function(m){
        var hh=heureDe(m.t);
        if(hh){ if(courant) finir(courant); courant={ heure:hh, mots:[], y:l.yc }; reperes.push({ y:l.yc, min:(+hh.slice(0,2))*60+(+hh.slice(3)) }); }
        else if(courant) courant.mots.push(m);
        else sans.push(m);
      });
      if(courant) finir(courant);
      else if(sans.length>=2 && majuscules(nettoyer(sans[0].t)) && nettoyer(sans[0].t).length>=3){
        var r=rdvDe("", sans, l.h); if(r && (r.prenom || r.motif)){ r.y=l.yc; rdv.push(r); }  // bloc sans heure sur sa ligne (grille)
      }
      function finir(c){ var r=rdvDe(c.heure, c.mots, l.h); if(r){ r.y=c.y; rdv.push(r); } }
    });
    /* Grille horaire : un bloc sans heure écrite reçoit l'heure de sa hauteur dans la page (à vérifier). */
    var a=null, b=null;
    if(reperes.length>=3){
      var n=reperes.length, sy=0, sm=0, syy=0, sym=0;
      reperes.forEach(function(p){ sy+=p.y; sm+=p.min; syy+=p.y*p.y; sym+=p.y*p.min; });
      var d=n*syy-sy*sy; if(Math.abs(d)>1e-6){ a=(n*sym-sy*sm)/d; b=(sm-a*sy)/n; }
    }
    rdv.forEach(function(r){
      if(!r.heure && a!=null && a>0){
        var m=Math.round((a*r.y+b)/5)*5;
        if(m>=6*60 && m<=22*60){ r.heure=("0"+Math.floor(m/60)).slice(-2)+":"+("0"+(m%60)).slice(-2); r.heureEstimee=true; }
      }
    });
    /* Doublons (même heure, même nom : colonne des heures + heure répétée dans le bloc). */
    var vus={}, out=[];
    rdv.forEach(function(r){ var k=r.heure+"|"+r.nom+"|"+r.prenom; if(vus[k]) return; vus[k]=1; delete r.y; out.push(r); });
    out.sort(function(x,y){ return (x.heure||"99").localeCompare(y.heure||"99"); });
    return out;
  }

  /* ---------- 4. tout ensemble ---------- */
  function lire(fichier, progres, options){
    options=options||{};
    return charger(fichier).then(function(im){
      var prep=recomposer(im);
      if(im.close) try{ im.close(); }catch(e){}
      if(!prep.boites.length){ prep.page.width=prep.page.height=1; return { rdv:[], mots:0, texte:"" }; }
      return demarrer(progres).then(function(w){
        return w.recognize(prep.page, {}, { blocks:true, text:true });
      }).then(function(res){
        var apercu=options.apercu ? prep.page.toDataURL("image/png") : null;   // essais seulement
        prep.page.width=prep.page.height=1;                                    // l'image quitte la mémoire
        var mots=motsDe(res.data, prep);
        return { rdv:analyser(mots), mots:mots.length, texte:res.data.text||"", apercu:apercu };
      });
    });
  }

  window.ADIAAgenda={ lire:lire, analyser:analyser, fermer:fermer, BASE:BASE };
})();
