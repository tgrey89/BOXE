/* the light network of the live session, without a camera: depth found again on simulated punches, one
   reading a picture, person lost and found */
const BRIQUE = require('../outils/briques.js');
const fs = require('fs'),
  path = require('path');
for (const f of ['m3', 'swing', 'scene', 'boxing', 'eye', 'leger']) require(BRIQUE(f));
Eye.NOSE = 24;
const { Boxer } = require('../outils/apprentissage/squelette/boxeur.js'),
  M = M3;
let bad = 0,
  s = 5;
const ok = (n, v, x = '') => {
    if (!v) bad++;
    console.log(v ? 'ok  ' : 'FAUX', n, x);
  },
  rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
const model = fs.readFileSync(path.join(__dirname, '../site/lib/reseau/model.js'), 'utf8'),
  SIZES = (0, eval)('(' + model.match(/SIZES = (\{[\s\S]*?\});/)[1] + ')');
for (const k of 'lz')
  ok(
    'taille des fichiers ' + k,
    SIZES[k].every((n, i) => fs.statSync(path.join(__dirname, `../site/model/${k}${i}.wasm`)).size === n),
  );
const b = fs.readFileSync(path.join(__dirname, '../site/model/z0.wasm')),
  w = Light.unpack(b.buffer.slice(b.byteOffset, b.byteOffset + b.length)),
  W = 720,
  H = 1280,
  F = (30 / 43.27) * Math.hypot(W, H);
for (const tilt of [0, 0.25])
  for (const fps of [20, 12]) {
    let asked = 0,
      seen = 0,
      extra = 0,
      err = [];
    for (let r = 0; r < 8; r++) {
      const seq = [];
      for (let t = 1.2, i = 0; t < 14; t += 0.75 + 0.3 * rnd(), i++)
        seq.push({ t, hand: i % 2 ? 'R' : 'L', move: 'direct', shift: 5 });
      const x = Boxer({ seq, rnd, noise: 0, size: 1 }),
        e = Eye({ height: 1.7 }),
        lift = Light.Lift(w),
        c = Math.cos(tilt),
        k = Math.sin(tilt),
        v = (rnd() - 0.5) * 0.9,
        A = [],
        R = Scene.camera(tilt, 0),
        past = [];
      for (let t = 0; t < 15; t += 1 / fps) {
        const C = x.pose(t).map(p => {
            const X = Math.cos(v) * p[0] - Math.sin(v) * p[2],
              z = 2.9 - (Math.sin(v) * p[0] + Math.cos(v) * p[2]),
              y = 1 - p[1];
            return [X, c * y - k * z, k * y + c * z];
          }),
          P = C.map(q => [
            W / 2 + (F * q[0]) / q[2] + 5 * (rnd() - 0.5),
            H / 2 + (F * q[1]) / q[2] + 5 * (rnd() - 0.5),
          ]),
          J = lift(t, P, W, H, F, R);
        past.push([t, C]);
        if (!J) continue;
        const near = past.reduce((a, q) =>
          Math.abs(q[0] - t + lift.lag) < Math.abs(a[0] - t + lift.lag) ? q : a,
        )[1];
        for (const j of [0, 1])
          err.push(100 * Math.abs(J[20 + j][2] - J[16 + j][2] - near[20 + j][2] + near[16 + j][2]));
        A.push(
          ...e.push(
            t - lift.lag,
            { P: P.map(() => [300, 300]), J, soft: Light.SOFT, U: Array(33).fill(0.01) },
            R,
            W,
            H,
          ),
        );
      }
      asked += seq.length;
      const L = [...seq];
      for (const h of A) {
        const i = L.findIndex(q => q.hand === h.hand && Math.abs(q.t - h.t) < 0.25);
        if (i >= 0) {
          L.splice(i, 1);
          seen++;
        } else extra++;
      }
    }
    const m = M.median(err);
    ok(
      `${fps} i/s, téléphone incliné de ${Math.round(tilt * 57)}°`,
      seen > asked * (fps > 15 ? 0.6 : 0.4) && extra < asked * 0.05 && m < 8,
      `directs vus ${seen}/${asked}, en trop ${extra}, profondeur à ${m.toFixed(1)} cm`,
    );
  }
(async () => {
  let there = 0.9,
    reads = 0,
    t = 0;
  const boxes = [],
    net = async () => {
      reads++;
      const p = new Float32Array(195),
        q = new Float32Array(117);
      const at = {
        0: [128, 50],
        11: [150, 80],
        12: [106, 80],
        13: [155, 105],
        14: [101, 105],
        15: [150, 85],
        16: [106, 85],
        23: [140, 130],
        24: [116, 130],
        25: [142, 165],
        26: [114, 165],
        27: [144, 200],
        28: [112, 200],
        33: [128, 130],
        34: [128, 40],
      };
      for (let i = 0; i < 39; i++) {
        const a = at[i] || [128, 60];
        p.set([...a, 0, 5, 5], 5 * i);
      }
      return { points: p, three: q, there };
    },
    T = Light.Tracker(net, Light.Lift(w), W, H, F, () => t),
    crop = (...b) => {
      boxes.push(b);
      return null;
    };
  let q;
  for (let i = 0; i < 30; i++) {
    t += 0.05;
    q = await T(crop);
  }
  ok('une seule lecture par image', reads === 30);
  ok('personne suivie', q && !q.wait && q.J.length === 33 && q.J.flat().every(Number.isFinite));
  there = 0.1;
  for (let i = 0; i < 8; i++) {
    t += 0.05;
    q = await T(crop);
  }
  ok('personne perdue : rien, et une lecture par image', q === null && reads === 38);
  ok('elle est cherchée à plusieurs endroits', new Set(boxes.slice(-4).map(String)).size === 4);
  there = 0.9;
  let n = 0;
  while (!(q = await T(crop)) && n < 9) {
    n++;
    t += 0.05;
  }
  ok('personne retrouvée en peu d’images', n < 4, n);
  process.exit(bad ? 1 : 0);
})();
