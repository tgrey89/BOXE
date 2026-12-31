/* ball on a sprung pole: simulated pendulum seen by a camera, struck at known times to the right, to the
   left, away, and at an angle. Place, distance and punches must be found again. node tests/test_ball.js */
const BRIQUE = require('../outils/briques.js');
for (const f of ['m3', 'swing', 'scene', 'boxing']) require(BRIQUE(f));
let bad = 0;
const W = 360,
  H = 640,
  f = 509,
  R = Scene.camera(0, 0),
  cam = { f, cx: 180, cy: 320, R },
  S = { F: [0, 11, 24], L: 13 };
for (const [name, dir] of [
  ['vers la droite', [1, 0]],
  ['vers la gauche', [-1, 0]],
  ['en profondeur', [0, 1]],
  ['de biais', [0.7, 0.7]],
]) {
  const T = 150,
    hits = [],
    a = [],
    w2 = 0.0386;
  let x = 0,
    v = 0;
  for (let t = 0; t < T; t++) {
    if (t === 20 || (((t > 25 && t < 60) || t > 105) && v < 0 && x > 0 && x < 0.12)) {
      v = 0.08;
      hits.push(t);
    }
    a.push([x * dir[0], x * dir[1]]);
    v = (v - w2 * x) * 0.985;
    x = Math.max(-0.5, Math.min(0.5, x + v));
  }
  const place = ([p, q]) => {
      const h = Math.sqrt(1 - p * p - q * q);
      return [S.F[0] + p * S.L, S.F[1] - h * S.L, S.F[2] + q * S.L];
    },
    show = X => [(f * X[0]) / X[2] + 180, (f * X[1]) / X[2] + 320, f / X[2]],
    U = a.map(q => show(place(q)));
  const pic = u => {
    const d = new Uint8Array(W * H);
    for (let y = 0; y < H; y++)
      for (let i = 0; i < W; i++) {
        const e = Math.hypot(i - u[0], y - u[1]);
        d[y * W + i] =
          e < u[2] ? 40 + 30 * (y < u[1] - u[2] / 3) : 190 + 20 * Math.sin(i / 9) + 10 * Math.sin(y / 13);
      }
    return { w: W, h: H, d };
  };
  const looks = [0, 12, 27, 50, 80, 110, 140].map(t => ({
      t,
      center: U[t].slice(0, 2),
      radius: U[t][2],
      conf: 0.8,
    })),
    B = Scene.Ball(pic(U[0]), { cam, center: U[0].slice(0, 2), radius: U[0][2], looks });
  for (const u of U) B.step(pic(u), p => p);
  const tr = B.end();
  const med = L => L.sort((a, b) => a - b)[L.length >> 1],
    px = med(U.map((u, t) => Math.hypot(u[0] - tr.px[t][0], u[1] - tr.px[t][1]))),
    far = med(a.map((q, t) => Math.abs(place(q)[2] - tr.X[t][2]))),
    x0 = tr.rest.map(v => 0.35 * v);
  /* the fist waits on the side of the athlete and touches the ball at each punch */
  const near = t => hits.some(h => Math.abs(h - t) <= 2),
    P = U.map((u, t) => {
      const o = Array.from({ length: 33 }, () => [-900, 0]),
        g = near(t) ? 0.8 : 4;
      o[20] = [u[0] - g * u[2], u[1]];
      o[18] = [o[20][0] - 1, u[1]];
      return o;
    }),
    J = U.map((_, t) => {
      const j = Array.from({ length: 33 }, () => [0, 0, 0]),
        e = near(t) ? 0.28 : 0.1;
      j[18] = [0.28, 0, 0];
      j[20] = [0.28 + e, near(t) ? 0 : 0.2, 0];
      j[19] = [0, 0.28, 0];
      j[21] = [0.1, 0, 0];
      return j;
    }),
    obs = { P, J, U: P.map(() => Array(33).fill(1)) };
  const kp = P.map(() => Array.from({ length: 24 }, (_, i) => [i === 9 ? 0.55 : i === 7 ? 0.28 : 0, 0, 0])),
    got = Boxing.ballHits(
      kp,
      30,
      {
        px: tr.px,
        size: tr.size,
        p: tr.p.map(v => v - x0[0]),
        q: tr.q.map(v => v - x0[1]),
        kick: tr.kick,
        dir,
      },
      obs,
      [],
    ).map(h => h.frame),
    ok =
      got.length === hits.length && got.every((g, i) => Math.abs(g - hits[i]) <= 2) && px < 2.5 && far < 1.2;
  bad += !ok;
  console.log(
    ok ? 'ok  ' : 'FAUX',
    name.padEnd(15),
    'image',
    px.toFixed(1) + ' px',
    'distance',
    far.toFixed(2),
    'rayon, coups',
    got.join(' '),
    'attendus',
    hits.join(' '),
  );
}
process.exit(bad);
