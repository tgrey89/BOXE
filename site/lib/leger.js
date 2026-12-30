/* The light network of the live session: a small body network places the points on the picture (BlazePose,
   Google, Apache 2.0), a very small one gives the depth.
   The second one was taught on a simulated boxer (outils/leger/): straight, hook, uppercut, well and badly
   done, every angle and distance.
   Light.Lift(w) -> (t, P, W, H, f, R) -> 3D points or null while there is not enough past.
   Light.Tracker(net, lift, W, H, f, clock, level) -> crop -> { P, J, U, u, cut } as Track.Tracker, and
   wait: the depth is not ready, lag: s, J is that much older than P. */
(function (g) {
  const M = g.M3,
    IN = [16, 17, 18, 19, 20, 21, 1, 2, 4, 5, 7, 8, 24, 25, 26],
    OUT = [16, 17, 18, 19, 20, 21, 1, 2, 4, 5, 7, 8, 24],
    N = 2 * IN.length + 2,
    clamp = (x, a, b) => Math.max(a, Math.min(b, x)),
    /* the depth network rounds the punches off: what a sure punch must reach, set on the video and on
       boxers it never saw */
    SOFT = 0.85;
  /* points of the picture, straightened by the tilt of the phone (R: Scene.camera), without the place nor
     the size of the boxer: middle of the shoulders, length of the trunk; then where the trunk is and how
     far */
  function feat(Q, W, H, f, R) {
    const P = [];
    for (const j of IN) {
      const g = M.tapp(R, [(Q[j][0] - W / 2) / f, (Q[j][1] - H / 2) / f, 1]);
      P[j] = [g[0] / g[2], g[1] / g[2]];
    }
    const m = (a, b, i) => (P[a][i] + P[b][i]) / 2,
      c = [m(16, 17, 0), m(16, 17, 1)],
      K = Math.max(1e-4, Math.hypot(c[0] - m(1, 2, 0), c[1] - m(1, 2, 1))),
      x = [];
    for (const j of IN) x.push((P[j][0] - c[0]) / K, (P[j][1] - c[1]) / K);
    x.push(c[1], K);
    return x;
  }
  /* w: { A, B: pictures before and after at 30 a second, mu, sd, L: [[inputs, outputs, weights, offsets]]
     } */
  function Lift(w) {
    const n_ = w.A + w.B + 1,
      STEP = 1 / 30;
    let Q = [];
    const run = x => {
      let a = x.map((v, i) => (clamp(v, -4, 4) - w.mu[i]) / w.sd[i]);
      w.L.forEach(([ni, no, k, b], n) => {
        const o = Array.from(b);
        for (let i = 0; i < ni; i++) {
          const v = a[i];
          if (v) for (let j = 0, r = i * no; j < no; j++) o[j] += v * k[r + j];
        }
        a = n < w.L.length - 1 ? o.map(v => (v > 0 ? v : 0)) : o;
      });
      return a;
    };
    const lift = (t, P, W, H, f, R = [1, 0, 0, 0, 1, 0, 0, 0, 1]) => {
      if (Q.length && (t - Q[Q.length - 1][0] > 0.4 || t <= Q[Q.length - 1][0])) Q = [];
      Q.push([t, feat(P, W, H, f, R)]);
      while (Q.length > 2 && Q[1][0] < t - n_ * STEP) Q.shift();
      if (t - Q[0][0] < (n_ - 1) * STEP) return null;
      const x = [];
      let k = 0;
      for (let i = 0; i < n_; i++) {
        const a = t - (n_ - 1 - i) * STEP;
        while (k < Q.length - 2 && Q[k + 1][0] < a) k++;
        const p = Q[k],
          q = Q[Math.min(Q.length - 1, k + 1)],
          u = q[0] > p[0] ? clamp((a - p[0]) / (q[0] - p[0]), 0, 1) : 0;
        for (let c = 0; c < N; c++) x.push(p[1][c] + (q[1][c] - p[1][c]) * u);
      }
      const y = run(x),
        J = Array.from({ length: 33 }, () => [0, 0, 0]);
      OUT.forEach((j, i) => {
        J[j] = M.app(R, [y[3 * i], y[3 * i + 1], y[3 * i + 2]]);
      });
      return fill(J);
    };
    lift.lag = w.B * STEP;
    return lift;
  }
  /* the points nobody taught: in line with the others */
  function fill(J) {
    const mid = (a, b, u = 0.5) => M.lerp(J[a], J[b], u);
    J[0] = mid(1, 2);
    J[12] = mid(16, 17);
    for (const [k, u] of [
      [3, 0.25],
      [6, 0.5],
      [9, 0.75],
    ])
      J[k] = mid(0, 12, u);
    J[13] = mid(12, 16);
    J[14] = mid(12, 17);
    J[15] = J[25] = J[26] = J[24];
    for (const s of [0, 1]) {
      J[22 + s] = M.add(J[20 + s], M.mul(M.sub(J[20 + s], J[18 + s]), 0.3));
      for (const k of [10 + s, 27 + 3 * s, 28 + 3 * s, 29 + 3 * s]) J[k] = J[7 + s];
    }
    return J;
  }
  /* number of our point -> number in the network */
  const MAP = {
      24: 0,
      25: 7,
      26: 8,
      16: 11,
      17: 12,
      18: 13,
      19: 14,
      20: 15,
      21: 16,
      22: 19,
      23: 20,
      1: 23,
      2: 24,
      4: 25,
      5: 26,
      7: 27,
      8: 28,
      29: 29,
      32: 30,
      27: 31,
      30: 32,
      28: 31,
      31: 32,
      10: 31,
      11: 32,
    },
    sure = v => 1 / (1 + Math.exp(-v));
  /* q: 39 points x (x, y, z, seen, there) in the crop of 256; three: 39 x (x, y, z) m, only used while the
     depth network waits */
  function read(q, three, [cx, cy, S], W, H) {
    const k = 256 / S,
      P = [],
      U = [],
      J = [],
      px = j => [(q[5 * j] - 128) / k + cx, (q[5 * j + 1] - 128) / k + cy];
    for (const n in MAP) {
      const j = MAP[n],
        v = Math.min(sure(q[5 * j + 3]), sure(q[5 * j + 4]));
      P[n] = px(j);
      U[n] = 0.01 + 0.035 * (1 - v);
      J[n] = [three[3 * j], three[3 * j + 1], three[3 * j + 2]];
    }
    /* this network puts hips too high and too far apart, ankles and shoulders a little high (measured
       against the large network on real people, parts of the trunk) */
    const half = (a, b) => [0, 1].map(i => (P[a][i] + P[b][i]) / 2),
      s = half(16, 17),
      c = half(1, 2),
      t = [c[0] - s[0], c[1] - s[1]],
      go = (n, d, w) => {
        P[n] = [P[n][0] + d[0] * w, P[n][1] + d[1] * w];
      };
    for (const n of [1, 2]) {
      P[n] = [0, 1].map(i => c[i] + 0.6 * (P[n][i] - c[i]) + 0.09 * t[i]);
    }
    for (const n of [16, 17]) go(n, t, 0.04);
    for (const n of [7, 8]) {
      const d = [P[n][0] - P[n - 3][0], P[n][1] - P[n - 3][1]],
        l = Math.hypot(...d) || 1;
      go(n, d, (0.06 * Math.hypot(...t)) / l);
    }
    const mid = (n, a, b, u = 0.5) => {
      P[n] = [0, 1].map(i => P[a][i] + (P[b][i] - P[a][i]) * u);
      U[n] = Math.max(U[a], U[b]);
      J[n] = M.lerp(J[a], J[b], u);
    };
    mid(0, 1, 2);
    mid(12, 16, 17);
    mid(15, 25, 26);
    mid(3, 0, 12, 0.25);
    mid(6, 0, 12, 0.5);
    mid(9, 0, 12, 0.75);
    mid(13, 12, 16);
    mid(14, 12, 17);
    const h = px(33),
      e = px(34);
    return { P, J, U, next: [h[0], h[1], 2.5 * Math.hypot(e[0] - h[0], e[1] - h[1])] };
  }
  /* one reading a picture, never more: when nobody is there, the places to look at are tried one after the
     other */
  /* A fist hidden by the other one jumps anywhere on the picture, and the network doubts. Such a jump is
     not believed: the arm stays where it was surely seen, against its shoulder, for HOLD s at most.
     Steady() -> (t, P, U) -> P. First fight filmed, 29/12/2026: doubt .012 when seen, .03 to .04 in the
     jumps */
  const DOUBT = 1.9,
    FAR = 0.12,
    HOLD = 0.5;
  function Steady() {
    const A = [0, 1].map(() => ({ u: [], ok: null, at: -9 }));
    return (t, P, U) => {
      const m = (a, b) => [(P[a][0] + P[b][0]) / 2, (P[a][1] + P[b][1]) / 2],
        s = m(16, 17),
        h = m(1, 2),
        K = Math.max(1, Math.hypot(s[0] - h[0], s[1] - h[1])),
        Q = P.slice();
      A.forEach((a, j) => {
        const S = P[16 + j],
          w = P[20 + j],
          e = P[18 + j],
          u = U[20 + j];
        a.u.push(u);
        if (a.u.length > 60) a.u.shift();
        const low = a.u.slice().sort((x, y) => x - y)[a.u.length >> 2],
          off = [w[0] - S[0], w[1] - S[1]];
        if (
          a.ok &&
          a.u.length > 8 &&
          u > DOUBT * low &&
          t - a.at < HOLD &&
          Math.hypot(off[0] - a.ok.w[0] * K, off[1] - a.ok.w[1] * K) > FAR * K
        ) {
          Q[20 + j] = [S[0] + a.ok.w[0] * K, S[1] + a.ok.w[1] * K];
          Q[18 + j] = [S[0] + a.ok.e[0] * K, S[1] + a.ok.e[1] * K];
        } else if (u <= DOUBT * low || t - a.at >= HOLD) {
          a.ok = { w: off.map(v => v / K), e: [(e[0] - S[0]) / K, (e[1] - S[1]) / K] };
          a.at = t;
        }
      });
      return Q;
    };
  }
  function Tracker(
    net,
    lift,
    W,
    H,
    f,
    clock = () => performance.now() / 1000,
    level = () => undefined,
    steady = null,
  ) {
    const L = Math.max(W, H),
      S = Math.min(W, H),
      Z = [
        [W / 2, H / 2, L],
        ...[0, 0.5, 1].map(u => (H > W ? [W / 2, S / 2 + (H - S) * u, S] : [S / 2 + (W - S) * u, H / 2, S])),
      ];
    let box = null,
      z = 0,
      fresh = 0;
    return async crop => {
      const t = clock(),
        b = box || Z[z++ % Z.length],
        o = await net(crop(...b));
      if (o.there < 0.5) {
        box = null;
        fresh = 0;
        return null;
      }
      const r = read(o.points, o.three, b, W, H);
      box = r.next[2] > 0.08 * L && r.next[2] < 3 * L ? r.next : null;
      if (!box) {
        fresh = 0;
        return null;
      }
      /* the first readings only centre the crop */
      if (++fresh < 3) return null;
      if (steady) r.P = steady(t, r.P, r.U);
      const J = lift(t, r.P, W, H, f, level());
      return { P: r.P, J: J || r.J, U: r.U, u: 0.01, cut: false, wait: !J, lag: lift.lag, soft: SOFT };
    };
  }
  /* weights: numbers of 16 bits; head: sizes */
  function unpack(buf) {
    const d = new DataView(buf),
      n = d.getUint32(0, true),
      head = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, n)));
    let p = 4 + n;
    const half = c => {
      const o = new Float32Array(c);
      for (let i = 0; i < c; i++, p += 2) {
        const h = d.getUint16(p, true),
          s = h >> 15 ? -1 : 1,
          e = (h >> 10) & 31,
          m = h & 1023;
        o[i] = s * (e ? 2 ** (e - 15) * (1 + m / 1024) : m * 2 ** -24);
      }
      return o;
    };
    return {
      A: head.A,
      B: head.B,
      mu: head.mu,
      sd: head.sd,
      L: head.L.map(([a, b]) => [a, b, half(a * b), half(b)]),
    };
  }
  g.Light = { SOFT, Steady, Lift, Tracker, read, feat, unpack, IN, OUT };
})(typeof window !== 'undefined' ? window : globalThis);
