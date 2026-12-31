---
name: boxe-3d
description: "Analyser une vidéo de boxe (sac, punching-ball sur pied ou shadow) ou de course à pied (tapis ou extérieur) filmée au téléphone : reconstruction 3D du boxeur sur un mannequin réaliste, sac modélisé, vitesses et impacts, analyse de coach (garde, appuis, jambes, rotation, retour du poing) et fiabilité chiffrée ; app iPhone autonome fournie. Course : cadence, vitesse, temps au sol, pose du pied, rebond, bassin, conseils. À utiliser dès qu'on fournit une vidéo d'entraînement de boxe ou de course à analyser."
---

# Vidéo de boxe → 3D + analyse coach

Entrée : une vidéo (une personne, caméra à peu près fixe, sujet entier). Sorties : page HTML 3D (vues libres, mannequin / filaire),
vidéo côte à côte, CSV des positions, constats de coach avec niveau de confiance.

## Choisir la voie

| besoin | voie | durée (CPU 2 cœurs, 5 s de vidéo) |
|---|---|---|
| Vidéo envoyée, on veut le meilleur rendu, la vidéo coach, le CSV | scripts Python, « Déroulé » ci-dessous | 5 à 10 min |
| Premier regard sur une vidéo : coups, conseils | `node outils/analyse.js` | 40 s |
| L'utilisateur veut le faire seul sur son téléphone, sans ordinateur | app `site/` publiée en artifact, « App iPhone » | selon le téléphone |

## Déroulé

