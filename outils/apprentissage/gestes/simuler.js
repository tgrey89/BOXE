/* Boxeurs simulés devant le téléphone, pour apprendre et contrôler la lecture des coups
   (site/lib/reseau/gestes.js). Simuler(graine, poids de profondeur) -> { obs: lectures comme lib/reseau/leger.js, seq:
   coups donnés, dodges, fps }. Erreurs du réseau de points comme dans outils/apprentissage/squelette/gen.js */
const BRIQUE = require('../../briques.js');
for (const f of ['m3', 'swing', 'scene', 'solve', 'track', 'boxing', 'leger']) require(BRIQUE(f));
const { Boxer, COUPS } = require('../squelette/boxeur.js');
/* gestes serrés, comme en combat : le bras reste plié */
Object.assign(COUPS, {
  crochet_serre: {
    D: 0.4,
    p: 0.5,
    k: [
      [0.27, [0.62, -0.35, 0.5], [-0.25, 0.55, 0.8]],
      [0.5, [0.45, -0.15, 0.85], [-0.9, 0.3, 0.2]],
      [0.64, [0.15, -0.15, 0.95], [-0.93, 0.3, 0.0]],
    ],
  },
  uppercut_serre: {
    D: 0.4,
    p: 0.55,
    k: [
      [0.3, [0.25, -0.95, 0.2], [-0.15, 0.3, 0.93]],
      [0.55, [0.12, -0.72, 0.68], [-0.12, 0.95, 0.28]],
    ],
  },
  /* seen on the calibration of a real person, 30/12/2026: the hand goes down to the hip, the arm goes out
     almost straight */
  uppercut_hanche: {
    D: 0.62,
    p: 0.66,
    k: [
      [0.36, [0.3, -0.94, -0.12], [0.15, -0.85, 0.5]],
      [0.52, [0.25, -0.8, 0.5], [-0.05, 0.2, 0.98]],
      [0.7, [0.18, -0.35, 0.9], [-0.15, 0.96, 0.22]],
    ],
  },
  crochet_arme: {
    D: 0.66,
    p: 0.64,
    k: [
      [0.3, [0.75, -0.62, 0.15], [0.72, -0.45, 0.52]],
      [0.48, [0.95, -0.1, 0.28], [0.7, 0.15, 0.7]],
      [0.66, [0.5, 0.05, 0.85], [-0.8, 0.15, 0.55]],
      [0.8, [0.05, 0.0, 0.98], [-0.95, 0.0, 0.05]],
    ],
  },
  /* to the body: the fist ends at the height of the belly, variant() draws how low */
  direct_corps: { D: 0.42, p: 0.47, k: [[0.47, [0.08, -0.62, 0.78], [-0.1, -0.35, 0.94]]] },
  crochet_corps: {
    D: 0.52,
    p: 0.54,
    k: [
      [0.28, [0.72, -0.72, 0.2], [0.05, -0.12, 0.99]],
      [0.54, [0.3, -0.78, 0.6], [-0.88, -0.05, 0.42]],
      [0.68, [0.08, -0.78, 0.65], [-0.97, 0.0, 0.1]],
    ],
  },
  uppercut_corps: {
    D: 0.5,
    p: 0.56,
    k: [
      [0.3, [0.25, -0.95, 0.0], [0.0, -0.45, 0.88]],
      [0.56, [0.12, -0.82, 0.55], [-0.12, 0.05, 0.98]],
    ],
  },
  crochet_large: {
    D: 0.55,
    p: 0.5,
    k: [
      [0.27, [0.95, -0.3, 0.1], [0.35, 0.2, 0.9]],
      [0.5, [0.62, 0.05, 0.78], [-0.75, 0.1, 0.65]],
      [0.66, [0.1, 0.0, 0.99], [-0.95, 0.05, 0.2]],
    ],
  },
});
const NAME = {
    direct: 'd',
    court: 'd',
    crochet: 'c',
    crochet_bas: 'c',
    crochet_tendu: 'c',
    crochet_serre: 'c',
    crochet_large: 'c',
    crochet_arme: 'c',
    uppercut_hanche: 'u',
    uppercut: 'u',
    uppercut_plat: 'u',
    uppercut_tendu: 'u',
    uppercut_serre: 'u',
    direct_corps: 'd',
    crochet_corps: 'c',
    uppercut_corps: 'u',
  },
  MV = [
    'direct',
    'direct',
    'direct',
    'court',
    'court',
    'crochet',
    'crochet_serre',
    'crochet_serre',
    'crochet_bas',
    'crochet_tendu',
    'crochet_tendu',
    'crochet_large',
    'crochet_arme',
    'crochet_arme',
    'uppercut_hanche',
    'uppercut_hanche',
    'uppercut',
    'uppercut_serre',
    'uppercut_serre',
    'uppercut_plat',
    'uppercut_tendu',
    'direct_corps',
    'direct_corps',
    'crochet_corps',
    'crochet_corps',
    'uppercut_corps',
    'uppercut_corps',
    'main_basse',
    'main_basse',
    'main_basse_vite',
  ];
