/* direct, hook and uppercut on a simulated boxer, well and badly done, face on and three quarters: the
   kind, the readings of the fault, a hand that only drops, and no blame when a punch was not seen. node
   tests/test_coups.js */
const BRIQUE = require('../outils/briques.js');
for (const f of ['m3', 'boxing', 'eye', 'session']) require(BRIQUE(f));
Eye.NOSE = 24;
let bad = 0,
  seed = 5;
const { unit, add, mul, lerp } = M3,
  rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647,
  noise = () => 0.014 * (rnd() + rnd() + rnd() - 1.5);
/* directions [outside, up, forward] of the upper arm then of the forearm, at parts of the punch */
const GUARD = [
    [0.35, -0.72, 0.6],
    [-0.35, 0.85, 0.18],
  ],
  HIT = {
    direct: [0.36, [0.45, [0.05, 0.1, 1], [-0.1, 0.25, 1]]],
    hook: [
      0.46,
      [0.27, [0.8, -0.12, 0.55], [-0.1, 0.35, 0.93]],
      [0.5, [0.42, -0.03, 0.9], [-0.95, 0.1, 0.25]],
      [0.64, [0.12, -0.05, 0.98], [-0.97, 0.12, -0.05]],
    ],
    lowhook: [
      0.46,
      [0.27, [0.6, -0.75, 0.45], [0.1, 0.1, 1]],
      [0.5, [0.28, -0.72, 0.7], [-0.85, 0.35, 0.4]],
      [0.64, [0.05, -0.72, 0.7], [-0.92, 0.38, 0.05]],
    ],
    upper: [
      0.48,
      [0.3, [0.22, -0.96, 0.1], [-0.1, -0.05, 0.99]],
      [0.55, [0.08, -0.6, 0.8], [-0.12, 0.88, 0.46]],
    ],
    openupper: [
      0.5,
      [0.3, [0.22, -0.96, 0.1], [0, -0.55, 0.83]],
      [0.55, [0.08, -0.05, 1], [-0.1, 0.42, 0.9]],
    ],
    hang: [
      0.7,
      [0.4, [0.12, -0.98, 0.15], [-0.15, -0.5, 0.85]],
      [0.55, [0.12, -0.98, 0.15], [-0.15, -0.5, 0.85]],
    ],
  };
function body(t, move, j, view) {
  const J = Array.from({ length: 33 }, () => [0, 0, 0]),
    c = Math.cos(view),
    s = Math.sin(view),
    [D, ...K] = HIT[move],
    u = (t - 1.5) / D,
    k = [[0, ...GUARD], ...K, [1, ...GUARD]],
    turn = 0.6 + (u > 0 && u < 1 ? (j ? -0.9 : 0.4) * Math.sin(Math.PI * u) ** 2 : 0),
    x = [Math.cos(turn), 0, Math.sin(turn)];
  J[1] = mul(x, 0.06);
  J[2] = mul(x, -0.06);
  J[4] = [0.13, -0.4, 0.3];
  J[5] = [-0.18, -0.42, 0];
  J[7] = [0.13, -0.8, 0.33];
  J[8] = [-0.13, -0.8, -0.33];
  J[24] = [0, 0.7, 0.15];
  for (const i of [0, 1]) {
    const S = i ? -1 : 1,
      on = i === j && u > 0 && u < 1;
    let q = GUARD;
    if (on) {
      let n = 0;
      while (u > k[n + 1][0]) n++;
      const w = (1 - Math.cos((Math.PI * (u - k[n][0])) / (k[n + 1][0] - k[n][0]))) / 2;
      q = [1, 2].map(a => lerp(k[n][a], k[n + 1][a], w));
    }
    const v = q.map(d => unit([S * d[0], d[1], d[2]]));
    J[16 + i] = add([0, 0.54, 0], mul(x, 0.184 * S));
    J[18 + i] = add(J[16 + i], mul(v[0], 0.262));
    J[20 + i] = add(J[18 + i], mul(v[1], 0.262));
  }
  return J.map(p => [c * p[0] - s * p[2] + noise(), -p[1] + noise(), -(s * p[0] + c * p[2]) + noise()]);
}
const see = (move, j, fps, view, told) => {
  const e = Eye({ height: 1.7 }),
    H = [];
  for (let t = 0; t < 2.8; t += 1 / fps)
    H.push(
      ...e.push(
        t,
        { J: body(t, move, j, view), P: Array(33).fill([500, 900]), U: Array(33).fill(0.01) },
        [1, 0, 0, 0, 1, 0, 0, 0, 1],
        1080,
        1920,
        /* the network looks at every image, and most often says nothing */
        told ? (t >= told.t && t < told.t + 1 / fps ? [told] : []) : null,
      ),
    );
  return H;
};
const WANT = {
  direct: q => q.kind === 'direct' && q.el > 135 && q.turn > 12,
  hook: q => q.kind === 'crochet' && q.el < 140 && q.top > -9,
  lowhook: q => q.kind === 'crochet' && q.top < -14,
  upper: q => q.kind === 'uppercut' && q.at < 120 && q.slope > 40,
  openupper: q => q.at > 130,
};
/* a bent punch may be missed when the pictures are few (it is then a probable one), never misread */
for (const move in HIT)
  for (const fps of [30, 15]) {
    let n = 0,
      seen = 0,
      wrong = [];
    for (const j of [0, 1])
      for (const view of [0, 0.7, -0.7])
        for (let k = 0; k < 3; k++) {
          const H = see(move, j, fps, view);
          n++;
          if (H.length) seen++;
          if (move === 'hang' ? H.length : H.length > 1 || H.some(q => q.hand !== 'LR'[j] || !WANT[move](q)))
            wrong.push(
              'LR'[j] +
                view +
                ' ' +
                H.map(
                  q =>
                    q.hand +
                    ' ' +
                    q.kind +
                    ' ' +
                    ['el', 'at', 'slope', 'top', 'turn'].map(k => k + ' ' + Math.round(q[k])).join(' '),
                ),
            );
        }
    const ok =
      !wrong.length && (move === 'hang' || seen >= n * (move === 'direct' ? 1 : fps > 20 ? 0.5 : 0.15));
    bad += !ok;
    console.log(
      ok ? 'ok  ' : 'FAUX',
      move.padEnd(10),
      fps + ' i/s',
      `vus ${seen}/${n}`,
      wrong.length ? `mal lus ${wrong.length} : ${wrong[0]}` : '',
    );
  }
