/* Tous les réglages du mode combat, rangés par thème. C'est le seul fichier à ouvrir pour changer un
   comportement ; les briques lisent ici, sous le même nom (chercher LUNGE donne les deux).
   Unités : s, m, degrés, part de 0 à 1. « + » dit ce qui se passe quand la valeur monte.
   Après un changement : npm test, puis node outils/combat/niveaux.js 8 pour revoir l'équilibre.
   Les réglages de la séance avec le coach sont dans reglages_coach.js. Les phrases restent à côté de ce
   qui les dit : commentaire.js, arbitre.js (Annonce), etalon.js. */
(function (g) {
  g.REGLAGES = {
    /* ---- Les quatre niveaux : Facile, Normal, Difficile, Expert ----
       Réglés sur des combats simulés (niveaux.js) et sur deux combats réels rejoués.
       wait    pause entre deux attaques, multipliée par celle du style. + : il attaque moins souvent
       warn    vitesse du départ de son premier coup, 1 = vraie. + : on le voit moins venir
       series  coups d'affilée au plus. + : enchaînements plus longs
       save    part des coups qu'il aurait pris et qu'il arrête. + : plus dur à toucher
       hard    poids de ses coups. + : tu perds plus de vie
       soft    poids des tiens sur lui. + : il perd plus de vie
       eye     attention à ta garde. + : il vise mieux ce que tu laisses ouvert
       lungs   vitesse à laquelle il reprend son souffle. + : il se fatigue moins
       mind    part de ce qu'il voit dont il se sert (coups répétés, esquives). + : il s'adapte plus */
    niveaux: [
      { wait: 1, warn: 0.5, series: 3.2, save: 0, hard: 0.7, soft: 0.85, eye: 0, lungs: 1, mind: 0.25 },
      {
        wait: 0.75,
        warn: 0.58,
        series: 3.5,
        save: 0.2,
        hard: 0.7,
        soft: 0.56,
        eye: 0.3,
        lungs: 1.5,
        mind: 0.55,
      },
      { wait: 0.5, warn: 0.7, series: 4, save: 0.4, hard: 0.8, soft: 0.44, eye: 0.6, lungs: 1.8, mind: 0.8 },
      { wait: 0.3, warn: 0.85, series: 5, save: 0.6, hard: 1, soft: 0.38, eye: 1, lungs: 2.2, mind: 1 },
    ],

    /* ---- Les styles d'adversaire ---- (en ajouter un : docs/ARCHITECTURE.md)
       name, say, tip  nom, ce qu'on en dit au choix, conseil donné à la fin
       keep    [distance qu'il aime, m ; hasard ajouté]. + : il reste plus loin
       side    part de déplacement de côté. + : il tourne plus
       feet    vitesse pour prendre sa distance, m/s
       wait, series, pow, warn  multiplient ceux du niveau (pow : force de ses coups)
       mix     parts de directs, crochets, uppercuts
       body    envie de viser le corps. + : plus de coups au ventre
       guard, dodge  multiplient ses blocages et ses esquives
       back    envie de répondre après ton coup. + : il contre plus
       leave   s passées au loin après une attaque */
    styles: {
      complet: {
        name: 'Complet',
        say: 'Il fait de tout.',
        tip: 'Varie tes coups, il les apprend.',
        keep: [1.15, 0.12],
        side: 0.35,
        feet: 0.5,
        wait: 1,
        series: 1,
        mix: [0.62, 0.24, 0.14],
        body: 1,
        pow: 1,
        warn: 1,
        guard: 1,
        dodge: 1,
        back: 0.45,
        leave: 0,
      },
      mobile: {
        name: 'Mobile',
        say: 'Il tourne, pique et repart.',
        tip: 'Avance sur lui et frappe au corps.',
        keep: [1.45, 0.15],
        side: 0.75,
        feet: 1,
        wait: 0.8,
        series: 0.7,
        mix: [0.82, 0.13, 0.05],
        body: 0.6,
        pow: 1.15,
        warn: 1.05,
        guard: 0.8,
        dodge: 1.4,
        back: 0.3,
        leave: 1,
      },
      pression: {
        name: 'Pression',
        say: 'Il avance et enchaîne de près.',
        tip: 'Garde haute, coudes serrés, puis frappe quand il s’arrête.',
        keep: [1.02, 0.08],
        side: 0.15,
        feet: 0.6,
        wait: 0.7,
        series: 1.35,
        mix: [0.38, 0.37, 0.25],
        body: 1.8,
        pow: 0.95,
        warn: 1,
        guard: 1.2,
        dodge: 0.4,
        back: 0.2,
        leave: 0,
      },
      contreur: {
        name: 'Contreur',
        say: 'Il attend ton coup pour répondre.',
        tip: 'Frappe court et reviens vite en garde.',
        keep: [1.25, 0.15],
        side: 0.3,
        feet: 0.6,
        wait: 1.7,
        series: 0.8,
        mix: [0.55, 0.3, 0.15],
        body: 0.8,
        pow: 1.1,
        warn: 1.05,
        guard: 1,
        dodge: 1.6,
        back: 1,
        leave: 0.3,
      },
      puncheur: {
        name: 'Puncheur',
        say: 'Peu de coups, mais très lourds.',
        tip: 'Esquive son gros coup, puis frappe.',
        keep: [1.2, 0.12],
        side: 0.2,
        feet: 0.4,
        wait: 1.35,
        series: 0.45,
        mix: [0.42, 0.42, 0.16],
        body: 1,
        pow: 1.5,
        warn: 0.88,
        guard: 1,
        dodge: 0.5,
        back: 0.35,
        leave: 0,
      },
    },

    /* ---- L'adversaire conseillé (conseil.js) ----
       Un thème ressort s'il dépasse STRONG : 1 = juste à la limite de ce qui est bien.
       style   l'adversaire qui fait travailler ce thème
       faults  défauts de la séance comptés, et rate : par minute, la limite
       guard   % de garde haute en séance, la limite
       good    part réussie en combat, la limite (calculs : WELL dans conseil.js). Sept vrais combats :
               garde 0,43 à 0,73, esquive 0,22 à 0,68, retour 0,78 à 0,93
       why, goal  ce qu'on lit au choix, et après le combat */
    conseil: {
      THEMES: {
        garde: {
          style: 'pression',
          faults: /^(guard|elbow|shell)/,
          rate: 1.2,
          guard: 80,
          good: 0.5,
          why: 'À travailler : ta garde. Il avance et t’oblige à la tenir.',
          goal: 'coups arrêtés par ta garde',
        },
        esquive: {
          style: 'puncheur',
          faults: /^(slip|under)/,
          rate: 0.8,
          good: 0.3,
          why: 'À travailler : l’esquive. Ses coups sont lourds, mais tu les vois venir.',
          goal: 'coups esquivés',
        },
        retour: {
          style: 'contreur',
          faults: /^(drop|slow)/,
          rate: 0.8,
          good: 0.8,
          why: 'À travailler : le retour en garde. Il répond dès que tu as frappé.',
          goal: 'tes coups restés sans réponse',
        },
        distance: {
          style: 'mobile',
          faults: /^(narrow|wide|load|knees|weight)/,
          rate: 1.2,
          good: 0.8,
          why: 'À travailler : tes jambes. Il tourne, à toi de le suivre.',
          goal: 'tes coups donnés à bonne distance',
        },
        variete: {
          style: 'complet',
          good: 0.8,
          why: 'À travailler : la variété. Il apprend les coups que tu répètes.',
          goal: 'tes coups qu’il n’a pas vus venir',
        },
      },
      STRONG: 1,
      LAST: 6, // séances et combats regardés
      FADE: 0.7, // poids de chacun par rapport au suivant. + : les anciens comptent plus
      LESSON: 45, // s de travail sous lesquelles une séance ne dit rien
      PUNCHES: 8, // coups sous lesquels un combat ne dit rien
      BACK: 1.1, // s : un coup reçu si vite après le tien est une réponse
      // rien ne ressort : l'adversaire qui va avec le style de ton coach
      COACH: {
        classique: 'complet',
        distance: 'pression',
        pression: 'mobile',
        contre: 'pression',
        peekaboo: 'mobile',
      },
      // dit par le coach avant le combat (phrases enregistrées : README)
      ORDERS: {
        pression: 'Il va avancer sur toi. Garde haute, coudes serrés.',
        puncheur: 'Il frappe lourd. Bouge la tête, puis réponds.',
        contreur: 'Il attend tes coups. Frappe, et reviens vite en garde.',
        mobile: 'Il va tourner. Avance, et suis-le avec tes jambes.',
        complet: 'Il apprend tes coups. Change-les à chaque fois.',
      },
    },

    /* ---- Ce qu'il retient et comment il réagit (adversaire.js) ---- */
    reaction: {
      // s pendant lesquelles il n'arrête rien après une esquive (esquive, lecture et coup doivent y tenir). +
      // : contre plus facile
      OPEN: 1,
      BURST: 1.6, // s : tes coups de cette durée forment une rafale
      END: 0.45, // s sans coup : la rafale est finie, il peut répondre
      HAB: 0.82, // mémoire de tes coups. + : il se souvient plus longtemps de ce que tu répètes
      REST: [0.33, 0.5], // souffle sous lequel il se repose, et au-dessus duquel il repart
      WEAK: 0.22, // ton souffle sous lequel il vient te presser
    },

    /* ---- Endurance (souffle.js), de 0 à 1, la même règle pour les deux ----
       Un coup toutes les deux secondes se tient toujours, un par seconde environ 40 s. */
    endurance: {
      BACK: 0.065, // souffle repris par seconde. + : on récupère plus vite
      HOLD: 0.8, // s après un coup pendant lesquelles on récupère mal
      BUSY: 0.3, // part de récupération pendant ce temps
      UP: 0.25, // souffle à retrouver pour ne plus être à bout. + : plus long à revenir
      PUNCH: 0.036, // coût d'un coup, quelle que soit sa force
      FORCE: 0.018, // coût en plus selon sa force
      AIR: 0.015, // coût en plus s'il ne touche rien
      // au-delà de 3 coups en 2 s, chaque coup de trop coûte 35 % de plus
      RUSH: { free: 3, span: 2, more: 0.35 },
      // souffle perdu en recevant un coup à la tête, au corps, bloqué
      TAKEN: { head: 0.065, body: 0.085, block: 0.03 },
      // force des coups : low + gain x souffle ; à bout : dazed - dark x noir
      POWER: { low: 0.5, gain: 0.5, dazed: 0.2, dark: 0.15 },
      HURT: { most: 1.6, less: 0.6 }, // vie perdue par coup reçu : most - less x souffle
      // à bout, vitesse à laquelle tout devient noir si on insiste, et s'éclaircit
      DARK: { up: 5, down: 0.3 },
    },

    /* ---- Coups et vie, 100 points au départ (combat.js) ---- */
    coups: {
      // points perdus pour un coup de force 1. Au corps, c'est surtout le souffle qui part
      LIFE: { head: 4, body: 2.6, block: 0.6 },
      BLOCKED: 0.28, // part de la force qui passe quand le coup est bloqué
      HAND: [0.8, 1.15], // force de la main avant (gauche) et de la main arrière
      COUNTER: 1.25, // force d'un coup donné juste après une esquive
      STUN: 0.35, // s pendant lesquelles un gros coup arrête l'adversaire
    },

    /* ---- Distances, pas et esquives de la personne (combat.js), m et s ---- */
    deplacement: {
      FAR: 1.75, // au-delà, ton coup est « trop loin »
      NEAR: 0.98, // les deux corps ne se rapprochent pas plus
      ROPES: 2.1, // demi-côté du ring
      TOUCH: 0.12, // s entre ton coup lu et son arrivée : l'autre a ce temps pour esquiver ou bloquer
      LUNGE: 1.8, // m/s : pas vers l'autre quand tu frappes. Sans limite, le mannequin sautait de 50 cm

      RUSH: 18, // m/s² : prise de vitesse de ce pas
      COME: 0.8, // m/s : l'autre fait le reste du chemin
      // s d'attente de plus avant l'impact : la hauteur d'un uppercut se lit en fin de course
      WAIT: { d: 0, c: 0, u: 0.06 },
      LATE: 0.12, // s d'attente au plus d'un bras plié encore trop loin
      GUARD: 0.12, // m : ton coup passe à moins de cela de ses bras quand il se protège : bloqué, pas raté
      SLIP: 0.1, // m : la tête doit bouger d'autant pour esquiver un coup à la tête. + : esquive plus dure
      ASIDE: 0.085, // m : le tronc, pour esquiver un coup au corps
      BACK: 0.2, // m : le pas en arrière qui esquive
      PACE: 1.8, // m/s : le mannequin suit ton vrai pas
      LATER: 0.45, // s avant que l'autre suive ton pas en arrière. + : reculer protège plus longtemps
      // m : distance des coudes ou avant-bras qui bloque un coup au corps. + : blocage plus facile
      BELLY: 0.08,
      FACE: 0.1, // m : la même, gants et avant-bras devant la tête
    },

    /* ---- Lecture des gestes par la caméra (joueur.js) ----
       Réglé sur trois combats et deux étalonnages filmés les 29 et 30/12/2026 : ne changer qu'en relisant
       ces films (local/combats/note.js). Longueurs de bras : 1 = bras tendu. */
    lecture: {
      ON: 0.6, // sûreté du réseau pour annoncer un coup. + : moins de coups inventés, plus de coups manqués
      OFF: 0.25, // sûreté sous laquelle le coup est fini
      FIX: 0.2, // s pendant lesquelles le type du coup peut encore être corrigé
      // bras : plus ouvert que cela, ce n'est pas un crochet (vrais crochets 0,71 à 0,75, directs 0,88 à
      // 0,98). Plus bas, des crochets longs sont perdus
      LONG: 0.9,
      AHEAD: 40, // degrés : un bras tendu qui pointe plus de côté est un crochet qui se prépare
      // et seulement si le réseau a pensé à un direct au moins autant (films : directs 0,15 et plus, crochets
      // 0,04 et moins). + : plus de crochets, mais des directs lus crochets
      DOUBT: 0.1,
      SLOW: 1.4, // bras/s : plus lent, c'est une main qui bouge (vrais coups 2,7 et plus, faux 2,4 et moins)
      // s entre deux lectures : plus elles sont espacées, plus un vrai coup paraît lent ; à partir de la
      // seconde, rien n'est refusé
      SPARSE: [0.075, 0.14],
      JUDGE: 0.125, // s laissées pour juger cette vitesse, avant que le combat compte le coup
      AGAIN: 0.42, // s : le même bras plus tôt que cela revient, il ne frappe pas (sauf deux directs)
      // m sous l'épaule habituelle : coup au corps. Filmé : au corps -0,10 à -0,33, à la tête -0,05 et plus
      // m : le poing arrive plus bas que cela sous les épaules, coup au corps. + : plus de coups au corps
      BODY: { d: -0.06, c: -0.12, u: -0.1 },
      // la même chose sans le réseau :
      DEEP: { d: -0.12, c: -0.15, u: -0.06 },
      // m : baissé de tant, la hauteur du bras compte (rien au premier nombre, tout au second)
      SINK: [0.25, 0.32],
      AIMS: 0.28, // s pendant lesquelles cette hauteur est regardée
      GO: 0.57, // sans réseau seulement. Bras : garde 0,35 à 0,45, esquives sous 0,55, coups 0,7 à 0,9
      SAFE: 0.52, // sans réseau : bras replié
      BACK: 0.11, // sans réseau : retour qui finit le coup
    },

    /* ---- Baissé, penché ou plus loin ? (posture.js) ---- */
    posture: {
      STAND: 20, // s : sa taille debout est cherchée sur cette durée
      // debout : plus grand que cette part des images. + : une garde plus basse compte comme baissée
      UPRIGHT: 0.7,
      USUAL: 7, // s : sa distance habituelle est apprise sur cette durée
      SOON: 5, // lectures pour mesurer un pas en avant ou en arrière. + : plus calme, mais en retard
      FEET: 1.1, // chevilles plus bas que cela, en hauteurs d'image : trop devinées, le buste donne l'échelle
      FAR: 3, // m entre la caméra et lui, à peu près
      FLAT: 0.03, // raccourci du buste ignoré : c'est l'erreur de lecture
      LOW: 0.1, // m : baissé de cela, tout le raccourci du buste est pris pour un buste penché
      MOST: 0.5, // m : pas plus bas que cela
      BACKWARD: 0.07, // rad : buste en arrière au plus. De face, la profondeur du buste est mal lue
      BEND: 0.75, // rad : le mannequin ne se penche pas plus
      KNEES: 0.62, // m : hauteur la plus basse de ses hanches. Plus bas, un genou touche le sol
      HIPS: 0.3, // m : ses hanches reculent d'autant s'il se couche à plat, pour rester en équilibre
    },

    /* ---- Les esquives de l'adversaire (esquives.js) ----
       Vrais mouvements de tête de boxeurs, pris dans clips.bin (captures de Carnegie Mellon) : pas
       étiquetés « esquive » là-bas, choisis ici parce que la tête sort et revient sans coup ni pas */
    esquives: {
      // sorte (slip : de côté, roll : dessous, pull : en arrière), rang de la prise dans clips.json,
      // images du départ, de la tête au plus loin, du retour
      LIST: [
        ['slip', 2, 286, 296, 311],
        ['slip', 5, 243, 257, 275],
        ['slip', 2, 1141, 1155, 1167],
        ['slip', 2, 506, 514, 523],
        ['slip', 3, 282, 292, 304],
        ['roll', 4, 557, 566, 581],
        ['roll', 1, 186, 199, 215],
        ['roll', 3, 608, 616, 627],
        ['roll', 0, 347, 360, 378],
        ['roll', 3, 1042, 1055, 1073],
        ['pull', 1, 452, 463, 481],
        ['pull', 4, 1314, 1323, 1338],
        ['pull', 2, 1264, 1276, 1288],
      ],
      HEAD: { slip: 0.3, roll: 0.34, pull: 0.32 }, // m, trajet de la tête. + : esquive plus ample
      MORE: 1.8, // un enregistrement n'est pas agrandi ni réduit plus que cela
      ARMS: 0.5, // 0 : les bras suivent le buste ; 1 : ils font tout le geste enregistré
      HOME: 0.4, // part du retour après laquelle il rejoint le mouvement du combat
    },

    /* ---- Entre deux lectures de la caméra (suivi.js) ----
       17 façons comparées sur 4 combats filmés : moins d'à-coups ET moins de retard qu'un simple lissage */
    suivi: {
      BODY: [25, 0.8], // tête, bassin, buste : force du ressort (1/s), part de la vitesse prolongée
      ARMS: [30, 0.5], // bras. + de force : plus vif, plus saccadé
      HOLD: 0.12, // s : un mouvement n'est pas prolongé plus longtemps
      FADE: 0.2, // s : puis il revient à ce qui a été lu
    },

    /* ---- Les jambes sous le corps qui bouge (appuis.js) ----
       256 esquives filmées : la tête sort de 20 cm, le bassin de 6 seulement, les pieds restent */
    appuis: {
      TILT: 0.6, // rad : le buste ne se plie pas plus sur le côté
      NECK: 0.35, // part de cette flexion que le cou redresse
      FULL: 0.24, // m : tête sortie d'autant, tout le poids est sur une jambe
      CALM: 0.3, // part du poids déplacé sans que l'autre talon bouge
      ROLL: 0.14, // rad : la hanche de la jambe qui porte descend
      FOLLOW: 0.35, // part de la rotation des épaules que suit le bassin
      TWIST: 0.5, // rad, au plus
      HEEL: 0.6, // rad : talon levé de l'autre pied
      SOLE: 0.085, // m : hauteur de la cheville, pied à plat
      // pieds de la personne : plantés, ils ne font un pas que si le corps s'en éloigne
      AWAY: 0.11, // m, d'autant. + : il piétine moins, mais traîne
      AROUND: 0.2, // m pour un radian de travers
      STEP: 0.2, // s, durée d'un pas
      LIFT: 0.05, // m, hauteur du pied pendant le pas
      WIDE: [0.24, 0.62], // m, écart des pieds de côté, lu sur lui
      DEEP: 0.32, // m, écart en profondeur au plus : la caméra de face le lit mal
      USUAL: [0.36, 0.24], // m, de côté et en profondeur, tant que ses pieds ne sont pas vus
      OUT: [0.2, 0.55], // rad, pointe vers l'extérieur : pied avant, pied arrière
      // un coup part du sol : rotation du bassin (rad) selon le coup. d : direct avant, D : arrière,
      // c : crochet, u : uppercut
      DRIVE: { d: 0.1, D: 0.42, c: 0.42, u: 0.32 },
      PIVOT: 1.5, // le pied du même côté tourne sur sa pointe, d'autant de fois cette rotation
      PUSH: 0.7, // part du poids qui passe sur l'autre jambe
      QUICK: 0.03, // s : le bassin part avant l'épaule. + : plus mou
      BREATH: [0.006, 1.2], // m et fois par seconde : il respire sur ses genoux quand il ne bouge pas
      SOFT: 0.09, // s : le poids passe d'une jambe à l'autre. + : plus lourd
    },

    /* ---- Vers où il frappe : il vise souvent l'adversaire à l'écran, pas la caméra (joueur.js), degrés
       ---- */
    axe: {
      NEED: 3, // directs pour apprendre l'axe ; deux suffisent s'ils sont d'accord
      AGREE: 25, // écart accepté entre ces deux-là
      KEEP: 8, // directs gardés en mémoire
      TURN: 25, // degrés par seconde : lentement, sinon la mémoire du réseau saute
      WAY: 80, // axe le plus de côté accepté
    },

    /* ---- Où le coup touche l'autre (cible.js) : m, contre les épaules et le milieu du corps ---- */
    cible: {
      // plus bas : menton ou joue ; plus haut : œil ou nez. Réglé pour partager en trois les coups filmés
      MOUTH: { d: 0.07, c: 0.07, u: 0.1 },
      EYES: { d: 0.18, c: 0.09, u: 0.12 },
      SIDE: 0.05, // écart avec son côté habituel : à côté du nez. La lecture se trompe d'environ 4 cm
      USUAL: { d: 0.14, c: 0.08, u: 0.13 }, // côté habituel tant qu'on ne le connaît pas
      KEEP: 8, // coups gardés pour connaître son côté habituel
      BELLY: { at: -0.3, down: 0.06, up: 0.12 }, // hauteur du ventre, et jusqu'où viser autour
      FLANK: 0.09, // crochet au corps : sur le côté. Du gauche, c'est le foie
      WIDE: 0.06, // direct ou uppercut au corps : écart de côté au plus
    },

    /* ---- Force d'un coup : vitesse x rotation x pieds (joueur.js). Un repère de jeu ---- */
    force: {
      // base + gain x bras/s ; 1 bras/s pousse, 3 et plus frappe
      SPEED: { base: 0.4, gain: 0.22, min: 0.5, max: 1.3 },
      // degrés d'épaules d'un bon direct, crochet, uppercut. + : plus dur d'avoir toute la force
      FULL: { d: 40, c: 45, u: 24 },
      // écart des pieds en largeurs d'épaules : nul, bon de 0,95 à 1,8, nul (filmé : garde 1, coups 1 à 1,7)
      WIDE: [0.65, 0.95, 1.8, 2.3],
      TURN: { base: 0.6, gain: 0.6 }, // part de la rotation
      FEET: { base: 0.65, gain: 0.35 }, // part des pieds
      LIMIT: [0.25, 1.55], // force la plus faible et la plus grande
    },

    /* ---- Début, pauses et fin du combat (arbitre.js) ---- */
    /* cadrage.js. Neuf combats filmés : tête à 0,30 à 0,40 de la hauteur ; chevilles à 0,89 à 0,96, ou
       coupées à 1,01 à 1,10 dans cinq d'entre eux. Vraies images assombries : image à 62, 2 % des poings
       mal placés ; à 36, 11 % ; à 26, 51 %. Contre-jour : 5 % au pire, rien n'est dit */
    cadrage: {
      EDGE: 0.99, // part de la hauteur où une cheville est encore dans l'image
      FOOT: 0.95, // où les chevilles devraient être une fois le téléphone incliné
      ROOM: 0.06, // part de la hauteur à laisser alors au-dessus de la tête
      DARK: 40, // clarté moyenne de l'image, sur 255, sous laquelle il fait trop sombre. + : le dit plus tôt
      WAIT: 15, // s laissées pour corriger avant de commencer quand même (petite pièce)
      PACE: 8, // lectures/s quand rien ne se joue (placement, repos) : le téléphone chauffe moins
    },
    depart: {
      ROUND: 120, // s de combat
      // degrés : épaules de face au moins à cela près (un boxeur se tient vers 30, 40 vus). + : départ
      // accepté plus de côté
      SIDE: 58,
      // m, poings contre la hauteur des épaules. Cinq départs filmés : 0 à 0,07 en garde, -0,48 bras ballants
      HIGH: -0.17,
      BENT: 0.78, // bras plié en garde : 0,32 à 0,59 filmés, 0,95 bras ballants
      STILL: 0.8, // s à tenir en garde avant le décompte
      COUNT: 3, // s de décompte
      DROP: 0.5, // s de garde baissée qui arrêtent le décompte
      UNSEEN: 0.6, // s sans être vu qui arrêtent le décompte
      LOST: 0.8, // s sans être vu qui mettent le combat en attente
      AGAIN: 8, // s avant que la voix répète un conseil de placement
      POINTS: 3, // points de vie d'écart pour gagner aux points ; en dessous, match nul
    },

    /* ---- Le coach pendant le combat (commentaire.js), s ---- */
    coach: {
      GAP: 1.6, // silence entre deux phrases. + : il parle moins
      PRAISE: 4.5, // entre deux félicitations
      ADVICE: 9, // entre deux conseils
      SAME: 28, // avant de redire le même conseil
      FRESH: 0.5, // une félicitation plus tardive que cela n'est pas dite
      GOOD: 0.75, // force d'un coup qui mérite une félicitation. + : plus exigeant
      LOW: 1.2, // garde basse tolérée avant « Remonte ta garde »
      IDLE: 7, // sans coup avant « Allez, on frappe »
      DANGER: 25, // points de vie sous lesquels il dit de se protéger
      ASIDE: 60, // degrés de côté avant « Tourne-toi vers le téléphone »
    },

    /* ---- Sparring guidé (sparring.js) ----
       Les séries et les esquives demandées sont celles de la séance : reglages_coach.js, series.
       LEVELS, niveaux 1, 2, 3 (Facile, Normal, Difficile et Expert) :
       late, per  s laissées pour chaque geste. + : plus de temps
       gap        s entre deux consignes
       redo       une série manquée est redemandée une fois */
    sparring: {
      ROUNDS: 3,
      WORK: 120, // s d'un round
      REST: 30, // s de repos entre deux rounds
      FREE: 35, // s d'échange libre à la fin de chaque round
      DODGES: [0.2, 0.6, 0.45], // part des consignes avec une esquive, round après round
      STRIKE: 0.6, // s entre la fin de la consigne et le départ du coup à esquiver
      ARRIVE: [0.95, 1.25], // s que met ce coup pour arriver. + : plus facile à esquiver
      DODGE: 2.6, // s attendues au plus pour ce coup
      PRAISE: 0.45, // part des séries réussies félicitées
      BLOWS: { mild: 0.4, floor: 25 }, // poids des coups ; vie sous laquelle on ne descend pas
      LEVELS: {
        // filmé le 31/12/2026 au niveau 2 : premier coup 0,7 à 2,5 s après la fin de la phrase
        1: { late: 2.6, per: 0.9, gap: 2.2, redo: true },
        2: { late: 2.4, per: 0.7, gap: 1.2, redo: true },
        3: { late: 1.6, per: 0.55, gap: 0.5, redo: false },
      },
    },

    /* ---- Étalonnage (etalon.js), s ---- */
    etalonnage: {
      ROUND: 600, // s au plus, puis tout s'arrête
      EACH: 3, // coups demandés de chaque sorte (six sortes)
      SAY: 2.6, // laissées à la voix avant le bip
      WAIT: 2.6, // pour frapper
      BACK: 1, // pour revenir en garde
      AGAIN: 2, // nouvelles demandes quand un coup n'est pas vu
      EARLY: 0.5, // un coup donné sur la voix est accepté après ce temps
    },

    /* ---- Le K.-O. au ralenti (ralenti.js) ----
       from, to  s autour du coup ; slow, on  vitesse loin du coup et sur le coup (1 = vraie)
       side      place de la caméra autour des boxeurs, degrés, 0 = de côté ; far  distance, m
       near      0 à 1, rapprochement sur le coup ; h  hauteur, m */
    ralenti: {
      KEEP: 5, // s de combat gardées
      FALLING: 0.35, // vitesse de la chute avant les ralentis
      SHOTS: [
        {
          name: 'Ralenti',
          from: -0.75,
          to: 0.75,
          slow: 0.5,
          on: 0.14,
          side: 20,
          far: 2.7,
          near: 0.55,
          h: 1.62,
        },
        {
          name: 'Autre angle',
          from: -0.4,
          to: 0.4,
          slow: 0.3,
          on: 0.1,
          side: 214,
          far: 2.1,
          near: 0.75,
          h: 1.75,
        },
        {
          name: 'La chute',
          from: -0.25,
          to: 1.55,
          slow: 0.5,
          on: 0.3,
          side: -38,
          far: 3.6,
          near: 0.15,
          h: 0.95,
        },
      ],
    },

    /* ---- Couleurs (tenue.js, ring.js) ---- */
    couleurs: {
      /* « Rouge contre bleu » : la personne, puis l'autre. bare : torse nu ;
         shoe, trim : chaussures, lacets (jamais lus par la caméra) */
      LOOKS: [
        {
          skin: '#c7987b',
          top: '#a02a2e',
          short: '#8f1d22',
          glove: '#c2262c',
          hair: '#33261d',
          shoe: '#e6e8ec',
          trim: '#8f1d22',
        },
        {
          skin: '#8f6247',
          top: '#22498f',
          short: '#17346e',
          glove: '#2358c4',
          hair: '#15100d',
          bare: true,
          shoe: '#17191e',
          trim: '#e8eaee',
        },
      ],
      // peaux possibles, de claire à foncée
      SKINS: ['#e6b998', '#d3a07e', '#bd8763', '#9a6a4a', '#7a5138', '#573824'],
      HAIRS: { light: '#33261d', dark: '#15100d' },
      ENOUGH: 6, // lectures avant d'habiller le mannequin. + : plus sûr, plus tard
      KEEP: 40, // lectures gardées
      // torse nu si le buste a la couleur du visage : écart de teinte (degrés), de vivacité, et clarté du
      // buste sur celle du visage. Dans le doute, un tee-shirt
      BARE: { hue: 9, sat: 0.16, light: [0.65, 1.35] },
      WHITE: 205, // ce qui est clair dans une pièce, sur 255. + : couleurs plus claires
      TINT: 0.8, // part de la teinte de la lampe retirée
    },

    /* ---- Bruits et public (bruits.js, arene.js), 0 à 1 ---- */
    sons: {
      HALL: 0.16, // écho de la salle derrière chaque coup
      // public : au calme, en plus quand ça chauffe, part gardée quand le coach parle
      CROWD: { quiet: 0.07, hot: 0.3, hush: 0.4 },
      PLACE: 0.15, // coups un peu à gauche ou à droite
      // m : s'il te manque moins que cela d'allonge, le bruit de ton coup part dès que le poing arrive, sans
      // attendre la fin du pas vers l'autre (0,07 à 0,18 s gagnées). + : plus de coups en avance, mais plus
      // de bruits pour un coup finalement raté (trois films : 1 sur 25 à 0,4 ; 1 sur 8 sans limite).
      // 0 : jamais
      SOON: 0.4,
      // s entre deux clameurs, puis leur volume
      CHEER: { every: 3.5, mine: 0.55, his: 0.7, start: 0.5, ko: 0.9, points: 0.7 },
    },

    /* ---- L'entrée de l'adversaire, avant le combat (entree.js, allee.js) ----
       mètres et secondes ; z : du ring (0) vers le tunnel. Plans : de, à = début et fin du mouvement de la
       caméra, [côté, hauteur du sol, avant ou arrière] */
    entree: {
      FLOOR: -0.5, // sol de la salle, sous le ring
      DOOR: { at: 8.25, wide: 1.4, high: 2.2, deep: 3.6 }, // la porte du tunnel
      START: 10.9, // d'où il part
      PACE: 0.88, // vitesse de la marche filmée (1,4 m/s). + : plus pressé
      STANCE: 0.105, // rad, chaque jambe écartée de la ligne du milieu. + : pas plus large
      TOES: 0.14, // rad, pointes de pieds ouvertes
      ARMS: 0.2, // rad, bras décollés du corps
      ROUND: [0.1, 0.12, 0.2], // m, détour des gants devant le ventre : vers le milieu, bas, devant
      ELBOW: [0.3, 0.3], // m, et des coudes : vers l'extérieur, vers le bas. Jamais dans le dos ni en ailes
      SWAY: 0.07, // rad, épaules portées sur la jambe d'appui
      LEAN: 0.1, // rad, buste penché en avant
      BOW: 0.2, // rad, tête baissée sous la capuche
      // coups lâchés dans le vide en marchant : s après le départ, durée, prise de boxe (rang dans
      // clips.json) et image où elle commence
      BLOWS: [
        { at: 0.9, long: 2, take: 1, from: 512 },
        { at: 3.5, long: 1.7, take: 1, from: 212 },
      ],
      SMOKE: 1, // épaisseur de la fumée. 0 : aucune
      BEAMS: 1, // force des faisceaux des projecteurs. 0 : aucun
      FRONT: {
        long: 3.3, // durée du plan
        fov: [60, 42], // degrés, écran debout puis couché. + : plus large
        from: [
          [0.42, 0.4, -7.1],
          [0.16, 0.72, -7.35],
        ],
        to: [
          [0, 1.3, 0],
          [0, 1.12, 0],
        ],
      },
      BEHIND: {
        long: 2.4,
        fov: [50, 38],
        from: [
          [0.55, 1.6, 2.8],
          [0.66, 1.95, 3],
        ],
        to: [
          [-0.22, 1.3, -3],
          [-0.2, 1.15, -3],
        ],
      },
      WIDE: 0.85, // écran couché : caméra plus près d'autant
      TITLE: [0.7, 5.6], // le nom du style se voit de là à là
      // en attendant : hauteur, hauteur visée, recul (écran debout, couché), va-et-vient (rad, s)
      RING: { h: 2.6, aim: 0.95, far: [1.55, 1.25], turn: 0.3, time: 14 },
      GLIDE: 1.7, // descente vers la vue du combat, plus courte que le décompte
    },

    /* ---- L'écran (arene.js) ---- */
    ecran: {
      ARROWS: 2, // la flèche d'esquive se voit aux niveaux plus bas que cela (0 Facile à 3 Expert)
      ARROW: 550, // ms d'affichage de la flèche
      WORD: 700, // ms d'affichage d'un mot
      ADVICE: 1700, // ms d'affichage d'un conseil
      SEEN: 0.5, // s : plus vieille, la dernière lecture ne compte plus
      FILM: 5, // lectures avant de lancer l'enregistrement : sur iPhone il coupe les images 2 à 4 s
      SLOW: 42, // images/s sous lesquelles l'image est allégée après trois secondes
      SHARP: [2, 1.5, 1.25, 1, 1], // finesse de l'image, de la meilleure à la plus légère
      CAMERA: { width: 1280, height: 720, rate: 30 }, // demandé au téléphone
      /* places de la caméra du ring, m, écran debout puis couché. back, off : derrière et à côté de la
         personne ;
         turn : radians depuis son dos ; far : distance ; h : hauteur */
      BACK: { back: [3, 2.25], off: [0.42, 0.62], h: 1.78, ahead: 0.55, look: 1.22 },
      QUARTER: { turn: [0.72, 0.92], far: [4.5, 3.25], h: 1.68 },
      SIDE: { far: [5.6, 3.7], h: 1.55 },
      LOOK: 1.05, // hauteur regardée
    },
  };
})(typeof window !== 'undefined' ? window : globalThis);
