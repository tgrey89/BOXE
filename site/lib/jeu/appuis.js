/* The legs under a body that moves: weight on one foot, pelvis that follows, heel of the other foot that
   rises. Appuis(sk) -> { pelvis, heel, pivot, tilt: a dodge, a punch; plant,
   legs, reach: the feet of the person }. sk: Squelette.
   No decision here: combat.js says how much */
(function (g) {
  if (typeof require === 'function')
    ['../reglages/reglages.js', '../commun/m3.js', '../commun/quat.js', './squelette.js'].forEach(f =>
      require(f),
    );
  const { ROLL, FOLLOW, TWIST, HEEL, TILT, NECK, AWAY, AROUND, STEP, LIFT, SOLE } = g.REGLAGES.appuis,
    { sub, add, mul, dot, cross, clamp, unit, wrap, len, lerp, ease } = g.M3,
    { mul: qm, turn: qv, about: qa, aboutY: qy, axes, slerp } = g.Quat;
  function Appuis(sk) {
    const { K, place, at, HEAD, bend } = sk,
      LEGS = g.Squelette.B.leg,
      /* the ball of the foot, from the ankle, at rest */
      BALL = mul([0, -0.15, -0.075], K),
      /* axis that takes the top of the body to his left */
      side = rt => cross([0, 1, 0], rt);
    /* load: -1 all on the right foot, 1 on the left one. rt: his left, in the hall. The hip that carries
       goes down, the pelvis turns a little with the shoulders; the knees go with it, the feet do not */
    function pelvis(q, load, rt, drive = 0) {
      const yaw = v => Math.atan2(-v[2], v[0]),
        x = b => qv(q[b], [1, 0, 0]),
        turn = clamp(wrap(yaw(x(3)) - yaw(x(0))) * FOLLOW, -TWIST, TWIST) + drive,
        d = qm(qa(side(rt), ROLL * load), qy(turn));
      for (const b of [0, ...LEGS.flatMap(l => l.slice(0, 2))]) q[b] = qm(d, q[b]);
    }
    /* the heel rises by w (0 to 1), the ball of the foot stays: the new place of the ankle */
    function heel(q, foot, goal, w) {
      const toe = qv(q[foot], BALL),
        flat = unit([toe[0], 0, toe[2]]),
        /* already on his toes in the recording: not twice */
        now = Math.max(0, Math.asin(clamp(-toe[1] / (0.168 * K), -1, 1)) - 0.46),
        a = Math.max(0, HEEL * w - now);
      if (a < 1e-3) return goal;
      const d = qa(unit(cross([0, 1, 0], flat)), a);
      q[foot] = qm(d, q[foot]);
      return sub(add(goal, toe), qv(d, toe));
    }
    /* the foot turns on its ball by a rad */
    function pivot(q, foot, goal, a) {
      const toe = qv(q[foot], BALL),
        d = qy(a);
      q[foot] = qm(d, q[foot]);
      return sub(add(goal, toe), qv(d, toe));
    }
    /* the trunk leans to the side until the head is `far` m from the hips, to his left */
    function tilt(q, root, rt, far) {
      /* the neck straightens up and takes some of it back: a second time for what is left */
      let left = TILT;
      for (let n = 0; n < 2; n++) {
        const h = sub(at(q, place(q, root), 6, HEAD), root),
          a = clamp(Math.atan2(far, h[1]) - Math.atan2(dot(h, rt), h[1]), -left, left);
        bend(q, side(rt), a, NECK);
        left -= Math.abs(a);
      }
    }
    /* the feet of the person: they stay where they are put, and step one at a time when the body has gone
       away from them. S: kept from one picture to the next, {} at first. home: [{ x: to his left, z:
       forward, yaw }], from the point pos. ank: where the ankles are, for the first time
       -> [{ p: ankle, yaw, air: 0 on the floor to 1 }] */
    function plant(S, { pos, rt, fw, home, ank, dt }) {
      const face = Math.atan2(fw[0], fw[2]),
        goal = home.map(h => ({
          p: add(pos, add(mul(rt, h.x), mul(fw, h.z))),
          yaw: face + h.yaw,
        }));
      S.feet = S.feet || ank.map((p, j) => ({ p: [p[0], 0, p[2]], yaw: goal[j].yaw, a: 1 }));
      const go = S.was ? mul(sub(pos, S.was), 1 / Math.max(dt, 1e-3)) : [0, 0, 0];
      S.was = pos.slice();
      S.go = S.go ? add(S.go, mul(sub(go, S.go), Math.min(1, dt / 0.1))) : go;
      const off = S.feet.map((f, j) => {
        const d = sub(goal[j].p, f.p);
        return Math.hypot(d[0], d[2]) + AROUND * Math.abs(wrap(goal[j].yaw - f.yaw));
      });
      const j = off[0] > off[1] ? 0 : 1,
        other = S.feet[1 - j];
      if (S.feet[j].a >= 1 && off[j] > AWAY && other.a > 0.7)
        Object.assign(S.feet[j], { a: 0, from: S.feet[j].p, turn: S.feet[j].yaw });
      return S.feet.map((f, i) => {
        if (f.a < 1) {
          f.a = Math.min(1, f.a + dt / STEP);
          const w = ease(f.a),
            /* a little ahead: the body goes on */
            to = add(goal[i].p, mul([S.go[0], 0, S.go[2]], STEP * 0.5));
          f.p = lerp(f.from, to, w);
          f.yaw = f.turn + wrap(goal[i].yaw - f.turn) * w;
        }
        const air = f.a < 1 ? Math.sin(Math.PI * f.a) : 0;
        return { p: [f.p[0], SOLE + LIFT * air, f.p[2]], yaw: f.yaw, air };
      });
    }
    /* pelvis and legs of his own, not those of a recording: the pelvis between feet and shoulders, the knees
       over the feet. w: 0 recording, 1 his own */
    function legs(q, feet, shoulders, w) {
      const up = [0, 1, 0],
        facing = a => axes([Math.cos(a), 0, -Math.sin(a)], [-Math.sin(a), 0, -Math.cos(a)], up),
        mid = feet[0].yaw + wrap(feet[1].yaw - feet[0].yaw) / 2,
        set = (b, r) => {
          q[b] = slerp(q[b], r, w);
        };
      set(0, facing(mid + clamp(wrap(shoulders - mid) * FOLLOW, -TWIST, TWIST)));
      feet.forEach((f, j) => {
        const F = facing(f.yaw),
          s = qv(F, [1, 0, 0]);
        /* bent a little, so that the knee knows its way */
        set(LEGS[j][0], qm(qa(s, -0.35), F));
        set(LEGS[j][1], qm(qa(s, 0.35), F));
        set(LEGS[j][2], F);
      });
    }
    /* hips low enough for both feet to reach the floor */
    function reach(q, root, ank) {
      const G = place(q, root);
      let y = root[1];
      LEGS.forEach((l, j) => {
        const A = sk.joint(q, G, l[0]),
          long = 0.985 * (len(sub(sk.Jn[l[1]], sk.Jn[l[0]])) + len(sub(sk.Jn[l[2]], sk.Jn[l[1]]))),
          flat = Math.hypot(A[0] - ank[j][0], A[2] - ank[j][2]);
        y = Math.min(y, root[1] + ank[j][1] + Math.sqrt(Math.max(0.01, long * long - flat * flat)) - A[1]);
      });
      return [root[0], y, root[2]];
    }
    return { pelvis, heel, pivot, tilt, plant, legs, reach };
  }
  g.Appuis = Appuis;
})(typeof window !== 'undefined' ? window : globalThis);
