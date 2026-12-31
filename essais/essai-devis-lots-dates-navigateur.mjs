/* Essai des corrections du 31/12/2026 dans un vrai navigateur, avec les vrais boutons : lignes et totaux du devis, taux au
   1er janvier 2027, étiquettes et lots attachés à l'implant, gants, douchette, bon de laboratoire, passeport, réglages reçus.
   Patients fictifs, aucun Connecteur, rien sur internet. Préparer : npm install --no-save playwright.
   Lancer : node essais/essai-devis-lots-dates-navigateur.mjs ["dossier où ranger les captures"]
   (ADIA_ESSAI_DOSSIER : une autre copie des fiches à essayer, par exemple la version précédente.) */
import { spawn } from "node:child_process"; import path from "node:path"; import fs from "node:fs"; import assert from "node:assert/strict"; import { chromium } from "playwright";
const port=+(process.env.PORT||8411), B="http://localhost:"+port+"/", racine=process.env.ADIA_ESSAI_DOSSIER||path.resolve(import.meta.dirname,"..");
const srv=spawn("python3",["-c","import http.server as h\nh.ThreadingHTTPServer.request_queue_size=128\nh.ThreadingHTTPServer(('127.0.0.1',"+port+"),h.SimpleHTTPRequestHandler).serve_forever()"],{cwd:racine,stdio:"ignore"});
const w=ms=>new Promise(r=>setTimeout(r,ms)); for(let k=0;k<40;k++){ try{ if((await fetch(B+"essais/poste-d-essai.html")).ok) break; }catch(e){} await w(250); }
const CAPTURES=process.argv[2]||""; if(CAPTURES) fs.mkdirSync(CAPTURES,{recursive:true});
const nav=await chromium.launch({executablePath:process.env.ADIA_TEST_BROWSER||"/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",headless:true});
const plat=t=>String(t).replace(/[\s\u00a0\u202f]+/g," ").trim(); let rates=0, faits=0;

async function essai(nom, date, fn, taille){
  const c=await nav.newContext({serviceWorkers:"block",viewport:taille||{width:1280,height:900}}), errs=[], p=await c.newPage(); c.setDefaultTimeout(8000);
  await p.clock.install({time:new Date(date)}); p.on("pageerror",e=>errs.push(e.message)); p.on("requestfailed",r=>{ if(r.url().startsWith(B) && !/ERR_ABORTED/.test(r.failure().errorText)) errs.push("non reçu : "+r.url().slice(B.length)+" "+r.failure().errorText); });
  const dialogues=[]; let reponse=true; p.on("dialog",d=>{ dialogues.push(d.message()); reponse?d.accept():d.dismiss(); });
  try{
    await p.goto(B+"essais/poste-d-essai.html"); await p.click("#ouvrir");
    const poser=o=>p.evaluate(o=>Object.keys(o).forEach(k=>localStorage.setItem(k, typeof o[k]==="string"?o[k]:JSON.stringify(o[k]))),o);
    const lire=k=>p.evaluate(k=>JSON.parse(localStorage.getItem(k)||"null"),k);
    const aller=async u=>{ await p.goto(B+u); await w(350); };
    const ecrire=async(sel,t)=>{ const l=p.locator(sel).first(); await l.click(); await p.keyboard.press("ControlOrMeta+a"); await p.keyboard.press("Backspace"); if(t) await p.keyboard.type(t); };
    const photo=async n=>{ if(CAPTURES) await p.screenshot({path:path.join(CAPTURES,n+".png"),fullPage:true}); };
    await fn({p,poser,lire,aller,ecrire,photo,dialogues,refuser:()=>{reponse=false;},accepter:()=>{reponse=true;},T:async s=>plat(await p.locator(s).first().innerText())});
    assert.deepEqual(errs,[],"erreur dans la page"); faits++; console.log("OK  "+nom);
  }catch(e){ rates++; console.log("KO  "+nom+"\n      "+String(e.message).split("\n").filter(x=>x.trim()).slice(0,7).join("\n      ")+"\n      page : "+p.url()+" | "+errs.join(" ; ")+" | "+plat(await p.locator("body").innerText().catch(()=>"")).slice(0,160)); }
  await c.close();
}
const J26="2026-12-15T10:00:00", J27="2027-01-05T10:00:00";
const plan=(dents,plus)=>({p:Object.assign({nom:"DUMONT Claire",dossier:"155",date:"2026-12-15",complements:""},plus||{}),teeth:dents,sessions:[]});
const D={ omni:{page:"devis-omnipratique.html",plan:"omni_plan_current",s:"omni-devis-v1",taux:"omni-devis-taux-v1"}, chir:{page:"devis-chirurgie.html",plan:"bitton_fiche_current",s:"chir-devis-v1",taux:"chir-devis-taux-v1"} };
const total=p=>p.locator("#tPropose tr.total").innerText().then(plat);
const travaux=[];
const t=(...a)=>travaux.push(a);

