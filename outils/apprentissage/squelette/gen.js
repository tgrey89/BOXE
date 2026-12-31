/* node gen.js graine nombre dossier [bvh...] : exemples pour le reseau de profondeur. Moitie boxe simulee
   (boxeur.js), moitie mouvements reels (.bvh ; les fichiers de boxe reviennent plus souvent), vus d'un
   telephone place au hasard, avec les erreurs du reseau de points.
   -> x_<graine>.f32 : points a l'image, 30 par seconde ; y_<graine>.f32 : points en 3D depuis le milieu
   des epaules */
require('../../../site/lib/commun/m3.js');
const { Boxer } = require('./boxeur.js'),
  M = M3,
  fs = require('fs');
const g = +process.argv[2],
  n = +process.argv[3],
  DIR = process.argv[4],
  bvh = require('./bvh.js'),
  CL = process.argv.slice(5).map(f => {
    const q = bvh(f);
    return {
      ...q,
      w: /(13_1[78]|14_0[123]|15_13|17_10|79_08|80_10)/.test(f)
        ? 6 * q.pose.length
        : /(144|143|02_05|86|76|111|113|141|56)/.test(f)
          ? 1.5 * q.pose.length
          : 0.6 * q.pose.length,
    };
  }),
  CW = CL.reduce((a, c) => a + c.w, 0);
let s = g * 7919 + 13;
const rnd = () => {
    s |= 0;
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  },
  N = () => Math.sqrt(-2 * Math.log(1 - rnd())) * Math.cos(2 * Math.PI * rnd()),
  U = (a, b) => a + (b - a) * rnd();
const { IN: JO, OUT } = (require('../../../site/lib/reseau/leger.js'), Light),
  NI = 2 * JO.length + 2,
  NO = 3 * OUT.length,
  T = 450,
  X = new Float32Array(n * T * NI),
  Y = new Float32Array(n * T * NO),
  MV = [
    'direct',
    'direct',
    'direct',
    'direct',
    'court',
    'crochet',
    'crochet',
    'crochet_bas',
    'crochet_tendu',
    'uppercut',
    'uppercut',
    'uppercut_plat',
    'main_basse',
    'main_basse_vite',
  ];
