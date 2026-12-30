/* What hangs or stands on a spring swings like a pendulum: x'' = -w (x - rest) - c x'. Between two punches
   nothing else can happen, and a punch is a sudden change of speed.
   swing(Z, W, opt) -> the motion that obeys this law and passes as near as possible to what was seen, with
   as few kicks as possible.
     Z: axes [ [x at each image] ... ] (rad), W: weights [ [1/variance] ... ], opt: { fps, period: [seconds
     to try], rest: spread of the place of rest (rad), damp, lambda }
     { X, V, rest, w, period, kick: [axes][T] change of speed per image } */
(function (g) {
  const M = g.M3;
  /* Kalman smoother, one axis, state (x, v, rest). Q[t]: variance of the kick between t and t+1 */
  function smoother(z, w, om, c, Q, rs, x0) {
    const T = z.length,
      S = Array(T),
      Pp = Array(T),
      Sp = Array(T),
      F = [1, 1, 0, -om, 1 - c, om, 0, 0, 1],
      P0 = [0.05, 0, 0, 0, 0.004, 0, 0, 0, rs * rs];
    let s = [x0, 0, 0],
      P = P0;
    const P_ = Array(T);
    for (let t = 0; t < T; t++) {
      if (t) {
        s = [s[0] + s[1], s[1] * (1 - c) - om * (s[0] - s[2]), s[2]];
        const A = M.mm(F, P);
        P = M.mm(A, M.T(F));
        P[4] += Q[t - 1];
        P[0] += 1e-9;
        P[8] += 1e-12;
      }
      Sp[t] = s;
      Pp[t] = P;
      if (w[t] > 0) {
        const R = 1 / w[t],
          q = P[0] + R,
          K = [P[0] / q, P[3] / q, P[6] / q],
          e = z[t] - s[0];
        s = [s[0] + K[0] * e, s[1] + K[1] * e, s[2] + K[2] * e];
        const a = [P[0], P[1], P[2]];
        P = P.map((v, i) => v - K[Math.floor(i / 3)] * a[i % 3]);
      }
      S[t] = s;
      P_[t] = P;
    }
    const inv = m => {
      const [a, b, c_, d, e, f, h, i, j] = m,
        A = e * j - f * i,
        B = f * h - d * j,
        C = d * i - e * h,
        D = a * A + b * B + c_ * C;
      return [
        A,
        c_ * i - b * j,
        b * f - c_ * e,
        B,
        a * j - c_ * h,
        c_ * d - a * f,
        C,
        b * h - a * i,
        a * e - b * d,
      ].map(v => v / D);
    };
    for (let t = T - 2; t >= 0; t--) {
      const G = M.mm(M.mm(P_[t], M.T(F)), inv(Pp[t + 1])),
        d = [0, 1, 2].map(i => S[t + 1][i] - Sp[t + 1][i]);
      S[t] = S[t].map((v, i) => v + G[3 * i] * d[0] + G[3 * i + 1] * d[1] + G[3 * i + 2] * d[2]);
    }
    return S;
  }
  function run(Z, W, om, o, turns) {
    const T = Z[0].length,
      s = 30 / o.fps,
      c = o.damp * s,
      w2 = om * s * s;
    let Q = new Float64Array(T).fill(1e-5),
      S;
    const eps = 2e-4;
    for (let k = 0; k < turns; k++) {
      S = Z.map((z, i) => smoother(z, W[i], w2, c, Q, o.rest, z[0] * 0 + M.median(z.slice(0, 5))));
      for (let t = 0; t < T - 1; t++) {
        let u = 0;
        for (const a of S) u += (a[t + 1][1] - a[t][1] * (1 - c) + w2 * (a[t][0] - a[t][2])) ** 2;
        Q[t] = Math.sqrt(u + eps * eps) / o.lambda;
      }
    }
    let cost = 0;
    Z.forEach((z, i) =>
      z.forEach((v, t) => {
        cost += Math.min(9, W[i][t] * (v - S[i][t][0]) ** 2);
      }),
    );
    const kick = S.map(a =>
      a.map((v, t) => (t < T - 1 ? a[t + 1][1] - v[1] * (1 - c) + w2 * (v[0] - v[2]) : 0)),
    );
    for (let t = 0; t < T; t++) cost += 2 * o.lambda * Math.hypot(...kick.map(k => k[t]));
    for (const a of S) cost += (a[0][2] / o.rest) ** 2;
    return { S, kick, cost };
  }
  function swing(Z, W, opt) {
    const o = { fps: 30, period: [0.9, 1, 1.1, 1.22, 1.35], rest: 0.05, damp: 0.02, lambda: 250, ...opt },
      n = Math.min(Z[0].length, 450),
      om = p => ((2 * Math.PI) / (p * 30)) ** 2;
    let best = null;
    if (o.period.length > 1)
      for (const p of o.period) {
        const r = run(
          Z.map(z => z.slice(0, n)),
          W.map(w => w.slice(0, n)),
          om(p),
          o,
          6,
        );
        if (!best || r.cost < best.cost) best = { cost: r.cost, p };
      }
    const p = best ? best.p : o.period[0],
      r = run(Z, W, om(p), o, 14);
    return {
      X: r.S.map(a => a.map(v => v[0])),
      V: r.S.map(a => a.map(v => v[1])),
      rest: r.S.map(a => a[0][2]),
      w: om(p),
      period: p,
      kick: r.kick,
    };
  }
  /* hanging bag: slow pendulum, heavy. angle: seen in the plane of the picture (rad), wrong where the
     athlete hides it */
  function bag(angle, fps) {
    let W = angle.map(() => 1 / 0.012 ** 2),
      r;
    for (let k = 0; k < 3; k++) {
      r = swing([angle], [W], {
        fps,
        period: [1.6, 1.85, 2.1, 2.35, 2.6],
        rest: 0.08,
        damp: 0.008,
        lambda: 700,
      });
      W = angle.map((v, t) => 1 / 0.012 ** 2 / (1 + ((v - r.X[0][t]) / 0.018) ** 2));
    }
    return r;
  }
  /* swing in depth, not seen: a punch sends the bag along its own direction, so what is seen across the
     picture gives the rest. hits: [{ t, across, away }] unit direction of the punch */
  function depth(r, hits, fps) {
    const T = r.X[0].length,
      s = 30 / fps,
      w = r.w * s * s,
      u = new Float64Array(T),
      n = Math.max(1, Math.round(3 / s));
    for (const h of hits) {
      if (Math.abs(h.across) < 0.35) continue;
      let k = 0;
      for (let t = Math.max(0, h.t - n); t <= Math.min(T - 1, h.t + n); t++) k += r.kick[0][t];
      if (k * h.across > 0) u[Math.min(T - 1, h.t)] += k * Math.max(-2, Math.min(2, h.away / h.across));
    }
    const q = [];
    let x = 0,
      v = 0;
    for (let t = 0; t < T; t++) {
      q.push(x);
      v = v * (1 - 0.008 * s) - w * x + u[t];
      x = Math.max(-0.3, Math.min(0.3, x + v));
    }
    return q;
  }
  g.Swing = { swing, bag, depth };
})(typeof window !== 'undefined' ? window : globalThis);
