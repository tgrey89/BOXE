/* Which opponent makes him progress, from his lessons and his fights. No screen, no memory, no clock: the
   page gives what it kept.
   Compteur() -> { saw(t, e), sum() }: counts one fight. e: event of combat.js.
     sum() -> { in, hit, block, out, body, own, far, read, back }: punches received, those that touched, were
     blocked, dodged, went to the body ; his own, out of reach, read, answered at once
   Conseil(lessons, fights, coach) -> { theme, style, why, order } ; coach: style of his coach
     lessons: [{ time: s, guard: %, faults: [[key, count]] }], fights: [sum()], the last one at the end
     theme: null when nothing stands out: the style then only answers the one of the coach
   Conseil.after(theme, now, before) -> what became of it in the last fight, or ''.
   Only what was seen counts: too few punches or seconds say nothing */
(function (g) {
  if (typeof require === 'function') require('../reglages/reglages.js');
  const { THEMES, LAST, FADE, LESSON, PUNCHES, STRONG, COACH, ORDERS } = g.REGLAGES.conseil;
  /* part of what went well, 0..1, or null */
  const part = (n, of) => (of >= PUNCHES ? n / of : null);
  const WELL = {
    garde: f => part(f.block, f.block + f.hit),
    esquive: f => part(f.out, f.in),
    retour: f => part(f.own - f.back, f.own),
    distance: f => part(f.own - f.far, f.own),
    variete: f => part(f.own - f.read, f.own),
  };
  function Compteur() {
    const N = { in: 0, hit: 0, block: 0, out: 0, body: 0, own: 0, far: 0, read: 0, back: 0 };
    let last = -99;
    return {
      saw(t, e) {
        if (!/^(hit|block|miss|far)$/.test(e.type)) return;
        if (e.by === 0) {
          N.own++;
          if (e.type === 'far') N.far++;
          else if (e.read && e.type !== 'hit') N.read++;
          last = t;
          return;
        }
        /* a punch that he misses by himself is no dodge */
        if (e.type === 'far' || (e.type === 'miss' && !e.dodged)) return;
        N.in++;
        if (e.type === 'block') N.block++;
        else if (e.type === 'miss') N.out++;
        else {
          N.hit++;
          if (e.body) N.body++;
          /* one punch is answered once */
          if (t - last < g.REGLAGES.conseil.BACK) N.back++;
          last = -99;
        }
      },
      sum: () => ({ ...N }),
    };
  }
  /* mean of L ([value or null], oldest first), the last ones count more */
  const mean = L => {
    let a = 0,
      b = 0;
    L.slice(-LAST)
      .reverse()
      .forEach((x, i) => {
        if (x === null || !Number.isFinite(x)) return;
        a += x * FADE ** i;
        b += FADE ** i;
      });
    return b ? a / b : null;
  };
  /* how far from good, 1: to be worked on */
  function weak(k, lessons, fights) {
    const T = THEMES[k],
      said = mean(
        lessons.map(s => {
          if (!T.faults || !(s.time >= LESSON)) return null;
          const n = (s.faults || []).filter(f => T.faults.test(f[0])).reduce((a, f) => a + f[1], 0),
            low = T.guard && Number.isFinite(s.guard) ? (100 - s.guard) / (100 - T.guard) : 0;
          return Math.max((60 * n) / s.time / T.rate, low);
        }),
      ),
      well = mean(fights.map(WELL[k])),
      fought = well === null ? null : (1 - well) / (1 - T.good);
    return said === null && fought === null ? null : Math.max(said || 0, fought || 0);
  }
  function Conseil(lessons = [], fights = [], coach = '') {
    const L = Object.keys(THEMES)
        .map(k => [k, weak(k, lessons, fights)])
        .filter(x => x[1] !== null)
        .sort((a, b) => b[1] - a[1]),
      theme = L.length && L[0][1] > STRONG ? L[0][0] : null;
    if (!L.length) return null;
    const style = theme ? THEMES[theme].style : COACH[coach] || COACH.classique;
    return {
      theme,
      style,
      why: theme ? THEMES[theme].why : 'Aucun point faible net. Il complète le style de ton coach.',
      order: ORDERS[style],
    };
  }
  Conseil.after = (theme, now, before) => {
    if (!theme || !WELL[theme]) return '';
    const a = WELL[theme](now),
      b = mean(before.map(WELL[theme])),
      pc = x => Math.round(100 * x) + ' %';
    return a === null
      ? ''
      : `Ton objectif, ${THEMES[theme].goal} : ${pc(a)}${b === null ? '' : ', contre ' + pc(b) + ' avant'}.`;
  };
  Conseil.phrases = () => Object.values(ORDERS);
  Conseil.WELL = WELL;
  g.Conseil = Conseil;
  g.Compteur = Compteur;
})(typeof window !== 'undefined' ? window : globalThis);