for(const fam of ["omni","chir"]){ const d=D[fam];
 t(fam+" devis : retirer un acte ajouté ne déplace pas les montants des autres", J26, async({p,poser,aller,ecrire})=>{
  await poser({[d.plan]:plan({"16":"comp"})}); await aller(d.page);
  const opts=await p.locator('select[data-alt="plus"] option').evaluateAll(o=>o.map(x=>x.value).filter(Boolean)); const [a,b]=opts;
  for(const x of [a,a,b]) await p.locator('select[data-alt="plus"]').selectOption(x);
  const hono=()=>p.locator('#tPropose [data-id^="plus_"][data-id$="_hono"]');
  for(const [i,v] of [[0,"111"],[1,"222"],[2,"333"]]){ await hono().nth(i).click(); await p.keyboard.press("ControlOrMeta+a"); await p.keyboard.type(v); }
  await p.locator('#tPropose [data-suppr]').first().click(); await w(150);
  assert.deepEqual(await hono().allInnerTexts().then(x=>x.map(plat)),["222","333"]);
 });
 t(fam+" devis : une ligne écrite à la main ne disparaît pas quand un acte est ajouté", J26, async({p,poser,aller,T})=>{
  await poser({[d.plan]:plan({"16":"comp"})}); await aller(d.page);
  await p.locator('#tPropose [data-id^="p_libre"][data-id$="_nature"]').first().click(); await p.keyboard.type("Acte fictif libre");
  const o=await p.locator('select[data-alt="plus"] option').evaluateAll(o=>o.map(x=>x.value).filter(Boolean));
  await p.locator('select[data-alt="plus"]').selectOption(o[0]); await w(150);
  assert.match(await T("#tPropose"),/Acte fictif libre/);
  await poser({[d.plan]:plan({"16":"comp","17":"comp","18":"comp","26":"comp"})}); await aller(d.page);
  assert.match(await T("#tPropose"),/Acte fictif libre/);
 });
 t(fam+" devis : « 1.250,50 », « 1'250 » bien lus, montant illisible signalé et total retenu", J26, async({p,poser,aller,T,photo})=>{
  await poser({[d.plan]:plan({"16":"comp"})}); await aller(d.page);
  const h=p.locator('#tPropose [data-id^="p_libre"][data-id$="_hono"]').first(), met=async v=>{ await h.click(); await p.keyboard.press("ControlOrMeta+a"); await p.keyboard.type(v); await w(80); };
  await p.locator('#tPropose [data-ligne]').first().locator('[data-id$="_hono"]').evaluate(e=>{e.textContent="0";e.dispatchEvent(new Event("input",{bubbles:true}));});
  await met("1.250,50"); assert.match(await total(p),/1 ?250,50/); await met("1'250"); assert.match(await total(p),/1 ?250,00/);
  await met("12,505,7"); assert.match(await total(p),/à vérifier/); assert.match(await T("#avisMontant"),/illisible/); await photo(fam+" - montant illisible");
  await met("80,10"); assert.match(await total(p),/80,10/); assert.equal(await p.locator("#avisMontant").isVisible(),false);
 });
 t(fam+" devis : 60 % réglé en 2026 devient 50 % en 2027, page laissée ouverte comprise ; 60 % choisi en 2027 gardé", "2026-12-31T23:59:30", async({p,poser,aller})=>{
  await poser({[d.plan]:plan({"16":"comp"}),[d.taux]:"60"}); await aller(d.page);
  assert.equal(await p.inputValue("#tauxAmo"),"60"); await p.clock.runFor(60000); await w(100); assert.equal(await p.inputValue("#tauxAmo"),"50");
  await p.reload(); await w(300); await poser({[d.taux]:"60"}); await p.reload(); await w(300); assert.equal(await p.inputValue("#tauxAmo"),"50","réglage de 2026 rechargé");
  await p.fill("#tauxAmo","60"); await p.press("#tauxAmo","Tab"); await p.reload(); await w(300); assert.equal(await p.inputValue("#tauxAmo"),"60");
  await p.fill("#tauxAmo","45,5"); await p.press("#tauxAmo","Tab"); await p.reload(); await w(300); assert.equal(await p.inputValue("#tauxAmo"),"45,5");
 });
 t(fam+" devis : observations du plan jamais imprimées sans un clic", J26, async({p,poser,aller,T})=>{
  await poser({[d.plan]:plan({"16":"comp"},{complements:"Antécédent fictif"})}); await aller(d.page);
  assert.doesNotMatch(await T('[data-id="description"]'),/Antécédent/); await p.click("#reprendreObs"); assert.match(await T('[data-id="description"]'),/Antécédent fictif/);
 });
 t(fam+" devis : un faux numéro de dent piégé ne s'exécute pas", J26, async({p,poser,aller})=>{
  await poser({[d.plan]:plan({"16":"comp",'"><img src=x onerror=window.pirate=1>':"comp"})}); await aller(d.page); await w(200);
  assert.equal(await p.evaluate(()=>window.pirate),undefined); assert.equal(await p.locator("#doc img[src=x]").count(),0);
 });
}
const F={ omni:{page:"fiche-omnipratique.html",tr:"tracabilite-omnipratique.html",h:"adia-omni-handoff-v1",s:"omni-tracabilite-v1",imp:"omni-fiche-implants-v1",fav:"omni-implants-favoris-v1",pp:"passeport-implantaire.html?profil=omni",gants:"omni-gants-v1"},
          chir:{page:"fiche-intervention.html",tr:"tracabilite.html",h:"adia-fiches-handoff-v1",s:"adia-tracabilite-v1",imp:"fiche-intervention-implants-v1",fav:"fiche-implants-favoris-v1",pp:"passeport-implantaire.html",gants:"adia-gants-v1"} };
