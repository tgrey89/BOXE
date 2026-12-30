/* What the picture says about the room: camera tilt, swing of the bag. Grey images: {w,h,d:Uint8Array} */
(function (g) {
  const M = g.M3;
  /* rotation world(levelled: x right, y down, z forward) -> camera, for a tilt (down > 0) and a roll,
     radians */
  const camera = (tilt, roll) => {
    const ct = Math.cos(tilt),
      st = Math.sin(tilt),
      cr = Math.cos(roll),
      sr = Math.sin(roll);
    return M.mm([cr, -sr, 0, sr, cr, 0, 0, 0, 1], [1, 0, 0, 0, ct, -st, 0, st, ct]);
  };
  /* edges of walls, posts and shelves that should be vertical vote for tilt and roll. f, cx, cy in pixels
     of this image; skip(x,y) hides the athlete */
  function level(im, f, skip) {
    const { w, h, d } = im,
      E = [],
      cx = w / 2,
      cy = h / 2;
    for (let y = 2; y < h - 2; y += 1)
      for (let x = 2; x < w - 2; x += 1) {
        const i = y * w + x;
        const gx = d[i + 1] - d[i - 1] + 0.5 * (d[i + 1 - w] - d[i - 1 - w] + d[i + 1 + w] - d[i - 1 + w]),
          gy = d[i + w] - d[i - w] + 0.5 * (d[i + w - 1] - d[i - w - 1] + d[i + w + 1] - d[i - w + 1]),
          m = Math.hypot(gx, gy);
        if (m < 50 || Math.abs(gy) > 0.35 * Math.abs(gx) || skip(x, y)) continue;
        E.push([(x - cx) / f, (y - cy) / f, Math.atan2(gx < 0 ? gy : -gy, Math.abs(gx)), Math.min(m, 160)]);
      }
    const K = Math.max(1, Math.ceil(E.length / 6000)),
      S = E.filter((_, i) => i % K === 0);
    let best = [-1, 0, 0];
    const score = (t, r) => {
      const v = M.col(camera(t, r), 1);
      let s = 0; // v: direction of gravity seen by the camera
      for (const [x, y, a, m] of S) {
        const e = Math.atan2(v[0] - x * v[2], v[1] - y * v[2]),
          q = (e - a) / 0.012;
        if (q < 3 && q > -3) s += m * Math.exp(-0.5 * q * q);
      }
      return s * (1 - 0.9 * Math.abs(t) ** 2 - 1.5 * Math.abs(r) ** 2);
    };
    const deg = Math.PI / 180;
    for (let t = -24; t <= 24; t += 1)
      for (let r = -8; r <= 8; r += 0.5) {
        const s = score(t * deg, r * deg);
        if (s > best[0]) best = [s, t, r];
      }
    const [, t0, r0] = best;
    for (let t = t0 - 1; t <= t0 + 1; t += 0.2)
      for (let r = r0 - 0.5; r <= r0 + 0.5; r += 0.1) {
        const s = score(t * deg, r * deg);
        if (s > best[0]) best = [s, t, r];
      }
    let all = 0;
    for (const e of S) all += e[3];
    return { tilt: best[1] * deg, roll: best[2] * deg, support: best[0] / (all || 1), edges: S.length };
  }
  /* swing angle of the bag in one image: the direction in which both side edges are strongest. b: hook,
     top, bottom [px], width ; hide(x,y) = athlete */
  function swing(im, b, hide) {
    const { w, h, d } = im,
      dx = b.bottom[0] - b.hook[0],
      dy = b.bottom[1] - b.hook[1],
      a0 = Math.atan2(dx, dy),
      r0 = Math.hypot(b.top[0] - b.hook[0], b.top[1] - b.hook[1]),
      r1 = Math.hypot(dx, dy);
    let best = [-1, a0];
    const S = [];
    for (let k = -80; k <= 80; k++) {
      const a = a0 + k * 0.0065,
        ax = [Math.sin(a), Math.cos(a)],
        nx = [Math.cos(a), -Math.sin(a)];
      let tot = 0;
      for (const o of [-b.width / 2, b.width / 2]) {
        let s = 0,
          n = 0;
        for (let j = 0; j < 50; j++) {
          const r = r0 + (r1 - r0) * (0.08 + (0.84 * j) / 49),
            x = b.hook[0] + r * ax[0] + o * nx[0],
            y = b.hook[1] + r * ax[1] + o * nx[1],
            xi = Math.round(x),
            yi = Math.round(y);
          if (xi < 2 || yi < 2 || xi > w - 3 || yi > h - 3 || hide(x, y)) continue;
          const i = yi * w + xi;
          s += Math.min(150, Math.abs((d[i + 1] - d[i - 1]) * nx[0] + (d[i + w] - d[i - w]) * nx[1]));
          n++;
        }
        if (n > 7) tot += s / n;
      }
      S.push(tot);
      if (tot > best[0]) best = [tot, a, k + 80];
    }
    const i = best[2];
    if (i > 0 && i < 160) {
      const u = S[i - 1],
        v = S[i],
        q = S[i + 1],
        den = u - 2 * v + q;
      if (Math.abs(den) > 1e-9) best[1] += (0.0065 * 0.5 * (u - q)) / den;
    }
    return best[1];
  }
  /* ---- ball on a sprung pole ----
     The ball turns around its foot in every direction: X = foot + L (p, -sqrt(1-|p|^2), q), p to the
     right, q away from the camera. Lengths in ball radii.
     Its place AND its size on the picture give p and q, so a ball filmed from behind, that mostly comes
     and goes, is followed as well as one filmed from the side */
  const LAMBDA = [13, 1.6]; // pole length / ball radius on the usual stands, and spread
  const place = (c, s, p, q) => {
    const h = Math.sqrt(Math.max(0.05, 1 - p * p - q * q)),
      w = [p * s.L, -h * s.L, q * s.L],
      v = M.app(c.R, w);
    return [s.F[0] + v[0], s.F[1] + v[1], s.F[2] + v[2]];
  };
  const show = (c, X) => [(c.f * X[0]) / X[2] + c.cx, (c.f * X[1]) / X[2] + c.cy, c.f / X[2]];
  /* the stand seen on several looks [{center, radius, lean?, conf?}] -> { F: foot, L }, in radii, camera
     axes. c: { f, cx, cy, R } in pixels of the looks */
  function stand(looks, c0, tiltFree = true) {
    const G = looks.filter(l => l.radius > 0),
      med = a => a.slice().sort((x, y) => x - y)[a.length >> 1],
      r0 = med(G.map(l => l.radius)),
      x0 = med(G.map(l => l.center[0])),
      y0 = med(G.map(l => l.center[1]));
    const build = v => {
        const z = v[1],
          L = v[2],
          F = [((v[0] - c0.cx) / c0.f) * z, ((v[3] - c0.cy) / c0.f) * z, z];
        return { F, L };
      },
      huber = e => (e < 1 ? e * e : 2 * e - 1);
    const fitLook = (c, s, l) => {
      let b = [1e9, 0, 0];
      for (let q = -0.6; q <= 0.601; q += 0.04) {
        let p = 0,
          u;
        for (let k = 0; k < 3; k++) {
          u = show(c, place(c, s, p, q));
          p = Math.max(-0.7, Math.min(0.7, p + (l.center[0] - u[0]) / (u[2] * s.L)));
        }
        u = show(c, place(c, s, p, q));
        const foot = show(c, s.F),
          e =
            huber(Math.abs(u[0] - l.center[0]) / (0.06 * r0)) +
            huber(Math.abs(u[1] - l.center[1]) / (0.1 * r0)) +
            huber(Math.abs(Math.log(u[2] / l.radius)) / 0.06) +
            (p / 0.22) ** 2 +
            (q / 0.25) ** 2 +
            (l.lean !== undefined
              ? 0.5 * huber(Math.abs(Math.atan2(foot[0] - u[0], foot[1] - u[1]) - l.lean) / 0.08)
              : 0);
        if (e < b[0]) b = [e, p, q];
      }
      return b;
    };
    const cost = v => {
      if (v[1] < 3 || v[2] < 5) return 1e9;
      const s = build(v);
      let e = ((v[2] - LAMBDA[0]) / LAMBDA[1]) ** 2;
      for (const l of G) e += (l.conf || 1) * fitLook(c0, s, l)[0];
      return e;
    };
    /* simplex search */
    const z0 = c0.f / r0,
      d = [r0 * 0.6, z0 * 0.06, 1, r0 * 0.8];
    let S = [[x0, z0, LAMBDA[0], y0 + LAMBDA[0] * r0]];
    for (let i = 0; i < 4; i++) {
      const v = S[0].slice();
      v[i] += d[i];
      S.push(v);
    }
    S = S.map(v => [cost(v), v]);
    for (let k = 0; k < 140; k++) {
      S.sort((a, b) => a[0] - b[0]);
      const w = S[4],
        m = [0, 1, 2, 3].map(i => (S[0][1][i] + S[1][1][i] + S[2][1][i] + S[3][1][i]) / 4),
        go = t => {
          const v = m.map((x, i) => x + t * (w[1][i] - x));
          return [cost(v), v];
        },
        r = go(-1);
      if (r[0] < S[0][0]) {
        const e = go(-2);
        S[4] = e[0] < r[0] ? e : r;
      } else if (r[0] < S[3][0]) S[4] = r;
      else {
        const q = go(0.5);
        if (q[0] < w[0]) S[4] = q;
        else S = S.map((x, i) => (i ? (v => [cost(v), v])(x[1].map((y, j) => (y + S[0][1][j]) / 2)) : x));
      }
    }
    S.sort((a, b) => a[0] - b[0]);
    const s = build(S[0][1]);
    s.cost = S[0][0] / G.length;
    return s;
  }
  /* first: clear picture of the ball at center, radius. looks: [{t, center, radius, lean, conf}]. cam: {
     f, cx, cy, R }; all in pixels of the grey pictures.
     step(im, move) once per image (move: point of the first image -> point of this one); end() -> { X[T]
     (radii, camera axes), px[T], size[T], seen[T], p, q, F, L } */
  function Ball(first, b) {
    const half = im => {
      const w = im.w >> 1,
        h = im.h >> 1,
        o = new Float32Array(w * h),
        d = im.d,
        W = im.w;
      for (let y = 0; y < h; y++)
        for (let x = 0; x < w; x++) {
          const i = 2 * y * W + 2 * x;
          o[y * w + x] = (d[i] + d[i + 1] + d[i + W] + d[i + W + 1]) / 4;
        }
      return { w, h, d: o };
    };
    const c = b.center.map(v => v / 2),
      r = b.radius / 2,
      I0 = half(first),
      cam = b.cam,
      looks =
        b.looks && b.looks.length
          ? b.looks
          : [
              {
                t: 0,
                center: b.center,
                radius: b.radius,
                lean: b.pole ? Math.atan2(b.pole[0] - b.center[0], b.pole[1] - b.center[1]) : 0,
              },
            ],
      s = stand(looks, cam);
    const px = (I, x, y) => {
      const a = Math.floor(x),
        e = Math.floor(y);
      if (a < 0 || e < 0 || a >= I.w - 1 || e >= I.h - 1) return -1;
      const u = x - a,
        v = y - e,
        i = e * I.w + a;
      return (
        (I.d[i] * (1 - u) + I.d[i + 1] * u) * (1 - v) + (I.d[i + I.w] * (1 - u) + I.d[i + I.w + 1] * u) * v
      );
    };
    const D = [],
      g_ = 1 / 6.2;
    for (let y = -0.86; y <= 0.861; y += g_)
      for (let x = -0.86; x <= 0.861; x += g_) if (x * x + y * y < 0.74) D.push([x, y]);
    const ring = [];
    for (let a = -200; a <= 20; a += 20)
      ring.push([1.28 * Math.cos((a * Math.PI) / 180), 1.28 * Math.sin((a * Math.PI) / 180)]);
    /* the ball as it is, and smeared sideways by its speed */
    const tpl = [0, 0.12, 0.25].map(k =>
        D.map(([x, y]) => {
          let t = 0,
            n = 0;
          for (let i = -2; i <= 2; i++) {
            const v = px(I0, c[0] + (x + i * k) * r, c[1] + y * r);
            if (v >= 0) {
              t += v;
              n++;
            }
          }
          return n ? t / n : 0;
        }),
      ),
      dark = tpl[0].reduce((a, v) => a + v, 0) / D.length;
    const SP = (1.25 * s.F[2]) / ((cam.f / 2) * s.L),
      nP = 2 * Math.ceil(0.52 / SP) + 1,
      SQ = 0.032,
      nQ = 31,
      P = i => (i - (nP - 1) / 2) * SP,
      Q = j => (j - 14) * SQ,
      n = nP * nQ,
      spots = [];
    for (let j = 0; j < nQ; j++)
      for (let i = 0; i < nP; i++)
        spots.push(P(i) ** 2 + Q(j) ** 2 > 0.42 ? null : show(cam, place(cam, s, P(i), Q(j))));
    const costs = [],
      CAP = 45;
    const step = (im, move) => {
      const I = half(im),
        o = new Uint8Array(n).fill(4 * CAP),
        t_ = costs.length,
        look = looks.find(q => q.t === t_ && (q.conf === undefined || q.conf > 0.4)),
        v = new Float32Array(D.length);
      for (let k = 0; k < n; k++) {
        const u = spots[k];
        if (!u) continue;
        const e = look
          ? Math.min(1.5, Math.hypot(u[0] - look.center[0], u[1] - look.center[1]) / u[2]) * 30 +
            Math.min(12, 60 * Math.abs(Math.log(u[2] / look.radius)))
          : 0;
        if (e > 40) continue;
        const m = move([u[0], u[1]]),
          X = m[0] / 2,
          Y = m[1] / 2,
          R_ = u[2] / 2;
        let c_ = 0;
        for (let a = 0; a < D.length; a++) {
          v[a] = px(I, X + D[a][0] * R_, Y + D[a][1] * R_);
          if (v[a] >= 0) c_++;
        }
        if (c_ < 0.35 * D.length) continue;
        let best = 60;
        for (const t of tpl) {
          let z = 0;
          for (let a = 0; a < D.length; a++) if (v[a] >= 0) z += Math.min(80, Math.abs(v[a] - t[a]));
          best = Math.min(best, z / c_ + 12 * (1 - c_ / D.length));
        }
        /* the ball is smaller than what is dark around: too small a size would fit too */
        let inside = 0;
        for (const [x, y] of ring) {
          const z = px(I, X + x * R_, Y + y * R_);
          if (z >= 0 && Math.abs(z - dark) < 22) inside++;
        }
        best += (14 * inside) / ring.length + e;
        o[k] = Math.min(4 * CAP, Math.round(4 * best));
      }
      costs.push(o);
    };
    const at = (o, k) => {
      const i = k % nP,
        j = (k - i) / nP,
        sub = (a, m, z) => {
          if (a > 4 * CAP - 1 || z > 4 * CAP - 1) return 0;
          const q = a - 2 * m + z;
          return q > 0 ? Math.max(-0.5, Math.min(0.5, (a - z) / 2 / q)) : 0;
        },
        di = i > 0 && i < nP - 1 ? sub(o[k - 1], o[k], o[k + 1]) : 0,
        dj = j > 0 && j < nQ - 1 ? sub(o[k - nP], o[k], o[k + nP]) : 0;
      return [P(i + di), Q(j + dj)];
    };
    /* where the ball seems to be on the last image, before the global fit */
    const now = () => {
      const o = costs[costs.length - 1];
      let k = 0;
      for (let i = 1; i < n; i++) if (o[i] < o[k]) k = i;
      const u = show(cam, place(cam, s, ...at(o, k)));
      return { center: [u[0], u[1]], radius: u[2] };
    };
    /* the few best places of the ball on one image: hollows of the map of costs */
    const spotsOf = o => {
      const L = [];
      for (let j = 0; j < nQ; j++)
        for (let i = 0; i < nP; i++) {
          const k = j * nP + i,
            c_ = o[k];
          if (c_ > 4 * 38) continue;
          let low = true;
          for (let b_ = Math.max(0, j - 2); low && b_ <= Math.min(nQ - 1, j + 2); b_++)
            for (let a = Math.max(0, i - 2); a <= Math.min(nP - 1, i + 2); a++) {
              const q = b_ * nP + a;
              if (o[q] < c_ || (o[q] === c_ && q < k)) {
                low = false;
                break;
              }
            }
          if (low) L.push([c_ / 4, k]);
        }
      L.sort((a, b_) => a[0] - b_[0]);
      return L.slice(0, 7).map(([c_, k]) => ({ c: c_, x: at(o, k) }));
    };
    /* several stories are followed at once; in each one the ball swings like a pendulum, or receives a
       punch, or is hidden for a moment. A dark thing that stays leaning is not a ball */
    const end = () => {
      const T = costs.length,
        w = 0.036,
        SP_ = 0.012,
        SQ_ = 0.035,
        HIT = 14,
        LOST = 30,
        KEEP = 70,
        S_ = costs.map(spotsOf),
        all = [];
      let B = [];
      for (const c_ of S_[0])
        B.push({ x: c_.x, v: [0, 0], c: c_.c, up: null, seen: c_.c < 32, raw: c_.x, free: 3 });
      if (!B.length) B.push({ x: [0, 0], v: [0, 0], c: LOST, up: null, seen: false, raw: [0, 0], free: 3 });
      all.push(B);
      for (let t = 1; t < T; t++) {
        const N = [];
        for (const h of B) {
          const v = [0, 1].map(i => h.v[i] * 0.985 - w * h.x[i]),
            p = [0, 1].map(i => h.x[i] + v[i]);
          if (Math.hypot(...p) < 0.75)
            N.push({ x: p, v, c: h.c + LOST, up: h, seen: false, raw: p, free: 0 });
          for (const c_ of S_[t]) {
            const e = [c_.x[0] - p[0], c_.x[1] - p[1]],
              d = (e[0] / SP_) ** 2 + (e[1] / SQ_) ** 2,
              far = Math.hypot(c_.x[0] - h.x[0], (c_.x[1] - h.x[1]) * 0.6);
            if (far > 0.16) continue;
            if (h.free > 0) {
              N.push({
                x: c_.x,
                v: [c_.x[0] - h.x[0], c_.x[1] - h.x[1]],
                c: h.c + c_.c + Math.min(4, d * 0.1),
                up: h,
                seen: c_.c < 32,
                raw: c_.x,
                free: h.free - 1,
              });
              continue;
            }
            if (d < 9)
              N.push({
                x: [p[0] + 0.6 * e[0], p[1] + 0.45 * e[1]],
                v: [v[0] + 0.35 * e[0], v[1] + 0.18 * e[1]],
                c: h.c + c_.c + 0.8 * d,
                up: h,
                seen: c_.c < 32,
                raw: c_.x,
                free: 0,
              });
            if (d > 4)
              N.push({
                x: c_.x,
                v: [c_.x[0] - h.x[0], c_.x[1] - h.x[1]],
                c: h.c + c_.c + HIT,
                up: h,
                seen: c_.c < 32,
                raw: c_.x,
                free: 1,
              });
          }
        }
        N.sort((a, b_) => a.c - b_.c);
        B = [];
        for (const h of N) {
          if (B.length >= KEEP) break;
          if (
            B.some(
              k =>
                Math.abs(k.x[0] - h.x[0]) < 0.012 &&
                Math.abs(k.x[1] - h.x[1]) < 0.03 &&
                Math.abs(k.v[0] - h.v[0]) < 0.012 &&
                Math.abs(k.v[1] - h.v[1]) < 0.03,
            )
          )
            continue;
          B.push(h);
        }
        all.push(B);
      }
      let h = B[0];
      const path = [];
      while (h) {
        path.push(h);
        h = h.up;
      }
      path.reverse();
      const seen = path.map(q => q.seen),
        Z = [0, 1].map(i => path.map(q => q.raw[i])),
        W_ = [
          path.map((q, t) => (q.seen ? 1 / 0.008 ** 2 : 0)),
          path.map((q, t) => (q.seen ? 1 / 0.03 ** 2 : 0)),
        ];
      const r = g.Swing.swing(Z, W_, { fps: b.fps || 30 }),
        X = r.X[0].map((v, t) => place(cam, s, v, r.X[1][t])),
        U = X.map(x => show(cam, x));
      return {
        X,
        px: U.map(u => [u[0], u[1]]),
        size: U.map(u => u[2]),
        seen,
        p: r.X[0],
        q: r.X[1],
        raw: Z,
        kick: r.kick,
        rest: r.rest,
        period: r.period,
        F: s.F,
        L: s.L,
      };
    };
    return { step, now, end, stand: s };
  }
  g.Scene = { camera, level, swing, Ball, stand };
})(typeof window !== 'undefined' ? window : globalThis);
