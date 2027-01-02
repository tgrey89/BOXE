/* Who leads what happens in the ring once both are in place: a fight, the calibration, a guided
   sparring. No screen, no camera, no sound, no clock: arene.js asks and shows.
   A leader is:
     real     a true fight: public, bell, clock, blows that count, K.-O. Else the page keeps both whole
     calm     the other one does not strike by himself
     style    style imposed on the other one, or null: the one of the form
     round    s before the referee stops, or undefined: REGLAGES.depart.ROUND
     again    the button at the end
     next     what this button starts, or undefined: a fight
     public   false: a gym, without a crowd
     blows    { mild, floor }: lighter punches, nobody falls (combat.js), or undefined
     left     s shown, when it has its own clock, or undefined: the one of the referee
     resting  true: he may walk away, the referee does not look
     punches(L)      only if it is needed: the new punches of Joueur
     saw(t, e, me)   an event of combat.js. me: Souffle of the person -> { text, tone } to show, or null.
                     tone: mine, good, bad, warn
     tick(t, s)      while the fight is on. s: { dt, busy: the voice speaks, hp: [me, him], me, him: Souffle,
                     left: s, low: hands seen low } -> null or { say: for the voice, word: for the eyes,
                     text, small: the big sign, cue: the beep, note: [name, data] for the notebook, done,
                     foe: { kind, hand, within } = punch of the other one, now,
                     tone: of the word, fresh: life is given back }
     count    what Compteur (conseil.js) saw so far, a fight only
     end(s)          s: { left: stopped before the end, hp, level: name, style: key } -> { title, text,
                     say, points: ended without K.-O., axis: deg to keep, or undefined: the one that was
                     read, note } */
