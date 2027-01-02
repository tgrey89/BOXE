/* Les réglages de la séance avec le coach (session.js décide, eye.js regarde). Mêmes noms ici et dans le
   code. « + » dit ce qui se passe quand la valeur monte. Les phrases restent dans session.js, avec la liste
   de celles à enregistrer.
   Après un changement : npm test et npm run mesures, puis comparer les pourcentages d'avant et d'après. */
(function (g) {
  g.REGLAGES_COACH = {
    /* ---- Ce que l'œil appelle un coup, une esquive (eye.js) ---- */
    oeil: {
      // s regardées après un coup avant de le dire : c'est le retard du coach. + : plus sûr, plus tard
      AHEAD: 0.14,
      REACH: 0.11, // m que le poing doit parcourir. + : moins de coups inventés, plus de coups manqués
      SLIP: 9, // cm de la tête de côté, début d'une esquive
      DEEP: 9, // cm vers le bas, début d'une rotative
      // s entre le départ d'un coup dit par le réseau des gestes et le bras au plus long :
      // [au plus tôt, au plus tard]
      TOLD: [-0.1, 0.4],
      // m que le poing doit parcourir quand seul le réseau a vu le coup. + : moins de coups inventés
      MOVE: 0.08,
    },

    /* ---- Séries demandées ----
       a direct avant, b direct arrière ; majuscule : crochet ; u, v uppercut avant, arrière ; c, d directs
       au corps, avant et arrière ; C, D crochets au corps.
       Une série écrite deux fois sort deux fois plus souvent. Nouvelle série : l'enregistrer (README) */
    series: {
      BOOK: {
        1: ['a', 'b', 'ab', 'ab', 'ab', 'aa', 'aab', 'aba'],
        2: ['ab', 'aab', 'aba', 'abA', 'aA', 'Ab', 'bAb', 'abab', 'abAb', 'aabA', 'avA', 'abu', 'abC', 'ad'],
        3: [
          'abAb',
          'aabA',
          'aabAb',
          'bAb',
          'avA',
          'avAb',
          'vAb',
          'abub',
          'abuB',
          'abAv',
          'abaB',
          'ababA',
          'abABA',
          'abAvA',
          'abCb',
          'adA',
        ],
      },
      LAST: ['ab', 'abab', 'aab'], // les dix dernières secondes : directs seulement
      FIRST: ['a', 'b', 'a', 'b', 'ab'], // début du premier round au niveau 1
      /* le coach attaque ; une esquive finit toujours par un coup. e, f esquive vers la main avant, arrière ; r, t rotative qui finit de ce côté */
      DODGE: {
        1: ['ea', 'fb', 'ea', 'fb', 'ra', 'tb'],
        2: ['fb', 'eA', 'afb', 'tb', 'abtb', 'abArA'],
        3: ['afb', 'fbA', 'eAb', 'efb', 'abtb', 'abArA', 'abtbA'],
      },
      SHARE: 0.35, // part des annonces où le coach attaque
      OUTLINE: 12, // cm de la tête de côté pour réussir une esquive. + : plus exigeant
      UNDER: 10, // cm vers le bas pour réussir une rotative
    },

    /* ---- Rythme, niveaux 1, 2, 3 ----
       gap s de repos après une série ; wave séries d'affilée, puis rest s de repos : la place d'une
       correction
       late, per s laissées pour finir une série : fixes, puis par coup. + : plus de temps
       good part des séries réussies félicitées ; stop s de silence après une correction
       redo une série manquée est redemandée */
    rythme: {
      1: { gap: 2.6, wave: 1, rest: 0, late: 1.5, per: 0.8, good: 0.45, stop: 2.2, redo: true },
      2: { gap: 0.45, wave: 3, rest: 1.7, late: 1, per: 0.55, good: 0.15, stop: 0.6, redo: true },
      3: { gap: 0.15, wave: 5, rest: 1.6, late: 0.95, per: 0.5, good: 0.08, stop: 0.4, redo: false },
    },

    /* ---- Exigence souple, normale, stricte ----
       low   cm du poing sous le menton acceptés ; lean  degrés de l'avant-bras vers l'extérieur acceptés
             (simulé : coude serré 0 à 20, décollé 55 à 75 ; vrai boxeur en garde : 19 à 34)
       pace  multiplie le silence entre deux rappels du même défaut */
    exigence: {
      1: { low: 19, lean: 52, pace: 1.3 },
      2: { low: 14, lean: 44, pace: 1 },
      3: { low: 9, lean: 37, pace: 0.7 },
    },

    /* ---- Limites d'une bonne posture ---- */
    posture: {
      OUT: 9, // cm du coude hors de l'épaule
      WIDTH: [1.15, 2.45], // écart des pieds accepté, en largeurs d'épaules
      LOAD: [0.1, 0.85], // part du poids sur le pied avant acceptée
      KNEES: 13, // degrés de flexion au moins
      CALM: 28, // s entre deux « relâche les épaules » : un rappel, jamais un jugement
    },

    /* ---- Limites d'un bon coup. Coude : 180 = bras tendu ---- */
    coups: {
      SHORT: 120, // coude d'un direct trop court. + : plus exigeant
      LONG: 150, // coude au-delà duquel un crochet n'est plus plié
      LOW_ELBOW: -14, // cm du coude contre l'épaule au mieux d'un crochet
      OPEN: 130, // coude quand l'uppercut monte
      FLAT: 28, // degrés de son avant-bras à la fin
    },

    /* ---- Les styles de coach ---- (sources : docs/biblio/)
       name, say  nom et ce qu'on en dit au choix ; intro : dit au premier round ; tips : conseils donnés de
                  temps en temps, jamais un reproche
       BOOK, DODGE  ses séries, comme plus haut ; absentes : celles du classique
       share   part des annonces où le coach attaque
       tempo   multiplie les repos entre les séries. + : plus calme
       more    défauts qu'il reprend plus souvent : silence entre deux rappels multiplié par MORE
       teach   explication du direct avant au niveau 1 ; absente : celle du classique
       garde   sa garde, si elle n'est pas la classique :
         say, image   ce qu'il dit à la mise en garde, et le modèle montré (site/img/, outils/garde.js)
         low, lean    s'ajoutent à l'exigence choisie (cm, degrés). Négatif : plus strict
         WIDTH, KNEES remplacent ceux de posture
         BELT         la main avant a le droit d'être basse, jusqu'à tant de cm sous le menton ; plus bas,
                      elle pend. Mesuré en vrai : avant-bras au ventre 29 à 38, bras qui pend 76
       Une phrase ou une série nouvelle est à enregistrer (README) */
    MORE: 0.6,
    styles: {
      classique: {
        name: 'Classique',
        say: 'Un peu de tout, garde haute.',
        intro: '',
        tips: [],
        share: 0.35,
        tempo: 1,
        more: [],
      },
      distance: {
        name: 'Distance',
        say: 'Direct avant, peu de crochets, toujours en mouvement. Inspiré des écoles soviétique et cubaine.',
        intro: 'Style distance : touche de loin, et bouge.',
        tips: ['Touche, et bouge.', 'Tourne, ne reste pas en place.', 'Sors de côté, pas tout droit.'],
        BOOK: {
          1: ['a', 'aa', 'ab', 'ab', 'aab', 'aba'],
          2: ['aa', 'ab', 'aab', 'aba', 'ca', 'acb', 'abA'],
          3: ['aab', 'aaba', 'abab', 'acab', 'cab', 'aabA', 'abaB'],
        },
        DODGE: {
          1: ['ea', 'fb', 'ea', 'fb'],
          2: ['ea', 'fb', 'afb', 'aea', 'eab'],
          3: ['afb', 'eab', 'efb', 'aeab', 'abfb'],
        },
        share: 0.4,
        tempo: 1.15,
        more: ['slow', 'short'],
      },
      pression: {
        name: 'Pression',
        say: 'Séries longues, tête et corps, peu de repos. Inspiré de l’école mexicaine.',
        intro: 'Style pression : avance, enchaîne, et frappe au corps.',
        tips: ['Un pas à chaque coup.', 'Avance, mains hautes.', 'Change d’étage : tête, puis corps.'],
        BOOK: {
          1: ['ab', 'aab', 'bab', 'aba', 'ad', 'abd'],
          2: ['aab', 'bab', 'abA', 'abC', 'bAb', 'abD', 'Cb'],
          3: ['abAb', 'abCb', 'DAb', 'aabC', 'babA', 'babC', 'abDA', 'bAvA'],
        },
        DODGE: {
          1: ['ra', 'tb', 'fb'],
          2: ['tb', 'rA', 'abtb', 'abtD', 'fbA'],
          3: ['abtD', 'abArA', 'abtbA', 'fbAb', 'rAb'],
        },
        share: 0.3,
        tempo: 0.8,
        more: ['guard_L', 'guard_R', 'elbow_L', 'elbow_R', 'body'],
      },
      contre: {
        name: 'Contre',
        say: 'Main avant basse, esquive puis riposte courte. Garde dite Philly Shell.',
        intro: 'Style contre : laisse venir, esquive, et réponds.',
        tips: [
          'Laisse venir, puis réponds.',
          'Épaule avant devant le menton.',
          'Réponds court, puis replace-toi.',
        ],
        teach:
          'Le direct avant, avec ta main de devant : tends le bras, puis ramène l’avant-bras devant le ventre.',
        BOOK: {
          1: ['a', 'b', 'aa', 'ab', 'ab'],
          2: ['a', 'ab', 'aa', 'bA', 'av', 'ca', 'abA'],
          3: ['ab', 'aab', 'abA', 'bAb', 'avA', 'cab', 'vAb'],
        },
        DODGE: {
          1: ['fb', 'fb', 'ea', 'tb'],
          2: ['fb', 'fv', 'eA', 'afb', 'fbA', 'tb'],
          3: ['fbA', 'fvA', 'afb', 'afv', 'eAb', 'tbA'],
        },
        share: 0.6,
        tempo: 1.2,
        more: ['slip', 'under', 'shell'],
        garde: {
          say: 'Main arrière à la joue, avant-bras avant devant le ventre, épaule avant devant le menton.',
          image: 'garde_contre.webp',
          low: 0,
          lean: 0,
          BELT: 50,
        },
      },
      peekaboo: {
        name: 'Peek-a-boo',
        say: 'Poings sous les yeux, coudes serrés. Esquive, entre, et frappe de près.',
        intro: 'Style peek-a-boo : bouge la tête, entre, et frappe de près.',
        tips: [
          'Bouge la tête avant d’entrer.',
          'Les poings sous les yeux, les coudes contre les côtes.',
          'Reste bas sur tes jambes.',
        ],
        BOOK: {
          1: ['a', 'ab', 'ab', 'aab', 'ad'],
          2: ['ab', 'aA', 'Ab', 'abA', 'bA', 'Cb', 'abu', 'adA'],
          3: ['abA', 'bAvA', 'abCb', 'vAb', 'DAb', 'adA', 'abAv'],
        },
        DODGE: {
          1: ['ea', 'fb', 'ra', 'tb'],
          2: ['eA', 'efb', 'rA', 'tb', 'fbA'],
          3: ['efb', 'feA', 'efbA', 'rAb', 'tbA', 'efv'],
        },
        share: 0.5,
        tempo: 0.85,
        more: ['guard_L', 'guard_R', 'elbow_L', 'elbow_R', 'knees', 'slip'],
        garde: {
          say: 'Les deux poings sous les yeux, les coudes contre les côtes, les genoux pliés.',
          image: 'garde_peekaboo.webp',
          low: -6,
          lean: -4,
          WIDTH: [1, 2.45], // pieds presque côte à côte
          KNEES: 20,
        },
      },
    },

    /* ---- Apprendre un style ---- (lecons.js ; sources : docs/biblio/enseignements.md)
       PASS   pour réussir : part des séries vues justes, % du temps garde haute. + : plus exigeant
              (un coup bien donné n'est pas toujours vu : 77 à 92 % des séries justes sortent vertes)
       LEAST  séries jugées au moins ; WHOLE  part de la leçon à faire ; FEW  coups vus par série, au moins :
              en dessous, rien n'est jugé
       Une leçon : name, say, goal  ce qu'on lit ; mode, level, work (s), focus, dodge  comme une séance
         intro, teach, tips  dits au début, avant la cloche, puis tous les calm s
         BOOK, DODGE, share  ses séries ; hurry  repos entre les séries au début et à la fin (1 : le rythme
                             du niveau). + : plus calme
         pass  ce qui la valide : 'guard', 'time' (jamais notée) ou 'series' ; ring  faite dans le ring
       rival  style de l'adversaire de la dernière leçon */
    lecons: {
      PASS: { series: 0.6, guard: 80 },
      LEAST: 8,
      WHOLE: 0.8,
      FEW: 0.5,
      styles: {
        distance: {
          rival: 'pression',
          list: [
            {
              name: 'La garde',
              say: 'Prends la position et tiens-la, sans frapper.',
              goal: 'garde haute 80 % du temps',
              mode: 'libre',
              level: 1,
              work: 45,
              focus: 'guard',
              pass: 'guard',
              intro: 'Première leçon, la garde. Tiens la position, sans frapper.',
              teach: ['Pieds un peu plus larges que les épaules, genoux souples, menton rentré.'],
              tips: ['Respire, les mains restent hautes.', 'Les coudes devant les côtes, sans te crisper.'],
              calm: 13,
            },
            {
              name: 'Les déplacements',
              say: 'De petits pas, sans jamais croiser les pieds.',
              goal: 'aller au bout, rien n’est noté',
              mode: 'libre',
              level: 1,
              work: 60,
              focus: 'feet',
              pass: 'time',
              intro: 'Deuxième leçon, les déplacements. Bouge en gardant les mains hautes.',
              teach: [
                'Le pied le plus proche de la direction part en premier, l’autre suit.',
                'Ne croise jamais les pieds, et garde toujours le même écart.',
              ],
              tips: [
                'Avance, deux petits pas.',
                'Recule, puis sors de côté.',
                'Un pas à gauche.',
                'Un pas à droite.',
                'Rebondis doucement sur l’avant des pieds.',
              ],
              calm: 7,
            },
            {
              name: 'Les directs',
              say: 'Le direct avant et le direct arrière, lentement. Le mannequin te montre.',
              goal: '6 séries réussies sur 10',
              mode: 'guide',
              level: 1,
              work: 90,
              focus: 'punch',
              pass: 'series',
              intro: 'Troisième leçon, les directs. Lentement, le geste d’abord.',
              BOOK: ['a', 'aa', 'b', 'ab', 'a'],
            },
            {
              name: 'Les enchaînements',
              say: 'Les séries du style, avec des esquives, de plus en plus vite.',
              goal: '6 séries réussies sur 10',
              mode: 'guide',
              level: 2,
              work: 90,
              focus: 'all',
              dodge: true,
              pass: 'series',
              intro: 'Quatrième leçon, les enchaînements. Touche de loin, et le rythme va monter.',
              BOOK: ['aa', 'ab', 'aab', 'aba'],
              DODGE: ['ea', 'fb'],
              share: 0.35,
              hurry: [3, 0.8],
            },
            {
              name: 'Mise en pratique',
              say: 'Sparring contre un adversaire qui avance : garde-le à distance.',
              goal: '6 consignes réussies sur 10',
              pass: 'series',
              ring: true,
            },
          ],
        },
      },
    },

    /* ---- Coup vu en séance libre : un petit son et son nom à l'écran ---- */
    vu: {
      SHOW: 0.9, // s pendant lesquelles le nom du coup et l'anneau sur le poing restent affichés
      LOUD: 0.3, // force du bruit de gant, 1 : l'enregistrement tel quel. 0 : pas de son
      FILES: ['tete0', 'tete1', 'tete2', 'tete3', 'tete4'], // vrais bruits de gant, dans site/combat/
      RATE: 0.12, // hauteur du bruit tirée au sort d'autant autour de 1
    },
  };
})(typeof window !== 'undefined' ? window : globalThis);
