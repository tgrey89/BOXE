/* simulated runner, everything known: cadence, speed, time on the ground and in the air, lean, angle of
   the foot at touch-down; filmed by a camera that goes round, tilted and rolled.
   The knee bends as in real running (18 degrees at touch-down, 42 in the middle, 16 at take-off); the hips
   follow from the leg on the ground, then from free fall. node tests/test_run.js */
const BRIQUE = require('../outils/briques.js');
for (const f of ['m3', 'foot', 'run']) require(BRIQUE(f));
const M = M3,
  { add, sub, mul, unit } = M,
  W = 1080,
  H = 1920,
  f = 1527,
  fps = 30,
  D = Math.PI / 180,
  G = 9.81;
let bad = 0,
  seed = 1;
const rnd = () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647 - 0.5;
  },
  ease = u => u * u * (3 - 2 * u);
for (const [name, cad, speed, duty, lean, strike, turn, tilt, roll] of [
  ['tapis, talon', 160, 2.5, 0.36, 5, 16, 0, 0, 0],
  ['caméra qui tourne, plat', 150, 1.9, 0.39, 3, 3, 60, 8, 0],
  ['caméra penchée, avant', 175, 3.2, 0.32, 8, -10, -50, 12, 6],
]) {
  const T = 270,
    stride = 120 / cad,
    st = duty * stride,
    fly = stride / 2 - st,
    half = (speed * st) / 2;
  let obs,
    off = 0;
  /* just before touch-down the foot only goes back at 45 % of the speed of the ground, and the toes are
     already raised: measured on a real video, where the noise of the steps gives the instant */
  /* balance: the feet are placed so that the centre of mass is, on average, above the middle of the
     supporting foot */
  const knee = k => (k < 0.4 ? 18 + 24 * ease(k / 0.4) : 42 - 26 * ease((k - 0.4) / 0.6)),
    pitch = k => (k < 0.18 ? strike * (1 - ease(k / 0.18)) : k < 0.5 ? 0 : -42 * ease((k - 0.5) / 0.5));
  const footAt = (s, ph) => {
    let z, y, p;
    if (ph < duty) {
      const k = ph / duty;
      z = half - speed * ph * stride;
      y = 0;
      p = pitch(k);
    } else {
      const k = (ph - duty) / (1 - duty),
        v = speed * (1 - duty) * stride;
      z = -half - v * (k * (1 - k) * (1 - k)) + 0.45 * v * (k * k * (1 - k)) + 2 * half * ease(k);
      y = -0.3 * Math.sin(Math.PI * k ** 0.62) ** 1.3;
      p =
        k < 0.5
          ? -42 - 25 * Math.sin(Math.PI * k)
          : -67 + (67 + strike) * ease(Math.min(1, (k - 0.5) / 0.38));
    }
    const x = s ? 1 : -1,
      a = p * D,
      L = 0.19,
      up = p > 0 ? 0 : L * Math.sin(-a),
      ball = [x * 0.05, y - (p > 0 ? L * Math.sin(a) : 0), z + 0.13 + off],
      heel = [x * 0.05, y - up, z + 0.13 + off - L * Math.cos(a)];
    return {
      ball,
      heel,
      ank: add(heel, [
        0,
        -0.075 * Math.cos(a) - 0.04 * Math.sin(a),
        0.04 * Math.cos(a) - 0.075 * Math.sin(a),
      ]),
    };
  };
  const onLeg = (s, ph) => {
      const a = footAt(s, ph).ank,
        L = 0.9 * Math.cos((knee(ph / duty) * D) / 2);
      return a[1] - Math.sqrt(L * L - a[2] * a[2] - 0.0016);
    },
    hipOf = time => {
      const u = (((time / stride) % 0.5) + 0.5) % 0.5,
        s = Math.floor(2 * (((time / stride) % 1) + 1)) % 2;
      if (u < duty) return onLeg(s, u);
      const k = (u - duty) * stride,
        a = onLeg(s, duty * 0.999),
        b = onLeg(1 - s, 0);
      return a + ((b - a) * k) / fly - 0.5 * G * k * (fly - k);
    };
  for (let pass = 0; pass < 4; pass++) {
    obs = [];
    let gap = 0,
      n_ = 0;
    for (let t = 0; t < T; t++) {
      const J = Array.from({ length: 33 }, () => [0, 0, 0]),
        time = t / fps,
        hipY = hipOf(time),
        up = [0, -Math.cos(lean * D), Math.sin(lean * D)],
        hip = [0, hipY, 0],
        ch = add(hip, mul(up, 0.48)),
        load = [];
      for (const s of [0, 1]) {
        const x = s ? 1 : -1,
          ph = (((time / stride - 0.5 * s) % 1) + 1) % 1,
          F = footAt(s, ph);
        if (ph < duty) load.push([s, Math.sin((Math.PI * ph) / duty)]);
        const h = [x * 0.09, hipY, 0],
          d = sub(F.ank, h),
          L = Math.min(M.len(d), 0.899),
          a = Math.acos(L / 0.9),
          u = unit(d),
          n = unit(sub([0, 0, 1], mul(u, u[2])));
        J[1 + s] = h;
        J[7 + s] = F.ank;
        J[4 + s] = add(h, mul(add(mul(u, Math.cos(a)), mul(n, Math.sin(a))), 0.45));
        J[s ? 30 : 27] = F.ball;
        J[s ? 32 : 29] = F.heel;
        J[16 + s] = add(ch, [x * 0.17, 0, 0]);
        J[18 + s] = add(J[16 + s], [x * 0.03, 0.26, -0.08]);
        J[20 + s] = add(J[18 + s], [-x * 0.03, -0.02, 0.24]);
      }
      J[0] = hip;
      J[3] = add(hip, mul(up, 0.1));
      J[6] = add(hip, mul(up, 0.2));
      J[9] = add(hip, mul(up, 0.3));
      J[12] = add(ch, [0, -0.08, 0]);
      J[15] = add(ch, mul(up, 0.17));
      for (const [s, q] of load) {
        gap += q * (Run.com(J)[2] - (J[s ? 30 : 27][2] + J[s ? 32 : 29][2]) / 2);
        n_ += q;
      }
      /* camera: from behind, going round, leaning */
      const az = ((turn * t) / T) * D,
        w = M.rot([0, 1, 0], az),
        R = M.mm(M.rot([0, 0, 1], roll * D), M.rot([1, 0, 0], tilt * D)),
        C = J.map(p => {
          const v = M.app(R, M.app(w, add(p, [0, 0.9, 0])));
          return add(v, [0.1 * Math.sin(t / 40), 0, 2.8]);
        });
      obs.push({
        P: C.map(p => [(f * p[0]) / p[2] + W / 2 + 4 * rnd(), (f * p[1]) / p[2] + H / 2 + 4 * rnd()]),
        J: C.map(p => add(sub(p, C[0]), [0.02 * rnd(), 0.02 * rnd(), 0.03 * rnd()])),
        U: J.map(() => 0.01),
      });
    }
    off += gap / n_;
  }
  const b = Run.body(obs, { W, H, f }, fps),
    { o } = Run.measures(b, fps),
    g = Foot.gait(b.Q, b.L, fps, { heel: [-0.04, -0.075], ball: [0.15, -0.075] }),
    med = k => M.median(g.steps.map(p => p[k]).filter(v => v !== null)),
    v = med('speed'),
    a = med('angle'),
    fl = med('flight'),
    want = strike > 8 ? 'talon' : strike < -1.6 ? 'avant' : 'plat',
    good = g.steps.filter(p => p.strike === want).length / g.steps.length;
  /* the planted foot must not slide on the ground, nor go through it */
  let slide = 0;
  for (const p of g.steps)
    for (let t = Math.ceil(p.on) + 1; t < p.off - 1; t++) {
      const A = g.feet[p.s][t],
        B = g.feet[p.s][t + 1];
      if (A.pitch === 0 && B.pitch === 0)
        slide = Math.max(slide, Math.abs(B.z - A.z + g.dist[t + 1] - g.dist[t]));
    }
  const ok =
    Math.abs(o.cadence - cad) < 2 &&
    Math.abs(v / speed - 1) < 0.08 &&
    Math.abs(o.contact - 1000 * st) < 45 &&
    Math.abs(1000 * (fl - fly)) < 45 &&
    Math.abs(o.lean - lean) < 4 &&
    Math.abs(a - strike) < 6 &&
    good > 0.8 &&
    slide < 0.002;
  bad += !ok;
  console.log(
    ok ? 'ok  ' : 'FAUX',
    name.padEnd(24),
    'cadence',
    o.cadence.toFixed(1),
    '/',
    cad,
    '| vitesse',
    v.toFixed(2),
    '/',
    speed,
    '| au sol',
    o.contact.toFixed(0),
    '/',
    (1000 * st).toFixed(0),
    'ms | en l’air',
    (1000 * fl).toFixed(0),
    '/',
    (1000 * fly).toFixed(0),
    'ms | buste',
    o.lean.toFixed(1),
    '/',
    lean,
    '| pose',
    a.toFixed(0) + '°',
    '/',
    strike + '°',
    want,
    Math.round(100 * good) + ' %',
    '| glisse',
    (1000 * slide).toFixed(1),
    'mm',
  );
}
process.exit(bad);
