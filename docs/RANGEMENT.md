# Règles de rangement

`npm test` vérifie ces règles (`tests/test_rangement.js`) : un fichier mal placé fait échouer les tests.

| dossier | ce qui y va | publié |
|---|---|---|
| `site/` | l'app, et rien d'autre : tout ce qui s'y trouve est en ligne | oui |
| `site/lib/` | une brique par fichier, sans accès à l'écran (`page.js` excepté) ; les réglages dans `reglages.js` et `reglages_coach.js` | oui |
| `site/combat/` | gestes, bruits et poids de lecture des coups du mode combat, fabriqués par `outils/combat/` (sauf les bruits) | oui |
| `site/img/` | images de l'app, fabriquées par `outils/` ; photo des menus (CC0) et police Anton (licence à côté) | oui |
| `tests/` | `test_*` : cas simulés, lancés par `npm test` ; `mesure_*` : sur `donnees/` ; `essai_*` et `ecran.js` : dans un navigateur | oui |
| `outils/` | commandes lancées à la main ; `voix/` : phrases du coach ; `reseaux/` et `leger/` : fabrication de `site/model` | oui |
| `analyse_python/` | la voie lente en Python et son serveur | oui |
| `docs/` | architecture, mémoire du projet, règles | oui |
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
8. Un changement d'un fichier de `site/model` ou `site/ort` impose de changer `V` dans `site/lib/model.js`, sinon les téléphones gardent l'ancien.
9. Une mise en ligne qui touche `site/` change le numéro et la date dans `site/lib/version.js` : ils s'affichent en bas de l'accueil et dans le bilan. Contrôlé sur `main` seulement : une branche de travail garde l'ancien.
10. Un réglage s'écrit une fois, dans son fichier de réglages. Une fonction commune (`ARCHITECTURE.md`) se prend, elle ne se recopie pas.
11. Une instruction par ligne, 110 colonnes au plus, longs textes à part.
12. Un script de `site/` est chargé par une page, après ceux dont il a besoin.