/* une façon de faire tirée au sort : la main descend ou s'écarte en armant, le bras reste un instant au
   bout, l'épaule tourne plus ou moins */
/* arm behind the trunk or behind the other arm: { point: how much worse it is read } */
function hidden(C, P, K) {
  const o = {},
    near = (p, a, b) => {
      const d = [b[0] - a[0], b[1] - a[1]],
        u = Math.max(
          0,
          Math.min(1, ((p[0] - a[0]) * d[0] + (p[1] - a[1]) * d[1]) / (d[0] * d[0] + d[1] * d[1] + 1e-9)),
        );
      return Math.hypot(p[0] - a[0] - u * d[0], p[1] - a[1] - u * d[1]);
    },
    tz = (C[16][2] + C[17][2] + C[1][2] + C[2][2]) / 4,
    mid = [(P[16][0] + P[17][0] + P[1][0] + P[2][0]) / 4, 0];
  for (const j of [0, 1])
    for (const i of [18 + j, 20 + j]) {
      const k = 1 - j;
      if (
        (C[i][2] > tz + 0.1 && Math.abs(P[i][0] - mid[0]) < 0.35 * K) ||
        (C[i][2] > Math.min(C[18 + k][2], C[20 + k][2]) + 0.04 &&
          (near(P[i], P[18 + k], P[20 + k]) < 0.13 * K || near(P[i], P[16 + k], P[18 + k]) < 0.13 * K))
      )
        o[i] = 2.3;
    }
  return o;
}
let id = 0;
function variant(move, rnd, U, N, front) {
  const c = COUPS[move],
    hold = rnd() < 0.5 ? U(0.04, 0.4) : 0,
    arm = rnd() < 0.5 ? U(0.03, 0.22) : 0,
    D = c.D + hold + arm,
    at = t => (t * c.D + arm) / D,
    mix = (v, w, k) => v.map((x, i) => x + (w[i] - x) * k),
    j = v => v.map(x => x + 0.07 * N()),
    K = c.k.map(([t, a, f]) => [at(t), j(a), j(f)]);
  if (/corps/.test(move)) {
    const m = U(-0.22, 0.2),
      o = /direct/.test(move) ? U(-0.3, 0.35) : 0;
    for (const k of K) {
      for (const v of [k[1], k[2]]) v[1] += m;
      k[1][0] += o;
    }
  }
  if (/crochet|upper|direct/.test(move) && rnd() < 0.55) {
    const k = U(0.2, 0.75),
      low = /upper/.test(move) ? [0.2, -0.95, 0.15] : [U(0.3, 0.75), -0.85, U(0.1, 0.5)];
    const first = K[0],
      t = first[0] * U(0.45, 0.75);
    if (t > 0.06)
      K.unshift([
        t,
        mix([0.35, -0.72, 0.5], low, k),
        mix([-0.25, 0.7, 0.4], [U(-0.1, 0.5), U(-0.5, 0.1), 0.85], k),
      ]);
  }
  /* le direct monte plus ou moins, coude plus ou moins ouvert */
  if (/direct$|court/.test(move)) {
    const m = U(-0.1, 0.75),
      o = U(-0.4, 0.4);
    for (const k of K) {
      k[1] = [k[1][0] + o, k[1][1] + m, k[1][2]];
      k[2] = [k[2][0] + (rnd() < 0.5 ? o : 0), k[2][1] + m, k[2][2]];
    }
  }
  /* the hook to the head too: elbow at the shoulder or above, the fist ends more or less across */
  if (/crochet/.test(move) && !/bas|corps/.test(move) && rnd() < 0.6) {
    const m = U(0, 0.45),
      o = U(-0.4, 0.1);
    for (const k of K.slice(-2)) {
      k[1] = [k[1][0] + o, k[1][1] + m, k[1][2]];
      k[2] = [k[2][0], k[2][1] + m * U(0, 1), k[2][2]];
    }
  }
  /* a straight thrown across, towards the middle of the other one, up to 45 deg: seen on every straight
     given bent forward (sparring filmed on 31/12/2026) */
  if (/direct|court/.test(move) && rnd() < 0.3) {
    const x = U(0.3, 0.9),
      k = K[K.length - 1];
    k[1][0] -= x;
    k[2][0] -= x;
  }
  const e = K[K.length - 1];
  if (hold) K.push([Math.min(0.97, e[0] + hold / D), j(e[1]), j(e[2])]);
  const name = move + '_n' + (id = (id + 1) % 400);
  COUPS[name] = { D, p: at(c.p), k: K };
  const turn = /crochet/.test(move)
    ? front
      ? 40
      : 72
    : /upper/.test(move)
      ? front
        ? 22
        : 52
      : front
        ? 30
        : 58;
  return { move: name, hold, ...(/basse/.test(move) ? {} : { yaw: (front ? 1 : -1) * turn * U(0, 1.15) }) };
}
const base = m => m.replace(/_n\d+$/, '');
/* want: { move, hand, view (deg), fps }: always this punch, seen from there; each may be left out */
function Simuler(g, weights, sec = 22, want = {}) {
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
  const lead = rnd() < 0.35 ? 'R' : 'L',
    seq = [];
  let t = 2.5;
  while (t < sec - 1) {
    const k = rnd() < 0.55 && !want.move ? 1 + Math.floor(4 * rnd()) : 1;
    for (let i = 0; i < k; i++) {
      const move = want.move || MV[Math.floor(rnd() * MV.length)];
      if (/basse/.test(move) && /main/.test(move) && k > 1) continue;
      const hand = want.hand || (rnd() < 0.52 ? 'L' : 'R'),
        v = variant(move, rnd, U, N, hand === lead);
      seq.push({ t, hand, ...v, shift: U(-5, 12), slow: U(0.75, 1.4) });
      t += U(0.32, 0.75) + (v.hold || 0);
    }
    t += U(0.4, 2);
  }
  const dodges = [];
  for (let t = U(2, 5); t < sec - 1; t += U(1.5, 4))
    if (rnd() < 0.3 || !seq.some(q => Math.abs(q.t - t) < 0.7))
      dodges.push({
        t,
        side: rnd() < 0.5 ? 'L' : 'R',
        kind: rnd() < 0.5 ? 'slip' : 'roll',
        amp: U(0.1, 0.3),
        dip: U(0.03, 0.3),
        slow: U(0.8, 1.5),
      });
  /* to hit the body, most go down with the punch, a little or a lot; some then strike straight ahead: the
     fist is at the height of the shoulders, but lands on the body. Half of them lean towards the other one,
     up to 35 deg, knees bent (sparring filmed on 31/12/2026) */
  for (const q of seq) {
    const body = /corps/.test(q.move);
    if (!body && !(/direct|court|crochet/.test(q.move) && rnd() < 0.26)) continue;
    if (body && rnd() < 0.3) continue;
    dodges.push({
      t: q.t + U(-0.12, 0.12),
      side: q.hand,
      kind: 'slip',
      amp: U(0, 0.08),
      dip: body ? U(0.04, 0.36) : U(0.12, 0.42),
      lean: rnd() < 0.5 ? U(0.06, 0.32) : 0,
      slow: U(0.8, 1.8),
      down: true,
    });
  }
  const size = U(0.9, 1.12),
    b = Boxer({
      seq,
      dodges,
      rnd,
      size,
      lead,
      yaw: U(0, 50),
      stance: U(1, 2.6),
      stand: U(-0.05, 0.1),
      noise: 0,
    });
  if (rnd() < 0.45)
    for (const j of [0, 1])
      if (rnd() < 0.7)
        b.g[j] =
          rnd() < 0.5
            ? /* hands high, against the face */ [
                [0.2 + 0.12 * N(), -0.8 + 0.1 * N(), 0.5 + 0.15 * N()],
                [-0.4 + 0.2 * N(), 0.85, 0.15 + 0.15 * N()],
              ]
            : [
                [0.3 + 0.12 * N(), -0.85, 0.3 + 0.2 * N()],
                [-0.25 + 0.12 * N(), U(0.1, 0.8), 0.75],
              ];
  /* il se tourne vers l'adversaire de l'écran, pas vers le téléphone : ses directs partent presque de côté
     (premier combat filmé) */
  const drawn = ((rnd() < 0.4 ? U(-28, 28) : (rnd() < 0.5 ? 1 : -1) * U(30, 100)) * Math.PI) / 180,
    view = want.view === undefined ? drawn : (want.view * Math.PI) / 180,
    cv = Math.cos(view),
    sv = Math.sin(view),
    D = U(1.8, 3.6),
    h = U(0.3, 1.5),
    tilt = 0.03 * N() + (rnd() < 0.5 ? 0 : 0.06 * N()),
    ct = Math.cos(tilt),
    st = Math.sin(tilt),
    W = 720,
    H = 1280,
    F = (30 / 43.27) * Math.hypot(W, H),
    pace = U(7, 22),
    fps = want.fps || pace,
    lift = Light.Lift(weights),
    R = [1, 0, 0, 0, 1, 0, 0, 0, 1],
    amp = U(0.5, 1.1);
  const cam = p => {
      const x = cv * p[0] - sv * p[2],
        z = -(sv * p[0] + cv * p[2]) + D,
        y = h - p[1];
      return [x, ct * y - st * z, Math.max(0.5, st * y + ct * z)];
    },
    bias = Array.from({ length: 33 }, (_, i) => [(i > 15 ? 0.04 : 0.03) * N(), (i > 15 ? 0.04 : 0.03) * N()]),
    slow = bias.map(() => [N(), N()]),
    obs = [],
    burst = [0, 0],
    how = [0, 0];
  for (let t = 0; t < sec; t += (1 / fps) * U(0.8, 1.25)) {
    const C = b.pose(t).map(cam),
      P = C.map(p => [p[0] / p[2], p[1] / p[2]]),
      K = Math.abs(P[16][1] + P[17][1] - P[1][1] - P[2][1]) / 2,
      rho = Math.exp(-1 / fps / 0.25),
      hid = hidden(C, P, K),
      O = P.map((p, i) =>
        p.map((v, c) => {
          slow[i][c] = rho * slow[i][c] + Math.sqrt(1 - rho * rho) * N();
          return v + K * (bias[i][c] + amp * (0.045 * slow[i][c] * (hid[i] || 1) + 0.018 * N()));
        }),
      );
    /* a hand hidden by the other arm or by the body: placed at random near by, or on the other hand */
    for (const j of [0, 1]) {
      const w = 20 + j;
      if (burst[j] <= 0 && rnd() < (hid[w] ? 1.1 : 0.12) / fps) {
        burst[j] = U(0.05, 0.4);
        how[j] = [rnd() < 0.45, U(-0.3, 0.3), U(-0.15, 0.45), U(-0.15, 0.15), U(-0.1, 0.2)];
      }
      if (burst[j] > 0) {
        burst[j] -= 1 / fps;
        const q = how[j];
        O[w] = q[0]
          ? O[21 - j].map(v => v + 0.04 * K * N())
          : [O[w][0] + K * (q[1] + 0.06 * N()), O[w][1] + K * (q[2] + 0.06 * N())];
        O[18 + j] = [O[18 + j][0] + K * (q[3] + 0.03 * N()), O[18 + j][1] + K * (q[4] + 0.03 * N())];
      }
    }
    for (const p of O) {
      p[0] = p[0] * F + W / 2;
      p[1] = p[1] * F + H / 2;
    }
    const J = lift(t, O, W, H, F, R);
    if (J) obs.push({ t, P: O, J, R });
  }
  return {
    obs,
    seq: b.seq.map(q => ({ ...q, move: base(q.move) })),
    dodges,
    fps,
    pose: b.pose,
    /* the true points on the picture, px */
    picture: t =>
      b
        .pose(t)
        .map(cam)
        .map(p => [(p[0] / p[2]) * F + W / 2, (p[1] / p[2]) * F + H / 2]),
    /* where he aims, seen as lib/lecture/joueur.js does, rad */
    axis: -view,
  };
}
module.exports = { Simuler, NAME, MV };
/* node outils/apprentissage/gestes/simuler.js site/model/z0.wasm dossier debut fin : exemples pour
   outils/apprentissage/gestes/apprendre.py */
