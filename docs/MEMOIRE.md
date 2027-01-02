# Mémoire du projet (30 décembre 2026)

Les noms en majuscules (`LUNGE`, `LEVELS`, `STRICT`...) sont des réglages : `site/lib/reglages/reglages.js` (combat, où `LEVELS` s'appelle `niveaux`) et `reglages_coach.js` (séance). Carte du code : `ARCHITECTURE.md`.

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

- Un iPhone 16e a donné 6 puis 4 images/s avec le réseau lourd (NLF). Pas encore mesuré avec le réseau léger.
- **La séance utilise un réseau léger** (`site/lib/reseau/leger.js`) : BlazePose « full » place les points, un petit réseau appris ici donne la profondeur. Une lecture : 36 ms sur un cœur au lieu de 195 (PC), 30 ms dans WebKit. Chrome sur PC : 30 images/s. 7 Mo à télécharger au lieu de 42. Les vidéos gardent NLF.
- Le réseau prend presque tout le temps, le JavaScript 5 ms : changer de langage n'apporterait rien.
- L'image arrivée pendant le calcul est prise tout de suite : 6,5 -> 9,6 images/s sur puce Intel UHD.
- Sans WebGPU : plusieurs cœurs, grâce à une page isolée (`site/sw.js` en ligne, en-têtes de `serveur.js` en local). WebKit sur PC : 196 -> 80 à 130 ms par lecture. Après deux démarrages ratés, l'app revient à un cœur.
- Essayé et écarté : réseau en 16 bits sur puce graphique (jusqu'à 44 px et 38 cm d'erreur ; un contrôle fait sur processeur ne le voit pas), moteur onnxruntime 1.31 (pas plus rapide que 1.22).
- Windows : Chrome prend la puce Intel même si une carte NVIDIA est là. Réglage Windows > Affichage > Graphiques > Chrome > Hautes performances : 93 -> 19 ms.

## Réseau léger : ce qu'on a appris

- La profondeur donnée par BlazePose est inutilisable pour un poing (corrélation 0,3) ; ses points à l'image sont bons, à 2-5 cm de NLF sur de vraies personnes.
- Apprise sur le seul boxeur simulé, la profondeur s'effondre sur de vrais boxeurs (10 coups sûrs sur 106). Il faut les mouvements réels de Carnegie Mellon : `outils/apprentissage/squelette/gen.js` mélange les deux. Boxeurs gardés pour l'examen : 14_03, 17_10, 80_10.
- Un réseau plus grand n'apporte rien. Remettre les points d'aplomb avec l'inclinaison du téléphone améliore l'écartement des pieds (erreur 0,37 -> 0,24 largeur d'épaules).
- Vidéo rejouée par le mannequin, à 15 images/s : 26,5 coups sûrs sur 34, 0 inventé. Peau foncée ou claire, noir et blanc, faible lumière : 26,5 à 27,5. Vrais boxeurs (capteurs, bruit simulé) : 102 sur 156, 17 en trop.
- Base triplée (24 lots, 70 h, avec esquives) : pas de gain prouvé. Quatre apprentissages donnent 117, 103, 107 et 99 coups sur 156, avec 14, 16, 20 et 13 en trop, contre 102 et 17 en ligne : le hasard d'un apprentissage à l'autre vaut une dizaine de coups. En faire au moins deux avant de conclure. Réseau non remplacé.
- Jambes tendues (2,5° vrai) lues à 30-40° par tous les réseaux : « Plie les genoux » ne sort presque jamais. Des jambes tendues dans la simulation (`stand`) n'y changent presque rien.
- Gros gants noirs : BlazePose y place mal le poignet, plus de coups inventés.
- Refaire : `gen.js` (graines 1 à 8, 700 séquences, fichiers .bvh), `apprendre.py dossier 8 16000 480`, `reseau.py full.onnx profondeur.bin site`, tailles dans `model.js`.

## Coach

- Coups par minute annoncés, simulé : 30 / 55 / 68 aux niveaux 1 / 2 / 3. Niveaux 2 et 3 : voix 1,25 fois plus rapide (`coach_vite`), corrections de quelques mots.
- Vérifiés : bras des directs, crochets (coude) et uppercuts (montée), écartement des pieds, poids au repos et transfert sur la main arrière. Les seuils des crochets et uppercuts viennent de coups simulés.
- Les reproches de bras se taisent sous 12 images/s.
- Le coach attaque (option « Le coach attaque ») : esquive latérale ou rotative demandée, le mannequin fait le geste à la place du boxeur (images de `outils/esquive.js`), le passage du coup est en rouge (un gant qui arrivait a été jugé incompréhensible), 35 % des annonces. Lu sur la tête à l'image, sans profondeur : 12 cm de côté, 10 cm vers le bas pour la rotative.
- Un boxeur déplace la tête de 15 à 30 cm en frappant : un déplacement accompagné d'un coup (-0,3 à +0,15 s) est écarté. Vert par hasard dans une fenêtre d'une seconde, sur vrais mouvements : 18 à 30 % en latérale, 0 à 17 % en rotative (53 % sans cette règle sur la vidéo de shadow). Simulé : 98 à 100 % des esquives de 20 cm vues à 10 et 15 images/s.

## Réglages du coach

- « Le coach surveille » : tout, programme, garde classique, appuis, coups (`FOCUS` dans `session.js`). Exigence souple, normale, stricte (`STRICT`). Programme : l'objectif d'un round est la famille du défaut le plus dit au round d'avant ; le premier reprend la dernière séance.
- Coudes : lus à l'image (`lean`, inclinaison de l'avant-bras, et `out`), pas en 3D : le réseau de profondeur écrase l'écart. L'ancien seuil de 26 cm, longueur du bras, ne pouvait jamais être dépassé. Simulé : coude serré 0 à 20°, décollé 55 à 75°. Garde filmée d'un vrai boxeur : 19 à 34°. Aucun vrai coude décollé filmé exprès.
- Épaules : rappel toutes les 28 s, jamais un jugement. Se mettre en garde, menton rentré, rapproche déjà les oreilles des épaules de 22 à 18 cm, comme des épaules crispées.
- Menton : conseillé, pas mesuré.
- Débutant : voix à 0,88, coups expliqués avant le premier round (jusqu'à 5 séances faites), coups seuls pendant les 40 premiers % du round 1, plus de temps.
- Consignes tournées vers l'extérieur (« Frappe à travers la cible ») : +4 % de vitesse et +5 % de force contre des consignes sur le corps (Halperin 2017, boxeurs entraînés). Parler moins souvent aide peut-être, sans preuve solide.

## Voix

- Qwen3-TTS, voix inventée (`outils/voix/reference.wav`), jusqu'à quatre prises, la mieux comprise par Whisper est gardée. Phrases bien comprises : 308 sur 341 au calme, 278 avec un bruit de salle (3 dB). L'ancienne voix (Piper, « Pierre ») : 8 sur 19 et 5 sur 19. C'est une machine qui écoute : à confirmer à l'oreille, en salle.
- La plus faible : « Gauche haute ! ». Paquets de 4 phrases : au-delà, la carte de 8 Go sature et tout ralentit.

## Filmer pour le réseau

- `site/lib/coach/tournage.js` : « Filmer mes gestes », gestes dictés un par bip, vidéo et liste des instants (`.txt`) partagées à la main. Rien n'est envoyé : le dépôt est public. Les fichiers vont dans `local/`.

## Premier film de gestes dictés (29/12/2026, un boxeur, de face, à environ 3 m)

- 28 coups cherchés à 8 images/s : coups sûrs 7 -> 20, à 10 images/s 11 -> 20, à 30 images/s 16 -> 19. Presque tous les autres sont « probables ». 1 à 2 coups en trop, aucun pendant les esquives. Cause : seuil de vitesse réglé sur un boxeur entraîné (4 -> 2,4 longueurs de bras par seconde).
- Uppercuts réels : le poing part 32 à 45 cm sous l'épaule, comme une main qui pend (`HANG`). Baisser `HANG`, avec ou sans condition de remontée, fait échouer le cas simulé « hang » : laissé, ces coups restent « probables ».
- Vidéo de shadow, 8 images/s : 20 -> 27 coups sur 34, aucun en trop.
- Type du coup juste : 13 sur 19 à 30 images/s, 14 sur 20 à 8. Uppercut du gauche souvent lu comme un direct. À améliorer, sans bloquer l'annonce.
- Esquives : la tête descend aussi de 14 à 20 cm en latérale. Une rotative part souvent de l'autre côté : le bon côté est celui du passage quand la tête est basse (`under`). 15 faites, 15 reconnues à 10 et 15 images/s.
- Seuils réglés sur ce même film : à confirmer sur un autre. Le film et ses points restent dans `local/`.

## Mode combat (en ligne depuis la version 1.8, validé par l’utilisateur le 30/12/2026)

- Deux mannequins, gestes de vraies captures (CMU), contacts entre gants, bras, têtes et bustes. Le premier peut suivre une personne devant la caméra : essayé avec un film joué comme caméra, jamais sur iPhone.
- `lecteur.js` lit l'image dans un fil à part (dans la page si le téléphone le refuse), `lib/lecture/joueur.js` traduit en gestes, `lib/jeu/combat.js` fait le combat, `lib/jeu/arbitre.js` décide quand il commence, attend et finit, `ring.js` dessine, `arene.js` relie le tout.
- Endurance (`lib/jeu/souffle.js`), pour les deux boxeurs : frapper et être touché la vident ; elle réduit la force des coups et augmente la vie perdue ; au-delà de trois coups en deux secondes, chaque coup coûte plus ; à zéro la vue vacille jusqu'à 25 % et les coups ne font presque plus rien, et s'il insiste tout devient noir (demande de l'utilisateur). Réglage choisi, à ajuster après essai.
- Enregistrement (case à cocher) : vidéo et `.txt` des gestes lus, remis au boxeur à la fin, jamais envoyés. À ranger dans `local/`, puis `node outils/combat/relire.js`.
- Pieds un peu hors de l'image : accepté (petite pièce), mais l'écart des pieds n'est alors pas jugé.
- Coups lus par un petit réseau (`lib/reseau/gestes.js`, poids `site/combat/coups.json`), appris sur 1 800 boxeurs simulés, gestes serrés compris. Boxeurs jamais vus : 98 % vus et 95 % du bon type (ancienne règle : 79 % et 69 %, uppercut serré 26 % vus). Film de l'utilisateur : 26 à 28 bons types sur 28, mais il a guidé le réglage de la simulation. `shadow.json` : 33 à 38 coups pour 34 donnés, types inconnus.
- Premier combat réel enregistré (iPhone, 2.0, niveau Normal, 90 s ; 33 coups relevés à l'œil) : 19 lectures/s, 14 bons types sur 29 et environ 28 coups inventés, qui vidaient l'endurance. Causes : il vise l'adversaire à l'écran, donc frappe à 40° du téléphone ; poings joints devant le visage, le poignet lu saute de 50 cm avec un doute triplé ; pieds hors de l'image.
- Version 2.1 : `Light.Steady` garde la dernière place sûre d'un poing douteux qui saute (mode combat seulement) ; boxeurs simulés de biais et mains cachées ; un bras qui finit tendu (plus de 0,90) n'est pas un crochet. Même combat relu : 32 vus sur 33, 25 bons types sur 29, 8 inventés. Il a servi au réglage : à confirmer sur un autre.
- Coûts connus : crochets à bras presque tendu pris pour des directs (60 % justes en simulation) ; un uppercut droit poings joints toujours manqué.
- Version 2.2, orientation : `Axe` (`lib/lecture/joueur.js`) apprend vers où il frappe avec ses directs bras tendu (deux qui concordent, ou trois), et la 3D est tournée dans cet axe avant le réseau et le mannequin. Écart médian 3° sur huit boxeurs simulés de biais. Combat réel relu : axe trouvé à -38°, 25 bons types sur 29 à 18 lectures/s et 24 à 9/s, 7 et 5 coups inventés. Conseil « Tourne-toi vers le téléphone » au-delà de 60°.
- Premier étalonnage et deuxième combat réels (30/12, version 2.2, niveau Normal, iPhone à 14-20 lectures/s, pieds hors image) : examen sans réglage préalable, 70 coups relevés à l'œil, 67 vus, 63 bons types, 10 inventés. L'adversaire finit à 6 de vie contre 25.
- Version 2.3 : coup trop lent (moins de 1,4 bras/s, plus tolérant si les lectures sont espacées) ou retour du même bras avant 0,42 s annulé avant l'impact ; bras tendu = direct seulement s'il pointe devant (40°) ; crochet bien armé et uppercut parti de la hanche ajoutés aux boxeurs simulés. Relus : étalonnage 28/28 vus et 27 bons types (avant 23 et 19), combat 69/70 et 61 (avant 67 et 63), inventés 2 (avant 10) ; premier combat 33/33, 26/30, inventé 1. Ces trois films servent maintenant au réglage.
- Au corps : c'est la hauteur du poing à la frappe qui décide (`DEEP`), et non plus la tête baissée ; valable aussi pour l'uppercut. Combat relu : les 5 coups bas vont au corps, aucun autre.
- Esquive : l'écart latéral est corrigé du biais (divisé par le cosinus de l'axe), il faut 10 cm ; flèche en Facile et Normal vers l'extérieur du bras, vers le bas pour un crochet ; le côté est annoncé.
- Version 2.7 : la voix du coach place le boxeur (`Annonce`, `lib/jeu/arbitre.js`) : se mettre face au téléphone, frapper vers lui (au décompte), reculer si les pieds manquent, revenir s'il est perdu. Une phrase nouvelle, comprise 4 fois sur 4 avec bruit. L'étalonnage reste facultatif : l'axe s'apprend aussi avec deux ou trois directs du combat.
- Version 2.9, départ : décompte seulement de face (moins de 58°) et les deux poings en garde (`Arbitre.guard`), réglé sur cinq départs filmés ; il s'arrête si la garde tombe 0,5 s.
- Version 2.9, coach pendant le combat (`lib/jeu/commentaire.js`) : une félicitation suit le coup vu ou n'est pas dite, un conseil à la fois, 9 s entre deux conseils, 28 s avant de redire le même. Les conseils écrits d'`arene.js` y sont passés.
- Version 2.9, public : vrais bruits CC0 de freesound (438404 et 486214 craigsmith, 488472 IENBA, 629884 kyles), baissés quand le coach parle. Fichiers `foule`, `hourra`, `oh`, `ovation` de `site/combat/`.
- Version 2.9, K.-O. : chute calculée, dos à plat (contrôlé sur la peau, à 1 cm près), puis trois vues au ralenti (`lib/jeu/ralenti.js`), à revoir à la fin. Aux points si le temps est écoulé (plus de 3 points d'écart).
- Version 3.0, couleurs (`lib/lecture/tenue.js`) : haut, bas, pantalon long, peau et gants lus par la caméra sur une image réduite, lumière de la pièce retirée ; seules les couleurs sont gardées. Cinq vidéos réelles : mêmes couleurs, justes à l'œil. L'autre boxeur prend la teinte opposée, clair contre foncé. Choix « Rouge contre bleu » pour revenir en arrière.
- L'étalonnage accepte un coup donné sur la voix, avant le bip.
- Troisième combat réel (30/12, version 2.3, Normal, pieds dans l'image), examen sans réglage : 49 coups vus sur 49, 47 bons types, 4 inventés ; étalonnage 19 sur 19. Perdu par K.-O. à 96 s : 20 coups au corps sur 25 passaient.
- Version 2.4, équilibre : un coup au corps s'esquive (tronc décalé de 10 cm), se bloque plus facilement avec les coudes, est annoncé « Coudes ! », coûte moins de vie et moins de souffle. Les deux combats de l'utilisateur rejoués 8 fois : Facile 16 gagnés sur 16, Normal 14 (avant 1), Difficile 6 (avant 0).
- Version 2.4, enregistrement : une case cochée avant la fin du chargement était décochée par la page (combat non enregistré, sans message). Et le film attend 5 lectures en tout, pas 5 dans la même seconde (`local/combat/coche.js`, essai dans `tests/essai_combat.js`).
- « Saut » du mannequin à l'uppercut (constat de l'utilisateur) : il était tiré de 50 cm vers l'autre en 0,12 s. Maintenant un pas de 1,8 m/s au plus (`LUNGE`), l'autre vient un peu, le coup attend jusqu'à 0,12 s.
- iPhone : lancer l'enregistrement coupe les images 2 à 4 s. Il démarre donc dès la mise en place, plus au décompte.
- Étalonnage (`lib/jeu/etalon.js`) : 18 coups demandés à la voix, il donne l'axe et ce qui est reconnu. Avec l'enregistrement coché, le `.txt` contient le type demandé (note « demande ») : à garder comme vérité pour les prochains réglages.
- Essayé et abandonné : adapter la dernière couche du réseau à la personne. Appris sur le premier film, noté sur le combat : jamais mieux (23 à 26 sur 29), et deux fois plus de coups inventés si l'adaptation touche aussi « il y a un coup ». À revoir avec plus de coups réels.
- Refaire les poids : `simuler.js` par morceaux, puis `apprendre.py` (torch), dans `outils/combat/`.
- Quatre niveaux d'adversaire (`LEVELS`), réglés par `niveaux.js` contre des boxeurs simulés qui ne réagissent pas ; l'utilisateur gagnait facilement en 1.9, à peu près l'actuel Facile.
- Version 2.5, adversaire qui réagit (`lib/jeu/adversaire.js` décide, `combat.js` bouge) : il apprend les coups répétés, répond après un coup raté ou une rafale, change de coup selon le côté où la tête sort, vise le corps ou la tête selon la garde, profite de la fatigue. Dosé par `mind` dans `LEVELS`. Chaque réaction a sa parade ; esquiver son coup l'ouvre 1 s, pour un seul coup.
- Styles : complet, mobile, pression, contreur, puncheur, ou surprise (tiré au sort, dit à la fin). Les deux combats de l'utilisateur rejoués 4 fois par style : Facile 40 gagnés sur 40, Normal 39, Difficile 21, Expert 1. Ces gestes enregistrés ne répondent pas à l'adversaire : à confirmer en vrai.
- Version 2.6, avancer et reculer (constat de l'utilisateur) : le pas était lu mais le mannequin ne bougeait que de 2 à 3 cm. Il bouge maintenant d'autant ; la taille est lue sur 5 images au lieu de 12 (retard 0,7 s avant, environ 0,3 s) ; un recul de 20 cm (`BACK`) pendant son coup l'esquive. Combats réels relus : 5 % de ses coups esquivés ainsi sans qu'on sache si le recul était voulu. L'adversaire attend 0,45 s avant de suivre.
- Le mannequin de la personne tient la distance du style de l'autre ; un vrai pas en avant la réduit.
- Version 3.1, remise en ordre du code (demande de l'utilisateur) : mise en forme lisible, réglages réunis, fonctions communes, gros fichiers découpés, règles contrôlées par `npm test`. Comportement comparé à la 3.0 : identique. Voir `ARCHITECTURE.md`. `app.js` reste à découper, après un essai de la mesure du profil. Modules ES écartés pour l'instant.
- Version 3.1, sparring guidé (`lib/jeu/sparring.js`, demande de l'utilisateur) : 3 rounds de 2 min, consignes et esquives de la séance, l'autre laisse faire ou lance le coup à esquiver, 35 s d'échange libre à la fin du round. Coups légers, personne ne tombe. Un coup demandé arrive entre 0,6 et 0,9 s après son départ : à moins de 0,5 s, un boxeur simulé qui part 0,25 s après ne l'esquive plus. Séances simulées : 51 consignes réussies sur 51 quand tout est fait. Jamais essayé avec une vraie personne.
- Version 3.2, viser (demande de l'utilisateur) : l'endroit touché était tiré au hasard et le corps n'avait qu'un point. Un second petit réseau (`ou` dans `coups.json`) dit où le poing arrive, `lib/jeu/cible.js` choisit menton, nez, œil, joue, ventre, plexus, foie ou flanc. Le côté se compte contre son côté habituel : la lecture se trompe d'environ 4 cm.
- Version 3.2, coups au corps : jamais appris avant (direct au corps bien nommé 1 fois sur 4 en simulation). Boxeurs simulés jamais vus, tête ou corps juste parmi les coups vus au corps : directs 65 puis 96 %, crochets 78 puis 98 %, uppercuts 75 puis 94 %. Quatre films de l'utilisateur : 166 coups vus sur 166, 156 bons types (avant 165 et 154), tête ou corps faux 4 fois (avant 3) : des uppercuts armés lentement, le poing bas. Il n'y a que 5 coups au corps dans ces films : à confirmer.
- Essayé et abandonné : attendre qu'un poing lu bas remonte, ou prendre au moins le point le plus haut vu. Aide ces films, mais un vrai uppercut au corps devient un coup à la tête dès que la main revient en garde.
- Labo (`outils/apprentissage/gestes/labo.html`, demande de l'utilisateur) : un coup choisi joué par un boxeur simulé, ce que le réseau comprend, un examen avec les points faibles et les coups ratés à revoir. Même examen en ligne de commande : `examen.js`. À améliorer d'abord : crochets larges ou presque tendus, directs courts.
- Version 3.3, crochets lus comme des directs (vu à l'examen du labo, 20 % des crochets) : la règle « bras tendu = direct » les prenait, mais sans elle de vrais directs devenaient des crochets. Elle ne joue plus que si le réseau a pensé à un direct (`DOUBT`). Boxeurs simulés plus variés (directs et crochets plus hauts et croisés, comme sur les films), 8 100 au lieu de 4 400, réseau de 160 et 64. 600 boxeurs neufs, bon type : crochets 77 puis 89 % (presque tendus 64 puis 83, très armés 70 puis 89, au corps 82 puis 88), directs courts 90 puis 94, directs longs 93 puis 90, uppercuts 96. Quatre films : 166 vus sur 166, 158 bons types (avant 156), 11 en trop (avant 14) ; ils ont servi à choisir la règle : à confirmer sur un nouveau combat.
- Reste faible : direct au corps (85 %, pris pour un uppercut 1 fois sur 10), uppercut serré (85 % vus), moins de 10 lectures par seconde.
- Combat réel du 31/12 (3.3, Normal, 2 min), examen sur un film neuf : 64 coups relevés à l'œil, 63 vus, 53 bons types sur 61, tous les coups à la tête lus à la tête, mais 6 coups au corps sur 11 (0 sur 2 à gauche). Pas mieux que la 3.2 : le gain simulé sur les crochets ne s'y voit pas.
- Version 3.4, coups au corps : il se baisse de 20 à 25 cm et frappe droit devant, le poing reste à hauteur de ses épaules. Les boxeurs simulés ne se baissaient pas autant : ajouté. Même combat relu : 58 bons types sur 61, 9 au corps sur 11, 4 inventés (avant 6). Quatre anciens films : 154 bons types sur 166 (avant 158), tête ou corps faux 2 fois (avant 4). Ces cinq films ont servi à choisir : à confirmer sur un autre.
- `coups.json` 3.4 : type appris sur deux lots de 8 000 boxeurs (`simuler.js` de la 3.3 et de la 3.4), endroit (`ou`) sur le second seulement, qui y est meilleur.
- Version 3.4, uppercuts perdus (constat de l'utilisateur sur la gauche) : lus bas au départ de la hanche, puis à la tête, le poing du mannequin touchait encore le ventre à l'impact et le coup comptait raté sans esquive. Il attend maintenant que le poing soit monté (au plus `LATE`), et un coup sur une garde à moins de `GUARD` est bloqué, pas raté. Cinq combats rejoués quatre fois : 18 uppercuts ratés sur 207, puis 4. Les autres coups ratés sont des esquives de l'adversaire. La gauche touche presque autant que la droite, mais elle fait moins mal par choix (`HAND`).
- Version 3.8, sparring filmé le 31/12 à 14 h 51 (constats de l'utilisateur) : 34 consignes, 2 comptées réussies.
  - Consignes : « Crochet, droite » voulait dire crochet gauche puis direct droit, il a fait un crochet droit ; « Gauche, une-deux, crochet » : il a fait une-deux, crochet. Aux niveaux rapides, chaque coup a maintenant son nom et sa main (« Crochet gauche, direct droit », « Une-deux, direct gauche ») ; « une-deux » reste. 54 phrases enregistrées en plus.
  - Délais : son premier coup part 0,7 à 2,5 s après la fin de la phrase, il en avait 1,3 ; il esquivait 0,4 s après l'arrivée du coup. Plus de temps (`sparring` dans `reglages.js`). Crochet lu uppercut ou l'inverse : plus de reproche, seulement direct contre coup plié.
  - Penché pour frapper au corps (`lib/lecture/posture.js`) : buste raccourci à l'image, pris pour un recul de 20 à 30 cm ; le mannequin reculait et s'asseyait dos droit. L'échelle vient maintenant des chevilles (au sol, elles ne montent que s'il recule) : recul lu 0, baissé 35 cm au lieu de 16, buste penché de 30°, hanches jamais sous 62 cm.
  - Coups au corps, 13 relevés à l'œil sur ce film, tous donnés penché : 10 vus, au corps 10 sur 10 (6 avant) ; combat de 1 h 55 : 10 sur 11 (9 avant). Très bas, la hauteur du bras remplace celle du réseau (`SINK`), sauf pour l'uppercut.
  - Reste faible, penché : 3 directs du droit sur 13 non vus (bras à peine ouvert à l'image, il vient vers la caméra), et 7 directs sur 10 lus crochets. Essayé : assouplir « bras tendu = direct » quand il est baissé, gagne 3 coups ici mais coûte 5 crochets sur 73 en simulation : abandonné. Il faudrait apprendre des boxeurs simulés penchés de 30° ; aucune série « au corps » n'existe encore dans le sparring.
  - Esquive latérale (constat de l'utilisateur) : la profondeur du buste, mal lue de face, envoyait le mannequin 18° en arrière, bassin en avant. Le buste ne part plus en arrière de plus de 4° (`BACKWARD`) ; un vrai retrait du buste n'est donc plus montré, le pas en arrière l'est toujours.
  - Film : fenêtre dans le dos (contre-jour) et chevilles au ras du bas de l'image dès qu'il avance.
- Version 3.9, réseau des coups réappris (demande : « reconnaisse quasi tout »).
  - Simulation : boxeurs penchés jusqu'à 30° pour frapper au corps, direct qui part en travers. Seule, elle ne suffit pas : type juste sur 5 coups au corps penché sur 11 vus.
  - Ajout de 270 vrais coups relevés à l'œil sur 6 films de l'utilisateur (gardés dans `local/`), chacun pesant 200 lignes simulées.
  - Jugé sur un film non appris : sparring du 31/12, coups au corps penché, type juste 8 sur 10 vus (3 avant), 5 coups en trop (9 avant) ; combat de 1 h 55, type 56 sur 61 (58 avant), au corps 11 sur 11.
  - Réseau mis en ligne : appris sur les 6 films. Il n'a donc plus de film jamais vu pour l'examiner : sur ces films, corps 12 sur 13 vus et bien nommés, tête 27 sur 27 ; à confirmer sur la prochaine vidéo. Simulation jamais vue : inchangée (coups inventés 2,2 par minute, direct au corps bien nommé 80 % contre 87 %).
  - Le Labo ne s'ouvrait plus depuis la 3.8 (`posture.js` manquait dans sa page) : corrigé, et `essai_labo` fait maintenant partie de `npm run essai`.
- Version 3.10, rangement par thème (demande : un dossier propre, prêt pour d'autres réseaux et apprentissages). Aucun changement de comportement.
  - `site/lib/` en six dossiers (`reglages`, `reseau`, `lecture`, `jeu`, `coach`, `commun`), graphisme dans `site/rendu/`, caméra dans `site/camera/`, pages dans `site/pages/` ; apprentissages dans `outils/apprentissage/` (`gestes`, `squelette`, `modeles`). `npm test` refuse un fichier hors de ces dossiers.
  - `lecteur.js` reste à la racine de `site/` : hors de la page, le navigateur lit ses adresses (`ort/`, `model/`) depuis là où il est.
  - Les essais et les outils chargent une brique par son nom (`outils/briques.js`).
  - Outils sortis de `local/` : `vrais.js` (vrais coups relevés -> exemples), `juger.js` (réseau et règles du coach contre le relevé). Les relevés restent dans `local/`.
  - Mesuré avec `juger.js` sur 270 vrais coups, mêmes lectures : les règles du coach (`eye.js`) voient 194 coups et en nomment bien 148 ; le réseau des gestes 262 et 254 (il a appris ces films). Sur deux films non appris : coach 78 vus sur 104, réseau 100. En désaccord (41 coups) : réseau juste 40 fois. Les règles ratent surtout crochets et uppercuts (12 uppercuts vus sur 49), comptés seulement « probables ». Limite : lectures enregistrées en mode combat, pas en séance.
  - La séance n'utilise presque pas le type lu par `eye.js` : elle juge le coup demandé sur ses mesures. Le gain attendu du réseau en séance est de voir les coups pliés, pas de mieux les nommer. Pas encore branché.
  - Reste : seuils encore écrits dans `eye.js`, `boxing.js`, `run.js`, `solve.js`, `session.js` à trier (réglage ou anatomie) et à sortir vers `lib/reglages/`.
- Version 3.11, séance : le réseau des gestes détecte, le coach mesure (`eye.js` reçoit les coups dits par `joueur.js`).
- Version 3.12 : quand le réseau regarde, lui seul dit qu'un coup part ; un bras tendu qu'il n'a pas annoncé n'est plus compté. Coups en trop sur les 270 relevés : 8 → 3 (ceux du réseau), vus 263 → 260.
- Version 3.13, séance libre : chaque coup vu fait un petit son (un ton par type) et son nom s'affiche, avec un anneau sur le poing. Réglages : `reglages_coach.js`, bloc `vu`. Pas essayé sur iPhone.
- Version 3.14 : ce son jugé trop synthétique par l'utilisateur, remplacé par de vrais bruits de gant (`site/combat/tete*.mp3`, ceux du mode Combat), hauteur tirée au sort.
- Version 3.15, combat : l'utilisateur sent son coup en retard (mesuré : impact 0,22 à 0,32 s après l'annonce du réseau, dont 0,12 de vérification et jusqu'à 0,12 d'attente du pas). Il ne veut pas de coups pénalisés : le bruit du coup part dès que le poing arrive, si l'allonge manquante est sous `sons.SOON` (0,4 m), sans attendre le pas. Mesure `local/combats/tot.js` sur trois films : 3 coups portés sur 4 entendus en avance de 0,05 à 0,18 s, 1 à 3 bruits par combat sur un coup finalement raté. Dégâts et image inchangés.
- Version 3.16, coach : les coups demandés se nomment « avant » et « arrière » (demande de l'utilisateur, c'est l'usage en boxe), plus jamais gauche et droite ; les esquives gardent leur côté, la garde aussi. Le combat et l'étalonnage disent encore gauche et droite : ils ne connaissent pas la main avant. Styles : `REGLAGES_COACH.styles`. Un coup demandé au corps et vu à la tête n'est jamais compté faux : corrigé au deuxième d'affilée. Lecture du corps en séance sur les films relevés : 56 au corps sur 56, 313 à la tête sur 322. Coups doublés du même bras (crochet, crochet au corps) évités dans les séries : pas vérifié qu'ils sont vus.
- Version 3.17, coachs « Contre » (garde Philly Shell) et « Peek-a-boo », chacun avec ses limites de garde (`styles.*.garde`). Film de l'utilisateur, 15 s par garde, lu par le gros réseau : Philly Shell, main avant 29 à 38 cm sous le menton, avant-bras à l'horizontale ; peek-a-boo, poings 1 à 12 cm au-dessus. Séance rejouée sur ce film : le classique disait 8 à 14 fois « Remonte la gauche » par minute en Philly Shell ; « Contre » ne reproche rien, les deux styles non plus en peek-a-boo. « Contre » : la main avant est celle qui est basse, plus sûr que les pieds ; son retour au menton n'est plus exigé ; elle est reprise seulement si elle pend (plus de 50 cm). Pas vérifié : les coups partis de la hanche (le film n'en montre aucun, le réseau des gestes a appris en garde haute), l'épaule devant le menton (jamais jugée), l'iPhone.
- Version 3.18, entrée de l'adversaire avant le combat (`lib/jeu/entree.js` décide, `rendu/allee.js` et `rendu/peignoir.js` dessinent, réglages `REGLAGES.entree`) : 5,7 s, tunnel, fumée, projecteurs, peignoir à capuche avec son style dans le dos (« Surprise » s'il n'est pas choisi). Elle ne retarde jamais le combat : dès le décompte, la vue descend en 1,7 s. Une touche la passe ; une seule fois par ouverture de la page ; absente en sparring, en étalonnage et si le téléphone demande moins d'animations. Deux démarches refusées par l'utilisateur : une trop déhanchée (CMU 105_33, épaules 40°), une avec la garde figée en marchant. Retenu : marche CMU 02_01, bras lâches, et de vrais coups de `clips.bin` posés sur le haut du corps. Retouchée après un troisième refus (jambes qui se croisent, bras à travers le dos) : chevilles écartées de 15 cm au lieu de -2, bras décollés, épaules sur la jambe d'appui, gants et coudes guidés devant le corps ; `tests/test_entree.js` le contrôle. Pas essayé sur iPhone.
- Version 3.19 : l'utilisateur, sur son téléphone, ne se voyait pas sur le ring avant d'être en garde. La 3.18 cachait son boxeur tant que la caméra n'avait pas lu son corps, et la capuche le masquait de dos. Il est maintenant toujours sur le ring, les deux boxeurs tiennent dans l'image pendant l'attente et les conseils s'écrivent en bas. Le combat attend toujours la garde (`arbitre.js`).
- Version 3.20, corps entier en combat (`lib/jeu/appuis.js`, réglages `REGLAGES.appuis`). Mesuré sur 256 esquives de l'utilisateur : tête 20 cm, bassin 6 cm, pieds immobiles ; le mannequin glissait d'un bloc (bassin 12 à 25 cm) et changeait de pieds sans arrêt, ses jambes venant d'une prise de marche. Maintenant le buste se plie, le bassin bouge de 7 à 12 cm, les pieds restent plantés à l'écart lu sur lui et ne font un pas que si le corps s'éloigne ; talon levé du côté déchargé, aussi pour l'adversaire. Glissement des pieds posés : 24 -> 0,2 cm/s. Comparaison film, avant, après : `local/combats/cote.js`. `ASIDE` baissé à 0,085 pour garder la même part de coups au corps esquivés (41 %). Pas vérifié : l'iPhone ; la profondeur des pieds est mal lue de face.
- Version 3.21, coups du sol et mouvement plus fluide. Dès qu'un coup de la personne est lu, le pied du même côté tourne sur sa pointe, talon levé, et le bassin tourne avec lui (`drive` dans `combat.js`, `REGLAGES.appuis.DRIVE` : direct avant peu, direct arrière et crochet beaucoup) : c'est une animation ajoutée, pas une mesure de ses hanches. Entre deux lectures, `lib/jeu/suivi.js` (ressort sans rebond qui prolonge la vitesse) remplace le simple lissage : sur 3 combats rejoués, secousses de la tête -19 à -30 %, des mains -12 à -23 %, du bassin -17 à -22 %, sans plus de retard (tête : écart 4,8 -> 4,1 cm). Respiration de 1 cm sur les genoux. L'adversaire ne change pas. Labo réparé : cassé depuis la 3.18, il ne chargeait pas `allee.js` et `peignoir.js` (lancer `tests/essai_labo.js` dès que `ring.js` change). Taux de coups touchés, bloqués, esquivés presque inchangés, sauf les coups au corps esquivés d'un combat sur trois (40 -> 55 %, 18 coups par combat) : à surveiller. Pas vérifié : l'iPhone.
- Version 3.22, esquives de l'adversaire prises dans de vrais enregistrements (`lib/jeu/esquives.js`, `REGLAGES.esquives`) : 13 mouvements de tête (5 de côté, 5 dessous, 3 en arrière) tirés des captures de boxe de `clips.bin`, rien de plus à télécharger. Ils n'y sont pas étiquetés « esquive » : choisis parce que la tête sort et revient sans coup ni grand pas. Ajoutés par-dessus le mouvement du combat (pieds du combat, moitié du geste des bras), retournés pour l'autre côté, agrandis au plus 1,8 fois, calés pour que la tête soit sortie quand le gant passe ; jamais le même deux fois de suite. Qui esquive et quand : inchangé. Pas vérifié : l'iPhone.
  - Un coup vu partir par le réseau est cru même bras plié, et porte le nom donné par le réseau. Si aucun pic du bras ne le montre, il est mesuré là où le poing est le plus loin de l'épaule, à condition que le poing ait bougé de 8 cm (`MOVE`). Sans les poids du réseau, ou avec le gros réseau de points, l'œil travaille seul comme avant.
  - Sur 270 vrais coups (`juger.js`, lectures du mode combat) : vus 265 (194 avant), bien nommés 253 (148 avant), en trop 8 (6 avant). Sur deux films non appris par le réseau : combat de 1 h 55, vus 64 sur 64 (48 avant), en trop 4 (1 avant) ; sparring, vus 36 sur 40 (30 avant), en trop 2 (1 avant).
  - Jamais vérifié en vraie séance : aucun enregistrement de séance n'existe. À faire : enregistrer les lectures en séance, puis relever une séance filmée.
  - Détecteurs restants : `joueur.js` + `eye.js` en direct, `boxing.js` pour une vidéo analysée (pas touché).
- La force est un repère de jeu.
- Choix de l'utilisateur : vue 3/4 par défaut ; un vrai pas de côté fait faire un pas de côté au mannequin ; plier les genoux est suivi, et l'adversaire plie aussi ; garde haute et basse, esquive latérale et rotative ; force = vitesse x rotation x écartement des pieds.
- Plus tard : la voix du coach pour les commentaires du combat.

## Jamais testé

- Vitesse, voix et caméra sur un vrai iPhone ; séance au sac ; course en extérieur ou de profil.
- Crochets et uppercuts bien et mal faits par une vraie personne : le type de coup n'est utilisé que pour corriger, jamais affiché comme un fait.

## Repères pour le coach (à exploiter)

- Rythme : regarder comment de vrais boxeurs enchaînent (type, durée, pause entre deux coups) pour régler les enchaînements demandés. La base BoxingVI donne début, fin et type de chaque coup, mais n'a pas de licence : demander l'accord des auteurs avant de s'en servir. 10 vidéos et 4 766 coups découpés en réalité, pas 20 et 6 915 (constat de github.com/bng11299/boxing-analysis).
- Type de coup : sur BoxingVI, environ 77 % de coups bien nommés pour le meilleur modèle connu. À comparer au nôtre, sur un autre film que celui qui a servi à régler.
- Piste trouvée avec le mode combat : lu à l'image dans les 0,2 s avant le départ du bras, l'uppercut plonge à plus de 18 cm sous l'épaule, le crochet s'écarte de plus de 10 cm, le direct ni l'un ni l'autre. 25 justes sur 26 sur le premier film, qui a servi à trouver ces seuils : à confirmer sur un autre.

- Version 3.6, punching-ball (`lib/lecture/ecart.js`) : la boule traversait la tête quand elle revenait. Sa place dans l'image est juste, sa distance non : seule la distance est corrigée. Boule vue par la caméra : devant le corps ; cachée : derrière. Un coup n'est compté que si la boule repart. Un film de 13 s, de profil : 15 coups sur 15, 0 inventé (1 avant), 0 image traversée (4 avant). De dos : seulement simulé.
- Version 3.7, sortie de l'image (`lib/lecture/presence.js`) : la dernière lecture, faite sur un bout de bras, était répétée et le mannequin sautait. La fin sans la personne est coupée, même si une main revient arrêter la caméra ; une courte sortie est comblée en douceur et marquée douteuse. La tête sort souvent du cadre pendant les coups avec une lecture sûre : on ne coupe que si le doute monte aussi.
- Sac lourd : les poings ne le traversent pas ; tête et buste ne sont pas contrôlés (aucun cas vu dans `donnees/sac.json`).

## Pistes

- Vidéo à 60 ou 120 images/s, correction à la main, historique et comparaison, export, premier résultat rapide, corrections de la 3D en direct, manches longues.

## Plan (décidé le 01/01/2027, en attente)

- Mouvement du corps (feu vert du 02/01/2027) : esquives avec tout le corps faites en 3.20, coups qui partent du sol et mouvement plus fluide en 3.21. Esquives de l'adversaire prises dans de vrais enregistrements : 3.22. Plan fini ; le corps vient après.
- Nouveau corps : un autre projet de l'utilisateur essaie des corps MakeHuman (libres de droits d'après ses crédits). Son corps actuel est habillé, sans torse dessous, et son mannequin complet n'est pas exporté pour le web : rien de réutilisable tel quel. Attendre la fin de ses essais avant de décider, puis mesurer le coût sur iPhone.
- Les deux attendent le feu vert de l'utilisateur.
- Réseau des gestes : changer sa forme n'apporte rien (trois formes comparées, écarts de la taille du hasard). Réapprendre quand il y aura plus de films ; deux nouveaux films du 01/01/2027 sont relevés et gardés de côté.
- Coachs par style (sources et raisons : `docs/biblio/`). Fait en 3.16 : séries au corps, riposte après chaque esquive, coachs Classique, Distance et Pression. Fait en 3.17 : Contre et Peek-a-boo. Reste :
  1. Un film d'une minute de coups partis de la garde Philly Shell (directs avant partis du ventre, directs et uppercuts arrière, esquive puis coup), pour savoir s'ils sont vus. L'utilisateur le fera.
  2. Proposer un style au boxeur d'après ses séances (part de directs, volume, esquives), comme une suggestion.
  3. En combat, associer coach et adversaire : « Distance » contre « Pression », et l'inverse.