const passage=(imps,plus)=>Object.assign({version:1,nom:"DUMONT",prenom:"Claire",dossier:"155",date:"15/12/2026",avulsion:"",actes:[],implants:imps,materiel:[],prf:[],alertes:[]},plus||{});
const imp=(dent,id,spec)=>Object.assign({sys:"NobelActive",dent,spec:spec||"",plat:"auto",mua:""},id?{id}:{});
const GTIN="0107332747000019", CODE="]d2"+"01"+"07332747000017"+"17280630"+"10"+"LOTB22";
for(const fam of ["omni","chir"]){ const f=F[fam];
 t(fam+" traçabilité : le lot suit son implant quand le premier est retiré (saisies d'avant comprises)", J26, async({p,aller,poser,T})=>{
  await poser({[f.imp]:[imp("14"),imp("16"),imp("24")],[f.h]:passage([imp("14"),imp("16"),imp("24")]),[f.s]:{"155|DUMONT|Claire|2026-12-15":{imp0:"LOT AAA",imp1:"LOT BBB",imp2:"LOT CCC"}}});
  await aller(f.page);
  const champs=await p.evaluate(()=>{ ["nom","prenom","dossier"].forEach((i,k)=>{ const e=document.getElementById(i); e.value=["DUMONT","Claire","155"][k]; e.dispatchEvent(new Event("input",{bubbles:true})); }); const d=document.getElementById("date"); d.value=d.type==="date"?"2026-12-15":"15/12/2026"; d.dispatchEvent(new Event("input",{bubbles:true})); return d.value; });
  await p.locator("#implantList .implant-line").first().locator("button",{hasText:"✕"}).click(); await w(100);
  assert.equal(await p.locator("#implantList .implant-line").count(),2);
  await aller(f.tr); const lignes=(await p.locator("#doc .imp").allInnerTexts()).map(plat);
  assert.equal(lignes.length,2,JSON.stringify(lignes)); assert.match(lignes[0],/BBB.*16/); assert.match(lignes[1],/CCC.*24/); assert.match(await T("#doc"),/implant retiré.*AAA/i);
 });
 t(fam+" fiche : changer la taille ou le système retire l'ancien lot, revenir le rend ; favoris sans lot", J26, async({p,aller,poser,lire,T,photo})=>{
  await poser({[f.imp]:[imp("16","","4,3 × 10 / réf 34567 / lot ABC1")],[f.fav]:[{sys:"NobelActive",spec:"4,3 × 10 / réf 34567 / lot VIEUX9",plat:"auto"}],"fiche-tailles-v1":{NobelActive:["4,3 × 10","5,0 × 13"]}});
  await aller(f.page); assert.doesNotMatch(JSON.stringify(await lire(f.fav)),/VIEUX9/); assert.doesNotMatch(await T("#favList"),/VIEUX9/);
  const l=p.locator("#implantList .implant-line").first(), taille=l.locator("select").nth(1), ref=l.locator('input[placeholder="réf / lot"]');
  await taille.selectOption("5,0 × 13"); assert.equal(await ref.inputValue(),""); assert.match((await lire(f.imp))[0].spec,/^5,0 × 13$/); assert.match(await T("#impAvis"),/ABC1.*retirés/); await photo(fam+" - lot retiré");
  await taille.selectOption("4,3 × 10"); assert.match(await ref.inputValue(),/ABC1/);
  await l.locator("select").first().selectOption("NobelParallel"); await w(100); assert.doesNotMatch((await lire(f.imp))[0].spec,/ABC1/);
 });
 t(fam+" gants : un ancien patient ne reçoit pas les gants du jour ; le jour même oui, et ils restent les siens", J26, async({p,aller,poser,lire,T})=>{
  const mat=passage([imp("16")]); await poser({[f.gants]:{gant1:"GANT LOT NEUF"},[f.h]:{...mat,date:"01/12/2026"}});
  await aller(f.tr); assert.doesNotMatch(await T('[data-id="gant1"]'),/NEUF/);
  await poser({[f.h]:mat}); await aller(f.tr); assert.match(await T('[data-id="gant1"]'),/NEUF/);
  await p.locator('[data-id="gant2"]').click(); await p.keyboard.type("ASSIST 1"); await poser({[f.gants]:{gant1:"GANT SUIVANT"}}); await p.reload(); await w(300); assert.match(await T('[data-id="gant1"]'),/NEUF/);
 });
 t(fam+" douchette : lot tapé à la main laissé tel quel, vraie étiquette lue", J26, async({p,aller,poser,T})=>{
  await poser({[f.h]:passage([imp("16","aaa")])}); await aller(f.tr); const z='#doc .imp .zone';
  for(const v of ["10452","1712A","211234","17A"]){ await p.locator(z).first().click(); await p.keyboard.press("ControlOrMeta+a"); await p.keyboard.press("Backspace"); await p.keyboard.type(v); await p.keyboard.press("Enter"); assert.equal(await T(z),v); }
  await p.locator(z).first().click(); await p.keyboard.press("ControlOrMeta+a"); await p.keyboard.type("(01)07332747000017(17)280630(10)LOTB22"); await p.keyboard.press("Enter"); assert.match(await T(z),/LOT LOTB22 Péremption 30\/06\/2028/);
 });
 t(fam+" passeport : rien d'affirmé sans information, lot scanné repris", J26, async({p,aller,poser,photo})=>{
  await poser({[f.h]:passage([imp("16","aaa","4,3 × 10")]),[f.s]:{"155|DUMONT|Claire|2026-12-15":{imp_aaa:"LOT SCAN77"}}}); await aller(f.pp);
  const c=i=>p.locator(`[data-id="${i}"]`).isChecked(); assert.equal(await c("imm_oui"),false); assert.equal(await c("imm_non"),false); assert.equal(await c("mc_dif"),false); assert.equal(plat(await p.locator('[data-id="mc_date"]').innerText()),"");
  assert.equal(plat(await p.locator('#doc [data-id$="_lot"][data-id^="i"]').first().innerText()),"SCAN77"); await photo(fam+" - passeport");
  await poser({[f.h]:passage([imp("16","aaa")],{avulsion:"non"})}); await aller(f.pp); assert.equal(await c("imm_non"),true);
 });
}
/* ---- défauts trouvés à la relecture de ces corrections ---- */
for(const fam of ["omni","chir"]){ const f=F[fam];
 t(fam+" implant remplacé : l'étiquette scannée ne passe pas au remplaçant, ni sur le passeport", J26, async({p,aller,poser,T})=>{
  await poser({[f.imp]:[imp("16","aaa","4,3 × 10 / lot A1111")],"fiche-tailles-v1":{NobelActive:["4,3 × 10","5,0 × 13"]},[f.s]:{"155|DUMONT|Claire|2026-12-15":{imp_aaa:"LOT A1111",imp_aaa_n:"35"}}}); await aller(f.page);
  await p.evaluate(()=>{ [["nom","DUMONT"],["prenom","Claire"],["dossier","155"],["date","15/12/2026"]].forEach(([i,v])=>{ const e=document.getElementById(i); e.value=v; e.dispatchEvent(new Event("input",{bubbles:true})); }); });
  const l=p.locator("#implantList .implant-line").first(), taille=l.locator("select").nth(1);
  await taille.selectOption("5,0 × 13"); await l.locator('input[placeholder="réf / lot"]').fill("lot B2222"); assert.equal(await T("#impAvis").catch(()=>""),"");
  await aller(f.pp); assert.equal(plat(await p.locator('#doc [data-id$="_lot"][data-id^="i"]').first().innerText()),"B2222");
  await aller(f.tr); assert.match(plat(await p.locator("#doc .imp").first().innerText()),/B2222/); assert.match(await T("#doc"),/remplacé.*A1111.*35 N/);
 });
 t(fam+" favori : aucun lot, même sans le mot « lot »", J26, async({p,aller,poser,lire})=>{
  const x=s=>({sys:"NobelActive",spec:s,plat:"auto"}); await poser({[f.fav]:[x("4,3 × 10 / lot ABC 123"),x("4,3 × 10 / 13127884A"),x("4,3 × 10 / réf 34567 / lot Z9"),x("4,3 × 10 / 34567 / RP")]}); await aller(f.page);
  assert.deepEqual((await lire(f.fav)).map(q=>q.spec).slice(0,3),["4,3 × 10","4,3 × 10","4,3 × 10 / réf 34567"]);
 });
}
t("dates : étiquettes rangées par l'ancienne version sous une fausse date retrouvées", J26, async({p,aller,poser,T})=>{
  await poser({"adia-fiches-handoff-v1":passage([imp("16")],{date:"2026-12-15"}),"adia-tracabilite-v1":{"155|DUMONT|Claire|2015-12-26":{kit:"KIT FICTIF 7"}}}); await aller("tracabilite.html"); assert.match(await T("#doc"),/KIT FICTIF 7/);
});
t("laboratoire : corriger une couronne n'efface pas la couronne sur implant", J26, async({p,aller,poser})=>{
  const u="labo-omnipratique.html?source=plan", lig=n=>p.locator("#doc table tr",{has:p.locator(".ed",{hasText:n})}).first().locator('[data-id$="_teinte"]');
  await poser(labo({"16":"CCM","36":"imp CCM"})); await aller(u); const coche=p.locator('input[data-ligne]:not(:checked)'); if(await coche.count()) await coche.first().click(); await w(80);
  await lig("16").click(); await p.keyboard.type("B1"); await lig("36").click(); await p.keyboard.type("A3");
  await poser(labo({"26":"CCM","36":"imp CCM"})); await aller(u); await lig("26").click(); await p.keyboard.type("C2"); await p.reload(); await w(300);
  assert.equal(plat(await lig("36").innerText()),"A3"); assert.equal(plat(await lig("26").innerText()),"C2");
});
t("laboratoire : bon écrit à la main et ligne décochée avant la mise à jour", J26, async({p,aller,poser,T})=>{
  const u="labo-omnipratique.html?source=plan"; await poser({...labo({"16":"comp"}),"omni-labo-v1":{"155|DUMONT_CLAIRE||2026-12-15":{stout_t0_dent:"16",stout_t0_travail:"Couronne fictive",stout_t0_teinte:"A2"}}}); await aller(u);
  assert.match(await T("#doc"),/16 Couronne fictive A2/); assert.doesNotMatch(await T("#doc"),/avant la mise à jour/);
  await poser({...labo({"16":"CCM"}),"omni-labo-v1":{"155|DUMONT_CLAIRE||2026-12-15":{stout_t0_on:false}}}); await aller(u); assert.match(await T("#doc"),/décoché/); await p.click("#vieuxVu"); await p.reload(); await w(300); assert.doesNotMatch(await T("#doc"),/avant la mise à jour/);
});
t("laboratoire : le nouveau bon suit le plan quand il est daté, même jour que l'ancien", J26, async({p,aller,poser,T})=>{
  const u="labo-omnipratique.html?source=plan"; await poser({...labo({"16":"CCM"}),"omni-labo-v1":{"155|DUMONT_CLAIRE||2026-12-15":{remarques:"ANCIEN BON",_fini:1},"155|DUMONT_CLAIRE||":{remarques:"NOUVEAU BON"}}}); await aller(u);
  assert.match(await T("#doc"),/NOUVEAU BON/); assert.match(JSON.stringify(await p.evaluate(()=>localStorage.getItem("omni-labo-v1"))),/ANCIEN BON/);
});
for(const fam of ["omni","chir"]){ const d=D[fam];
 t(fam+" devis : un taux de 100 % ne passe pas au patient suivant ; un bouton en fait le taux habituel", J27, async({p,aller,poser})=>{
  await poser({[d.plan]:plan({"16":"comp"})}); await aller(d.page); await p.fill("#tauxAmo","100"); await p.press("#tauxAmo","Tab"); await p.reload(); await w(300); assert.equal(await p.inputValue("#tauxAmo"),"100");
  await poser({[d.plan]:plan({"16":"comp"},{nom:"PERRIN Hugo",dossier:"188"})}); await aller(d.page); assert.equal(await p.inputValue("#tauxAmo"),"50");
  await p.fill("#tauxAmo","90"); await p.press("#tauxAmo","Tab"); await p.click("#tauxTous"); assert.equal(await p.locator("#tauxTous").isVisible(),false);
  await poser({[d.plan]:plan({"16":"comp"},{nom:"ROUSSEAU Élise",dossier:"174"})}); await aller(d.page); assert.equal(await p.inputValue("#tauxAmo"),"90");
 });
}
t("dates : 2027-01-04 est le 4 janvier 2027 (documents et liaison)", J27, async({p,aller,poser})=>{
  await poser({"adia-fiches-handoff-v1":passage([imp("16","a")],{date:"2027-01-04"})}); await aller("tracabilite.html");
  assert.match(plat(await p.locator("#doc").innerText()),/4 JANVIER 2027/i);
  assert.deepEqual(await p.evaluate(()=>["2027-01-04","04/01/2027","4.1.27","31/02/2027","","12/2026"].map(x=>{const d=ADIA_FICHES.parseDateFr(x); return d?[d.getFullYear(),d.getMonth()+1,d.getDate()].join("-"):null;})),["2027-1-4","2027-1-4","2027-1-4",null,null,null]);
  await aller("liaison-prothese.html"); assert.match(plat(await p.locator("body").innerText()),/4 janvier 2027/i);
});
const labo=(teeth,plus)=>({omni_plan_current:{p:Object.assign({nom:"DUMONT Claire",dossier:"155",date:"2026-12-15"},plus||{}),teeth,sessions:[],actsList:["CCM","CCC","IC"]}});
t("laboratoire : la teinte suit l'acte, pas son rang", J26, async({p,aller,poser,photo})=>{
  await poser(labo({"16":"CCM","26":"CCC"})); await aller("labo-omnipratique.html?source=plan");
  const lig=n=>p.locator("#doc table tr",{has:p.locator(".ed",{hasText:n})}).first(), teinte=async n=>plat(await lig(n).locator('[data-id$="_teinte"]').innerText());
  await lig("26").locator('[data-id$="_teinte"]').click(); await p.keyboard.type("A3"); await photo("labo avant");
  await poser(labo({"15":"IC","16":"CCM","26":"CCC"})); await aller("labo-omnipratique.html?source=plan");
  assert.equal(await teinte("26"),"A3"); assert.equal(await teinte("16"),""); assert.equal(await teinte("15"),"");
  await poser(labo({"16":"CCM","36":"CCC"})); await aller("labo-omnipratique.html?source=plan"); assert.equal(await teinte("36"),"","autre dent : la teinte ne suit pas");
});
t("laboratoire : plan sans date, la saisie est encore là le lendemain ; nouveau bon possible", J26, async({p,aller,poser})=>{
  await poser(labo({"16":"CCM"},{date:""})); await aller("labo-omnipratique.html?source=plan");
  const te=p.locator('#doc [data-id$="_teinte"]').first(); await te.click(); await p.keyboard.type("B2");
  await p.clock.setFixedTime(new Date("2026-12-16T09:00:00")); await p.reload(); await w(300); assert.equal(plat(await te.innerText()),"B2");
  await p.click("#nouveauBon"); await w(100); assert.equal(plat(await te.innerText()),""); await p.reload(); await w(300); assert.equal(plat(await te.innerText()),"");
});
t("laboratoire : bon commencé hier avec l'ancienne version (plan sans date) retrouvé, corrections montrées", J26, async({p,aller,poser,T})=>{
  await poser({...labo({"16":"CCM"},{date:""}),"omni-labo-v1":{"155|DUMONT_CLAIRE||2026-12-14":{stout_t0_teinte:"C1",remarques:"Remarque fictive"}}}); await aller("labo-omnipratique.html?source=plan");
  assert.match(await T("#doc"),/Remarque fictive/); assert.match(await T("#doc"),/avant la mise à jour.*C1/);
});
for(const pg of ["plan-omnipratique.html","plan-de-traitement.html","fiche-omnipratique.html","fiche-intervention.html"])
 t("en-tête par un lien : rien ne change sans accord ("+pg+")", J26, async({p,aller,lire,dialogues,refuser,accepter,poser})=>{
  await poser({"adia-entete-v1":{cabinet:"Cabinet fictif",dentiste:"Dr Fictif"}}); refuser(); await aller(pg+"?dentiste=Dr%20Autre"); await w(500);
  assert.equal((await lire("adia-entete-v1")).dentiste,"Dr Fictif"); assert.ok(dialogues.some(x=>/en-tête/.test(x))); assert.doesNotMatch(p.url(),/dentiste=/);
  accepter(); await aller(pg+"?dentiste=Dr%20Autre"); await w(500); assert.equal((await lire("adia-entete-v1")).dentiste,"Dr Autre");
 });
