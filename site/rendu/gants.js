/* A boxing glove, drawn after photographs of real ones: flat and wide back of the hand, front folded
   on the palm, thumb sewn on the side, piping, cuff with its strap. No brand.
   Gants(h) -> geometry in the axes of the glove (x: thumb, y: along the forearm, z), two groups:
   0 leather, 1 cuff; its vertex colours multiply the colour of the material. h: { r, d, palm, thumb } */
(function (g) {
  const PI = Math.PI,
    mix = (a, b, t) => a + (b - a) * t,
    ease = g.M3.ease,
    bell = (x, w) => Math.exp((-x * x) / (w * w)),
    /* rows of [place, value, ...]: the values at x */
    along = (rows, x) => {
      let i = 1;
      while (i < rows.length - 1 && rows[i][0] < x) i++;
      const a = rows[i - 1],
        b = rows[i],
        t = ease(Math.min(1, Math.max(0, (x - a[0]) / (b[0] - a[0]))));
      return a.slice(1).map((v, k) => mix(v, b[k + 1], t));
    },
    /* the same, without a corner on the way */
    bent = (rows, x) => {
      let i = 1;
      while (i < rows.length - 1 && rows[i][0] < x) i++;
      const at = k => rows[Math.min(rows.length - 1, Math.max(0, k))],
        [o, a, b, e] = [at(i - 2), at(i - 1), at(i), at(i + 1)],
        t = (x - a[0]) / (b[0] - a[0]);
      return a.slice(1).map((v, k) => {
        const q = b[k + 1],
          m = (q - o[k + 1]) / 2,
          n = (e[k + 1] - v) / 2;
        return v + t * (m + t * (3 * (q - v) - 2 * m - n + t * (2 * (v - q) + m + n)));
      });
    },
    /* rounder than an ellipse is a fist: corners */
    corner = (v, p) => Math.sign(v) * Math.abs(v) ** p;
  /* the hand: straight up to BEND, then it turns by TURN towards the palm, at RHO from the fold */
  const BEND = 0.098,
    RHO = 0.024,
    TURN = 2.75,
    BACK = -0.01,
    /* along the spine: half width, thickness on the back, on the palm */
    HAND = [
      [0, 0.037, 0.034, 0.034],
      [0.035, 0.048, 0.036, 0.034],
      [0.075, 0.058, 0.039, 0.028],
      [0.1, 0.06, 0.04, 0.021],
      [0.14, 0.059, 0.038, 0.021],
      [0.164, 0.053, 0.032, 0.02],
    ],
    /* the thumb: place along it, then its centre (x, y, palm) and its radius */
    THUMB = [
      [0, 0.022, 0.008, 0.004, 0.012],
      [0.3, 0.046, 0.042, 0.022, 0.0205],
      [0.65, 0.057, 0.075, 0.03, 0.0215],
      [1, 0.054, 0.108, 0.036, 0.0185],
    ];
  function Gants(h) {
    const T3 = g.THREE,
      V = a => new T3.Vector3(...a),
      d = V(h.d),
      th = V(h.thumb),
      side = new T3.Vector3().crossVectors(th.addScaledVector(d, -th.dot(d)).normalize(), d).dot(V(h.palm)),
      s = side > 0 ? 1 : -1,
      v = [],
      c = [],
      ix = [[], []];
    /* rows of n points each -> a skin; group 0 or 1 */
    function skin(rows, n, group) {
      const o = v.length / 3;
      for (const row of rows)
        for (const [x, y, z, k] of row) {
          v.push(x, y, z * s);
          c.push(...(Array.isArray(k) ? k : [k, k, k]));
        }
      for (let j = 0; j < rows.length - 1; j++)
        for (let i = 0; i < n; i++) {
          const p = o + j * n + i,
            q = o + j * n + ((i + 1) % n),
            t = s > 0 ? [p, p + n, q, q, p + n, q + n] : [p, q, p + n, q, q + n, p + n];
          ix[group].push(...t);
        }
    }
    const spine = l => {
        const a = Math.min(TURN, Math.max(0, (l - BEND) / RHO));
        return l <= BEND
          ? { y: l, z: BACK, a: 0 }
          : { y: BEND + RHO * Math.sin(a), z: BACK + RHO * (1 - Math.cos(a)), a };
      },
      END = BEND + RHO * TURN,
      /* point of the hand at l along it, angle f (0: thumb, +: palm), lifted by `up` */
      hand = (l, f, k = 1, up = 0) => {
        const q = spine(l),
          [w, back, palm] = bent(HAND, l),
          e = (Math.sin(f) > 0 ? palm : back) * k + up,
          x = (w * k + up) * corner(Math.cos(f), 0.8),
          n = e * corner(Math.sin(f), 0.85);
        return [x, q.y - n * Math.sin(q.a), q.z + n * Math.cos(q.a)];
      };
    /* the leather is gathered where the front folds, and a little behind the knuckles */
    const N = 44,
      M = 34,
      rows = [];
    for (let j = 0; j <= M; j++) {
      const l = (END * j) / M;
      rows.push(
        Array.from({ length: N }, (_, i) => {
          const f = (2 * PI * i) / N,
            gather = ease(Math.min(1, Math.max(0, (l - BEND) / 0.03))) * bell(Math.sin(f) + 0.55, 0.6),
            edge = bell(Math.sin(f), 0.3) * ease(Math.min(1, l / 0.06)),
            w = gather * Math.sin(17 * Math.cos(f) * 2.2) + 0.6 * edge * Math.sin(l * 520 + 3 * Math.cos(f)),
            p = hand(l, f, 1, 0.0009 * w),
            inThumb = Math.cos(f) > 0.3 ? bell(l - 0.07, 0.035) * bell(Math.sin(f) - 0.55, 0.45) : 0;
          return [...p, (1 + 0.1 * w) * (1 - 0.6 * inThumb) * (1 - 0.35 * bell(l, 0.012))];
        }),
      );
    }
    for (const t of [0.35, 0.65, 0.87, 0.98]) {
      const k = Math.sqrt(1 - t * t),
        q = spine(END);
      rows.push(
        Array.from({ length: N }, (_, i) => {
          const p = hand(END, (2 * PI * i) / N, k);
          return [p[0], p[1] + 0.02 * t * Math.cos(q.a), p[2] + 0.02 * t * Math.sin(q.a), 0.75];
        }),
      );
    }
    skin(rows, N, 0);
    /* the thumb: a bent sausage, rounded at its end */
    const U = 18,
      thumb = [];
    for (let j = 0; j <= 18; j++) {
      const t = 1 - (1 - j / 18) ** 1.5,
        [x, y, z, r] = bent(THUMB, t),
        k = t > 0.84 ? Math.sqrt(Math.max(0.0004, 1 - ((t - 0.84) / 0.16) ** 2)) : 1;
      thumb.push(
        Array.from({ length: U }, (_, i) => {
          const f = (2 * PI * i) / U,
            w = 0.0005 * Math.sin(t * 60) * bell(t - 0.55, 0.3) * (Math.cos(f) < 0 ? 1 : 0.3);
          return [
            x + (r * k + w) * Math.cos(f),
            y,
            z + (r * k + w) * 1.05 * Math.sin(f),
            1 - 0.5 * bell(Math.cos(f) + 1, 0.5),
          ];
        }),
      );
    }
    skin(thumb, U, 0);
    /* piping: a thin cord on a line of points */
    function cord(line, r, k, group) {
      skin(
        line.map((p, i) => {
          const a = V(line[Math.max(0, i - 1)]),
            t = V(line[Math.min(line.length - 1, i + 1)])
              .sub(a)
              .normalize(),
            u = new T3.Vector3(0.3, 0.2, 0.9).cross(t).normalize(),
            w = new T3.Vector3().crossVectors(t, u);
          return Array.from({ length: 5 }, (_, j) => {
            const f = (2 * PI * j) / 5,
              e = V(p)
                .addScaledVector(u, r * Math.cos(f))
                .addScaledVector(w, r * Math.sin(f));
            return [e.x, e.y, e.z, k];
          });
        }),
        5,
        group,
      );
    }
    const line = f => Array.from({ length: 26 }, (_, i) => hand(0.004 + ((END - 0.004) * i) / 25, f));
    cord(line(0.12), 0.0013, 0.45, 0);
    cord(line(PI - 0.12), 0.0013, 0.45, 0);
    /* cuff: [height, radius, colour]; the strap goes around, its label is on the back of the wrist */
    const R = h.r + 0.006,
      DARK = [0.05, 0.05, 0.055],
      LIGHT = [0.88, 0.88, 0.86],
      ring = ([y, r, k]) =>
        Array.from({ length: 32 }, (_, i) => {
          const f = (2 * PI * i) / 32;
          return [
            r * 1.06 * Math.cos(f),
            y,
            r * 0.98 * Math.sin(f) + BACK * ease(Math.max(0, 1 + y / 0.09)),
            k,
          ];
        });
    skin(
      [
        [-0.085, R * 0.8, DARK],
        [-0.092, R * 0.97, DARK],
        [-0.09, R + 0.003, DARK],
        [-0.082, R + 0.003, DARK],
        [-0.081, R + 0.001, LIGHT],
        [-0.045, R + 0.001, LIGHT],
        [-0.014, R + 0.0015, LIGHT],
        [-0.012, R + 0.0035, DARK],
        [-0.002, R + 0.0045, DARK],
        [0.004, R + 0.002, DARK],
        [0.006, R - 0.004, DARK],
      ].map(ring),
      32,
      1,
    );
    const strap = (y0, y1, f0, f1, up, k) => {
      const n = 14,
        at = (y, u, e) => {
          const f = mix(f0, f1, u),
            r = R + 0.001 + e;
          return [
            r * 1.06 * Math.cos(f),
            y,
            r * 0.98 * Math.sin(f) + BACK * ease(Math.max(0, 1 + y / 0.09)),
            k,
          ];
        },
        q = [];
      for (let i = 0; i <= n; i++) {
        const u = i / n,
          e = i && i < n ? up : 0;
        q.push([at(y0, u, 0), at(y0 + 0.0015, u, e), at(y1 - 0.0015, u, e), at(y1, u, 0)]);
      }
      skin(q, 4, 1);
    };
    strap(-0.07, -0.024, -PI * 0.98, PI * 0.35, 0.003, DARK);
    strap(-0.063, -0.031, -PI * 0.72, -PI * 0.28, 0.0042, [0.72, 0.52, 0.2]);
    const geo = new T3.BufferGeometry();
    geo.setAttribute('position', new T3.Float32BufferAttribute(v, 3));
    geo.setAttribute('color', new T3.Float32BufferAttribute(c, 3));
    geo.setIndex([...ix[0], ...ix[1]]);
    geo.addGroup(0, ix[0].length, 0);
    geo.addGroup(ix[0].length, ix[1].length, 1);
    geo.computeVertexNormals();
    return geo;
  }
  g.Gants = Gants;
})(window);
