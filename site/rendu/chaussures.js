/* The rigid part of a boxing boot, under the ankle: a thin flat sole, the upper around the foot. The part
   above the ankle bends with the leg: it belongs to the body (corps.json).
   Chaussure(h, ankle) -> { geometry, foot, laces } in the place of the body at rest (z: up, m). h.v: points
   around the bare foot. Two groups: 0 upper, 1 sole. foot, laces: uF, uG of Nuances.marks 'boot' */
const Chaussure = (() => {
  const ROWS = 18,
    SIDE = 14, // points from one side to the other, over the foot
    EASE = 0.005, // leather around the foot
    SOLE = 0.013, // height of the sole
    LIP = 0.004, // how far it comes out
    TOE = 0.04, // height of the tip
    TOP = -0.5; // top of the boot (BOOT of corps.py)
  return (h, ankle) => {
    const T3 = THREE,
      P = Array.from({ length: h.v.length / 3 }, (_, i) => h.v.slice(3 * i, 3 * i + 3)),
      out = Math.sign(P[0][0]),
      floor = Math.min(...P.map(p => p[2])),
      far = P.reduce((a, p) => (p[1] < a[1] ? p : a)),
      n = Math.hypot(far[0] - ankle[0], far[1] - ankle[1]),
      way = [(far[0] - ankle[0]) / n, (far[1] - ankle[1]) / n];
    /* along the foot, across, up */
    const Q = P.map(p => {
        const x = p[0] - ankle[0],
          y = p[1] - ankle[1];
        return [x * way[0] + y * way[1], x * way[1] - y * way[0], p[2] - floor];
      }),
      F = h.f,
      a0 = Math.min(...Q.map(q => q[0])),
      a1 = Math.max(...Q.map(q => q[0]));
    /* the foot cut at the place s: from, to across, height */
    const slice = s => {
      let lo = 9,
        hi = -9,
        up = 0;
      for (let i = 0; i < F.length; i++) {
        const a = Q[F[i]],
          b = Q[F[i % 3 === 2 ? i - 2 : i + 1]];
        if (a[0] > s === b[0] > s) continue;
        const t = (s - a[0]) / (b[0] - a[0]),
          u = a[1] + (b[1] - a[1]) * t;
        lo = Math.min(lo, u);
        hi = Math.max(hi, u);
        up = Math.max(up, a[2] + (b[2] - a[2]) * t);
      }
      return [lo, hi, up];
    };
    const rows = Array.from({ length: ROWS + 1 }, (_, i) => {
      /* closer rows at both ends, which are round */
      const t = (1 - Math.cos((Math.PI * i) / ROWS)) / 2,
        edge = Math.min(0.012, 0.5 * (a1 - a0) * Math.min(t, 1 - t) + 0.0015),
        [lo, hi, up] = slice(a0 + (a1 - a0) * (0.012 + 0.976 * t)),
        round = Math.sqrt(1 - (1 - Math.min(1, edge / 0.012)) ** 2);
      return {
        s: a0 - EASE + (a1 - a0 + 2 * EASE) * t,
        mid: (lo + hi) / 2,
        half: Math.max(0.012, (hi - lo) / 2 + EASE) * (0.55 + 0.45 * round),
        up: Math.max(TOE, up + EASE) * (0.5 + 0.5 * round),
      };
    });
    const pos = [],
      idx = [[], []],
      put = (s, u, z) => {
        pos.push(ankle[0] + s * way[0] + u * way[1], ankle[1] + s * way[1] - u * way[0], floor + z);
        return pos.length / 3 - 1;
      },
      /* rows of points joined; the same way round on both feet: across is not mirrored */
      skin = (G, L, closed) => {
        for (let i = 0; i < L.length - 1; i++)
          for (let j = 0; j < L[i].length - (closed ? 0 : 1); j++) {
            const k = (j + 1) % L[i].length;
            G.push(L[i][j], L[i + 1][j], L[i][k], L[i][k], L[i + 1][j], L[i + 1][k]);
          }
      },
      fan = (G, L, c, turn) => {
        for (let j = 0; j < L.length - 1; j++) G.push(...(turn ? [c, L[j + 1], L[j]] : [c, L[j], L[j + 1]]));
      };
    const over = rows.map(r =>
      Array.from({ length: SIDE + 1 }, (_, j) => {
        const a = (Math.PI * j) / SIDE,
          c = Math.cos(a),
          x = Math.sign(c) * Math.abs(c) ** 0.75;
        return put(r.s, r.mid + r.half * x, SOLE * 0.6 + (r.up - SOLE * 0.6) * Math.sin(a) ** 0.8);
      }),
    );
    skin(idx[0], over);
    for (const [i, turn] of [
      [0, false],
      [ROWS, true],
    ]) {
      const r = rows[i];
      fan(idx[0], over[i], put(r.s, r.mid, SOLE * 0.6), turn);
    }
    /* the sole: its outline, low then high, and its two faces */
    const line = (z, lip) =>
        [1, -1].flatMap(d =>
          (d > 0 ? rows : rows.slice().reverse()).map((r, i) => {
            const end = i === 0 ? -d : i === ROWS ? d : 0;
            return put(r.s + end * lip, r.mid + d * (r.half + lip), z);
          }),
        ),
      low = line(0, LIP * 0.4),
      mid = line(SOLE * 0.35, LIP),
      high = line(SOLE, LIP),
      last = line(SOLE, LIP),
      under = line(0, LIP * 0.4);
    skin(idx[1], [low, mid, high], true);
    for (const [L, turn] of [
      [last, false],
      [under, true],
    ])
      for (let i = 0; i < ROWS; i++) {
        const a = L[i],
          b = L[i + 1],
          c = L[L.length - 1 - i],
          d = L[L.length - 2 - i];
        idx[1].push(...(turn ? [a, c, b, b, c, d] : [a, b, c, b, d, c]));
      }
    const geometry = new T3.BufferGeometry();
    geometry.setAttribute('position', new T3.Float32BufferAttribute(pos, 3));
    geometry.setIndex([...idx[0], ...idx[1]]);
    geometry.addGroup(0, idx[0].length, 0);
    geometry.addGroup(idx[0].length, idx[1].length, 1);
    geometry.computeVertexNormals();
    return {
      geometry,
      foot: [out * ankle[0], ankle[1], out * way[0], way[1]],
      laces: [TOP, floor + 0.062 - 0.125],
    };
  };
})();
