---
name: Fiches ADIA
description: Les fiches cliniques du cabinet dentaire, à la charte ADIA Suite « marine + accent »
colors:
  marine: "#123b63"
  marine-profond: "#0a2036"
  marine-doux: "#e7eef6"
  fond: "#f4f6f9"
  surface: "#ffffff"
  surface-alt: "#f8fafc"
  ligne: "#dbe2ea"
  separateur: "#e9edf2"
  contour-champ: "#8291a5"
  focus: "#1b4f82"
  texte: "#16212e"
  texte-2: "#3d4a5c"
  texte-discret: "#5b6779"
  desactive: "#b4bfcc"
  desactive-fond: "#e9edf2"
  succes: "#067a55"
  succes-fond: "#e7f8f1"
  danger: "#be123c"
  danger-fond: "#fde8ed"
  attention: "#f59e0b"
  attention-texte: "#8a5a00"
  attention-fond: "#fef3d9"
typography:
  headline:
    fontFamily: "Inter, system-ui, -apple-system, Segoe UI, Roboto, Arial, sans-serif"
    fontSize: "22px"
    fontWeight: 700
    lineHeight: "28px"
    letterSpacing: "-0.01em"
  title:
    fontFamily: "Inter, system-ui, -apple-system, Segoe UI, Roboto, Arial, sans-serif"
    fontSize: "18px"
    fontWeight: 700
    lineHeight: "24px"
  body:
    fontFamily: "Inter, system-ui, -apple-system, Segoe UI, Roboto, Arial, sans-serif"
    fontSize: "16px"
    fontWeight: 400
    lineHeight: "24px"
  body-small:
    fontFamily: "Inter, system-ui, -apple-system, Segoe UI, Roboto, Arial, sans-serif"
    fontSize: "14px"
    fontWeight: 400
    lineHeight: "20px"
  label:
    fontFamily: "Inter, system-ui, -apple-system, Segoe UI, Roboto, Arial, sans-serif"
    fontSize: "12px"
    fontWeight: 600
    lineHeight: "16px"
rounded:
  xs: "6px"
  sm: "10px"
  md: "14px"
  lg: "16px"
  pill: "999px"
spacing:
  xs: "4px"
  sm: "8px"
  md: "12px"
  lg: "16px"
  xl: "24px"
  xxl: "32px"
components:
  bouton-principal:
    backgroundColor: "{colors.marine}"
    textColor: "{colors.surface}"
    rounded: "{rounded.sm}"
    height: "48px"
    padding: "0 20px"
  bouton-principal-hover:
    backgroundColor: "{colors.marine-profond}"
  bouton-secondaire:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.texte}"
    rounded: "{rounded.sm}"
    height: "48px"
    padding: "0 20px"
  bouton-discret:
    backgroundColor: "{colors.marine-doux}"
    textColor: "{colors.marine}"
    rounded: "{rounded.sm}"
    height: "48px"
  bouton-danger:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.danger}"
    rounded: "{rounded.sm}"
  bouton-petit:
    height: "36px"
    padding: "0 14px"
  bouton-desactive:
    backgroundColor: "{colors.desactive-fond}"
    textColor: "{colors.desactive}"
  champ:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.texte}"
    rounded: "{rounded.sm}"
    height: "48px"
    padding: "8px 12px"
  carte:
    backgroundColor: "{colors.surface}"
    rounded: "{rounded.md}"
    padding: "16px 20px"
  en-tete:
    backgroundColor: "{colors.marine}"
    textColor: "{colors.surface}"
    padding: "12px 20px"
  ligne-patient-choisie:
    backgroundColor: "{colors.marine-doux}"
    rounded: "{rounded.sm}"
  etiquette-fait:
    backgroundColor: "{colors.succes-fond}"
    textColor: "{colors.succes}"
    rounded: "{rounded.pill}"
    padding: "4px 10px"
  etiquette-neutre:
    backgroundColor: "{colors.separateur}"
    textColor: "{colors.texte-2}"
    rounded: "{rounded.pill}"
    padding: "4px 10px"
  message-bref:
    backgroundColor: "{colors.texte}"
    textColor: "{colors.surface}"
    rounded: "{rounded.md}"
---

# Charte de design : Fiches ADIA

Ce fichier décrit l'apparence des fiches ADIA telle qu'elle existe dans le code, pour que tout nouvel écran reste dans la même famille. Les valeurs de l'en-tête ci-dessus font foi ; le texte explique comment s'en servir.

