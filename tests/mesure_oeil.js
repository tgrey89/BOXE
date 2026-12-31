const BRIQUE = require('../outils/briques.js');
const fs = require('fs');
for (const f of ['m3', 'swing', 'scene', 'solve', 'track', 'boxing', 'eye']) require(BRIQUE(f));
Eye.NOSE = Solve.KP[0];
const M = M3;
const G = {
  L: [
    6, 20, 32, 48, 84, 132, 165, 182, 241, 264, 280, 333, 344, 394, 428, 470, 480, 512, 532, 546, 581, 612,
    628,
  ],
  R: [63, 96, 150, 206, 312, 354, 408, 444, 490, 522, 620],
};
const i = JSON.parse(fs.readFileSync(__dirname + '/../donnees/shadow.json')),
  R = Scene.camera(i.tilt, i.roll);
let seed = 7;
const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
for (const fps of [30, 20, 15, 12, 10, 8]) {
  const e = Eye({ height: 1.76 }),
    H = [],
    D = [];
  let n = 0;
  for (let t = 0; t < i.obs.length / 30 - 0.01; t += (1 / fps) * (0.7 + 0.6 * rnd())) {
    const k = Math.min(i.obs.length - 1, Math.round(t * 30));
    for (const p of e.push(t, i.obs[k], R, i.W, i.H)) {
      H.push(p);
      D.push(t - p.t);
    }
    n++;
  }
  const left = { L: [...G.L], R: [...G.R] },
    bad = [];
  let ok = 0;
  for (const h of H) {
    const F = left[h.hand],
      k = F.findIndex(q => Math.abs(q - h.t * 30) <= 6);
    if (k >= 0) {
      F.splice(k, 1);
      ok++;
    } else bad.push(h.t.toFixed(1) + h.hand);
  }
  if (ok < { 30: 29, 15: 27 }[fps] || bad.length > 2) process.exitCode = 1;
  console.log(
    fps,
    'i/s :',
    ok + '/34 en trop',
    bad.length,
    bad.join(' '),
    '| délai médian',
    M.median(D).toFixed(2),
    'max',
    Math.max(...D).toFixed(2),
    '| ratés',
    left.L.map(q => (q / 30).toFixed(1) + 'L')
      .concat(left.R.map(q => (q / 30).toFixed(1) + 'R'))
      .join(' '),
  );
}
const e = Eye({ height: 1.76 }),
  r = [];
i.obs.forEach((o, k) => {
  e.push(k / 30, o, R, i.W, i.H);
  if (k % 30 === 15) {
    const s = e.state();
    r.push(
      (k / 30).toFixed(1) +
        ' bas ' +
        s.low.map(v => (v === null ? '-' : v.toFixed(0))) +
        ' larg ' +
        (s.width === null ? '-' : s.width.toFixed(1)) +
        ' gen ' +
        s.knee.map(v => (v === null ? '-' : v.toFixed(0))) +
        ' av ' +
        (100 * s.ahead).toFixed(0) +
        s.lead +
        ' bras ' +
        s.busy.map(b => (b ? 1 : 0)) +
        ' tete ' +
        s.head.map(v => v.toFixed(0)),
    );
  }
});
console.log(r.join('\n'));
