/* The entrance before a fight: the other boxer walks out of the tunnel while the camera looks for the
   person, then the view goes up to the ring. No screen here.
   Entree({ asset, meta, X, lib, short }) -> { at(s), skip(), walking, done }. meta, X: site/combat/marche.json
   and marche.bin, a real walk. short: no walk, only the view of the ring.
   at({ dt, ready, tall, home }) -> { from, to: the camera, walker: bones or null, pos: where he is,
   title: 0 to 1, cut: a new shot begins, fov: of this shot, or undefined, behind: seen from his back }.
   ready: the person is in place, the count is on. home: the view of the fight { from, to }, reached before
   the bell. It never holds the fight back: ready cuts the walk */
(function (g) {
  if (typeof require === 'function')
    ['../reglages/reglages.js', '../commun/m3.js', '../commun/quat.js', './squelette.js'].forEach(f =>
      require(f),
    );
  const FPS = 30,
    SET = g.REGLAGES.entree,
    { add, sub, lerp, ease, clamp } = g.M3,
    { mul: qm, turn: qv, about, aboutY: qy, slerp } = g.Quat;
  /* the walk, turned towards the ring: he leaves from START and goes to -z. One stride of the recording is
     repeated. lib: the boxing takes (Combat().lib), for the punches he throws into the air.
     at(u) -> { bones, pos } */
  function Marche(asset, meta, X, lib) {
    const sk = g.Squelette(asset, meta.height),
      nb = sk.nb,
      W = 4 * nb + 3,
      T = meta.takes[0].T,
      LEGS = g.Squelette.B.leg.flat(),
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
        /* chest, head and arms: from real shadow boxing when he throws into the air; loose otherwise */
        for (const b of SET.BLOWS) {
          const t = u - b.at,
            w = ease(clamp(Math.min(t / 0.45, (b.long - t) / 0.6), 0, 1));
          if (!w) continue;
          const S = lib[b.take],
            k = b.from + t * FPS,
            i = Math.floor(k),
            /* his target was in front of him: it is the ring now */
            H = qy(Math.PI - S[i].face);
          for (let n = 1; n < nb; n++)
            if (!LEGS.includes(n))
              q[n] = slerp(q[n], qm(H, slerp(S[i].q[n], S[i + 1].q[n], k - i)), w * (n < 3 ? 0.35 * n : 1));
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
      at({ dt, ready, tall, home }) {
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
          high = [home.to[0] + v[0] * SET.RING.far, SET.RING.h, home.to[2] + v[2] * SET.RING.far],
          k = ease(near);
        if (near >= 1) done = true;
        return { from: lerp(high, home.from, k), to: home.to, walker: null, pos: null, title: 0, cut };
      },
    };
    return S;
  }
  Entree.Marche = Marche;
  g.Entree = Entree;
})(typeof window !== 'undefined' ? window : globalThis);
