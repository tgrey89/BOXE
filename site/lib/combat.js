/* Two boxers driven by real captures. Combat(asset, meta, floats, rnd) -> { step(dt) -> events, F:
   fighters }. No screen here.
   A fighter always plays a piece of a real take. When a piece ends, the next one is searched among all the
   pictures: near the present pose, and doing what is wanted (come closer, go round, throw such a punch in
   half a second).
   Then: feet held on the floor, fist led to its target, dodge, guard and shock added on top. y up, m, s.
   Bones: rotation in the world [x, y, z, w]. */
(function (g) {
  const M = g.M3,
    { add, sub, mul, dot, cross, len, unit, lerp } = M,
    FPS = 30,
    clamp = (x, a, b) => Math.max(a, Math.min(b, x)),
    sm = x => {
      x = clamp(x, 0, 1);
      return x * x * (3 - 2 * x);
    },
    wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
  /* quaternions */
  const qm = (a, b) => [
      a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1],
      a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0],
      a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3],
      a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2],
    ],
    qc = a => [-a[0], -a[1], -a[2], a[3]],
    qn = a => {
      const l = Math.hypot(...a);
      return a.map(v => v / l);
    },
    qv = (q, v) => {
      const u = [q[0], q[1], q[2]],
        t = mul(cross(u, v), 2);
      return add(add(v, mul(t, q[3])), cross(u, t));
    },
    qa = (ax, a) => {
      const s = Math.sin(a / 2);
      return [ax[0] * s, ax[1] * s, ax[2] * s, Math.cos(a / 2)];
    },
    qy = a => [0, Math.sin(a / 2), 0, Math.cos(a / 2)],
    slerp = (a, b, t) => {
      let d = a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3],
        s = 1;
      if (d < 0) {
        d = -d;
        s = -1;
      }
      if (d > 0.9995) return qn(a.map((v, i) => v + (s * b[i] - v) * t));
      const o = Math.acos(d),
        k = Math.sin(o),
        p = Math.sin((1 - t) * o) / k,
        q = (s * Math.sin(t * o)) / k;
      return a.map((v, i) => p * v + q * b[i]);
    },
    between = (a, b) => {
      const c = cross(a, b),
        w = 1 + dot(a, b);
      return w < 1e-6 ? [1, 0, 0, 0] : qn([...c, w]);
    },
    I = [0, 0, 0, 1];
  const B = {
    spine: [1, 2, 3],
    neck: [4, 5, 6],
    arm: [
      [8, 9, 10],
      [15, 16, 17],
    ],
    leg: [
      [11, 12, 13],
      [18, 19, 20],
    ],
    head: 6,
  };
  /* the other boxer against a person: pause between two attacks, speed of the start of his first punch,
     longest series, share of the punches he would have taken and that he stops, weight of his punches and
     of the punches he takes, eye for an open guard, speed at which he gets his breath back. Set on
     simulated fights (outils/combat/niveaux.js) */
  const LEVELS = [
    { wait: 1, warn: 0.5, series: 3.2, save: 0, hard: 0.7, soft: 0.85, eye: 0, lungs: 1, mind: 0.25 },
    {
      wait: 0.75,
      warn: 0.58,
      series: 3.5,
      save: 0.2,
      hard: 0.7,
      soft: 0.56,
      eye: 0.3,
      lungs: 1.5,
      mind: 0.55,
    },
    { wait: 0.5, warn: 0.7, series: 4, save: 0.4, hard: 0.8, soft: 0.44, eye: 0.6, lungs: 1.8, mind: 0.8 },
    { wait: 0.3, warn: 0.85, series: 5, save: 0.6, hard: 1, soft: 0.38, eye: 1, lungs: 2.2, mind: 1 },
  ];
  function Combat(asset, meta, X, rnd = Math.random, opt = {}) {
    const lv = LEVELS[opt.level || 0],
      nb = asset.bones.length,
      W = 4 * nb + 3,
      K = meta.height / asset.height,
      Jn = asset.joint.map(p => mul(p, K)),
      Pr = mul(add(asset.rest[11], asset.rest[12]), 0.5 * K),
      par = asset.parent,
      HEAD = mul(asset.rest[0], K),
      FIST = asset.mesh.gl.map(h => mul(add(h.p, mul(h.d, 0.09)), K));
    const place = (q, root) => {
        const G = [sub(root, qv(q[0], Pr))];
        for (let i = 1; i < nb; i++) {
          const p = par[i];
          G[i] = sub(add(G[p], qv(q[p], Jn[i])), qv(q[i], Jn[i]));
        }
        return G;
      },
      at = (q, G, b, v) => add(qv(q[b], v), G[b]),
      joint = (q, G, b) => at(q, G, b, Jn[b]),
      fistOf = (q, G, h) => at(q, G, B.arm[h][2] - 1, FIST[h]);
    /* the face, seen from its owner: left eye, right eye, nose, mouth, left cheek, right cheek */
    const ZONE = [
      [0.034, -0.138, 0.893],
      [-0.034, -0.138, 0.893],
      [0, -0.158, 0.862],
      [0, -0.147, 0.832],
      [0.05, -0.112, 0.858],
      [-0.05, -0.112, 0.858],
    ].map(p => mul(p, K));
    const kids = Array.from({ length: nb }, (_, b) => {
        const o = [b];
        for (let i = b + 1; i < nb; i++) if (o.includes(par[i])) o.push(i);
        return o;
      }),
      turn = (q, b, d) => {
        for (const i of kids[b]) q[i] = qm(d, q[i]);
      };
    /* ---- the library: what each picture looks like, seen from the way the boxer faces ---- */
    const lib = [];
    meta.takes.forEach((tk, k) => {
      const rd = t => {
          const o = tk.at + t * W,
            q = [];
          for (let b = 0; b < nb; b++)
            q.push([X[o + 4 * b], X[o + 4 * b + 1], X[o + 4 * b + 2], X[o + 4 * b + 3]]);
          return { q, r: [X[o + 4 * nb], X[o + 4 * nb + 1], X[o + 4 * nb + 2]] };
        },
        S = [];
      for (let t = 0; t < tk.T; t++) {
        const s = rd(t),
          G = place(s.q, s.r),
          v = sub(joint(s.q, G, 11), joint(s.q, G, 18));
        s.hip = Math.atan2(-v[2], v[0]);
        s.p = [
          fistOf(s.q, G, 0),
          fistOf(s.q, G, 1),
          joint(s.q, G, 13),
          joint(s.q, G, 20),
          at(s.q, G, 6, HEAD),
        ].map(p => sub(p, [s.r[0], 0, s.r[2]]));
        S.push(s);
      }
      /* hip: way the belly looks, atan2(x, z). The boxer stands sideways: the target is where the straight
         punches go */
      for (let t = 1; t < tk.T; t++) S[t].hip = S[t - 1].hip + wrap(S[t].hip - S[t - 1].hip);
      const off = tk.punch
          .filter(p => p.k === 'd')
          .map(p => {
            const s = S[p.f],
              G = place(s.q, s.r),
              d = sub(s.p[p.h], sub(joint(s.q, G, 3), [s.r[0], 0, s.r[2]])),
              a = Math.max(0, p.f - 14);
            return wrap(Math.atan2(d[0], d[2]) - S[a].hip);
          }),
        o = M.median(off),
        h = M.smooth(
          S.map(s => [s.hip]),
          S.map(() => 1),
          12,
        );
      S.forEach((s, t) => {
        s.face = h[t][0] + o;
      });
      S.forEach((s, t) => {
        const a = S[Math.max(0, t - 1)],
          b = S[Math.min(tk.T - 1, t + 1)],
          c = S[Math.min(tk.T - 1, t + 15)],
          I_ = qy(-s.face);
        s.feat = [
          ...s.p.map(p => qv(I_, p)),
          ...[0, 1, 2, 3].map(i => mul(qv(I_, sub(add(b.p[i], b.r), add(a.p[i], a.r))), 1.2)),
        ];
        s.go = mul(qv(I_, [c.r[0] - s.r[0], 0, c.r[2] - s.r[2]]), 2);
        s.turn = 2 * wrap(c.face - s.face);
        s.next = tk.punch.find(p => p.f >= t);
        s.last = [...tk.punch].reverse().find(p => p.f < t);
        s.k = k;
        s.t = t;
        s.low = [2, 3].map(
          i =>
            (Math.hypot(b.p[i][0] + b.r[0] - a.p[i][0] - a.r[0], b.p[i][2] + b.r[2] - a.p[i][2] - a.r[2]) *
              FPS) /
            2,
        );
        s.foot = [2, 3].map(i => {
          const sp =
            (Math.hypot(b.p[i][0] + b.r[0] - a.p[i][0] - a.r[0], b.p[i][2] + b.r[2] - a.p[i][2] - a.r[2]) *
              FPS) /
            2;
          return (
            sp < 0.45 &&
            s.p[i][1] < Math.min(...S.slice(Math.max(0, t - 30), t + 30).map(q => q.p[i][1])) + 0.05
          );
        });
      });
      lib.push(S);
    });
    const all = lib.flat(),
      left = meta.takes.map((_, k) => M.median(lib[k].map(s => s.feat[2][2] - s.feat[3][2])) > 0);
    const F = [0, 1].map(i => ({
      i,
      k: 0,
      t: 40,
      pos: [0, 0, i ? 0.75 : -0.75],
      yaw: 0,
      blend: null,
      plan: null,
      wait: 0.3 + 0.5 * rnd(),
      hp: 100,
      wind: g.Souffle(),
      breath: 1,
      face: ZONE.map(() => ({ swell: 0, bruise: 0, blood: 0, flow: 0 })),
      stain: 0,
      gloves: 0,
      off: [
        [0, 0, 0],
        [0, 0, 0],
      ],
      gap: [{}, {}],
      mv: { p: [0, 0, 0], v: [0, 0, 0], to: [0, 0, 0], t: 0 },
      shock: [
        [0, 0, 0],
        [0, 0, 0],
      ],
      sink: [0, 0],
      lock: [null, null],
      slide: [
        [0, 0, 0],
        [0, 0, 0],
      ],
      ex: null,
      hold: 0,
      done: new Set(),
      side: rnd() < 0.5 ? 1 : -1,
      sideT: 2,
      stat: { hit: 0, block: 0, miss: 0, thrown: 0 },
    }));
    /* boxer 0 may be led by a person: opt.human = Joueur() */
    if (opt.human) Object.assign(F[0], { human: opt.human, hits: [], see: null });
    /* and the other one then thinks: adversaire.js */
    const ad = opt.human ? g.Adversaire(opt.style, lv, rnd) : null;
    const rootAt = (k, t) => {
        const S = lib[k],
          a = S[Math.min(S.length - 1, Math.floor(t))],
          b = S[Math.min(S.length - 1, Math.floor(t) + 1)],
          u = t - Math.floor(t);
        return [a.r[0] + (b.r[0] - a.r[0]) * u, 0, a.r[2] + (b.r[2] - a.r[2]) * u];
      },
      cur = f => lib[f.k][Math.min(lib[f.k].length - 1, Math.floor(f.t))],
      dirTo = (a, b) => Math.atan2(b.pos[0] - a.pos[0], b.pos[2] - a.pos[2]),
      dist = () => Math.hypot(F[0].pos[0] - F[1].pos[0], F[0].pos[2] - F[1].pos[2]);
    /* the pose of the take, between two pictures, turned towards the opponent */
    const raw = f => {
      const S = lib[f.k],
        a = S[Math.min(S.length - 1, Math.floor(f.t))],
        b = S[Math.min(S.length - 1, Math.floor(f.t) + 1)],
        u = f.t - Math.floor(f.t),
        Y = qy(f.yaw);
      return { q: a.q.map((v, i) => qm(Y, slerp(v, b.q[i], u))), y: a.r[1] + (b.r[1] - a.r[1]) * u };
    };
    F.forEach(f => {
      f.yaw = wrap(dirTo(f, F[1 - f.i]) - cur(f).face);
    });
    /* the pose that was there melts away */
    function jump(f, s) {
      const o = f.out0 || raw(f);
      f.k = s.k;
      f.t = s.t;
      f.yaw = wrap(dirTo(f, F[1 - f.i]) - s.face);
      const n = raw(f);
      f.blend = {
        q: o.q.map((v, i) => {
          const d = qm(v, qc(n.q[i]));
          return d[3] < 0 ? d.map(x => -x) : d;
        }),
        y: o.y - n.y,
        a: 0,
      };
    }
    function search(f, cost) {
      const h = cur(f);
      let best = null,
        bc = 1e9;
      for (const s of all) {
        if (s.t < 4 || s.t > lib[s.k].length - 50) continue;
        let c = cost(s);
        if (c >= bc) continue;
        for (let i = 0; i < 9 && c < bc; i++) {
          const d = sub(s.feat[i], h.feat[i]);
          c += (i < 4 ? 2.2 : 1) * dot(d, d);
        }
        if (s.k === f.k && Math.abs(s.t - f.t) < 25) c += 0.5;
        for (const q of f.past || []) if (q.k === s.k && Math.abs(q.t - s.t) < 30) c += 0.25;
        if (c < bc) {
          bc = c;
          best = s;
        }
      }
      if (best) {
        jump(f, best);
        f.past = [{ k: best.k, t: best.t }, ...(f.past || [])].slice(0, 6);
      }
      return best;
    }
    /* fist of the punch s.next from the feet, seen from the facing */
    const reach = p => {
      const s = lib[p.k][p.f];
      return s.reach || (s.reach = qv(qy(-s.face), s.p[p.h]));
    };
    function walk(f, d) {
      const o = F[1 - f.i];
      f.sideT -= 0.5;
      if (f.sideT < 0) {
        f.side = -f.side;
        f.sideT = 2 + 4 * rnd();
      }
      const out = Math.hypot(...f.pos),
        want = [0, 0, clamp((d - (f.keep || 1.3)) * 2, -0.9, 0.8)];
      let sd = f.human
        ? /* his real step to the side, nothing else */ f.see && Math.abs(f.see.step) > 0.12
          ? clamp(f.see.step * 2.6, -0.85, 0.85)
          : 0
        : f.side * (ad ? ad.style.side : 0.35);
      /* near the ropes: towards the middle */
      if (out > (f.human ? 1.9 : 1.5)) {
        const c = qv(qy(-dirTo(f, o)), mul(f.pos, -1 / out));
        sd = 0.6 * Math.sign(c[0]);
      }
      want[0] = sd;
      f.plan = { kind: 'walk', end: f.human ? 0.3 : 0.5 + 0.5 * rnd() };
      search(f, s => {
        const n = s.next ? s.next.f - s.t : 99,
          l = s.last ? s.t - s.last.f : 99;
        if (n < 26 || l < 8) return 1e9;
        const v = sub(s.go, want);
        return 0.55 * (v[0] * v[0] + v[2] * v[2]) + 0.02 * s.turn * s.turn;
      });
    }
    function attack(f, d) {
      const o = F[1 - f.i],
        r = rnd(),
        idea = o.human ? ad.plan() : null,
        kind = idea ? idea.kind : r < 0.62 ? 'd' : r < 0.86 ? 'c' : 'u';
      const s = search(f, s => {
        const p = s.next;
        if (!p || !left[s.k]) return 1e9;
        const n = p.f - s.t;
        if (n < 11 || n > 19) return 1e9;
        if (s.last && s.t - s.last.f < 5) return 1e9;
        const e = lib[s.k][p.f],
          go = qv(qy(-s.face), sub(e.r, s.r)),
          q = reach({ ...p, k: s.k }),
          gap = d - (q[2] + go[2]) - 0.1;
        return (
          (p.k === kind ? 0 : idea ? idea.sure : 0.25) +
          (idea && idea.h !== null && p.h !== idea.h ? 0.15 : 0) +
          2.2 * gap * gap +
          (Math.abs(gap) > 0.45 ? 0.6 : 0) +
          Math.abs(q[0]) * 0.3
        );
      });
      if (!s) return;
      /* how many punches of the real series are kept */
      const S = meta.takes[s.k].punch,
        i0 = S.findIndex(p => p.f >= s.t),
        n = idea ? idea.n : 1 + Math.floor(rnd() * 3.2),
        L = [S[i0]];
      while (L.length < n && S[i0 + L.length] && S[i0 + L.length].f - L[L.length - 1].f < 26)
        L.push(S[i0 + L.length]);
      f.plan = {
        kind: 'attack',
        L: L.map(p => ({ ...p, k_: p.k, k: s.k, state: 0 })),
        stop: L[L.length - 1].f + 9,
      };
      f.breath -= 0.11 * L.length;
      /* he aims at the head as it was when he left */
      if (o.human && o.G) f.plan.L[0].aim = own(f, o);
      if (idea) {
        f.plan.L[0].from_ = o.nz || 0;
        for (const p of f.plan.L) p.pow = (0.8 + 0.4 * rnd()) * ad.style.pow;
        ad.left((f.plan.stop - s.t) / FPS);
      }
    }
    /* where the head is on his own feet, seen by the other: [side, height] */
    const own = (f, o) => {
      const a = dirTo(f, o),
        p = at(o.q, o.G, 6, HEAD);
      return [(p[0] - o.pos[0]) * Math.cos(a) - (p[2] - o.pos[2]) * Math.sin(a), p[1]];
    };
    /* what the other does against a punch that arrives */
    function answer(o, p) {
      if (o.human) return 'auto';
      if (!F[1 - o.i].human) return plain(o, p);
      /* his punch was just dodged: open */
      if (p.open) return 'hit';
      const dg = ad.style.dodge,
        a = plain(o, p),
        soft_ = a === 'slip' || a === 'roll' || a === 'pull';
      if (soft_ && rnd() > dg) return 'block';
      if (a !== 'hit') return a;
      if (o.wind.dazed) return a;
      const r = rnd(),
        all = ad.save(p.known || 0);
      if (r > all) return a;
      p.read = r > all - (p.known || 0);
      return p.k_ === 'd' && !o.ex && rnd() < 0.4 * dg
        ? 'slip'
        : p.k_ === 'c' && !o.ex && rnd() < 0.25 * dg
          ? 'roll'
          : 'block';
    }
    function plain(o, p) {
      const r = rnd(),
        busy = o.plan && o.plan.kind === 'attack' && o.plan.L.some(q => q.state < 2 && q.f - o.t < 12);
      if (busy) return 'hit';
      if (o.ex && o.ex.kind !== 'block') return r < 0.7 ? 'hit' : 'block';
      return p.k_ === 'd'
        ? r < 0.22
          ? 'slip'
          : r < 0.34
            ? 'pull'
            : r < 0.64
              ? 'block'
              : 'hit'
        : p.k_ === 'c'
          ? r < 0.24
            ? 'roll'
            : r < 0.62
              ? 'block'
              : 'hit'
          : r < 0.5
            ? 'block'
            : 'hit';
    }
    /* two bones led so that the end reaches a point */
    function ik(q, root, bones, goal, w, end) {
      const [a, b, c] = bones;
      let G = place(q, root);
      const A = joint(q, G, a),
        E = joint(q, G, b),
        H = end ? end(q, G) : joint(q, G, c),
        T = lerp(H, goal, w),
        l1 = len(sub(E, A)),
        l2 = len(sub(H, E)),
        d = clamp(len(sub(T, A)), Math.abs(l1 - l2) + 0.02, l1 + l2 - 0.004),
        tdir = unit(sub(T, A)),
        hd = unit(sub(H, A));
      let n = cross(sub(E, A), sub(H, E));
      if (len(n) < 1e-5) n = [1, 0, 0];
      n = unit(n);
      const now = Math.acos(clamp(dot(unit(sub(E, A)), hd), -1, 1)),
        a1 = Math.acos(clamp((l1 * l1 + d * d - l2 * l2) / (2 * l1 * d), -1, 1)),
        keep = q[c];
      turn(q, a, qa(n, now - a1));
      G = place(q, root);
      {
        const E2 = joint(q, G, b),
          H2 = end ? end(q, G) : joint(q, G, c),
          dir = unit(add(mul(hd, 0), unit(sub(add(A, mul(hd, d)), E2))));
        turn(q, b, between(unit(sub(H2, E2)), dir));
      }
      turn(q, a, between(hd, tdir));
      if (!end) q[c] = keep;
      return q;
    }
    function step(dt) {
      const n = Math.max(1, Math.ceil(dt * 119)),
        ev = [];
      for (let i = 0; i < n; i++) ev.push(...move(dt / n));
      return ev;
    }
    function move(dt) {
      const ev = [],
        d = dist(),
        gap = d;
      if (ad) ad.tick(dt, F[1].wind, F[0].wind);
      for (const f of F) {
        const o = F[1 - f.i],
          r0 = rootAt(f.k, f.t);
        f.wait -= dt;
        f.breath = Math.min(1, f.breath + (0.09 * dt) / (o.human ? ad.pace() : 1));
        {
          const was = f.wind.dazed;
          f.wind.rest(dt * (F[1 - f.i].human ? lv.lungs : 1));
          if (was !== !!f.tired) {
            f.tired = was;
            ev.push({ type: was ? 'tired' : 'back', by: f.i });
          }
        }
        if (f.fall) {
          f.fall.a += dt;
          continue;
        }
        /* against a person: the start of the first punch is slowed down, it must be seen coming */
        f.slow =
          o.human && f.plan && f.plan.kind === 'attack' && f.plan.L[0].state < 2 && f.plan.L[0].f - f.t > 5
            ? opt.warn || lv.warn * ad.style.warn
            : 1;
        f.t += dt * FPS * f.slow;
        const S = lib[f.k],
          s1 = cur(f);
        f.pos = add(f.pos, qv(qy(f.yaw), sub(rootAt(f.k, f.t), r0)));
        /* he keeps facing the other: the piece turns as a whole, slowly */
        f.yaw += clamp(wrap(dirTo(f, o) - s1.face - f.yaw), -2.4 * dt, 2.4 * dt);
        const p = f.plan;
        let over = !p || f.t > S.length - 6;
        const back = !!(o.human && p && p.kind === 'walk' && ad.due());
        if (p) {
          if (p.kind === 'walk') {
            p.end -= dt;
            over = over || p.end < 0 || back;
          } else over = over || f.t >= p.stop;
        }
        /* against a person, he keeps the distance of his style: his steps are lengthened a little */
        f.late = Math.max(0, (f.late || 0) - dt);
        if (o.human && p && p.kind === 'walk' && !(f.stun > 0) && !f.late)
          f.pos = add(
            f.pos,
            mul(
              [Math.sin(dirTo(f, o)), 0, Math.cos(dirTo(f, o))],
              clamp((d - (f.keep || 1.2)) * 3, -ad.style.feet, ad.style.feet) * dt,
            ),
          );
        if (p && p.kind === 'attack')
          for (const h of p.L) {
            const lead = (h.f - f.t) / FPS;
            if (h.state === 0 && lead < 0.36) {
              h.state = 1;
              h.out = d > 1.6 ? 'far' : answer(o, h);
              h.air = h.out === 'slip' || h.out === 'roll' || h.out === 'pull';
              h.body = h.where
                ? h.where === 'corps'
                : h.k_ !== 'u' &&
                  rnd() <
                    (o.human
                      ? /* hands up: to the body; hands low: to the head */ ad.body(
                          o.see ? o.see.arm.every(a => a.v[1] > -0.08) : undefined,
                        )
                      : 0.2) &&
                  !h.air;
              {
                const u = rnd(),
                  s = h.h ? 0 : 1;
                h.zone =
                  h.k_ === 'c'
                    ? u < 0.55
                      ? 4 + s
                      : s
                    : h.k_ === 'u'
                      ? u < 0.6
                        ? 3
                        : 2
                      : u < 0.34
                        ? s
                        : u < 0.64
                          ? 2
                          : u < 0.82
                            ? 3
                            : 4 + s;
              }
              f.stat.thrown++;
              /* seen leaving: where to go. A hook passes above, a straight punch or an uppercut is left on
                 the outside of the arm */
              if (o.human && h === p.L[0])
                ev.push({
                  type: 'warn',
                  to: h.body ? 'corps' : h.k_ === 'c' ? 'dessous' : h.h ? 'gauche' : 'droite',
                  k: h.k_,
                });
              if (h.air)
                o.ex = {
                  kind: h.out,
                  a: 0,
                  at: lead,
                  side: h.out === 'slip' ? (h.h ? -1 : 1) : h.h ? 1 : -1,
                };
              else if (h.out === 'block') o.ex = { kind: 'block', a: 0, at: lead, body: h.body, h: h.h };
            }
            /* the feet slip a little so that the punch arrives at the right distance */
            if (h.state === 1 && lead > 0.02) {
              const q = reach(h),
                e = S[h.f],
                go = qv(qy(-s1.face), sub(e.r, s1.r)),
                miss = o.human && h.need !== undefined ? h.need + 0.03 : dist() - (q[2] + go[2]) - 0.1;
              f.pos = add(
                f.pos,
                mul(
                  [Math.sin(dirTo(f, o)), 0, Math.cos(dirTo(f, o))],
                  clamp(miss, -0.35, 0.35) * Math.min(1, dt / lead) * 0.75,
                ),
              );
            }
            if (h.state === 1 && lead <= 0) {
              land(f, o, h, ev);
            }
          }
        if (over && f.t < 1e9) {
          if (f.human)
            /* the other one sets the distance; a real step forward or back changes it */
            f.keep = clamp(ad.held() - (f.see ? f.see.near : 0) * 1.1, 0.85, 1.9);
          const want =
            !f.human &&
            !(opt.calm && f.i) &&
            (back || (f.wait < 0 && !(o.human && ad.resting()))) &&
            f.breath > (back ? 0.2 : 0.35) &&
            !f.wind.dazed &&
            (!o.human || f.wind.v > 0.22) &&
            d < 1.6 &&
            !(f.stun > 0) &&
            !(o.plan && o.plan.kind === 'attack' && rnd() < 0.75);
          if (want) {
            attack(f, d);
            f.wait = (0.5 + 1.6 * rnd() + (1 - f.breath)) * (o.human ? ad.pace() : 1);
            f.keep = 1.2 + 0.35 * rnd();
          } else {
            if (o.human) f.keep = ad.keep();
            walk(f, d);
          }
        }
        if (f.stun > 0) f.stun -= dt;
      }
      for (const f of F) if (f.human) lead(f, dt, ev);
      /* never one inside the other, never out of the ring */
      {
        const e = (0.98 - dist()) * Math.min(1, dt * 7);
        if (e > 0) {
          const u = [Math.sin(dirTo(F[0], F[1])), 0, Math.cos(dirTo(F[0], F[1]))];
          F[0].pos = add(F[0].pos, mul(u, -e / 2));
          F[1].pos = add(F[1].pos, mul(u, e / 2));
        }
        for (const f of F) for (const i of [0, 2]) f.pos[i] = clamp(f.pos[i], -2.1, 2.1);
      }
      for (const f of F) pose(f, dt);
      for (const f of F) strike(f, dt);
      contacts(dt);
      for (const f of F) for (const z of f.face) z.flow += (z.blood - z.flow) * Math.min(1, dt * 0.5);
      return ev;
    }
    function land(f, o, h, ev) {
      h.state = 2;
      const c = f.gap[h.h],
        on = !h.dodged && (h.body ? c.trunk < 0.03 : c.head < 0.025),
        type = h.dodged
          ? 'miss'
          : on && !h.air && h.out !== 'block'
            ? 'hit'
            : c.arm < (o.human ? 0.07 : 0.04) || (h.out === 'block' && on)
              ? 'block'
              : 'miss';
      f.stat[type]++;
      if (opt.why && type === 'miss') opt.why(f, h, c, dist());
      const fw = [Math.sin(dirTo(f, o)), 0, Math.cos(dirTo(f, o))],
        way =
          h.k_ === 'c'
            ? add(mul(fw, 0.35), mul([fw[2], 0, -fw[0]], h.h ? 1 : -1))
            : h.k_ === 'u'
              ? add(mul(fw, 0.5), [0, 0.9, 0])
              : fw;
      if (type !== 'miss') {
        const pw =
          (type === 'hit' ? 1 : 0.28) * (h.h ? 1.15 : 0.8) * (h.pow || 0.8 + 0.4 * rnd()) * f.wind.power();
        /* tired: he strikes less hard, and a punch hurts him more */
        shock(o, way, pw, h.body, h.k_ === 'c' ? (h.h ? -9 : 9) : 0);
        o.hp = Math.max(
          0,
          o.hp -
            (type === 'hit' ? (h.body ? 2.6 /* the body: above all the breath */ : 4) : 0.6) *
              pw *
              o.wind.hurt() *
              (o.human ? lv.hard : f.human ? lv.soft : 1),
        );
        o.wind.took(type, pw, h.body);
        if (type === 'hit' && pw > 1) o.stun = 0.35;
        h.pw = pw;
        if (type === 'hit' && !h.body) wound(f, o, h.zone, pw);
        if (o.hp <= 0 && !o.fall && ad) down(f, o, way);
      }
      f.wind.threw(type, h.pow);
      if (f.human) ad.met(type, h);
      else if (o.human) ad.threw(type, !!h.dodged, h.side);
      ev.push({
        type,
        dodged: !!h.dodged,
        read: !!h.read,
        open: !!h.open && type === 'hit',
        side: h.side,
        by: f.i,
        p: type === 'hit' && !h.body ? at(o.q, o.G, 6, ZONE[h.zone]) : f.at || f.aimAt,
        way,
        pw: h.pw || 0,
        zone: h.body ? -1 : h.zone,
        body: !!h.body,
        k: h.k_,
        h: h.h,
      });
    }
    /* knocked out: he goes down on his back, away from the punch, inside the ropes; nobody strikes any
       more */
    const FALL = 1.05 /* s */,
      LIE = 0.152; /* m, hips of a boxer on his back */
    function down(f, o, way) {
      const face = dirTo(f, o),
        fw = [Math.sin(face), 0, Math.cos(face)],
        side = [way[0] - fw[0] * dot(way, fw), 0, way[2] - fw[2] * dot(way, fw)],
        a0 = Math.atan2(fw[0] + 0.6 * side[0], fw[2] + 0.6 * side[2]),
        room = a => Math.max(...[0, 2].map(i => Math.abs(o.pos[i] + 1.35 * (i ? Math.cos(a) : Math.sin(a)))));
      let a = a0;
      for (let k = 0; k <= 12 && room(a) > 2.5; k++) a = a0 + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * 0.26;
      o.fall = { a: 0, w: [Math.sin(a), 0, Math.cos(a)] };
      o.plan = o.ex = null;
      if (o.hits) o.hits = [];
      if (f.hits) f.hits = f.hits.filter(h => h.u <= 0);
      if (f.plan && f.plan.kind === 'attack') f.plan.L = f.plan.L.filter(h => h.f <= f.t + 1);
      opt.calm = true;
    }
    /* how far down: slow at first, then faster and faster, as a body falls */
    const fallen = f => (f.fall ? Math.min(1, (f.fall.a / FALL) ** 2) : 0);
    /* what a clean punch leaves: first red, then blue and swollen; the skin opens on what is already hurt,
       the nose sooner */
    function wound(f, o, z, pw) {
      const w = o.face[z];
      w.swell += (1 - w.swell) * 0.24 * pw;
      w.bruise += (1 - w.bruise) * 0.3 * pw;
      if (z === 2 || w.bruise > 0.42 || rnd() < 0.15 * pw)
        w.blood += (1 - w.blood) * (z > 3 ? 0.15 : 0.38) * pw;
      const b = Math.max(...o.face.map(x => x.blood));
      o.stain += (1 - o.stain) * 0.1 * b;
      f.gloves += (1 - f.gloves) * 0.14 * b;
    }
    /* ---- contacts: gloves, arms, heads and trunks are round bars that may not enter one another ---- */
    function closest(a, b, c, d) {
      const u = sub(b, a),
        v = sub(d, c),
        w = sub(a, c),
        A = dot(u, u) + 1e-9,
        E = dot(v, v) + 1e-9,
        g_ = dot(u, v),
        p = dot(u, w),
        q = dot(v, w),
        D = A * E - g_ * g_;
      let s = D > 1e-9 ? clamp((g_ * q - p * E) / D, 0, 1) : 0,
        t = clamp((g_ * s + q) / E, 0, 1);
      s = clamp((g_ * t - p) / A, 0, 1);
      return [add(a, mul(u, s)), add(c, mul(v, t))];
    }
    function shapes(f) {
      const q = f.q,
        G = f.G,
        P = (b, p) => at(q, G, b, mul(p, K));
      return {
        glove: [0, 1].map(h => {
          const g_ = asset.mesh.gl[h],
            b = B.arm[h][2] - 1;
          return [P(b, sub(g_.p, mul(g_.d, 0.03))), P(b, add(g_.p, mul(g_.d, 0.1))), 0.057];
        }),
        fore: [0, 1].map(h => [
          joint(q, G, B.arm[h][1]),
          P(B.arm[h][2] - 1, sub(asset.mesh.gl[h].p, mul(asset.mesh.gl[h].d, 0.06))),
          0.038,
        ]),
        up: [0, 1].map(h => [joint(q, G, B.arm[h][0]), joint(q, G, B.arm[h][1]), 0.045]),
        head: [P(6, [0, -0.052, 0.925]), P(6, [0, -0.07, 0.862]), 0.086],
        trunk: [
          [P(1, [0.055, -0.005, 0.25]), P(3, [0.06, -0.005, 0.6]), 0.12],
          [P(1, [-0.055, -0.005, 0.25]), P(3, [-0.06, -0.005, 0.6]), 0.12],
        ],
      };
    }
    function deep(a, b) {
      const [p, q] = closest(a[0], a[1], b[0], b[1]),
        n = sub(p, q),
        l = len(n);
      return {
        d: a[2] + b[2] - l,
        n: l > 1e-5 ? mul(n, 1 / l) : [0, 1, 0],
        p: add(q, mul(n, l > 1e-5 ? b[2] / l : 0)),
      };
    }
    /* who gives way: the punch that lands opens the guard, the one that is blocked stops on it */
    function soft(f, h) {
      if (f.human)
        return f.hits.some(x => x.h === h && Math.abs(x.u) < 0.15)
          ? f.hits.find(x => x.h === h).out === 'block'
            ? 1
            : 0.1
          : 0.15;
      const L =
        f.plan && f.plan.kind === 'attack'
          ? f.plan.L.find(x => x.h === h && x.state > 0 && Math.abs(x.f - f.t) / FPS < 0.2)
          : null;
      return L ? (L.out === 'block' ? 1 : 0.1) : f.cover > 0.3 ? 0.12 : 0.5;
    }
    function reachTo(f, h, v) {
      ik(f.q, f.root, B.arm[h], add(fistOf(f.q, f.G, h), v), 1, (a, G) => fistOf(a, G, h));
      f.G = place(f.q, f.root);
    }
    function contacts(dt) {
      for (const f of F) {
        f.gap = [
          { head: 9, trunk: 9, arm: 9 },
          { head: 9, trunk: 9, arm: 9 },
        ];
        for (const h of [0, 1]) {
          f.off[h] = mul(f.off[h], Math.exp(-dt / 0.07));
          if (len(f.off[h]) > 0.002) reachTo(f, h, f.off[h]);
        }
      }
      for (let n = 0; n < 7; n++) {
        const S = F.map(shapes),
          V = F.map(() => [
            [0, 0, 0],
            [0, 0, 0],
          ]),
          give = (i, h, n_, d) => {
            const v = V[i][h],
              k = Math.max(0, d - Math.max(0, dot(v, n_)));
            V[i][h] = add(v, mul(n_, k));
          };
        let any = false;
        const both = (i, h, a, j, k, b) => {
            const c = deep(a, b);
            if (i !== j && c.d > -0.2) {
              f_gap(i, h, 'arm', c, n);
              f_gap(j, k, 'arm', c, n);
            }
            if (c.d <= 0.001) return;
            any = true;
            const x = soft(F[i], h),
              y = soft(F[j], k),
              w = i === j ? 0.5 : x / (x + y);
            give(i, h, c.n, c.d * w);
            give(j, k, mul(c.n, -1), c.d * (1 - w));
          },
          wall = (i, h, a, b, name, slack = 0) => {
            const c = deep(a, b);
            if (name) f_gap(i, h, name, c, n);
            if (c.d - slack > 0.001) {
              any = true;
              give(i, h, c.n, c.d - slack);
            }
          };
        for (const i of [0, 1]) {
          const m = S[i],
            e = S[1 - i];
          for (const h of [0, 1]) {
            wall(i, h, m.glove[h], e.head, 'head');
            for (const t of e.trunk) wall(i, h, m.glove[h], t, 'trunk');
            wall(i, h, m.fore[h], e.head);
            for (const t of e.trunk) wall(i, h, m.fore[h], t);
            wall(i, h, m.glove[h], m.head);
            for (const t of m.trunk) wall(i, h, m.glove[h], t, null, 0.02);
            for (const k of [0, 1]) both(i, h, m.glove[h], 1 - i, k, e.up[k]);
          }
          both(i, 0, m.glove[0], i, 1, m.glove[1]);
          both(i, 0, m.fore[0], i, 1, m.fore[1]);
        }
        for (const h of [0, 1])
          for (const k of [0, 1]) {
            both(0, h, S[0].glove[h], 1, k, S[1].glove[k]);
            both(0, h, S[0].glove[h], 1, k, S[1].fore[k]);
            both(0, h, S[0].fore[h], 1, k, S[1].glove[k]);
            both(0, h, S[0].fore[h], 1, k, S[1].fore[k]);
          }
        if (!any) break;
        F.forEach((f, i) => {
          for (const h of [0, 1]) {
            const v = V[i][h],
              l = len(v);
            if (l > 0.0008) {
              const w = mul(v, 1.02);
              f.off[h] = add(f.off[h], w);
              const L = len(f.off[h]);
              if (L > 0.4) f.off[h] = mul(f.off[h], 0.4 / L);
              reachTo(f, h, w);
            }
          }
        });
      }
    }
    function f_gap(i, h, name, c, n) {
      const g_ = F[i].gap[h];
      if (n < 3 && -c.d < g_[name]) {
        g_[name] = -c.d;
        if (name === 'head' || g_.head > 0.03) F[i].at = c.p;
      }
    }
    /* what still enters what, in m: for the measures */
    function inside() {
      const S = F.map(shapes),
        o = { gants: 0, bras: 0, tete: 0, buste: 0 },
        t = (n, a, b) => {
          o[n] = Math.max(o[n], deep(a, b).d);
        };
      for (const i of [0, 1])
        for (const h of [0, 1]) {
          const m = S[i],
            e = S[1 - i];
          t('tete', m.glove[h], e.head);
          for (const x of e.trunk) t('buste', m.glove[h], x);
          for (const k of [0, 1]) {
            t('gants', m.glove[h], e.glove[k]);
            t('bras', m.glove[h], e.fore[k]);
            t('bras', m.fore[h], e.fore[k]);
          }
        }
      return o;
    }
    /* a push on the body: springs, [bend of the trunk, bend of the head], axis x angle */
    /* the punch of the person: it left, the arm is taken to its target in the time a punch takes */
    const LUNGE = 1.8 /* m/s */,
      RUSH = 18 /* m/s2 */,
      COME = 0.8 /* m/s */,
      LATE = 0.12; /* s */
    const TOUCH = 0.12,
      ASIDE = 0.1 /* m */,
      BACK = 0.2 /* m: a step back that leaves the punch short */,
      PACE = 1.8 /* m/s */,
      LATER = 0.45 /* s: the other one needs that to follow */,
      BELLY = 0.08; /* m: elbows and forearms close enough to stop a punch to the body */
    function lead(f, dt, ev) {
      const o = F[1 - f.i];
      if (f.fall) {
        f.human.punches();
        f.hits = [];
        return;
      }
      f.see = f.human.out;
      /* his real step forward or back moves the figure as much, at once */ {
        const n = f.see ? f.see.near : 0,
          w = n - (f.nz || 0);
        f.nz = f.nz || 0;
        if (Math.abs(w) > 0.06) f.going = true;
        if (Math.abs(w) < 0.015) f.going = false;
        if (f.going) {
          const m = clamp(w * Math.min(1, dt / 0.07), -PACE * dt, PACE * dt);
          f.nz += m;
          f.pos = add(f.pos, mul([Math.sin(dirTo(f, o)), 0, Math.cos(dirTo(f, o))], m));
          if (Math.abs(m) > 0.5 * dt) o.late = LATER;
        }
      }
      for (const p of f.human.punches()) {
        if (dist() > 1.75) {
          f.stat.thrown++;
          f.wind.threw('far');
          ev.push({ type: 'far', by: f.i, h: p.h, k: p.kind });
          continue;
        }
        const low = !!p.low,
          k_ = p.kind,
          h = {
            h: p.h,
            k_,
            u: TOUCH,
            state: 1,
            from: mul(p.d2, -1),
            body: low,
            lo: low ? 1 : 0,
            open: ad.open(),
            known: ad.saw(p),
          };
        f.stat.thrown++;
        h.out = answer(o, h);
        h.air = h.out === 'slip' || h.out === 'roll' || h.out === 'pull';
        if (h.air || h.out === 'block')
          o.ex = {
            kind: h.out,
            a: 0,
            at: TOUCH,
            side: h.out === 'slip' ? (h.h ? -1 : 1) : h.h ? 1 : -1,
            body: low,
            h: h.h,
          };
        const s = h.h ? 0 : 1,
          u = rnd();
        h.zone =
          k_ === 'c'
            ? u < 0.55
              ? 4 + s
              : s
            : k_ === 'u'
              ? u < 0.6
                ? 3
                : 2
              : u < 0.4
                ? s
                : u < 0.7
                  ? 2
                  : 3;
        h.p = p;
        f.hits = f.hits.filter(x => x.h !== h.h);
        f.hits.push(h);
      }
      for (const h of f.hits) {
        h.u -= dt;
        /* the kind may be corrected while the fist is on its way */
        if (h.state === 1) {
          h.k_ = h.p.kind;
          h.body = !!h.p.low;
          h.lo += clamp((h.body ? 1 : 0) - h.lo, -dt * 9, dt * 9);
          /* a low fist may still rise: a hook or an uppercut waits a little before it lands */
          if (h.k_ !== 'd' && h.body && h.u <= dt && (h.held = (h.held || 0) + dt) < 0.13) h.u = dt + 0.001;
        }
        if (h.state === 1) {
          if (h.need) {
            /* he goes to the other one with a short step, never a leap: LUNGE m/s, picking up speed; the
               other one comes in for the rest, and a bent arm that is still too far waits a little */
            const u_ = [Math.sin(dirTo(f, o)), 0, Math.cos(dirTo(f, o))],
              want = clamp(h.need, -0.12, 0.5) / Math.max(dt, h.u + dt);
            h.go = clamp(want, (h.go || 0) - RUSH * dt, (h.go || 0) + RUSH * dt);
            h.go = clamp(h.go, -1, LUNGE);
            f.pos = add(f.pos, mul(u_, h.go * dt));
            if (want > h.go) o.pos = add(o.pos, mul(u_, -Math.min(COME, want - h.go) * dt));
            if (h.need > 0.06 && h.u <= dt && (h.late = (h.late || 0) + dt) < LATE) h.u = dt + 0.001;
          }
          if (h.u <= 0 && h.p.no) {
            /* too slow to be a punch */
            f.stat.thrown--;
            h.u = -9;
          } else if (h.u <= 0) {
            h.force = Joueur.force(h.p);
            h.pow = h.force.pow * (h.open ? 1.25 : 1);
            land(f, o, h, ev);
            ev[ev.length - 1].force = h.force;
            ev[ev.length - 1].speed = h.p.speed;
            ev[ev.length - 1].aim = h.p.aim;
          }
        }
      }
      f.hits = f.hits.filter(h => h.u > -0.24);
    }
    function shock(o, way, pw, body, twist) {
      const ax = cross([0, 1, 0], unit([way[0], 0, way[2]].map((v, i) => (i === 1 ? 0 : v + 1e-6)))),
        up = way[1] || 0;
      o.shock[0] = add(o.shock[0], mul(ax, pw * (body ? -2.6 : 2.4)));
      o.shock[1] = add(
        o.shock[1],
        add(mul(ax, pw * (body ? 1 : 13) * (1 + up * 0.3)), [
          0,
          body ? 0 : (twist || (rnd() - 0.5) * 3) * pw,
          0,
        ]),
      );
      o.pushV = add(o.pushV || [0, 0, 0], mul([way[0], 0, way[2]], 0.55 * pw));
    }
    function pose(f, dt) {
      const o = F[1 - f.i],
        r = raw(f);
      let q = r.q,
        y = r.y;
      if (f.blend) {
        const b = f.blend;
        b.a += dt / 0.28;
        if (b.a >= 1) f.blend = null;
        else {
          const w = 1 - sm(b.a);
          q = q.map((v, i) => qm(slerp(I, b.q[i], w), v));
          y += b.y * w;
        }
      }
      f.out0 = { q: q.map(v => v.slice()), y };
      if (f.pushV) {
        f.pos = add(f.pos, mul(f.pushV, dt));
        f.pushV = mul(f.pushV, Math.exp(-dt / 0.16));
      }
      const face = dirTo(f, o),
        fw = [Math.sin(face), 0, Math.cos(face)],
        rt = [fw[2], 0, -fw[0]];
      /* rt: his left */
      let root = [f.pos[0], y, f.pos[2]];
      /* the head never stays in place: side, forward, down; off the line, on the other side of the arm
         that punches */
      if (f.human) copy(f, q, root, rt, fw, dt);
      else {
        const m = f.mv,
          near = clamp(1.9 - dist(), 0.35, 1),
          hit = f.plan && f.plan.kind === 'attack' && f.plan.L.find(h => h.f - f.t > -3 && h.f - f.t < 9);
        m.t -= dt;
        if (hit) {
          m.to = [
            (hit.h ? 1 : -1) * 0.13,
            hit.body ? 0.3 : 0.08,
            /* he goes down to hit the body */ hit.body ? 0.17 : 0.02,
          ];
          m.t = Math.min(m.t, 0.12);
        } else if (m.t < 0) {
          const s = m.to[0] > 0 ? -1 : 1,
            big = rnd() < 0.3;
          m.to = [
            (rnd() < 0.8 ? s : -s) * (0.1 + 0.16 * rnd() + (big ? 0.1 : 0)) * near,
            (-0.05 + 0.2 * rnd()) * near,
            (big ? 0.05 + 0.06 * rnd() : 0.035 * rnd()) * near,
          ];
          m.t = 0.24 + 0.42 * rnd();
        }
        for (const i of [0, 1, 2]) {
          m.v[i] += ((m.to[i] - m.p[i]) * 130 - m.v[i] * 19) * dt;
          m.p[i] += m.v[i] * dt;
        }
        root = add(root, add(mul(rt, 0.16 * m.p[0]), [0, -m.p[2], 0]));
        const ax = add(mul(fw, -m.p[0]), mul(rt, m.p[1])),
          a = len(ax);
        if (a > 1e-4) bend(q, unit(ax), a, 0.1);
      }
      {
        const G = place(q, root);
        f.aim = at(q, G, 6, HEAD);
        f.belly = add(at(q, G, 2, Jn[2]), mul(fw, 0.1));
      }
      /* dodge: known in advance, the head is out when the glove passes */
      if (f.ex) {
        const e = f.ex;
        e.a += dt;
        const T = e.at,
          w = e.a < T ? sm(e.a / Math.max(0.12, T * 0.9)) : sm(1 - (e.a - T - 0.06) / 0.34);
        if (e.a > T + 0.42) f.ex = null;
        else if (e.kind === 'slip') {
          root = add(root, add(mul(rt, 0.07 * e.side * w), [0, -0.07 * w, 0]));
          const ax = add(mul(fw, -e.side * 0.5 * w), mul(rt, 0.22 * w)),
            a = len(ax);
          if (a > 1e-4) bend(q, unit(ax), a, 0.15);
        } else if (e.kind === 'roll') {
          const u = clamp((e.a - T) / 0.3, -1, 1);
          root = add(root, add(mul(rt, 0.1 * e.side * u * w), [0, -0.24 * w, 0]));
          const ax = add(mul(rt, 0.5 * w), mul(fw, -e.side * 0.3 * u * w)),
            a = len(ax);
          if (a > 1e-4) bend(q, unit(ax), a, -0.1);
        } else if (e.kind === 'pull') {
          root = add(root, mul(fw, -0.09 * w));
          bend(q, rt, -0.42 * w, 0.35);
        } else f.cover = w;
      } else f.cover = 0;
      /* shock */
      for (const i of [0, 1]) {
        const k = i ? 150 : 90,
          c = i ? 15 : 13,
          s = f.shock[i],
          v = f.sv ? f.sv[i] : [0, 0, 0];
        f.sv = f.sv || [
          [0, 0, 0],
          [0, 0, 0],
        ];
        if (len(s) > 0) {
          f.sv[i] = add(f.sv[i], mul(s, 1));
          f.shock[i] = [0, 0, 0];
        }
        f.sp = f.sp || [
          [0, 0, 0],
          [0, 0, 0],
        ];
        f.sv[i] = add(f.sv[i], mul(add(mul(f.sp[i], -k), mul(f.sv[i], -c)), dt));
        f.sp[i] = add(f.sp[i], mul(f.sv[i], dt));
      }
      {
        const a = len(f.sp[0]);
        if (a > 1e-3) bend(q, unit(f.sp[0]), Math.min(0.5, a), 0.3);
      }
      /* heads never meet: both lean away, before they touch */
      if (!f.fall && !o.fall) {
        const G = place(q, root),
          h = at(q, G, 6, HEAD),
          t = o.aimNow || add(h, fw),
          gapH = (h[0] - t[0]) * -fw[0] + (h[2] - t[2]) * -fw[2],
          close =
            Math.hypot(h[0] - t[0], h[2] - t[2]) < 0.45 || gapH < 0.45
              ? clamp(((0.47 - gapH) * 0.5) / 0.55, 0, 0.5)
              : 0;
        f.away = (f.away || 0) + (close - (f.away || 0)) * Math.min(1, dt * 18);
        f.aimNow = h;
        if (f.away > 0.005) bend(q, rt, -f.away, 0.5);
      }
      /* the eyes stay on the other */
      if (!f.fall) {
        const G = place(q, root),
          h = at(q, G, 6, HEAD),
          n = qv(q[6], [0, -1, 0]),
          want = unit(sub(o.aim || add(h, fw), h)),
          a = Math.acos(clamp(dot(n, want), -1, 1));
        if (a > 0.12) {
          const x = cross(n, want);
          if (len(x) > 1e-4)
            for (const b of [4, 6])
              turn(q, b, qa(unit(x), (Math.min(0.45, a - 0.12) / 2) * (b === 4 ? 0.8 : 1)));
        }
      }
      /* the shock on the head comes last: the eyes must not undo it */
      {
        const b = len(f.sp[1]);
        if (b > 1e-3) for (const n of [4, 6]) turn(q, n, qa(unit(f.sp[1]), Math.min(0.85, b) / 2));
      }
      const low = fallen(f);
      if (low) {
        const w = f.fall.w;
        root = add(root, mul(w, 0.5 * low));
        /* the back becomes straight and lies flat, belly up; the knees point to the ceiling */
        for (const b of [1, 2, 3, 4, 5, 6, B.arm[0][0] - 1, B.arm[1][0] - 1]) q[b] = slerp(q[b], q[0], low);
        for (const j of [0, 1]) {
          const L = B.leg[j],
            up = qm(q[0], qa([1, 0, 0], j ? -0.9 : -0.25)),
            dn = qm(q[0], qa([1, 0, 0], j ? 0.8 : 0.1));
          q[L[0]] = slerp(q[L[0]], up, low);
          q[L[1]] = slerp(q[L[1]], dn, low);
          q[L[2]] = slerp(q[L[2]], q[0], low);
        }
        const y = [0, -1, 0],
          to = mq(cross(y, w), y, w);
        turn(q, 0, qm(slerp(q[0], to, low), qc(q[0])));
        /* the head rests on the floor */
        for (const b of [4, 5, 6]) turn(q, b, qa(cross([0, 1, 0], w), 0.16 * low));
        root[1] += (LIE - root[1]) * low;
      }
      /* feet on the floor */
      const s = cur(f);
      {
        const G = place(q, root),
          base = place(f.out0.q, [f.pos[0], y, f.pos[2]]);
        for (const j of [0, 1]) {
          const A = joint(f.out0.q, base, B.leg[j][2]);
          if (s.foot[j]) {
            if (!f.lock[j]) f.lock[j] = add(A, f.slide[j]);
            f.slide[j] = [f.lock[j][0] - A[0], 0, f.lock[j][2] - A[2]];
            if (Math.hypot(f.slide[j][0], f.slide[j][2]) > 0.16) {
              f.lock[j] = null;
              f.slide[j] = mul(f.slide[j], 0.9);
            }
          } else {
            f.lock[j] = null;
            f.slide[j] = mul(f.slide[j], Math.exp(-dt / 0.09));
          }
          const goal = add(A, f.slide[j]);
          goal[1] = Math.max(goal[1], SOLE);
          if (low) {
            goal[1] += (SOLE - goal[1]) * low;
            if (!j) for (const i of [0, 2]) goal[i] -= 0.3 * low * f.fall.w[i];
          }
          f.ank = f.ank || [];
          f.ank[j] = goal;
          ik(q, root, B.leg[j], goal, 1);
        }
      }
      f.q = q;
      f.root = root;
      f.G = place(q, root);
    }
    const SOLE = 0.085;
    const mq = (x, y, z) => {
        const m = [x[0], y[0], z[0], x[1], y[1], z[1], x[2], y[2], z[2]],
          t = m[0] + m[4] + m[8];
        let q;
        if (t > 0) {
          const s = 2 * Math.sqrt(t + 1);
          q = [(m[7] - m[5]) / s, (m[2] - m[6]) / s, (m[3] - m[1]) / s, s / 4];
        } else if (m[0] > m[4] && m[0] > m[8]) {
          const s = 2 * Math.sqrt(1 + m[0] - m[4] - m[8]);
          q = [s / 4, (m[1] + m[3]) / s, (m[2] + m[6]) / s, (m[7] - m[5]) / s];
        } else if (m[4] > m[8]) {
          const s = 2 * Math.sqrt(1 + m[4] - m[0] - m[8]);
          q = [(m[1] + m[3]) / s, s / 4, (m[5] + m[7]) / s, (m[2] - m[6]) / s];
        } else {
          const s = 2 * Math.sqrt(1 + m[8] - m[0] - m[4]);
          q = [(m[2] + m[6]) / s, (m[5] + m[7]) / s, s / 4, (m[3] - m[1]) / s];
        }
        return qn(q);
      },
      UP1 = [0, 1].map(j => unit(sub(Jn[B.arm[j][1]], Jn[B.arm[j][0]]))),
      FO1 = [0, 1].map(j => unit(sub(Jn[B.arm[j][2]], Jn[B.arm[j][1]])));
    /* trunk, arms and height of the person; the readings come 8 to 15 times a second: each value runs
       after the last one */
    function copy(f, q, root, rt, fw, dt) {
      const s = f.see;
      if (!s) return;
      const c = (f.cp = f.cp || { left: s.left, up: s.up, d: s.arm.map(a => [a.d1, a.d2]), hx: 0, hy: 0 }),
        k = 1 - Math.exp(-dt / 0.05),
        go = (a, b) => unit(add(a, mul(sub(b, a), k)));
      c.left = go(c.left, s.left);
      c.up = go(c.up, s.up);
      s.arm.forEach((a, j) => {
        c.d[j] = [go(c.d[j][0], a.d1), go(c.d[j][1], a.d2)];
      });
      c.hx += (s.hx - c.hx) * k;
      c.hy += (s.hy - c.hy) * k;
      const W_ = v => add(add(mul(rt, v[0]), [0, v[1], 0]), mul(fw, v[2])),
        z = unit(W_(c.up)),
        l = W_(c.left),
        x = unit(sub(l, mul(z, dot(l, z)))),
        Q = mq(x, cross(z, x), z),
        H = slerp(Q, mq(rt, mul(fw, -1), [0, 1, 0]), 0.75);
      q[1] = slerp(q[0], Q, 0.34);
      q[2] = slerp(q[0], Q, 0.7);
      q[3] = Q;
      q[4] = slerp(Q, H, 0.3);
      q[5] = slerp(Q, H, 0.65);
      q[6] = H;
      for (const j of [0, 1]) {
        const [a, b, w] = B.arm[j];
        q[a - 1] = Q;
        q[a] = qm(between(unit(qv(Q, UP1[j])), unit(W_(c.d[j][0]))), Q);
        q[b] = qm(between(unit(qv(q[a], FO1[j])), unit(W_(c.d[j][1]))), q[a]);
        q[w] = q[b];
      }
      /* then the whole body is moved so that the head is where it was seen; the legs bend and follow */
      const h = at(q, place(q, root), 6, HEAD),
        e = clamp(c.hx - ((h[0] - f.pos[0]) * rt[0] + (h[2] - f.pos[2]) * rt[2]), -0.3, 0.3);
      root[0] += rt[0] * e;
      root[2] += rt[2] * e;
      root[1] = clamp(root[1] + TALL - c.hy - h[1], 0.42, 0.93);
    }
    const TALL = 1.53;
    /* the arm that hits goes to the target; the gloves of the one who covers go to his temples */
    function strike(f, dt) {
      const o = F[1 - f.i],
        q = f.q,
        face = dirTo(f, o),
        fw = [Math.sin(face), 0, Math.cos(face)],
        rt = [fw[2], 0, -fw[0]];
      f.touch = undefined;
      const P = f.plan;
      if (f.fall) {
        /* the arms let go, to the floor on each side */
        const k = sm(f.fall.a / 0.7),
          d = f.fall.w,
          flat = fallen(f);
        for (const j of [0, 1]) {
          const [a, b, h] = B.arm[j],
            e = qv(q[3], [j ? -1 : 1, 0, 0]),
            out = unit(
              add(add(unit([e[0], 0, e[2]]), mul(d, j ? 0.35 : -0.45)), [0, -0.9 + 0.9 * flat - 0.18, 0]),
            ),
            Q = q[a - 1],
            t = qm(between(unit(qv(Q, UP1[j])), out), Q),
            t2 = qm(between(unit(qv(t, FO1[j])), unit(add(out, mul(d, j ? 0.5 : -0.2)))), t);
          q[a] = slerp(q[a], t, k);
          q[b] = slerp(q[b], t2, k);
          q[h] = q[b];
        }
        f.G = place(q, f.root);
        return;
      }
      if (!f.human)
        for (const j of [0, 1]) {
          const b =
            P && P.kind === 'attack'
              ? Math.min(
                  1,
                  ...P.L.filter(h => h.h === j).map(h =>
                    Math.abs(h.f - f.t) / FPS > 0.22 ? sm((Math.abs(h.f - f.t) / FPS - 0.22) / 0.2) : 0,
                  ),
                )
              : 1;
          f.up = f.up || [0, 0];
          f.up[j] += (b - f.up[j]) * Math.min(1, dt * 14);
          const h = at(q, f.G, 6, HEAD),
            s = j ? -1 : 1,
            lead = j === 0;
          ik(
            q,
            f.root,
            B.arm[j],
            add(
              h,
              add(
                mul(rt, s * (lead ? 0.11 : 0.1)),
                add(mul(fw, lead ? 0.27 : 0.14), [0, lead ? -0.1 : -0.13, 0]),
              ),
            ),
            0.6 * f.up[j],
            (a, G) => fistOf(a, G, j),
          );
        }
      f.G = place(q, f.root);
      if (f.cover > 0)
        for (const j of [0, 1]) {
          const h = at(q, f.G, 6, HEAD),
            s = j ? -1 : 1,
            low = f.ex && f.ex.body && f.ex.h !== j,
            goal = low
              ? add(f.belly, add(mul(rt, s * 0.13), mul(fw, 0.12)))
              : add(h, add(mul(rt, s * 0.085), add(mul(fw, 0.15), [0, -0.045, 0])));
          ik(q, f.root, B.arm[j], goal, f.cover * 0.9, (a, G) => fistOf(a, G, j));
        }
      const LL = f.human ? f.hits : P && P.kind === 'attack' ? P.L : [];
      for (const h of LL) {
        const u = f.human ? h.u : (h.f - f.t) / FPS;
        if (h.state < 1 || u < -0.2) continue;
        const w = f.human
            ? u > 0
              ? sm(1 - u / TOUCH)
              : sm(1 - (-u - 0.03) / 0.17)
            : u > 0
              ? sm(1 - u / 0.24)
              : sm(1 + u / 0.17),
          real = h.air;
        let head = real || !o.G ? o.aim : at(o.q, o.G, 6, ZONE[h.zone]);
        /* against a person: the punch goes where the head was, he has time to leave */
        if (o.human && !h.body && o.G) {
          /* the dodge is the way of the head on his own feet: side and height; the steps do not count */
          if (!h.aim || (u > 0.26 && h !== P.L[0])) h.aim = own(f, o);
          else {
            const w_ = own(f, o),
              m = add(mul(rt, w_[0] - h.aim[0]), [0, w_[1] - h.aim[1], 0]),
              l = len(m);
            h.dodged = l > 0.1;
            h.side =
              Math.abs(m[1]) > Math.abs(w_[0] - h.aim[0])
                ? 'dessous'
                : w_[0] > h.aim[0]
                  ? 'droite'
                  : 'gauche';
            if (h.dodged) head = sub(head, mul(m, 1 + 0.05 / l));
          }
        }
        /* to the body: his trunk may leave to the side too, with a step or without */
        let gone = 0;
        if (o.human && h.body && o.belly && f !== o && !f.human) {
          if (h.at_ === undefined || (u > 0.26 && h !== P.L[0])) {
            h.at_ = 0;
            h.was_ = o.belly.slice();
          } else {
            const x = (o.belly[0] - h.was_[0]) * rt[0] + (o.belly[2] - h.was_[2]) * rt[2];
            h.dodged = Math.abs(x - h.at_) > ASIDE;
            h.side = x > h.at_ ? 'droite' : 'gauche';
            if (h.dodged) gone = h.at_ - x - 0.08 * Math.sign(x - h.at_);
          }
        }
        const from =
          h.k_ === 'c'
            ? add(mul(fw, -0.4), mul(rt, h.h ? -0.9 : 0.9))
            : h.k_ === 'u'
              ? [-fw[0] * 0.6, -0.8, -fw[2] * 0.6]
              : mul(fw, -1);
        if (h.out === 'block' && !h.body && o.G)
          head = lerp(fistOf(o.q, o.G, h.k_ === 'c' ? 1 - h.h : h.h ? 0 : 1), head, 0.35);
        let T = add(
          h.lo !== undefined && o.belly ? lerp(head, o.belly, h.lo) : h.body ? o.belly : head,
          add(mul(unit(from), 0.05), mul(rt, gone)),
        );
        /* a step back since the punch left: it stops short */
        if (o.human && !f.human) {
          if (h.from_ === undefined || (u > 0.26 && h !== P.L[0])) h.from_ = o.nz || 0;
          else if (h.from_ - (o.nz || 0) > BACK) {
            h.dodged = true;
            h.side = 'recul';
            T = sub(T, mul(fw, 0.22));
          }
        }
        if (o.human && h.state === 1 && u < 0.07 && !h.dodged && h.out === 'auto') {
          const S_ = shapes(o),
            a = add(T, mul(unit(from), 0.02)),
            z = add(T, mul(unit(from), 0.24));
          for (const x of [...S_.glove, ...S_.fore])
            if (deep([a, z, h.body ? BELLY : 0.1], x).d > -0.015) h.out = 'block';
        }
        if ((f.human || o.human) && h.state === 1) {
          const s_ = joint(q, f.G, B.arm[h.h][0]),
            A_ =
              len(sub(Jn[B.arm[h.h][1]], Jn[B.arm[h.h][0]])) +
              len(sub(Jn[B.arm[h.h][2]], Jn[B.arm[h.h][1]])) +
              0.07;
          h.need =
            Math.hypot(T[0] - s_[0], T[2] - s_[2]) -
            Math.sqrt(Math.max(0.05, (0.95 * A_) ** 2 - (T[1] - s_[1]) ** 2));
        }
        if (w > 0) {
          ik(q, f.root, B.arm[h.h], T, w, (a, G) => fistOf(a, G, h.h));
          f.G = place(q, f.root);
          if (Math.abs(u) < 0.08) {
            f.touch = len(sub(fistOf(q, f.G, h.h), T));
            f.aimAt = T;
          }
        }
      }
      f.G = place(q, f.root);
    }
    function bend(q, ax, a, neck) {
      for (const [b, k] of [
        [1, 0.3],
        [2, 0.35],
        [3, 0.35],
        [4, -neck],
      ])
        turn(q, b, qa(ax, a * k));
    }
    const bones = f => f.q.map((q, b) => ({ q, p: f.G[b] }));
    for (const f of F) pose(f, 1 / 60);
    return {
      step,
      F,
      inside,
      calm: on => {
        opt.calm = on;
      } /* the other one waits */,
      strikeNow: (i, where) => {
        attack(F[i], dist());
        const p = F[i].plan;
        if (p.kind === 'attack') {
          p.L = p.L.slice(0, 1);
          p.stop = p.L[0].f + 9;
          p.L[0].where = where;
        }
      },
      ZONE,
      lib,
      cur,
      bones,
      K,
      dist,
      fist: (f, h) => fistOf(f.q, f.G, h),
      headOf: f => at(f.q, f.G, 6, HEAD),
      ankle: (f, j) => joint(f.q, f.G, B.leg[j][2]),
      joint: (f, b) => joint(f.q, f.G, b),
    };
  }
  /* site/combat/clips.bin, whole numbers of 16 bits: for each picture the bones [x, y, z, w]/32767, then
     the hips, m/4096 */
  Combat.unpack = (buf, nb) => {
    const a = new Int16Array(buf),
      W = 4 * nb + 3;
    return Float32Array.from(a, (v, i) => v / (i % W < 4 * nb ? 32767 : 4096));
  };
  Combat.LEVELS = LEVELS;
  g.Combat = Combat;
})(typeof window !== 'undefined' ? window : globalThis);
