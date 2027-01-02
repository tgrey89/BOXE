/* learning a style: each lesson played with simulated boxers, good and bad, then judged. What is not seen is
   never a failure. node tests/test_lecons.js */
const BRIQUE = require('../outils/briques.js');
for (const f of ['session', 'lecons', 'sparring', 'meneur']) require(BRIQUE(f));
let bad = 0;
const ok = (n, x, d = '') => {
  bad += !x;
  console.log(x ? 'ok  ' : 'FAUX', n, d);
};
const SAID = new Set([...Session.phrases(), ...Lecons.phrases()]),
  known = t => {
    const W = t.split(/(?<=[.!?]) /);
    for (let i = 0; i < W.length;) {
      let k = W.length;
      while (k > i && !SAID.has(W.slice(i, k).join(' '))) k--;
      if (k === i) return false;
      i = k;
    }
    return true;
  };
/* sees: part of his punches that the eye sees; does: part of the punches he throws; low: part of the time
   with a hand low; quit: s of the round when he stops */
function play(style, i, { sees = 1, does = 1, low = 0, quit = 1e9, hidden = false, seed = 7 } = {}) {
  let s = seed;
  const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647,
    out = { said: [], kinds: new Set(), orders: [], view: null };
  let t = 0,
    until = 0,
    begun = null,
    last = '',
    todo = [];
  const moves = [],
    dodges = [],
    S = Session(
      { ...Lecons.plan(style, i), eyes: true, strict: 2, side: null, rnd },
      {
        busy: () => t < until,
        say(x) {
          out.said.push(x);
          if (!known(x)) ok('phrase connue', false, x);
          until = t + 0.25 + 0.062 * x.length;
        },
      },
      () => {},
    );
  for (; t < 400 && S.phase !== 'end'; t += 0.07) {
    if (S.phase === 'round' && begun === null) begun = t;
    if (begun !== null && t - begun > quit) break;
    const now = todo.filter(p => p.t + 0.2 <= t);
    todo = todo.filter(p => p.t + 0.2 > t);
    for (const m of moves) if (m.t + 0.2 <= t && !dodges.includes(m)) dodges.push(m);
    const down = S.phase === 'round' && t % 10 < 10 * low,
      v = S.tick(t, now, {
        seen: true,
        feet: true,
        low: hidden && S.phase === 'round' ? [null, null] : [down ? 30 : -2, down ? 30 : -1],
        width: 1.5,
        knee: [28, 30],
        lead: 'L',
        out: [4, 4],
        lean: [22, 24],
        busy: [false, false],
        dodges,
        faint: [],
      });
    if (v.guide && !v.guide.hot) out.kinds.add(v.guide.kind + v.guide.side);
    if (v.order && v.order !== last) {
      out.orders.push([t - begun, v.order]);
      let at = t + 0.5 + 0.062 * v.order.length;
      for (const p of v.parts)
        for (let k = 0; k < p.n; k++, at += 0.3) {
          if (rnd() > does || rnd() > sees) continue;
          if (p.side) moves.push({ t: at, side: p.side, out: 18, dip: 4 });
          else
            todo.push({
              t: at,
              hand: p.hand || (k ? 'R' : 'L'),
              kind: 'direct',
              el: 158,
              rise: 15,
              lift: 0,
              drop: 0,
              back: 0.25,
              turn: 30,
              go: [-2, 15],
            });
        }
    }
    last = v.order;
  }
  out.r = S.report();
  return { ...out, j: Lecons.judge(style, i, out.r) };
}
const many = (style, i, o, n = 200) =>
  Array.from({ length: n }, (_, k) => play(style, i, { ...o, seed: 101 + 37 * k }).j.ok);
const part = (L, x) => L.filter(y => y === x).length / L.length;
const pc = x => Math.round(100 * x) + ' %';

