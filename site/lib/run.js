/* ---- running ----
   Everything is measured with respect to the body, so the camera may move (someone filming by hand, a
   treadmill, a runner who goes by).
   body(obs, cam): joints of the network put back on the lines of sight, then in axes tied to the runner: x
   to the runner's right, y down, z forward, origin between the hips.
   Vertical: over whole strides the body stands, on average, right above its supporting feet; this gives
   the vertical without knowing how the phone is held. */
(function (g) {
  const M = g.M3,
    { add, sub, mul, dot, len, unit, cross, median } = M,
    DEG = 180 / Math.PI,
    clamp = (x, a, b) => Math.max(a, Math.min(b, x));
  // s, from the straightest knee to the toes off the ground, on the simulated runners of tests/test_run.js
  const LATE = 0.02;
  const ANK = [7, 8],
    TOE = [27, 30],
    HEEL = [29, 32],
    N = 33;
  const mid = (a, b) => mul(add(a, b), 0.5);
  /* joints on the line of sight where they are seen, at the depth given by the network, for a runner of
     this height */
  function sight(obs, cam) {
    const { W, H, f } = cam;
    return obs.map(o => {
      const med = median(o.U.slice(1, 9));
      let A = [0, 0, 0, 0, 0],
        y = [0, 0, 0];
      for (let j = 0; j < 25; j++) {
        const w = 1 / (0.5 + o.U[j] / med) ** 2,
          a = (o.P[j][0] - W / 2) / f,
          b = (o.P[j][1] - H / 2) / f,
          [X, Y, Z] = o.J[j],
          e = a * Z - X,
          h = b * Z - Y;
        A[0] += w;
        A[1] -= w * a;
        A[2] -= w * b;
        A[3] += w * (a * a + b * b);
        y[0] += w * e;
        y[1] += w * h;
        y[2] -= w * (a * e + b * h);
      }
      const den = A[3] - (A[1] * A[1]) / A[0] - (A[2] * A[2]) / A[0],
        z = (y[2] - (A[1] * y[0]) / A[0] - (A[2] * y[1]) / A[0]) / den;
      return {
        z,
        J: o.J.map((q, j) => {
          const d = q[2] + z,
            c = clamp(1.6 - o.U[j] / med / 4, 0, 1),
            x = [((o.P[j][0] - W / 2) / f) * d, ((o.P[j][1] - H / 2) / f) * d, d],
            n = [q[0] + (y[0] - A[1] * z) / A[0], q[1] + (y[1] - A[2] * z) / A[0], d];
          return add(mul(x, c), mul(n, 1 - c));
        }),
      };
    });
  }
  /* centre of mass, usual shares of the segments */
  const com = J => {
    const L = [
      [J[15], 0.08],
      [mid(mid(J[16], J[17]), mid(J[1], J[2])), 0.5],
    ];
    for (const s of [0, 1])
      L.push(
        [M.lerp(J[1 + s], J[4 + s], 0.43), 0.1],
        [M.lerp(J[4 + s], J[7 + s], 0.43), 0.047],
        [mid(J[HEEL[s]], J[TOE[s]]), 0.014],
        [M.lerp(J[16 + s], J[18 + s], 0.45), 0.028],
        [M.lerp(J[18 + s], J[20 + s], 0.6), 0.022],
      );
    let w = 0,
      c = [0, 0, 0];
    for (const [p, m] of L) {
      w += m;
      c = add(c, mul(p, m));
    }
    return mul(c, 1 / w);
  };
  /* axes of the runner at each instant: up from the slow lean of the trunk then corrected, forward from
     hips and shoulders over a stride */
  function axes(J, up, s30) {
    const w = J.map(() => 1),
      l = M.smooth(
        J.map((j, t) => {
          const v = add(unit(sub(j[2], j[1])), unit(sub(j[17], j[16])));
          return unit(sub(v, mul(up[t], dot(v, up[t]))));
        }),
        w,
        12 * s30,
      );
    return l.map((v, t) => {
      const y = mul(up[t], -1),
        x = unit(sub(v, mul(y, dot(v, y))));
      return [x, y, cross(x, y)];
    });
  }
  const into = (F, J) =>
    J.map((j, t) => {
      const o = mid(j[1], j[2]);
      return j.map(p => {
        const v = sub(p, o);
        return F[t].map(a => dot(v, a));
      });
    });
  /* support of each foot. On the ground the foot goes backwards at the speed of the belt (or of the
     runner), with respect to the hips; in the air it comes back */
  function stances(Q, fps) {
    const s30 = fps / 30,
      T = Q.length,
      out = [[], []],
      S = [0, 1].map(s => {
        const w = Q.map(() => 1),
          X = M.smooth(
            Q.map(q => [
              q[ANK[s]][2],
              q[ANK[s]][1],
              q[TOE[s]][2],
              q[TOE[s]][1],
              q[HEEL[s]][2],
              q[HEEL[s]][1],
            ]),
            w,
            0.7 * s30,
          );
        return X.map((x, t) => {
          const a = X[Math.max(0, t - 1)],
            b = X[Math.min(T - 1, t + 1)],
            n = Math.min(T - 1, t + 1) - Math.max(0, t - 1);
          return {
            z: x[0],
            y: x[1],
            tz: x[2],
            ty: x[3],
            hz: x[4],
            hy: x[5],
            v: ((b[0] - a[0]) / n) * fps,
            vt: ((b[2] - a[2]) / n) * fps,
            low: Math.max(x[3], x[5]),
          };
        });
      });
    /* one support per backward pass of the foot under the hips */
    const pass = S.map(P => {
      const L = [];
      for (let t = 1; t < T; t++) if (P[t - 1].z > 0 && P[t].z <= 0 && P[t].v < 0) L.push(t);
      return L;
    });
    const V = [];
    pass.forEach((L, s) =>
      L.forEach(t => {
        for (let k = Math.max(0, t - Math.round(3 * s30)); k <= Math.min(T - 1, t + Math.round(2 * s30)); k++)
          V.push(-S[s][k].vt);
      }),
    );
    const speed = V.length ? median(V) : 0;
    pass.forEach((L, s) => {
      const P = S[s];
      for (const m of L) {
        const lim = Math.round(0.5 * fps),
          at = (f, a, b) => {
            const x = f(a),
              y = f(b);
            return x === y ? b : a + ((b - a) * x) / (x - y);
          };
        /* touch down: the foot stops coming forward and takes the speed of the ground */
        let a = m;
        const fa = t => -P[t].v - 0.42 * speed;
        while (a > 0 && m - a < lim && fa(a) > 0) a--;
        if (a === 0 || m - a >= lim) continue;
        const on = at(fa, a, a + 1);
        if (on + 0.45 * fps < T) out[s].push({ s, on, mid: m });
      }
      /* take off, on the mean cycle of this foot: one image out of 30 is too coarse for a single support.
         The knee is straightest when the toes leave the ground (usual cue in gait analysis); an angle of
         the leg does not depend on the vertical, still unknown here */
      if (!out[s].length) return;
      const ext = Q.map(q => dot(unit(sub(q[4 + s], q[1 + s])), unit(sub(q[7 + s], q[4 + s])))),
        cyc = [];
      for (let d = 0; d <= 0.5 * fps; d += 0.5)
        cyc.push(
          median(
            out[s]
              .map(p => {
                const u = p.on + d,
                  n = Math.floor(u),
                  w = u - n;
                return n + 1 < T ? ext[n] * (1 - w) + ext[n + 1] * w : NaN;
              })
              .filter(v => !isNaN(v)),
          ),
        );
      const lo = Math.round(0.32 * fps);
      let e = lo;
      for (let k = lo; k < 0.84 * fps; k++) if (cyc[k] > cyc[e]) e = k;
      const q = cyc[e - 1] - 2 * cyc[e] + cyc[e + 1],
        d = clamp(
          (e + (q < 0 ? (0.5 * (cyc[e - 1] - cyc[e + 1])) / q : 0)) / 2 + LATE * fps,
          0.15 * fps,
          0.42 * fps,
        );
      out[s].forEach(p => {
        p.off = p.on + d;
      });
    });
    return { L: out, speed, S };
  }
  /* vertical: the centre of mass is on average above the middle of the supporting foot. up0: first guess
     per image */
  function body(obs, cam, fps) {
    const s30 = fps / 30,
      J = sight(obs, cam).map(q => q.J),
      w = J.map(() => 1),
      U0 = M.smooth(
        J.map(j => unit(sub(mid(j[16], j[17]), mid(j[1], j[2])))),
        w,
        14 * s30,
      ).map(unit);
    let up = U0,
      F,
      Q,
      st;
    for (let k = 0; k < 6; k++) {
      F = axes(J, up, s30);
      Q = into(F, J);
      st = stances(Q, fps);
      const all = st.L.flat().sort((a, b) => a.mid - b.mid);
      if (all.length < 4) break;
      const D = Q.map(() => [0, 0, 0]),
        W = Q.map(() => 1e-9);
      for (const p of all)
        for (let t = Math.ceil(p.on); t <= Math.floor(p.off); t++) {
          const c = com(Q[t]),
            f = mid(Q[t][TOE[p.s]], Q[t][HEEL[p.s]]),
            h = f[1] - c[1],
            q = Math.sin(Math.PI * clamp((t - p.on) / (p.off - p.on), 0, 1));
          W[t] += q;
          D[t] = add(D[t], mul([(c[0] - f[0]) / h, (c[2] - f[2]) / h, 0], q));
        }
      /* mean over a stride and more: ratio of two smoothings */
      const A = M.smooth(
        D.map((d, t) => mul(d, 1 / W[t])),
        W,
        16 * s30,
      );
      up = up.map((u, t) => unit(add(add(u, mul(F[t][0], A[t][0])), mul(F[t][2], A[t][1]))));
    }
    F = axes(J, up, s30);
    Q = into(F, J);
    st = stances(Q, fps);
    return { J, F, Q, up, ...st };
  }
  /* ---- measures ---- */
  const RULES = [
    [
      'cadence',
      '<',
      o => clamp(150 + 11 * (o.speed - 1.9), 146, 168),
      'Cadence',
      v => `cadence de ${v.toFixed(0)} pas par minute`,
      'Fais des pas un peu plus courts et plus fréquents : vise 5 % de plus, pas davantage d’un coup. Un métronome aide.',
    ],
    [
      'shin',
      '>',
      9,
      'Pose du pied',
      v => `pied posé loin devant, tibia incliné de ${v.toFixed(0)}° au contact`,
      'Pose le pied plus près sous le bassin : pas plus courts, genou souple à l’arrivée.',
    ],
    [
      'bounce',
      '>',
      10.5,
      'Rebond',
      v => `rebond de ${v.toFixed(0)} cm à chaque pas`,
      'Pousse vers l’avant plutôt que vers le haut ; imagine un plafond bas.',
    ],
    [
      'drop_L',
      '>',
      8,
      'Bassin',
      v => `bassin qui s’affaisse de ${v.toFixed(0)}° sur l’appui gauche`,
      'Renforce les fessiers côté gauche (montées de marche, pont sur une jambe) et garde le bassin haut sur l’appui.',
    ],
    [
      'drop_R',
      '>',
      8,
      'Bassin',
      v => `bassin qui s’affaisse de ${v.toFixed(0)}° sur l’appui droit`,
      'Renforce les fessiers côté droit (montées de marche, pont sur une jambe) et garde le bassin haut sur l’appui.',
    ],
    [
      'cross',
      '<',
      -4,
      'Appuis',
      v => `pieds qui se croisent de ${Math.abs(v).toFixed(0)} cm`,
      'Cours comme de part et d’autre d’une ligne, sans poser un pied devant l’autre.',
    ],
    [
      'knee',
      '<',
      8,
      'Genou',
      v => `genou presque tendu au contact (${v.toFixed(0)}°)`,
      'Arrive le genou souple : il amortit mieux.',
    ],
    [
      'uneven',
      '>',
      9,
      'Symétrie',
      v => `écart de ${v.toFixed(0)} % entre les pas gauche et droit`,
      'Surveille cet écart sur plusieurs vidéos ; s’il persiste ou s’accompagne d’une gêne, parles-en à un professionnel de santé.',
    ],
    [
      'lean',
      '>',
      16,
      'Buste',
      v => `buste penché de ${v.toFixed(0)}° vers l’avant`,
      'Redresse-toi, regard loin devant ; l’inclinaison part des chevilles, pas des hanches.',
    ],
    [
      'lean',
      '<',
      -3,
      'Buste',
      v => `buste en arrière de ${Math.abs(v).toFixed(0)}°`,
      'Penche-toi très légèrement vers l’avant, depuis les chevilles.',
    ],
  ];
  const GOOD = [
    [
      'shin',
      v => v <= 6,
      'Pose du pied',
      v => `pied posé près du corps, tibia incliné de ${v.toFixed(0)}° au contact`,
      'Point fort : le freinage à chaque pas reste limité.',
    ],
    [
      'bounce',
      v => v <= 8,
      'Rebond',
      v => `rebond limité, ${v.toFixed(0)} cm`,
      'Point fort : peu d’énergie perdue vers le haut.',
    ],
    [
      'uneven',
      v => v <= 4,
      'Symétrie',
      v => `pas gauche et droit réguliers, ${v.toFixed(0)} % d’écart`,
      'Point fort : garde cette régularité.',
    ],
  ];
  const at = (Q, u, k) => {
    const n = clamp(Math.floor(u), 0, Q.length - 2),
      w = clamp(u - n, 0, 1);
    return M.lerp(Q[n][k], Q[n + 1][k], w);
  };
  function measures(b, fps) {
    const { Q, L, speed, F, J } = b,
      all = L.flat().sort((a, c) => a.on - c.on),
      o = {},
      side = (s, f) => median(L[s].map(f)),
      each = f => (side(0, f) + side(1, f)) / 2;
    if (L[0].length < 2 || L[1].length < 2) return { all, o, bySide: {} };
    const steps = [],
      per = [[], []];
    for (let k = 1; k < all.length; k++) {
      const d = all[k].on - all[k - 1].on;
      if (all[k].s !== all[k - 1].s && d < 0.7 * fps) {
        steps.push(d);
        per[all[k].s].push(d);
      }
    }
    const step = steps.reduce((a, c) => a + c, 0) / steps.length / fps,
      len_ = (p, q) => len(sub(p, q));
    o.cadence = 60 / step;
    o.speed = speed;
    o.stepLength = 100 * speed * step;
    o.contact = 1000 * each(p => (p.off - p.on) / fps);
    o.flight = Math.max(0, 1000 * step - o.contact);
    o.contact_L = 1000 * side(0, p => (p.off - p.on) / fps);
    o.contact_R = 1000 * side(1, p => (p.off - p.on) / fps);
    if (per[0].length > 6 && per[1].length > 6) {
      const a = median(per[0]),
        c = median(per[1]);
      o.uneven = (100 * Math.abs(a - c)) / ((a + c) / 2);
    }
    const ang = (a, c) => Math.atan2(c[2] - a[2], c[1] - a[1]) * DEG,
      bend = (t, s) => {
        const h = at(Q, t, 1 + s),
          k = at(Q, t, 4 + s),
          a = at(Q, t, 7 + s);
        return Math.acos(clamp(dot(unit(sub(k, h)), unit(sub(a, k))), -1, 1)) * DEG;
      };
    o.shin = each(p => ang(at(Q, p.on + 0.5, 4 + p.s), at(Q, p.on + 0.5, 7 + p.s)));
    o.ahead = 100 * each(p => at(Q, p.on + 0.5, 7 + p.s)[2]);
    o.knee = each(p => bend(p.on, p.s));
    const range = (p, a, c) => {
      const v = [];
      for (let u = p.on + a * fps; u <= p.on + c * fps; u++) if (u < Q.length - 1) v.push(u);
      return v;
    };
    o.kneeStance = each(p => Math.max(...range(p, 0.03, 0.25).map(u => bend(u, p.s))));
    o.kneeSwing = each(p => Math.max(...range(p, 0.35, 1.6 * step).map(u => bend(u, p.s))));
    /* foot at landing, against the same foot lying flat in the middle of its support */
    const pitch = (u, s) => {
      const t = at(Q, u, TOE[s]),
        h = at(Q, u, HEEL[s]);
      return Math.atan2(h[1] - t[1], len_([t[0], 0, t[2]], [h[0], 0, h[2]])) * DEG;
    };
    o.foot = each(p => pitch(p.on, p.s) - pitch(p.on + 0.36 * (p.off - p.on), p.s));
    /* hips seen from behind in the middle of the support: hip of the free leg lower than the one that
       carries */
    const hip = p => {
      const v = [0, 0];
      for (const k of [0.35, 0.45, 0.55]) {
        const u = p.on + k * (p.off - p.on),
          a = at(Q, u, 1 + p.s),
          c = at(Q, u, 2 - p.s);
        v[0] += c[1] - a[1];
        v[1] += Math.hypot(c[0] - a[0], c[2] - a[2]);
      }
      return Math.atan2(v[0], v[1]) * DEG;
    };
    o.drop_L = side(0, hip);
    o.drop_R = side(1, hip);
    /* room between the lines of the two feet */
    o.cross =
      100 *
      (side(1, p => at(Q, p.on + 0.45 * (p.off - p.on), 8)[0]) -
        side(0, p => at(Q, p.on + 0.45 * (p.off - p.on), 7)[0]));
    o.lean = median(
      J.map((j, t) => {
        const v = sub(mid(j[16], j[17]), mid(j[1], j[2]));
        return Math.atan2(dot(v, F[t][2]), -dot(v, F[t][1])) * DEG;
      }),
    );
    o.elbow = median(
      Q.flatMap(q =>
        [0, 1].map(
          s =>
            180 -
            Math.acos(clamp(dot(unit(sub(q[18 + s], q[16 + s])), unit(sub(q[20 + s], q[18 + s]))), -1, 1)) *
              DEG,
        ),
      ),
    );
    return { all, o, step };
  }
  const v_ = x => Math.round(10 * x) / 10;
  const fr = s => s.replace(/(\d)\.(\d)/g, '$1,$2');
  function coach(o, all, fps, legs) {
    const observations = [],
      enough = all.length >= 8,
      say = (k, theme, f, advice, good, soft) =>
        observations.push({
          theme,
          finding: fr(f),
          advice,
          confidence: enough && !soft ? 'solide' : 'indicatif',
          keys: [k],
          good: !!good,
          frame: null,
          t: null,
        });
    const first = k => {
        const s = k.endsWith('_R') ? 1 : k.endsWith('_L') ? 0 : null,
          p = all.filter(p => (s === null || p.s === s) && p.on > 8)[1];
        if (!p) return null;
        return [
          p.s,
          Math.round(
            /drop|cross/.test(k)
              ? p.on + 0.45 * (p.off - p.on)
              : /shin|knee|strike/.test(k)
                ? p.on + 0.5
                : p.on + 0.3 * (p.off - p.on),
          ),
        ];
      },
      soft = new Set(['lean', 'bounce', 'uneven', 'cross']);
    for (const [k, op, L_, theme, f, a] of RULES) {
      const v = o[k],
        lim = typeof L_ === 'function' ? L_(o) : L_;
      if (v === undefined || isNaN(v) || !(op === '>' ? v > lim : v < lim)) continue;
      say(k, theme, f(v), a, false, soft.has(k));
      {
        const w = first(k),
          q = observations[observations.length - 1];
        if (w) {
          q.side = w[0];
          q.frame = w[1];
        }
        q.val = v_(o[k]);
      }
    }
    for (const [k, ok, theme, f, a] of GOOD)
      if (o[k] !== undefined && ok(o[k])) {
        say(k, theme, f(o[k]), a, true, soft.has(k));
        {
          const w = first(k),
            q = observations[observations.length - 1];
          if (w) {
            q.side = w[0];
            q.frame = w[1];
          }
          q.val = v_(o[k]);
        }
      }
    if (o.mix && all.length - o.hidden > 4) {
      const [k, v] = o.mix.slice().sort((a, c) => c[1] - a[1])[0],
        T_ = {
          talon: [
            'attaque talon',
            'Pose courante chez les coureurs, sans défaut en soi. Ce qui compte : que le pied arrive près du corps, tibia presque vertical.',
          ],
          plat: ['pose à plat', 'Le choc se répartit sur tout le pied : garde des pas courts.'],
          avant: [
            'attaque avant du pied',
            'Le mollet et le tendon d’Achille travaillent davantage : augmente les distances peu à peu.',
          ],
        }[k];
      say(
        'strike',
        'Pose du pied',
        `${T_[0]}, ${Math.round(100 * v)} % des appuis, angle de ${Math.abs(o.foot).toFixed(0)}°`,
        T_[1],
        true,
      );
      const w = first('strike'),
        q = observations[observations.length - 1];
      if (w) {
        q.side = w[0];
        q.frame = w[1];
      }
      q.val = v_(o.foot);
      q.kind = k;
    }
    const U = {
      cadence: [0, ' pas/min'],
      speed: [1, ' km/h', 3.6],
      stepLength: [0, ' cm'],
      contact: [0, ' ms'],
      contact_L: [0, ' ms'],
      contact_R: [0, ' ms'],
      flight: [0, ' ms'],
      jump: [1, ' cm'],
      uneven: [0, ' %'],
      bounce: [0, ' cm'],
      shin: [0, '°'],
      ahead: [0, ' cm'],
      foot: [0, '°'],
      knee: [0, '°'],
      kneeStance: [0, '°'],
      kneeSwing: [0, '°'],
      drop_L: [0, '°'],
      drop_R: [0, '°'],
      cross: [0, ' cm'],
      lean: [0, '°'],
      elbow: [0, '°'],
    };
    const metrics = Object.entries(U)
      .filter(([k]) => o[k] !== undefined && !isNaN(o[k]))
      .map(([key, [d, u, m]]) => ({
        key,
        value: o[key] * (m || 1),
        text: fr((o[key] * (m || 1)).toFixed(d)) + u,
      }));
    if (o.mix) {
      const N_ = { talon: 'talon', plat: 'à plat', avant: 'avant du pied' };
      metrics.push({
        key: 'land',
        value: o.foot,
        text: o.mix
          .filter(m => m[1] > 0.12)
          .sort((a, c) => c[1] - a[1])
          .map(([k, v]) => N_[k] + (v < 0.99 ? ' ' + Math.round(100 * v) + ' %' : ''))
          .join(', '),
      });
    }
    return { observations, metrics };
  }
  /* ---- everything for the viewer. q as for Pipeline.run ---- */
  function run(q) {
    const asset = q.shape ? g.Shape.apply(g.BODY[q.sex], q.shape) : g.BODY[q.sex],
      { W, H, f, fps } = q,
      T = q.obs.length,
      b0 = body(q.obs, q, fps);
    /* sizes: the network draws everybody at the same height */
    const B0 = g.Solve.Body ? g.Solve.Body(asset, q.height) : null,
      segs = [
        [1, 4],
        [4, 7],
        [2, 5],
        [5, 8],
      ],
      netLeg = median(b0.Q.map(j => segs.reduce((a, [i, k]) => a + len(sub(j[i], j[k])), 0) / 2));
    let leg = null;
    if (B0) {
      const r = B0.rest;
      leg =
        (len(sub(r[13], r[11])) + len(sub(r[15], r[13])) + len(sub(r[14], r[12])) + len(sub(r[16], r[14]))) /
        2;
    }
    const size = leg ? leg / netLeg : q.height / 1.7;
    const b = { ...b0, Q: b0.Q.map(j => j.map(p => mul(p, size))), speed: b0.speed * size },
      { all, o } = measures(b, fps),
      legs = true;
    /* a fixed camera on the side where the real one was on average, so that what the picture showed best
       stays what is trusted most */
    const eye = unit(
        median3(
          b0.J.map((j, t) => {
            const m = mul(mid(j[1], j[2]), -1);
            return [dot(m, b0.F[t][0]), 0, dot(m, b0.F[t][2])];
          }),
        ),
      ),
      z = mul(eye, -1),
      x = [z[2], 0, -z[0]],
      D = 2.8,
      turn = p => [dot(p, x), p[1], dot(p, z)];
    const cam = { f: 1500, cx: 540, cy: 960, R: M.I() },
      obs = { P: [], J: [], U: q.obs.map(v => v.U) };
    for (const j of b.Q) {
      const J = j.map(p => {
        const v = turn(p);
        return [v[0], v[1], v[2] + D];
      });
      obs.J.push(J);
      obs.P.push(J.map(v => [(v[0] / v[2]) * 1500 + 540, (v[1] / v[2]) * 1500 + 960]));
    }
    const S = g.Solve.solve(asset, q.height, obs, cam, fps, true);
    S.setHips(() => [0, 0, D]);
    let r = S.result();
    /* the feet on the ground plane, then the legs of the figure brought there */
    const F = g.Foot.footOf(asset, r.B.k),
      inside = p => p[0] > 0 && p[0] < W && p[1] > 0 && p[1] < H,
      seen = (t, s) => [ANK[s], TOE[s], HEEL[s]].every(j => inside(q.obs[t].P[j])),
      w = g.Foot.gait(b.Q, b.L, fps, F, seen),
      known = w.steps.filter(p => p.sure),
      rad = r.B.k,
      home = [0, 0, D],
      hipAt = t => [home[0], -w.hip[t], home[2]],
      place = (t, s) => {
        const f = w.feet[s][t],
          v = turn([f.x, -f.up, f.z]);
        return [home[0] + v[0], v[1], home[2] + v[2]];
      },
      dir = (t, s) => {
        const f = w.feet[s][t];
        return turn([
          Math.sin(f.yaw) * Math.cos(f.pitch),
          -Math.sin(f.pitch),
          Math.cos(f.yaw) * Math.cos(f.pitch),
        ]);
      };
    S.setHips(hipAt);
    for (let k = 0; k < 2; k++) {
      const low = r.kp.map((_, t) =>
          Math.max(0, ...[0, 1].map(s => (w.feet[s][t].on ? S.room(t, 'LR'[s], place(t, s)) : 0))),
        ),
        near = low.map((_, t) => Math.max(...low.slice(Math.max(0, t - 1), t + 2)));
      if (Math.max(...near) < 0.002) break;
      M.smooth(
        near.map(v => [v]),
        near.map(() => 1),
        (0.8 * fps) / 30,
      ).forEach((v, t) => {
        w.hip[t] -= v[0];
      });
      S.setHips(hipAt);
    }
    for (let t = 0; t < T; t++) for (const s of [0, 1]) S.setLeg(t, 'LR'[s], place(t, s), dir(t, s));
    r = S.result();
    o.contact_L = 1000 * median(b.L[0].map(p => (p.off - p.on) / fps));
    o.contact_R = 1000 * median(b.L[1].map(p => (p.off - p.on) / fps));
    {
      const fl = w.steps.map(p => p.flight).filter(v => v !== null);
      if (fl.length) {
        o.flight = 1000 * median(fl);
        o.jump = (100 * 9.81 * median(fl) ** 2) / 8;
      }
      o.foot = median(known.map(p => p.angle));
      o.speed = median(w.steps.map(p => p.speed));
      o.mix = ['talon', 'plat', 'avant'].map(k => [
        k,
        known.filter(p => p.strike === k).length / (known.length || 1),
      ]);
      o.hidden = w.steps.length - known.length;
      if (o.cadence) o.stepLength = (6000 * o.speed) / o.cadence;
    }
    /* bounce: height of the hips, highest minus lowest over each step */
    {
      const v = [];
      for (let k = 1; k < all.length; k++) {
        const a = Math.round(all[k - 1].on),
          e = Math.round(all[k].on);
        if (e - a > 5 && e - a < 0.7 * fps) {
          const h = w.hip.slice(a, e + 1);
          v.push(100 * (Math.max(...h) - Math.min(...h)));
        }
      }
      if (v.length > 3) o.bounce = median(v);
    }
    const C = coach(o, all, fps, legs),
      kp = r.kp,
      conv = p => [p[0], -p[1], -p[2]],
      c3 = p => conv(p).map(v => Math.round(v * 1000) / 1000),
      nb = r.B.nb,
      bones = new Float32Array(T * nb * 12),
      mesh = asset.mesh,
      K = r.B.k;
    r.GR.forEach((GR, t) =>
      GR.forEach((m, i) => {
        const w = (t * nb + i) * 12;
        for (let k = 0; k < 9; k++) bones[w + k] = (k < 3 ? 1 : -1) * m[k] * K;
        const p = conv(r.Gt[t][i]);
        for (let k = 0; k < 3; k++) bones[w + 9 + k] = p[k];
      }),
    );
    const jt = n => t => r.B.joint(r.GR[t], r.Gt[t], r.B.id(n)),
      sp5 = ['spine05', 'spine03', 'spine01', 'neck01', 'head'].map(jt),
      med = median(q.obs.flatMap(v => v.U.slice(1, 9)));
    const fwd = conv(turn([0, 0, 1])),
      G = kp.map(k => [0, 1].map(j => add(k[9 + j], mul(unit(sub(k[9 + j], k[7 + j])), 0.065)))),
      lift = kp.map(k =>
        [0, 1].map(s => Math.max(0, Math.round(-100 * Math.max(k[17 + s][1], k[19 + s][1], k[21 + s][1])))),
      );
    return {
      hits: [],
      gait: w,
      coach: C,
      legs,
      hips: true,
      HC: 0,
      steps: all,
      o,
      D: {
        run: true,
        sole: g.Foot.SOLE,
        dist: w.dist,
        kmh: w.v.map(v => Math.round(36 * v) / 10),
        touch: w.feet.map(f => f.map(v => v.on)),
        pitch: w.feet.map(f => f.map(v => Math.round(v.pitch * DEG))),
        air: w.air,
        strikes: w.steps.map(p => ({
          kind: p.strike,
          angle: p.sure ? Math.round(p.angle) : null,
          kmh: Math.round(36 * p.speed) / 10,
          flight: p.flight === null ? null : Math.round(100 * p.flight) / 100,
          jump: p.jump === null ? null : Math.round(10 * p.jump) / 10,
        })),
        fwd,
        n: T,
        fps,
        nv: mesh.nv,
        nb,
        groups: mesh.groups,
        v: mesh.v,
        f: mesh.f,
        wi: mesh.wi,
        ww: mesh.ww,
        p: mesh.p,
        scale: K,
        bones,
        gl: mesh.gl,
        feet: mesh.feet,
        J: kp.map((p, t) => [...p.slice(0, 23), ...sp5.map(fn => fn(t))].map(c3)),
        G: G.map(a => a.map(c3)),
        hd: null,
        hit: null,
        bare: true,
        ball: false,
        legs,
        bt: null,
        bb: null,
        br: 0,
        hook: null,
        center: c3([home[0], 0, home[2]]).map((v, i) => v + fwd[i] * 0.6),
        S: lift,
        vis: q.obs.map(v => [20, 21].map(j => clamp(1.5 - v.U[j] / med / 4, 0, 1))),
        imp: all.map((p, i) => [
          Math.round((1000 * p.on) / fps) / 1000,
          p.s ? 'D' : 'G',
          { talon: 'talon', plat: 'à plat', avant: 'avant du pied', inconnu: 'pied hors image' }[
            w.steps[i].strike
          ],
          1,
          0,
          Math.round((1000 * (p.off - p.on)) / fps),
        ]),
        coach: C,
        look: q.look,
        cam: {
          pos: [0, median(w.hip), 0],
          right: [1, 0, 0],
          up: [0, 1, 0],
          fwd: [0, 0, -1],
          fov: 2 * Math.atan(960 / 1500) * DEG,
          aspect: 1080 / 1920,
        },
      },
    };
  }
  const median3 = L => [0, 1, 2].map(i => median(L.map(v => v[i])));
  g.Run = { run, sight, body, stances, measures, com };
})(typeof window !== 'undefined' ? window : globalThis);
