/* node outils/combat/gestes.js ["prises"] [dossier] [nom] : local/cmu/bvh (captures CMU,
   https://mocap.cs.cmu.edu) -> site/combat/clips.bin et clips.json. Lus par Combat.unpack.
   Une prise « 02_01:1-3 » : ces secondes seulement. La marche de l'entrée (lib/jeu/entree.js) :
   node outils/combat/gestes.js 02_01 site/combat marche */
// node faire.js : prises de boxe CMU -> clips.json / clips.bin (rotations des 21 os, bassin, coups) pour le
// mannequin de l'app
const BRIQUE = require('../briques.js');
const fs = require('fs');
for (const f of ['m3', 'swing', 'scene', 'solve', 'boxing']) require(BRIQUE(f));
eval(
  fs
    .readFileSync(__dirname + '/../../site/lib/commun/body.js', 'utf8')
    .replace('var BODY', 'globalThis.BODY'),
);
const bvh = require('../../outils/apprentissage/squelette/bvh.js'),
  M = M3,
  H = 1.76,
  FPS = 30,
  D = 6,
  F = 2000;
const TAKES = (process.argv[2] || '13_17 13_18 14_01 14_02 14_03 17_10').split(' '),
  meta = [],
  bufs = [];
let at = 0;
const flip = v => [v[0], -v[1], -v[2]];
const quat = m => {
  const [a, b, c, d, e, f, g, h, i] = m,
    t = a + e + i;
  let q;
  if (t > 0) {
    const s = 2 * Math.sqrt(1 + t);
    q = [(h - f) / s, (c - g) / s, (d - b) / s, s / 4];
  } else if (a > e && a > i) {
    const s = 2 * Math.sqrt(1 + a - e - i);
    q = [s / 4, (b + d) / s, (c + g) / s, (h - f) / s];
  } else if (e > i) {
    const s = 2 * Math.sqrt(1 + e - a - i);
    q = [(b + d) / s, s / 4, (f + h) / s, (c - g) / s];
  } else {
    const s = 2 * Math.sqrt(1 + i - a - e);
    q = [(c + g) / s, (f + h) / s, s / 4, (d - b) / s];
  }
  return q;
};
for (const spec of TAKES) {
  const [n, cut] = spec.split(':'),
    [from, to] = cut ? cut.split('-').map(Number) : [0, 1e9],
    { pose, dt } = bvh(__dirname + '/../../local/cmu/bvh/' + n + '.bvh'),
    q = Math.round(1 / FPS / dt),
    k = H / 1.7;
  let L = pose
    .filter((_, i) => i % q === 0 && i * dt >= from && i * dt <= to)
    .map(J => {
      const toe = [J[10], J[11]].map(p => p.slice()),
        ank = [J[7], J[8]].map(p => p.slice()),
        R = bvh.recale(J, [1, 1, 1, 1, 1]).map(p => M.mul(p, k));
      for (const s of [0, 1]) {
        const d = M.sub(toe[s], ank[s]),
          f = M.unit([d[0], Math.min(d[1], 0) * 0.6, d[2]]),
          A = R[7 + s];
        const T = M.add(A, M.mul(f, 0.17)),
          h = M.add(A, M.mul(M.unit([d[0], 0, d[2]]), -0.05));
        h[1] -= 0.05;
        T[1] -= 0.02;
        R[27 + 3 * s] = R[28 + 3 * s] = T;
        R[29 + 3 * s] = h;
        R[10 + s] = T;
        R[22 + s] = M.add(R[20 + s], M.mul(M.unit(M.sub(R[20 + s], R[18 + s])), 0.087));
      }
      const m = M.mul(M.add(R[1], R[2]), 0.5),
        s = M.mul(M.add(R[16], R[17]), 0.5);
      R[0] = m;
      R[12] = s;
      for (const [i, u] of [
        [3, 0.25],
        [6, 0.5],
        [9, 0.75],
      ])
        R[i] = M.lerp(m, s, u);
      R[13] = M.lerp(s, R[16], 0.4);
      R[14] = M.lerp(s, R[17], 0.4);
      R[15] = M.lerp(R[25], R[26], 0.5);
      return R;
    });
  const T = L.length,
    hip = L.map(j => j[0]),
    C = L.map((j, t) => j.map(p => flip(M.sub(p, hip[t])))),
    obs = {
      J: C,
      P: C.map(c => c.map(p => [960 + (F * p[0]) / (p[2] + D), 540 + (F * p[1]) / (p[2] + D)])),
      U: C.map(() => Array(33).fill(0.01)),
      partial: false,
    };
  const r = Solve.solve(
      BODY.male,
      H,
      obs,
      { f: F, cx: 960, cy: 540, R: [1, 0, 0, 0, 1, 0, 0, 0, 1] },
      FPS,
      true,
    ).result(),
    nb = r.B.nb;
  // erreurs : directions du mannequin contre la capture
  const K = Solve.KP,
    E = [7, 8, 9, 10, 13, 14, 15, 16].map(i =>
      M.median(
        r.kp.map((p, t) => {
          const o = M.mul(M.add(p[11], p[12]), 0.5);
          return 100 * M.len(M.sub(M.sub(p[i], o), C[t][K[i]]));
        }),
      ).toFixed(1),
    );
  // hauteur : le pied le plus bas touche le sol
  const pel = r.kp.map((p, t) => flip(M.mul(M.add(p[11], p[12]), 0.5))),
    foot = r.kp.map((p, t) => Math.min(...[15, 16, 17, 18, 19, 20, 21, 22].map(i => -p[i][1])) - pel[t][1]),
    low = M.smooth(
      foot.map(v => [v]),
      foot.map(() => 1),
      2,
    ).map(v => v[0]);
  const J = C,
    P = Boxing.armPeaks({ J, U: obs.U, med: 0.01 }, FPS)
      .filter(p => p.strong)
      .map(p => {
        const j = p.hand === 'L' ? 0 : 1,
          up = (() => {
            let u = -99;
            for (let i = Math.max(0, p.frame - 5); i < Math.min(T - 3, p.frame + 6); i++)
              u = Math.max(u, 100 * (L[i + 3][20 + j][1] - L[i][20 + j][1]));
            return u;
          })();
        return { f: p.frame, h: j, k: p.el > 125 ? 'd' : up > 17 ? 'u' : 'c', el: Math.round(p.el) };
      });
  const Q = new Float32Array(T * (nb * 4 + 3)),
    step = nb * 4 + 3;
  let prev = null;
  for (let t = 0; t < T; t++) {
    for (let b = 0; b < nb; b++) {
      const m = r.GR[t][b],
        R = [m[0], m[1], m[2], -m[3], -m[4], -m[5], -m[6], -m[7], -m[8]];
      let v = quat(R);
      if (
        prev &&
        v[0] * prev[4 * b] + v[1] * prev[4 * b + 1] + v[2] * prev[4 * b + 2] + v[3] * prev[4 * b + 3] < 0
      )
        v = v.map(x => -x);
      Q.set(v, t * step + 4 * b);
    }
    prev = Q.slice(t * step, t * step + 4 * nb);
    Q.set([hip[t][0], -low[t], hip[t][2]], t * step + 4 * nb);
  }
  bufs.push(Buffer.from(Q.buffer));
  meta.push({ n, T, at, punch: P });
  at += Q.length;
  console.log(
    n,
    T,
    'coups',
    P.length,
    P.reduce((o, p) => ((o[p.k + 'LR'[p.h]] = (o[p.k + 'LR'[p.h]] || 0) + 1), o), {}),
    'ecart cm coudes/poignets/genoux/chevilles',
    E.join(' '),
    'bassin',
    M.median(low).toFixed(2),
  );
}
const OUT = process.argv[3] || __dirname + '/../../site/combat',
  NAME = process.argv[4] || 'clips',
  X = new Float32Array(new Uint8Array(Buffer.concat(bufs)).buffer),
  I = Int16Array.from(X, (v, i) =>
    Math.round(v * (i % (BODY.male.bones.length * 4 + 3) < BODY.male.bones.length * 4 ? 32767 : 4096)),
  );
fs.writeFileSync(OUT + '/' + NAME + '.bin', Buffer.from(I.buffer));
fs.writeFileSync(OUT + '/' + NAME + '.json', JSON.stringify({ fps: FPS, height: H, takes: meta }));
console.log(((at * 2) / 1e6).toFixed(1), 'Mo');
