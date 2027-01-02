/* ---- learning a style, one lesson after the other ----
   The lessons are in REGLAGES_COACH.lecons, one list a style; here: which plan the coach follows for
   each, whether it is passed, and what comes next. No screen, no camera, no memory of its own.
   Lecons.styles() -> keys of the styles that have lessons
   Lecons.list(style) -> [{ name, say, goal, ring }] ; ring: done in the ring (Meneur.Sparring)
   Lecons.plan(style, i) -> what Session needs (session.js)
   Lecons.judge(style, i, r) -> { ok: true | false | null, title, text, say }
     r: Session.report(), or the result of the sparring ; title: end of « Leçon 1 … »
     null: too little was seen to say, never a failure
   Lecons.at(kept, style) -> { open: last lesson open, won: [lessons passed] } ; kept: by the phone
   Lecons.after(kept, style, i, ok) -> what to keep ; ok false: the next one opens, this one is not
     passed */
(function (g) {
  if (typeof require === 'function') require('../reglages/reglages_coach.js');
  const { PASS, LEAST, WHOLE, FEW, styles } = g.REGLAGES_COACH.lecons;
  const list = k => (Object.hasOwn(styles, k) ? styles[k].list : []);
  const SAY = {
    yes: 'Leçon réussie. Tu peux passer à la suivante.',
    all: 'Leçon réussie. Tu connais les bases de ce style.',
    no: 'Pas encore. On refait la leçon.',
    unseen: 'Je n’ai pas assez vu pour juger. Vérifie la lumière et le cadrage.',
    short: 'Leçon arrêtée avant la fin. On la refait quand tu veux.',
  };
  function plan(style, i) {
    const { mode, level, work, focus, dodge, ...lesson } = list(style)[i];
    return {
      style,
      mode,
      level,
      work,
      focus,
      dodge: !!dodge,
      rounds: 1,
      rest: 30,
      known: false,
      lesson,
    };
  }
  function judge(style, i, r) {
    const L = list(style),
      q = L[i],
      say = (ok, k, text) => ({
        ok,
        title: ok ? 'réussie' : ok === false ? 'à refaire' : 'pas jugée',
        text,
        say: SAY[k],
      }),
      good = text => say(true, i < L.length - 1 ? 'yes' : 'all', text);
    if (!q.ring && r.time < WHOLE * q.work)
      return say(null, 'short', 'Va au bout de la leçon pour la valider.');
    if (q.pass === 'time') return good('Leçon faite. Tes déplacements ne sont pas notés.');
    if (q.pass === 'guard') {
      if (r.guard === null || r.seen < q.work / 2)
        return say(null, 'unseen', 'Je n’ai pas assez vu tes mains.');
      const text = `Garde haute ${r.guard} % du temps, il en faut ${PASS.guard}.`;
      return r.guard >= PASS.guard ? good(text) : say(false, 'no', text);
    }
    const n = r.asked - (r.skip || 0),
      text = `${r.done} série${r.done > 1 ? 's' : ''} vue${r.done > 1 ? 's' : ''} sur ${n}, il en faut ${Math.ceil(PASS.series * n)}.`;
    if (n < LEAST) return say(null, q.ring ? 'short' : 'unseen', 'Trop peu de séries jugées.');
    if (r.punches !== undefined && r.punches < FEW * n)
      return say(null, 'unseen', 'Je n’ai presque pas vu tes coups.');
    return r.done >= PASS.series * n ? good(text) : say(false, 'no', text);
  }
  function at(kept, style) {
    const q = (kept && typeof kept === 'object' && kept[style]) || {},
      top = list(style).length - 1,
      won = Array.isArray(q.won) ? q.won.filter(i => Number.isInteger(i) && i >= 0 && i <= top) : [];
    return { open: Number.isInteger(q.open) ? Math.max(0, Math.min(top, q.open)) : 0, won };
  }
  function after(kept, style, i, ok) {
    const { open, won } = at(kept, style);
    return {
      ...(kept && typeof kept === 'object' ? kept : {}),
      [style]: {
        open: Math.min(list(style).length - 1, Math.max(open, i + 1)),
        won: ok && !won.includes(i) ? [...won, i].sort() : won,
      },
    };
  }
  /* intro, teach and tips of the lessons are said by session.js; the series of the ring by sparring.js */
  const phrases = () => [
    ...new Set([
      ...Object.values(SAY),
      ...Object.values(styles).flatMap(s =>
        s.list.flatMap(q => [q.intro, ...(q.teach || []), ...(q.tips || [])].filter(Boolean)),
      ),
    ]),
  ];
  g.Lecons = {
    styles: () => Object.keys(styles),
    rival: k => styles[k].rival,
    list,
    plan,
    judge,
    at,
    after,
    phrases,
  };
})(typeof window !== 'undefined' ? window : globalThis);
