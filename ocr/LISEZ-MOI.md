# Lecture d'image sur le poste (dossier `ocr/`)

Fichiers repris tels quels, sans modification, pour que la lecture d'une image d'agenda
se fasse entièrement dans le navigateur, sans rien demander à un autre site :

- `tesseract.min.js`, `worker.min.js` : Tesseract.js 7.0.0 (licence Apache 2.0)
- `tesseract-core-*-lstm.wasm.js` : tesseract.js-core 7.0.0 (licence Apache 2.0) — le navigateur n'en charge qu'un des trois, selon ses capacités
- `fra.traineddata.gz` : modèle du français, `@tesseract.js-data/fra` 4.0.0_best_int

`agenda-lecture.js` leur donne des adresses locales (`ocr/…`) : aucune adresse extérieure n'est utilisée.
