# Boxe 3D

Application qui tourne entièrement dans le navigateur : reconstruction 3D d'une vidéo de boxe ou de course, analyse, séance avec coach vocal. Aucune vidéo ne quitte l'appareil.

## Démarrer

1. Installer Node.js (version LTS, nodejs.org).
2. Double-cliquer sur `demarrer.bat`, ou dans VS Code : ouvrir le dossier, puis F5.
3. L'app s'ouvre sur http://localhost:8080. Rien d'autre à installer pour l'utiliser.

La webcam marche sur `localhost`. Depuis l'iPhone, l'adresse du PC ne suffit pas : Safari exige une adresse https pour la caméra. Utiliser la version en ligne.

## En ligne

https://tgrey89.github.io/BOXE/ : GitHub Pages publie la branche `main` à chaque push. L'adresse est en https, comme l'exige la caméra de l'iPhone.

`donnees/` et `local/` ne sont pas dans le dépôt public ; `npm run mesures` a besoin de `donnees/`.

## Commandes (terminal VS Code)

| commande | effet |
|---|---|
| `npm install` | une fois, pour les essais et l'analyse en ligne de commande (inutile pour l'app et `npm test`) |
| `npx playwright install chromium` | une fois, pour `npm run essai` |
| `npm start` | lance l'app |
| `npm test` | tests sur cas simulés, sur le serveur et sur le rangement du dossier |
| `npm run mesures` | coups vus, verdicts vert/rouge et total compté, sur `donnees/shadow.json` |
| `npm run essai` | pannes de caméra simulées, puis une séance complète, un combat, un sparring et des leçons joués dans un navigateur, captures dans `captures/` |
| `node outils/combat/relire.js boxe_combat_….txt` | relit un combat enregistré : coups vus, effets, endurance, trous de lecture |
| `node serveur.js`, puis http://localhost:8080/outils/apprentissage/gestes/labo.html | labo des coups : ce que le réseau comprend d'un boxeur simulé, examen, points faibles |
| `npm run analyse -- video.mov 0 5 sortie.json 1.76 male` | analyse une vidéo (ffmpeg requis) : départ, durée, sortie, taille, corps |

Modifier un réglage, ajouter un style, une phrase, un mode : `docs/ARCHITECTURE.md`.

## Dossiers

| dossier | contenu |
|---|---|
| `site/` | l'app complète : c'est ce dossier qu'il faut mettre en ligne |
| `site/lib/` | les briques de calcul, par thème : `reglages`, `reseau`, `lecture`, `jeu`, `coach`, `commun` |
| `site/rendu/`, `site/camera/`, `site/pages/` | le graphisme, la lecture de l'image, et ce qui relie le tout |
| `site/model/`, `site/ort/` | réseaux de neurones (découpés en morceaux) et leur moteur |
| `site/voice/` | les phrases enregistrées du coach (392, à deux vitesses) |
| `site/combat.html`, `site/pages/arene.js`, `site/combat/` | le mode combat et le sparring : page, écran, gestes des boxeurs et bruits |
| `tests/` | `test_*` : cas simulés à réponse connue ; `mesure_*` : sur données réelles ; `essai_seance.js`, `ecran.js` : dans un navigateur |
| `donnees/` | lectures du réseau sur deux vidéos (positions des articulations, pas d'image) |
| `outils/` | analyse en ligne de commande ; `voix/` : enregistrer de nouvelles phrases du coach (Python) ; `combat/` : refaire les gestes des boxeurs, réapprendre la lecture des coups, régler les niveaux ; `reseaux/` : refaire les réseaux de `site/model` (Linux ou WSL, rarement utile) |
| `analyse_python/` | la voie lente et plus fine : scripts Python, vidéo coach (`SKILL.md` la décrit) |
| `docs/` | où changer quoi (`ARCHITECTURE.md`), mémoire du projet, règles de rangement (`RANGEMENT.md`) |
| `local/` | brouillons et archives, dont le skill `boxe-3d.skill` ; jamais publié |

## Ajouter une phrase au coach

1. L'écrire dans `site/lib/coach/session.js` (ou `tournage.js`), atteignable depuis `phrases()` ; `npm test` signale un oubli.
2. `node outils/voix/phrases.js`
3. Dans `outils/voix/`, avec une carte graphique de 8 Go : `pip install torch qwen-tts sherpa-onnx soundfile numpy` (torch pour CUDA), et décompresser `sherpa-onnx-whisper-small` dans `outils/voix/w/` (version `asr-models` de github.com/k2-fsa/sherpa-onnx).
4. `python dire.py 3` (trois prises), `python choisir.py 0 1` (les note au calme et dans le bruit), `python pack.py` (garde la meilleure ; il faut `ffmpeg`). Seules les phrases nouvelles sont enregistrées.

Sans cela, l'app marche quand même : la voix du téléphone dit la phrase manquante.

## Licences à respecter

- Réseau de pose NLF : poids réservés à la recherche **non commerciale**.
- Réseau de points du direct BlazePose (MediaPipe, Google) : Apache 2.0. Converti en onnx, sorties inutiles retirées.
- Corps des boxeurs du combat : Anny (Naver, code Apache 2.0), données MakeHuman (CC0).
- Mouvements ayant servi à apprendre la profondeur du direct : mocap.cs.cmu.edu, Carnegie Mellon, base créée avec le financement NSF EIA-0196217, usage libre.
- Détecteur YOLOE (Ultralytics) : AGPL-3.0.
- Voix de l'entraîneur : voix de synthèse créée avec Qwen3-TTS (Alibaba), Apache 2.0 ; aucune personne réelle imitée.