1. `sh setup.sh` (une fois). CPU seul (2 cœurs) : environ 5 min pour 5 s de vidéo à 30 images/s en mode `fast` (défaut), 25 min et plus en mode `full`.
2. Copier `config.example.json`, puis demander ou déduire **pour cette vidéo** (rien n'est codé en dur) :
   - `athlete.height_m`, `sex` : à demander, c'est ce qui fixe l'échelle.
   - `bag` : lancer `python scripts/run.py config.json --to video`, ouvrir `work/frames/00000.jpg` et relever l'attache (`hook_px`),
     le haut et le bas du cylindre et sa largeur en pixels. `null` pour du shadow.
   - `occluders_px` : rectangles [x0,y0,x1,y1] d'objets passant devant le boxeur (cartons, meubles).
   - `look` : couleurs des vêtements vues dans la vidéo. `camera.focal_35mm` : environ 30 pour la vidéo avec l'objectif principal d'un iPhone.
   - `mode` : `fast` (défaut : petits détecteurs, un seul ajustement parti de l'estimation 3D) ou `full` (gros détecteurs, double ajustement).
     `start_s`, `duration_s` (8 max conseillé), `max_fps` (30) découpent la vidéo. `impacts: null` : coups détectés par le mouvement, recoupés avec le son.
     `look` et `occluders_px` peuvent être omis (couleurs relevées sur la vidéo).
3. `python scripts/run.py config.json --to export` pour la page 3D et les conseils ; sans `--to`, les vidéos en plus.
4. Contrôler avant de livrer (obligatoire) :
   - `work/out/quality.json` : écart à l'image (< 8 px), recouvrement (> 75 %), bras dans le corps (< 3 cm ; sinon regarder les images listées), dépassement des limites articulaires (< 3°), écarts entre les deux calculs.
   - `work/punches.json` : vérifier chaque coup sur les images. Corriger au besoin via `impacts` dans la config
     (`[{"t":1.24,"hand":"R","kind":"direct"}]`, `hand: null` pour un son sans coup) puis `--from solve`.
   - Ouvrir la page : vues 3/4, profil, dessus aux instants des coups (gants sur le sac, pieds au sol, bras hors du torse).
5. **Coach** : `work/coach.json` contient les mesures et les constats. Pour chaque constat, regarder l'image citée
   (`work/stills/`) et ne transmettre que ce qui s'y voit. Ne pas transformer un « indicatif » en certitude, ne rien dire sur ce qui
   est imposé par le calcul (équilibre, contact avec le sac, regard vers le sac). Rédiger 3 points à travailler au maximum, avec l'instant.

## Modules (chacun : `python scripts/<nom> config.json`, échanges par fichiers dans `workdir`)

| script | entrée | sortie |
|---|---|---|
| s1_video | vidéo | frames/, audio.wav, meta.json |
| s2_pose | frames | pose.npz (détections répétées, pieds, masques) |
| s3_camera | frames, pose | camera.npz (focale, inclinaison, tremblement) |
| s2b_body3d | frames, masque, caméra | body3d.npz (estimation 3D directe du corps, modèle NLF) |
| s4_bag | config.bag | bag.npz (géométrie, balancement) |
| s5_body | config.athlete | body.npz (mannequin Anny à la taille, carrure par sexe) |
| figure | body.npz | corps habillé : t-shirt et short amples, cheveux, yeux, sourcils, barbe (utilisé par s8_export et `outils/apprentissage/modeles/make_body.py`) |
| s6_solve | tout ce qui précède | punches.json, fit.npz, fit_alt.npz |
| punches.py | ajustement, son | coups (main, type, instant) ; sans sac : allonge du bras vue par le modèle 3D direct |
| s7_coach | fits, coups | coach.json, stills/ |
| s8_export | | out/index.html, CSV, quality.json |
| s9_video.js, s10_montage | page | out/boxe_annotee.mp4 |

`fitcore.py` (ajustement), `anatomy.py` (angles et limites articulaires, réglées dans `anatomy.json`), `collide.py` (bras contre corps), `geom.py` sont des fonctions réutilisables. Les repères du coach sont dans `coach_rules.json`.

## Vidéo coach

Étapes `pip` puis `coachvideo` : `out/coach_plus.mp4` (style amélioré) et `out/coach_std.mp4` (style standard), vidéos verticales en deux passages :
1. le round sans conseil ; 2. le round avec un arrêt à chaque conseil : défaut entouré sur la vidéo, puis rejoué au ralenti
et coté sur le mannequin 3D (partie fautive en rouge, repère vert). Puis un bilan. Contrôler une image par conseil avant de livrer.
Un seul style : `s11_coach_video.js <workdir> plus` puis `s11_coach_video.py config.json plus`.
La page `out/index.html` offre les mêmes deux passages et le choix du style.
Le retour en garde n'est pas jugé quand la même main double avant de revenir.

## App iPhone (tout sur le téléphone, sans ordinateur)

`site` : page qui filme ou charge une vidéo, estime le corps dans Safari (puce graphique, sinon processeur), et affiche mannequin 3D, coups modifiables et passage coach. La vidéo ne quitte pas le téléphone.

1. `sh outils/apprentissage/modeles/build.sh` : télécharge et convertit le réseau, ajoute les bibliothèques (fichiers trop gros pour le skill).
2. Publier tout `site` en artifact privé. Environ 82 Mo pour 64 Mo par envoi : d'abord `ort/` et la page, puis `model/`. Le téléphone télécharge 17 Mo pour trouver le sac ou la boule, puis 42 Mo pour le corps 3D, par morceaux de 4 Mo gardés en mémoire si possible.
3. Après un changement de gabarit : `python outils/apprentissage/modeles/make_body.py site/lib/commun/body.js male:<body.npz> female:<body.npz>` refait `lib/commun/body.js` (les `body.npz` viennent de s5_body, un par sexe).

Sac et boule sont cherchés sur trois images du début, deux doivent être d'accord (un poing flou ressemble à une boule), et les points placés sur la première image (`target.js`, détecteur YOLOE réduit à deux noms, licence AGPL-3.0) ; l'utilisateur vérifie. Sur trois vidéos : 3 à 12 px d'écart avec un placement à la main, 2 débuts de passage sur 76 pris à tort pour une boule dans la pièce sans matériel. Le passage peut commencer boule en mouvement : l'app la cherche sur 7 images, en déduit le pied (axe de la poire), prend la plus nette comme modèle et fait passer le suivi par ces positions (écart médian 4 à 20 px selon le départ). En ligne de commande, partir d'une image où elle est au repos.

Punching-ball sur pied à ressort : trois points à placer (centre, bord, tige). La boule est suivie en 3D autour de son pied (`scene.Ball`, `scene.stand`) : sa place et sa taille à l'image donnent aussi la profondeur, donc elle peut être filmée de derrière. Un coup = un bruit (ou une forte impulsion), le poing sur la boule à l'image, le bras tendu, la boule repoussée. Rayon supposé 9,2 cm.

Balancement (`swing.js`) : sac et boule suivent la loi du pendule, avec une poussée brève à chaque coup. Le suivi de la boule écarte les trajets qui ne s'y plient pas ; la poussée donne les coups. Pour le sac, les coups sont cherchés sur l'angle vu à l'image, et le contact est recalé sur l'angle lissé par la loi. Le balancement du sac en profondeur n'est pas vu : il est déduit de la direction du coup.

Bras à l'impact : la main du mannequin doit avoir la longueur de la vraie. Un gant dépasse de 6 cm un poing nu ; avec le mauvais choix, le coude plie pour toucher la cible (`bare` dans l'entrée, réglage « Mains » dans l'app). Un bras mal vu est relu sur un gros plan du haut du corps (`track.js`, `arms`), ce qui allonge le calcul d'environ 40 %. L'épaule avance avec le coup, 7 cm au plus (`solve.advance`). Une main cachée derrière le tronc n'est jamais jugée par le coach.

Main cachée (`boxing.js`, `calm`) : le réseau en devine la place, et cette place saute d'une image à l'autre. Hors de ses propres coups, une main mal vue garde sa position habituelle par rapport au buste (médiane des lectures proches, les mieux vues comptant le plus). Une main bien vue n'est pas touchée.

### Séance avec coach vocal (`eye.js`, `session.js`, `voice.js`)

Trois briques séparées : `eye.js` regarde (coups finis, hauteur des poings, appuis, à partir des lectures du réseau), `session.js` décide (déroulé, annonces, corrections ; ni caméra, ni écran, ni horloge propre), `voice.js` parle (voix du téléphone, cloche). Une seule correction à la fois, la garde d'abord, jamais par-dessus une phrase en cours ; félicite quand c'est corrigé. Formulation : « je n'ai pas vu », jamais « tu n'as pas frappé », car des coups échappent à la détection.

- Vidéo réelle de face, 34 coups repérés à la main : 30 vus à 30 images/s, 28 à 15, 21 à 10 ; 0 ou 1 en trop ; retard médian 0,2 s.
- Verdict : vert et son clair quand la série est faite, rouge et son grave sinon, puis la série est redemandée une fois. Un coup court ou mal vu (`state().faint` : aller-retour du poing de plus de 11 cm) ne compte pas dans les totaux, mais suffit pour ne pas mettre un rouge injuste. Pas de rouge sous 9 images/s. `tests/mesure_vert_rouge.js` : séries réussies vues vertes à 90 % à 15 images/s.
- Conseils sur les bras : bras pas tendu sur un direct annoncé (coude < 130°), crochet bras tendu (> 150°), coude écarté en garde (> 26 cm), autre main qui tombe, retour lent.
- Voix : `site/voice/coach.mp3` et `.json`, enregistrées par `outils/voix/{make,pack}.py` (Piper, voix « Pierre » du corpus UPMC, CC BY-SA 4.0, à créditer ; hauteur x 0,82 à 0,84). Chaque phrase est relue par reconnaissance vocale, la meilleure prise est gardée. Une phrase nouvelle doit passer par `Session.phrases()`, sinon c'est la voix du téléphone qui la dit. Les mots isolés s'entendent mal : « la gauche, la droite ! » et non « gauche, droite ».
- `tests/test_session.js` : 18 boxeurs simulés, chacun avec un défaut ; le coach doit parler de ce défaut et d'aucun autre.
- Figer l'image avant de la lire : sinon le squelette est dessiné sur l'image suivante.
- La main (gauche ou droite) est vérifiée ; le type de coup (crochet ou direct) ne l'est pas.
- La caméra en direct est bloquée dans l'application Claude ; elle demande Safari. Sans caméra, la voix annonce sans vérifier.

### Course à pied (`run.js`, `foot.js`)

Le moteur de la boxe suppose une caméra fixe et des pieds plantés ; la course a donc ses modules. Tout est mesuré par rapport au corps, la caméra peut tourner. Les jambes sont lues une seconde fois sur un gros plan (`track.js`, `legs`).

- Verticale : sur une foulée, le centre de masse est en moyenne au-dessus du milieu du pied d'appui.
- Contact : la cheville cesse d'avancer et prend la vitesse du sol. Décollage : genou le plus tendu, plus 20 ms, lu sur le cycle moyen de chaque pied. Ne pas utiliser la hauteur de l'orteil : elle dépend de la verticale, et le calcul s'emballe.
- Pied (`foot.js`, entrées et sorties en tête de fichier) : plan de sol, point d'appui (talon, semelle, avant du pied) entraîné par le sol, bassin en chute libre entre deux appuis.
- Taille : celle sans chaussures. La semelle (3 cm, `Foot.SOLE`) s'ajoute sous le pied et touche le sol.
- Pose, limites d'Altman et Davis : talon au-delà de 8°, avant du pied en dessous de -1,6°, à plat entre les deux.
- Vitesse instantanée : recul de l'orteil pendant l'appui, médiane de cinq pas. Un pied hors de l'image ne donne ni pose ni vitesse (sans cela, fausse pointe à 8,7 km/h sur la vidéo de test).

| Coureur simulé (`tests/test_run.js`) | cadence | vitesse | au sol | en l'air | pose |
|---|---|---|---|---|---|
| talon, caméra fixe | 159,8 / 160 | 2,48 / 2,5 m/s | 267 / 270 ms | 109 / 105 ms | 14 / 16°, 100 % reconnus |
| à plat, caméra qui tourne | 150,0 / 150 | 1,89 / 1,9 | 313 / 312 | 87 / 88 | 3 / 3°, 100 % |
| avant, caméra penchée | 175,0 / 175 | 3,18 / 3,2 | 230 / 219 | 113 / 123 | -9 / -10°, 100 % |

La correction de 20 ms et le mouvement du pied avant le contact ont été réglés avec ces simulations et le son d'une vidéo : ce ne sont pas des preuves indépendantes. Vidéo réelle sur tapis, caméra à la main : 150 pas/min, comme le bruit des pas.

Non vérifié : vitesse affichée par le tapis, film dehors, film de profil. Écart gauche/droite donné seulement à partir de 7 pas de chaque côté. Seuils des conseils : repères courants, pas un avis médical. Avec `run_node.js` : dernier argument `run`, et `none` à la place de `bag.json`.

Pièges rencontrés : chercher la boule sur tout le passage, pas seulement au début (sinon le suivi peut accrocher le décor) ; juger sur beaucoup de départs différents, pas sur un seul ; vérifier l'app entière, pas seulement les modules ; étaler le recalage du poing dans le temps, sinon le bras saute. Le double en direct s'affiche avec 2 images de retard, avec la vidéo, pour ne pas sauter.

Profils (`shape.js`) : proportions lues sur des images de face, bras écartés, en gros plan par membre, puis corrigées du tassement du réseau vers un corps moyen (`calibrate.js` : il ne montre que la moitié d'un écart réel). Contrôle sur mannequins connus : 3 cm sur l'envergure, 1 cm sur les épaules, 2 cm sur l'entrejambe ; jamais comparé à une personne mesurée au ruban. Saisie au mètre ruban possible.

Double en direct (`double.js`, `mirror` dans `app.js`) : image et mannequin côte à côte ou superposés, mesure en marchant, consignes à voix haute. Demande la capacité `camera` de l'artifact (la déclarer) ; bloquée dans l'application Claude, elle marche dans Safari ; sinon la même vérification se fait sur une vidéo filmée. Les morceaux du modèle s'appellent `.wasm` : avec d'autres extensions, l'hébergement avec capacités peut refuser de les servir.
Un coup dans le vide n'est donc pas compté. Il faut la voir de profil : son mouvement vers la caméra n'est pas mesuré. Ce mode n'existe que dans `site/`, pas dans les scripts Python.
Boxeur coupé par le cadre : jambes devinées, et aucun conseil sur les appuis, les genoux ou les hanches qu'on ne voit pas ; une main hors cadre revient en garde.

Mêmes calculs en ligne de commande : `node outils/analyse.js video.mov 1.5 5 sortie.json 1.76 male [sac.json]`. Tests : `node tests/test_arm.js`, `node tests/test_ball.js`.
Modules `site/lib` : `swing` (loi du pendule du sac et de la boule), `target` (trouve le sac ou la boule), `track` (détection, cadrage, tremblement), `scene` (inclinaison, sac), `solve` (corps), `boxing` (coups, coach), `pipeline` (assemblage), `body` (gabarits homme et femme), `shape` (proportions d'une personne), `sound` (piste son).
Durée : de 3 s à toute la vidéo (3 min au plus). Le temps de calcul est proportionnel ; un bouton arrête en route et garde ce qui est fait, et le calcul s'arrête seul si la personne sort de l'image plus de 1,5 s.
Pas encore dans l'app : export de la vidéo coach en MP4. Vitesse sur un vrai iPhone : non mesurée.

## Depuis le téléphone, avec un ordinateur qui calcule

`server/` : page mobile (filmer ou choisir une vidéo, placer 4 points sur le sac, suivre le calcul, corriger les coups, page 3D, vidéo coach) et
serveur à lancer sur un ordinateur. Installation : `server/INSTALLER.md`. Une seule personne analysée : la plus grande à l'image, suivie ensuite.

## Validation

- Trois vidéos réelles, coups comptés à l'œil :

| vidéo | scripts Python | app iPhone |
|---|---|---|
| sac, vue de dos, 5 s, 8 coups | 8 trouvés | 8 trouvés, un décalé de 0,16 s |
| sans sac, de face, téléphone bas, pied avant hors champ | 6 sur 6 (extrait de 5 s) | 33 sur 34, 2 en trop marqués « probable » (22 s) |
| punching-ball, jambes hors champ, corps coupé à gauche | non pris en charge | 14 sur 14, aucun en trop (13 s) |
| punching-ball filmé de derrière, 17 départs différents | 13 coups, dont des faux | 179 sur 181, 2 en trop ; sans le son, 168 sur 181, 5 en trop |
| punching-ball de profil, 11 départs différents | non mesuré | 110 sur 112, aucun en trop ; sans le son, 111 sur 112 |

  Les seuils ont été réglés sur ces trois vidéos : attendre un peu moins bien sur une nouvelle. Type (direct ou crochet) encore parfois faux.
- Mode `fast` contre `full` sur la vidéo de référence : environ 5 cm d'écart, 8 coups sur 8 trouvés seuls (bonne main ; type parfois faux sans son ou sans sac),
  mêmes conseils.
- `python tests/test_punches.py` : coups simulés d'instants connus.

- `python tests/test_anatomy.py` : 14 poses d'angles connus, dont 6 impossibles qui doivent être refusées.
- `python tests/test_coach.py` : mesures du coach sur cas analytiques.
- `python tests/synthetic.py` : mouvement connu rejoué sur un autre gabarit, points bruités, main cachée ; donne l'erreur réelle de l'ajustement.
  Il ne teste pas les détecteurs de pose, et le mouvement de référence vient du même modèle : erreur optimiste.
  `donnees/motion.npz` (mouvement réel, non publié) est produit par `tests/make_motion.py <workdir> <taille_m>`.
- Résultat de référence (`tests/reference_result.json`, bruit 4 px, estimation 3D bruitée de 8°, gabarit 0,70 contre 0,58), médiane :
  tête et épaules 4 cm, bassin 3 cm, genoux 2 cm, poignet visible 4 cm, poignet masqué 7 cm ; vitesse de pointe 0,15 m/s (max 0,7) ;
  largeur d'appuis 0,02 ; genoux 2 à 4° ; rotation des hanches 7° (max 23°) ; mouvement de tête 1,5 cm.
  Le bruit de 8° de l'estimation 3D est une hypothèse, pas une mesure : sur une vraie vidéo l'erreur peut être plus forte.
  L'écart entre les deux calculs (`repeat_cm`) sous-estime cette erreur : ne pas le présenter comme la précision.
  Énoncer une remarque de rotation ou de tête comme une tendance, pas comme une mesure.

## Limites

Une seule caméra : profondeur et membres cachés estimés (d'où le double calcul). Vitesses à 30 images/s : pics sous-estimés pour les coups rapides ; filmer en 120 images/s.
Flexion des poignets et doigts non mesurés. Essayé sur trois vidéos réelles : redoubler de contrôles sur un autre cadrage.
Conseils de prise de vue : pieds et poing levé dans l'image, téléphone fixe à hauteur de poitrine, départ du passage déjà en garde.
Deux téléphones (non pris en charge ici) : voir OpenCap ou Pose2Sim.

## Pièges déjà rencontrés (ne pas les réintroduire)

- Les limites articulaires ne suffisent pas : une pose fausse peut rester possible. L'étape `body3d` (NLF) est ce qui oriente le tronc et place les
  bras cachés ; sans elle le mannequin se cambre et les bras masqués partent n'importe où. Poids réservés à un usage non commercial : le dire si l'usage est professionnel.
- Le détecteur 2D colle parfois un bras caché sur le bras visible : s6 compare coudes et poignets aux deux détecteurs et écarte le point douteux.
- Sans alignement rigide préalable (plusieurs caps testés), l'ajustement articulé part de travers et reste bloqué.
- Départ de l'ajustement : pose des membres et position calculées directement depuis `body3d` ; sans cela il faut dix fois plus d'itérations.
- Anny : utiliser `rest_vertices`, pas `vertices` (recentré : squelette décalé de 13 cm).
- Sans contrainte d'équilibre, le tronc dérive en profondeur ; sans contrôle de surface, le bras caché traverse le torse.
- Cadrage du réseau trop serré autour du corps : la main lancée sort du carré et est placée n'importe où. Garder 1,3 fois la taille du corps, et regarder une seconde fois si un point touche le bord.
- Allonge du bras : ne pas la déduire de la profondeur du gant ; prendre la flexion du coude vue par le réseau, puis placer la main sur la ligne de visée. Sinon un direct vers la caméra reste plié et passe pour un uppercut.
- Épaules soudées au buste : la main tendue tombe 8 cm trop bas. Les clavicules doivent suivre l'image (38° au plus).
- Pieds : un pied est posé ou en déplacement, avec un ancrage par appui ; un mélange image par image le fait sauter. Son orientation vient du contact talon et pointe avec le sol, pas de la profondeur du réseau.
- Main cachée que le réseau laisse pendre hors du corps : la remplacer par la garde vue juste avant et juste après.
- Inclinaison du téléphone : dans une pièce à motifs (papier peint, plancher), les lignes trompent le calcul (20° d'erreur vus). Si `s3_camera` affiche « ATTENTION », l'inclinaison est supposée nulle : le signaler.
- Vidéo réelle dans le coin (app, `sync`) : sur téléphone un saut dans la vidéo prend du temps, et un nouveau saut annule le précédent. Un seul saut à la fois, la 3D attend la vidéo au départ, les petits écarts se rattrapent par la vitesse ; `play()` est appelé dans le geste de l'utilisateur.
- Son (app, `sound.js`) : les iPhone récents enregistrent une piste AAC et une piste spatiale (apac) ; on extrait l'AAC du .mov, sinon le navigateur peut tout refuser. Son illisible : la page le dit, et `boxing.find` garde les coups dont le gant arrive au sac. Un coup se cale sur le bruit le plus proche de l'arrivée du gant, pas sur la chaîne qui claque ensuite.
- Impacts (app, `boxing.contact`) : les phalanges touchent la surface, poing selon sa normale. `strike` cherche contact, coude et poignet (22° au plus) ; une correction en profondeur coûte peu, une correction visible à l'image coûte cher ; `fitDistance` cale la distance du sac sur l'ensemble des coups. Contrôle : `tests/mesure_impacts.js` (angle attendu sous 5°, pénétration 1 cm). La chaîne Python (scripts/) garde l'ancien contact, au plus près seulement.
- Anny : `gender` vaut 0 pour un homme et 1 pour une femme (l'inverse de MakeHuman). Regarder le mannequin rendu après tout changement de gabarit : vêtements moulants, visage lisse et taille fine le font passer pour une femme même avec `gender=0`.
- Mouvements saccadés : regarder des images qui se suivent, vues de dessus comprises, pas seulement des poses isolées. La profondeur de la main tremble bien plus que sa position à l'image : la lisser davantage, garder l'allonge donnée par le coude, et ne lisser fort que les mains lentes.
