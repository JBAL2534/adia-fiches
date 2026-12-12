/* ADIA Fiches — contrôle d'accès chez l'hébergeur (Vercel, Routing Middleware).

   Avant d'envoyer une fiche, Vercel vérifie le cookie « adia_acces » : il doit
   contenir un jeton d'activation signé par le service de licences ADIA
   (licences.adia-academie.ai) pour l'application « fiches ». Sans lui, seules la
   page d'accès, les manuels et les icônes sont servis.

   L'échéance du jeton n'est volontairement PAS contrôlée ici : un poste resté
   longtemps sans internet, ou dont la licence a expiré, passe en lecture seule
   (acces.js) mais garde l'accès à ses données. Ce contrôle écarte donc ceux qui
   n'ont jamais eu de licence ; la lecture seule fait le reste.

   Aucune donnée de patient ne passe ici : seul le cookie d'accès est lu. */

export const config = {
  runtime: "nodejs",
  // Tout, sauf ce qu'il faut pour s'activer et se documenter.
  matcher: ["/((?!acces\\.html|acces\\.js|reglages\\.js|praticiens\\.js|manuel\\.html|manuel-chirurgie\\.html|sw\\.js|fonts/InterVariable\\.woff2|icon-192\\.png|icon-512\\.png|logo-cds\\.png|favicon\\.ico|[a-z-]+\\.webmanifest).*)"],
};

const EMETTEUR = "https://licences.adia-academie.ai";
const PUBLIC = "adia-activation";
const APP = "fiches";

/* Clé publique de vérification des activations (Ed25519, SPKI PEM), servie par
   https://licences.adia-academie.ai/v1/licenses/activation-public-key.
   Publique par nature : elle ne permet de fabriquer aucun jeton. Plusieurs clés
   peuvent coexister (changement de clé). La variable d'environnement
   ADIA_ACTIVATION_PUBLIC_KEYS (clés PEM séparées par « ; ») la remplace si
   elle est définie. */
const CLES_PEM = [
  // Clé de production, relevée le 11/12/2026 sur /v1/licenses/activation-public-key.
  "-----BEGIN PUBLIC KEY-----\nMCowBQYDK2VwAyEAMbcA2hWViQxo4tKPwcFx32aBcibTEDib2dJSvlayj5s=\n-----END PUBLIC KEY-----\n",
];

let clesImportees = null;

function clesPem() {
  const env = typeof process !== "undefined" && process.env ? process.env.ADIA_ACTIVATION_PUBLIC_KEYS : undefined;
  if (env) return env.split(";").map((k) => k.trim()).filter(Boolean);
  return CLES_PEM;
}

function base64urlEnOctets(texte) {
  return Uint8Array.from(Buffer.from(texte, "base64url"));
}

async function cles() {
  if (clesImportees) return clesImportees;
  clesImportees = await Promise.all(
    clesPem().map((pem) => {
      const der = Buffer.from(pem.replace(/-----[^-]+-----/g, "").replace(/\s+/g, ""), "base64");
      return crypto.subtle.importKey("spki", der, { name: "Ed25519" }, false, ["verify"]);
    }),
  );
  return clesImportees;
}

export async function jetonValide(jeton) {
  if (!jeton || jeton.length > 4096) return false;
  const morceaux = jeton.split(".");
  if (morceaux.length !== 3) return false;
  let entete, contenu;
  try {
    entete = JSON.parse(Buffer.from(morceaux[0], "base64url").toString("utf8"));
    contenu = JSON.parse(Buffer.from(morceaux[1], "base64url").toString("utf8"));
  } catch {
    return false;
  }
  if (entete.alg !== "EdDSA") return false;
  const aud = Array.isArray(contenu.aud) ? contenu.aud : [contenu.aud];
  if (contenu.iss !== EMETTEUR || !aud.includes(PUBLIC) || contenu.typ !== "activation" || contenu.app !== APP) return false;
  const signe = new TextEncoder().encode(morceaux[0] + "." + morceaux[1]);
  const signature = base64urlEnOctets(morceaux[2]);
  for (const cle of await cles()) {
    if (await crypto.subtle.verify({ name: "Ed25519" }, cle, signature, signe)) return true;
  }
  return false;
}

function cookie(requete, nom) {
  const tout = requete.headers.get("cookie") || "";
  for (const morceau of tout.split(";")) {
    const i = morceau.indexOf("=");
    if (i > 0 && morceau.slice(0, i).trim() === nom) return morceau.slice(i + 1).trim();
  }
  return null;
}

export default async function middleware(requete) {
  if (clesPem().length === 0) {
    // Clé non renseignée : on ne bloque personne plutôt que tout le monde.
    console.error("ADIA Fiches : aucune clé publique de licence configurée, contrôle d'accès inactif.");
    return undefined;
  }
  if (await jetonValide(cookie(requete, "adia_acces"))) return undefined; // on laisse passer

  const url = new URL(requete.url);
  const page = url.pathname.split("/").pop() || "index.html";
  const retour = /\.html$/.test(page) ? page + url.search : "index.html";
  const cible = "acces.html?retour=" + encodeURIComponent(retour);
  const html = '<!doctype html><meta charset="utf-8"><meta http-equiv="refresh" content="0;url=' + cible.replace(/"/g, "&quot;") + '">'
    + '<title>ADIA Fiches — accès réservé</title><p>Accès réservé aux praticiens titulaires d\'une licence ADIA. <a href="' + cible.replace(/"/g, "&quot;") + '">Activer ce poste</a></p>';
  return new Response(html, {
    status: 401,
    headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" },
  });
}
