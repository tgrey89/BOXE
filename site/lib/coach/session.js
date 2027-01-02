/* ---- a boxing session led by a coach ----
   Session(plan, voice, sfx) -> { tick(t, punches, s) -> view, phase, report() }. No camera, no screen, no
   clock of its own: tests/test_session.js plays it with a simulated boxer.
   plan { mode: 'guide' | 'libre', level: 1..3, rounds, work, rest (s), eyes: is there a camera, side: 'L'
   | 'R' | null: front hand, null = found on the feet, dodge: the coach attacks too, focus: 'all' | 'guard'
   | 'feet' | 'punch' | 'pro' (one aim a round, chosen on the worst fault of the round before), first: aim
   of the first round in 'pro', from the last session, strict: 1..3, known: true = the punches are not
   explained at level 1, style: key of REGLAGES_COACH.styles, lesson: what lecons.js adds to the style, rnd }
   voice { say(text, { urgent }), busy() }; sfx(name): 'bell' | 'end' | 'clap' | 'ok' | 'ko' | 'beep' |
   'swish'
   tick: t in s, always growing; punches from Eye.push; s = Eye.state() or null when nobody is seen;
   s.slow: true below 9 pictures a second; s.rough: below 12, probable punches are counted too and the
   total is said to be about right; s.tilt, s.dark: what Cadrage says of the picture (cadrage.js) */
