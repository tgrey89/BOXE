/* Two boxers driven by real captures. Combat(asset, meta, floats, rnd) -> { step(dt) -> events, F:
   fighters }. No screen here.
   A fighter always plays a piece of a real take. When a piece ends, the next one is searched among all the
   pictures: near the present pose, and doing what is wanted (come closer, go round, throw such a punch in
   half a second).
   Then: feet held on the floor, fist led to its target, dodge, guard and shock added on top. y up, m, s.
   Bones: rotation in the world [x, y, z, w]. */
(function (g) {
  if (typeof require === 'function')
    [
      '../reglages/reglages.js',
      '../commun/m3.js',
      '../commun/quat.js',
      './squelette.js',
      './prises.js',
      './appuis.js',
      './suivi.js',
      './contacts.js',
      './cible.js',
    ].forEach(f => require(f));
  const M = g.M3,
    { add, sub, mul, dot, cross, len, unit, lerp, clamp, ease, wrap } = M,
    FPS = 30;
  const { mul: qm, inv: qc, turn: qv, about: qa, aboutY: qy, axes: mq, slerp, between, I } = g.Quat,
    { B } = g.Squelette;
  const LEVELS = g.REGLAGES.niveaux,
    { LIFE, BLOCKED, HAND, COUNTER, STUN } = g.REGLAGES.coups,
    { SOON } = g.REGLAGES.sons,
    { FAR, NEAR, ROPES, TOUCH, LUNGE, RUSH, COME, LATE, GUARD } = g.REGLAGES.deplacement,
    { BEND, HIPS, KNEES, BACKWARD } = g.REGLAGES.posture,
    { BODY: TRUNK, ARMS } = g.REGLAGES.suivi,
    { DRIVE, PIVOT, PUSH, QUICK, BREATH, FULL, CALM, SOFT, SOLE, WIDE, DEEP, USUAL, OUT } = g.REGLAGES.appuis,
    { SLIP, ASIDE, BACK, PACE, LATER, BELLY, FACE, WAIT } = g.REGLAGES.deplacement;
  function Combat(asset, meta, X, rnd = Math.random, opt = {}) {
    const lv = LEVELS[opt.level || 0],
      sk = g.Squelette(asset, meta.height),
      { K, Jn, HEAD, place, at, joint, fistOf, turn, bend, ik } = sk;
    /* the face, seen from its owner: left eye, right eye, nose, mouth, left cheek, right cheek */
    const ZONE = [
      [0.034, -0.138, 0.893],
      [-0.034, -0.138, 0.893],
      [0, -0.158, 0.862],
      [0, -0.147, 0.832],
      [0.05, -0.112, 0.858],
      [-0.05, -0.112, 0.858],
    ].map(p => mul(p, K));
    const { lib, all, left, reach } = g.Prises(sk, meta, X),
      feet = g.Appuis(sk);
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
      lock: [null, null],
      slide: [
        [0, 0, 0],
        [0, 0, 0],
      ],
      ex: null,
      side: rnd() < 0.5 ? 1 : -1,
      sideT: 2,
      stat: { hit: 0, block: 0, miss: 0, thrown: 0 },
    }));
    /* boxer 0 may be led by a person: opt.human = Joueur() */
    if (opt.human) Object.assign(F[0], { human: opt.human, hits: [], see: null });
    /* and the other one then thinks: adversaire.js */
    const cible = g.Cible(),
      ad = opt.human ? g.Adversaire(opt.style, lv, rnd) : null;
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
    /* the punch to throw: kind, h: hand (null: either), n: how many in the series (null: drawn later),
       sure and
       firm: price of another kind and of the other hand. want { kind, hand }: one precise punch, asked by
       the page */
    function choose(o, want) {
      const r = rnd();
      if (want) return { kind: want.kind, h: want.hand, n: 1, sure: 3, firm: 3, within: want.within };
      if (o.human) return { ...ad.plan(), firm: 0.15 };
      return { kind: r < 0.62 ? 'd' : r < 0.86 ? 'c' : 'u', h: null, n: null, sure: 0.25, firm: 0 };
    }
    function attack(f, d, want) {
      const o = F[1 - f.i],
        idea = choose(o, want),
        /* pictures before it lands. within: s asked for, once slowed down */
        [soon, late] = idea.within
          ? idea.within.map(x => x * FPS * (opt.warn || lv.warn * ad.style.warn))
          : [11, 19];
      const s = search(f, s => {
        const p = s.next;
        if (!p || !left[s.k]) return 1e9;
        const n = p.f - s.t;
        if (n < soon || n > late) return 1e9;
        if (s.last && s.t - s.last.f < 5) return 1e9;
        const e = lib[s.k][p.f],
          go = qv(qy(-s.face), sub(e.r, s.r)),
          q = reach({ ...p, k: s.k }),
          gap = d - (q[2] + go[2]) - 0.1;
        return (
          (p.k === idea.kind ? 0 : idea.sure) +
          (idea.h !== null && p.h !== idea.h ? idea.firm : 0) +
          2.2 * gap * gap +
          (Math.abs(gap) > 0.45 ? 0.6 : 0) +
          Math.abs(q[0]) * 0.3
        );
      });
      if (!s) return;
      /* how many punches of the real series are kept */
      const S = meta.takes[s.k].punch,
        i0 = S.findIndex(p => p.f >= s.t),
        n = idea.n === null ? 1 + Math.floor(rnd() * 3.2) : idea.n,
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
      if (o.human) {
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
    const { shapes, deep, solve: contacts, inside } = g.Contacts(sk, asset, F);
    function step(dt) {
      const n = Math.max(1, Math.ceil(dt * 119)),
        ev = [];
      for (let i = 0; i < n; i++) ev.push(...move(dt / n));
      return ev;
    }
    function move(dt) {
      const ev = [],
        d = dist();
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
              leave(f, o, h, lead, d, ev);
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
        if (over && f.t < 1e9) next(f, o, d, back);
        if (f.stun > 0) f.stun -= dt;
      }
      for (const f of F) if (f.human) lead(f, dt, ev);
      /* never one inside the other, never out of the ring */
      {
        const e = (NEAR - dist()) * Math.min(1, dt * 7);
        if (e > 0) {
          const u = [Math.sin(dirTo(F[0], F[1])), 0, Math.cos(dirTo(F[0], F[1]))];
          F[0].pos = add(F[0].pos, mul(u, -e / 2));
          F[1].pos = add(F[1].pos, mul(u, e / 2));
        }
        for (const f of F) for (const i of [0, 2]) f.pos[i] = clamp(f.pos[i], -ROPES, ROPES);
      }
      for (const f of F) pose(f, dt);
      for (const f of F) strike(f, dt);
      contacts(dt);
      for (const f of F) for (const z of f.face) z.flow += (z.blood - z.flow) * Math.min(1, dt * 0.5);
      return ev;
    }
    /* his punch leaves: what the other does, where it goes, and what the person is told */
    function leave(f, o, h, lead, d, ev) {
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
      if (o.human && h === f.plan.L[0])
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
    /* the piece is over: strike, or move. back: he strikes back at once */
    function next(f, o, d, back) {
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
    function land(f, o, h, ev) {
      h.state = 2;
      const c = f.gap[h.h],
        on = !h.dodged && (h.body ? c.trunk < 0.03 : c.head < 0.025),
        type = h.dodged
          ? 'miss'
          : on && !h.air && h.out !== 'block'
            ? 'hit'
            : c.arm < (o.human ? 0.07 : h.out === 'block' && f.human ? GUARD : 0.04) ||
                (h.out === 'block' && on)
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
        const pw = (type === 'hit' ? 1 : BLOCKED) * HAND[h.h] * (h.pow || 0.8 + 0.4 * rnd()) * f.wind.power();
        /* tired: he strikes less hard, and a punch hurts him more */
        shock(o, way, pw, h.body, h.k_ === 'c' ? (h.h ? -9 : 9) : 0);
        o.hp = Math.max(
          opt.floor || 0,
          o.hp -
            (opt.mild || 1) *
              (type === 'hit' ? (h.body ? LIFE.body : LIFE.head) : LIFE.block) *
              pw *
              o.wind.hurt() *
              (o.human ? lv.hard : f.human ? lv.soft : 1),
        );
        o.wind.took(type, pw, h.body);
        if (type === 'hit' && pw > 1) o.stun = STUN;
        h.pw = pw;
        if (type === 'hit' && !h.body) wound(f, o, h.zone, pw * (opt.mild || 1));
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
    /* a push on the body: springs, [bend of the trunk, bend of the head], axis x angle */
    /* the punch of the person: it left, the arm is taken to its target in the time a punch takes */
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
        if (dist() > FAR) {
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
        /* his fist is there: the sound does not wait for the step nor for a height read late
           (opt.thud). Never for a hand judged too slow, a punch the other one dodges, or one still far */
        if (h.state === 1 && h.heard === undefined && h.u <= dt && opt.thud && !h.p.no && !h.air) {
          h.heard = (h.need || 0) < SOON;
          const block = h.out === 'block';
          if (h.heard)
            opt.thud({
              block,
              body: !!h.p.low,
              pw:
                (block ? BLOCKED : 1) *
                HAND[h.h] *
                Joueur.force(h.p).pow *
                (h.open ? COUNTER : 1) *
                f.wind.power(),
            });
        }
        /* the kind may be corrected while the fist is on its way */
        if (h.state === 1) {
          h.k_ = h.p.kind;
          h.body = !!h.p.low;
          h.lo += clamp((h.body ? 1 : 0) - h.lo, -dt * 9, dt * 9);
          /* the height of an uppercut is known late */
          if (h.u <= dt && (h.held = (h.held || 0) + dt) < WAIT[h.k_]) h.u = dt + 0.001;
          /* where his fist arrives; the reading gets surer on the way, the glove glides */
          if (h.p.to) {
            const c = (h.spot = cible.of(h.p));
            if (h.body) h.side_ = lerp(h.side_ || [0, 0, 0], [c.left, c.up, 0], Math.min(1, 12 * dt));
            else {
              h.zone = c.zone;
              h.mark = lerp(h.mark || ZONE[c.zone], ZONE[c.zone], Math.min(1, 12 * dt));
            }
          }
        }
        if (h.state === 1) {
          if (h.need) {
            /* he goes to the other one with a short step, never a leap: LUNGE m/s, picking up speed; the
               other one comes in for the rest; a bent arm still too far waits a little, and so does a fist
               read low at first that is still on its way up to the head */
            const u_ = [Math.sin(dirTo(f, o)), 0, Math.cos(dirTo(f, o))],
              want = clamp(h.need, -0.12, 0.5) / Math.max(dt, h.u + dt);
            h.go = clamp(want, (h.go || 0) - RUSH * dt, (h.go || 0) + RUSH * dt);
            h.go = clamp(h.go, -1, LUNGE);
            f.pos = add(f.pos, mul(u_, h.go * dt));
            if (want > h.go) o.pos = add(o.pos, mul(u_, -Math.min(COME, want - h.go) * dt));
            const far = h.need > 0.06 || Math.abs((h.body ? 1 : 0) - h.lo) > 0.1;
            if (far && h.u <= dt && (h.late = (h.late || 0) + dt) < LATE) h.u = dt + 0.001;
          }
          if (h.u <= 0 && h.p.no) {
            /* too slow to be a punch */
            f.stat.thrown--;
            h.u = -9;
          } else if (h.u <= 0) {
            h.force = Joueur.force(h.p);
            h.pow = h.force.pow * (h.open ? COUNTER : 1);
            land(f, o, h, ev);
            cible.saw(h.p);
            ev[ev.length - 1].spot = h.spot && h.spot.name;
            ev[ev.length - 1].to = h.p.to;
            ev[ev.length - 1].force = h.force;
            ev[ev.length - 1].speed = h.p.speed;
            ev[ev.length - 1].aim = h.p.aim;
            ev[ev.length - 1].heard = !!h.heard;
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
    /* the head never stays in place: side, forward, down; off the line, on the other side of the arm that
       punches */
    function sway(f, q, root, rt, fw, dt) {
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
      f.load = m.p[0] / FULL;
      const ax = add(mul(fw, -m.p[0]), mul(rt, m.p[1])),
        a = len(ax);
      if (a > 1e-4) bend(q, unit(ax), a, 0.1);
      return root;
    }
    /* the dodge or the cover */
    function evade(f, q, root, rt, fw, dt) {
      /* dodge: known in advance, the head is out when the glove passes */
      if (f.ex) {
        const e = f.ex;
        e.a += dt;
        const T = e.at,
          w = e.a < T ? ease(e.a / Math.max(0.12, T * 0.9)) : ease(1 - (e.a - T - 0.06) / 0.34);
        if (e.a > T + 0.42) f.ex = null;
        else if (e.kind === 'slip') {
          root = add(root, add(mul(rt, 0.07 * e.side * w), [0, -0.07 * w, 0]));
          f.load += e.side * w;
          const ax = add(mul(fw, -e.side * 0.5 * w), mul(rt, 0.22 * w)),
            a = len(ax);
          if (a > 1e-4) bend(q, unit(ax), a, 0.15);
        } else if (e.kind === 'roll') {
          const u = clamp((e.a - T) / 0.3, -1, 1);
          root = add(root, add(mul(rt, 0.1 * e.side * u * w), [0, -0.24 * w, 0]));
          f.load += e.side * u * w;
          const ax = add(mul(rt, 0.5 * w), mul(fw, -e.side * 0.3 * u * w)),
            a = len(ax);
          if (a > 1e-4) bend(q, unit(ax), a, -0.1);
        } else if (e.kind === 'pull') {
          root = add(root, mul(fw, -0.09 * w));
          bend(q, rt, -0.42 * w, 0.35);
        } else f.cover = w;
      } else f.cover = 0;
      return root;
    }
    /* the shock of a punch, trunk and head: two springs */
    function shaken(f, dt) {
      /* shock */
      for (const i of [0, 1]) {
        const k = i ? 150 : 90,
          c = i ? 15 : 13,
          s = f.shock[i];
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
    }
    /* knocked out, on the way to the floor. low: 0 to 1 */
    function lie(f, q, root, low) {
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
      return root;
    }
    /* the person: feet planted as his own are, whatever the recording does */
    function plant(f, q, root, rt, fw, y, low, dt) {
      const s = (f.soles = f.soles || { w: 0, x: USUAL[0], z: USUAL[1] }),
        k = Math.min(1, dt / 0.5),
        n = f.see.feet;
      if (n) {
        s.x += (clamp(n[0], ...WIDE) - s.x) * k;
        s.z += (clamp(n[1], -DEEP, DEEP) - s.z) * k;
      }
      s.w = Math.min(1, s.w + dt / 0.3);
      const base = place(f.out0.q, [f.pos[0], y, f.pos[2]]),
        L = feet.plant(s, {
          pos: f.pos,
          rt,
          fw,
          home: [1, -1].map(g => ({
            x: (g * s.x) / 2,
            z: (g * s.z) / 2,
            yaw: g * (g * s.z < 0 ? OUT[1] : OUT[0]),
          })),
          ank: B.leg.map(l => joint(f.out0.q, base, l[2])),
          dt: f.fall ? 0 : dt,
        }),
        l = qv(q[3], [1, 0, 0]);
      feet.legs(q, L, Math.atan2(-l[2], l[0]), s.w);
      const turn = f.turn || [0, 0];
      if (!f.fall) feet.pelvis(q, f.held, rt, turn[1] - turn[0]);
      const goal = L.map((a, j) => {
        const free = clamp(((j ? 1 : -1) * f.held - CALM) / (1 - CALM), 0, 1);
        if (f.fall) return a.p;
        /* the foot on the side of the fist turns and its heel rises */
        const foot = B.leg[j][2],
          p = feet.pivot(q, foot, a.p, (j ? 1 : -1) * PIVOT * turn[j]);
        return feet.heel(q, foot, p, Math.max(free, 0.5 * a.air, turn[j] / DRIVE.D));
      });
      if (low) for (const i of [0, 2]) goal[0][i] -= 0.3 * low * f.fall.w[i];
      else root = feet.reach(q, root, goal);
      f.ank = goal;
      goal.forEach((p, j) => ik(q, root, B.leg[j], p, 1));
      return root;
    }
    /* the feet hold the floor. y: height of the hips in the take */
    function stand(f, q, root, y, low, dt) {
      const s = cur(f);
      {
        const base = place(f.out0.q, [f.pos[0], y, f.pos[2]]);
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
          let goal = add(A, f.slide[j]);
          goal[1] = Math.max(goal[1], SOLE);
          if (low) {
            goal[1] += (SOLE - goal[1]) * low;
            if (!j) for (const i of [0, 2]) goal[i] -= 0.3 * low * f.fall.w[i];
          } else if (s.foot[j] && !f.fall)
            goal = feet.heel(q, B.leg[j][2], goal, clamp(((j ? 1 : -1) * f.held - CALM) / (1 - CALM), 0, 1));
          f.ank = f.ank || [];
          f.ank[j] = goal;
          ik(q, root, B.leg[j], goal, 1);
        }
      }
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
          const w = 1 - ease(b.a);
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
      f.load = 0;
      if (f.human) root = copy(f, q, root, rt, fw, dt) || root;
      else root = sway(f, q, root, rt, fw, dt);
      {
        const G = place(q, root);
        f.aim = at(q, G, 6, HEAD);
        f.belly = add(at(q, G, 2, Jn[2]), mul(fw, 0.1));
      }
      root = evade(f, q, root, rt, fw, dt);
      shaken(f, dt);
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
        root = lie(f, q, root, low);
      }
      /* weight on one leg, feet on the floor */
      f.held = (f.held || 0) + (clamp(f.load, -1, 1) - (f.held || 0)) * (1 - Math.exp(-dt / SOFT));
      if (f.human && f.see) root = plant(f, q, root, rt, fw, y, low, dt);
      else {
        if (!f.fall) feet.pelvis(q, f.held, rt);
        stand(f, q, root, y, low, dt);
      }
      f.q = q;
      f.root = root;
      f.G = place(q, root);
    }
    const UP1 = [0, 1].map(j => unit(sub(Jn[B.arm[j][1]], Jn[B.arm[j][0]]))),
      FO1 = [0, 1].map(j => unit(sub(Jn[B.arm[j][2]], Jn[B.arm[j][1]])));
    /* his punch starts from the floor: the hip of that side goes forward first, the weight to the other leg */
    function drive(f, dt) {
      const k = 1 - Math.exp(-dt / QUICK),
        to = [0, 0];
      for (const h of f.hits) {
        if (h.p.no || h.state === undefined) continue;
        const w = h.u > 0.03 ? ease((TOUCH - h.u) / (TOUCH - 0.03)) : ease(1 - (-h.u - 0.03) / 0.2),
          /* the hand in front: the foot in front on his side */
          front = (h.h ? -1 : 1) * ((f.soles && f.soles.z) || 1) > 0;
        to[h.h] = Math.max(to[h.h], w * DRIVE[h.k_ === 'd' && !front ? 'D' : h.k_]);
      }
      f.turn = (f.turn || [0, 0]).map((v, i) => v + (to[i] - v) * k);
      f.load += (PUSH * (f.turn[1] - f.turn[0])) / DRIVE.D;
    }
    /* trunk, arms and height of the person; the readings come 8 to 15 times a second: suivi.js goes on
       between them */
    function copy(f, q, root, rt, fw, dt) {
      const s = f.see;
      if (!s) return;
      f.cp = f.cp || { body: g.Suivi(...TRUNK), arms: g.Suivi(...ARMS) };
      /* forward, rad. The camera in front of him reads the depth of the trunk badly: backward is hardly
         believed (a slip sent the figure 18 deg back, 31/12/2026), forward is the most of what the points
         in the room and the picture tell */
      const tip = Math.max(clamp(Math.atan2(s.up[2], s.up[1]), -BACKWARD, BEND), Math.min(s.lean || 0, BEND)),
        b = f.cp.body([s.hx, s.side, s.hy, tip, ...s.left, ...s.up], s.t, dt),
        a_ = f.cp.arms(
          s.arm.flatMap(a => [...a.d1, ...a.d2]),
          s.t,
          dt,
        ),
        dir = n => unit(a_.slice(3 * n, 3 * n + 3)),
        c = {
          hx: b[0],
          side: b[1],
          hy: b[2],
          lean: b[3],
          left: unit(b.slice(4, 7)),
          up: unit(b.slice(7, 10)),
          d: [
            [dir(0), dir(1)],
            [dir(2), dir(3)],
          ],
        };
      /* he breathes on his knees */
      f.air = (f.air || 0) + dt;
      c.hy += BREATH[0] * (1 - Math.cos(2 * Math.PI * BREATH[1] * f.air));
      const W_ = v => add(add(mul(rt, v[0]), [0, v[1], 0]), mul(fw, v[2])),
        z = unit(W_([c.up[0], c.up[1], c.up[1] * Math.tan(c.lean)])),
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
      /* hips and head where they were seen: between the two, the trunk bends */
      root = add(root, mul(rt, c.side));
      feet.tilt(q, root, rt, c.hx - c.side);
      f.load = (c.hx + c.side) / FULL;
      drive(f, dt);
      for (const j of [0, 1]) {
        const [a, b, w] = B.arm[j],
          Q = q[3];
        q[a - 1] = Q;
        q[a] = qm(between(unit(qv(Q, UP1[j])), unit(W_(c.d[j][0]))), Q);
        q[b] = qm(between(unit(qv(q[a], FO1[j])), unit(W_(c.d[j][1]))), q[a]);
        q[w] = q[b];
      }
      /* what is left moves the whole body; the legs bend and follow */
      const h = at(q, place(q, root), 6, HEAD),
        e = clamp(c.hx - ((h[0] - f.pos[0]) * rt[0] + (h[2] - f.pos[2]) * rt[2]), -0.3, 0.3);
      for (const i of [0, 2]) root[i] += rt[i] * e - fw[i] * HIPS * Math.sin(Math.max(0, c.lean));
      root[1] = clamp(root[1] + TALL - c.hy - h[1], KNEES, 0.93);
      return root;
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
        const k = ease(f.fall.a / 0.7),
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
                    Math.abs(h.f - f.t) / FPS > 0.22 ? ease((Math.abs(h.f - f.t) / FPS - 0.22) / 0.2) : 0,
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
              ? ease(1 - u / TOUCH)
              : ease(1 - (-u - 0.03) / 0.17)
            : u > 0
              ? ease(1 - u / 0.24)
              : ease(1 + u / 0.17),
          real = h.air;
        let head = real || !o.G ? o.aim : at(o.q, o.G, 6, h.mark || ZONE[h.zone]);
        const belly =
          o.belly && h.side_ ? add(o.belly, add(mul(rt, h.side_[0]), [0, h.side_[1], 0])) : o.belly;
        /* against a person: the punch goes where the head was, he has time to leave */
        if (o.human && !h.body && o.G) {
          /* the dodge is the way of the head on his own feet: side and height; the steps do not count */
          if (!h.aim || (u > 0.26 && h !== P.L[0])) h.aim = own(f, o);
          else {
            const w_ = own(f, o),
              m = add(mul(rt, w_[0] - h.aim[0]), [0, w_[1] - h.aim[1], 0]),
              l = len(m);
            h.dodged = l > SLIP;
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
          h.lo !== undefined && belly ? lerp(head, belly, h.lo) : h.body ? belly : head,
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
            if (deep([a, z, h.body ? BELLY : FACE], x).d > -0.015) h.out = 'block';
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
    const bones = f => f.q.map((q, b) => ({ q, p: f.G[b] }));
    for (const f of F) pose(f, 1 / 60);
    return {
      step,
      F,
      inside,
      calm: on => {
        opt.calm = on;
      } /* the other one waits */,
      /* one punch now; where: 'tete' or 'corps'; want: { kind: d, c or u, hand: 0 or 1 }, or his choice */
      strikeNow: (i, where, want) => {
        attack(F[i], dist(), want);
        const p = F[i].plan;
        if (p.kind === 'attack') {
          p.L = p.L.slice(0, 1);
          p.stop = p.L[0].f + 9;
          p.L[0].where = where;
        }
      },
      ZONE,
      /* for the measures */
      lib,
      cur,
      bones,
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