t("réglages reçus : pas de mode cabinet, pas d'éléments du patient, pas de repère piégé ; les vrais passent", J26, async({p,aller,lire})=>{
  await aller("devis-omnipratique.html"); await p.evaluate(async()=>{ if(!window.ADIAReglages) await new Promise(r=>{ const s=document.createElement("script"); s.src="reglages.js"; s.onload=r; document.head.appendChild(s); }); });
  const n=await p.evaluate(()=>{ localStorage.removeItem("adia-mode-cabinet"); try{ return ADIAReglages.importer(JSON.stringify({format:"adia-fiches-reglages",version:1,cles:{"adia-mode-cabinet":"1","omni-fiche-customs-v1":"[]","adia-praticiens-v1":JSON.stringify({liste:[{id:'"><img src=x onerror=1>',nom:"X"}]}),"omni-devis-taux-v1":"60"}})); }catch(e){ return String(e); } });
  assert.equal(await p.evaluate(()=>[localStorage.getItem("adia-mode-cabinet"),localStorage.getItem("omni-fiche-customs-v1"),localStorage.getItem("adia-praticiens-v1")].join()),",,",String(n)); assert.equal(await p.evaluate(()=>localStorage.getItem("omni-devis-taux-v1")),"60");
});
t("téléphone : devis et bon de laboratoire se remplissent", J26, async({p,aller,poser,photo})=>{
  await poser({...labo({"16":"CCM"})}); await aller("devis-omnipratique.html"); await p.locator('#tPropose [data-id^="p_libre"][data-id$="_hono"]').first().click(); await p.keyboard.type("abc12"); await w(100); assert.match(await total(p),/à vérifier/); await photo("telephone - devis");
  await aller("labo-omnipratique.html?source=plan"); await p.locator('#doc [data-id$="_teinte"]').first().click(); await p.keyboard.type("A1"); await p.reload(); await w(300); assert.equal(plat(await p.locator('#doc [data-id$="_teinte"]').first().innerText()),"A1"); await photo("telephone - laboratoire");
}, {width:390,height:844});

const filtre=process.env.SEUL; const file=travaux.filter(a=>!filtre||a[0].includes(filtre));
await Promise.all([0,1,2,3].map(async()=>{ while(file.length) await essai(...file.shift()); }));
await nav.close(); srv.kill(); console.log("\n"+faits+" réussis, "+rates+" en échec"); process.exit(rates?1:0);