Sources : `adia-suite-tokens.css` (copie à l'identique de la charte commune ADIA Suite), le fichier Figma « ADIA Suite — Charte et composants » (pages Fondations et Composants), et l'écran de référence `tableau.html` (maquette « Patients du jour »).

## Overview

**Idée directrice : « Le plateau technique »**

Sur un plateau de soins, chaque instrument a sa place et on le trouve sans regarder. Les fiches ADIA suivent la même règle : le praticien les utilise au fauteuil, entre deux gestes, souvent sur un iPhone ou un poste partagé. L'écran doit se lire d'un coup d'œil, et le bouton à toucher est toujours au même endroit.

L'apparence est calme et claire : fond gris très pâle, cartes blanches, texte foncé, un seul marine. Le marine n'est pas une décoration : il désigne l'en-tête et l'action principale du moment, rien d'autre. Tout le reste est neutre, et les couleurs vives ne servent qu'à dire un état (fait, à relire, danger).

Ce que la charte refuse, d'après les décisions du 22/11/2026 : les boutons qu'il faut chercher en faisant défiler, plusieurs actions de même poids sur un écran, des mots différents pour la même chose, les dégradés de l'ancienne charte indigo, les emojis à la place d'icônes dans l'interface.

**Caractéristiques clés :**

- Une étape = une action principale, en marine, dans la barre fixe du bas.
- Aucun défilement pour atteindre un bouton.
- Mêmes mots et mêmes états partout.
- Une seule police : Inter, embarquée (l'appli s'affiche sans internet).
- Lisible sur iPhone : cibles de 44 points au moins, texte de 12 px au moins.

## Colors

**Le marine** (`marine`, `marine-profond`, `marine-doux`)
- `marine` : fond de l'en-tête et du bouton principal. Un seul bouton marine par écran.
- `marine-profond` : survol du bouton principal, menu déroulant de l'en-tête sur téléphone.
- `marine-doux` : élément choisi (ligne de patient, choix actif), bouton discret.

**Les neutres**
- `fond` pour la page, `surface` pour les cartes et les fenêtres, `surface-alt` pour le pied des fenêtres et le survol.
- `ligne` pour le contour des cartes, `separateur` pour les traits fins et les étiquettes neutres.
- `contour-champ` pour le contour des champs, des cases et des boutons secondaires. Il est plus foncé que la valeur de la charte commune (`#b4bfcc`) afin d'atteindre un contraste de 3 pour 1 sur blanc ; c'est une exception voulue, propre aux fiches.
- Texte : `texte` (titres, saisie), `texte-2` (texte courant secondaire), `texte-discret` (aides, légendes). Pas de texte plus clair que `texte-discret` sur fond blanc.

**Les états**
- Vert (`succes`, `succes-fond`) : fait, terminé, message rassurant sur la confidentialité.
- Ambre (`attention-texte` sur `attention-fond`) : seulement ce qui est à relire ou à vérifier. L'avancement normal (« 2 sur 8 ») n'est pas une alerte et reste neutre.
- Rouge (`danger`, `danger-fond`) : retirer, erreur de saisie.

**L'accent** : dans la Suite, chaque application a sa couleur d'accent (celle de son icône). Les fiches n'en déclarent pas : leur accent est le marine.

## Typography

Une seule famille, Inter (fichier `fonts/InterVariable.woff2`), avec la police du poste en secours.

Échelle utilisée, sans valeur intermédiaire :

- 22 px gras : nom du patient choisi (18 px sur téléphone).
- 18 px gras : titre de la page, titre d'une fenêtre, titre d'un état vide.
- 16 px : texte courant, boutons, champs. Les champs restent à 16 px pour que l'iPhone ne zoome pas.
- 14 px : texte secondaire, aides, boutons petits, menu.
- 12 px demi-gras : étiquettes, légendes, numéros d'étape. Rien en dessous de 12 px.

Graisses : 400 pour la lecture, 600 pour les boutons et libellés, 700 pour les titres. Chiffres alignés (`tabular-nums`) partout où il y a des heures, des dates ou des comptes. Pas de capitales forcées, pas de codes abrégés : on écrit « Omnipratique », pas « OMNI ».

Les documents imprimables (devis, consignes, fiches d'intervention) gardent leur propre police de mise en page ; seule leur barre de navigation suit cette charte.

## Layout

- **Structure d'une page** : en-tête marine en haut, contenu au milieu (c'est lui qui défile s'il le faut), barre d'actions fixe en bas. La page elle-même ne défile pas.
- **Ordinateur** : deux volets. La liste à gauche (320 à 400 px), le détail à droite (contenu limité à 760 px).
- **Téléphone (820 px et moins)** : un seul volet à la fois, avec un bouton « Liste » pour revenir. Le menu de l'en-tête se replie derrière un bouton.
- **Barre du bas** : elle porte l'action du moment. Sur la liste : « Ajouter » et « Image de l'agenda ». Sur un patient : « Ouvrir : » suivi de la prochaine étape.
- **Espacements** : multiples de 4 (4, 8, 12, 16, 24, 32). Les éléments liés sont serrés (4 à 8), les groupes séparés (16 à 24).
- **Fenêtres** : centrées sur ordinateur (560 px, ou 980 px pour l'agenda) ; sur téléphone elles montent du bas et prennent toute la largeur. Leurs boutons sont dans un pied fixe.
- Marges de sécurité de l'iPhone respectées en haut et en bas.

## Elevation & Depth

La profondeur est discrète et sert à situer, pas à décorer.

- **Cartes** : contour `ligne` et ombre légère `0 1px 2px rgba(22,33,46,.05), 0 4px 14px rgba(22,33,46,.06)`.
- **Fenêtres** : ombre portée plus marquée `0 2px 6px rgba(22,33,46,.08), 0 24px 60px rgba(10,32,54,.28)` sur un voile marine à 50 %.
- **Message bref** : fond `texte`, ombre moyenne.
- **Mouvement** : chaque mouvement dit quelque chose, aucun ne fait attendre. Arrivée d'une fenêtre (0,32 s) ; le patient choisi arrive du côté de la liste (0,22 s) ; de retour d'une fiche, l'étape qui vient d'être faite se coche sous les yeux (0,5 s) ; les patients tout juste ajoutés sont teintés en vert deux secondes ; un bouton s'enfonce légèrement quand on le touche. Pas de rebond, pas d'effet décoratif. Tout mouvement est supprimé si le poste demande des animations réduites.
- **Focus clavier** : contour de 3 px `focus`, décalé de 2 px ; blanc sur fond marine.

## Shapes

- Boutons, champs, lignes de liste : rayon 10 px.
- Cartes : 14 px. Fenêtres : 16 px.
- Étiquettes d'état et filtres de jour : forme de pilule.
- Petites puces : 6 px.
- Icônes : tracé simple, épaisseur 2, extrémités arrondies, dessinées en SVG. Une seule famille, jamais d'emoji dans l'interface.
- Avatar du patient : cercle de 44 px avec ses initiales.

## Components

**Boutons** (48 px de haut, 36 px en petit et 44 px sur téléphone)
- *Principal* : fond marine, texte blanc. Un seul par écran, dans la barre du bas ou le pied d'une fenêtre, toujours à droite.
- *Secondaire* : fond blanc, contour `contour-champ`. Annuler, revenir.
- *Discret* : fond `marine-doux`, texte marine. Actions courantes qui ne sont pas l'étape suivante.
- *Danger* : texte et contour rouges, jamais à côté du bouton principal.
- *Désactivé* : fond et texte gris ; le libellé dit pourquoi (« Rien à ajouter »).

**Champs** : libellé au-dessus en 14 px demi-gras, champ de 48 px, contour `contour-champ`. Le message d'erreur s'affiche près du champ concerné et le curseur y revient. Une lecture incertaine se signale par un fond `attention-fond` et une phrase sous la ligne qui dit quoi vérifier.

**Ligne de patient** : heure en marine à gauche, nom et prénom, motif en dessous, avancement à droite. La ligne choisie prend le fond `marine-doux` et un filet marine. Un nom long se raccourcit, le prénom reste entier.

**Parcours** : une carte, des étapes numérotées reliées par un trait. Étape faite : pastille verte cochée, sans étiquette en plus (une information se dit une seule fois). Prochaine étape : pastille marine. Étapes suivantes : pastille blanche.

**Étiquettes** : vert pour « Fait », neutre pour l'avancement et l'exercice, ambre seulement pour « à relire ».

**Fenêtres** : titre, contenu, pied avec les boutons. Elles servent à saisir ou à confirmer, pas à informer. Une confirmation n'est demandée que si quelque chose serait perdu.

**Message bref** : en bas de l'écran, il confirme une action (« 10 patients ajoutés ») ou propose de revenir en arrière (« Remettre », 30 secondes).

**États vides** : une phrase en gras qui dit l'état, une phrase qui dit quoi faire.

## Do's and Don'ts

**À faire**
- Mettre l'action principale dans la barre du bas, en marine, toujours au même endroit.
- Garder un seul bouton marine par écran.
- Employer les mêmes mots partout : « Patient », « Ouvrir », « Enregistrer », « Annuler » (renoncer), « Remettre » (revenir en arrière), « Retirer ».
- Écrire l'avancement d'une seule façon : « 2 sur 8 ».
- Vérifier chaque écran sur iPhone : cibles de 44 points, pas de débordement, pas de défilement pour trouver un bouton.
- Dire la vérité sur ce que l'appli sait : « il peut en manquer », « à vérifier ».
- Rappeler que tout reste sur le poste quand une image ou une donnée de patient est en jeu.

**À ne pas faire**
- Utiliser le marine pour décorer, ou l'ambre pour un état normal.
- Remettre un dégradé, l'ancien indigo, ou les anciens bleus `#173a63` et `#1a3e6f`.
- Mettre un emoji à la place d'une icône dans l'interface.
- Écrire un texte de moins de 12 px, ou un champ de moins de 16 px.
- Abréger en codes (« OMNI », « IMPLANTO »).
- Supprimer sans confirmation ce qui contient déjà un document.
- Modifier `adia-suite-tokens.css` ici : c'est une copie de la charte commune, toute évolution part de la source puis se recopie à l'identique.
- Toucher à la mise en page des deux plans de traitement empaquetés ; les ajustements passent par `fiches-nav.js`.

## Feuille commune des fiches

`fiches.css` porte l'apparence à l'écran de toutes les fiches (boutons, champs, volets, barre du bas, icônes `ic-…`). Elle est chargée après la feuille de chaque page. Une règle de présentation commune s'écrit là, jamais page par page, et reste dans `@media screen` : l'impression, le Word et le PDF gardent leur propre mise en page. Pas d'emoji dans un libellé : ajouter une icône `ic-…` de la même famille.
