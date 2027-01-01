/* The boxer in front of the camera -> what his mannequin has to do. Joueur(weights of lib/reseau/gestes.js) -> {
   push(t, obs, R), out, punches() }. No screen, no camera.
   obs: { P px, J m (camera), U } as Light gives, cut: the feet are out of the picture. Everything goes out
   seen from the boxer: [to his left, up, forward], forward = towards the camera = towards the other boxer.
   Copied: trunk, arms, head to the side, knees. A punch is told as soon as the arm leaves, the end of its
   way is left to the fight. */
(function (g) {
  if (typeof require === 'function') ['../reglages/reglages.js', './posture.js'].forEach(f => require(f));
  const M = g.M3,
    { sub, add, mul, dot, len, unit, median, clamp } = M;
  const {
      GO,
      SAFE,
      BACK,
      ON,
      OFF,
      FIX,
      LONG,
      AHEAD,
      DOUBT,
      SLOW,
      SPARSE,
      JUDGE,
      AGAIN,
      DEEP,
      SINK,
      BODY,
      AIMS,
    } = g.REGLAGES.lecture,
    { NEED, AGREE, KEEP, TURN, WAY } = g.REGLAGES.axe,
    FORCE = g.REGLAGES.force;
  /* the punch the network is the most sure of */
  const best = q => 'dcu'[[1, 2, 3].reduce((m, i) => (q[i] > q[m] ? i : m), 1) - 1];
  /* The axis of his punches: he may aim at the boxer on the screen and not at the camera. Axe(start deg)
     -> { deg, saw(aim deg), rest(dt) }. Learnt from his straight arms, moved slowly: the memory of the
     network must not jump */
  function Axe(start = 0) {
    const L = [],
      S = {
        deg: start,
        want: start,
        saw(a) {
          if (Math.abs(a) > WAY + 20) return;
          L.push(a);
          if (L.length > KEEP) L.shift();
          if (L.length >= NEED || (L.length === 2 && Math.abs(L[0] - L[1]) < AGREE))
            S.want = clamp(median(L), -WAY, WAY);
        },
        rest(dt) {
          S.deg += clamp(S.want - S.deg, -TURN * dt, TURN * dt);
        },
      };
    return S;
  }
  const spin = (v, r) => {
    const c = Math.cos(r),
      s = Math.sin(r);
    return [v[0] * c - v[2] * s, v[1], v[2] * c + v[0] * s];
  };
  /* strength of a punch in the game: speed x turn x feet. A foot that is not seen is not judged */
  function force(p) {
    const v = clamp(FORCE.SPEED.base + p.speed * FORCE.SPEED.gain, FORCE.SPEED.min, FORCE.SPEED.max),
      turn = clamp((p.rot || 0) / FORCE.FULL[p.kind], 0, 1),
      w = p.wide,
      [a, b, c, d] = FORCE.WIDE,
      feet =
        w === null ? 1 : w < b ? clamp((w - a) / (b - a), 0, 1) : w > c ? clamp((d - w) / (d - c), 0, 1) : 1;
    return {
      pow: clamp(
        v * (FORCE.TURN.base + FORCE.TURN.gain * turn) * (FORCE.FEET.base + FORCE.FEET.gain * feet),
        FORCE.LIMIT[0],
        FORCE.LIMIT[1],
      ),
      turn,
      feet,
      narrow: w !== null && w < b,
      seen: w !== null,
    };
  }
  function Joueur(weights, { axis = 0 } = {}) {
    const ax = Axe(axis);
    let before = null,
      says = [null, null];
    const net = weights ? g.Gestes(weights) : null,
      look = Look(),
      posture = g.Posture();
    let aims = [],
      base = [],
      arms = [0, 1].map(() => ({ up: false, hi: 0, lo: 1, last: null })),
      told = [],
      S = { out: null, push, punches },
      trail = [],
      live = [],
      turns = [];
    const loc = (R, v) => {
      const w = M.tapp(R, v);
      return spin([w[0], -w[1], -w[2]], ax.deg / 57.29578);
    };
    /* the arm ends as the one of a straight */
    const ends = p => p.open > LONG && Math.abs(p.aim - ax.deg) < AHEAD && p.doubt > DOUBT;
    /* very low, his shoulders are at the height of the belly of the other one: there, the arm itself tells
       where the fist arrives better than the network, taught on small dips. An uppercut climbs: left as is */
    const level = (p, w) => {
      const k = p.kind === 'u' ? 0 : clamp((p.hy - SINK[0]) / (SINK[1] - SINK[0]), 0, 1);
      return w && { y: w.y + (Math.min(w.y, p.deep) - w.y) * k, x: w.x };
    };
    function push(t, o, R) {
      if (before !== null) ax.rest(clamp(t - before, 0, 0.2));
      before = t;
      const J = o.J.map(p => loc(R, p)),
        P = o.P,
        mid = (A, a, b) => mul(add(A[a], A[b]), 0.5),
        sh = mid(J, 16, 17),
        hip = mid(J, 1, 2),
        up = unit(sub(sh, hip)),
        l = sub(J[16], J[17]),
        left = unit(sub(l, mul(up, dot(l, up))));
      /* size on the picture: cm for one pixel */
      const m2 = (a, b) => [(P[a][0] + P[b][0]) / 2, (P[a][1] + P[b][1]) / 2],
        h2 = m2(1, 2),
        f2 = m2(7, 8),
        pos = posture(t, { P, long: Math.max(0.2, len(sub(sh, hip))), R, size: o.size }),
        { k, hy } = pos;
      base.push({
        t,
        hip: (f2[1] - h2[1]) / k,
        x: (h2[0] - f2[0]) / k,
        head: ((P[24][0] + P[25][0] + P[26][0]) / 3 - f2[0]) / k,
        fx: f2[0] / k,
        /* his feet, left one against the right one: to his left, forward */
        fw: (P[7][0] - P[8][0]) / k,
        fd: J[7][2] - J[8][2],
      });
      while (t - base[0].t > 7) base.shift();
      const b = n => median(base.map(q => q[n])),
        q = base[base.length - 1],
        arm = [0, 1].map(j => {
          const a = J[16 + j],
            e = J[18 + j],
            w = J[20 + j],
            L = len(sub(e, a)) + len(sub(w, e));
          return { d1: unit(sub(e, a)), d2: unit(sub(w, e)), ext: len(sub(w, a)) / L, v: sub(w, a), L };
        });
      /* way of each fist on the picture, cm from the shoulder: [outwards, up]. It tells the punch as soon
         as it leaves */
      trail.push(
        [0, 1].map(j => [
          (((j ? -1 : 1) * (P[20 + j][0] - P[16 + j][0])) / k) * 100,
          (-(P[20 + j][1] - P[16 + j][1]) / k) * 100,
          t,
        ]),
      );
      if (trail.length > 24) trail.shift();
      const yaw = (Math.atan2(l[2], l[0]) * 180) / Math.PI,
        sees = !o.cut && (!o.U || [7, 8].every(i => o.U[i] < 3 * median(o.U.slice(1, 9)))),
        wide = sees ? Math.hypot(J[7][0] - J[8][0], J[7][2] - J[8][2]) / Math.max(0.2, len(l)) : null;
      turns.push([t, -yaw]);
      if (turns.length > 24) turns.shift();
      live = live.filter(p => {
        if (t - p.t < 0.16) return true;
        if (!p.no && p.kind === 'd' && p.open > 0.85) ax.saw(p.aim);
        return false;
      });
      for (const p of live) {
        const z = arms[p.h].last;
        if (z) p.speed = Math.max(p.speed, len(sub(arm[p.h].v, z.v)) / arm[p.h].L / Math.max(0.02, t - z.t));
        if (t - p.t < JUDGE) p.no = p.speed < p.least;
        p.rot = Math.max(p.rot, (p.h ? 1 : -1) * -yaw - p.from);
        /* way of the open arm, deg to his left; 0: to the camera */
        if (arm[p.h].ext > p.open) {
          p.open = arm[p.h].ext;
          p.aim = ax.deg + (Math.atan2(arm[p.h].v[0], arm[p.h].v[2]) * 180) / Math.PI;
        }
      }
      const tells = net ? net.see(t, ...(s => [s.arms, s.body])(look(t, o, R, ax.deg / 57.29578))) : null;
      /* an arm that ends straight is not a hook, unless the network never thought of a straight */
      for (const p of live) {
        if (tells && tells[p.h]) p.doubt = Math.max(p.doubt, tells[p.h][1]);
        if (p.kind === 'c' && ends(p)) p.kind = 'd';
      }
      {
        aims = aims.filter(p => t - p.t < AIMS);
        for (const p of aims) {
          const a = arm[p.h],
            y = a.v[1] - hy;
          if (p.kind === 'u' ? y > p.deep : a.ext >= p.wideAt) p.deep = y;
          p.wideAt = Math.max(p.wideAt, a.ext);
          const w = net && net.where(p.h, hy);
          p.hy = Math.max(p.hy, hy);
          if (w) p.to = level(p, w);
          p.low = p.to ? p.to.y < BODY[p.kind] : p.deep < DEEP[p.kind];
        }
      }
      says = tells || [null, null];
      const go = (a, j, kind) => {
        const p = arms[j].last,
          dt = p ? Math.max(0.02, t - p.t) : 1;
        const rise = p ? (a.v[1] - p.v[1]) / dt : 0;
        const g = j ? 1 : -1,
          from = Math.min(...turns.filter(q => t - q[0] < 0.45).map(q => g * q[1]));
        /* way of the fist from the shoulder, in arms a second: a bent punch is as fast as a straight one */
        const p_ = {
          t,
          h: j,
          kind,
          wide,
          hy,
          from,
          rot: g * -yaw - from,
          deep: a.v[1] - hy,
          wideAt: a.ext,
          low: false,
          speed: p ? len(sub(a.v, p.v)) / a.L / dt : 1,
          d2: a.d2,
          y: a.v[1],
          rise,
          open: a.ext,
          /* how much the network thought of a straight; without it, the arm alone tells */
          doubt: says[j] ? says[j][1] : 1,
          aim: ax.deg + (Math.atan2(a.v[0], a.v[2]) * 180) / Math.PI,
        };
        p_.least = SLOW * clamp((SPARSE[1] - dt) / (SPARSE[1] - SPARSE[0]), 0, 1);
        p_.no = p_.speed < p_.least;
        p_.to = net && level(p_, net.where(j, hy));
        p_.low = p_.to ? p_.to.y < BODY[kind] : p_.deep < DEEP[kind];
        aims.push(p_);
        told.push(p_);
        live.push(p_);
        return p_;
      };
      /* the small network tells which punch leaves; without it, the arm that opens does */
      arm.forEach((a, j) => {
        const z = arms[j],
          p = z.last,
          dt = p ? Math.max(0.02, t - p.t) : 1;
        if (net) {
          const q = tells[j];
          if (q) {
            const some = 1 - q[0];
            if (z.up) {
              z.up = some > OFF;
              /* the first reading of a punch may mislead: the next one corrects its kind */
              if (z.up && z.told && t - z.told.t < FIX)
                z.told.kind = best(q) === 'c' && ends(z.told) ? 'd' : best(q);
            } else if (some > ON) {
              z.up = true;
              const k = best(q),
                w = z.told;
              if (w && !w.no && t - w.t < AGAIN && !(w.kind === 'd' && k === 'd')) z.told = null;
              else z.told = go(a, j, k);
            }
          }
        } else if (z.up) {
          z.hi = Math.max(z.hi, a.ext);
          if (a.ext < SAFE || a.ext < z.hi - BACK) {
            z.up = false;
            z.lo = a.ext;
          }
        } else {
          z.lo = Math.min(z.lo, a.ext);
          const speed = p ? (a.ext - p.ext) / dt : 0;
          if (a.ext > GO && a.ext > z.lo + 0.13 && speed > 0.7) {
            z.up = true;
            z.hi = a.ext;
            const w = trail.filter(q => t - q[j][2] < 0.23),
              kind =
                Math.min(...w.map(q => q[j][1])) < -18.5
                  ? 'u'
                  : Math.max(...w.map(q => q[j][0])) > 10
                    ? 'c'
                    : 'd';
            go(a, j, kind);
          }
        }
        z.last = { t, ext: a.ext, v: a.v };
      });
      /* nearer or farther than usual, m: his size on the picture, the camera being some 3 m away */
      S.out = {
        t,
        left,
        up,
        arm,
        crouch: clamp(b('hip') - q.hip, -0.04, 0.35),
        side: clamp((q.x - b('x')) / Math.max(0.65, Math.cos(ax.deg / 57.29578)), -0.3, 0.3),
        /* the head, m, against its usual place: read on the picture, no depth; turned away from the
           camera, a part of his way to the side goes in depth and is not seen: given back */
        hx: clamp((q.head - b('head')) / Math.max(0.65, Math.cos(ax.deg / 57.29578)), -0.5, 0.5),
        hy,
        near: pos.near,
        /* forward, rad: what the points in the room do not show */
        lean: pos.lean,
        feet: o.cut ? null : [b('fw'), b('fd')],
        step: clamp(q.fx - b('fx'), -0.8, 0.8),
      };
      return S.out;
    }
    /* what the network says of each arm: [nothing, straight, hook, uppercut] or null */
    S.says = () => says;
    S.axis = () => ax.deg;
    function punches() {
      const r = told;
      told = [];
      return r;
    }
    return S;
  }
  /* what lib/reseau/gestes.js looks at: each arm from its shoulder, outwards / up / forward, in the room and on
     the picture, and the body */
  function Look() {
    const ks = [];
    return (t, o, R, axis = 0) => {
      const J = o.J.map(p => {
          const w = M.tapp(R, p);
          return spin([w[0], -w[1], -w[2]], axis);
        }),
        P = o.P,
        m2 = (a, b) => [(P[a][0] + P[b][0]) / 2, (P[a][1] + P[b][1]) / 2],
        s = m2(16, 17),
        h = m2(1, 2),
        f = m2(7, 8),
        l = sub(J[16], J[17]);
      ks.push(
        Math.hypot(s[0] - h[0], s[1] - h[1]) /
          Math.max(0.2, len(mul(sub(add(J[16], J[17]), add(J[1], J[2])), 0.5))),
      );
      if (ks.length > 12) ks.shift();
      const k = median(ks);
      return {
        arms: [0, 1].map(j => {
          const g = j ? -1 : 1,
            out = v => [g * v[0], v[1], v[2]],
            S = J[16 + j],
            E = J[18 + j],
            H = J[20 + j],
            px = i => [(g * (P[i][0] - P[16 + j][0])) / k, -(P[i][1] - P[16 + j][1]) / k];
          return {
            v: out(sub(H, S)),
            e: out(sub(E, S)),
            px: [...px(20 + j), ...px(18 + j)],
            L: len(sub(E, S)) + len(sub(H, E)),
          };
        }),
        body: {
          axis,
          yaw: Math.atan2(l[2], l[0]),
          sway: ((P[24][0] + P[25][0] + P[26][0]) / 3 - h[0]) / k,
          drop: (f[1] - h[1]) / k,
        },
      };
    };
  }
  Joueur.Look = Look;
  Joueur.force = force;
  g.Joueur = Joueur;
})(typeof window !== 'undefined' ? window : globalThis);
