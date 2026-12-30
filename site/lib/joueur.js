/* The boxer in front of the camera -> what his mannequin has to do. Joueur(weights of lib/gestes.js) -> {
   push(t, obs, R), out, punches() }. No screen, no camera.
   obs: { P px, J m (camera), U } as Light gives, cut: the feet are out of the picture. Everything goes out
   seen from the boxer: [to his left, up, forward], forward = towards the camera = towards the other boxer.
   Copied: trunk, arms, head to the side, knees. A punch is told as soon as the arm leaves, the end of its
   way is left to the fight. */
(function (g) {
  const M = g.M3,
    { sub, add, mul, dot, cross, len, unit, median } = M,
    clamp = (x, a, b) => Math.max(a, Math.min(b, x));
  const GO = 0.57,
    SAFE = 0.52,
    /* arm: 1 = straight; guard .35 to .45, dodges under .55, punches .7 to .9 (film of one boxer,
       29/12/2026) */
    BACK = 0.11;
  /* turn of the shoulders a good punch has one reading after it left, deg; feet: in widths of shoulders
     (first film: guard 1, punches 1 to 1.7) */
  const ON = 0.6,
    OFF = 0.25,
    FIX = 0.2 /* s */,
    best = q =>
      'dcu'[[1, 2, 3].reduce((m, i) => (q[i] > q[m] ? i : m), 1) - 1]; /* how sure the network must be */
  const SOON = 5,
    /* arm, 1 = straight: a hook stays bent (first fight filmed: hooks .71 to .75, straight punches .88 to
       .98). Lower, long hooks of the simulated boxers are lost */
    LONG = 0.9;
  /* slower than SLOW arms a second just after it left: not a punch, a hand that moves. The same arm again
     before AGAIN s, unless two straight punches: it is coming back. Second fight filmed, 30/12/2026: real
     punches 2.7 and more, wrong ones 2.4 and less */
  const SLOW = 1.4,
    SPARSE = [
      0.075, 0.14,
      /* s between readings: the farther apart, the slower a real punch looks; from the second on, nothing is
       refused */
    ],
    JUDGE = 0.125 /* s: before the fight counts it */,
    AGAIN = 0.42,
    AHEAD = 40; /* deg: a straight arm that points to the side is a hook being prepared */
  /* to the body: height of the fist against the usual shoulder, m, where the arm is most open, or at the
     top of an uppercut. Second fight filmed: to the body -.10 to -.33, to the head -.05 and more. Looked
     at for AIMS s */
  const DEEP = { d: -0.12, c: -0.15, u: -0.06 },
    AIMS = 0.28;
  const FULL = { d: 40, c: 45, u: 24 },
    WIDE = [0.65, 0.95, 1.8, 2.3];
  /* The axis of his punches: he may aim at the boxer on the screen and not at the camera. Axe(start deg)
     -> { deg, saw(aim deg), rest(dt) }. Learnt from his straight arms, moved slowly: the memory of the
     network must not jump */
  const NEED = 3 /* two are enough if they agree */,
    AGREE = 25,
    KEEP = 8,
    TURN = 25 /* deg a second */,
    WAY = 80;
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
    const v = clamp(0.4 + p.speed * 0.22, 0.5, 1.3) /* 1 arm a second: a push, 3 and more: a real punch */,
      turn = clamp((p.rot || 0) / FULL[p.kind], 0, 1),
      w = p.wide,
      [a, b, c, d] = WIDE,
      feet =
        w === null ? 1 : w < b ? clamp((w - a) / (b - a), 0, 1) : w > c ? clamp((d - w) / (d - c), 0, 1) : 1;
    return {
      pow: clamp(v * (0.6 + 0.6 * turn) * (0.65 + 0.35 * feet), 0.25, 1.55),
      turn,
      feet,
      narrow: w !== null && w < b,
      seen: w !== null,
    };
  }
  function Joueur(weights, { axis = 0 } = {}) {
    const ax = Axe(axis);
    let before = null;
    const net = weights ? g.Gestes(weights) : null,
      look = Look();
    let aims = [],
      base = [],
      arms = [0, 1].map(() => ({ up: false, hi: 0, lo: 1, last: null })),
      told = [],
      S = { out: null, push, punches },
      ks = [],
      trail = [],
      live = [],
      turns = [];
    const loc = (R, v) => {
      const w = M.tapp(R, v);
      return spin([w[0], -w[1], -w[2]], ax.deg / 57.29578);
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
        s2 = m2(16, 17),
        h2 = m2(1, 2),
        f2 = m2(7, 8),
        tall = Math.hypot(s2[0] - h2[0], s2[1] - h2[1]) / Math.max(0.2, len(sub(sh, hip)));
      ks.push(tall);
      if (ks.length > 12) ks.shift();
      const k = median(ks);
      base.push({
        t,
        hip: (f2[1] - h2[1]) / k,
        x: (h2[0] - f2[0]) / k,
        head: ((P[24][0] + P[25][0] + P[26][0]) / 3 - f2[0]) / k,
        high: (f2[1] - (P[24][1] + P[25][1] + P[26][1]) / 3) / k,
        k,
        fx: f2[0] / k,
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
      /* an arm that ends straight is not a hook */
      for (const p of live)
        if (p.kind === 'c' && p.open > LONG && Math.abs(p.aim - ax.deg) < AHEAD) p.kind = 'd';
      {
        const down = b('high') - q.high;
        aims = aims.filter(p => t - p.t < AIMS);
        for (const p of aims) {
          const a = arm[p.h],
            y = a.v[1] - down;
          if (p.kind === 'u' ? y > p.deep : a.ext >= p.wideAt) p.deep = y;
          p.wideAt = Math.max(p.wideAt, a.ext);
          p.low = p.deep < DEEP[p.kind];
        }
      }
      const tells = net ? net.see(t, ...(s => [s.arms, s.body])(look(t, o, R, ax.deg / 57.29578))) : null;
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
          from,
          rot: g * -yaw - from,
          deep: a.v[1] - (b('high') - q.high),
          wideAt: a.ext,
          low: false,
          speed: p ? len(sub(a.v, p.v)) / a.L / dt : 1,
          d2: a.d2,
          y: a.v[1],
          rise,
          open: a.ext,
          aim: ax.deg + (Math.atan2(a.v[0], a.v[2]) * 180) / Math.PI,
        };
        p_.least = SLOW * clamp((SPARSE[1] - dt) / (SPARSE[1] - SPARSE[0]), 0, 1);
        p_.no = p_.speed < p_.least;
        p_.low = p_.deep < DEEP[kind];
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
                z.told.kind =
                  best(q) === 'c' && z.told.open > LONG && Math.abs(z.told.aim - ax.deg) < AHEAD
                    ? 'd'
                    : best(q);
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
        side: clamp(q.x - b('x'), -0.3, 0.3),
        /* the head, m, against its usual place: read on the picture, no depth; turned away from the
           camera, a part of his way to the side goes in depth and is not seen: given back */
        hx: clamp((q.head - b('head')) / Math.max(0.65, Math.cos(ax.deg / 57.29578)), -0.5, 0.5),
        hy: clamp(b('high') - q.high, -0.05, 0.5),
        /* few readings: a step back must be followed at once */
        near: clamp(3 * (1 - b('k') / median(ks.slice(-SOON))), -0.6, 0.6),
        step: clamp(q.fx - b('fx'), -0.8, 0.8),
      };
      return S.out;
    }
    S.axis = () => ax.deg;
    function punches() {
      const r = told;
      told = [];
      return r;
    }
    return S;
  }
  /* what lib/gestes.js looks at: each arm from its shoulder, outwards / up / forward, in the room and on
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