for (const style of Lecons.styles()) {
  const L = Lecons.list(style);
  ok(`${style} : un style du coach, un adversaire qui existe`, Session.STYLES[style] && Lecons.rival(style));
  L.forEach((q, i) => {
    if (q.ring) return;
    const a = play(style, i),
      b = play(style, i, { quit: 15 });
    ok(`${style} ${i + 1}, bien faite`, a.j.ok === true, a.j.text);
    ok(
      `${style} ${i + 1}, rien à corriger`,
      !a.r.faults.length && !a.said.some(x => /Allez|round numéro/.test(x)),
    );
    ok(`${style} ${i + 1}, arrêtée tôt : pas un échec`, b.j.ok === null, b.j.text);
    if (q.pass !== 'series') return;
    /* eight in ten series of a good boxer come out green on a phone: one punch seen in ten is lost */
    const good = part(many(style, i, { sees: 0.9 }), true),
      poor = part(many(style, i, { does: 0.5 }), true),
      gone = many(style, i, { sees: 0.1 }, 40);
    ok(`${style} ${i + 1}, un coup sur dix non vu : réussie`, good >= 0.95, pc(good));
    ok(`${style} ${i + 1}, un coup sur deux donné : à refaire`, poor <= 0.1, pc(poor));
    ok(`${style} ${i + 1}, presque rien de vu : pas jugée`, part(gone, false) < 0.1, pc(part(gone, null)));
  });
}
{
  const g = play('distance', 0, { low: 0.4 }),
    h = play('distance', 0, { hidden: true });
  ok('garde basse quatre dixièmes du temps : à refaire', g.j.ok === false, g.j.text);
  ok('mains invisibles : pas jugée', h.j.ok === null, h.j.text);
  ok(
    'les déplacements se disent souvent',
    play('distance', 1).said.filter(x => /pas|Recule/.test(x)).length > 5,
  );
  const d = play('distance', 2);
  ok('le mannequin montre les deux directs', d.kinds.has('directL') && d.kinds.has('directR'), [...d.kinds]);
  const e = play('distance', 3),
    gap = (a, b) => {
      const T = e.orders.map(x => x[0]).filter(x => x >= a && x < b);
      return (T[T.length - 1] - T[0]) / (T.length - 1);
    };
  ok(
    'le rythme monte',
    gap(0, 35) > 1.25 * gap(50, 90),
    `${gap(0, 35).toFixed(1)} s puis ${gap(50, 90).toFixed(1)} s`,
  );
  ok('avec des esquives', e.orders.some(x => /squive/.test(x[1])) && !e.kinds.has('rollL'));
}
{
  let kept = {};
  ok('au début, une seule leçon', Lecons.at(kept, 'distance').open === 0);
  kept = Lecons.after(kept, 'distance', 0, true);
  kept = Lecons.after(kept, 'distance', 1, false);
  const q = Lecons.at(kept, 'distance');
  ok('passée sans être réussie', q.open === 2 && q.won.join() === '0');
  ok(
    'mémoire abîmée',
    [null, 3, { distance: 5 }, { distance: { open: 99, won: 'x' } }].every(x => {
      const q = Lecons.at(x, 'distance');
      return q.open >= 0 && q.open < 5 && !q.won.length;
    }),
  );
  ok(
    'la dernière réussie reste ouverte',
    Lecons.at(Lecons.after(kept, 'distance', 4, true), 'distance').open === 4,
  );
}
{
  const S = Lecons.list('distance').length - 1,
    j = (done, asked) => Lecons.judge('distance', S, { asked, done }).ok;
  ok(
    'le ring : jugé au-delà de quelques consignes',
    j(3, 4) === null && j(15, 20) === true && j(6, 20) === false,
  );
  const m = Meneur.Sparring({
    level: 3,
    lesson: { style: 'distance', rival: 'pression', judge: r => Lecons.judge('distance', S, r) },
  });
  ok(
    'le ring : adversaire et bilan de la leçon',
    m.style === 'pression' && m.end({ left: true }).ok === null,
  );
  ok('le ring : la leçon revient avec Recommencer', m.next({ level: 1 }).style === 'pression');
}
process.exit(bad ? 1 : 0);
