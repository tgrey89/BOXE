/* The entrance before a fight: the other boxer walks out of the tunnel while the camera looks for the
   person, then the view goes up to the ring. No screen here.
   Entree({ asset, meta, X, lib, short }) -> { at(s), skip(), walking, done }. meta, X: site/combat/marche.json
   and marche.bin, a real walk. short: no walk, only the view of the ring.
   at({ dt, ready, tall, home }) -> { from, to: the camera, walker: bones or null, pos: where he is,
   title: 0 to 1, cut: a new shot begins, fov: of this shot, or undefined, behind: seen from his back }.
   ready: the person is in place, the count is on. mid: between the two boxers, both stay in the picture
   while waiting. home: the view of the fight { from, to }, reached before
   the bell. It never holds the fight back: ready cuts the walk */
(function (g) {
  if (typeof require === 'function')
    ['../reglages/reglages.js', '../commun/m3.js', '../commun/quat.js', './squelette.js'].forEach(f =>
      require(f),
    );
  const FPS = 30,
    SET = g.REGLAGES.entree,
    { add, sub, mul, dot, cross, unit, lerp, ease, clamp } = g.M3,
    inv = q => [-q[0], -q[1], -q[2], q[3]],
    { mul: qm, turn: qv, about, aboutY: qy, slerp } = g.Quat;
  /* the walk, turned towards the ring: he leaves from START and goes to -z. One stride of the recording is
     repeated. lib: the boxing takes (Combat().lib), for the punches he throws into the air.
     at(u) -> { bones, pos } */
  function Marche(asset, meta, X, lib) {
    const sk = g.Squelette(asset, meta.height),
      nb = sk.nb,
      W = 4 * nb + 3,
      T = meta.takes[0].T,
      B = g.Squelette.B,
      LEGS = B.leg.flat(),
      LIMBS = [7, 14, ...B.arm.flat()],
      root = t => [0, 1, 2].map(i => X[t * W + 4 * nb + i]),
      turn = (t, k) => [0, 1, 2, 3].map(i => X[t * W + 4 * k + i]),
      a = root(0),
      b = root(T - 1),
      Y = qy(Math.PI - Math.atan2(b[0] - a[0], b[2] - a[2])),
      SEAM = 8;
    /* the stride: two pictures as alike as possible, about one second apart */
    let best = 1e9,
      i0 = SEAM,
      long = T - 1 - SEAM;
    for (let i = SEAM; i < T; i++)
      for (let n = Math.round(0.8 * meta.fps); n < 1.6 * meta.fps && i + n < T; n++) {
        let c = 0;
        for (let k = 0; k < nb; k++) {
          const p = turn(i, k),
            q = turn(i + n, k);
          c += 1 - Math.abs(p[0] * q[0] + p[1] * q[1] + p[2] * q[2] + p[3] * q[3]);
        }
        if (c < best) {
          best = c;
          i0 = i;
          long = n;
        }
      }
    const go = qv(Y, sub(root(i0 + long), root(i0))),
      away = t => qv(Y, sub(root(t), root(i0))),
      pose = f => {
        const i = Math.floor(f),
          j = Math.min(T - 1, i + 1),
          w = f - i;
        return {
          q: Array.from({ length: nb }, (_, k) => slerp(turn(i, k), turn(j, k), w)),
          p: lerp(away(i), away(j), w),
          y: lerp(root(i), root(j), w)[1],
        };
      };
    /* the recorded walker puts one foot before the other, arms along the body. A boxer: feet apart, toes a
       little out, arms away from the chest, shoulders over the foot that carries. He goes to -z, his left
       is -x */
    function stride(q, at) {
      const G = sk.place(q, at),
        high = B.leg.map(l => sk.joint(q, G, l[2])[1]),
        side = clamp((high[0] - high[1]) / 0.1, -1, 1);
      for (const h of [0, 1]) {
        const s = h ? 1 : -1,
          [hip, , foot] = B.leg[h],
          keep = q[foot];
        sk.turn(q, hip, about([0, 0, 1], s * SET.STANCE));
        q[foot] = qm(qy(-s * SET.TOES), keep);
        sk.turn(q, B.arm[h][0], about([0, 0, 1], s * SET.ARMS));
      }
      /* left foot in the air: over the right one */
      sk.bend(q, [0, 0, 1], -side * SET.SWAY, 0.9);
    }
    return {
      speed: (-go[2] / long) * meta.fps * SET.PACE,
      at(u) {
        const n = u * meta.fps * SET.PACE,
          turns = Math.floor(n / long),
          f = n - turns * long;
        let { q, p, y } = pose(i0 + f);
        /* the end of a stride melts into the start of the next */
        const m = ease(clamp((f - long + SEAM) / SEAM, 0, 1));
        if (m) {
          const o = pose(i0 + f - long);
          q = q.map((v, k) => slerp(v, o.q[k], m));
          p = lerp(p, add(o.p, go), m);
          y += (o.y - y) * m;
        }
        q = q.map(v => qm(Y, v));
        const pos = [p[0], SET.FLOOR, SET.START + turns * go[2] + p[2]],
          at = [pos[0], pos[1] + y, pos[2]];
        stride(q, at);
        /* chest, head and arms: from real shadow boxing when he throws into the air; loose otherwise */
        for (const b of SET.BLOWS) {
          const t = u - b.at,
            w = ease(clamp(Math.min(t / 0.45, (b.long - t) / 0.6), 0, 1));
          if (!w) continue;
          const S = lib[b.take],
            k = b.from + t * FPS,
            i = Math.floor(k),
            /* his target was in front of him: it is the ring now */
            H = qy(Math.PI - S[i].face),
            o = q.slice();
          const to = n => qm(H, slerp(S[i].q[n], S[i + 1].q[n], k - i));
          for (let n = 1; n < nb; n++)
            if (!LEGS.includes(n) && !LIMBS.includes(n))
              q[n] = slerp(q[n], to(n), w * (n < 3 ? 0.35 * n : 1));
          /* an arm moves from its own parent, shoulder then elbow: mixed in the hall, a forearm would take
             the short way, through the back. And the glove goes straight from one place to the other, in
             front of the body */
          const arms = (c, v) => {
              for (const n of LIMBS) {
                const p = asset.parent[n];
                c[n] = qm(c[p], slerp(qm(inv(o[p]), o[n]), qm(inv(to(p)), to(n)), v));
              }
              return c;
            },
            /* glove and elbow of each side */
            ends = c => {
              const G = sk.place(c, at);
              return [0, 1].map(h => [sk.fistOf(c, G, h), sk.joint(c, G, B.arm[h][1])]);
            },
            A = ends(arms(q.slice(), 0)),
            Z = ends(arms(q.slice(), 1));
          arms(q, w);
          if (w < 1)
            for (const h of [0, 1]) {
              const [fist, elbow] = [0, 1].map(n => lerp(A[h][n], Z[h][n], w));
              sk.ik(
                q,
                at,
                B.arm[h],
                add(
                  fist,
                  mul(
                    [h ? -SET.ROUND[0] : SET.ROUND[0], -SET.ROUND[1], -SET.ROUND[2]],
                    Math.sin(Math.PI * w),
                  ),
                ),
                1,
                (c, G) => sk.fistOf(c, G, h),
              );
              /* the glove is in place: the arm turns around the line from shoulder to glove until the elbow
                 is where it should be */
              const G = sk.place(q, at),
                S0 = sk.joint(q, G, B.arm[h][0]),
                line = unit(sub(sk.fistOf(q, G, h), S0)),
                off = p => {
                  const d = sub(p, S0);
                  return sub(d, mul(line, dot(d, line)));
                },
                a = off(sk.joint(q, G, B.arm[h][1])),
                b = off(
                  add(
                    elbow,
                    mul([h ? SET.ELBOW[0] : -SET.ELBOW[0], -SET.ELBOW[1], 0], Math.sin(Math.PI * w)),
                  ),
                );
              sk.turn(q, B.arm[h][0], about(line, Math.atan2(dot(line, cross(a, b)), dot(a, b))));
            }
        }
        sk.bend(q, [1, 0, 0], -SET.LEAN, 0.8);
        /* the head low under the hood */
        sk.turn(q, 5, about([1, 0, 0], -SET.BOW));
        const E = sk.place(q, at);
        return { bones: q.map((v, k) => ({ q: v, p: E[k] })), pos };
      },
    };
  }
  function Entree({ asset, meta, X, lib, short }) {
    const walk = short ? null : Marche(asset, meta, X, lib),
      cuts = [SET.FRONT.long, SET.FRONT.long + SET.BEHIND.long];
    let u = 0,
      shot = walk ? 0 : 2,
      since = 0,
      near = 0,
      was = -1,
      done = false;
    const S = {
      get walking() {
        return shot < 2;
      },
      get done() {
        return done;
      },
      skip() {
        if (shot < 2) shot = 2;
        else done = true;
      },
      at({ dt, ready, tall, home, mid = home.to }) {
        u += dt;
        if (shot < 2) shot = ready || u >= cuts[1] ? 2 : u >= cuts[0] ? 1 : 0;
        const cut = shot !== was;
        was = shot;
        since = cut ? 0 : since + dt;
        if (shot < 2) {
          const { bones, pos } = walk.at(u),
            F = shot ? SET.BEHIND : SET.FRONT,
            k = ease(clamp(since / F.long, 0, 1)),
            at = (A, i) => A[0][i] + (A[1][i] - A[0][i]) * k,
            far = tall ? 1 : SET.WIDE,
            /* from the front the camera stands in the aisle; from behind it follows him */
            o = shot ? pos[2] : SET.START,
            from = [at(F.from, 0), SET.FLOOR + at(F.from, 1), o + at(F.from, 2) * (shot ? far : 1)],
            to = shot
              ? [at(F.to, 0), SET.FLOOR + at(F.to, 1), o + at(F.to, 2)]
              : [0.5 * pos[0] + at(F.to, 0), SET.FLOOR + at(F.to, 1), pos[2]],
            [a, b] = SET.TITLE;
          return {
            from,
            to,
            walker: bones,
            pos,
            fov: F.fov[tall ? 0 : 1],
            behind: !!shot,
            title: clamp((u - a) / 0.35, 0, 1) * clamp((b - u) / 0.35, 0, 1),
            cut,
          };
        }
        /* above the ring, turning slowly, until he is in place: then down to the view of the fight */
        if (ready) near = Math.min(1, near + dt / SET.GLIDE);
        const d = sub(home.from, home.to),
          turn = SET.RING.turn * Math.cos((since / SET.RING.time) * Math.PI),
          v = qv(qy(turn), [d[0], 0, d[2]]),
          aim = [mid[0], SET.RING.aim, mid[2]],
          far = SET.RING.far[tall ? 0 : 1],
          high = [mid[0] + v[0] * far, SET.RING.h, mid[2] + v[2] * far],
          k = ease(near);
        if (near >= 1) done = true;
        return {
          from: lerp(high, home.from, k),
          to: lerp(aim, home.to, k),
          walker: null,
          pos: null,
          title: 0,
          cut,
        };
      },
    };
    return S;
  }
  Entree.Marche = Marche;
  g.Entree = Entree;
})(typeof window !== 'undefined' ? window : globalThis);
