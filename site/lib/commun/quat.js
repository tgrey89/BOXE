/* Rotations as quaternions [x, y, z, w]. mul(a, b): b then a. turn(q, v): the vector turned. about(axis,
   angle), aboutY(angle). between(a, b): the shortest rotation from the direction a to b. axes(x, y, z): the
   rotation whose axes are these. */
(function (g) {
  if (typeof require === 'function') require('./m3.js');
  const { add, mul, dot, cross } = g.M3;
  const qm = (a, b) => [
      a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1],
      a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0],
      a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3],
      a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2],
    ],
    qc = a => [-a[0], -a[1], -a[2], a[3]],
    qn = a => {
      const l = Math.hypot(...a);
      return a.map(v => v / l);
    },
    qv = (q, v) => {
      const u = [q[0], q[1], q[2]],
        t = mul(cross(u, v), 2);
      return add(add(v, mul(t, q[3])), cross(u, t));
    },
    qa = (ax, a) => {
      const s = Math.sin(a / 2);
      return [ax[0] * s, ax[1] * s, ax[2] * s, Math.cos(a / 2)];
    },
    qy = a => [0, Math.sin(a / 2), 0, Math.cos(a / 2)],
    slerp = (a, b, t) => {
      let d = a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3],
        s = 1;
      if (d < 0) {
        d = -d;
        s = -1;
      }
      if (d > 0.9995) return qn(a.map((v, i) => v + (s * b[i] - v) * t));
      const o = Math.acos(d),
        k = Math.sin(o),
        p = Math.sin((1 - t) * o) / k,
        q = (s * Math.sin(t * o)) / k;
      return a.map((v, i) => p * v + q * b[i]);
    },
    between = (a, b) => {
      const c = cross(a, b),
        w = 1 + dot(a, b);
      return w < 1e-6 ? [1, 0, 0, 0] : qn([...c, w]);
    },
    I = [0, 0, 0, 1];
  const mq = (x, y, z) => {
    const m = [x[0], y[0], z[0], x[1], y[1], z[1], x[2], y[2], z[2]],
      t = m[0] + m[4] + m[8];
    let q;
    if (t > 0) {
      const s = 2 * Math.sqrt(t + 1);
      q = [(m[7] - m[5]) / s, (m[2] - m[6]) / s, (m[3] - m[1]) / s, s / 4];
    } else if (m[0] > m[4] && m[0] > m[8]) {
      const s = 2 * Math.sqrt(1 + m[0] - m[4] - m[8]);
      q = [s / 4, (m[1] + m[3]) / s, (m[2] + m[6]) / s, (m[7] - m[5]) / s];
    } else if (m[4] > m[8]) {
      const s = 2 * Math.sqrt(1 + m[4] - m[0] - m[8]);
      q = [(m[1] + m[3]) / s, s / 4, (m[5] + m[7]) / s, (m[2] - m[6]) / s];
    } else {
      const s = 2 * Math.sqrt(1 + m[8] - m[0] - m[4]);
      q = [(m[2] + m[6]) / s, (m[5] + m[7]) / s, s / 4, (m[3] - m[1]) / s];
    }
    return qn(q);
  };
  g.Quat = { mul: qm, inv: qc, unit: qn, turn: qv, about: qa, aboutY: qy, slerp, between, axes: mq, I };
})(typeof window !== 'undefined' ? window : globalThis);
