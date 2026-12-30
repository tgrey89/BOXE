/* ---- the foot of a runner on a ground plane ----
   gait(Q, L, fps, foot) -> what the two feet do on a flat ground, height 0.
   Q[t][joint]: joints in the axes of the runner, metres, x right, y down, z forward, origin between the
   hips; L[s]: supports {on, off} in images; foot: geometry of footOf().
   seen(t, s): is this foot in the picture? A support with the foot out of it is drawn but gives neither
   strike nor speed (strike 'inconnu').
   Heights h are positive upwards. Out: hip[t] height of the hips; v[t] speed m/s; dist[t] way of the
   ground; feet[s][t] {x, up, z: ankle, pitch (toes up > 0, rad), yaw, on: null | 'talon' | 'plat' |
   'avant'};
   steps [{s, on, off, angle, strike, speed, flight, jump}].
   Strike: angle between sole and ground at touch-down, limits of Altman and Davis (2012): heel above 8
   degrees, forefoot below -1.6, midfoot between. */
(function (g) {
  const M = g.M3,
    { median } = M,
    DEG = 180 / Math.PI,
    G = 9.81,
    clamp = (x, a, b) => Math.max(a, Math.min(b, x)),
    ease = u => {
      const k = clamp(u, 0, 1);
      return k * k * (3 - 2 * k);
    };
  const ANK = [7, 8],
    TOE = [27, 30],
    HEEL = [29, 32],
    HEEL_STRIKE = 8,
    FORE_STRIKE = -1.6;
  /* lowest points of the foot of the figure, from the ankle: [forward, up] at the heel and under the ball.
     sole: thickness of the shoe, m; it comes under the foot, the height of the runner stays the one
     without shoes */
  const SOLE = 0.03;
  function footOf(asset, k, sole = SOLE) {
    const a = asset.joint[asset.bones.indexOf('foot.L')],
      v = asset.mesh.feet[0].v;
    let back = 1e9,
      tip = -1e9,
      low = 1e9;
    for (let i = 0; i < v.length; i += 3) {
      back = Math.min(back, -v[i + 1]);
      tip = Math.max(tip, -v[i + 1]);
      low = Math.min(low, v[i + 2]);
    }
    const L = tip - back;
    return {
      heel: [(back + 0.04 * L + a[1]) * k, (low - a[2]) * k - sole],
      ball: [(back + 0.76 * L + a[1]) * k, (low - a[2]) * k - sole],
      len: L * k,
    };
  }
  const turn = ([a, b], p) => [a * Math.cos(p) - b * Math.sin(p), a * Math.sin(p) + b * Math.cos(p)];
  /* ankle above the ground and point that touches, for a foot at pitch p resting on the ground */
  const rest = (F, p) => {
    const h = turn(F.heel, p),
      b = turn(F.ball, p);
    return h[1] < b[1] ? { up: -h[1], fwd: h[0], end: 'heel' } : { up: -b[1], fwd: b[0], end: 'ball' };
  };
  function gait(Q, L, fps, F, seen = () => true) {
    const T = Q.length,
      s30 = fps / 30,
      one = Q.map(() => 1),
      at = (X, u) => {
        const n = clamp(Math.floor(u), 0, T - 2),
          w = clamp(u - n, 0, 1);
        return X[n] * (1 - w) + X[n + 1] * w;
      },
      sm = (X, q) =>
        M.smooth(
          X.map(v => [v]),
          one,
          q * s30,
        ).map(v => v[0]);
    const A = [0, 1].map(s => {
      const c = k =>
          sm(
            Q.map(q => q[ANK[s]][k]),
            0.6,
          ),
        dy = Q.map(q => q[HEEL[s]][1] - q[TOE[s]][1]),
        dh = Q.map(
          q =>
            Math.hypot(q[TOE[s]][0] - q[HEEL[s]][0], q[TOE[s]][2] - q[HEEL[s]][2]) *
            Math.sign(q[TOE[s]][2] - q[HEEL[s]][2] || 1),
        ),
        raw = sm(
          dy.map((y, t) => Math.atan2(y, Math.abs(dh[t]))),
          0.6,
        ),
        yaw = sm(
          Q.map(q => Math.atan2(q[TOE[s]][0] - q[HEEL[s]][0], Math.abs(q[TOE[s]][2] - q[HEEL[s]][2]) + 0.05)),
          4,
        ).map(v => clamp(v, -0.45, 0.45));
      /* flat: what the two points show in the middle of the support, when the whole sole is on the ground */
      const f = [];
      for (const p of L[s])
        for (let k = 0.28; k <= 0.5; k += 0.04) f.push(at(raw, p.on + k * (p.off - p.on)));
      const flat = f.length ? median(f) : 0;
      return {
        x: c(0),
        y: c(1),
        z: c(2),
        tz: sm(
          Q.map(q => q[TOE[s]][2]),
          0.6,
        ),
        pitch: raw.map(v => v - flat),
        yaw,
      };
    });
    const steps = [0, 1].flatMap(s => L[s].map(p => ({ ...p, s }))).sort((a, b) => a.on - b.on);
    /* speed of each step: how fast the planted foot goes backwards under the runner; the toes stay put on
       the ground during the whole support */
    for (const p of steps) {
      const P = A[p.s],
        d = p.off - p.on;
      let n = 0,
        a = 0,
        b = 0,
        c = 0,
        e = 0;
      for (let k = 0.15; k <= 0.92; k += 0.07) {
        const u = p.on + k * d,
          z = at(P.tz, u);
        n++;
        a += u;
        b += z;
        c += u * u;
        e += u * z;
      }
      p.speed = (-(n * e - a * b) / (n * c - a * a)) * fps;
      p.angle = at(P.pitch, p.on) * DEG;
      let ok = 0,
        all = 0;
      for (let t = Math.max(0, Math.floor(p.on) - 1); t <= Math.min(T - 1, p.off); t++) {
        all++;
        ok += seen(t, p.s) ? 1 : 0;
      }
      p.sure = ok / all > 0.75;
      p.strike = !p.sure
        ? 'inconnu'
        : p.angle > HEEL_STRIKE
          ? 'talon'
          : p.angle < FORE_STRIKE
            ? 'avant'
            : 'plat';
    }
    steps.forEach((p, i) => {
      const q = steps[i + 1];
      p.flight = q && q.on - p.off < 0.4 * fps ? Math.max(0, (q.on - p.off) / fps) : null;
      p.jump = p.flight === null ? null : (100 * G * p.flight ** 2) / 8;
    });
    /* a single step can be misread: median of five neighbours */
    {
      const good = steps.filter(p => p.sure),
        ref = good.length ? good : steps,
        raw = ref.map(p => p.speed);
      steps.forEach(p => {
        const near = ref
          .map((q, i) => [Math.abs(q.on - p.on), raw[i]])
          .sort((a, b) => a[0] - b[0])
          .slice(0, 5)
          .map(q => q[1]);
        p.speed = median(near);
      });
    }
    /* speed at every instant: steps nearby, half a second either side */
    const v = Q.map((_, t) => {
        let a = 0,
          w = 1e-9;
        for (const p of steps) {
          const q = Math.exp(-0.5 * (((p.on + p.off) / 2 - t) / (0.5 * fps)) ** 2) + 1e-6;
          a += q * p.speed;
          w += q;
        }
        return a / w;
      }),
      dist = [0];
    for (let t = 1; t < T; t++) dist.push(dist[t - 1] + (v[t] + v[t - 1]) / 2 / fps);
    const feet = [0, 1].map(() => Array(T).fill(null)),
      hip = Array(T).fill(null);
    /* supports: heel, whole sole, then ball of the foot; the point that touches goes with the ground */
    for (const p of steps) {
      const P = A[p.s],
        d = p.off - p.on,
        a = Math.max(0, Math.ceil(p.on)),
        b = Math.min(T - 1, Math.floor(p.off)),
        I = [];
      for (let t = a; t <= b; t++) {
        const u = (t - p.on) / d,
          k = P.pitch[t],
          q = u < 0.28 ? k * (1 - ease(u / 0.28)) : u < 0.5 ? 0 : Math.min(0, k) * ease((u - 0.5) / 0.2);
        I.push([t, q, rest(F, q)]);
      }
      if (!I.length) continue; /* the foot rolls on the ground: from the heel to the ball without sliding */
      const foot = ([, q, r]) => (r.end === 'heel' ? F.heel[0] - r.fwd : F.ball[0] - r.fwd),
        c = median(I.map(i => P.z[i[0]] - foot(i) + dist[i[0]])),
        x = median(I.map(i => P.x[i[0]]));
      for (const i of I) {
        const [t, q, r] = i,
          u = (t - p.on) / d;
        feet[p.s][t] = {
          x,
          up: r.up,
          z: c + foot(i) - dist[t],
          pitch: q,
          on: q > 0.035 ? 'talon' : q < -0.035 ? 'avant' : 'plat',
          u,
        };
        const h = r.up + P.y[t],
          w = Math.sin(Math.PI * clamp(u, 0.08, 0.92));
        hip[t] = hip[t] ? [hip[t][0] + h * w, hip[t][1] + w] : [h * w, w];
      }
    }
    /* hips: carried during the support, in free fall between two supports */
    const H = hip.map(h => (h ? h[0] / h[1] : null)),
      known = [];
    H.forEach((h, t) => {
      if (h !== null) known.push(t);
    });
    const air = H.map(h => h === null);
    if (known.length) {
      const X = M.smooth(
        H.map(h => [h ?? 0]),
        H.map(h => (h === null ? 1e-9 : 1)),
        0.7 * s30,
      ).map(q => q[0]);
      for (const t of known) H[t] = X[t];
    }
    for (let t = 0; t < T; t++)
      if (H[t] === null) {
        const a = known.filter(k => k < t).pop(),
          c = known.find(k => k > t);
        if (a === undefined || c === undefined) {
          H[t] = known.length ? H[a ?? c] : 0;
          continue;
        }
        const k = (t - a) / (c - a);
        H[t] =
          H[a] * (1 - k) + H[c] * k + (c - a < 0.35 * fps ? ((0.5 * G) / fps / fps) * (t - a) * (c - t) : 0);
      }
    /* in the air the foot follows what was seen, joined to its supports, and stays clear of the ground */
    for (const s of [0, 1]) {
      const P = A[s],
        f = feet[s],
        seen = t => ({ x: P.x[t], up: H[t] - P.y[t], z: P.z[t], pitch: clamp(P.pitch[t], -1.35, 0.6) });
      let last = -1;
      for (let t = 0; t <= T; t++) {
        if (t < T && !f[t]) continue;
        if (t - last > 1) {
          const a = last,
            c = t,
            da = a >= 0 ? diff(f[a], seen(a)) : null,
            dc = c < T ? diff(f[c], seen(c)) : null;
          for (let k = a + 1; k < c; k++) {
            const u = (k - a) / (c - a),
              o = seen(k),
              wa = da ? 1 - ease(u / (dc ? 0.5 : 1)) : 0,
              wc = dc ? ease(da ? (u - 0.5) / 0.5 : u) : 0;
            for (const n of ['x', 'up', 'z', 'pitch']) o[n] += (da ? wa * da[n] : 0) + (dc ? wc * dc[n] : 0);
            const near = Math.min(a >= 0 ? k - a : 1e9, c < T ? c - k : 1e9) / fps,
              r = rest(F, o.pitch);
            o.up = Math.max(o.up, r.up + Math.min(0.045, 0.55 * near));
            f[k] = { ...o, on: null };
          }
        }
        last = t;
      }
      f.forEach((o, t) => {
        o.yaw = P.yaw[t];
      });
    }
    return { hip: H, v, dist, feet, steps, air: air.map((_, t) => !feet[0][t].on && !feet[1][t].on) };
  }
  const diff = (a, b) => ({ x: a.x - b.x, up: a.up - b.up, z: a.z - b.z, pitch: a.pitch - b.pitch });
  g.Foot = { gait, footOf, SOLE };
})(typeof window !== 'undefined' ? window : globalThis);