(function (g) {
  if (typeof require === 'function')
    [
      '../reglages/reglages.js',
      './adversaire.js',
      './commentaire.js',
      './conseil.js',
      './etalon.js',
      './sparring.js',
    ].forEach(f => require(f));
  const { ROUND, POINTS } = g.REGLAGES.depart,
    s = n => (n > 1 ? 's' : '');
  /* what his own punch did; the advices come from the coach (commentaire.js) */
  const mine = (e, me) => {
    const q = e.force;
    if (!q) return '';
    if (me.dazed) return 'Sans force : souffle !';
    if (e.open) return 'En contre !';
    if (e.type === 'hit' && q.pow * me.power() > 0.8) return e.body ? 'Au corps !' : 'Beau coup !';
    if (e.type === 'hit' && e.body) return 'Au corps !';
    return '';
  };
  const his = e =>
    e.type === 'hit'
      ? e.body
        ? 'Touché au corps'
        : 'Touché'
      : e.type === 'block'
        ? 'Bloqué'
        : e.dodged
          ? e.side === 'recul'
            ? 'Esquivé en reculant !'
            : e.side === 'dessous'
              ? 'Esquivé dessous !'
              : `Esquivé à ${e.side} !`
          : '';

  function Match() {
    const coach = g.Commentaire(),
      count = g.Compteur();
    let touched = 0;
    return {
      real: true,
      calm: false,
      style: null,
      again: 'Recommencer',
      get count() {
        return count.sum();
      },
      saw(t, e, me) {
        count.saw(t, e);
        coach.saw(t, e, e.force ? e.force.pow * me.power() : 1);
        const own = e.by === 0;
        if (e.type === 'warn' || e.type === 'back') return null;
        if (e.type === 'tired')
          return own ? { text: 'Souffle !', tone: 'warn' } : { text: 'Il est à bout !', tone: 'good' };
        if (e.type === 'far') return { text: 'Trop loin : avance', tone: 'warn' };
        if (own) {
          if (e.type === 'hit') touched++;
          return { text: mine(e, me), tone: 'mine' };
        }
        return { text: his(e), tone: e.type === 'hit' ? 'bad' : 'good' };
      },
      tick(t, s) {
        const r = coach.tick(t, { ...s, round: ROUND });
        return r && { say: r.say, note: ['coach', r.k], word: r.kind === 'advice' ? r.say : '' };
      },
      end({ left, hp, level, style }) {
        const won = hp[1] <= 0,
          lost = hp[0] <= 0,
          gap = hp[0] - hp[1],
          st = g.Adversaire.STYLES[style],
          N = count.sum(),
          k = won ? '' : gap > POINTS ? 'won' : gap < -POINTS || lost ? 'lost' : '';
        return {
          title: left
            ? 'Combat arrêté'
            : won
              ? 'Victoire par K.-O. !'
              : lost
                ? 'Il gagne par K.-O.'
                : gap > POINTS
                  ? 'Victoire aux points !'
                  : gap < -POINTS
                    ? 'Il gagne aux points'
                    : 'Match nul',
          text:
            `${level}, style ${st.name.toLowerCase()}. Tu l’as touché ${touched} fois. ` +
            `Tu as bloqué ${N.block} coup${s(N.block)}, esquivé ${N.out}, reçu ${N.hit}. ` +
            `Contre lui : ${st.tip}`,
          say: !left && k ? g.Commentaire.SAY[k][0] : '',
          points: !left && !won && !lost,
        };
      },
    };
  }

  function Calibrage() {
    const et = g.Etalon();
    let clock = 0,
      asked = [];
    return {
      real: false,
      calm: true,
      style: 'complet',
      round: g.REGLAGES.etalonnage.ROUND,
      again: 'Commencer le combat',
      punches(L) {
        asked.push(...L);
      },
      saw: () => null,
      tick(t, s) {
        clock += s.dt;
        const L = asked;
        asked = [];
        const q = et.tick(clock, L);
        return {
          say: q.say,
          cue: q.cue,
          note: q.cue && ['demande', q.ask],
          done: q.done,
          text: q.go ? q.text + ' !' : q.text,
          small: q.n + ' sur ' + q.of,
        };
      },
      end({ left }) {
        const r = left ? null : et.result();
        return {
          title: left ? 'Étalonnage arrêté' : 'Étalonnage fini',
          text: r ? Object.values(g.Etalon.sum(r)).join(' ') : 'Rien n’est changé.',
          axis: r ? r.axis : null,
          note: r && ['étalonnage', r],
        };
      },
    };
  }

  /* level: 0 to 3, as in the form; front: his front hand. lesson: null or the last lesson of a style,
     { style, rival: style of the opponent, judge(result) } (lecons.js): slow, and judged at the end */
  function Sparring({ level = 1, front = 'L', lesson = null } = {}) {
    const { ARRIVE, BLOWS, ROUNDS, WORK } = g.REGLAGES.sparring,
      S = g.Sparring({
        level: lesson ? 1 : Math.min(3, level + 1),
        lead: front,
        style: lesson ? lesson.style : '',
      }),
      KEYS = { L: 'main gauche', R: 'main droite', esquive: 'les esquives', geste: 'le type de coup' };
    let phase = 'start',
      left = WORK,
      match = Match();
    return {
      real: true,
      public: false,
      blows: BLOWS,
      style: lesson ? lesson.rival : null,
      round: Infinity,
      again: 'Recommencer',
      next: o => Sparring({ ...o, lesson }),
      get calm() {
        return !S.free;
      },
      get left() {
        return left;
      },
      get resting() {
        return phase === 'rest';
      },
      saw(t, e, me) {
        S.saw(t, e);
        /* free sparring: as in a fight */
        if (S.free) return match.saw(t, e, me);
        if (e.type === 'far') return { text: 'Trop loin : avance', tone: 'warn' };
        return e.by === 1 && /hit|block|miss/.test(e.type)
          ? { text: his(e), tone: e.type === 'hit' ? 'bad' : 'good' }
          : null;
      },
      tick(t, s) {
        const was = phase,
          r = S.tick(t, { busy: s.busy, dazed: s.me.dazed }),
          fresh = r.phase !== was;
        phase = r.phase;
        left = r.left;
        if (fresh && phase === 'free') match = Match();
        const free =
          phase === 'free' && !r.say ? match.tick(t, { ...s, left: r.left, hp: [100, 100] }) : null;
        return {
          say: r.say || (free ? free.say : ''),
          word: free ? free.word : '',
          note: r.say ? ['sparring', r.say] : free ? free.note : null,
          text: phase === 'rest' ? 'Repos' : r.text,
          small:
            phase === 'free' ? 'Échange libre' : phase === 'rest' ? '' : `Round ${r.round} sur ${ROUNDS}`,
          foe: r.foe && { ...r.foe, within: ARRIVE },
          fresh: fresh && phase === 'work',
          done: phase === 'end',
        };
      },
      end({ left }) {
        const r = S.result(),
          worst = Object.entries(r.missed).sort((a, b) => b[1] - a[1])[0];
        if (lesson) {
          const q = lesson.judge(r);
          return {
            title: 'Leçon ' + q.title,
            text: q.text,
            say: q.say,
            ok: q.ok,
            note: ['leçon', { ...r, ok: q.ok }],
          };
        }
        return {
          title: left ? 'Sparring arrêté' : 'Sparring terminé',
          text:
            `${r.done} consigne${s(r.done)} réussie${s(r.done)} sur ${r.asked}.` +
            (r.dodges ? ` Coups esquivés : ${r.dodged} sur ${r.dodges}.` : '') +
            (worst && worst[1] > 1 ? ` À revoir : ${KEYS[worst[0]]}, ou un geste que je n’ai pas vu.` : ''),
          note: ['bilan', r],
        };
      },
    };
  }
  g.Meneur = { Match, Calibrage, Sparring };
})(typeof window !== 'undefined' ? window : globalThis);