(function (g) {
  if (typeof require === 'function') {
    require('../reglages/reglages_coach.js');
    require('../reglages/reglages.js');
  }
  const NAME = { L: 'gauche', R: 'droite' },
    ARM = { L: 'gauche', R: 'droit' },
    cap = x => x[0].toUpperCase() + x.slice(1),
    other = h => (h === 'L' ? 'R' : 'L');
  const SET = g.REGLAGES_COACH,
    { SHORT, LONG, LOW_ELBOW, OPEN, FLAT } = SET.coups,
    /* the series as in a gym, and the attacks of the coach: the answer to a dodge is the punch that the
       weight makes ready */
    { BOOK, LAST, FIRST, DODGE, OUTLINE, UNDER } = SET.series,
    STYLES = SET.styles,
    { OUT, LOAD, CALM } = SET.posture,
    PACE = SET.rythme,
    STRICT = SET.exigence,
    dodge = k => k === 'slip' || k === 'roll';
  const KIND = {
      a: 'direct',
      b: 'direct',
      A: 'crochet',
      B: 'crochet',
      c: 'direct',
      d: 'direct',
      C: 'crochet',
      D: 'crochet',
      u: 'uppercut',
      v: 'uppercut',
      e: 'slip',
      f: 'slip',
      r: 'roll',
      t: 'roll',
    },
    FRONT = 'aAcCuer',
    BODY_ = 'cdCD',
    /* a punch is called by its hand, front or rear, as in a gym: the same words for a left-hander */
    PLACE = ['avant', 'arrière'];
  /* parts: what is written on the screen, each with the number of punches it stands for */
  const kindAt = (P, k, h) => h[P.slice(0, k).reduce((a, p) => a + p.n, 0)].kind;
  /* text: whole, for the screen; said: the same, « upper » for uppercut when quick */
  const spell = (c, lead, quick = false) => {
    const h = [...c].map(k => ({
        hand: FRONT.includes(k) ? lead : other(lead),
        kind: KIND[k],
        low: BODY_.includes(k),
      })),
      P = [],
      plain = q => q && q.kind === 'direct' && !q.low,
      at = h => PLACE[h === lead ? 0 : 1];
    for (let i = 0; i < h.length; i++) {
      const { hand, kind } = h[i];
      if (quick && plain(h[i]) && plain(h[i + 1]) && hand === lead && h[i + 1].hand !== hand) {
        P.push({ text: 'une-deux', n: 2 });
        i++;
      } else if (plain(h[i]) && plain(h[i + 1]) && h[i + 1].hand === hand && !(quick && plain(h[i + 2]))) {
        P.push({ text: 'double direct ' + at(hand), n: 2, hand });
        i++;
      } else if (dodge(kind))
        P.push({ text: (kind === 'slip' ? 'esquive ' : 'rotative ') + NAME[hand], n: 1, side: hand });
      else {
        /* every punch has its name and its hand. « Une-deux, la gauche » and « crochet » alone were not
           understood (sparring filmed on 31/12/2026) */
        const end = ' ' + at(hand) + (h[i].low ? ' au corps' : ''),
          say = (quick && kind === 'uppercut' ? 'upper' : kind) + end;
        P.push({ text: kind + end, n: 1, say, hand, low: h[i].low });
      }
    }
    P.forEach((p, k) => {
      p.kind = kindAt(P, k, h);
    });
    return {
      text: cap(P.map(p => p.text).join(', ')),
      said: cap(P.map(p => p.say || p.text).join(', ')),
      parts: P,
      hands: h.map(x => (dodge(x.kind) ? 'to' : '') + x.hand),
      kinds: h.map(x => x.kind),
      lows: h.map(x => x.low),
    };
  };
  /* what is watched all the time. bad(s): true, false or null when it cannot be seen. hold: how long
     before speaking; every: rest between two calls on the same subject */
  const low = j => (s, q) => (s.low[j] === null || s.busy[j] || q.free() === j ? null : s.low[j] > q.low);
  /* what each aim listens to. The number of guard seconds is always kept */
  const FOCUS = {
      guard: /^(guard|shell|elbow|drop|slow)/,
      feet: /^(narrow|wide|load|knees|weight)/,
      punch: /^(short|hook|flat|upper|slow|hip|weight|drop|body)/,
    },
    AIM = { guard: 'la garde', feet: 'les appuis', punch: 'les coups' },
    groupOf = k => ['guard', 'feet', 'punch'].find(g => FOCUS[g].test(k)) || null;
  const elbow = j => (s, q) =>
    !s.out ||
    !s.lean ||
    s.out[j] === null ||
    s.lean[j] === null ||
    s.busy[0] ||
    s.busy[1] ||
    s.low[j] === null ||
    s.low[j] > q.low
      ? null
      : s.out[j] > OUT && s.lean[j] > q.lean;
  /* a punch or a step: feet and weight are not judged */
  const moving = s => s.busy[0] || s.busy[1] || !!s.step;
  /* q: the limits in use. q.free(): the hand that this guard leaves low (0 left, 1 right), -1 for none */
  const WATCH = [
    {
      k: 'guard_L',
      hold: 0.8,
      every: 6,
      urgent: true,
      bad: low(0),
      say: [
        'Remonte la gauche !',
        'Ta main gauche, au menton !',
        'Ta gauche est trop basse !',
        'Le poing gauche à la joue, comme au téléphone.',
      ],
      quick: ['Gauche haute !', 'Garde !'],
      tip: 'garde la main gauche à la pommette',
    },
    {
      k: 'guard_R',
      hold: 0.8,
      every: 6,
      urgent: true,
      bad: low(1),
      say: [
        'Remonte la droite !',
        'Ta main droite, au menton !',
        'Ta droite est trop basse !',
        'Le poing droit à la joue, comme au téléphone.',
      ],
      quick: ['Droite haute !', 'Garde !'],
      tip: 'garde la main droite à la pommette',
    },
    {
      k: 'elbow_L',
      hold: 1,
      every: 12,
      bad: elbow(0),
      say: [
        'Rentre le coude gauche.',
        'Coude gauche contre les côtes.',
        'Cache tes côtes avec le coude gauche.',
      ],
      quick: ['Coude gauche !'],
      tip: 'garde le coude gauche contre les côtes',
    },
    {
      k: 'elbow_R',
      hold: 1,
      every: 12,
      bad: elbow(1),
      say: [
        'Rentre le coude droit.',
        'Coude droit contre les côtes.',
        'Cache tes côtes avec le coude droit.',
      ],
      quick: ['Coude droit !'],
      tip: 'garde le coude droit contre les côtes',
    },
    {
      k: 'narrow',
      hold: 1,
      every: 9,
      bad: (s, q) => (s.width === null || moving(s) ? null : s.width < q.WIDTH[0]),
      say: ['Écarte les pieds.', 'Tes pieds sont trop serrés, écarte-les.'],
      quick: ['Écarte les pieds.'],
      tip: 'écarte les pieds un peu plus que les épaules',
    },
    {
      k: 'wide',
      hold: 1.4,
      every: 11,
      bad: (s, q) => (s.width === null || moving(s) ? null : s.width > q.WIDTH[1]),
      say: ['Resserre un peu les pieds.', 'Tes pieds sont trop écartés, resserre.'],
      quick: ['Resserre les pieds.'],
      tip: 'resserre un peu tes appuis',
    },
    {
      k: 'load',
      hold: 2.2,
      every: 14,
      bad: s =>
        s.load === undefined || s.load === null || moving(s)
          ? null
          : (q => q > LOAD[1] || q < LOAD[0])(
              s.lead === 'R' ? 1 - s.load : s.load,
            ) /* share on the front foot */,
      say: ['Reviens au centre, le poids sur les deux jambes.', 'Équilibre ton poids sur tes deux appuis.'],
      quick: ['Équilibre ton poids.'],
      tip: 'garde le poids réparti sur les deux jambes',
    },
    {
      k: 'knees',
      hold: 2.5,
      every: 16,
      bad: (s, q) => (s.knee[0] === null || s.knee[1] === null ? null : Math.max(...s.knee) < q.KNEES),
      say: ['Plie les genoux.', 'Plus souple sur les jambes.'],
      quick: ['Plie les genoux.'],
      tip: 'reste souple sur les genoux',
    },
    {
      k: 'shell',
      hold: 1,
      every: 9,
      bad: (s, q) => (j => (j < 0 || s.low[j] === null || s.busy[j] ? null : s.low[j] > q.BELT))(q.free()),
      say: [
        'Remonte l’avant-bras avant devant le ventre.',
        'Ta main avant pend. Avant-bras devant le ventre.',
      ],
      quick: ['Avant-bras devant le ventre.'],
      tip: 'garde l’avant-bras avant devant le ventre',
    },
  ];
  /* h: side of the hand, f: front or rear. The guard is told by the side, a punch by front or rear */
  const LATER = {
    short: (h, f) => [
      `Allonge bien le bras ${f}.`,
      `Va au bout de ton direct ${f}.`,
      'Frappe à travers la cible.',
    ],
    hook: (h, f) => [`Crochet ${f}, garde le bras plié.`],
    flat: (h, f) => [
      `Crochet ${f}, lève le coude à hauteur d’épaule.`,
      `Monte le coude sur le crochet ${f}.`,
    ],
    upper: (h, f) => [`Uppercut ${f}, bras plié, de bas en haut.`, `Uppercut ${f}, pousse avec les jambes.`],
    body: () => ['Au corps, plie les genoux et frappe plus bas.', 'Descends sur tes jambes, vise le ventre.'],
    weight: () => [
      'Passe ton poids sur la jambe avant.',
      'Pousse sur le pied arrière quand le direct arrière part.',
    ],
    drop: h => [
      `Garde la main ${NAME[h]} haute quand tu frappes.`,
      `Quand tu frappes, la ${NAME[h]} reste à la joue.`,
    ],
    slow: (h, f) => [`Ramène la main ${f} plus vite.`, 'Frappe et reviens tout de suite en garde.'],
    hip: () => ['Tourne la hanche sur le direct arrière.', 'Pousse sur le pied arrière, tourne la hanche.'],
  };
  /* the same, between two series of a fast round */
  const BRIEF = {
    short: (h, f) => [`Allonge le bras ${f}.`],
    hook: () => ['Crochet : plie le bras.'],
    flat: () => ['Monte le coude.'],
    upper: () => ['Upper : de bas en haut.'],
    body: () => ['Plus bas, au corps.'],
    drop: h => [`${cap(NAME[h])} à la joue.`],
    slow: (h, f) => [`Ramène la main ${f}.`],
    hip: () => ['Tourne la hanche.'],
    weight: () => ['Passe ton poids devant.'],
  };
  /* where a correction is, for the drawing: the screen never guesses it from the words */
  const SPOT = (k, h) =>
    k === 'drop' ? 'guard_' + h : k === 'flat' ? 'lift_' + h : k === 'hip' || k === 'weight' ? k : 'arm_' + h;
  const TIP = {
    slip: 'sors franchement la tête de la ligne sur les esquives',
    under: 'plie les genoux et passe dessous sur les rotatives',
    short: 'va au bout du bras sur les directs',
    hook: 'garde le bras plié sur les crochets',
    flat: 'monte le coude à hauteur d’épaule sur les crochets',
    upper: 'fais monter l’uppercut de bas en haut, bras plié',
    weight: 'transfère le poids vers la jambe avant sur la main arrière',
    drop_L: 'la main gauche reste à la joue quand la droite frappe',
    drop_R: 'la main droite reste à la joue quand la gauche frappe',
    slow: 'ramène le poing plus vite',
    body: 'plie les genoux et vise plus bas sur les coups au corps',
    hip: 'engage la hanche sur la main arrière',
  };
  const GOOD = ['Bien !', 'Oui !', 'C’est ça !', 'Parfait !', 'Joli travail !', 'Voilà, comme ça !'],
    FIXED = ['Voilà.', 'C’est mieux.', 'Très bien, garde ça.'],
    PUSH = ['Allez, on frappe !', 'Du rythme !', 'Allez, on travaille !'],
    MISS = f => [`Il manque la main ${f}. On la refait.`, `Je n’ai pas vu la main ${f}. On la refait.`],
    EVADE = {
      none: ['Je n’ai pas vu l’esquive. On la refait.'],
      side: ['C’était de l’autre côté. On la refait.'],
      slip: ['Esquive plus franchement : la tête sort de la ligne.', 'Plus grande, l’esquive.'],
      under: ['Rotative : plie les genoux et passe dessous.', 'Descends plus, passe dessous.'],
    },
    WRONG = ['Non, ce n’est pas ça. On la refait.', 'Pas tout à fait. On la refait.'];
  /* sentences without a variable part */
  const SAY = {
    place: 'Place-toi face au téléphone, à trois mètres, le corps entier dans l’image.',
    none: 'Je ne te vois pas. Mets-toi devant le téléphone.',
    feet: 'Recule un peu : je ne vois pas tes pieds.',
    tilt: 'Incline le téléphone un peu vers le bas : je ne vois pas tes pieds.',
    dark: 'Il fait trop sombre. Allume une lumière.',
    nofeet: 'Je continue sans juger tes appuis.',
    guard: 'Je te vois. Mets-toi en garde.',
    go: 'On y va, je te corrige en route.',
    slow: 'Ton téléphone suit lentement. Je surveille ta garde et tes appuis, moins tes coups.',
    guide: 'Je t’annonce les coups, tu frappes et tu reviens en garde.',
    dodge: 'Quand j’attaque, fais comme le mannequin.',
    slip: 'Esquive : penche le buste, ta tête sort du rouge.',
    roll: 'Rotative : plie les genoux, passe sous le rouge et remonte de l’autre côté.',
    libre: 'Travaille librement, je te corrige.',
    ten: 'Dix secondes, à fond !',
    half: 'Moitié du round.',
    back: 'Reviens dans l’image, face au téléphone.',
    hidden: 'Je ne vois pas tes coups. Reste de face, dans l’image.',
    soon: 'Dix secondes. Remets-toi en place.',
    breathe: 'Souffle, relâche les épaules.',
    over: 'La séance est terminée.',
    rest: 'C’est bon, repose-toi.',
    high: 'Ta garde est bien tenue.',
    on: 'Continue comme ça.',
    many: 'J’ai compté plus de deux cents coups.',
    classic: 'Garde classique : poings aux pommettes, coudes devant les côtes, menton rentré.',
    pro: 'Un objectif par round. Je le choisis selon ce que je vois.',
    last: 'On reprend ce qui était à travailler la dernière fois.',
    better: 'C’est mieux qu’au round d’avant.',
    same: 'On garde le même objectif.',
  };
  /* a reminder, never a reproach: on the picture tense shoulders look like a chin well tucked in */
  const LOOSE = [
    'Relâche les épaules.',
    'Épaules basses, souffle.',
    'Reste relâché, serre le poing à l’impact.',
  ];
  /* level 1: each punch is explained before the first bell, then comes alone before the series */
  const TEACH = [
    'Le direct avant, avec ta main de devant : tends le bras, puis ramène le poing à la joue.',
    'Le direct arrière, avec l’autre main : pousse sur le pied arrière, tourne la hanche, et tends le bras.',
    'Entre deux coups, reviens toujours en garde.',
    'Prends ton temps : d’abord le bon geste, la vitesse viendra après.',
  ];
  const GOAL = g => `Objectif du round : ${AIM[g]}.`,
    LEAD = h => `Bonne garde. Main avant : la ${NAME[h]}.`,
    ROUND = n => `C’est le round numéro ${n}.`,
    SEEN = n =>
      n > 200
        ? SAY.many
        : n > 60
          ? `J’ai compté environ ${10 * Math.round(n / 10)} coups.`
          : n
            ? `J’ai compté ${n} coup${n > 1 ? 's' : ''}.`
            : 'Je n’ai compté aucun coup.',
    HIGH = p => `Ta garde était haute ${5 * Math.round(p / 5)} % du temps.`,
    NEXT = k => `Au prochain round, ${tip(k)}.`,
    WORK = k => `À travailler : ${tip(k)}.`,
    tip = k => TIP[k] || (WATCH.find(w => w.k === k) || {}).tip;
  /* everything the coach can say, in pieces: recorded once with the voice of the trainer. A new sentence
     must be reachable from here (tests/test_session.js checks it) */
  function phrases() {
    const L = [...Object.values(SAY), ...Object.keys(AIM).map(GOAL)],
      H = ['L', 'R'],
      K = [...WATCH.map(w => w.k), ...Object.keys(TIP)];
    for (const w of WATCH) L.push(...w.say, ...w.quick);
    for (const h of H) {
      for (const k in LATER) for (const f of PLACE) L.push(...LATER[k](h, f), ...BRIEF[k](h, f));
      L.push(LEAD(h));
      for (const B of [BOOK, DODGE, ...Object.values(STYLES).flatMap(s => [s.BOOK || {}, s.DODGE || {}])])
        for (const l in B) for (const c of B[l]) L.push(spell(c, h, l > 1).said);
      for (const c of FIRST) L.push(spell(c, h).said);
      for (const c of LAST) L.push(spell(c, h, true).said);
    }
    L.push(...LOOSE, ...TEACH, ...GOOD, ...FIXED, ...PUSH, ...WRONG, ...Object.values(EVADE).flat());
    for (const f of PLACE) L.push(...MISS(f));
    for (const s of Object.values(STYLES))
      L.push(...[s.intro, s.teach, s.garde && s.garde.say].filter(Boolean), ...s.tips);
    for (const k of K) L.push(NEXT(k), WORK(k));
    for (let n = 1; n <= 6; n++) L.push(ROUND(n));
    for (let n = 0; n <= 200; n++) L.push(SEEN(n));
    for (let p = 0; p <= 85; p += 5) L.push(HIGH(p));
    return [...new Set(L)];
  }
  function Session(plan, voice, sfx) {
    const P_ = PACE[plan.level] || PACE[1],
      LE = plan.lesson || null,
      ST = STYLES[plan.style] || STYLES.classique,
      free_ = plan.mode === 'libre',
      pool = (k, all) => (LE && LE[k] ? LE[k] : (ST[k] || all)[plan.level] || (ST[k] || all)[1]),
      series = pool('BOOK', BOOK),
      attacks = pool('DODGE', DODGE),
      share_ = LE && LE.share !== undefined ? LE.share : ST.share,
      /* rest between the series: a lesson may start slowly and end fast */
      tempo = () =>
        LE && LE.hurry ? LE.hurry[0] + (LE.hurry[1] - LE.hurry[0]) * Math.min(1, el() / plan.work) : ST.tempo,
      /* what the figure does while the coach explains */
      SHOW = ST.teach ? [] : ['a', 'b'],
      /* silence between two calls on the same fault: shorter for what this style cares about */
      rest_ = k => (ST.more.includes(k) ? SET.MORE : 1),
      rnd = plan.rnd || Math.random,
      eyes = plan.eyes;
    let lead = plan.side || 'L',
      phase = eyes ? 'place' : 'ready',
      at = null,
      n = 1,
      note = '',
      fix = null,
      noteT = -9,
      bad = false,
      lastTalk = -9,
      t = 0,
      cmd = null,
      next = 0,
      lastCmd = '',
      blind = 0,
      said = {},
      turn = {},
      begun = false;
    const since = {},
      called = {},
      praise = { t: -99 },
      R = [],
      recent = [];
    let slow = false,
      rough = false,
      sure = [],
      weights = [],
      wave = 0,
      guessed = new WeakSet(),
      lastPunch = -9,
      high_ = 0,
      mark = null,
      threat = null,
      threats = 0,
      evaded = new WeakSet(),
      marksN = 0,
      again = null,
      redone = false,
      marks = {},
      ok = {},
      tPrev = null;
    const GU = ST.garde || {},
      Q = { ...SET.posture, ...(STRICT[plan.strict] || STRICT[2]) };
    for (const k of ['WIDTH', 'KNEES', 'BELT']) if (GU[k] !== undefined) Q[k] = GU[k];
    Q.low += GU.low || 0;
    Q.lean += GU.lean || 0;
    Q.free = () => (GU.BELT ? 'LR'.indexOf(lead) : -1);
    const free = h => Q.free() === 'LR'.indexOf(h),
      pro = plan.focus === 'pro' && eyes;
    let aim = pro ? (AIM[plan.first] ? plan.first : null) : FOCUS[plan.focus] ? plan.focus : null;
    const place = h => PLACE[h === lead ? 0 : 1];
    const on = k => !aim || FOCUS[aim].test(k) || (pro && /^guard/.test(k)),
      off = (w, s) => (on(w.k) ? w.bad(s, Q) : null);
    const pick = (k, a) => {
      turn[k] = turn[k] === undefined ? Math.floor(rnd() * a.length) : (turn[k] + 1) % a.length;
      return a[turn[k]];
    };
    const talk = (text, o = {}) => {
      voice.say(text, o);
      note = text;
      noteT = t;
      bad = !!o.bad;
      fix = o.fix || null;
      lastTalk = t;
    };
    const go = p => {
      phase = p;
      at = t;
      said = {};
      marks = {};
      for (const k in since) delete since[k];
    };
    const once = (k, f) => {
        if (!marks[k]) {
          marks[k] = true;
          f();
        }
      },
      el = () => t - at,
      cur = () => R[R.length - 1];
    /* his own advice comes as often as the shoulders */
    const HINTS =
      LE && LE.tips
        ? LE.tips
        : ST.tips.length
          ? ST.tips.flatMap((x, i) => [x, LOOSE[i % LOOSE.length]])
          : LOOSE;
    const spoken = (k, every, f) => {
      if (voice.busy() || t - (said[k] ?? -1e9) < every) return false;
      said[k] = t;
      f();
      return true;
    };
    /* ---- one correction at a time, the guard first ---- */
    function faults(s, dt, mute) {
      const r = cur();
      let told = false;
      if (!s) return false;
      for (const j of [0, 1]) {
        const b = WATCH[j].bad(s, Q);
        if (b !== null && r) {
          r.seen += dt;
          if (!b) r.high += dt;
        }
        const e = WATCH[2 + j].bad(s, Q);
        if (e !== null && r) {
          r.eSeen += dt;
          if (!e) r.tight += dt;
        }
      }
      for (const w of WATCH) {
        const b = off(w, s);
        if (b === null) {
          if (since[w.k] !== undefined) since[w.k] += dt;
          continue;
        }
        if (!b) {
          if (since[w.k] !== undefined && t - since[w.k] > 0) ok[w.k] = (ok[w.k] || 0) + dt;
          if ((ok[w.k] || 0) > 0.4) {
            delete since[w.k];
            ok[w.k] = 0;
            const c = called[w.k];
            if (c && !c.done) c.fixed = true;
          }
          continue;
        }
        ok[w.k] = 0;
        if (since[w.k] === undefined) since[w.k] = t;
        if (
          told ||
          mute ||
          voice.busy() ||
          t - since[w.k] < w.hold ||
          (called[w.k] && t - called[w.k].t < w.every * Q.pace * rest_(w.k)) ||
          t - lastTalk < (w.urgent ? 1.5 : 4)
        )
          continue;
        if (r) r.faults[w.k] = (r.faults[w.k] || 0) + 1;
        called[w.k] = { t, done: false };
        talk(pick(w.k, plan.level > 1 ? w.quick : w.say), { urgent: w.urgent, bad: true, fix: w.k });
        told = true;
      }
      /* what was asked is done: say so, as soon as there is a silence */
      for (const w of WATCH) {
        const c = called[w.k];
        if (!c || c.done || !c.fixed) continue;
        if (t - c.t > 8 || since[w.k] !== undefined) {
          c.done = true;
          continue;
        }
        if (mute || told || voice.busy() || t - praise.t < 7) continue;
        c.done = true;
        praise.t = t;
        talk(pick('fixed', FIXED));
        told = true;
      }
      return told;
    }
    /* faults of the punches themselves: said when they come back */
    function technique(p) {
      recent.push(p);
      if (recent.length > 6) recent.shift();
    }
    function review() {
      const r = cur();
      if (voice.busy() || t - lastTalk < 4) return false;
      const L = recent.slice(-5),
        two = f => L.filter(f),
        say = (k, key, h) => {
          if (!on(k) || (called[k] && t - called[k].t < 18 * rest_(k))) return false;
          called[k] = { t, done: true };
          r.faults[key] = (r.faults[key] || 0) + 1;
          talk(pick(k, (plan.level > 1 ? BRIEF : LATER)[k](h, place(h))), { bad: true, fix: SPOT(k, h) });
          recent.length = weights.length = 0;
          return true;
        };
      for (const h of ['L', 'R'])
        if (
          !free(h) &&
          two(p => p.hand !== h && p.drop !== null && p.drop > 15).length > 1 &&
          say('drop', 'drop_' + h, h)
        )
          return true;
      for (const h of ['L', 'R'])
        if (!free(h) && two(p => p.hand === h && p.back > 0.6).length > 1 && say('slow', 'slow', h))
          return true;
      const b = other(lead),
        W = weights.slice(-3);
      if (!slow && W.length > 2 && W.every(x => x < 5) && say('weight', 'weight', b)) return true;
      const q = two(p => p.hand === b && p.turn !== null);
      return q.length > 2 && q.every(p => p.turn < 12) && say('hip', 'hip', b);
    }
    function order() {
      const L =
        !LE && plan.level > 1 && plan.work - el() < 10
          ? LAST
          : plan.dodge && rnd() < share_
            ? attacks
            : !LE && plan.level === 1 && n === 1 && el() < 0.4 * plan.work
              ? FIRST
              : series;
      let c = again;
      if (c) again = null;
      else {
        do {
          c = L[Math.floor(rnd() * L.length)];
        } while (c === lastCmd && L.length > 1);
        redone = false;
      }
      lastCmd = c;
      const q = spell(c, lead, plan.level > 1);
      mark = null;
      cmd = { ...q, c, t0: t, end: null, i: 0, got: [], hits: [], moves: [] };
      voice.say(q.said, { urgent: false });
      if (cur()) cur().asked++;
    }
    /* green or red, seen and heard; i: how many punches of the order were right */
    const verdict = (c, good, i) => {
      c.kinds.forEach((k, n) => {
        if (dodge(k)) {
          cur().attacks++;
          if (n < i) cur().evaded++;
        }
      });
      mark = { ok: good, id: ++marksN, text: c.text, parts: c.parts, i, t };
      sfx(good ? 'ok' : 'ko');
    };
    /* the arm of the punches just asked for: said at once */
    /* a punch that was not seen shifts the next ones of the same hand: the arm is judged only when this
       hand gave as many punches as asked */
    const sure_ = (c, h) => c.hands.filter(x => x === h).length === c.got.filter(x => x.hand === h).length;
    function arms(c) {
      for (const p of c.hits) {
        const kind = c.kinds[p.i],
          h = p.hand,
          clear = !slow && !rough && sure_(c, h),
          low = c.lows[p.i],
          /* a punch to the body has another shape: only its height is judged */
          is = k => clear && !low && kind === k;
        /* asked to the body, seen going to the head: told the second time in a row only */
        if (low && clear && typeof p.body === 'boolean') high_ = p.body ? 0 : high_ + 1;
        for (const [k, key, bad_, who] of [
          ['short', 'short', is('direct') && p.el < SHORT && p.kind !== 'uppercut', h],
          ['hook', 'hook', is('crochet') && p.el > LONG, h],
          ['flat', 'flat', is('crochet') && p.el <= LONG && (p.top ?? p.lift) < LOW_ELBOW, h],
          ['upper', 'upper', is('uppercut') && (p.at > OPEN || (p.slope ?? p.rise) < FLAT), h],
          ['body', 'body', low && high_ > 1, h],
          ['drop', 'drop_' + other(h), !free(other(h)) && p.drop !== null && p.drop > 18, other(h)],
        ])
          if (bad_ && on(k) && !(called[k] && t - called[k].t < 9 * rest_(k))) {
            called[k] = { t, done: true };
            if (k === 'body') high_ = 0;
            cur().faults[key] = (cur().faults[key] || 0) + 1;
            talk(pick(k, (plan.level > 1 ? BRIEF : LATER)[k](who, place(who))), {
              bad: true,
              fix: SPOT(k, who),
              after: plan.level > 1 ? 0.1 : 0.35,
            });
            recent.length = 0;
            return true;
          }
      }
      return false;
    }
    /* the head passing low belongs to a roll only */
    const fits = (k, q) => (k === 'roll' ? q.dip >= UNDER : k !== 'slip' || !q.under);
    function follow(punches, s) {
      if (!cmd) return;
      if (cmd.end === null && !voice.busy() && t - cmd.t0 > 0.15) cmd.end = t;
      const N = cmd.hands.length;
      /* the attack of the coach starts when its turn comes: after the words, or after the punches before
         it */
      if (dodge(cmd.kinds[cmd.i]) && cmd.end !== null && cmd.shown !== cmd.i) {
        cmd.shown = cmd.i;
        threat = { id: ++threats, kind: cmd.kinds[cmd.i], from: cmd.hands[cmd.i].slice(2), t };
        sfx('swish');
      }
      if (!eyes) {
        if (cmd.end !== null && t > cmd.end + 0.7 * N) {
          cmd = null;
          next = t + P_.gap;
        }
        return;
      }
      let fresh = false;
      for (const d of (s && s.dodges) || [])
        if (!evaded.has(d)) {
          evaded.add(d);
          if (d.t < cmd.t0 + 0.25) continue;
          const to = 'to' + d.side,
            big = d.out >= OUTLINE;
          cmd.moves.push(d);
          if (big) {
            cmd.got.push({ t: d.t, hand: to, dip: d.dip, under: d.under });
            fresh = true;
          }
        }
      for (const p of punches)
        if (p.t > cmd.t0) {
          cmd.got.push({ t: p.t, hand: p.hand, p });
          fresh = true;
        }
      /* a dodge is known later than a punch: read again in the order of the instants */
      if (fresh) {
        const had = new Set(cmd.hits.map(q => q.p));
        cmd.got.sort((a, b) => a.t - b.t);
        cmd.i = 0;
        cmd.hits = [];
        for (const q of cmd.got)
          if (cmd.i < N && q.hand === cmd.hands[cmd.i] && fits(cmd.kinds[cmd.i], q)) {
            if (q.p) {
              cmd.hits.push({ ...q.p, p: q.p, i: cmd.i });
              if (!had.has(q.p) && cmd.kinds[cmd.i] === 'direct' && q.hand !== lead && q.p.go)
                weights.push(lead === 'L' ? q.p.go[1] : -q.p.go[0]);
            }
            cmd.i++;
          }
      }
      const late =
        cmd.end !== null &&
        t > cmd.end + P_.late + P_.per * N + (plan.level > 1 ? 0.3 : 0.8) * cmd.kinds.filter(dodge).length;
      let done = cmd.i >= N;
      if (!done && !late) return;
      const c = cmd,
        end = plan.work - el() < 10;
      cmd = null;
      wave = (wave + 1) % P_.wave;
      next = t + tempo() * (P_.gap * (plan.work - el() < 30 ? 0.7 : 1) + (wave || end ? 0 : P_.rest));
      /* a punch short or badly seen is believed when it falls where it was asked: better than a wrong red */
      if (!done) {
        const A = [
          ...c.got,
          ...((s && s.faint) || [])
            .concat((s && s.short) || [])
            .filter(q => q.t > c.t0 && !c.got.some(p => p.hand === q.hand && Math.abs(p.t - q.t) < 0.25)),
        ].sort((a, b) => a.t - b.t);
        let i = 0;
        for (const q of A) if (i < N && q.hand === c.hands[i] && fits(c.kinds[i], q)) i++;
        done = i >= N;
      }
      /* another punch than the one asked for, seen without doubt: not green, said, then done again */
      const other_ =
        slow || rough
          ? null
          : c.hits.find(
              p => c.kinds[p.i] !== 'direct' && !c.lows[p.i] && p.el > LONG + 5 && sure_(c, p.hand),
            );
      if (done && other_ && P_.redo && !redone) {
        blind = 0;
        verdict(c, false, other_.i);
        redone = true;
        again = c.c;
        const k = c.kinds[other_.i] === 'crochet' ? 'hook' : 'upper';
        called[k] = { t, done: true };
        cur().faults[k] = (cur().faults[k] || 0) + 1;
        talk((plan.level > 1 ? BRIEF : LATER)[k](other_.hand, place(other_.hand))[0], {
          bad: true,
          fix: SPOT(k, other_.hand),
          after: 0.2,
        });
        recent.length = 0;
        next = t + P_.stop;
        return;
      }
      if (done) {
        cur().done++;
        blind = 0;
        verdict(c, true, N);
        if (arms(c)) {
          next = t + P_.stop;
          return;
        }
        if (rnd() < P_.good && !voice.busy()) talk(pick('good', GOOD), { after: 0.25 });
        else {
          note = '';
          bad = false;
        }
        return;
      }
      /* too few pictures a second: a punch may well have been thrown without being seen */
      if (slow) {
        cur().skip++;
        note = '';
        return;
      }
      verdict(c, false, c.i);
      /* a dodge that is missing: too small, not low enough, to the other side, or not seen */
      if (dodge(c.kinds[c.i])) {
        const to = c.hands[c.i].slice(2),
          M = c.moves,
          same = M.filter(d => d.side === to),
          k = same.some(d => d.out >= OUTLINE)
            ? 'under'
            : same.length
              ? 'slip'
              : M.some(d => d.out >= OUTLINE)
                ? 'side'
                : 'none',
          tech = k === 'slip' || k === 'under',
          again_ = P_.redo && !redone && !end;
        blind = 0;
        if (tech) cur().faults[k] = (cur().faults[k] || 0) + 1;
        if (again_) {
          redone = true;
          again = c.c;
        }
        if (again_ || (tech && !(called[k] && t - called[k].t < 9))) {
          called[k] = { t, done: true };
          talk(pick(k, EVADE[k]), { bad: true, fix: tech ? k : null, after: 0.3 });
        } else note = '';
        return;
      }
      if (!c.got.length) {
        blind++;
        if (blind >= 3) {
          blind = 0;
          talk(SAY.hidden, { bad: true, after: 0.4 });
        } else talk(pick('push', PUSH), { bad: true, after: 0.4 });
        return;
      }
      blind = 0;
      const miss = c.hands.slice(c.i).filter((_, n) => !dodge(c.kinds[c.i + n])),
        one = new Set(miss).size === 1;
      if (redone || !P_.redo || end || rough) {
        note = '';
        return;
      }
      redone = true;
      again = c.c;
      talk(c.i && one ? pick('miss' + miss[0], MISS(place(miss[0]))) : pick('wrong', WRONG), {
        bad: true,
        fix: c.i && one ? 'arm_' + miss[0] : null,
        after: 0.4,
      });
    }
    const total = r => r.L + r.R,
      share = r => (r.seen > 3 ? Math.round((100 * r.high) / r.seen) : null),
      rate = r =>
        r.time > 5
          ? Object.entries(r.faults)
              .filter(q => aim && FOCUS[aim].test(q[0]))
              .reduce((a, q) => a + q[1], 0) / r.time
          : null,
      worst = r => Object.entries(r.faults).sort((a, b) => b[1] - a[1])[0];
    function sum(r) {
      if (!eyes) return SAY.breathe;
      const a = LE && free_ ? [] : [SEEN(total(r))];
      const g_ = share(r);
      if (g_ !== null && !(LE && LE.pass !== 'guard')) a.push(g_ >= 85 ? SAY.high : HIGH(g_));
      const w = worst(r);
      if (w && !(g_ >= 85 && /^guard/.test(w[0]) && w[1] < 3))
        a.push(n < plan.rounds ? NEXT(w[0]) : WORK(w[0]));
      else if (!LE) a.push(SAY.on);
      /* the aim of the next round: kept while it is not acquired, dropped once nothing is said about it */
      if (pro) {
        const was = aim,
          b = R[R.length - 2],
          x = rate(r),
          y = b && b.aim === aim && aim ? rate(b) : null;
        if (y && x < 0.6 * y) a.push(SAY.better);
        aim = w ? groupOf(w[0]) : null;
        if (aim && aim === was && n < plan.rounds) a.push(SAY.same);
      }
      return a.join(' ');
    }
    function tick(now, punches = [], s = null) {
      const dt = tPrev === null ? 0 : Math.min(0.5, now - tPrev);
      tPrev = t = now;
      if (at === null) at = t;
      const seen = !!(s && s.seen);
      if (s && s.slow !== undefined) {
        slow = s.slow;
        rough = !!s.rough;
      }
      if (phase === 'place') {
        if (s && s.dark) marks.dark = marks.dark || t;
        const dark = !!(s && s.dark) && t - marks.dark < g.REGLAGES.cadrage.WAIT;
        if (seen && s.feet && !dark) marks.in = marks.in || t;
        else delete marks.in;
        if (seen) marks.top = marks.top || t;
        else delete marks.top;
        if (el() > 1.5 && marks.in && t - marks.in > 1) go('guard');
        else if (marks.top && t - marks.top > 20) {
          talk(SAY.nofeet);
          go('guard');
        } else
          spoken('p', 7, () =>
            talk(el() < 0.5 ? SAY.place : !s ? SAY.none : dark ? SAY.dark : s.tilt ? SAY.tilt : SAY.feet),
          );
      } else if (phase === 'guard') {
        if (!plan.side && s) {
          /* one hand at the cheek, the other at the belly: that one is in front, surer than the feet */
          const b = GU.BELT
            ? [0, 1].find(j => s.low[1 - j] !== null && s.low[1 - j] < Q.low && s.low[j] > Q.low + 5)
            : undefined;
          if (b !== undefined) {
            lead = 'LR'[b];
            marks.shell = true;
          } else if (s.lead && !marks.shell) lead = s.lead;
        }
        spoken('g', 999, () =>
          talk(GU.say ? SAY.guard + ' ' + GU.say : aim === 'guard' && !pro ? SAY.classic : SAY.guard),
        );
        const w = el() > 3.2 && s ? WATCH.find(q => off(q, s)) : null;
        if (el() > 3.2 && s && !w) {
          marks.good = marks.good || t;
        } else delete marks.good;
        if (marks.good && t - marks.good > 1 && !voice.busy()) {
          talk(LEAD(lead));
          go('ready');
        } else if (el() > (aim === 'guard' ? 45 : 30) && !voice.busy()) {
          talk(SAY.go);
          go('ready');
        } else if (w) spoken('w', 3.5, () => talk(pick(w.k, w.say), { bad: true }));
      } else if (phase === 'ready') {
        if (slow && !begun && !voice.busy()) {
          begun = true;
          talk(SAY.slow);
        }
        spoken('r', 999, () =>
          talk(
            LE
              ? LE.intro + (plan.dodge ? ' ' + SAY.dodge : '')
              : ROUND(n) +
                  (pro && n === 1 ? ' ' + (aim ? SAY.last : SAY.pro) : '') +
                  (pro && aim ? ' ' + GOAL(aim) : '') +
                  (n === 1
                    ? ' ' +
                      (plan.mode === 'guide' ? SAY.guide + (plan.dodge ? ' ' + SAY.dodge : '') : SAY.libre) +
                      (ST.intro ? ' ' + ST.intro : '')
                    : ''),
          ),
        );
        if (
          n === 1 &&
          plan.level === 1 &&
          plan.mode === 'guide' &&
          !plan.known &&
          said.r !== undefined &&
          t - lastTalk > 1
        )
          for (let i = 0; i < TEACH.length; i++)
            if (said['t' + i] === undefined && !voice.busy())
              spoken('t' + i, 999, () => {
                talk((i === 0 && ST.teach) || TEACH[i]);
                marks.demo = SHOW[i] ? { code: SHOW[i], t } : null;
              });
        if (LE && LE.teach && said.r !== undefined && t - lastTalk > 1)
          LE.teach.forEach((x, i) => {
            if (said['l' + i] === undefined && !voice.busy()) spoken('l' + i, 999, () => talk(x));
          });
        /* the two moves are shown before the first bell */
        if (n === 1 && plan.dodge && plan.mode === 'guide' && plan.level < 3)
          for (const k of ['slip', 'roll'])
            if (
              said.r !== undefined &&
              said[k] === undefined &&
              !voice.busy() &&
              attacks.some(c => [...c].some(x => KIND[x] === k))
            ) {
              spoken(k, 999, () => talk(SAY[k]));
              marks.demo = { kind: k, t };
            }
        if (el() > 1.5 && !voice.busy()) {
          marks.demo = null;
          marks.go = marks.go || t;
          const k = t - marks.go;
          for (const i of [0, 1, 2]) if (k >= i) once('b' + i, () => sfx('beep'));
          if (k >= 3) {
            sfx('bell');
            R.push({
              n,
              L: 0,
              R: 0,
              asked: 0,
              done: 0,
              skip: 0,
              attacks: 0,
              evaded: 0,
              about: false,
              high: 0,
              seen: 0,
              tight: 0,
              eSeen: 0,
              faults: {},
              time: 0,
              aim,
            });
            go('round');
            next = t + 1;
            lastPunch = t;
            cmd = null;
            recent.length = 0;
            blind = 0;
          }
        }
      } else if (phase === 'round') {
        const r = cur(),
          left = plan.work - el();
        r.time += dt;
        for (const p of punches) {
          r[p.hand]++;
          lastPunch = t;
          technique(p);
          sure.push(p);
        }
        sure = sure.filter(p => t - p.t < 3);
        if (s && s.rough)
          for (const q of s.faint || []) {
            if (guessed.has(q) || t - q.t < 0.5) continue;
            guessed.add(q);
            if (q.t < at || t - q.t > 2.5 || sure.some(p => p.hand === q.hand && Math.abs(p.t - q.t) < 0.25))
              continue;
            r[q.hand]++;
            r.about = true;
            lastPunch = t;
          }
        if (left <= 0) {
          sfx('end');
          /* cut by the bell: not missed */
          if (cmd) r.skip++;
          cmd = mark = again = null;
          if (n >= plan.rounds) {
            go('end');
            talk((SAY.over + ' ' + sum(r)).trim(), { urgent: true });
          } else {
            go('rest');
            talk(SAY.rest + ' ' + sum(r), { urgent: true });
          }
          return view(s);
        }
        if (left < 10.2)
          once('ten', () => {
            sfx('clap');
            if (!cmd && !voice.busy() && !LE) talk(SAY.ten);
          });
        else if (plan.work >= 60 && left < plan.work / 2)
          once('half', () => {
            if (!cmd && !voice.busy() && !LE) talk(SAY.half);
          });
        if (eyes && !seen) {
          marks.gone = marks.gone || t;
          if (t - marks.gone > 1.5) {
            if (cmd) r.skip++;
            cmd = null;
            next = t + 2;
            spoken('gone', 6, () => talk(SAY.back, { urgent: true, bad: true }));
          }
          return view(s);
        }
        delete marks.gone;
        const wasOn = !!cmd;
        follow(punches, s);
        const told = eyes ? faults(s, dt, !!cmd) : false;
        if (eyes && !cmd && !told && !wasOn && review()) next = Math.max(next, t + P_.stop);
        if (
          !cmd &&
          !told &&
          (LE || aim !== 'feet') &&
          el() > (LE ? 3 : 12) &&
          left > (LE ? 5 : 14) &&
          t - lastTalk > 2.5 &&
          spoken('loose', (LE && LE.calm) || CALM, () => talk(pick('loose', HINTS)))
        )
          next = Math.max(next, t + 1.8);
        if (plan.mode === 'guide') {
          if (!cmd && t >= next && !voice.busy() && left > 3.5 && !told) order();
        } else if (eyes && !LE && t - lastPunch > 6) {
          if (spoken('push', 8, () => talk(pick('push', PUSH)))) lastPunch = t;
        }
      } else if (phase === 'rest') {
        const left = plan.rest - el();
        if (left < 10.2)
          once('soon', () => {
            if (!voice.busy()) talk(SAY.soon);
          });
        if (left <= 0) {
          n++;
          go('ready');
        }
      }
      return view(s);
    }
    /* the move to show on the body, and since when; hot: the punch of the coach is passing */
    const guide = () => {
      const d = phase === 'ready' && marks.demo;
      if (d && d.code)
        return {
          kind: KIND[d.code],
          side: FRONT.includes(d.code) ? lead : other(lead),
          key: 'demo' + d.code,
        };
      if (d)
        return {
          kind: d.kind,
          side: Math.floor((t - d.t) / 1.8) % 2 ? 'R' : 'L',
          key: 'demo' + d.kind + Math.floor((t - d.t) / 1.8),
          hot: false,
        };
      return phase === 'round' && cmd && dodge(cmd.kinds[cmd.i])
        ? {
            kind: cmd.kinds[cmd.i],
            side: cmd.hands[cmd.i].slice(2),
            key: cmd.t0 + '/' + cmd.i,
            hot: !!threat && threat.t >= cmd.t0 && t - threat.t < 0.9,
          }
        : null;
    };
    const view = s => {
      const r = cur(),
        left = phase === 'round' ? plan.work - el() : phase === 'rest' ? plan.rest - el() : null;
      return {
        phase,
        round: n,
        rounds: plan.rounds,
        left: left === null ? null : Math.max(0, left),
        order: cmd ? cmd.text : '',
        parts: cmd ? cmd.parts : [],
        step: cmd ? cmd.i : 0,
        mark: mark && t - mark.t < 1.6 ? mark : null,
        guide: guide(),
        note: t - noteT < 4 || phase === 'place' || phase === 'guard' || phase === 'rest' ? note : '',
        bad,
        fix: bad ? fix : null,
        punches: r ? total(r) : 0,
        guard: r ? share(r) : null,
        wrong: s ? WATCH.filter(w => off(w, s)).map(w => w.k) : [],
        lead,
        aim,
      };
    };
    const report = () => {
      const A = R.filter(r => r.time > 3),
        f = {};
      for (const r of A) for (const k in r.faults) f[k] = (f[k] || 0) + r.faults[k];
      const s = k => A.reduce((a, r) => a + r[k], 0);
      return {
        rounds: A.map(r => ({
          n: r.n,
          punches: total(r),
          L: r.L,
          R: r.R,
          asked: r.asked,
          done: r.done,
          skip: r.skip,
          guard: share(r),
          aim: r.aim,
        })),
        skip: s('skip'),
        about: A.some(r => r.about),
        punches: s('L') + s('R'),
        L: s('L'),
        R: s('R'),
        asked: s('asked'),
        done: s('done'),
        attacks: s('attacks'),
        evaded: s('evaded'),
        time: s('time'),
        seen: s('seen') / 2, // s with the hands in sight
        guard: s('seen') > 3 ? Math.round((100 * s('high')) / s('seen')) : null,
        elbows: s('eSeen') > 3 ? Math.round((100 * s('tight')) / s('eSeen')) : null,
        faults: Object.entries(f)
          .sort((a, b) => b[1] - a[1])
          .map(([k, c]) => ({ k, count: c, tip: tip(k) })),
        lead,
      };
    };
    return {
      tick,
      report,
      get phase() {
        return phase;
      },
    };
  }
  g.Session = Session;
  g.Session.spell = spell;
  g.Session.BOOK = BOOK;
  g.Session.DODGE = DODGE;
  g.Session.STYLES = STYLES;
  g.Session.phrases = phrases;
  g.Session.AIM = AIM;
  g.Session.groupOf = groupOf;
})(typeof window !== 'undefined' ? window : globalThis);
