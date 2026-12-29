# Mémoire du projet (29 décembre 2026)

## État

- Vidéo de boxe (sac, punching-ball, dans le vide) et de course : 3D, coups, conseils. Séance avec coach vocal, verdict vert/rouge, conseils sur les bras.
- App en ligne : https://tgrey89.github.io/BOXE/ (GitHub Pages, branche `main`). Ancienne version privée : https://claude.ai/artifact/AjqhsBxcTakQg5CzR33Sz1.

## Mesuré

- Coups retrouvés : sac 8/8, chambre 33/34, punching-ball de dos 179/181, de profil 110/112.
- En direct : 28/34 à 15 images/s, 21/34 à 10. Séries réussies vues vertes : 90 % à 15 images/s ; coup oublié vu vert à tort : 5 %.
- À basse cadence, les coups probables entrent dans le total, annoncé « environ » : 29,5 comptés pour 34 donnés à 6 images/s (9 avant), 35 à 10.
- Vidéo de 3 minutes : 7 s d'analyse au lieu de 64 (PC), mêmes résultats.
- Course : cadence exacte et vitesse à 1 % près sur coureurs simulés ; vitesse non vérifiée sur vidéo réelle.

## Vitesse en direct

- Un iPhone 16e a donné 6 images/s avant ces changements ; pas encore remesuré.
- Le réseau prend presque tout le temps, le JavaScript 5 ms : changer de langage n'apporterait rien.
- L'image arrivée pendant le calcul est prise tout de suite : 6,5 -> 9,6 images/s sur puce Intel UHD.
- Sans WebGPU : plusieurs cœurs, grâce à une page isolée (`site/sw.js` en ligne, en-têtes de `serveur.js` en local). WebKit sur PC : 196 -> 80 à 130 ms par lecture. Après deux démarrages ratés, l'app revient à un cœur.
- Essayé et écarté : réseau en 16 bits sur puce graphique (jusqu'à 44 px et 38 cm d'erreur ; un contrôle fait sur processeur ne le voit pas), moteur onnxruntime 1.31 (pas plus rapide que 1.22).
- Windows : Chrome prend la puce Intel même si une carte NVIDIA est là. Réglage Windows > Affichage > Graphiques > Chrome > Hautes performances : 93 -> 19 ms.

## Jamais testé

- Vitesse, voix et caméra sur un vrai iPhone ; séance au sac ; course en extérieur ou de profil.
- Le coach vérifie la main. Le type de coup n'est contrôlé que par la flexion du coude.

## Pistes

- Vidéo à 60 ou 120 images/s, correction à la main, historique et comparaison, export, premier résultat rapide, corrections de la 3D en direct, manches longues.
