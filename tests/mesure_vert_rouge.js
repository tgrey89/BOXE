/* fair green and red: real punches of the video cut into series, each taken as an order */
const BRIQUE = require('../outils/briques.js');
const fs = require('fs');
for (const f of ['m3', 'swing', 'scene', 'solve', 'track', 'boxing', 'eye']) require(BRIQUE(f));
Eye.NOSE = Solve.KP[0];
const G = {
  L: [
    6, 20, 32, 48, 84, 132, 165, 182, 241, 264, 280, 333, 344, 394, 428, 470, 480, 512, 532, 546, 581, 612,
    628,
  ],
  R: [63, 96, 150, 206, 312, 354, 408, 444, 490, 522, 620],
};
const A = [...G.L.map(k => [k / 30, 'L']), ...G.R.map(k => [k / 30, 'R'])]
    .sort((a, b) => a[0] - b[0])
    .filter(a => a[0] > 0.6),
  i = JSON.parse(fs.readFileSync(__dirname + '/../donnees/shadow.json')),
  R = Scene.camera(i.tilt, i.roll);
let seed = 7;
const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const greedy = (E, W) => {
  let n = 0;
  for (const q of E) if (n < W.length && q.hand === W[n]) n++;
  return n >= W.length;
};
for (const fps of [30, 15, 12, 10]) {
  let n = 0,
    s = 0,
    f = 0,
    x = 0,
    xf = 0,
    none = 0;
  for (let rep = 0; rep < 4; rep++) {
    const e = Eye({ height: 1.76 }),
      H = [],
      F = [];
    for (let t = 0; t < i.obs.length / 30 - 0.01; t += (1 / fps) * (0.7 + 0.6 * rnd())) {
      H.push(...e.push(t, i.obs[Math.min(i.obs.length - 1, Math.round(t * 30))], R, i.W, i.H));
      for (const q of e.state().faint) if (!F.includes(q)) F.push(q);
    }
    for (const len of [1, 2, 3])
      for (let k = 0; k + len <= A.length; k++) {
        const S = A.slice(k, k + len),
          W = S.map(a => a[1]),
          a = S[0][0] - 0.25,
          b = S[len - 1][0] + 0.25,
          h = H.filter(q => q.t > a && q.t < b),
          all = [
            ...h,
            ...F.filter(
              q => q.t > a && q.t < b && !h.some(p => p.hand === q.hand && Math.abs(p.t - q.t) < 0.25),
            ),
          ].sort((p, q) => p.t - q.t);
        n++;
        if (greedy(h, W)) s++;
        if (greedy(all, W) || greedy(h, W)) f++;
        if (!h.length) none++;
        const W2 = [...W, 'R'];
        /* asked one more right than thrown */
        x++;
        if (greedy(h, W2)) xf += 0;
        if (greedy(all, W2)) xf++;
      }
  }
  console.log(
    fps,
    'i/s : série réussie vue verte',
    ((100 * s) / n).toFixed(0) + ' % (coups sûrs seuls) ->',
    ((100 * f) / n).toFixed(0) + ' % (avec coups probables) | un coup de moins que demandé, vu vert à tort',
    ((100 * xf) / x).toFixed(0) + ' %',
  );
}