function simule(size) {
  const seq = [];
  let t = 0.6;
  while (t < 15) {
    const k = rnd() < 0.6 ? 1 + Math.floor(3 * rnd()) : 1;
    for (let i = 0; i < k; i++) {
      seq.push({
        t,
        hand: rnd() < 0.55 ? 'L' : 'R',
        move: MV[Math.floor(rnd() * MV.length)],
        shift: U(-5, 15),
        slow: U(0.75, 1.35),
      });
      t += U(0.24, 0.6);
    }
    t += U(0.2, 2);
  }
  /* une fois sur deux, il esquive aussi */
  const dodges = [];
  if (rnd() < 0.5)
    for (let t = U(0.8, 3); t < 14.5; t += U(1, 4)) {
      const kind = rnd() < 0.5 ? 'slip' : 'roll';
      dodges.push({
        t,
        side: rnd() < 0.5 ? 'L' : 'R',
        kind,
        amp: U(0.08, 0.3),
        dip: kind === 'roll' ? U(0.08, 0.32) : U(0, 0.1),
        slow: U(0.8, 1.5),
      });
    }
  /* des jambes tendues aux jambes tres pliees */
  const b = Boxer({
      seq,
      dodges,
      stand: rnd() < 0.5 ? U(-0.06, 0.03) : U(0.03, 0.15),
      rnd,
      size,
      lead: rnd() < 0.3 ? 'R' : 'L',
      yaw: U(-5, 60),
      stance: U(0.7, 2.9),
      load: U(0.12, 0.85),
      noise: 0,
    }),
    bas = rnd();
  if (bas > 0.9)
    for (const j of [0, 1])
      b.g[j] = [
        [0.25 + 0.2 * N(), -0.8, -0.5 + 0.2 * N()],
        [-0.1 + 0.1 * N(), 0.1 + 0.2 * N(), 0.95],
      ];
  if (bas < 0.35)
    for (const j of [0, 1])
      if (rnd() < 0.7)
        b.g[j] =
          bas < 0.12
            ? [
                [0.18 + 0.1 * N(), -0.98, 0.1 + 0.1 * N()],
                [0.05 * N(), -0.9, 0.35 + 0.2 * N()],
              ]
            : [
                [0.3 + 0.1 * N(), -0.85, 0.35 + 0.2 * N()],
                [-0.25 + 0.1 * N(), U(-0.3, 0.7), 0.8],
              ];
  return { pose: b.pose, view: rnd() < 0.8 ? U(-60, 60) : U(-110, 110) };
}
function reel(size) {
  let u = rnd() * CW,
    c = 0;
  while ((u -= CL[c].w) > 0 && c < CL.length - 1) c++;
  const A = CL[c].pose,
    v = U(0.85, 1.2) / CL[c].dt,
    a0 = Math.max(0, rnd() * (A.length - 15 * v)),
    mir = rnd() < 0.5,
    k = [1, 1, 1, 1, 1].map(() => 1 + 0.07 * N()),
    PAIR = [
      [1, 2],
      [4, 5],
      [7, 8],
      [10, 11],
      [16, 17],
      [18, 19],
      [20, 21],
      [25, 26],
    ],
    m = A[Math.min(A.length - 1, Math.floor(a0 + 7 * v))],
    x = M.sub(m[1], m[2]),
    face = (Math.atan2(-x[2], x[0]) * 180) / Math.PI,
    hip0 = m[1],
    sol = Math.min(
      ...A.slice(0, A.length)
        .filter((_, i) => !(i % 60))
        .map(J => Math.min(J[7][1], J[8][1])),
    );
  const pose = t => {
    const f = a0 + t * v,
      W = 2 * (A.length - 1),
      i = Math.floor(f) % W,
      J = A[i >= A.length ? W - i : i],
      h = M.mul(M.add(J[1], J[2]), 0.5),
      o = [0.3 * hip0[0] + 0.7 * h[0], sol - 0.08, 0.3 * hip0[2] + 0.7 * h[2]];
    let Q = bvh.recale(
      J.map(p => M.sub(p, o)),
      k,
    );
    if (mir) {
      Q = Q.map(p => [-p[0], p[1], p[2]]);
      for (const [a, b] of PAIR) {
        const z = Q[a];
        Q[a] = Q[b];
        Q[b] = z;
      }
    }
    return Q.map(p => M.mul(p, size));
  };
  return { pose, view: (mir ? -1 : 1) * face + (rnd() < 0.75 ? U(-70, 70) : U(-180, 180)) };
}
for (let q = 0; q < n; q++) {
  const size = U(0.88, 1.15),
    b = CL.length && rnd() < 0.5 ? reel(size) : simule(size);
  const view = (b.view * Math.PI) / 180,
    cv = Math.cos(view),
    sv = Math.sin(view),
    D = U(1.6, 4.2),
    h = U(0.2, 1.7),
    /* ce qui reste de l'inclinaison une fois les points remis d'aplomb ; un quart sans mesure */
    tilt = rnd() < 0.75 ? 0.03 * N() : Math.atan2(h - U(0.7, 1.15), D) + 0.05 * N(),
    ct = Math.cos(tilt),
    st = Math.sin(tilt);
  const cam = p => {
    const x = cv * p[0] - sv * p[2],
      z = -(sv * p[0] + cv * p[2]) + D,
      y = h - p[1];
    return [x, ct * y - st * z, Math.max(0.5, st * y + ct * z)];
  };
  const fps = U(9, 30),
    bias = JO.map((_, i) => [(i > 5 ? 0.045 : 0.03) * N(), (i > 5 ? 0.045 : 0.03) * N()]),
    lv = U(0.5, 1.2),
    slow = JO.map(() => [N(), N()]);
  let burst = [0, 0],
    bt = [0, 0];
  const F = [];
  for (let a = 0; a < 15.1; a += (1 / fps) * U(0.8, 1.2)) {
    const C = b.pose(a).map(cam),
      p2 = i => [C[i][0] / Math.max(0.3, C[i][2]), C[i][1] / Math.max(0.3, C[i][2])],
      P = JO.map(p2),
      K = Math.hypot(
        (P[0][0] + P[1][0] - P[6][0] - P[7][0]) / 2,
        (P[0][1] + P[1][1] - P[6][1] - P[7][1]) / 2,
      ),
      dt = 1 / fps,
      rho = Math.exp(-dt / 0.25);
    const tz = (C[16][2] + C[17][2] + C[1][2] + C[2][2]) / 4,
      tx = (P[0][0] + P[1][0] + P[6][0] + P[7][0]) / 4,
      hid = JO.map((i, q) =>
        q > 1 && q < 6 && C[i][2] > tz + 0.1 && Math.abs(P[q][0] - tx) < 0.35 * K ? 2.2 : 1,
      ),
      O = P.map((p, i) =>
        p.map((v, c) => {
          slow[i][c] = rho * slow[i][c] + Math.sqrt(1 - rho * rho) * N();
          return (
            v +
            K *
              (bias[i][c] +
                lv * hid[i] * ((i === 2 || i === 3 ? 0.06 : i > 5 ? 0.045 : 0.04) * slow[i][c] + 0.018 * N()))
          );
        }),
      );
    for (const j of [0, 1]) {
      if (burst[j] <= 0 && rnd() < 0.25 * dt) {
        burst[j] = U(0.05, 0.3);
        bt[j] = rnd() < 0.6 ? 1 : 0;
      }
      if (burst[j] > 0) {
        burst[j] -= dt;
        O[4 + j] = bt[j] ? P[5 - j].map(v => v + 0.05 * K * N()) : O[4 + j].map(v => v + 0.35 * K * N());
      }
    }
    F.push([a, O]);
  }
  let k = 0;
  for (let f = 0; f < T; f++) {
    const a = f / 30;
    while (k < F.length - 2 && F[k + 1][0] < a) k++;
    const w = Math.max(0, Math.min(1, (a - F[k][0]) / (F[k + 1][0] - F[k][0]))),
      O = F[k][1].map((p, i) => p.map((v, c) => v + (F[k + 1][1][i][c] - v) * w)),
      c = [(O[0][0] + O[1][0]) / 2, (O[0][1] + O[1][1]) / 2],
      K = Math.hypot(c[0] - (O[6][0] + O[7][0]) / 2, c[1] - (O[6][1] + O[7][1]) / 2),
      o = (q * T + f) * NI;
    O.forEach((p, i) => {
      X[o + 2 * i] = (p[0] - c[0]) / K;
      X[o + 2 * i + 1] = (p[1] - c[1]) / K;
    });
    X[o + NI - 2] = c[1];
    X[o + NI - 1] = K;
    const C = b.pose(a).map(cam);
    const mid = M.lerp(C[16], C[17], 0.5);
    OUT.forEach((e, i) => {
      const v = M.sub(C[e], mid);
      for (let c = 0; c < 3; c++) Y[(q * T + f) * NO + 3 * i + c] = v[c] / size;
    });
  }
}
fs.writeFileSync(DIR + `/x_${g}.f32`, Buffer.from(X.buffer));
fs.writeFileSync(DIR + `/y_${g}.f32`, Buffer.from(Y.buffer));
console.log(
  g,
  n,
  'ok',
  X.some(v => !isFinite(v)),
  Y.some(v => !isFinite(v)),
);
