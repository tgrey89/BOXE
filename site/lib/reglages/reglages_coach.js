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
       a main avant, b main arrière ; majuscule : crochet ; u, v uppercut de la main avant, arrière.
       Une série écrite deux fois sort deux fois plus souvent. Nouvelle série : l'enregistrer (README) */
    series: {
      BOOK: {
        1: ['a', 'b', 'ab', 'ab', 'ab', 'aa', 'aab', 'aba'],
        2: ['ab', 'aab', 'aba', 'abA', 'aA', 'Ab', 'bAb', 'abab', 'abAb', 'aabA', 'avA', 'abu'],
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
        ],
      },
      LAST: ['ab', 'abab', 'aab'], // les dix dernières secondes : directs seulement
      FIRST: ['a', 'b', 'a', 'b', 'ab'], // début du premier round au niveau 1
      /* le coach attaque. e, f esquive vers la main avant, arrière ; r, t rotative qui finit de ce côté */
      DODGE: {
        1: ['e', 'f', 'e', 'f', 'r', 't'],
        2: ['fb', 'eA', 'afb', 'abt', 'abtb', 'abArA'],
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

    /* ---- Coup vu en séance libre : un petit son et son nom à l'écran ---- */
    vu: {
      SHOW: 0.9, // s pendant lesquelles le nom du coup et l'anneau sur le poing restent affichés
      LOUD: 0.3, // force du bruit de gant, 1 : l'enregistrement tel quel. 0 : pas de son
      FILES: ['tete0', 'tete1', 'tete2', 'tete3', 'tete4'], // vrais bruits de gant, dans site/combat/
      RATE: 0.12, // hauteur du bruit tirée au sort d'autant autour de 1
    },
  };
})(typeof window !== 'undefined' ? window : globalThis);
