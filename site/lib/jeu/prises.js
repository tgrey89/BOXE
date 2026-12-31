/* The library of real captures: what each picture looks like, seen from the way the boxer faces.
   Prises(sk, meta, X) -> { lib: [take][picture], all: every picture, left: [is the take of a left-handed
   guard, left foot in front], reach(punch) }. meta, X: site/combat/clips.json and clips.bin */
(function (g) {
  if (typeof require === 'function')
    ['../commun/m3.js', '../commun/quat.js', './squelette.js'].forEach(f => require(f));
  const M = g.M3,
    { add, sub, mul, wrap } = M,
    { turn: qv, aboutY: qy } = g.Quat,
    FPS = 30;
  function Prises(sk, meta, X) {
    const { nb, HEAD, place, at, joint, fistOf } = sk,
      W = 4 * nb + 3;
    const lib = [];
    meta.takes.forEach((tk, k) => {
      const rd = t => {
          const o = tk.at + t * W,
            q = [];
          for (let b = 0; b < nb; b++)
            q.push([X[o + 4 * b], X[o + 4 * b + 1], X[o + 4 * b + 2], X[o + 4 * b + 3]]);
          return { q, r: [X[o + 4 * nb], X[o + 4 * nb + 1], X[o + 4 * nb + 2]] };
        },
        S = [];
      for (let t = 0; t < tk.T; t++) {
        const s = rd(t),
          G = place(s.q, s.r),
          v = sub(joint(s.q, G, 11), joint(s.q, G, 18));
        s.hip = Math.atan2(-v[2], v[0]);
        s.p = [
          fistOf(s.q, G, 0),
          fistOf(s.q, G, 1),
          joint(s.q, G, 13),
          joint(s.q, G, 20),
          at(s.q, G, 6, HEAD),
        ].map(p => sub(p, [s.r[0], 0, s.r[2]]));
        S.push(s);
      }
      /* hip: way the belly looks, atan2(x, z). The boxer stands sideways: the target is where the straight
         punches go */
      for (let t = 1; t < tk.T; t++) S[t].hip = S[t - 1].hip + wrap(S[t].hip - S[t - 1].hip);
      const off = tk.punch
          .filter(p => p.k === 'd')
          .map(p => {
            const s = S[p.f],
              G = place(s.q, s.r),
              d = sub(s.p[p.h], sub(joint(s.q, G, 3), [s.r[0], 0, s.r[2]])),
              a = Math.max(0, p.f - 14);
            return wrap(Math.atan2(d[0], d[2]) - S[a].hip);
          }),
        o = M.median(off),
        h = M.smooth(
          S.map(s => [s.hip]),
          S.map(() => 1),
          12,
        );
      S.forEach((s, t) => {
        s.face = h[t][0] + o;
      });
      S.forEach((s, t) => {
        const a = S[Math.max(0, t - 1)],
          b = S[Math.min(tk.T - 1, t + 1)],
          c = S[Math.min(tk.T - 1, t + 15)],
          I_ = qy(-s.face);
        s.feat = [
          ...s.p.map(p => qv(I_, p)),
          ...[0, 1, 2, 3].map(i => mul(qv(I_, sub(add(b.p[i], b.r), add(a.p[i], a.r))), 1.2)),
        ];
        s.go = mul(qv(I_, [c.r[0] - s.r[0], 0, c.r[2] - s.r[2]]), 2);
        s.turn = 2 * wrap(c.face - s.face);
        s.next = tk.punch.find(p => p.f >= t);
        s.last = [...tk.punch].reverse().find(p => p.f < t);
        s.k = k;
        s.t = t;
        s.low = [2, 3].map(
          i =>
            (Math.hypot(b.p[i][0] + b.r[0] - a.p[i][0] - a.r[0], b.p[i][2] + b.r[2] - a.p[i][2] - a.r[2]) *
              FPS) /
            2,
        );
        s.foot = [2, 3].map(i => {
          const sp =
            (Math.hypot(b.p[i][0] + b.r[0] - a.p[i][0] - a.r[0], b.p[i][2] + b.r[2] - a.p[i][2] - a.r[2]) *
              FPS) /
            2;
          return (
            sp < 0.45 &&
            s.p[i][1] < Math.min(...S.slice(Math.max(0, t - 30), t + 30).map(q => q.p[i][1])) + 0.05
          );
        });
      });
      lib.push(S);
    });
    const all = lib.flat(),
      left = meta.takes.map((_, k) => M.median(lib[k].map(s => s.feat[2][2] - s.feat[3][2])) > 0);
    /* fist of the punch s.next from the feet, seen from the facing */
    const reach = p => {
      const s = lib[p.k][p.f];
      return s.reach || (s.reach = qv(qy(-s.face), s.p[p.h]));
    };
    return { lib, all, left, reach };
  }
  g.Prises = Prises;
})(typeof window !== 'undefined' ? window : globalThis);
