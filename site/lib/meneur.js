/* Who leads what happens in the ring once both are in place: a fight, the calibration, later a guided
   sparring. No screen, no camera, no sound, no clock: arene.js asks and shows.
   A leader is:
     real     a true fight: public, bell, clock, blows that count, K.-O. Else the page keeps both whole
     calm     the other one does not strike by himself
     style    style imposed on the other one, or null: the one of the form
     round    s before the referee stops, or undefined: REGLAGES.depart.ROUND
     again    the button at the end
     punches(L)      only if it is needed: the new punches of Joueur
     saw(t, e, me)   an event of combat.js. me: Souffle of the person -> { text, tone } to show, or null.
                     tone: mine, good, bad, warn
     tick(t, s)      while the fight is on. s: { dt, busy: the voice speaks, hp: [me, him], me, him: Souffle,
                     left: s, low: hands seen low } -> null or { say: for the voice, word: for the eyes,
                     text, small: the big sign, cue: the beep, note: [name, data] for the notebook, done }
     end(s)          s: { left: stopped before the end, hp, level: name, style: key } -> { title, text,
                     say, points: ended without K.-O., axis: deg to keep, or undefined: the one that was
                     read, note } */
(function (g) {
  if (typeof require === 'function')
    ['./reglages.js', './adversaire.js', './commentaire.js', './etalon.js'].forEach(f => require(f));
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
      N = { hit: 0, got: 0, block: 0, dodge: 0 };
    return {
      real: true,
      calm: false,
      style: null,
      again: 'Recommencer',
      saw(t, e, me) {
        coach.saw(t, e, e.force ? e.force.pow * me.power() : 1);
        const own = e.by === 0;
        if (e.type === 'warn' || e.type === 'back') return null;
        if (e.type === 'tired')
          return own ? { text: 'Souffle !', tone: 'warn' } : { text: 'Il est à bout !', tone: 'good' };
        if (e.type === 'far') return { text: 'Trop loin : avance', tone: 'warn' };
        if (own) {
          if (e.type === 'hit') N.hit++;
          return { text: mine(e, me), tone: 'mine' };
        }
        if (e.type === 'hit') N.got++;
        else if (e.type === 'block') N.block++;
        else if (e.dodged) N.dodge++;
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
            `${level}, style ${st.name.toLowerCase()}. Tu l’as touché ${N.hit} fois. ` +
            `Tu as bloqué ${N.block} coup${s(N.block)}, esquivé ${N.dodge}, reçu ${N.got}. ` +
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
  g.Meneur = { Match, Calibrage };
})(typeof window !== 'undefined' ? window : globalThis);
