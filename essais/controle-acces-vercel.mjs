// Essai du middleware avec une paire de clés d'essai et des jetons fabriqués comme le service.
import { generateKeyPairSync, sign } from 'node:crypto';
const { publicKey, privateKey } = generateKeyPairSync('ed25519');
const autre = generateKeyPairSync('ed25519');
process.env.ADIA_ACTIVATION_PUBLIC_KEYS = publicKey.export({ type: 'spki', format: 'pem' });
const mw = await import(process.argv[2]);
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
function jeton(claims, cle = privateKey, alg = 'EdDSA') {
  const t = b64({ alg }) + '.' + b64(claims);
  return t + '.' + sign(null, Buffer.from(t), cle).toString('base64url');
}
const base = { iss: 'https://licences.adia-academie.ai', aud: 'adia-activation', typ: 'activation', app: 'fiches', exp: 1 };
const cas = [
  ['jeton fiches valide (même expiré)', jeton(base), true],
  ['autre application', jeton({ ...base, app: 'clinic' }), false],
  ['autre émetteur', jeton({ ...base, iss: 'https://faux.example' }), false],
  ['signé par une autre clé', jeton(base, autre.privateKey), false],
  ['contenu modifié', (() => { const t = jeton({ ...base, app: 'clinic' }).split('.'); t[1] = b64(base); return t.join('.'); })(), false],
  ['alg none', b64({ alg: 'none' }) + '.' + b64(base) + '.', false],
  ['vide', '', false],
];
let ok = true;
for (const [nom, j, attendu] of cas) {
  const r = await mw.default(new Request('https://fiches.adia-academie.ai/fiche-intervention.html?x=1', { headers: { cookie: 'autre=1; adia_acces=' + j } }));
  const passe = r === undefined;
  const bon = passe === attendu;
  ok &&= bon;
  console.log(bon ? 'OK ' : 'ÉCHEC', nom, passe ? '→ servi' : '→ ' + r.status + ' ' + (await r.text()).match(/url=([^"]+)/)[1]);
}
const sans = await mw.default(new Request('https://fiches.adia-academie.ai/'));
console.log(sans.status === 401 ? 'OK ' : 'ÉCHEC', 'sans cookie, racine →', sans.status);
// matcher
const re = new RegExp('^' + mw.config.matcher[0].replace('/((?!', '/(?!').replace(').*)', ').*') + '$');
for (const [p, protege] of [['/acces.html', false], ['/acces.js', false], ['/manuel.html', false], ['/sw.js', false], ['/chirurgie.webmanifest', false], ['/icon-192.png', false], ['/', true], ['/fiche-intervention.html', true], ['/references.js', true], ['/fiches-commun.js', true], ['/chirurgie.html', true]]) {
  const m = re.test(p); const bon = m === protege; ok &&= bon; console.log(bon ? 'OK ' : 'ÉCHEC', 'chemin', p, m ? 'protégé' : 'libre');
}
process.exit(ok ? 0 : 1);