/* with the network of gestes (lib/lecture/joueur.js): a bent punch it saw leaving is always measured,
   once, and bears the name the network gave */
for (const [move, kind, name] of [
  ['hook', 'c', 'crochet'],
  ['upper', 'u', 'uppercut'],
  ['hook', 'u', 'uppercut'],
]) {
  const wrong = [];
  for (const fps of [30, 15, 8])
    for (const j of [0, 1])
      for (const view of [0, 0.7, -0.7]) {
        const H = see(move, j, fps, view, { t: 1.5, h: j, kind });
        if (H.length !== 1 || H[0].hand !== 'LR'[j] || H[0].kind !== name)
          wrong.push(fps + ' i/s ' + 'LR'[j] + view + ' : ' + H.map(q => q.hand + ' ' + q.kind).join(', '));
      }
  bad += !!wrong.length;
  console.log(
    wrong.length ? 'FAUX' : 'ok  ',
    `${move} dit « ${name} » par le réseau : vu une fois`,
    wrong[0] || '',
  );
}
/* a punch the network withdrew (no), even with a long arm, or a hand that did not move is not a punch:
   when the network looks, it alone says that a punch left */
{
  const none =
      see('hang', 0, 15, 0, { t: 1.5, h: 0, kind: 'd', no: true }).length +
      see('direct', 0, 30, 0, { t: 1.5, h: 0, kind: 'd', no: true }).length,
    still = see('hang', 1, 15, 0, { t: 0.6, h: 1, kind: 'c' }).length;
  bad += !!(none || still);
  console.log(
    none || still ? 'FAUX' : 'ok  ',
    'coup retiré par le réseau, ou main immobile : rien',
    none,
    still,
  );
}
/* the first of two punches of a hand is not seen: the next one, a hook, must not be blamed as a short
   straight punch */
for (const [name, hide, el, want] of [
  ['coup non vu, pas de reproche', true, 95, false],
  ['direct trop court, reproche', false, 100, true],
]) {
  let t = 0,
    last = '',
    todo = [],
    until = 0;
  const faint = [];
  const s = Session(
    { rnd, rounds: 1, work: 60, rest: 10, eyes: true, mode: 'guide', level: 2, side: 'L' },
    {
      busy: () => t < until,
      say(x) {
        until = t + 0.3 + 0.05 * x.length;
      },
    },
    () => {},
  );
  for (; t < 120 && s.phase !== 'end'; t += 0.07) {
    const now = todo.filter(p => p.t + 0.2 <= t);
    todo = todo.filter(p => p.t + 0.2 > t);
    const v = s.tick(t, now, {
      seen: true,
      feet: true,
      low: [-2, -2],
      width: 1.5,
      knee: [28, 30],
      out: [10, 10],
      lead: 'L',
      busy: [false, false],
      faint: faint.filter(p => p.t + 0.2 <= t),
      slow: false,
      rough: false,
    });
    if (v.order && v.order !== last) {
      const h = v.parts.flatMap(p =>
          p.text === 'une-deux' ? ['L', 'R'] : Array(p.n).fill(/gauche/.test(p.text) ? 'L' : 'R'),
        ),
        k = v.parts.flatMap(p => Array(p.n).fill((p.text.match(/crochet|uppercut/) || ['direct'])[0])),
        from = until + 0.2;
      h.forEach((hand, i) => {
        if (hide && h.indexOf(hand) === i && h.lastIndexOf(hand) > i) {
          faint.push({ t: from + 0.35 * i, hand });
          return;
        }
        todo.push({
          t: from + 0.35 * i,
          hand,
          kind: k[i],
          el: k[i] === 'direct' ? (hide ? 160 : el) : 95,
          at: 90,
          slope: 60,
          top: -2,
          lift: -2,
          rise: 20,
          shift: 10,
          go: [-10, 10],
          drop: 0,
          back: 0.2,
          turn: 30,
        });
      });
    }
    last = v.order;
  }
  const got = s.report().faults.some(f => f.k === 'short'),
    ok = got === want;
  bad += !ok;
  console.log(ok ? 'ok  ' : 'FAUX', name);
}
process.exit(bad ? 1 : 0);
