/* The knock-out again, as on television. Ralenti() -> { keep(t, frame), hit(t, e), plan() , at(shot, u) }.
   It keeps the last seconds of the fight and says, for each view, which moment is shown and where the
   camera stands. No screen here.
   frame: { bones: [b0, b1], pos: [p0, p1], heart: [middle of each body] } ; e: the punch, with p (where it
   landed), way, by */
(function (g) {
  const { add, sub, mul, lerp } = g.M3,
    KEEP = 5 /* s */,
    clamp = (x, a, b) => Math.max(a, Math.min(b, x)),
    sm = x => {
      x = clamp(x, 0, 1);
      return x * x * (3 - 2 * x);
    };
  /* from, to: s around the punch; slow: speed far from it, and on it; side: way of the camera round the
     two boxers, deg, 0 on the side; far, m; near: how much it closes in on the punch; h: height, m */
  const SHOTS = [
    { name: 'Ralenti', from: -0.75, to: 0.75, slow: 0.5, on: 0.14, side: 20, far: 2.7, near: 0.55, h: 1.62 },
    {
      name: 'Autre angle',
      from: -0.4,
      to: 0.4,
      slow: 0.3,
      on: 0.1,
      side: 214,
      far: 2.1,
      near: 0.75,
      h: 1.75,
    },
    { name: 'La chute', from: -0.25, to: 1.55, slow: 0.5, on: 0.3, side: -38, far: 3.6, near: 0.15, h: 0.95 },
  ];
  function Ralenti() {
    let film = [],
      blow = null;
    const keep = (t, f) => {
        film.push({ t, ...f });
        while (film.length && t - film[0].t > KEEP && !blow) film.shift();
      },
      hit = (t, e) => {
        blow = { t, e };
      };
    /* the clock of a view: list of [s of the view, s of the fight] */
    function plan() {
      if (!blow || film.length < 5) return [];
      const last = film[film.length - 1].t,
        first = film[0].t;
      return SHOTS.map(s => {
        const a = Math.max(first, blow.t + s.from),
          b = Math.min(last, blow.t + s.to),
          T = [[0, a]];
        let u = 0,
          t = a;
        while (t < b) {
          const near = 1 - sm((Math.abs(t - blow.t) - 0.05) / 0.2),
            v = s.slow + (s.on - s.slow) * near;
          t += v / 60;
          u += 1 / 60;
          T.push([u, Math.min(t, b)]);
        }
        return { ...s, T, long: u };
      });
    }
    function at(shot, u, wide = 1) {
      /* wide: farther on a tall screen, but not on the punch */
      const i = Math.min(shot.T.length - 1, Math.max(0, Math.round(u * 60))),
        t = shot.T[i][1];
      let k = film.findIndex(f => f.t >= t);
      if (k < 0) k = film.length - 1;
      const f = film[k],
        back = film[Math.max(0, k - 1)],
        w = f.t > back.t ? clamp((t - back.t) / (f.t - back.t), 0, 1) : 1;
      const e = blow.e,
        A = f.pos[e.by],
        B = f.pos[1 - e.by],
        mid = mul(add(A, B), 0.5),
        yaw = Math.atan2(B[0] - A[0], B[2] - A[2]) + ((90 + shot.side) * Math.PI) / 180,
        close = shot.near * sm(1 - (Math.abs(t - blow.t) - 0.02) / 0.45),
        after = sm((t - blow.t - 0.35) / 0.7),
        far = shot.far * (1 - 0.52 * close) * (1 + (wide - 1) * (1 - 0.7 * close)),
        floor = add(f.heart[1 - e.by], [0, 0.15, 0]),
        look = lerp(
          lerp([mid[0], 1.25, mid[2]], e.p || [mid[0], 1.45, mid[2]], 0.35 + 0.65 * close),
          floor,
          after * 0.9,
        );
      return {
        t,
        on: Math.abs(t - blow.t) < 0.05,
        bones: [0, 1].map(m =>
          f.bones[m].map((b, n) => {
            const a = back.bones[m][n],
              s = a.q[0] * b.q[0] + a.q[1] * b.q[1] + a.q[2] * b.q[2] + a.q[3] * b.q[3] < 0 ? -1 : 1,
              q = b.q.map((v, i) => s * a.q[i] + (v - s * a.q[i]) * w),
              l = Math.hypot(...q);
            return { q: q.map(v => v / l), p: lerp(a.p, b.p, w) };
          }),
        ),
        cam: add(
          [look[0], 0, look[2]],
          [far * Math.sin(yaw), shot.h + (shot.name === 'La chute' ? 0.55 * after : 0), far * Math.cos(yaw)],
        ),
        look,
      };
    }
    return {
      keep,
      hit,
      plan,
      at,
      get blow() {
        return blow;
      },
      clear() {
        film = [];
        blow = null;
      },
    };
  }
  g.Ralenti = Ralenti;
})(typeof window !== 'undefined' ? window : globalThis);