if (require.main === module) {
  require(BRIQUE('gestes'));
  require(BRIQUE('joueur'));
  const fs = require('fs'),
    [, , w, dir, a, z] = process.argv,
    b = fs.readFileSync(w),
    W = Light.unpack(b.buffer.slice(b.byteOffset, b.byteOffset + b.length)),
    X = [],
    Y = [],
    /* the same, for where the fist arrives: height and side, m */
    OX = [],
    OY = [];
  for (let g = +a; g < +z; g++) {
    const m = Simuler(g, W),
      u = Math.abs(Math.sin((g + 1) * 12.9898) * 43758.5453) % 1,
      e = Math.sin((g + 1) * 78.233) * 0.25,
      /* the axis is known within some degrees, or not yet */
      ax = u < 0.2 ? 0 : Math.max(-1.4, Math.min(1.4, m.axis + e)),
      mem = Gestes.Memory(),
      look = Joueur.Look(),
      body = Joueur(null, { axis: ax * 57.3 }),
      P = m.pose(1.2),
      guard = (P[16][1] + P[17][1]) / 2;
    for (const q of m.seq) {
      const J = m.pose(q.t),
        h = 'LR'.indexOf(q.hand),
        w = J[20 + h];
      q.to = [w[1] - guard, (h ? -1 : 1) * (w[0] - (J[16][0] + J[17][0]) / 2)];
    }
    for (const o of m.obs) {
      const s = look(o.t, o, o.R, ax),
        f = mem.push(o.t, s.arms, s.body),
        /* as in the app: with the size of the picture, the ankles give the scale */
        { hy } = body.push(o.t, { ...o, size: [720, 1280] }, o.R);
      f.forEach((x, j) => {
        if (!x) return;
        let y = 0,
          w = 1;
        for (const q of m.seq) {
          const k = NAME[q.move];
          if (!k || 'LR'[j] !== q.hand) continue;
          const u = (o.t - q.t0) / (q.t - q.t0);
          const held = q.t + (q.hold || 0) * (q.slow || 1);
          if (q.t - o.t < 0.13 && o.t < q.t + 0.09) {
            y = 'dcu'.indexOf(k) + 1;
            w = 1;
            break;
          }
          /* the arm that stays out is still the same punch */
          if (o.t >= q.t + 0.09 && o.t < held + 0.05) {
            y = 'dcu'.indexOf(k) + 1;
            w = 0.3;
            break;
          }
          if (u > 0 && o.t < q.t0 + q.D + 0.05) w = o.t < q.t ? 0.2 : 0.4;
        }
        const near = m.seq.find(
          q => NAME[q.move] && 'LR'[j] === q.hand && q.t - o.t <= 0.15 && o.t <= q.t + 0.2,
        );
        if (near) {
          OX.push(...x, hy);
          OY.push(...near.to);
        }
        X.push(...x);
        Y.push(y, w);
      });
    }
  }
  fs.writeFileSync(`${dir}/x_${a}.f32`, Buffer.from(Float32Array.from(X).buffer));
  fs.writeFileSync(`${dir}/y_${a}.f32`, Buffer.from(Float32Array.from(Y).buffer));
  fs.writeFileSync(`${dir}/ox_${a}.f32`, Buffer.from(Float32Array.from(OX).buffer));
  fs.writeFileSync(`${dir}/oy_${a}.f32`, Buffer.from(Float32Array.from(OY).buffer));
  console.log(a, Y.length / 2);
}
