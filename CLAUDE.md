# Consignes du projet Boxe 3D

- App dans `site/`, JavaScript sans compilation ni dépendance npm. Doit marcher sur iPhone (Safari), écran 390 px.
- Briques séparées dans `site/lib/`, rangées par thème (`reglages`, `reseau`, `lecture`, `jeu`, `coach`, `commun`) ; graphisme dans `site/rendu/`, apprentissages dans `outils/apprentissage/`. `eye.js` regarde, `session.js` décide (ni caméra, ni écran, ni horloge), `voice.js` parle, `solve.js` reconstruit, `boxing.js` et `run.js` analysent. Ne pas mélanger.
- Rien de codé en dur pour une vidéo. Tout seuil se règle sur cas simulés et sur `donnees/`.
- Avant de rendre : `node --check` sur les fichiers touchés, `npm test`, et `npm run mesures` si `eye.js`, `boxing.js` ou `session.js` change.
- Coach : « je n'ai pas vu », jamais « tu n'as pas frappé ». Pas de jugement sur une main invisible. Une correction à la fois.
- Textes de l'app en français, courts. Dire ce qui n'est pas vérifié.
- Pièges connus : fin de `analyse_python/SKILL.md`. État et décisions : `docs/MEMOIRE.md`.
- Rangement : suivre `docs/RANGEMENT.md`, contrôlé par `npm test`. Rien de nouveau à la racine ; un essai va dans `local/` ; rien de personnel dans git, le dépôt est public.
- Tout push sur `main` met le site en ligne : `npm test` et `npm run mesures` d'abord.
- Où changer quoi, réglages, ajouter une fonction : `docs/ARCHITECTURE.md`.
