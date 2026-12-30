/* Before the fight: a few punches asked one by one. Which ones are read, and towards where does he strike?
   No camera, no screen, no clock.
   Etalon() -> tick(t, punches) -> { text, n, of, say, cue, ask, done }. punches: new ones of Joueur; a
   punch on the voice counts too. say: sentence for the voice, cue: strike now, ask: { k, h } of that cue;
   each given once. t stops when nobody is seen.
   result() -> { rows: [{ k, h, of, seen, right }], axis: deg or null } */
(function (g) {
  const PLAN = [
      ['d', 0],
      ['d', 1],
      ['c', 0],
      ['c', 1],
      ['u', 0],
      ['u', 1],
    ],
    EACH = 3,
    SAY = 2.6,
    WAIT = 2.6 /* s to strike */,
    BACK = 1 /* s to come back on guard */,
    AGAIN = 2,
    EARLY = 0.5;
  const WORD = {
      d: ['Direct gauche', 'Direct droit'],
      c: ['Crochet gauche', 'Crochet droit'],
      u: ['Uppercut gauche', 'Uppercut droit'],
    },
    VOICE = {
      d: ['Direct du gauche.', 'Direct du droit.'],
      c: ['Crochet du gauche.', 'Crochet du droit.'],
      u: ['Uppercut gauche, de bas en haut.', 'Uppercut droit, de bas en haut.'],
    },
    MISS = ['Je n’ai pas vu la gauche. On la refait.', 'Je n’ai pas vu la droite. On la refait.'];
  function Etalon() {
    const rows = PLAN.map(([k, h]) => ({ k, h, of: 0, seen: 0, right: 0 })),
      aims = [];
    let i = 0,
      phase = 'new',
      from = 0,
      got = null,
      gotAt = 0,
      again = 0;
    function tick(t, L = []) {
      const out = {};
      if (phase === 'done') return { text: '', n: rows.length * EACH, of: rows.length * EACH, done: true };
      if (phase === 'new') {
        phase = 'say';
        from = t;
        again = 0;
        out.say = VOICE[rows[i].k][rows[i].h];
      }
      const r = rows[i];
      /* he may strike on the voice, before the signal */
      if (phase === 'say' && t - from > EARLY) {
        const p = L.find(p => p.h === r.h && !p.no);
        if (p) {
          phase = 'go';
          from = t;
          got = p;
          gotAt = t;
          out.ask = { k: r.k, h: r.h, early: true };
        }
      }
      if ((phase === 'say' && t - from >= SAY) || (phase === 'back' && t - from >= BACK)) {
        phase = 'go';
        from = t;
        got = null;
        out.cue = true;
        out.ask = { k: r.k, h: r.h };
      } else if (phase === 'go') {
        if (!got && (got = L.find(p => p.h === r.h) || null) && !got.no) gotAt = t;
        /* the kind of a punch may be corrected just after it left, and the arm is not open yet */
        if (got && got.no) got = null;
        if (got ? t - gotAt > 0.35 : t - from > WAIT) {
          if (!got && again < AGAIN) {
            again++;
            phase = 'say';
            from = t;
            out.say = MISS[r.h];
          } else {
            r.of++;
            if (got) {
              r.seen++;
              if (got.kind === r.k) r.right++;
              if (r.k === 'd' && got.open > 0.8) aims.push(got.aim);
            }
            phase = 'back';
            from = t;
            if (r.of >= EACH) {
              i++;
              phase = i < rows.length ? 'new' : 'done';
            }
          }
        }
      }
      const q = rows[Math.min(i, rows.length - 1)];
      return {
        ...out,
        text: phase === 'done' ? '' : WORD[q.k][q.h],
        n: rows.reduce((a, r) => a + r.of, 0),
        of: rows.length * EACH,
        go: phase === 'go',
        done: phase === 'done',
      };
    }
    const med = L => {
      const s = L.slice().sort((a, b) => a - b),
        n = s.length;
      return n % 2 ? s[n >> 1] : (s[n / 2 - 1] + s[n / 2]) / 2;
    };
    return {
      tick,
      result: () => ({ rows, axis: aims.length >= 3 ? Math.max(-80, Math.min(80, med(aims))) : null }),
    };
  }
  /* what to tell him: one line, then one advice */
  Etalon.sum = ({ rows, axis }) => {
    const KIND = { d: 'Directs', c: 'Crochets', u: 'Uppercuts' },
      by = Object.keys(KIND).map(k => {
        const R = rows.filter(r => r.k === k),
          n = R.reduce((a, r) => a + r.right, 0),
          of = R.reduce((a, r) => a + r.of, 0);
        return { k, n, of };
      }),
      worst = by.filter(b => b.n < 0.67 * b.of).sort((a, b) => a.n / a.of - b.n / b.of)[0];
    const TIP = {
      d: 'Directs : tends bien le bras.',
      c: 'Crochets : garde le coude plié.',
      u: 'Uppercuts : décolle le poing du visage et monte de bas en haut.',
    };
    return {
      line: 'Reconnus. ' + by.map(b => `${KIND[b.k]} : ${b.n} sur ${b.of}`).join('. ') + '.',
      tip:
        axis !== null && Math.abs(axis) > 60
          ? 'Tu frappes presque de côté : tourne-toi un peu vers le téléphone.'
          : worst
            ? TIP[worst.k]
            : 'Tes coups sont bien lus.',
    };
  };
  g.Etalon = Etalon;
})(typeof window !== 'undefined' ? window : globalThis);
