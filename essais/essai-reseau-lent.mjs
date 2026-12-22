/* Essai de la mise en mémoire (sw.js) selon la vitesse du réseau. Lancer : node essais/essai-reseau-lent.mjs */
import vm from "node:vm"; import fs from "node:fs"; import assert from "node:assert/strict";
const src=fs.readFileSync(new URL("../sw.js", import.meta.url),"utf8");
const rep=(status,qui)=>({ ok:status<400, status, qui, clone(){ return this; } });
function poste(){
  const h={}, copies=new Map(), net={ delai:50, status:200 };
  const c={ put:async(k,v)=>{ copies.set(k,v); }, delete:async k=>copies.delete(k) };
  const ctx={ self:{ location:{origin:"https://x"}, addEventListener:(t,f)=>h[t]=f }, URL, setTimeout, Promise, Date,
    caches:{ open:async()=>c, keys:async()=>["v"], match:async r=>copies.get(r.url) },
    fetch:()=>{ const {delai,status}=net; return delai==="coupe" ? Promise.reject(new Error("coupé")) : new Promise(r=>{ if(delai!=="muet") setTimeout(()=>r(rep(status,"ligne")),delai); }); } };
  vm.runInNewContext(src,ctx);
  return { copies, net, demander:async(f)=>{ let p=null; const t=performance.now(); h.fetch({ request:{method:"GET",url:"https://x/"+f}, respondWith:x=>p=x }); if(!p) return null; const r=await p; return { ms:Math.round(performance.now()-t), qui:r.qui, status:r.status }; } };
}
const garder=(p,...f)=>f.forEach(n=>p.copies.set("https://x/"+n, rep(200,"copie")));
const pause=ms=>new Promise(r=>setTimeout(r,ms)), ok=(t,r)=>console.log("OK  "+t+(r?" ("+r.ms+" ms)":""));
await Promise.all([
  (async()=>{ const p=poste(); garder(p,"a.html"); const r=await p.demander("a.html"); assert.equal(r.qui,"ligne"); assert(r.ms<200); ok("bon réseau : la version en ligne",r); })(),
  (async()=>{ const p=poste(); garder(p,"a.html","b.js"); p.net.delai=1500;
    let r=await p.demander("a.html"); assert.equal(r.qui,"copie"); assert(r.ms<900); ok("réseau lent : la copie en moins d'une seconde",r);
    r=await p.demander("b.js"); assert.equal(r.qui,"copie"); assert(r.ms<100); ok("puis ses fichiers sans attendre",r);
    await pause(1700); assert.equal(p.copies.get("https://x/a.html").qui,"ligne"); ok("la version en ligne remplace ensuite la copie"); })(),
  (async()=>{ const p=poste(); p.net.delai=1500; const r=await p.demander("a.html"); assert.equal(r.qui,"ligne"); ok("réseau lent, pas de copie : on attend la ligne",r); })(),
  (async()=>{ const p=poste(); garder(p,"a.html"); p.net.delai="muet"; const r=await p.demander("a.html"); assert.equal(r.qui,"copie"); assert(r.ms<900); ok("réseau muet : la copie",r); })(),
  (async()=>{ const p=poste(); garder(p,"a.html"); p.net.delai="coupe"; const r=await p.demander("a.html"); assert.equal(r.qui,"copie"); assert(r.ms<100); ok("sans internet : la copie aussitôt",r); })(),
  (async()=>{ const p=poste(); garder(p,"a.html"); p.net.status=503; const r=await p.demander("a.html"); assert.equal(r.qui,"copie"); ok("panne de l'hébergeur : la copie",r); })(),
  (async()=>{ const p=poste(); garder(p,"a.html"); p.net.status=401; const r=await p.demander("a.html"); assert.equal(r.status,401); await pause(20); assert(!p.copies.has("https://x/a.html")); ok("poste non activé : refusé, copie effacée",r); })(),
  (async()=>{ const p=poste(); garder(p,"a.html"); Object.assign(p.net,{status:401,delai:1200}); await p.demander("a.html"); await pause(700); assert(!p.copies.has("https://x/a.html")); const r=await p.demander("a.html"); assert.equal(r.status,401); ok("refus tardif : la copie est effacée, l'ouverture suivante est refusée",r); })(),
  (async()=>{ const p=poste(); assert.equal(await p.demander("sw.js"),null); ok("le numéro de version ne vient jamais d'une copie"); })()
]);
process.exit(0);
