/* small 3D maths. vectors [x,y,z]; matrices row-major arrays of 9 */
(function (g) {
  const M = (g.M3 = {
    add: (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]],
    sub: (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]],
    mul: (a, k) => [a[0] * k, a[1] * k, a[2] * k],
    dot: (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2],
    cross: (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]],
    len: a => Math.hypot(a[0], a[1], a[2]),
    unit: a => {
      const n = Math.hypot(a[0], a[1], a[2]) || 1e-9;
      return [a[0] / n, a[1] / n, a[2] / n];
    },
    lerp: (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t],
    app: (m, v) => [
      m[0] * v[0] + m[1] * v[1] + m[2] * v[2],
      m[3] * v[0] + m[4] * v[1] + m[5] * v[2],
      m[6] * v[0] + m[7] * v[1] + m[8] * v[2],
    ],
    tapp: (m, v) => [
      m[0] * v[0] + m[3] * v[1] + m[6] * v[2],
      m[1] * v[0] + m[4] * v[1] + m[7] * v[2],
      m[2] * v[0] + m[5] * v[1] + m[8] * v[2],
    ], // transpose applied
    mm: (a, b) => {
      const r = Array(9);
      for (let i = 0; i < 3; i++)
        for (let j = 0; j < 3; j++)
          r[3 * i + j] = a[3 * i] * b[j] + a[3 * i + 1] * b[3 + j] + a[3 * i + 2] * b[6 + j];
      return r;
    },
    T: m => [m[0], m[3], m[6], m[1], m[4], m[7], m[2], m[5], m[8]],
    I: () => [1, 0, 0, 0, 1, 0, 0, 0, 1],
    cols: (x, y, z) => [x[0], y[0], z[0], x[1], y[1], z[1], x[2], y[2], z[2]],
    col: (m, j) => [m[j], m[3 + j], m[6 + j]],
    rot: (ax, t) => {
      const [x, y, z] = ax,
        c = Math.cos(t),
        s = Math.sin(t),
        k = 1 - c;
      return [
        c + x * x * k,
        x * y * k - z * s,
        x * z * k + y * s,
        y * x * k + z * s,
        c + y * y * k,
        y * z * k - x * s,
        z * x * k - y * s,
        z * y * k + x * s,
        c + z * z * k,
      ];
    },
    axis: m => {
      const c = Math.max(-1, Math.min(1, (m[0] + m[4] + m[8] - 1) / 2)),
        t = Math.acos(c),
        v = [m[7] - m[5], m[2] - m[6], m[3] - m[1]],
        n = Math.hypot(...v);
      return n < 1e-7 ? [[1, 0, 0], 0] : [[v[0] / n, v[1] / n, v[2] / n], t];
    },
    frac: (m, k) => {
      const [a, t] = M.axis(m);
      return M.rot(a, t * k);
    }, // k-th part of a rotation
    cap: (m, max) => {
      const [a, t] = M.axis(m);
      return t > max ? M.rot(a, max) : m;
    },
    align: (a, b) => {
      const c = M.cross(a, b),
        n = M.len(c),
        d = M.dot(a, b);
      if (n < 1e-7) return M.I();
      return M.rot(M.mul(c, 1 / n), Math.atan2(n, d));
    },
    clamp: (x, a, b) => Math.max(a, Math.min(b, x)),
    ease: x => {
      const k = M.clamp(x, 0, 1);
      return k * k * (3 - 2 * k);
    }, // 0 to 1, starting and stopping softly
    wrap: a => Math.atan2(Math.sin(a), Math.cos(a)), // an angle brought back between -pi and pi
    /* of an even list: the upper of the two middle values, median their mean */
    middle: a => Array.from(a).sort((x, y) => x - y)[a.length >> 1],
    median: a => {
      const b = Array.from(a).sort((x, y) => x - y),
        n = b.length;
      return n ? (n % 2 ? b[n >> 1] : (b[n / 2 - 1] + b[n / 2]) / 2) : NaN;
    },
    pct: (a, p) => {
      const b = Array.from(a).sort((x, y) => x - y),
        k = ((b.length - 1) * p) / 100,
        i = Math.floor(k);
      return b[i] + (b[Math.min(i + 1, b.length - 1)] - b[i]) * (k - i);
    },
  });
  /* weighted gaussian smoothing in time of vectors X[t], weights w[t] */
  M.smooth = (X, w, sig) => {
    const T = X.length,
      h = Math.ceil(3 * sig),
      n = X[0].length,
      o = [];
    for (let t = 0; t < T; t++) {
      const s = Array(n).fill(0);
      let W = 0;
      for (let k = Math.max(0, t - h); k <= Math.min(T - 1, t + h); k++) {
        const q = w[k] * Math.exp(-0.5 * ((k - t) / sig) ** 2);
        W += q;
        for (let i = 0; i < n; i++) s[i] += q * X[k][i];
      }
      o.push(s.map(v => v / (W || 1e-12)));
    }
    return o;
  };
  /* unit vectors: light smoothing while they move fast, stronger when they are slow. s0,s1: frames; v0:
     change per frame that counts as fast */
  M.steadyDirs = (X, w, s0, s1, v0) => {
    const T = X.length,
      a = M.smooth(X, w, 1.0 * (s1 / 1.3)).map(M.unit),
      v = a.map((_, t) => M.len(M.sub(a[Math.min(T - 1, t + 1)], a[Math.max(0, t - 1)])) / 2),
      sp = M.smooth(
        v.map(q => [q]),
        v.map(() => 1),
        s1,
      ).map(q => q[0]);
    const A = M.smooth(X, w, s0).map(M.unit),
      B = M.smooth(X, w, s1).map(M.unit);
    return A.map((q, t) => {
      return M.unit(M.lerp(B[t], q, M.ease(sp[t] / v0)));
    });
  };
})(typeof window !== 'undefined' ? window : globalThis);
