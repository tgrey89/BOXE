/* arm detector of the phone app on simulated punches at known times: 2 body sizes, 2 orientations, with a
   slow reach that is not a punch and a hidden hand. node tests/test_arm.js */
const BRIQUE = require('../outils/briques.js');
for (const f of ['m3', 'boxing']) require(BRIQUE(f));
let bad = 0;
for (const size of [1, 0.8])
  for (const yaw of [0, 1.2])
    for (const hide of [false, true]) {
      const T = 150,
        c = Math.cos(yaw),
        s = Math.sin(yaw),
        J = [],
        U = [],
        b = (t, a, d) => (t > a && t < a + d ? Math.sin((Math.PI * (t - a)) / d) ** 2 : 0);
      for (let k = 0; k < T; k++) {
        const t = k / 30,
          j = Array.from({ length: 33 }, () => [0, 0, 0]),
          u = Array(33).fill(0.01);
        [
          [1, [1, 2.5], 4.1],
          [-1, [1.7, 3.4], 9],
        ].forEach(([g, ts, slow], i) => {
          const e = ts.reduce((q, a) => q + b(t, a, 0.36), 0) + b(t, slow, 0.85) * 0.9,
            m = (p, q) => p.map((v, n) => v + (q[n] - v) * e);
          j[16 + i] = [0.2 * g, -0.5, 0];
          j[18 + i] = m([0.24 * g, -0.24, -0.08], [0.18 * g, -0.48, -0.27]);
          j[20 + i] = m([0.1 * g, -0.42, -0.2], [0.1 * g, -0.5, -0.52]);
        });
        if (hide) u[21] = 0.08;
        J.push(j.map(p => [size * (c * p[0] + s * p[2]), size * p[1], size * (-s * p[0] + c * p[2])]));
        U.push(u);
      }
      const r = Boxing.armPeaks({ J, U }, 30).filter(p => p.strong),
        want = hide ? ['L1.2', 'L2.7'] : ['L1.2', 'R1.9', 'L2.7', 'R3.6'],
        got = r.map(p => p.hand + p.t.toFixed(1)),
        ok = got.join() === want.join();
      bad += !ok;
      console.log(
        ok ? 'ok  ' : 'FAUX',
        'taille',
        size,
        'orientation',
        yaw,
        hide ? 'main droite cachée' : '',
        got.join(' '),
      );
    }
process.exit(bad);
