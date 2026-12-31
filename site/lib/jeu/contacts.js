/* Two boxers never enter one another: gloves, arms, heads and trunks are round bars.
   Contacts(sk, asset, F) -> { solve(dt): moves the arms apart and notes how close each glove went (f.gap,
   f.at), shapes(f), deep(bar, bar), inside(): what still enters what, m } */
(function (g) {
  if (typeof require === 'function') ['../commun/m3.js', './squelette.js'].forEach(f => require(f));
  const { add, sub, mul, dot, len, clamp } = g.M3,
    { B } = g.Squelette,
    FPS = 30;
  function Contacts(sk, asset, F) {
    const { K, place, at, joint, fistOf, ik } = sk;
    function closest(a, b, c, d) {
      const u = sub(b, a),
        v = sub(d, c),
        w = sub(a, c),
        A = dot(u, u) + 1e-9,
        E = dot(v, v) + 1e-9,
        g_ = dot(u, v),
        p = dot(u, w),
        q = dot(v, w),
        D = A * E - g_ * g_;
      let s = D > 1e-9 ? clamp((g_ * q - p * E) / D, 0, 1) : 0,
        t = clamp((g_ * s + q) / E, 0, 1);
      s = clamp((g_ * t - p) / A, 0, 1);
      return [add(a, mul(u, s)), add(c, mul(v, t))];
    }
    function shapes(f) {
      const q = f.q,
        G = f.G,
        P = (b, p) => at(q, G, b, mul(p, K));
      return {
        glove: [0, 1].map(h => {
          const g_ = asset.mesh.gl[h],
            b = B.arm[h][2] - 1;
          return [P(b, sub(g_.p, mul(g_.d, 0.03))), P(b, add(g_.p, mul(g_.d, 0.1))), 0.057];
        }),
        fore: [0, 1].map(h => [
          joint(q, G, B.arm[h][1]),
          P(B.arm[h][2] - 1, sub(asset.mesh.gl[h].p, mul(asset.mesh.gl[h].d, 0.06))),
          0.038,
        ]),
        up: [0, 1].map(h => [joint(q, G, B.arm[h][0]), joint(q, G, B.arm[h][1]), 0.045]),
        head: [P(6, [0, -0.052, 0.925]), P(6, [0, -0.07, 0.862]), 0.086],
        trunk: [
          [P(1, [0.055, -0.005, 0.25]), P(3, [0.06, -0.005, 0.6]), 0.12],
          [P(1, [-0.055, -0.005, 0.25]), P(3, [-0.06, -0.005, 0.6]), 0.12],
        ],
      };
    }
    function deep(a, b) {
      const [p, q] = closest(a[0], a[1], b[0], b[1]),
        n = sub(p, q),
        l = len(n);
      return {
        d: a[2] + b[2] - l,
        n: l > 1e-5 ? mul(n, 1 / l) : [0, 1, 0],
        p: add(q, mul(n, l > 1e-5 ? b[2] / l : 0)),
      };
    }
    /* who gives way: the punch that lands opens the guard, the one that is blocked stops on it */
    function soft(f, h) {
      if (f.human)
        return f.hits.some(x => x.h === h && Math.abs(x.u) < 0.15)
          ? f.hits.find(x => x.h === h).out === 'block'
            ? 1
            : 0.1
          : 0.15;
      const L =
        f.plan && f.plan.kind === 'attack'
          ? f.plan.L.find(x => x.h === h && x.state > 0 && Math.abs(x.f - f.t) / FPS < 0.2)
          : null;
      return L ? (L.out === 'block' ? 1 : 0.1) : f.cover > 0.3 ? 0.12 : 0.5;
    }
    function reachTo(f, h, v) {
      ik(f.q, f.root, B.arm[h], add(fistOf(f.q, f.G, h), v), 1, (a, G) => fistOf(a, G, h));
      f.G = place(f.q, f.root);
    }
    function solve(dt) {
      for (const f of F) {
        f.gap = [
          { head: 9, trunk: 9, arm: 9 },
          { head: 9, trunk: 9, arm: 9 },
        ];
        for (const h of [0, 1]) {
          f.off[h] = mul(f.off[h], Math.exp(-dt / 0.07));
          if (len(f.off[h]) > 0.002) reachTo(f, h, f.off[h]);
        }
      }
      for (let n = 0; n < 7; n++) {
        const S = F.map(shapes),
          V = F.map(() => [
            [0, 0, 0],
            [0, 0, 0],
          ]),
          give = (i, h, n_, d) => {
            const v = V[i][h],
              k = Math.max(0, d - Math.max(0, dot(v, n_)));
            V[i][h] = add(v, mul(n_, k));
          };
        let any = false;
        const both = (i, h, a, j, k, b) => {
            const c = deep(a, b);
            if (i !== j && c.d > -0.2) {
              f_gap(i, h, 'arm', c, n);
              f_gap(j, k, 'arm', c, n);
            }
            if (c.d <= 0.001) return;
            any = true;
            const x = soft(F[i], h),
              y = soft(F[j], k),
              w = i === j ? 0.5 : x / (x + y);
            give(i, h, c.n, c.d * w);
            give(j, k, mul(c.n, -1), c.d * (1 - w));
          },
          wall = (i, h, a, b, name, slack = 0) => {
            const c = deep(a, b);
            if (name) f_gap(i, h, name, c, n);
            if (c.d - slack > 0.001) {
              any = true;
              give(i, h, c.n, c.d - slack);
            }
          };
        for (const i of [0, 1]) {
          const m = S[i],
            e = S[1 - i];
          for (const h of [0, 1]) {
            wall(i, h, m.glove[h], e.head, 'head');
            for (const t of e.trunk) wall(i, h, m.glove[h], t, 'trunk');
            wall(i, h, m.fore[h], e.head);
            for (const t of e.trunk) wall(i, h, m.fore[h], t);
            wall(i, h, m.glove[h], m.head);
            for (const t of m.trunk) wall(i, h, m.glove[h], t, null, 0.02);
            for (const k of [0, 1]) both(i, h, m.glove[h], 1 - i, k, e.up[k]);
          }
          both(i, 0, m.glove[0], i, 1, m.glove[1]);
          both(i, 0, m.fore[0], i, 1, m.fore[1]);
        }
        for (const h of [0, 1])
          for (const k of [0, 1]) {
            both(0, h, S[0].glove[h], 1, k, S[1].glove[k]);
            both(0, h, S[0].glove[h], 1, k, S[1].fore[k]);
            both(0, h, S[0].fore[h], 1, k, S[1].glove[k]);
            both(0, h, S[0].fore[h], 1, k, S[1].fore[k]);
          }
        if (!any) break;
        F.forEach((f, i) => {
          for (const h of [0, 1]) {
            const v = V[i][h],
              l = len(v);
            if (l > 0.0008) {
              const w = mul(v, 1.02);
              f.off[h] = add(f.off[h], w);
              const L = len(f.off[h]);
              if (L > 0.4) f.off[h] = mul(f.off[h], 0.4 / L);
              reachTo(f, h, w);
            }
          }
        });
      }
    }
    function f_gap(i, h, name, c, n) {
      const g_ = F[i].gap[h];
      if (n < 3 && -c.d < g_[name]) {
        g_[name] = -c.d;
        if (name === 'head' || g_.head > 0.03) F[i].at = c.p;
      }
    }
    /* what still enters what, in m: for the measures */
    function inside() {
      const S = F.map(shapes),
        o = { gants: 0, bras: 0, tete: 0, buste: 0 },
        t = (n, a, b) => {
          o[n] = Math.max(o[n], deep(a, b).d);
        };
      for (const i of [0, 1])
        for (const h of [0, 1]) {
          const m = S[i],
            e = S[1 - i];
          t('tete', m.glove[h], e.head);
          for (const x of e.trunk) t('buste', m.glove[h], x);
          for (const k of [0, 1]) {
            t('gants', m.glove[h], e.glove[k]);
            t('bras', m.glove[h], e.fore[k]);
            t('bras', m.fore[h], e.fore[k]);
          }
        }
      return o;
    }
    return { solve, shapes, deep, inside };
  }
  g.Contacts = Contacts;
})(typeof window !== 'undefined' ? window : globalThis);
