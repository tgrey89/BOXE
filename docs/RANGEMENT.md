# Règles de rangement

`npm test` vérifie ces règles (`tests/test_rangement.js`) : un fichier mal placé fait échouer les tests.

| dossier | ce qui y va | publié |
|---|---|---|
| `site/` | l'app, et rien d'autre : tout ce qui s'y trouve est en ligne. À sa racine : les deux pages, `menu.css`, `sw.js` et `lecteur.js` (un navigateur lit leurs adresses depuis là) | oui |
| `site/pages/` | relier caméra, écran, son et horloge : `app.js` (analyse, séance), `arene.js` (combat), `menu.js` | oui |
| `site/camera/` | lire l'image, ne rien décider | oui |
| `site/rendu/` | le graphisme : dessiner ce qu'on lui donne, ne rien décider | oui |
| `site/lib/reglages/` | tous les nombres réglables, rien d'autre | oui |
| `site/lib/reseau/` | faire tourner les réseaux : points du corps, gestes, téléchargement | oui |
| `site/lib/lecture/` | ce que fait la personne, d'après les points du corps : coups, posture, 3D, foulées | oui |
| `site/lib/jeu/` | le combat : adversaire, coups, vie, arbitre, sparring | oui |
| `site/lib/coach/` | la séance : séries, corrections, phrases, voix | oui |
| `site/lib/commun/` | ce dont tout le monde se sert : vecteurs, rotations, page, carnet, sons, version | oui |
| `site/combat/` | gestes, bruits et poids de lecture des coups du mode combat, fabriqués par `outils/combat/` et `outils/apprentissage/gestes/` (sauf les bruits) | oui |
| `site/img/` | images de l'app, fabriquées par `outils/` ; photo des menus (CC0) et police Anton (licence à côté) | oui |
| `tests/` | `test_*` : cas simulés, lancés par `npm test` ; `mesure_*` : sur `donnees/` ; `essai_*` et `ecran.js` : dans un navigateur | oui |
| `outils/` | commandes lancées à la main ; `voix/` : phrases du coach ; `combat/` : gestes des boxeurs, niveaux, relecture d'un combat ; `briques.js` : trouver une brique par son nom | oui |
| `outils/apprentissage/` | un dossier par réseau appris : `gestes/` (lecture des coups : simuler, apprendre, examiner, vrais coups), `squelette/` (réseau léger des points du corps), `modeles/` (export des gros réseaux vers `site/model`) | oui |
| `analyse_python/` | la voie lente en Python et son serveur | oui |
| `docs/` | architecture, mémoire du projet, règles ; `biblio/` : sources sur la boxe et ce qu'on en tire | oui |
| `donnees/` | mouvements réels tirés de vidéos | **non** |
| `local/` | brouillons, archives, vidéos, essais | **non** |
| `captures/` | images produites par les essais, effaçables | **non** |

## À respecter

1. Rien de nouveau à la racine. S'il le faut vraiment, l'ajouter à la liste `TOP` de `tests/test_rangement.js`.
2. Rien de personnel dans git : le dépôt est public, et ce qui a été publié reste dans l'historique.
3. Un essai commence dans `local/`. S'il sert encore, il passe dans `outils/` ou `tests/`, propre et documenté ; sinon il est effacé.
4. Pas de copie d'un fichier (`_old`, `copie`, `v2`) : git garde les anciennes versions.
5. Noms sans espace ni accent. Pas de chemin propre à un PC : partir de `__dirname` ou `__file__`.
6. Un nouveau `tests/test_*.js` s'ajoute à la liste de `tests/tout.js`.
7. Tout fichier texte lu ou écrit en Python précise `encoding='utf-8'`.
8. Un changement d'un fichier de `site/model` ou `site/ort` impose de changer `V` dans `site/lib/reseau/model.js`, sinon les téléphones gardent l'ancien.
9. Une mise en ligne qui touche `site/` change le numéro et la date dans `site/lib/commun/version.js` : ils s'affichent en bas de l'accueil et dans le bilan. Contrôlé sur `main` seulement : une branche de travail garde l'ancien.
10. Un réglage s'écrit une fois, dans son fichier de réglages. Une fonction commune (`ARCHITECTURE.md`) se prend, elle ne se recopie pas.
11. Une instruction par ligne, 110 colonnes au plus, longs textes à part.
12. Un script de `site/` est chargé par une page, après ceux dont il a besoin.
13. Une brique de `site/lib/` va dans le dossier de son thème, une par fichier, sans accès à l'écran (`page.js` excepté). Un nouveau réseau : son calcul dans `lib/reseau/`, ses nombres dans `lib/reglages/`, son apprentissage dans `outils/apprentissage/<nom>/`. Un essai ou un outil charge une brique par son nom (`outils/briques.js`), jamais par son chemin.
