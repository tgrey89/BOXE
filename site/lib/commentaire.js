/* What the coach says during the fight. Commentaire({ rnd }) -> { saw(t, e, power), tick(t, s) -> null or
   { say, text } }. No sound, no screen, no clock.
   A praise belongs to a punch just seen: said at once or never. An advice belongs to what lasted: one at a
   time, never the same twice in a row, and only on what was seen.
   s: { busy, hp: [me, him], me, him: Souffle, left, round, low: his two hands seen low, style } */
(function (g) {
  const SAY = {
    hook: ['Beau crochet !', 'Quel crochet !'],
    upper: ['Bel uppercut !', 'Superbe uppercut !'],
    straight: ['Beau direct !', 'En plein dedans !'],
    body: ['Au corps, très bien !', 'Oui, au corps !'],
    dodge: ['Belle esquive !', 'Bien esquivé !'],
    back: ['Bien reculé !'],
    counter: ['Joli contre !', 'Quel contre !'],
    series: ['Bel enchaînement !', 'Oui, enchaîne !'],
    block: ['Bien bloqué !', 'Bonne garde !'],
    breath: ['Souffle, garde haute.'],
    guard: ['Remonte ta garde !'],
    elbows: ['Serre les coudes !'],
    head: ['Bouge la tête !'],
    read: ['Il te lit, varie tes coups.'],
    done: ['Il fatigue, vas-y !'],
    turn: ['Tourne-toi vers le téléphone.'],
    feet: ['Écarte les pieds.'],
    hips: ['Tourne les épaules !'],
    go: ['Allez, on frappe !'],
    hurt: ['Attention, protège-toi !'],
    rush: ['Moins vite, garde ton souffle.'],
    half: ['Moitié du round.'],
    ten: ['Dix secondes, à fond !'],
    ko: ['K.-O. ! Magnifique !'],
    won: ['Bravo, tu as gagné !'],
    lost: ['Il gagne cette fois. On y retourne ?'],
  };
  /* s: between two sentences, after a praise, between two advices, before the same advice comes back */
  const GAP = 1.6,
    PRAISE = 4.5,
    ADVICE = 9,
    SAME = 28,
    FRESH = 0.5;
  function Commentaire({ rnd = Math.random } = {}) {
    let ready = null,
      spoke = -9,
      praised = -9,
      advised = -9,
      start = null,
      lowAt = null,
      half = false,
      ten = false,
      mine = [],
      his = [],
      blocks = 0,
      ways = [],
      hint = {},
      lastPunch = 0;
    const at = {},
      turn = {};
    const pick = k => {
      const L = SAY[k];
      turn[k] = ((turn[k] === undefined ? Math.floor(rnd() * L.length) : turn[k]) + 1) % L.length;
      return L[turn[k]];
    };
    const praise = (t, k, n, sure) => {
      if (!ready || t - ready.t > FRESH || n > ready.n) ready = { t, k, n, sure };
    };
    /* e: event of combat.js ; power: 0..1.5, how hard it was */
    function saw(t, e, power = 1) {
      if (e.by === 0 && /hit|block|miss|far/.test(e.type)) {
        lastPunch = t;
        mine = mine.filter(p => t - p.t < 9).concat({ t, ok: e.type === 'hit', f: e.force });
        if (e.k === 'd' && e.aim !== undefined) ways = [...ways, e.aim].slice(-4);
        if (e.read && e.type !== 'hit') hint.read = t;
        if (e.type === 'hit') {
          const row = mine.filter(p => t - p.t < 2.2 && p.ok).length;
          if (e.open) praise(t, 'counter', 5, 1);
          else if (row > 2) praise(t, 'series', 4, 0.9);
          else if (power > 0.75)
            praise(
              t,
              e.body ? 'body' : { c: 'hook', u: 'upper', d: 'straight' }[e.k],
              e.k === 'd' ? 2 : 3,
              e.k === 'd' && !e.body ? 0.5 : 0.9,
            );
        }
      }
      if (e.by === 1 && /hit|block|miss/.test(e.type)) {
        his = his.filter(p => t - p.t < 12).concat({ t, type: e.type, body: e.body, out: e.dodged });
        blocks = e.type === 'block' ? blocks + 1 : 0;
        if (e.dodged) praise(t, e.side === 'recul' ? 'back' : 'dodge', 3, 0.6);
        else if (blocks > 2) {
          blocks = 0;
          praise(t, 'block', 1, 0.7);
        }
      }
    }
    /* the first advice that holds is the most useful one */
    function advice(t, s) {
      const F = mine
          .map(p => p.f)
          .filter(Boolean)
          .slice(-5),
        n = f => F.filter(f).length,
        hits = his.filter(p => p.type === 'hit');
      lowAt = s.low ? (lowAt === null ? t : lowAt) : null;
      return [
        ['breath', s.me.dazed],
        ['hurt', s.hp[0] < 25 && hits.some(p => t - p.t < 4)],
        ['guard', lowAt !== null && t - lowAt > 1.2 && t - lastPunch > 1],
        ['rush', s.me.v < 0.35 && mine.filter(p => t - p.t < 5).length > 6],
        ['done', s.him.dazed],
        ['turn', ways.length > 3 && (ways.every(w => w > 60) || ways.every(w => w < -60))],
        ['elbows', hits.filter(p => p.body).length > 2],
        ['read', t - (hint.read === undefined ? -99 : hint.read) < 3],
        ['head', hits.filter(p => !p.body).length > 2 && !his.some(p => p.out)],
        ['feet', F.length > 3 && n(f => f.narrow && f.feet < 0.5) > 2],
        ['hips', F.length > 4 && n(f => f.turn < 0.5) > 3],
        ['go', t - Math.max(lastPunch, start) > 7 && s.me.v > 0.5],
      ].find(([k, on]) => on && t - (at[k] === undefined ? -99 : at[k]) > SAME);
    }
    function tick(t, s) {
      if (start === null) {
        start = lastPunch = t;
        advised = t - 2;
      }
      const a = advice(t, s);
      if (s.busy) {
        spoke = t;
        return null;
      }
      const out = (k, kind) => {
        const say = pick(k);
        spoke = t;
        at[k] = t;
        return { say, k, kind };
      };
      if (!half && s.left <= s.round / 2) {
        half = true;
        if (t - spoke > GAP) return out('half', 'time');
      }
      if (!ten && s.left <= 10.2) {
        ten = true;
        return out('ten', 'time');
      }
      if (s.left < 9) advised = t;
      if (ready && t - ready.t > FRESH) ready = null;
      if (ready && t - spoke > 0.5) {
        const p = ready;
        ready = null;
        if (t - praised > (p.n > 3 ? 2.5 : PRAISE) && rnd() < p.sure) {
          praised = t;
          return out(p.k, 'praise');
        }
      }
      if (a && t - spoke > GAP && t - advised > (a[0] === 'breath' || a[0] === 'hurt' ? 4 : ADVICE)) {
        advised = t;
        if (a[0] === 'turn') ways = [];
        return out(a[0], 'advice');
      }
      return null;
    }
    return { saw, tick };
  }
  Commentaire.SAY = SAY;
  g.Commentaire = Commentaire;
})(typeof window !== 'undefined' ? window : globalThis);
