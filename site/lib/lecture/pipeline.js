/* From tracked frames to the data of the 3D viewer.
   in: {W,H,f,fps, height, sex, obs:[{P,J,U}] seen by the first camera, tilt, roll,
   bag:null|{hook,top,bottom:[px],width, swing[T] rad}, onsets[s], impacts:null|[{t,hand,kind}], look} */
(function (g) {
  const M = g.M3,
    { add, mul, app, tapp, median } = M;
  const BALL_R = 0.092; // radius of the usual balls on a pole, m
  function run(q) {
    g.Boxing.hands(!!q.bare);
    const asset = q.shape ? g.Shape.apply(g.BODY[q.sex], q.shape) : g.BODY[q.sex];
    const { W, H, f, fps } = q,
      T = q.obs.length,
      R = g.Scene.camera(q.tilt, q.roll),
      cam = { f, cx: W / 2, cy: H / 2, R },
      obs = { P: q.obs.map(o => o.P), J: q.obs.map(o => o.J), U: q.obs.map(o => o.U) };
    /* what the picture shows: legs, hips, and each hand at each instant */
    const inside = (p, m = 0) => p[0] > -m * W && p[0] < (1 + m) * W && p[1] > -m * H && p[1] < (1 + m) * H,
      share = L => q.obs.filter(o => L.every(j => inside(o.P[j], 0.02))).length / T,
      legs = share([7, 8]) > 0.3 || share([7]) > 0.6 || share([8]) > 0.6,
      hips = share([1, 2]) > 0.5;
    obs.partial = !legs;
    obs.med = g.Solve.scale(obs);
    const S = g.Solve.solve(asset, q.height, obs, cam, fps);
    let r = S.result(),
      bag = null,
      k = 1,
      hd = null,
      swingOf = null;
    if (q.bag && !q.bag.ball) {
      const b = q.bag,
        z = median(r.kp.map(p => app(R, mul(add(p[11], p[12]), 0.5))[2])) * 1.12,
        ray = p => {
          const d = tapp(R, [(p[0] - W / 2) / f, (p[1] - H / 2) / f, 1]);
          return mul(d, z / d[2]);
        },
        r0 = Math.hypot(b.top[0] - b.hook[0], b.top[1] - b.hook[1]),
        r1 = Math.hypot(b.bottom[0] - b.hook[0], b.bottom[1] - b.hook[1]),
        hook = ray(b.hook),
        m = app(R, hook)[2] / f;
      const lean = L => L.map(a => M.unit(tapp(R, [Math.sin(a), Math.cos(a), 0])));
      /* punches are looked for on the bag as seen; contact and display use the bag that swings as a
         pendulum */
      swingOf = g.Swing.bag(b.swing, fps);
      swingOf.u = lean(swingOf.X[0]);
      bag = { hook, u: lean(b.swing), s0: r0 * m, s1: r1 * m, r: (b.width / 2) * m };
    }
    const med = obs.med,
      vis = obs.U.map((u, t) =>
        [20, 21].map(j => (inside(obs.P[t][j]) ? Math.max(0, Math.min(1, 1.5 - u[j] / med / 4)) : 0)),
      );
    const hiddenBy = kps => {
      const px = v => {
        const c = app(R, v);
        return [c[0] / c[2], c[1] / c[2], c[2]];
      };
      return kps.map(K => {
        const [a, b, c, d] = [5, 6, 12, 11].map(i => px(K[i])),
          mid = a.map((_, i) => (a[i] + b[i] + c[i] + d[i]) / 4),
          Q = [a, b, c, d].map(p => [mid[0] + 1.2 * (p[0] - mid[0]), mid[1] + 1.2 * (p[1] - mid[1])]);
        return [0, 1].map(j => {
          const w = px(K[9 + j]);
          let z = 0;
          for (let i = 0; i < 4; i++) {
            const p = Q[i],
              q = Q[(i + 1) % 4];
            if (p[1] > w[1] !== q[1] > w[1] && w[0] < p[0] + ((w[1] - p[1]) / (q[1] - p[1])) * (q[0] - p[0]))
              z ^= 1;
          }
          return !!z && w[2] > mid[2] + 0.08;
        });
      });
    };
    const calm = () => g.Boxing.calm(S, obs, hits, fps, hiddenBy(S.result().kp));
    let hits;
    const given =
      q.impacts && q.impacts.map(e => ({ ...e, frame: Math.min(T - 1, Math.round(e.t * fps)), sure: true }));
    /* ball on a pole: punches read on its rebounds; its distance is the one of the gloves that hit it */
    let ball = null;
    if (q.bag && q.bag.ball) {
      const b = q.bag.track,
        mid = r.kp.map(p => mul(add(p[5], p[6]), 0.5)),
        W0 = v => mul(tapp(R, v), BALL_R);
      {
        const x0 = b.rest.map(v => 0.35 * v),
          L = b.L * BALL_R,
          up = Math.sqrt(1 - x0[0] ** 2 - x0[1] ** 2);
        /* at rest the pole stands upright: that is where the foot is; struck again and again the ball
           never comes back to it, so the fit only moves it a little */
        ball = {
          px: b.px,
          size: b.size,
          seen: b.seen,
          kick: b.kick,
          p: b.p.map(v => v - x0[0]),
          q: b.q.map(v => v - x0[1]),
          at: b.X.map(W0),
          foot: add(W0(b.F), [x0[0] * L, (1 - up) * L, x0[1] * L]),
          L,
        };
      }
      const d = [0, 2].map(i => median(ball.at.map((x, t) => x[i] - mid[t][i]))),
        l = Math.hypot(...d) || 1;
      ball.dir = d.map(v => v / l);
    }
    if (ball) {
      hits = given || g.Boxing.ballHits(r.kp, fps, ball, obs, q.onsets || []);
      /* the ball is exactly where the picture shows it; its size gives its distance, the arms that hit it
         correct it a little */
      const put = k => {
          const hook = mul(ball.foot, k),
            at = ball.at.map(p => mul(p, k)),
            L = ball.L * k;
          return {
            hook,
            at,
            u: at.map(p => mul(add(p, mul(hook, -1)), 1 / L)),
            s0: L,
            s1: L,
            r: BALL_R * k,
            seen: ball.seen,
          };
        },
        ks = [];
      for (let q = 0.84; q <= 1.341; q += 0.02) ks.push(q);
      bag = put(g.Boxing.fitDistance(S, put, ks, hits));
      calm();
      bag = g.Ecart.ball(S.result().kp, bag, hits, fps);
      hd = g.Boxing.contact(S, bag, 1, hits, fps);
      r = S.result();
      /* the arms have moved: once more, with the fists */
      bag = g.Ecart.ball(r.kp, bag, hits, fps, g.Boxing.tips(r.kp, hd));
    } else if (given) hits = given;
    else {
      hits = g.Boxing.find(r.kp, fps, bag, 1, q.onsets || [], vis, obs);
    }
    if (bag && !ball) {
      k = g.Boxing.bagScale(r.kp, bag, hits);
      if (!given) {
        hits = g.Boxing.find(r.kp, fps, bag, k, q.onsets || [], vis, obs);
        k = g.Boxing.bagScale(r.kp, bag, hits);
      }
      bag.u = swingOf.u;
      const k0 = k,
        far = q => ({ ...bag, hook: mul(bag.hook, q), s0: bag.s0 * q, s1: bag.s1 * q, r: bag.r * q }),
        ks = [];
      for (let q = 0.86; q <= 1.141; q += 0.02) ks.push(q);
      {
        const q = g.Swing.depth(
          swingOf,
          hits
            .filter(h => 'LR'.includes(h.hand))
            .map(h => {
              const c = add(mul(bag.hook, k), mul(bag.u[h.frame], ((bag.s0 + bag.s1) / 2) * k)),
                d = add(c, mul(r.kp[h.frame]['LR'.indexOf(h.hand) + 5], -1)),
                n = Math.hypot(d[0], d[2]) || 1;
              return { t: h.frame, across: d[0] / n, away: d[2] / n };
            }),
          fps,
        );
        bag.u = bag.u.map((u, t) => M.unit(add(u, tapp(R, [0, 0, q[t]]))));
      }
      k = k0 * g.Boxing.fitDistance(S, q => far(k0 * q), ks, hits);
      calm();
      hd = g.Boxing.contact(S, bag, k, hits, fps);
      r = S.result();
    }
    /* a fist behind the trunk is not seen, whatever the network says: neither judged by the coach nor
       shown as sure */
    if (!bag) {
      calm();
      r = S.result();
    }
    hiddenBy(r.kp).forEach((h, t) =>
      h.forEach((b, j) => {
        if (b) vis[t][j] = 0;
      }),
    );
    const kp = r.kp,
      HC = r.HC,
      G = hd
        ? kp.map((p, t) => [0, 1].map(j => add(p[9 + j], mul(hd[t][j], q.bare ? 0.065 : 0.09))))
        : g.Boxing.gloves(kp),
      sp = g.Boxing.speeds(G, fps),
      at = (s, t) => add(mul(bag.hook, k), mul(bag.u[t], s * k)),
      target = bag && kp.map((_, t) => at((bag.s0 + bag.s1) / 2, t)),
      coach = g.Boxing.coach(kp, hits, fps, target, vis, { legs, hips });
    /* ---- viewer axes: y up, floor at 0 */
    const conv = p => [p[0], HC - p[1], -p[2]],
      c3 = p => conv(p).map(v => Math.round(v * 1000) / 1000),
      nb = r.B.nb,
      bones = new Float32Array(T * nb * 12),
      mesh = asset.mesh,
      K = r.B.k;
    r.GR.forEach((GR, t) =>
      GR.forEach((m, b) => {
        const o = (t * nb + b) * 12;
        for (let i = 0; i < 9; i++) bones[o + i] = (i < 3 ? 1 : -1) * m[i] * K;
        const p = conv(r.Gt[t][b]);
        for (let i = 0; i < 3; i++) bones[o + 9 + i] = p[i];
      }),
    );
    const jt = n => t => r.B.joint(r.GR[t], r.Gt[t], r.B.id(n)),
      sp5 = ['spine05', 'spine03', 'spine01', 'neck01', 'head'].map(jt),
      err = [];
    kp.forEach((p, t) => {
      for (const i in g.Solve.KP) {
        if (i > 16) continue;
        const c = app(R, p[i]),
          o = obs.P[t][g.Solve.KP[i]];
        err.push(Math.hypot((f * c[0]) / c[2] + W / 2 - o[0], (f * c[1]) / c[2] + H / 2 - o[1]));
      }
    });
    const dirs = v => {
        const a = app([1, 0, 0, 0, -1, 0, 0, 0, -1], v);
        return a;
      },
      col = [M.col(M.T(R), 0), M.col(M.T(R), 1), M.col(M.T(R), 2)],
      name = { direct: 'direct', crochet: 'crochet', uppercut: 'uppercut' };
    return {
      hits,
      coach,
      legs,
      hips,
      HC,
      bagScale: k,
      reproj: median(err),
      clamped: r.stat.clamped,
      D: {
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
        hd: hd && hd.map(a => a.map(v => [v[0], -v[1], -v[2]].map(x => Math.round(x * 1e4) / 1e4))),
        hit: hits.map(p =>
          p.point
            ? {
                f: p.at,
                h: 'LR'.indexOf(p.hand),
                p: c3(p.point),
                n: [p.normal[0], -p.normal[1], -p.normal[2]],
              }
            : null,
        ),
        ball: !!ball,
        bare: !!q.bare,
        legs,
        bt: bag ? kp.map((_, t) => c3(at(bag.s0, t))) : null,
        bb: bag ? kp.map((_, t) => (ball ? c3(bag.hook) : c3(at(bag.s1, t)))) : null,
        br: bag ? bag.r * k : 0,
        hook: bag ? c3(mul(bag.hook, k)) : null,
        center: bag
          ? c3(mul(bag.hook, k))
          : c3(
              mul(
                kp.reduce((s, p) => add(s, add(p[11], p[12])), [0, 0, 0]),
                0.5 / T,
              ),
            ),
        S: sp.map(a => a.map(v => Math.round(v * 100) / 100)),
        vis,
        iou: null,
        imp: hits.map((p, i) => [
          p.t,
          p.hand === 'L' ? 'G' : 'D',
          name[p.kind] + (p.sure ? '' : ' (probable)'),
          p.sure ? 1 : 0,
          Math.round(
            10 *
              Math.max(
                ...sp
                  .slice(Math.max(0, p.frame - Math.trunc(0.17 * fps)), p.frame + 2)
                  .map(a => a['LR'.indexOf(p.hand)]),
              ),
          ) / 10,
        ]),
        coach,
        look: q.look,
        cam: {
          pos: [0, HC, 0],
          right: dirs(col[0]),
          up: mul(dirs(col[1]), -1),
          fwd: dirs(col[2]),
          fov: (2 * Math.atan(H / 2 / f) * 180) / Math.PI,
          aspect: W / H,
        },
      },
    };
  }
  g.Pipeline = { run };
})(typeof window !== 'undefined' ? window : globalThis);
