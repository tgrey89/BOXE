/* Which punch is leaving? A very small network, taught on simulated boxers (outils/combat/), looks at the
   last 0.4 s of one arm: straight, hook, uppercut or nothing. No screen, no camera.
   Gestes(weights) -> see(t, [arm left, arm right], extra) -> [[none, straight, hook, uppercut] for each
   arm]. arm: { v: fist, e: elbow, from the shoulder, m, [outwards, up, forward]; px: the same on the
   picture [fist out, fist up, elbow out, elbow up], m; L: length of the arm, m }. extra: { yaw rad, sway
   m, drop m, axis rad } of the body. Room directions are given in the axis of his punches (lib/lecture/joueur.js) */
(function (g) {
  const LAGS = [0, 0.07, 0.14, 0.22, 0.32, 0.45],
    NC = 13,
    NI = LAGS.length * NC + NC + 2,
    MEM = 5;
  /* seen for one arm: the left one is the mirror of the right one */
  const row = (a, x, j) => {
    const s = j ? 1 : -1,
      k = 1 / a.L;
    return [
      a.v[0] * k,
      a.v[1] * k,
      a.v[2] * k,
      a.e[0] * k,
      a.e[1] * k,
      a.e[2] * k,
      a.px[0] * k,
      a.px[1] * k,
      a.px[2] * k,
      a.px[3] * k,
      s * x.yaw,
      s * x.sway * 2,
      x.drop * 2,
    ];
  };
  function Memory() {
    const H = [[], []];
    return {
      push(t, arms, x) {
        return [0, 1].map(j => {
          const L = H[j],
            r = row(arms[j], x, j);
          L.push({ t, r });
          while (t - L[0].t > MEM) L.shift();
          if (L.length < 6 || t - L[0].t < 1) return null;
          const o = [];
          let i = L.length - 1;
          for (const d of LAGS) {
            const u = t - d;
            while (i > 0 && L[i].t > u) i--;
            const A = L[i],
              B = L[Math.min(L.length - 1, i + 1)],
              w = B.t > A.t ? Math.max(0, Math.min(1, (u - A.t) / (B.t - A.t))) : 0;
            for (let c = 0; c < NC; c++) o.push(A.r[c] + (B.r[c] - A.r[c]) * w);
          }
          /* his own guard: the usual place over some seconds */
          for (let c = 0; c < NC; c++) {
            const m = L.map(q => q.r[c]).sort((a, b) => a - b);
            o.push(m[m.length >> 1]);
          }
          /* how far from the camera he aims */
          o.push((j ? 1 : -1) * Math.sin(x.axis || 0), Math.cos(x.axis || 0));
          return o;
        });
      },
    };
  }
  /* weights: { mu, sd, W: [[inputs, outputs, w, b], ...] }, and ou: the same for where() */
  function run(N, x) {
    let v = x.map((a, i) => Math.max(-6, Math.min(6, (a - N.mu[i]) / N.sd[i])));
    N.W.forEach(([a, b, w, c], l) => {
      const o = new Array(b);
      for (let j = 0; j < b; j++) {
        let s = c[j];
        for (let i = 0; i < a; i++) s += v[i] * w[i * b + j];
        o[j] = l < N.W.length - 1 ? Math.max(0, s) : s;
      }
      v = o;
    });
    return v;
  }
  function soft(v) {
    const m = Math.max(...v),
      e = v.map(a => Math.exp(a - m)),
      s = e.reduce((a, c) => a + c, 0);
    return e.map(a => a / s);
  }
  function Gestes(N) {
    const mem = Memory();
    let F = [null, null];
    return {
      see: (t, arms, x) => (F = mem.push(t, arms, x)).map(f => (f ? soft(run(N, f)) : null)),
      /* where the fist of arm j arrives, m: { y: above his shoulders in guard, x: outwards from the middle
         of his body }. hy: how much lower than usual his head is, m */
      where(j, hy) {
        if (!N.ou || !F[j]) return null;
        const [y, x] = run(N.ou, [...F[j], hy]);
        return { y: y / 5, x: x / 5 };
      },
    };
  }
  Object.assign(Gestes, { Memory, NI, NC, LAGS });
  g.Gestes = Gestes;
})(typeof window !== 'undefined' ? window : globalThis);
