/* Punches, contact with the bag, coach. kp[T][24][3]: world, y down. Same rules as punches.py, s7_coach.py
   and coach_rules.json */
(function (g) {
  const M = g.M3,
    { add, sub, mul, dot, cross, len, unit, median, pct, clamp } = M,
    DEG = 180 / Math.PI;
  /* the hand, from the wrist, along the forearm: middle of the fist and its radius, knuckles, spheres that
     stop at the target. A glove is 6 cm longer than a bare fist: with the wrong one the elbow has to fold
     to touch */
  const HANDS = {
    glove: {
      mid: 0.09,
      round: 0.06,
      tip: 0.163,
      fist: [
        [0.045, 0.05],
        [0.1, 0.053],
        [0.14, 0.04],
      ],
    },
    bare: {
      mid: 0.065,
      round: 0.035,
      tip: 0.105,
      fist: [
        [0.03, 0.032],
        [0.06, 0.038],
        [0.08, 0.025],
      ],
    },
  };
  let HAND = HANDS.glove;
  const hands = bare => {
    HAND = bare ? HANDS.bare : HANDS.glove;
  };
  /* end of each fist, hd: directions of the hands */
  const tips = (kp, hd) => kp.map((k, t) => [0, 1].map(j => add(k[9 + j], mul(hd[t][j], HAND.mid))));
  const gloves = kp =>
    kp.map(k => [0, 1].map(j => add(k[9 + j], mul(unit(sub(k[9 + j], k[7 + j])), HAND.mid))));
  /* Savitzky-Golay derivative, cubic, window ~ 1/6 s */
  function velocity(X, fps) {
    const T = X.length,
      m = Math.max(2, Math.round(fps / 6) >> 1),
      S2 = [];
    let s2 = 0,
      s4 = 0,
      s6 = 0;
    for (let i = -m; i <= m; i++) {
      s2 += i * i;
      s4 += i ** 4;
      s6 += i ** 6;
    }
    const den = s2 * s6 - s4 * s4;
    for (let i = -m; i <= m; i++) S2.push(((s6 * i - s4 * i ** 3) / den) * fps);
    const at = t => X[clamp(t, 0, T - 1)];
    const v = X.map((_, t) =>
      [0, 1].map(j => {
        let s = [0, 0, 0];
        for (let i = -m; i <= m; i++) s = add(s, mul(at(t + i)[j], S2[i + m]));
        return s;
      }),
    );
    for (let t = 0; t < m && T > 2 * m; t++) {
      v[t] = v[m];
      v[T - 1 - t] = v[T - 1 - m];
    }
    return v;
  }
  const speeds = (G, fps) => velocity(G, fps).map(a => a.map(len));
  const LIM = { heard: 2.1, speed: 3, strong: 4, rise: 0.2, riseHeard: 0.13, before: 0.2, after: 0.08 };
  const toAxis = (p, bag, k, t) => {
    const h = mul(bag.hook, k),
      q = sub(p, h),
      s = clamp(dot(q, bag.u[t]), bag.s0 * k, bag.s1 * k);
    return [len(sub(q, mul(bag.u[t], s))), sub(add(h, mul(bag.u[t], s)), p)];
  };
  function facing(kp, fps) {
    const f = kp.map(k => {
      const a = add(unit(sub(k[11], k[12])), unit(sub(k[5], k[6])));
      return [a[2], 0, -a[0]];
    });
    let s = 0;
    kp.forEach((k, t) => {
      s += dot(f[t], sub(k[0], mul(add(k[3], k[4]), 0.5)));
    });
    return M.smooth(
      f.map(v => mul(v, s < 0 ? -1 : 1)),
      f.map(() => 1),
      fps * 0.3,
    ).map(unit);
  }
  function detect(kp, fps, bag, k, onsets, U) {
    const T = kp.length,
      G = gloves(kp),
      sp = speeds(G, fps),
      F = bag ? null : facing(kp, fps),
      n_ = s => Math.max(1, Math.round(s * fps)),
      best = {};
    for (const j of [0, 1]) {
      const d = kp.map((q, t) =>
        bag ? toAxis(G[t][j], bag, k, t)[0] : -dot(sub(G[t][j], mul(add(q[11], q[12]), 0.5)), F[t]),
      );
      for (let n = n_(0.06); n < T - n_(0.03); n++) {
        const a = Math.max(0, n - n_(0.13)),
          b = Math.min(T, n + n_(0.13) + 1);
        if (d[n] > Math.min(...d.slice(a, b)) || d[n] === d[n - 1]) continue;
        const rise = Math.max(...d.slice(Math.max(0, n - n_(0.27)), n)) - d[n],
          s = Math.max(...sp.slice(Math.max(0, n - n_(0.17)), n + 1).map(q => q[j]));
        const near = bag ? onsets.filter(t => n / fps - t >= -LIM.after && n / fps - t <= LIM.before) : [];
        if (rise < (near.length ? LIM.riseHeard : LIM.rise) || s < (near.length ? LIM.heard : LIM.speed))
          continue;
        /* the noise that counts is the one of the arrival of the glove, not the chain that rattles
           afterwards */
        let come = n;
        while (come > a && d[come - 1] < d[n] + 0.05) come--;
        const t = near.length
            ? near.reduce((p, q) => (Math.abs(come / fps - q) < Math.abs(come / fps - p) ? q : p))
            : (n - 1) / fps,
          m = Math.min(T - 1, Math.round(t * fps)),
          p = {
            t: Math.round(t * 1000) / 1000,
            frame: m,
            hand: 'LR'[j],
            kind: classify(kp, G, Math.min(n, m + n_(0.07)), j, fps),
            sure: near.length > 0,
            force: s * rise,
            speed: s,
          };
        if (!best[m] || best[m].force < p.force) best[m] = p;
      }
    }
    const L = Object.values(best).sort((a, b) => a.frame - b.frame);
    return L.filter(
      p =>
        !L.some(q => q !== p && Math.abs(q.t - p.t) < (q.hand === p.hand ? 0.22 : 0.09) && q.force > p.force),
    );
  }
  /* punches read on the arm itself, as the network sees it: the wrist goes away from the shoulder, fast,
     then comes back. Lengths in arm lengths, so the size of the athlete does not matter.
     strong: a straight arm; weak: short punches (hook, uppercut), only probable */
  /* speed: arm lengths a second. 4 was the speed of a trained boxer: calm punches, filmed at 8 to 10
     images a second, reach 2.5 */
  const ARM = { rise: 0.33, speed: 2.4, weakRise: 0.18, weakSpeed: 2, hidden: 4.5 };
  /* obs.soft: below 1 when the depth comes from the light network, which rounds the gestures off */
  function armPeaks(obs, fps) {
    const T = obs.J.length,
      soft = obs.soft || 1,
      s = fps / 30,
      n_ = x => Math.max(1, Math.round(x * s)),
      med = obs.med || median(obs.U.flatMap(u => u.slice(1, 9))),
      out = [],
      cut = (x, a, b) => x.slice(Math.max(0, a), Math.max(0, b));
    for (const j of [0, 1]) {
      const a = 16 + j,
        b = 18 + j,
        c = 20 + j,
        Lm = median(obs.J.map(J => len(sub(J[b], J[a])) + len(sub(J[c], J[b])))),
        X = M.smooth(
          obs.J.map(J => mul(sub(J[c], J[a]), 1 / Lm)),
          obs.U.map(u => 1 / (0.5 + u[c] / med)),
          0.6 * s,
        ),
        e = X.map(len),
        v = X.map((_, t) => (len(sub(X[Math.min(T - 1, t + 1)], X[Math.max(0, t - 1)])) * fps) / 2);
      for (let t = 1; t < T - 1; t++) {
        if (e[t] < Math.max(...cut(e, t - n_(4), t + n_(4) + 1))) continue;
        const rise = e[t] - Math.min(...cut(e, t - n_(9), t + 1)),
          sp = Math.max(...cut(v, t - n_(6), t + 1)),
          J = obs.J[t],
          el = 180 - Math.acos(clamp(dot(unit(sub(J[b], J[a])), unit(sub(J[c], J[b]))), -1, 1)) * DEG;
        if (obs.U[t][c] / med > ARM.hidden || rise < ARM.weakRise || sp < ARM.weakSpeed) continue;
        out.push({
          frame: t,
          t: Math.round((t / fps) * 1000) / 1000,
          hand: 'LR'[j],
          el,
          force: rise * sp,
          strong: rise > ARM.rise * soft && sp > ARM.speed * soft,
        });
      }
    }
    const S = out.filter(p => p.strong);
    return out
      .filter(p =>
        p.strong
          ? !S.some(q => q !== p && Math.abs(q.frame - p.frame) < n_(4) && q.force > p.force)
          : !out.some(
              q =>
                q !== p &&
                Math.abs(q.frame - p.frame) < n_(q.hand === p.hand ? 9 : 5) &&
                (q.strong || q.force > p.force),
            ),
      )
      .sort((a, b) => a.frame - b.frame);
  }
  /* arm, sound and way of the glove put together. With a bag, a punch is heard, or its glove really comes
     to the bag: that keeps the punches when the sound is missing, and those of a hand hidden by the body */
  const NEAR = { touch: 0.12, off: 0.35, weak: 0.95, hidden: 1.4 };
  function find(kp, fps, bag, k, onsets, vis, obs) {
    const T = kp.length,
      G = gloves(kp),
      gap = p => {
        let m = 1e9;
        for (let t = Math.max(0, p.frame - 2); t <= Math.min(T - 1, p.frame + 2); t++)
          m = Math.min(m, toAxis(G[t]['LR'.indexOf(p.hand)], bag, k, t)[0] - bag.r * k);
        return m;
      },
      mute = !onsets.length,
      A = armPeaks(obs, fps)
        .map(p => {
          const o = bag ? onsets.reduce((b, q) => (Math.abs(q - p.t) < Math.abs(b - p.t) ? q : b), 1e9) : 1e9,
            heard = Math.abs(o - p.t) < 0.12,
            t = heard ? o : p.t,
            frame = Math.min(T - 1, Math.round(t * fps)),
            c = classify(kp, G, p.frame, 'LR'.indexOf(p.hand), fps);
          return {
            t: Math.round(t * 1000) / 1000,
            frame,
            hand: p.hand,
            kind: p.el > 125 ? 'direct' : c === 'direct' ? 'crochet' : c,
            sure: bag ? heard : p.strong,
            force: p.force,
            strong: p.strong,
          };
        })
        .filter(
          p =>
            !bag ||
            p.sure ||
            (p.strong ? gap(p) < NEAR.off : mute && p.force > NEAR.weak && gap(p) < NEAR.touch),
        ),
      far = (p, q) => Math.abs(p.t - q.t) >= (p.hand === q.hand ? 0.22 : 0.09);
    const B = bag
      ? detect(kp, fps, bag, k, onsets, vis).filter(
          p =>
            (p.sure ||
              (p.force > NEAR.hidden && gap(p) < NEAR.touch) ||
              (vis[p.frame]['LR'.indexOf(p.hand)] > 0.5 &&
                gap(p) < NEAR.off &&
                (mute || p.speed > LIM.strong))) &&
            A.every(q => far(p, q)),
        )
      : [];
    return [
      ...A.filter(
        (p, i) =>
          !A.some((q, n) => n !== i && !far(p, q) && (q.force > p.force || (q.force === p.force && n < i))),
      ),
      ...B,
    ].sort((a, b) => a.t - b.t);
  }
  /* ball on a sprung pole: left alone it swings like a pendulum, so any sudden push away from the athlete
     is a punch that landed.
     ang[T]: lean of the pole, side: +1 when the athlete stands on the left of the picture. The hand is the
     one that is nearest to the ball on the picture */
  // fist-ball distance in radii, arm in arm lengths, place of the ball (deg), kick, way made after it (rad)
  const HIT = { near: 1.9, out: 0.55, back: -5, heard: 0.8 / DEG, leave: 0.01 };
  // change of speed per image at 30 images/s; (2 pi / 32 images)^2, period of the stand
  const PUSH = (1.4 * Math.PI) / 180;
  function ballHits(kp, fps, ball, obs, onsets) {
    const s = fps / 30,
      x = ball.p.map((p, t) => p * ball.dir[0] + ball.q[t] * ball.dir[1]),
      T = x.length,
      G = gloves(kp),
      out = [];
    /* kick given to the ball around each instant (lib/lecture/swing.js), counted along the punch: away from the
       athlete, 60 degrees either side */
    const e0 = Math.atan2(ball.dir[1], ball.dir[0]),
      sum = (X, t) => {
        let v = 0;
        for (let k = Math.max(0, Math.round(t - 2 * s)); k <= Math.min(T - 1, Math.round(t + 2 * s)); k++)
          v += X[k];
        return v;
      },
      J = x.map((_, t) => {
        const a = sum(ball.kick[0], t),
          b = sum(ball.kick[1], t),
          n = Math.hypot(a, b),
          d = Math.abs(M.wrap(Math.atan2(b, a) - e0));
        return s * n * Math.cos(Math.max(0, d - 60 / DEG));
      });
    /* a punch: a fist on the ball on the picture, its arm out, and the ball sent away. With a noise the
       instant is the one of the noise; without, the kick must be strong */
    const med = median(obs.U.flatMap(u => u.slice(1, 9))),
      Lm = [0, 1].map(j =>
        median(obs.J.map(k => len(sub(k[18 + j], k[16 + j])) + len(sub(k[20 + j], k[18 + j])))),
      ),
      around = (t, a, b) => {
        const L = [];
        for (let k = Math.max(0, Math.round(t - a * s)); k <= Math.min(T - 1, Math.round(t + b * s)); k++)
          L.push(k);
        return L;
      };
    const hand = t => {
      const L = around(t, 3, 3),
        d = [0, 1].map(j =>
          Math.min(
            ...L.map(q => {
              const c = ball.px[q],
                a = obs.P[q][18 + j],
                b = obs.P[q][20 + j];
              return (
                Math.hypot(b[0] + 0.35 * (b[0] - a[0]) - c[0], b[1] + 0.35 * (b[1] - a[1]) - c[1]) /
                ball.size[q]
              );
            }),
          ),
        ),
        j = d[0] <= d[1] ? 0 : 1;
      return {
        j,
        d: d[j],
        out: Math.max(...L.map(q => len(sub(obs.J[q][20 + j], obs.J[q][16 + j])))) / Lm[j],
      };
    };
    /* a ball that was struck leaves; one that keeps coming was slipped, or met the guard */
    const leaves = t => {
      const d = Math.round(2 * s);
      return around(t, -1, 3).some(k => k + d < T && x[k + d] - x[k] > HIT.leave);
    };
    const add_ = (t, tt, heard, kick_) => {
      if (t < T - 5 * s && !leaves(t)) return;
      const { j, d, out: far } = hand(t);
      /* pushed and heard at once: the fist may be hidden by the body, its place is then only a guess */
      const lax = heard && kick_ > PUSH ? 1.35 : 1;
      if (d > HIT.near * lax || far < HIT.out / lax || x[t] * DEG < HIT.back) return;
      const el = Math.max(
          ...around(t, 2, 2).map(q => {
            const k = obs.J[q];
            return (
              180 -
              Math.acos(clamp(dot(unit(sub(k[18 + j], k[16 + j])), unit(sub(k[20 + j], k[18 + j]))), -1, 1)) *
                DEG
            );
          }),
        ),
        c = classify(kp, G, t, j, fps),
        blind = Math.min(...around(t, 2, 2).map(q => obs.U[q][20 + j])) / med > 2.4;
      out.push({
        t: Math.round(tt * 1000) / 1000,
        frame: clamp(Math.round(tt * fps), 0, T - 1),
        hand: 'LR'[j],
        kind: el > 125 || blind ? 'direct' : c === 'direct' ? 'crochet' : c,
        sure: heard || kick_ > 2 * PUSH,
        force: kick_,
      });
    };
    for (const o of onsets) {
      const t = Math.round(o * fps);
      if (t < 1 || t > T - 2) continue;
      const k = Math.max(...around(t, 5, 4).map(q => J[q]));
      if (k > HIT.heard) add_(t, o, true, k);
    }
    for (let t = Math.round(2 * s); t < T - Math.round(3 * s); t++) {
      const w = Math.round(5 * s);
      if (
        J[t] < PUSH ||
        J.slice(Math.max(0, t - w), t + w + 1).some((q, i) => {
          const k = Math.max(0, t - w) + i;
          return q > J[t] || (q === J[t] && k < t);
        }) ||
        onsets.some(o => Math.abs(o - t / fps) < 0.3)
      )
        continue;
      /* the instant is the middle of the push */
      let w0 = 0,
        w1 = 0;
      for (const c of around(t, 4, 4)) {
        const m = Math.hypot(ball.kick[0][c], ball.kick[1][c]);
        w0 += m;
        w1 += m * c;
      }
      const mid = w0 ? w1 / w0 : t;
      add_(Math.round(mid), mid / fps, false, J[t]);
    }
    out.sort((a, b) => a.t - b.t);
    const last = {};
    return out.filter(p => {
      const l = last[p.hand];
      if (l !== undefined && p.t - l < 0.29) return false;
      last[p.hand] = p.t;
      return true;
    });
  }
  function classify(kp, G, n, j, fps) {
    const a = Math.max(0, n - Math.round(0.15 * fps)),
      d = sub(G[n][j], G[a][j]),
      L = len(d) || 1e-9,
      e = kp[n][7 + j],
      u = sub(kp[n][5 + j], e),
      v = sub(kp[n][9 + j], e),
      el = Math.acos(clamp(dot(unit(u), unit(v)), -1, 1)) * DEG,
      along = dot(d, unit(v)) / L,
      up = -d[1] / L;
    if (up > 0.8 && -d[1] > 0.15 && el < 115 && G[a][j][1] > kp[a][5 + j][1] + 0.15) return 'uppercut';
    return el < 125 && along < 0.8 ? 'crochet' : 'direct';
  }
  /* distance of the bag: the one for which the punches touch it */
  const PRESS = 3;
  function bagScale(kp, bag, punches) {
    if (!punches.length) return 1;
    const G = gloves(kp),
      T = kp.length;
    let best = [1e9, 1];
    for (let k = 0.7; k <= 1.45; k += 0.005) {
      let s = 0.6 * Math.abs(Math.log(k));
      for (const p of punches) {
        let m = 1e9;
        for (let t = Math.max(0, p.frame - 2); t <= Math.min(T - 1, p.frame + 2); t++) {
          const e = toAxis(G[t]['LR'.indexOf(p.hand)], bag, k, t)[0] - bag.r * k - HAND.round;
          m = Math.min(m, e < 0 ? -PRESS * e : e);
        }
        s += Math.min(m, 0.25); /* a bag too close would fold the arm: worse than one a little too far */
      }
      if (s < best[0]) best = [s, k];
    }
    return best[1];
  }
  /* ---- contact: the knuckles meet the surface squarely ----
     surface at instant t: axis point c(height), radius r; the outward normal n is horizontal on a hanging
     bag, any direction on a ball.
     The picture is sharp across the line of sight and blind along it: a correction in depth costs little,
     a visible one costs a lot */
  const FORWARD = 0.07,
    SINK = 0.01, // how far a shoulder goes with the punch, m
    BEND = 22 / DEG;
  const surface = (bag, k, t) => {
    const h = mul(bag.hook, k),
      u = unit(bag.u[t]);
    return {
      round: !!bag.at,
      u,
      r: bag.r * k,
      near: p => (bag.at ? bag.at[t] : add(h, mul(u, clamp(dot(sub(p, h), u), bag.s0 * k, bag.s1 * k)))),
    };
  };
  const toward = (f, g, m) => {
    const c = clamp(dot(f, g), -1, 1),
      a = Math.acos(c);
    if (a < 1e-4) return f;
    const q = unit(sub(g, mul(f, c))),
      b = Math.min(a, m);
    return add(mul(f, Math.cos(b)), mul(q, Math.sin(b)));
  };
  /* best arm for one punch: {cost, w, side, n, p, off} */
  function strike(A, X, kind, fine) {
    const { a, e, w, l1, l2 } = A,
      ray = unit(w),
      c0 = X.near(add(w, mul(unit(sub(w, e)), 0.12))),
      far = (p, q, s, z) => {
        const v = sub(p, q),
          d = dot(v, ray);
        return Math.max(0, dot(v, v) - d * d) / (s * s) + (d * d) / (z * z);
      };
    const base = unit(sub(sub(a, c0), mul(X.u, dot(sub(a, c0), X.u)))),
      side = cross(X.u, base),
      tol = kind === 'uppercut' ? 40 : 14,
      H = X.round ? [-20, 0, 20] : [-0.07, 0, 0.07],
      full = l1 + l2;
    let best = null;
    const at = (az, h, sw) => {
      const f = az / DEG;
      let n = add(mul(base, Math.cos(f)), mul(side, Math.sin(f))),
        c = c0;
      if (X.round) n = add(mul(n, Math.cos(h / DEG)), mul(X.u, Math.sin(h / DEG) * (X.u[1] < 0 ? 1 : -1)));
      else c = add(c0, mul(X.u, h));
      const p = add(c, mul(n, X.r - SINK)),
        inn = mul(n, -1);
      let hd = inn,
        W,
        E,
        fd,
        D,
        v;
      for (let k = 0; k < 3; k++) {
        W = sub(p, mul(hd, HAND.tip));
        const d = sub(W, a);
        D = len(d);
        const u = mul(d, 1 / D),
          L = clamp(D, Math.abs(l1 - l2) + 0.03, full * 0.998),
          ca = clamp((l1 * l1 + L * L - l2 * l2) / (2 * l1 * L), -1, 1),
          y = unit(sub([0, 1, 0], mul(u, u[1]))),
          z = cross(u, y);
        v = add(mul(y, Math.cos(sw / DEG)), mul(z, Math.sin(sw / DEG)));
        E = add(a, add(mul(u, ca * l1), mul(v, Math.sqrt(1 - ca * ca) * l1)));
        fd = unit(sub(add(a, mul(u, L)), E));
        hd = toward(fd, inn, BEND);
      }
      const off = Math.acos(clamp(dot(hd, inn), -1, 1)) * DEG,
        arm = Math.acos(clamp(dot(fd, inn), -1, 1)) * DEG,
        short = Math.max(0, D - full * 0.998) + Math.max(0, Math.abs(l1 - l2) + 0.03 - D),
        cost =
          (off / tol) ** 2 +
          (arm / 30) ** 2 +
          far(W, w, 0.06, 0.22) +
          far(E, e, 0.09, 0.25) +
          (Math.max(0, short - FORWARD) / 0.02) ** 2 +
          (short / 0.05) ** 2 +
          Math.max(0, a[1] - E[1] - 0.05) ** 2 / 0.01 +
          (X.round ? (h / 30) ** 2 : 0);
      if (!best || cost < best.cost) best = { cost, w: W, side: v, n, p, off, az, h, sw, short };
    };
    for (let az = -90; az <= 90; az += 15) for (let sw = -180; sw < 180; sw += 30) at(az, 0, sw);
    if (!fine) return best;
    for (const [da, dh, ds] of [
      [8, 1, 15],
      [4, 0.5, 8],
      [2, 0.25, 4],
    ]) {
      const b = best;
      for (const x of [-1, 0, 1])
        for (const y of [-1, 0, 1])
          for (const z of [-1, 0, 1])
            at(b.az + x * da, clamp(b.h + y * dh * (X.round ? 14 : 0.05), 2 * H[0], 2 * H[2]), b.sw + z * ds);
    }
    return best;
  }
  /* distance of the target from the camera: the one that asks the least of the arms */
  function fitDistance(S, bagAt, ks, punches) {
    const P = punches.filter(p => p.sure && 'LR'.includes(p.hand)),
      Q = (P.length ? P : punches).filter((_, i, L) => i % Math.ceil(L.length / 24) === 0);
    if (!Q.length) return 1;
    const A = Q.map(p => S.armAt(p.frame, p.hand));
    let best = [1e9, 1];
    for (const k of ks) {
      const bag = bagAt(k);
      let c = 0.3 * Q.length * (Math.log(k) / 0.12) ** 2;
      Q.forEach((p, i) => {
        c += Math.min(strike(A[i], surface(bag, 1, p.frame), p.kind, false).cost, 25);
      });
      if (c < best[0]) best = [c, k];
    }
    return best[1];
  }
  function contact(S, bag, k, punches, fps) {
    const s30 = fps / 30,
      before = S.result().kp.map(k => k.map(v => v.slice())),
      T = before.length,
      w = Math.max(3, Math.round(0.17 * fps)),
      hand = Array.from({ length: T }, () => [null, null]);
    for (const s of 'LR') {
      const L = punches.filter(p => p.hand === s).sort((a, b) => a.frame - b.frame),
        j = 'LR'.indexOf(s),
        N = [];
      for (const p of L) {
        let b = null;
        const m = bag.at ? 1 : 2;
        for (let t = Math.max(0, p.frame - m); t <= Math.min(T - 1, p.frame + m); t++) {
          const q = strike(S.armAt(t, s), surface(bag, k, t), p.kind, false);
          q.cost += 0.4 * Math.abs(t - p.frame);
          if (!b || q.cost < b.cost) b = { ...q, t };
        }
        N.push(b.t);
      }
      L.forEach((p, i) => {
        const n = N[i],
          X = surface(bag, k, n);
        let A = S.armAt(n, s),
          q = strike(A, X, p.kind, true);
        const moved = len(sub(q.w, A.w));
        // a doubtful punch that is far from the target stays where it was seen
        if (!p.sure && (moved > 0.3 || q.short > 0.05 + FORWARD)) return;
        p.at = n;
        p.point = q.p;
        p.normal = q.n;
        const lo = Math.max(0, n - w, i ? Math.ceil((N[i - 1] + n) / 2) : 0),
          hi = Math.min(T - 1, n + w, i < N.length - 1 ? Math.floor((n + N[i + 1]) / 2) : T - 1),
          fw = Math.min(FORWARD, q.short + 0.008);
        if (q.short > 0.001) {
          const m = mul(unit(sub(q.w, A.a)), fw);
          for (let t = lo; t <= hi; t++) {
            const W = t < n ? n - lo + 1 : hi - n + 1;
            S.advance(t, s, mul(m, Math.cos(((Math.PI / 2) * (t - n)) / Math.max(W, 1)) ** 2));
          }
          A = S.armAt(n, s);
          q = strike(A, X, p.kind, true);
          p.point = q.p;
          p.normal = q.n;
        }
        /* an arm almost straight when it lands is a direct, whatever its path looked like */
        if (p.kind === 'crochet') {
          const D = len(sub(q.w, A.a)),
            c = (A.l1 ** 2 + A.l2 ** 2 - D * D) / (2 * A.l1 * A.l2);
          if (Math.acos(clamp(c, -1, 1)) * DEG > 135) p.kind = 'direct';
        }
        const dw = sub(q.w, A.w),
          old = [];
        for (let t = lo; t <= hi; t++) old[t] = S.armAt(t, s);
        for (let t = lo; t <= hi; t++) {
          const O = old[t],
            W = t < n ? n - lo + 1 : hi - n + 1,
            f = Math.cos(((Math.PI / 2) * (t - n)) / Math.max(W, 1)) ** 2,
            g = (p.kind === 'direct' ? 0.6 : 0.3) * Math.exp(-(((t - n) / (2.2 * s30)) ** 2));
          let W_ = add(O.w, mul(dw, f));
          const v = sub(W_, q.w),
            al = mul(q.n, dot(v, q.n));
          // the last centimetres are travelled along the normal
          W_ = add(q.w, add(al, mul(sub(v, al), 1 - (t === n ? 1 : g))));
          const d = unit(sub(O.w, O.a)),
            v0 = sub(sub(O.e, O.a), mul(d, dot(sub(O.e, O.a), d)));
          S.setArm(t, s, W_, add(mul(len(v0) > 0.005 ? unit(v0) : q.side, 1 - f), mul(q.side, f)));
          hand[t][j] = { n: q.n, f };
        }
      });
    }
    /* what contact added to the seen movement comes and goes smoothly; exact at the instant of each hit */
    const settle = sig => {
      const kp = S.result().kp;
      for (const j of [0, 1]) {
        const hold = punches.filter(p => p.at !== undefined && 'LR'[j] === p.hand).map(p => p.at),
          d = kp.map((K, t) => sub(K[9 + j], before[t][9 + j])),
          e = kp.map((K, t) => sub(K[7 + j], before[t][7 + j])),
          w = d.map(() => 1),
          sd = M.smooth(d, w, sig * s30),
          se = M.smooth(e, w, sig * s30),
          res = hold.map(h => [h, sub(d[h], sd[h]), sub(e[h], se[h])]);
        for (let t = 0; t < T; t++) {
          if (len(d[t]) < 0.002 && len(sd[t]) < 0.002) continue;
          let a = sd[t],
            b = se[t];
          for (const [h, x, y] of res) {
            const u = Math.abs(t - h) / s30;
            if (u < 5) {
              const c = Math.cos(((Math.PI / 2) * u) / 5) ** 2;
              a = add(a, mul(x, c));
              b = add(b, mul(y, c));
            }
          }
          const O = S.armAt(t, 'LR'[j]),
            W_ = add(before[t][9 + j], a),
            E_ = add(before[t][7 + j], b),
            u = unit(sub(W_, O.a)),
            v = sub(E_, O.a);
          S.setArm(t, 'LR'[j], W_, sub(v, mul(u, dot(v, u))));
        }
      }
    };
    settle(1.5);
    /* a fist never goes through the target */
    const dirs = () => {
      const kp = S.result().kp;
      return kp.map((K, t) =>
        [0, 1].map(j => {
          const fd = unit(sub(K[9 + j], K[7 + j])),
            h = hand[t][j];
          return h ? toward(fd, mul(h.n, -1), BEND * h.f) : fd;
        }),
      );
    };
    for (let pass = 0; pass < 3; pass++) {
      const kp = S.result().kp,
        hd = dirs();
      for (const j of [0, 1]) {
        const D = kp.map((K, t) => {
          const X = surface(bag, k, t);
          let m = [0, 0, 0],
            b = 0.004;
          for (const [y, r] of [...HAND.fist, [HAND.tip, -SINK]]) {
            const q = add(K[9 + j], mul(hd[t][j], y)),
              v = sub(q, X.near(q));
            if (!X.round && Math.abs(dot(v, X.u)) > 0.02) continue;
            const o = X.r + r - len(v);
            if (o > b) {
              b = o;
              m = mul(unit(v), Math.min(o, 0.25));
            }
          }
          return m;
          /* moved out of the way before and after, not pushed at once: each push spreads over a sixth of a
           second */
        });
        const w_ = Math.max(3, Math.round(0.17 * fps)),
          hold = new Set(punches.filter(p => p.at !== undefined && 'LR'[j] === p.hand).map(p => p.at));
        kp.forEach((_, t) => {
          let m = 0,
            v = [0, 0, 0];
          for (let q = Math.max(0, t - w_); q <= Math.min(kp.length - 1, t + w_); q++) {
            const l = len(D[q]);
            if (l < 0.003) continue;
            const c = Math.cos(((Math.PI / 2) * (q - t)) / (w_ + 1)) ** 2;
            m = Math.max(m, l * c);
            v = add(v, mul(D[q], c));
          }
          for (const h of hold) m *= Math.min(1, (Math.abs(t - h) * 30) / fps / 4);
          if (m < 0.002) return;
          const O = S.armAt(t, 'LR'[j]),
            u = unit(sub(O.w, O.a)),
            side = sub(sub(O.e, O.a), mul(u, dot(sub(O.e, O.a), u)));
          S.setArm(t, 'LR'[j], add(O.w, mul(unit(v), m)), side);
        });
      }
    }
    /* pushed out of the ball on one image and not on the next, the arm would jump; what this gives back,
       the ball leaves it (lib/lecture/ecart.js) */
    if (bag.at) settle(2);
    return dirs();
  }
  /* ---- hidden arms ----
     A hand that is not seen is only guessed by the network, and the guess jumps from one image to the
     next. Away from its own punches such a hand keeps its usual place
     next to the chest: weighted median of what was read around that instant, the best seen images counting
     most. A hand well seen is not touched */
  const HIDE = { seen: 2.3, lost: 3.4, span: 0.8 };
  function calm(S, obs, punches, fps, behind) {
    const s30 = fps / 30,
      kp = S.result().kp,
      T = kp.length,
      med = obs.med || median(obs.U.flatMap(u => u.slice(1, 9))),
      out = Array.from({ length: T }, () => [1, 1]);
    const frame = K => {
        const x = unit(sub(K[6], K[5])),
          y0 = sub(mul(add(K[11], K[12]), 0.5), mul(add(K[5], K[6]), 0.5)),
          y = unit(sub(y0, mul(x, dot(y0, x))));
        return [x, y, cross(x, y)];
      },
      F = kp.map(frame),
      to = (f, v) => f.map(a => dot(a, v)),
      back = (f, q) => add(add(mul(f[0], q[0]), mul(f[1], q[1])), mul(f[2], q[2]));
    const wmed = (v, w) => {
      const L = v.map((x, i) => [x, w[i]]).sort((a, b) => a[0] - b[0]);
      let h = 0,
        c = 0;
      for (const l of L) h += l[1];
      for (const l of L) {
        c += l[1];
        if (c >= h / 2) return l[0];
      }
      return 0;
    };
    for (const j of [0, 1]) {
      const s = 'LR'[j],
        own = kp.map((_, t) =>
          Math.max(
            0,
            ...punches
              .filter(p => p.hand === s)
              .map(p => {
                const d = (t - p.frame) / s30;
                return d < 0 ? clamp((9 + d) / 4, 0, 1) : clamp((13 - d) / 5, 0, 1);
              }),
          ),
        );
      const u = obs.U.map(q => Math.max(q[20 + j], 0.9 * q[18 + j]) / med),
        us = u.map((_, t) => {
          let a = 0,
            n = 0;
          for (let k = Math.max(0, t - 3); k <= Math.min(T - 1, t + 3); k++) {
            a += u[k];
            n++;
          }
          return Math.max(a / n, 0.8 * u[t]);
        }),
        sure = us.map((x, t) => (behind[t][j] ? 0 : clamp((HIDE.lost - x) / (HIDE.lost - HIDE.seen), 0, 1)));
      const keep = M.smooth(
        sure.map((c, t) => [Math.max(c, own[t]), 0, 0]),
        sure.map(() => 1),
        1.6 * s30,
      ).map(v => clamp(v[0], 0, 1));
      if (keep.every(k => k > 0.98)) continue;
      const Q = kp.map((K, t) => [
          ...to(F[t], sub(K[9 + j], K[5 + j])),
          ...to(F[t], sub(K[7 + j], K[5 + j])),
        ]),
        A = Q.map((_, t) => {
          const I = [],
            reach = Math.ceil(4 * HIDE.span * fps);
          /* further away the weight is nothing, and a long video would take minutes */
          for (let k = Math.max(0, t - reach); k <= Math.min(T - 1, t + reach); k++) I.push(k);
          const w = I.map(
            k =>
              ((1 - own[k] + 0.02) * Math.exp(-0.5 * ((k - t) / fps / HIDE.span) ** 2)) / (0.3 + us[k]) ** 3 +
              1e-9,
          );
          return Q[0].map((_, c) =>
            wmed(
              I.map(k => Q[k][c]),
              w,
            ),
          );
        }),
        SA = [0, 3].map(o =>
          M.smooth(
            A.map(a => a.slice(o, o + 3)),
            A.map(() => 1),
            5 * s30,
          ),
        );
      for (let t = 0; t < T; t++) {
        out[t][j] = keep[t];
        if (keep[t] > 0.98) continue;
        const g = 1 - keep[t],
          q = [0, 1].map(o => SA[o][t].map((x, c) => x * g + Q[t][3 * o + c] * (1 - g))),
          O = S.armAt(t, s);
        S.setArm(t, s, add(O.a, back(F[t], q[0])), back(F[t], q[1]));
      }
    }
    return out;
  }
  /* sharp sounds of the track: impacts on the bag */
  function biquad(x, sr, fc, high, q) {
    const w = (2 * Math.PI * fc) / sr,
      c = Math.cos(w),
      al = Math.sin(w) / (2 * q),
      a0 = 1 + al,
      b0 = (high ? 1 + c : 1 - c) / 2 / a0,
      b1 = (high ? -(1 + c) : 1 - c) / a0,
      a1 = (-2 * c) / a0,
      a2 = (1 - al) / a0,
      y = new Float32Array(x.length);
    let x1 = 0,
      x2 = 0,
      y1 = 0,
      y2 = 0;
    for (let i = 0; i < x.length; i++) {
      const v = b0 * x[i] + b1 * x1 + b0 * x2 - a1 * y1 - a2 * y2;
      x2 = x1;
      x1 = x[i];
      y2 = y1;
      y1 = v;
      y[i] = v;
    }
    return y;
  }
  const twoWay = (x, f) => {
    const r = a => Float32Array.from(a).reverse();
    return r(f(r(f(x))));
  };
  function onsets(x, sr) {
    const out = [];
    for (const [lo, hi] of [
      [60, 600],
      [1000, 6000],
    ]) {
      const y = twoWay(x, s => {
        for (const q of [0.541, 1.307])
          s = biquad(biquad(s, sr, lo, true, q), sr, Math.min(hi, sr * 0.45), false, q);
        return s;
      });
      const H = Math.round(sr * 0.004),
        E = [];
      for (let i = 0; i + 2 * H < y.length; i += H) {
        let s = 0;
        for (let q = 0; q < 2 * H; q++) s += y[i + q] * y[i + q];
        E.push(Math.sqrt(s / (2 * H)));
      }
      const m = median(E) || 1e-9,
        w = Math.round(0.14 / 0.004);
      E.forEach((e, i) => {
        if (e < 5 * m) return;
        const a = Math.max(0, i - w),
          b = Math.min(E.length, i + w + 1);
        for (let q = a; q < b; q++) if (E[q] > e || (E[q] === e && q < i)) return;
        let lowest = e;
        for (let q = a; q < i; q++) lowest = Math.min(lowest, E[q]);
        if (e - lowest > 4 * m) out.push([(i + 1) * 0.004, e / m]);
      });
    }
    out.sort((a, b) => a[0] - b[0]);
    const r = [];
    for (const o of out) {
      const l = r[r.length - 1];
      if (l && o[0] - l[0] < 0.07) {
        if (o[1] > l[1]) r[r.length - 1] = o;
      } else r.push(o);
    }
    return r.map(o => o[0]);
  }

  /* ---- coach ---- */
  const RULES = [
    [
      'guard_low_L',
      '>',
      30,
      'Garde',
      v => `poing gauche sous le menton ${v.toFixed(0)} % du temps hors frappe`,
      'Poings à hauteur des pommettes entre les coups, coudes rentrés.',
    ],
    [
      'guard_low_R',
      '>',
      30,
      'Garde',
      v => `poing droit sous le menton ${v.toFixed(0)} % du temps hors frappe`,
      'Poings à hauteur des pommettes entre les coups, coudes rentrés.',
    ],
    [
      'other_drop@',
      '>',
      15,
      'Garde',
      (v, n, m) =>
        `l'autre main descend pendant ${n} coup${n > 1 ? 's' : ''} sur ${m}, jusqu'à ${v.toFixed(0)} cm sous le menton`,
      'Garder la main qui ne frappe pas collée à la joue.',
    ],
    [
      'return@',
      '>',
      0.4,
      'Retour',
      (v, n, m) =>
        `le poing revient lentement après ${n} coup${n > 1 ? 's' : ''} sur ${m}, jusqu'à ${v.toFixed(2)} s`,
      "Ramener le poing au menton par le même chemin, aussi vite qu'à l'aller.",
    ],
    [
      'stance_width',
      '<',
      1.1,
      'Appuis',
      v => `pieds serrés (${v.toFixed(1)} fois la largeur d'épaules)`,
      'Écarter un peu plus les appuis pour la stabilité.',
    ],
    [
      'stance_width',
      '>',
      2,
      'Appuis',
      v => `appuis très écartés (${v.toFixed(1)} fois la largeur d'épaules)`,
      'Resserrer un peu pour se déplacer et pivoter plus vite.',
    ],
    [
      'knee_L',
      '<',
      12,
      'Jambes',
      v => `jambe gauche presque tendue (${v.toFixed(0)}° de flexion)`,
      'Garder les genoux fléchis, poids mobile.',
    ],
    [
      'knee_R',
      '<',
      12,
      'Jambes',
      v => `jambe droite presque tendue (${v.toFixed(0)}° de flexion)`,
      'Garder les genoux fléchis, poids mobile.',
    ],
    [
      'hip_turn@',
      '<',
      10,
      'Rotation',
      (v, n, m) =>
        `hanches peu engagées sur ${n} coup${n > 1 ? 's' : ''} sur ${m}, ${v.toFixed(0)}° de rotation au minimum`,
      'Lancer le coup par le pied et la hanche avant le bras.',
      'rear_or_hook',
    ],
    [
      'hip_turn@',
      '>',
      30,
      'Rotation',
      (v, n, m) =>
        `hanches bien engagées sur ${n} direct${n > 1 ? 's' : ''} du bras arrière sur ${m}, jusqu'à ${v.toFixed(0)}° de rotation`,
      "Point fort : à garder, en remontant l'autre main pendant le coup.",
      'rear_direct',
      true,
    ],
    [
      'head_motion',
      '<',
      12,
      'Tête',
      v => `tête presque fixe par rapport au bassin (${v.toFixed(0)} cm)`,
      "Sortir la tête de l'axe après les enchaînements.",
    ],
  ];
  const FIRM = ['stance_width', 'knee_L', 'knee_R', 'guard_low_L', 'guard_low_R', 'other_drop', 'speed'];
  function measures(kp, punches, fps, target, vis) {
    /* the guard is judged on the top of the fist, at the same place with or without gloves */
    const T = kp.length,
      G = kp.map(k => [0, 1].map(j => add(k[9 + j], mul(unit(sub(k[9 + j], k[7 + j])), 0.09)))),
      sp = speeds(G, fps),
      o = {},
      r = s => Math.trunc(s * fps),
      busy = Array(T).fill(false);
    for (const p of punches)
      for (let t = Math.max(0, p.frame - r(0.2)); t < Math.min(T, p.frame + r(0.3)); t++) busy[t] = true;
    let F = [...Array(T).keys()].filter(t => !busy[t]);
    if (F.length <= 0.2 * T) F = [...Array(T).keys()];
    const mid = (k, a, b) => mul(add(k[a], k[b]), 0.5),
      h = v => [v[0], 0, v[2]],
      chin = kp.map(k => k[0][1] + 0.07),
      ang = (a, b, c) => Math.acos(clamp(dot(unit(sub(a, b)), unit(sub(c, b))), -1, 1)) * DEG;
    const pel = kp.map(k => mid(k, 11, 12)),
      face = kp.map((k, t) => unit(h(target ? sub(target[t], pel[t]) : sub(k[0], mid(k, 5, 6))))),
      feet = kp.map(k => h(sub(k[15], k[16]))),
      M_ = f => median(F.map(f));
    o.stance_width = [M_(t => len(feet[t]) / len(sub(kp[t][5], kp[t][6]))), null];
    const st = t => dot(feet[t], face[t]);
    o.stance_stagger = [M_(t => Math.abs(st(t))) * 100, null];
    o.lead_foot = [M_(st) > 0 ? 'L' : 'R', null];
    o.knee_L = [M_(t => 180 - ang(kp[t][11], kp[t][13], kp[t][15])), null];
    o.knee_R = [M_(t => 180 - ang(kp[t][12], kp[t][14], kp[t][16])), null];
    for (const j of [0, 1]) {
      const q = F.filter(t => vis[t][j] > 0.35);
      if (q.length < Math.max(8, 0.15 * T)) continue;
      const d = q.map(t => (G[t][j][1] - chin[t]) * 100),
        w = d.indexOf(Math.max(...d));
      o['guard_low_' + 'LR'[j]] = [(100 * d.filter(x => x > 10).length) / d.length, q[w]];
      o['guard_height_' + 'LR'[j]] = [-median(d), null];
    }
    const yaw = (f, a, b) => {
      const y = [];
      for (let t = a; t <= b; t++) {
        const v = f(kp[t]);
        let q = Math.atan2(v[2], v[0]) * DEG;
        if (y.length) {
          while (q - y[y.length - 1] > 180) q -= 360;
          while (q - y[y.length - 1] < -180) q += 360;
        }
        y.push(q);
      }
      return Math.max(...y) - Math.min(...y);
    };
    punches.forEach((p, i) => {
      const n = p.frame,
        j = 'LR'.indexOf(p.hand),
        e = 1 - j;
      let b = [0, n];
      for (let t = Math.max(0, n - r(0.17)); t < Math.min(T, n + 2); t++)
        if (sp[t][j] > b[0]) b = [sp[t][j], t];
      o['speed@' + i] = b;
      let d = [-1e9, n];
      for (let t = Math.max(0, n - r(0.15)); t < Math.min(T, n + r(0.25)); t++) {
        if (
          vis[t][e] <= 0.35 ||
          punches.some(q => 'LR'.indexOf(q.hand) === e && Math.abs(t - q.frame) <= 0.1 * fps)
        )
          continue;
        const v = (G[t][e][1] - chin[t]) * 100;
        if (v > d[0]) d = [v, t];
      }
      if (d[0] > -1e8) o['other_drop@' + i] = d;
      let back = null;
      for (let t = n + 1; t < Math.min(T, n + r(1)); t++)
        if (len(sub(G[t][j], [kp[t][0][0], chin[t], kp[t][0][2]])) < 0.35) {
          back = t;
          break;
        }
      const again = punches.find(q => q.hand === p.hand && q.frame > n);
      if (!(again && (back === null || again.frame <= back)) && (back !== null || n + r(1) < T))
        o['return@' + i] = [back === null ? 1 : (back - n) / fps, back ?? Math.min(T - 1, n + r(0.4))];
      const a = Math.max(0, n - r(0.3));
      o['shoulder_turn@' + i] = [yaw(k => sub(k[6], k[5]), a, n), n];
      o['hip_turn@' + i] = [yaw(k => sub(k[12], k[11]), a, n), n];
    });
    const rel = kp.map((k, t) => sub(k[0], pel[t])),
      R = i =>
        pct(
          rel.map(v => v[i]),
          95,
        ) -
        pct(
          rel.map(v => v[i]),
          5,
        );
    o.head_motion = [Math.hypot(R(0), R(2)) * 100, null];
    if (target) o.range = [median(kp.map((_, t) => len(h(sub(target[t], pel[t]))))) * 100, null];
    return o;
  }
  function coach(kp, punches, fps, target, vis, only = {}) {
    const A = measures(kp, punches, fps, target, vis),
      side = { L: 'gauche', R: 'droit' },
      metrics = [],
      observations = [],
      fr = s => s.replace(/(\d)\.(\d)/g, '$1,$2'),
      conf = k => (FIRM.includes(k.split('@')[0]) ? 'solide' : 'indicatif');
    /* nothing is said about what the picture does not show */
    for (const k of Object.keys(A)) {
      const n = k.split('@')[0];
      if (
        (only.legs === false && ['stance_width', 'stance_stagger', 'knee_L', 'knee_R'].includes(n)) ||
        (only.hips === false && ['hip_turn', 'head_motion', 'range'].includes(n))
      )
        delete A[k];
    }
    const m = (name, key, f) => {
      if (A[key])
        metrics.push({ key, name, text: fr(f(A[key][0])), value: A[key][0], confidence: conf(key) });
    };
    m("Écart des pieds / largeur d'épaules", 'stance_width', v => v.toFixed(1));
    if (only.legs !== false) m('Pied avant', 'lead_foot', v => side[v]);
    m('Flexion genou gauche', 'knee_L', v => v.toFixed(0) + '°');
    m('Flexion genou droit', 'knee_R', v => v.toFixed(0) + '°');
    for (const s of 'LR') {
      m(
        `Hauteur du poing ${side[s]} / menton (hors coups)`,
        'guard_height_' + s,
        v => (v > 0 ? '+' : '') + v.toFixed(0) + ' cm',
      );
      m(`Temps avec le poing ${side[s]} bas`, 'guard_low_' + s, v => v.toFixed(0) + ' %');
    }
    m('Mouvement de tête', 'head_motion', v => v.toFixed(0) + ' cm');
    m('Distance bassin-cible', 'range', v => v.toFixed(0) + ' cm');
    if (punches.length > 2) {
      const d = punches.slice(1).map((p, i) => p.t - punches[i].t);
      metrics.push({
        key: 'rhythm',
        name: 'Temps médian entre deux coups',
        text: fr(median(d).toFixed(2)) + ' s',
        value: median(d),
        confidence: 'solide',
      });
    }
    punches.forEach((p, i) => {
      const w = `${p.t.toFixed(2)} s ${side[p.hand]}`;
      m(`Vitesse, ${w}`, 'speed@' + i, v => v.toFixed(1) + ' m/s');
      m(`Retour en garde, ${w}`, 'return@' + i, v => (v < 1 ? v.toFixed(2) + ' s' : 'plus de 1 s'));
      m(`Rotation hanches, ${w}`, 'hip_turn@' + i, v => v.toFixed(0) + '°');
      m(`Rotation épaules, ${w}`, 'shoulder_turn@' + i, v => v.toFixed(0) + '°');
    });
    const say = (theme, finding, advice, key, good) => {
      const k = key.split('@'),
        j = k[1] === undefined ? 0 : 'LR'.indexOf(punches[+k[1]].hand),
        h = k[0] === 'other_drop' ? 1 - j : j,
        f = A[key][1],
        hid = ['other_drop', 'return'].includes(k[0]) && f !== null && vis[f][h] < 0.6;
      observations.push({
        theme,
        finding: fr(finding),
        advice,
        confidence: hid ? 'indicatif' : conf(key),
        keys: [key],
        good: !!good,
        frame: f,
        t: f === null ? null : Math.round((100 * f) / fps) / 100,
      });
    };
    for (const [key, op, lim, theme, txt, tip, only, good] of RULES) {
      const test = v => (op === '>' ? v > lim : v < lim);
      if (key.endsWith('@')) {
        const fits = i => {
            const p = punches[i];
            return (
              !only ||
              (p.kind === 'direct' && p.hand !== A.lead_foot[0]) ||
              (only === 'rear_or_hook' && p.kind !== 'direct')
            );
          },
          idx = punches.map((_, i) => i).filter(i => fits(i) && A[key + i]),
          bad = idx.filter(i => test(A[key + i][0]));
        if (!bad.length) continue;
        const w = bad.reduce((a, b) => ((A[key + b][0] - A[key + a][0]) * (op === '>' ? 1 : -1) > 0 ? b : a));
        say(
          theme,
          txt(A[key + w][0], bad.length, idx.length) +
            ' (' +
            bad
              .slice(0, 5)
              .map(i => punches[i].t.toFixed(2) + ' s')
              .join(', ') +
            (bad.length > 5 ? '…' : '') +
            ')',
          tip,
          key + w,
          good,
        );
      } else if (A[key] && test(A[key][0])) say(theme, txt(A[key][0]), tip, key, good);
    }
    return { metrics, observations };
  }
  g.Boxing = {
    tips,
    calm,
    hands,
    gloves,
    speeds,
    detect,
    bagScale,
    fitDistance,
    contact,
    onsets,
    coach,
    measures,
    toAxis,
    find,
    armPeaks,
    ballHits,
  };
})(typeof window !== 'undefined' ? window : globalThis);
