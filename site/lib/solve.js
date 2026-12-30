/* Per-frame 3D estimates (33 points, camera axes) -> one coherent moving body of known height, on the
   floor, with joint limits.
   obs: {P[T][33][2] px, J[T][33][3] m, U[T][33]} cam: {f, cx, cy, R: world->camera} world: x right, y
   DOWN, z forward, origin at the camera */
(function (g) {
  const M = g.M3,
    { add, sub, mul, dot, cross, len, unit, lerp, app, tapp, mm, median } = M,
    D2R = Math.PI / 180;
  const KP = {
    0: 24,
    3: 25,
    4: 26,
    5: 16,
    6: 17,
    7: 18,
    8: 19,
    9: 20,
    10: 21,
    11: 1,
    12: 2,
    13: 4,
    14: 5,
    15: 7,
    16: 8,
    17: 27,
    18: 30,
    19: 28,
    20: 31,
    21: 29,
    22: 32,
  }; // our keypoint <- network point
  const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
  /* [flexion min,max], etc. : same values as anatomy.json */
  const OUT = 0.85,
    PV = 0.025,
    PL = 2,
    PZ = 4,
    CL0 = 1.2,
    CL1 = 2.6,
    V1 = 0.045,
    S0 = 0.45,
    S1 = 0.8,
    FLOOR = 0.8,
    KNEE = 0.35;
  let A1 = 0.4,
    A2 = 0.3; // smoothing of the arms, in frames at 30 fps
  const LIM = {
    elbow: 150,
    knee: 145,
    behindDown: 55,
    behindUp: 40,
    twist: 85,
    spine: 60,
    neck: 60,
    hipBack: 20,
    foot: 40,
    girdle: 38,
  };

  function Body(asset, height) {
    const k = height / asset.height,
      id = n => asset.bones.indexOf(n),
      J = asset.joint.map(p => mul(p, k)),
      rest = asset.rest.map(p => mul(p, k)),
      nb = asset.bones.length;
    const tab = asset.kp.map(l => l.map(([b, x, y, z, w]) => [b, [x * k, y * k, z * k], w])),
      pr = mul(add(rest[11], rest[12]), 0.5);
    /* GR: world rotations of the bones, pelvis: world position */
    function place(GR, pelvis) {
      const Gt = Array(nb);
      Gt[0] = sub(pelvis, app(GR[0], pr));
      for (let i = 1; i < nb; i++) {
        const p = asset.parent[i];
        Gt[i] = sub(add(Gt[p], app(GR[p], J[i])), app(GR[i], J[i]));
      }
      return Gt;
    }
    const points = (GR, Gt) =>
      tab.map(l => {
        let s = [0, 0, 0];
        for (const [b, a, w] of l) s = add(s, add(app(GR[b], a), mul(Gt[b], w)));
        return s;
      });
    const joint = (GR, Gt, i) => add(app(GR[i], J[i]), Gt[i]);
    return {
      k,
      id,
      J,
      rest,
      nb,
      place,
      points,
      joint,
      parent: asset.parent,
      bones: asset.bones,
      sole: asset.sole * k,
    };
  }

  /* the network places the knee a little higher, the ankle and the hip a little lower than our body model:
     slide them along their bone.
     [point, toward, share of the height] measured once between the two models */
  const SLIDE = [
    [4, 7, 0.015],
    [5, 8, 0.015],
    [7, 4, 0.0265],
    [8, 5, 0.0265],
    [1, 16, 0.0135],
    [2, 17, 0.0135],
  ];
  const slide = (o, h) => {
    const J = o.J.map(j => j.slice()),
      P = o.P.map(p => p.slice());
    o.J.forEach((j, t) => {
      for (const [a, b, s] of SLIDE) {
        const k = (s * h) / (len(sub(j[b], j[a])) || 1);
        J[t][a] = lerp(j[a], j[b], k);
        const p = o.P[t];
        P[t][a] = [p[a][0] + (p[b][0] - p[a][0]) * k, p[a][1] + (p[b][1] - p[a][1]) * k];
      }
    });
    return { P, J, U: o.U };
  };
  /* a hand that the network does not see and that it lets hang outside the body or behind the back: guess
     refused, replaced by where the arm was just before and just after, in the axes of the chest */
  /* typical uncertainty of a well seen point; when the legs are out of the picture, taken on the trunk */
  const scale = o =>
    o.partial ? 1.2 * median(o.U.flatMap(u => [u[1], u[3], u[6]])) : median(o.U.flatMap(u => u.slice(1, 9)));
  function refuse(o, s30, W, H) {
    const T = o.J.length,
      med = scale(o),
      J = o.J.map(j => j.slice()),
      P = o.P.map(p => p.slice()),
      U = o.U.map(u => u.slice()),
      F = o.J.map(j => {
        const x = unit(sub(j[16], j[17])),
          m = sub(add(j[16], j[17]), add(j[1], j[2])),
          z = unit(sub(m, mul(x, dot(m, x))));
        return M.cols(x, cross(z, x), z);
      });
    for (const s of [0, 1]) {
      const loc = (t, k) => tapp(F[t], sub(o.J[t][k], o.J[t][16 + s])),
        bad = o.U.map((u, t) => {
          const q = loc(t, 20 + s);
          return u[20 + s] / med > 3.5 && (q[1] > 0.04 || (q[2] < -0.18 && (s ? -q[0] : q[0]) > 0));
        }),
        near = bad.map(
          (_, t) =>
            bad.slice(Math.max(0, t - Math.round(2 * s30)), t + Math.round(2 * s30) + 1).some(b => b) &&
            o.U[t][20 + s] / med > 2.6,
        ),
        w = near.map((b, t) => (b ? 1e-6 : 1 / (0.5 + o.U[t][20 + s] / med) ** 2));
      if (!near.some(b => b) || near.every(b => b)) continue;
      for (const k of [18 + s, 20 + s, 22 + s]) {
        const X = M.smooth(
          F.map((_, t) => loc(t, k)),
          w,
          4 * s30,
        );
        for (let t = 0; t < T; t++)
          if (near[t]) {
            const n = add(o.J[t][16 + s], app(F[t], X[t])),
              a = o.P[t][16 + s],
              q = o.P[t],
              sc =
                Math.hypot(q[16][0] - q[4][0], q[16][1] - q[4][1]) /
                (Math.hypot(o.J[t][16][0] - o.J[t][4][0], o.J[t][16][1] - o.J[t][4][1]) || 1);
            J[t][k] = n;
            P[t][k] = [a[0] + (n[0] - o.J[t][16 + s][0]) * sc, a[1] + (n[1] - o.J[t][16 + s][1]) * sc];
            U[t][k] = Math.max(U[t][k], 6 * med);
          }
      }
    }
    /* a hand out of the picture for a while goes back to the guard: the one seen on this passage, or a
       usual one */
    for (const s of [0, 1]) {
      const out = o.P.map(
        p => !(p[20 + s][0] > 0 && p[20 + s][0] < W && p[20 + s][1] > 0 && p[20 + s][1] < H),
      );
      if (!out.some(b => b)) continue;
      const loc = (t, k) => tapp(F[t], sub(J[t][k], J[t][16 + s])),
        L = median(o.J.map(j => len(sub(j[18 + s], j[16 + s])) + len(sub(j[20 + s], j[18 + s])))),
        c = s ? 1 : -1;
      const good = [...Array(T).keys()].filter(t => !out[t] && U[t][20 + s] / med < 3.5),
        rest = good.filter(t => len(loc(t, 20 + s)) < 0.75 * L && loc(t, 20 + s)[2] > -0.3 * L),
        usual = {
          [18 + s]: [0, -0.2 * L, -0.45 * L],
          [20 + s]: [0.3 * c * L, -0.45 * L, 0.12 * L],
          [22 + s]: [0.32 * c * L, -0.5 * L, 0.26 * L],
        };
      const gap = out.map((b, t) => (b ? good.reduce((m, q) => Math.min(m, Math.abs(q - t)), 1e9) : 0));
      for (const k of [18 + s, 20 + s, 22 + s]) {
        const g = rest.length >= 5 ? [0, 1, 2].map(i => median(rest.map(t => loc(t, k)[i]))) : usual[k],
          X = good.length
            ? M.smooth(
                F.map((_, t) => loc(t, k)),
                out.map((b, t) => (b || U[t][20 + s] / med > 3.5 ? 1e-6 : 1)),
                2.5 * s30,
              )
            : null;
        const N = out.map((b, t) => {
          if (!b) return null;
          const e = X && gap[t] < 7 * s30 ? 1 - Math.exp(-gap[t] / (2.5 * s30)) : 1;
          return X ? lerp(X[t], g, e) : g;
        });
        for (let t = 0; t < T; t++)
          if (N[t]) {
            const n = add(J[t][16 + s], app(F[t], N[t])),
              a = P[t][16 + s],
              q = P[t],
              sc =
                Math.hypot(q[16][0] - q[4][0], q[16][1] - q[4][1]) /
                (Math.hypot(o.J[t][16][0] - o.J[t][4][0], o.J[t][16][1] - o.J[t][4][1]) || 1);
            P[t][k] = [a[0] + (n[0] - J[t][16 + s][0]) * sc, a[1] + (n[1] - J[t][16 + s][1]) * sc];
            J[t][k] = n;
            U[t][k] = Math.max(U[t][k], 6 * med);
          }
      }
    }
    return { P, J, U };
  }
  /* free: no fixed place on the floor (running): the hips stay at the origin of the camera axis, the
     caller sets the height */
  function solve(asset, height, obs0, cam, fps, free = false) {
    const obs = refuse({ ...slide(obs0, height), partial: obs0.partial }, fps / 30, 2 * cam.cx, 2 * cam.cy);
    obs.partial = obs0.partial;
    const B = Body(asset, height),
      T = obs.P.length,
      r = B.rest,
      s30 = fps / 30,
      { R } = cam,
      id = B.id;
    /* directions, smoothed with the confidence of the network */
    const med = scale(obs),
      W = i => obs.U.map(u => 1 / (0.5 + u[i] / med) ** 2);
    const wd = (a, b) => obs.J.map(j => unit(tapp(R, sub(j[b], j[a])))),
      sm = (a, b, sg) => M.smooth(wd(a, b), W(b), sg * s30).map(unit);
    const arm = (a, b) => M.steadyDirs(wd(a, b), W(b), A1 * s30, 1.3 * s30, 0.16 / s30);
    const mid = (j, a, b) => mul(add(j[a], j[b]), 0.5);
    const hip = sm(2, 1, 1.6),
      sho = sm(17, 16, 1.1),
      trunk = M.smooth(
        obs.J.map(j => unit(tapp(R, sub(mid(j, 16, 17), mid(j, 1, 2))))),
        obs.U.map(() => 1),
        1.8 * s30,
      ).map(unit);
    const ears = sm(26, 25, 1.6),
      face = M.smooth(
        obs.J.map(j => unit(tapp(R, sub(j[24], mid(j, 25, 26))))),
        W(24),
        1.6 * s30,
      ).map(unit);
    const limb = {
      L: { u: arm(16, 18), f: arm(18, 20), t: sm(1, 4, 1.3), s: sm(4, 7, 1.3), toe: sm(29, 27, 1.6) },
      R: { u: arm(17, 19), f: arm(19, 21), t: sm(2, 5, 1.3), s: sm(5, 8, 1.3), toe: sm(32, 30, 1.6) },
    };
    const frame = (x, up) => {
      const X = unit(x),
        Z = unit(sub(up, mul(X, dot(up, X))));
      return M.cols(X, cross(Z, X), Z);
    }; // columns: left, back, up
    /* hinge geometry of the rest pose */
    const hinge = (a, b, c, toward) => {
      const u = unit(sub(r[b], r[a])),
        v = unit(sub(r[c], r[b])),
        ax = unit(cross(v, toward));
      return {
        u,
        v,
        ax,
        axu: unit(sub(ax, mul(u, dot(ax, u)))),
        l1: len(sub(r[b], r[a])),
        l2: len(sub(r[c], r[b])),
      };
    };
    const H = {
      L: { arm: hinge(5, 7, 9, [0, -1, 0]), leg: hinge(11, 13, 15, [0, 1, 0]) },
      R: { arm: hinge(6, 8, 10, [0, -1, 0]), leg: hinge(12, 14, 16, [0, 1, 0]) },
    };
    /* bend plane, borrowed in time when the limb is straight */
    const plane = (a, b, ref, k = 0.04) => {
      const n = a.map((u, t) => cross(u, b[t]));
      return M.smooth(
        n.map((v, t) => [...v]),
        n.map(() => 1),
        2.2 * s30,
      ).map((v, t) => {
        const q = add(v, mul(ref(t), k));
        return unit(sub(q, mul(a[t], dot(q, a[t]))));
      });
    };
    const girdle = Array.from({ length: T }, () => ({ L: null, R: null })),
      GRs = [],
      chestAt = [],
      pelAt = [],
      stat = { clamped: 0 };
    for (let t = 0; t < T; t++) {
      const p = frame(hip[t], trunk[t]);
      let c = frame(sho[t], trunk[t]);
      const rel = mm(M.T(p), c),
        cap = M.cap(rel, LIM.spine * D2R);
      if (cap !== rel) stat.clamped++;
      c = mm(p, cap);
      pelAt.push(p);
      chestAt.push(c);
    }
    const kneeAxis = s => t => {
      const q = cross(limb[s].toe[t], limb[s].s[t]),
        n = len(q);
      return n > 0.2 ? mul(q, 1 / n) : app(pelAt[t], H[s].leg.axu);
    };
    const pl = {};
    for (const s of 'LR') {
      pl[s + 'arm'] = plane(limb[s].u, limb[s].f, t => app(chestAt[t], H[s].arm.axu));
      pl[s + 'leg'] = plane(limb[s].t, limb[s].s, kneeAxis(s), KNEE);
    }

    /* rotations of a two-bone limb from the two directions, inside the joint ranges. P0: frame of the
       trunk part it hangs from */
    function limbRot(h, P0, u, v, n, isArm, sg) {
      let d = tapp(P0, u);
      if (isArm) {
        const up = clamp((Math.acos(clamp(-d[2], -1, 1)) / D2R - 40) / 40, 0, 1),
          lim = Math.sin((LIM.behindDown * (1 - up) + LIM.behindUp * up) * D2R);
        if (d[1] > lim) {
          const k = Math.sqrt((1 - lim * lim) / (d[0] * d[0] + d[2] * d[2] + 1e-9));
          d = [d[0] * k, lim, d[2] * k];
          stat.clamped++;
        }
      } else if (d[1] > Math.sin(LIM.hipBack * D2R + 0.25)) {
        const lim = Math.sin(LIM.hipBack * D2R + 0.25),
          k = Math.sqrt((1 - lim * lim) / (d[0] * d[0] + d[2] * d[2] + 1e-9));
        d = [d[0] * k, lim, d[2] * k];
        stat.clamped++;
      }
      let nl = tapp(P0, n);
      nl = unit(sub(nl, mul(d, dot(nl, d))));
      let L = mm(M.cols(d, nl, cross(d, nl)), M.T(M.cols(h.u, h.axu, cross(h.u, h.axu))));
      const sw = M.align(h.u, d),
        tw = mm(M.T(sw), L),
        a = Math.atan2(dot(cross(h.axu, app(tw, h.axu)), h.u), dot(h.axu, app(tw, h.axu))),
        mx = (isArm ? LIM.twist : 45) * D2R; // twist about the bone
      if (Math.abs(a) > mx) {
        L = mm(sw, M.rot(h.u, Math.sign(a) * mx));
        stat.clamped++;
      }
      const G1 = mm(P0, L),
        f = tapp(G1, v),
        th0 = Math.atan2(dot(cross(h.v, f), h.ax), dot(h.v, f)),
        bend = Math.acos(clamp(dot(h.u, h.v), -1, 1)),
        th = clamp(th0, -bend, (isArm ? LIM.elbow : LIM.knee) * D2R - bend);
      if (th !== th0) stat.clamped++;
      let G2 = mm(G1, M.rot(h.ax, th));
      const rest_ = M.align(app(G2, h.v), v);
      G2 = mm(M.cap(rest_, (isArm ? 8 : 5) * D2R), G2); // small sideways play only
      return [G1, G2];
    }
    const footRot = fw => {
      const y = mul(unit(fw), -1),
        x = unit(cross(y, [0, -1, 0]));
      return M.cols(x, y, cross(x, y));
    };
    const build = (t, over = {}) => {
      const GR = Array(B.nb),
        p = pelAt[t],
        c = chestAt[t],
        rel = mm(M.T(p), c),
        set = (n, m) => {
          GR[id(n)] = m;
        };
      set('root', p);
      set('spine05', mm(p, M.frac(rel, 0.3)));
      set('spine03', mm(p, M.frac(rel, 0.65)));
      set('spine01', c);
      const X = unit(ears[t]),
        F = unit(sub(face[t], mul(X, dot(face[t], X)))),
        hd0 = M.cols(X, mul(F, -1), cross(X, mul(F, -1))),
        tip = M.rot([1, 0, 0], 0),
        hr = M.cap(mm(M.T(c), mm(hd0, tip)), LIM.neck * D2R);
      set('neck01', mm(c, M.frac(hr, 0.25)));
      set('neck03', mm(c, M.frac(hr, 0.55)));
      set('head', mm(c, hr));
      for (const s of 'LR') {
        const l = limb[s],
          o = over[s + 'arm'],
          q = over[s + 'leg'],
          x = '.' + s;
        set('clavicle' + x, girdle[t][s] ? mm(girdle[t][s], c) : c);
        const [a1, a2] = limbRot(
          H[s].arm,
          c,
          o ? o.u : l.u[t],
          o ? o.v : l.f[t],
          o ? o.n : pl[s + 'arm'][t],
          true,
        );
        set('upperarm01' + x, a1);
        set('lowerarm01' + x, a2);
        set('wrist' + x, a2);
        const [b1, b2] = limbRot(
          H[s].leg,
          p,
          q ? q.u : l.t[t],
          q ? q.v : l.s[t],
          q ? q.n : pl[s + 'leg'][t],
          false,
        );
        set('upperleg01' + x, b1);
        set('lowerleg01' + x, b2);
        set('foot' + x, mm(b2, M.cap(mm(M.T(b2), footRot(l.toe[t])), (free ? 62 : LIM.foot) * D2R)));
      }
      return GR;
    };
    for (let t = 0; t < T; t++) GRs.push(build(t));

    /* position: least squares on the image, then smoothed; depth more than the rest */
    let W3;
    const idx = Object.keys(KP).map(Number),
      low = new Set([17, 18, 19, 20]);
    function position() {
      const pel = [];
      for (let t = 0; t < T; t++) {
        const q = B.points(GRs[t], B.place(GRs[t], [0, 0, 0])).map(v => app(R, v));
        let A = [0, 0, 0, 0, 0, 0],
          y = [0, 0, 0];
        for (const k of idx) {
          const j = KP[k],
            w = (low.has(k) ? 0.4 : 1) / (0.5 + obs.U[t][j] / med) ** 2,
            a = (obs.P[t][j][0] - cam.cx) / cam.f,
            b = (obs.P[t][j][1] - cam.cy) / cam.f,
            [X, Y, Z] = q[k]; // X+tx = a (Z+tz)
          A[0] += w;
          A[2] -= w * a;
          A[3] += w;
          A[4] -= w * b;
          A[5] += w * (a * a + b * b);
          const e = a * Z - X,
            h = b * Z - Y;
          y[0] += w * e;
          y[1] += w * h;
          y[2] -= w * (a * e + b * h);
        }
        const den = A[5] - (A[2] * A[2]) / A[0] - (A[4] * A[4]) / A[3],
          tz = (y[2] - (A[2] * y[0]) / A[0] - (A[4] * y[1]) / A[3]) / den;
        pel.push([(y[0] - A[2] * tz) / A[0], (y[1] - A[4] * tz) / A[3], tz]);
      }
      const zm = pel.map((_, t) =>
          median(pel.slice(Math.max(0, t - Math.round(4 * s30)), t + Math.round(4 * s30) + 1).map(p => p[2])),
        ),
        zs = M.smooth(
          zm.map(z => [z]),
          zm.map(() => 1),
          3 * s30,
        ).map(v => v[0]);
      W3 = pel.map((p, t) => tapp(R, [(p[0] / p[2]) * zs[t], (p[1] / p[2]) * zs[t], zs[t]]));
      W3 = M.smooth(
        W3,
        W3.map(() => 1),
        1.0 * s30,
      );
    }
    position();

    /* limbs brought back onto the image: each joint keeps its depth and slides to where it is seen */
    const over = Array.from({ length: T }, () => ({})),
      seen = (t, j, z) =>
        tapp(R, [((obs.P[t][j][0] - cam.cx) / cam.f) * z, ((obs.P[t][j][1] - cam.cy) / cam.f) * z, z]);
    const own = {};
    // trust in the arm points
    for (const j of [16, 17, 18, 19, 20, 21]) own[j] = obs.U.map(u => clamp(1.4 - u[j] / med / 6, 0.15, 1));
    /* the shoulders rise and come forward with the punch: the collarbones follow the picture */
    function shoulders() {
      for (const [s, i, j] of [
        ['L', 5, 16],
        ['R', 6, 17],
      ]) {
        const x = '.' + s,
          D = GRs.map((G, t) => {
            const Gt = B.place(G, W3[t]),
              k = B.points(G, Gt)[i],
              c = B.joint(G, Gt, id('clavicle' + x)),
              a = B.joint(G, Gt, id('upperarm01' + x)),
              d = sub(seen(t, j, app(R, k)[2]), k);
            return [sub(a, c), add(sub(a, c), mul(d, 1.5 * own[j][t]))];
          });
        const L = M.steadyDirs(
          D.map(q => unit(q[1])),
          own[j],
          CL0 * s30,
          CL1 * s30,
          0.14 / s30,
        );
        for (let t = 0; t < T; t++) {
          const r0 = app(chestAt[t], sub(B.J[id('upperarm01' + x)], B.J[id('clavicle' + x)]));
          girdle[t][s] = M.cap(M.align(unit(r0), L[t]), LIM.girdle * D2R);
        }
      }
    }
    function onImage(share) {
      const U = { L: [], R: [] },
        kps = GRs.map((G, t) => B.points(G, B.place(G, W3[t])));
      for (const s of 'LR') {
        const L = s === 'L',
          J = L
            ? { arm: [5, 7, 9, 18, 20], leg: [11, 13, 15, 4, 7] }
            : { arm: [6, 8, 10, 19, 21], leg: [12, 14, 16, 5, 8] };
        for (const kind of ['arm', 'leg']) {
          const [a, b, c, jb, jc] = J[kind],
            h = H[s][kind],
            us = [],
            vs = [];
          kps.forEach((k, t) => {
            const conf = j => share * (own[j] ? own[j][t] : clamp(1.5 - obs.U[t][j] / med / 2.5, 0.1, 1)),
              pull = (i, j) => lerp(k[i], seen(t, j, app(R, k[i])[2]), conf(j));
            const u = unit(sub(pull(b, jb), k[a])),
              e = add(k[a], mul(u, h.l1));
            us.push(u);
            vs.push(unit(sub(pull(c, jc), e)));
          });
          const one = us.map((_, t) => (own[jc] ? own[jc][t] : 1)),
            sf = X =>
              kind === 'arm'
                ? M.steadyDirs(X, one, A2 * s30, 1.2 * s30, 0.16 / s30)
                : M.smooth(X, one, 1.2 * s30).map(unit),
            u2 = sf(us),
            v2 = sf(vs);
          const chest = kind === 'arm' ? chestAt : pelAt;
          pl[s + kind] =
            kind === 'arm' ? plane(u2, v2, t => app(chest[t], h.axu)) : plane(u2, v2, kneeAxis(s), KNEE);
          for (let t = 0; t < T; t++) over[t][s + kind] = { u: u2[t], v: v2[t], n: pl[s + kind][t] };
        }
      }
      for (let t = 0; t < T; t++) GRs[t] = build(t, over[t]);
    }
    for (let k = 0; k < 3; k++) {
      shoulders();
      for (let t = 0; t < T; t++) GRs[t] = build(t, over[t]);
      onImage(0.9);
      position();
    }

    /* floor: the lowest point of the feet defines it, then planted feet are held still by bending the legs */
    const feet = [15, 16, 17, 18, 19, 20, 21, 22],
      kpOf = t => B.points(GRs[t], B.place(GRs[t], W3[t])),
      sole = kp => Math.max(...feet.slice(2).map(k => kp[k][1]));
    let S = W3.map((_, t) => sole(kpOf(t)));
    let HC = median(S) + 0.005;
    if (!free) {
      const fix = M.smooth(
        S.map(v => [clamp(HC - v, -0.07, 0.07)]),
        S.map(() => 1),
        2.5 * s30,
      );
      W3 = W3.map((p, t) => [p[0], p[1] + fix[t][0], p[2]]);
    }
    /* stance: each foot is either planted (the ball of the foot does not move, the heel may turn and rise)
       or stepping from one place to the next */
    const goal = {},
      stance = {},
      px = cam.f / 1500,
      toe0 = { L: limb.L.toe, R: limb.R.toe };
    function stand() {
      for (const [s, ja, jt, jh, ka, kt, kh] of [
        ['L', 7, 27, 29, 15, 17, 21],
        ['R', 8, 30, 32, 16, 18, 22],
      ]) {
        const ra = r[ka],
          rt = r[kt],
          // ankle -> ball, foot at rest
          o = [rt[0] * 0.5 + r[kt + 2][0] * 0.5 - ra[0], (rt[1] - ra[1]) * 0.75, B.sole - ra[2]];
        /* motion on the picture, over 5 frames, of the steadier of ankle and toes; a doubtful point counts
           less */
        const speed = j =>
          obs.P.map((_, t) => {
            const a = Math.max(0, t - 2),
              b = Math.min(T - 1, t + 2);
            return (
              ((Math.hypot(obs.P[a][j][0] - obs.P[b][j][0], obs.P[a][j][1] - obs.P[b][j][1]) / (b - a)) *
                s30) /
              px /
              Math.max(1, obs.U[t][j] / med / 2)
            );
          });
        const va = speed(ja),
          vt = speed(jt),
          v = va.map((x, t) => Math.min(x, 0.5 * (x + vt[t]))),
          mv = v.map(x => x > 7);
        for (let t = 1; t < T; t++) if (mv[t - 1] && v[t] > 3.5) mv[t] = true;
        for (let t = T - 2; t >= 0; t--) if (mv[t + 1] && v[t] > 3.5) mv[t] = true;
        // feet out of the picture: guessed, so they only follow the body slowly
        if (obs.partial) mv.fill(false);
        const runs = () => {
          const L = [];
          for (let t = 0; t < T; t++) {
            if (t && mv[t] === mv[t - 1]) L[L.length - 1].b = t;
            else L.push({ a: t, b: t, mv: mv[t] });
          }
          return L;
        };
        for (const q of runs())
          if (!q.mv && q.b - q.a + 1 < 3 * s30 && q.a > 0 && q.b < T - 1)
            for (let t = q.a; t <= q.b; t++) mv[t] = true;
        /* direction of the foot: slow, flat when planted unless the heel is clearly up */
        const wt = obs.U.map(u => 1 / (0.5 + Math.max(u[jt], u[jh]) / med) ** 2),
          raw = M.smooth(toe0[s], wt, 2.5 * s30).map(unit),
          rise = raw.map(d => clamp(Math.asin(clamp(d[1], -1, 1)) / D2R - 18, 0, 40) * D2R);
        /* heading: heel and toes rest on the floor, so their place on the picture gives it; far more
           reliable than the depth guessed by the network */
        const onFloor = (t, x, y, h) => {
            const d = tapp(R, [(x - cam.cx) / cam.f, (y - cam.cy) / cam.f, 1]);
            return d[1] > 0.1 ? mul(d, (HC - h) / d[1]) : null;
          },
          LF = Math.hypot(r[kt][0] - r[kh][0], r[kt][1] - r[kh][1]);
        const head = raw.map((d, t) => {
          const P = obs.P[t],
            a = onFloor(t, P[jh][0], P[jh][1], 0.035 + LF * Math.sin(rise[t])),
            b = onFloor(t, (P[jt][0] + P[jt + 1][0]) / 2, (P[jt][1] + P[jt + 1][1]) / 2, 0.02),
            h = Math.hypot(d[0], d[2]) || 1e-6,
            n = [d[0] / h, 0, d[2] / h];
          if (!a || !b) return n;
          const v = [(b[0] - a[0]) / LF, 0, (b[2] - a[2]) / LF],
            l = len(v),
            k = l > 1.3 ? 1.3 / l : 1;
          return add(mul(v, k * FLOOR), mul(n, 1 - FLOOR));
        });
        const dir = M.smooth(
          head,
          wt.map((w, t) => w * (mv[t] ? 0.6 : 1)),
          3 * s30,
        ).map(unit);
        limb[s].toe = dir.map((d, t) => {
          const h = Math.hypot(d[0], d[2]) || 1e-6,
            c = Math.cos(rise[t]);
          return [(d[0] / h) * c, Math.sin(rise[t]), (d[2] / h) * c];
        });
        const arm = limb[s].toe.map(f => app(footRot(f), o));
        /* where the ball is: ankle seen at the depth of the body and at the height that the foot gives it */
        const kp = W3.map((_, t) => kpOf(t)[ka]),
          ball = kp.map((k, t) => {
            const y = HC - arm[t][1],
              q = seen(t, ja, app(R, k)[2]),
              d = unit(q),
              fl = d[1] > 0.15 ? mul(d, y / d[1]) : q,
              m = lerp(q, fl, 0.5);
            return [m[0] + arm[t][0], HC, m[2] + arm[t][2]];
          }),
          w = obs.U.map(u => 1 / (0.5 + u[ja] / med) ** 2);
        const place = q => {
          const L = [];
          for (let t = q.a; t <= q.b; t++) L.push(t);
          const c = [0, 2].map(i => median(L.map(t => ball[t][i])));
          return [c[0], HC, c[1]];
        };
        /* a move that comes back to the same place without going far is a detection error */
        for (let again = true; again;) {
          again = false;
          const L = runs();
          for (let i = 1; i < L.length - 1; i++)
            if (L[i].mv) {
              const A = place(L[i - 1]),
                C = place(L[i + 1]);
              if (len(sub(A, C)) < 0.06) {
                let far = 0;
                const S = M.smooth(ball, w, 1.2 * s30);
                for (let t = L[i].a; t <= L[i].b; t++)
                  far = Math.max(far, len(sub(S[t], A)) / Math.max(1, obs.U[t][ja] / med / 2));
                if (far < 0.1) {
                  for (let t = L[i].a; t <= L[i].b; t++) mv[t] = false;
                  again = true;
                  break;
                }
              }
            }
        }
        const L = runs(),
          at = Array(T),
          sb = M.smooth(ball, w, 1.3 * s30);
        L.forEach(q => {
          if (!q.mv) q.p = place(q);
        });
        L.forEach((q, i) => {
          const A = i ? L[i - 1].p : null,
            C = i < L.length - 1 ? L[i + 1].p : null,
            n = q.b - q.a + 2;
          for (let t = q.a; t <= q.b; t++) {
            if (!q.mv) {
              at[t] = q.p;
              continue;
            }
            const k = (t - q.a + 1) / n,
              e = k * k * (3 - 2 * k),
              dA = A ? sub(A, sb[q.a]) : null,
              dC = C ? sub(C, sb[q.b]) : null,
              fix = dA && dC ? lerp(dA, dC, e) : dA || dC || [0, 0, 0],
              x = add(sb[t], fix),
              far = A && C ? len(sub(A, C)) : 0.1;
            at[t] = [x[0], HC - Math.sin(Math.PI * k) * Math.min(0.035, 0.2 * far), x[2]];
          }
        });
        if (obs.partial)
          M.smooth(ball, w, 12 * s30).forEach((p, t) => {
            at[t] = p;
          });
        const gl = at.map((p, t) => sub(p, arm[t]));
        goal[s] = M.smooth(
          gl,
          gl.map(() => 1),
          0.5 * s30,
        );
        stance[s] = L;
      }
    }
    /* reach a point with a two-bone limb, keeping its bend plane */
    function reach(t, s, kind, target) {
      const GR = GRs[t],
        Gt = B.place(GR, W3[t]),
        h = H[s][kind],
        arm = kind === 'arm',
        root = B.joint(GR, Gt, id((arm ? 'upperarm01.' : 'upperleg01.') + s)),
        kp = B.points(GR, Gt);
      const a = kp[arm ? (s === 'L' ? 5 : 6) : s === 'L' ? 11 : 12],
        n0 = pl[s + kind][t];
      let d = sub(target, a),
        D = clamp(len(d), Math.abs(h.l1 - h.l2) * 1.05 + 0.02, (h.l1 + h.l2) * 0.998);
      d = unit(d);
      let n = unit(sub(n0, mul(d, dot(n0, d))));
      const ca = (h.l1 * h.l1 + D * D - h.l2 * h.l2) / (2 * h.l1 * D),
        u = app(M.rot(n, -Math.acos(clamp(ca, -1, 1))), d),
        knee = add(a, mul(u, h.l1)),
        v = unit(sub(add(a, mul(d, D)), knee));
      return { u, v, n };
    }
    const plant = () => {
      stand();
      /* the pelvis comes down (or up) until the knees bend as much as they are seen to bend */
      const down = W3.map((_, t) => {
        const Gt = B.place(GRs[t], W3[t]),
          kp = B.points(GRs[t], Gt);
        let e = 0;
        for (const [s, a, i, m, z] of [
          ['L', 11, 1, 4, 7],
          ['R', 12, 2, 5, 8],
        ]) {
          const j = obs.J[t],
            c = dot(unit(sub(j[m], j[i])), unit(sub(j[z], j[m]))),
            h = H[s].leg,
            want = Math.sqrt(h.l1 * h.l1 + h.l2 * h.l2 + 2 * h.l1 * h.l2 * clamp(c, 0.2, 0.995)),
            v = sub(goal[s][t], kp[a]);
          e += (0.5 * (len(v) - want)) / Math.max(0.6, v[1] / len(v));
        }
        return [clamp(e, -0.08, 0.08)];
      });
      const lift = median(down.map(v => v[0]));
      HC -= lift;
      down.forEach(v => {
        v[0] -= lift;
      });
      stand(); // same error at every instant: the floor was too low, not the pelvis
      M.smooth(
        down,
        down.map(() => 1),
        2.5 * s30,
      ).forEach((v, t) => {
        W3[t] = [W3[t][0], W3[t][1] + v[0], W3[t][2]];
      });
      const legs = t => {
        for (const s of 'LR') over[t][s + 'leg'] = reach(t, s, 'leg', goal[s][t]);
      };
      for (let k = 0; k < 2; k++)
        for (let t = 0; t < T; t++) {
          legs(t);
          GRs[t] = build(t, over[t]);
        }

      /* a planted foot never leaves its place: if the leg is too short, the pelvis gives way */
      for (let it = 0; it < 2; it++) {
        const dy = W3.map((_, t) => {
            let m = 0;
            const kp = B.points(GRs[t], B.place(GRs[t], W3[t]));
            for (const [s, a] of [
              ['L', 11],
              ['R', 12],
            ]) {
              const h = H[s].leg,
                v = sub(goal[s][t], kp[a]),
                ex = len(v) - (h.l1 + h.l2) * 0.992;
              if (ex > 0) m = Math.max(m, ex / Math.max(0.5, v[1] / len(v)));
            }
            return [m];
          }),
          up = dy.map((_, t) => [Math.max(...dy.slice(Math.max(0, t - 2), t + 3).map(v => v[0]))]);
        M.smooth(
          up,
          up.map(() => 1),
          1.5 * s30,
        ).forEach((v, t) => {
          W3[t] = [W3[t][0], W3[t][1] + v[0], W3[t][2]];
        });
        for (let k = 0; k < 2; k++)
          for (let t = 0; t < T; t++) {
            legs(t);
            GRs[t] = build(t, over[t]);
          }
      }
    };
    if (!free) plant();
    const steadyPos = (X, w) => {
      const A0 = M.smooth(X, w, S0 * s30),
        A1_ = M.smooth(X, w, S1 * s30),
        A = A0.map((p, t) => lerp(A1_[t], p, clamp((w[t] - 0.6) / 0.3, 0, 1))),
        B2 = M.smooth(X, w, 2 * s30),
        v = B2.map((_, t) => [(len(sub(B2[Math.min(T - 1, t + 1)], B2[Math.max(0, t - 1)])) / 2) * s30]),
        sp = M.smooth(
          v,
          v.map(() => 1),
          1.5 * s30,
        );
      return A.map((p, t) => {
        const k = clamp(sp[t][0] / V1 - 0.2, 0, 1);
        return lerp(B2[t], p, k * k * (3 - 2 * k));
      });
    };
    /* hands: closed loop on the picture, along the line of sight, as far as the arm can reach */
    for (let it = 0; it < 3; it++)
      for (const [s, i, a, j] of [
        ['L', 9, 5, 20],
        ['R', 10, 6, 21],
      ]) {
        const h = H[s].arm,
          D = GRs.map((G, t) => {
            const kp = B.points(G, B.place(G, W3[t])),
              J = obs.J[t],
              u = unit(sub(J[j - 2], J[j - 4])),
              v = unit(sub(J[j], J[j - 2])),
              o = kp[a];
            /* how far the arm is stretched comes from the bend of the elbow seen by the network; where,
               from the line of sight. Of the two points of that line at this distance, the one on the side
               given by the network */
            const reachD = Math.min(
                Math.sqrt(h.l1 * h.l1 + h.l2 * h.l2 + 2 * h.l1 * h.l2 * dot(u, v)),
                (h.l1 + h.l2) * 0.995,
              ),
              net = add(o, mul(unit(tapp(R, sub(J[j], J[j - 4]))), reachD)),
              d = unit(seen(t, j, 1)),
              m = dot(o, d),
              g2 = reachD * reachD - (dot(o, o) - m * m),
              e = g2 > 0 ? Math.sqrt(g2) : 0,
              n = dot(net, d),
              q = mul(d, clamp(n, m - e, m + e) === n ? (n > m ? m + e : m - e) : clamp(n, m - e, m + e));
            return sub(lerp(net, q, own[j][t]), kp[i]);
          });
        const kps = GRs.map((G, t) => B.points(G, B.place(G, W3[t]))),
          aim = kps.map((k, t) => add(k[i], D[t])),
          goalW = aim,
          je = j - 2;
        /* the elbow turns around the shoulder-wrist line towards where it is seen */
        const sw = kps.map((k, t) => {
          const d = unit(sub(goalW[t], k[a])),
            e = seen(t, je, app(R, k[i - 2])[2]);
          return add(mul(cross(unit(sub(e, k[a])), d), own[je][t]), mul(pl[s + 'arm'][t], 0.25));
        });
        pl[s + 'arm'] = M.smooth(sw, own[je], 1.5 * s30).map(unit);
        for (let t = 0; t < T; t++) {
          over[t][s + 'arm'] = reach(t, s, 'arm', goalW[t]);
          GRs[t] = build(t, over[t]);
        }
      }

    /* hands and elbows stay outside the trunk: ellipse in the chest frame */
    const guard = t => {
      const GR = GRs[t],
        Gt = B.place(GR, W3[t]),
        c = GR[id('spine01')],
        kp = B.points(GR, Gt),
        o = lerp(mul(add(kp[5], kp[6]), 0.5), mul(add(kp[11], kp[12]), 0.5), 0.45),
        top = B.k;
      let pen = 0;
      for (const [s, e, w] of [
        ['L', 7, 9],
        ['R', 8, 10],
      ]) {
        const ax = unit(sub(kp[w], kp[e])),
          gl = add(kp[w], mul(ax, 0.05)),
          q = tapp(c, sub(gl, o)),
          rx = 0.19 * top,
          ry = 0.165 * top,
          rr = Math.hypot(q[0] / rx, (q[1] + 0.0) / ry);
        if (rr < 1 && q[2] > -0.32 * top && q[2] < 0.3 * top) {
          const m = rr < 0.05 ? [0, -ry, q[2]] : [q[0] / rr, q[1] / rr, q[2]];
          pen = Math.max(pen, (1 - rr) * Math.min(rx, ry));
          const goalW = sub(add(o, app(c, m)), mul(ax, 0.05));
          over[t][s + 'arm'] = reach(t, s, 'arm', goalW);
        }
      }
      return pen;
    };
    /* continuous movement: the hand follows a smooth path relative to the shoulder. Local polynomials keep
       the height of the peaks, so a punch stays a punch.
       Across the line of sight the picture is sharp: short window. Along it, depth is guessed: longer
       window. A slow hand gets longer windows. The elbow turns around the shoulder-hand line without jumps */
    function local(X, w, h, order) {
      const n = X[0].length,
        H = Math.max(2, Math.round(h * s30));
      return X.map((_, t) => {
        const m = order + 1,
          A = Array.from({ length: m }, () => Array(m + n).fill(0));
        for (let k = Math.max(0, t - H); k <= Math.min(T - 1, t + H); k++) {
          const u = (k - t) / (H + 1),
            q = w[k] * (1 - Math.abs(u) ** 3) ** 3,
            p = [1, u, u * u, u * u * u];
          for (let i = 0; i < m; i++) {
            for (let j = 0; j < m; j++) A[i][j] += q * p[i] * p[j];
            for (let j = 0; j < n; j++) A[i][m + j] += q * p[i] * X[k][j];
          }
        }
        for (let i = 0; i < m; i++) A[i][i] += 1e-9;
        for (let i = 0; i < m; i++) {
          const d = A[i][i];
          for (let j = i; j < m + n; j++) A[i][j] /= d;
          for (let k = 0; k < m; k++)
            if (k !== i) {
              const f = A[k][i];
              for (let j = i; j < m + n; j++) A[k][j] -= f * A[i][j];
            }
        }
        return A[0].slice(m);
      });
    }
    function polish() {
      for (const [s, a, e, i, j] of [
        ['L', 5, 7, 9, 20],
        ['R', 6, 8, 10, 21],
      ]) {
        const kps = GRs.map((G, t) => B.points(G, B.place(G, W3[t]))),
          w = own[j],
          l1 = H[s].arm.l1;
        const ray = kps.map(k => unit(k[a])),
          q = kps.map(k => sub(k[i], k[a])),
          z = q.map((v, t) => [dot(v, ray[t])]),
          lat = q.map((v, t) => sub(v, mul(ray[t], z[t][0])));
        const slow = local(q, w, 5, 1),
          v = slow.map((_, t) => [
            (len(sub(slow[Math.min(T - 1, t + 1)], slow[Math.max(0, t - 1)])) / 2) * s30,
          ]),
          sp = M.smooth(
            v,
            v.map(() => 1),
            1.5 * s30,
          ).map(x => {
            const k = clamp(x[0] / PV - 0.3, 0, 1);
            return k * k * (3 - 2 * k);
          });
        const mix = (X, f, sl) => {
          const F = local(X, w, ...f),
            S = local(X, w, ...sl);
          return F.map((p, t) => p.map((x, n) => S[t][n] + (x - S[t][n]) * sp[t]));
        };
        const L2 = mix(lat, [PL, 2], [6, 1]),
          Z2 = mix(z, [PZ, 2], [8, 1]);
        const side = M.smooth(
          kps.map((k, t) => {
            const d = unit(q[t]),
              v = sub(k[e], k[a]);
            return mul(sub(v, mul(d, dot(v, d))), 1 / l1);
          }),
          own[j - 2],
          2.5 * s30,
        );
        /* how far the arm is out, from the bend of the elbow seen by the network: steady from one image to
           the next, it keeps the full stretch of a punch */
        const h = H[s].arm,
          out = mix(
            obs.J.map(J => {
              const u = unit(sub(J[j - 2], J[j - 4])),
                v = unit(sub(J[j], J[j - 2]));
              return [
                Math.min(
                  Math.sqrt(h.l1 * h.l1 + h.l2 * h.l2 + 2 * h.l1 * h.l2 * dot(u, v)),
                  (h.l1 + h.l2) * 0.995,
                ),
              ];
            }),
            [2, 2],
            [6, 1],
          );
        for (let t = 0; t < T; t++) {
          const g0 = add(L2[t], mul(ray[t], Z2[t][0])),
            n0 = len(g0) || 1e-6,
            g = mul(g0, (n0 + (out[t][0] - n0) * OUT) / n0),
            d = unit(g),
            v = sub(side[t], mul(d, dot(side[t], d)));
          if (len(v) > 0.02) pl[s + 'arm'][t] = unit(cross(v, d));
          const goalP = add(kps[t][a], g);
          let aim = goalP;
          for (let k = 0; k < 4; k++) {
            over[t][s + 'arm'] = reach(t, s, 'arm', aim);
            GRs[t] = build(t, over[t]);
            const r_ = sub(goalP, B.points(GRs[t], B.place(GRs[t], W3[t]))[i]);
            if (len(r_) < 0.004) break;
            aim = add(aim, r_);
          }
        }
      }
    }
    for (let t = 0; t < T; t++) {
      guard(t);
      GRs[t] = build(t, over[t]);
    }
    polish();

    const result = () => {
      const Gt = GRs.map((G, t) => B.place(G, W3[t]));
      return { stance, GR: GRs, Gt, kp: GRs.map((G, t) => B.points(G, Gt[t])), HC, B, stat };
    };
    /* pull the arm so that the wrist moves by delta (contact with the bag) */
    const nudge = (t, s, delta) => {
      const kp = B.points(GRs[t], B.place(GRs[t], W3[t])),
        w = kp[s === 'L' ? 9 : 10];
      over[t][s + 'arm'] = reach(t, s, 'arm', add(w, delta));
      GRs[t] = build(t, over[t]);
    };
    /* arm at one instant: shoulder, elbow, wrist, lengths; and the arm put with the wrist at w, the elbow
       on the side of v */
    const armAt = (t, s) => {
      const k = B.points(GRs[t], B.place(GRs[t], W3[t])),
        i = s === 'L' ? 0 : 1,
        h = H[s].arm;
      return { a: k[5 + i], e: k[7 + i], w: k[9 + i], l1: h.l1, l2: h.l2 };
    };
    const setArm = (t, s, w, v) => {
      const i = s === 'L' ? 9 : 10;
      let aim = w;
      for (let k = 0; k < 4; k++) {
        const a = armAt(t, s).a,
          d = unit(sub(aim, a)),
          q = sub(v, mul(d, dot(v, d)));
        if (len(q) > 1e-4) pl[s + 'arm'][t] = unit(cross(q, d));
        over[t][s + 'arm'] = reach(t, s, 'arm', aim);
        GRs[t] = build(t, over[t]);
        const r_ = sub(w, B.points(GRs[t], B.place(GRs[t], W3[t]))[i]);
        if (len(r_) < 0.002) break;
        aim = add(aim, mul(r_, 0.9));
      }
    };
    /* the shoulder goes with the punch: collarbone turned so that the shoulder moves by m */
    const advance = (t, s, m) => {
      const x = '.' + s,
        G = GRs[t],
        Gt = B.place(G, W3[t]),
        r = sub(B.joint(G, Gt, id('upperarm01' + x)), B.joint(G, Gt, id('clavicle' + x))),
        old = girdle[t][s];
      const q = M.align(unit(r), unit(add(r, m)));
      girdle[t][s] = old ? mm(q, old) : q;
      GRs[t] = build(t, over[t]);
    };
    /* running: hips at a given place, floor at 0; then each ankle and foot at theirs. room: how much too
       short the leg is, m */
    const setHips = f => {
      HC = 0;
      W3 = W3.map((_, t) => f(t));
    };
    const room = (t, s, w) => {
      const kp = B.points(GRs[t], B.place(GRs[t], W3[t])),
        h = H[s].leg;
      return len(sub(w, kp[s === 'L' ? 11 : 12])) - (h.l1 + h.l2) * 0.99;
    };
    const setLeg = (t, s, w, dir) => {
      limb[s].toe[t] = dir;
      let aim = w;
      for (let k = 0; k < 4; k++) {
        over[t][s + 'leg'] = reach(t, s, 'leg', aim);
        GRs[t] = build(t, over[t]);
        const e = sub(w, B.points(GRs[t], B.place(GRs[t], W3[t]))[s === 'L' ? 15 : 16]);
        if (len(e) < 0.002) break;
        aim = add(aim, mul(e, 0.9));
      }
    };
    return { setHips, room, setLeg, result, nudge, polish, armAt, setArm, advance, KP };
  }
  g.Solve = {
    solve,
    scale,
    Body,
    KP,
    tune: (a, b) => {
      A1 = a;
      A2 = b;
    },
  };
})(typeof window !== 'undefined' ? window : globalThis);
