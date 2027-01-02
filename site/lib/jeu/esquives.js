/* Real head movements of boxers for the dodges of the opponent: pieces of the captures of clips.bin, chosen
   in REGLAGES.esquives. Esquives(sk, lib) -> { start(kind, side, rnd), at(e, a, T) }.
   start: one of the recorded movements, never the same twice in a row; side: +1 his left.
   at: what it adds to the pose, a seconds after its start, the head being the furthest at T:
   { q: turn of each bone in the frame [his left, up, forward], r: move of the hips, head: to his left,
   over } */
(function (g) {
  if (typeof require === 'function')
    ['../commun/m3.js', '../commun/quat.js', '../reglages/reglages.js', './squelette.js'].forEach(f =>
      require(f),
    );
  const { add, sub, mul, len, unit, clamp, ease } = g.M3,
    { mul: qm, turn: qv, aboutY: qy, about: qa, inv: qc, slerp: mix } = g.Quat,
    { LIST, HEAD, MORE, ARMS, HOME } = g.REGLAGES.esquives,
    { arm, leg } = g.Squelette.B,
    FPS = 30,
    /* the same bone on the other side */
    twin = Array.from({ length: 21 }, (_, i) => i);
  for (const [l, r] of [
    [7, 14],
    ...arm[0].map((b, i) => [b, arm[1][i]]),
    ...leg[0].map((b, i) => [b, leg[1][i]]),
  ]) {
    twin[l] = r;
    twin[r] = l;
  }
  const arms = [7, 14, ...arm.flat()],
    feet = leg.map(l => l[2]),
    times = (q, k) => {
      const s = q[3] < 0 ? -1 : 1,
        v = [q[0] * s, q[1] * s, q[2] * s],
        n = len(v);
      return n < 1e-6 ? [0, 0, 0, 1] : qa(mul(v, 1 / n), 2 * Math.atan2(n, q[3] * s) * k);
    };
  function Esquives(sk, lib) {
    /* what changed between the picture where it starts and picture t */
    const since = (S, a, t) => {
        const A = S[a],
          Z = S[t],
          I = qy(-A.face),
          J = qy(A.face),
          foot = s => mul(add(s.p[2], s.p[3]), 0.5),
          r = qv(I, sub(Z.r, A.r)),
          /* a step is left out: the feet belong to the fight */
          f = qv(I, sub(add(foot(Z), [Z.r[0], 0, Z.r[2]]), add(foot(A), [A.r[0], 0, A.r[2]])));
        return {
          q: A.q.map((q, b) => qm(qm(I, qm(Z.q[b], qc(q))), J)),
          r: [r[0] - f[0], r[1], r[2] - f[2]],
          h: sub(qv(I, sub(Z.p[4], foot(Z))), qv(I, sub(A.p[4], foot(A)))),
        };
      },
      all = LIST.map(([kind, k, a, p, z]) => {
        const L = [];
        for (let t = a; t <= z; t++) L.push(since(lib[k], a, t));
        const h = L[p - a].h,
          far = kind === 'slip' ? Math.abs(h[0]) : kind === 'roll' ? -h[1] : -h[2];
        return { kind, L, peak: p - a, side: h[0] < 0 ? -1 : 1, k: clamp(HEAD[kind] / far, 1 / MORE, MORE) };
      });
    let last = null;
    function start(kind, side, rnd) {
      const C = all.filter(m => m.kind === kind),
        D = C.length > 1 ? C.filter(m => m !== last) : C;
      last = D[Math.min(D.length - 1, Math.floor(rnd() * D.length))];
      return { m: last, flip: kind !== 'pull' && last.side !== side };
    }
    function at({ m, flip }, a, T) {
      const end = m.L.length - 1,
        x = a < T ? m.peak * ease(a / T) : Math.min(end, m.peak + (a - T) * FPS),
        i = Math.min(end - 1, Math.floor(x)),
        u = x - i,
        A = m.L[i],
        B = m.L[i + 1],
        /* the recording does not end exactly where it began */
        w = m.k * (1 - ease(clamp(((x - m.peak) / (end - m.peak) - HOME) / (1 - HOME), 0, 1))),
        v = (p, q) => add(mul(p, (1 - u) * w), mul(q, u * w)),
        one = b => mix(A.q[b], B.q[b], u),
        q = A.q.map((_, n) => {
          const b = flip ? twin[n] : n;
          if (feet.includes(b)) return [0, 0, 0, 1];
          let d = one(b);
          /* the arms go with the chest, and keep a part of their own movement */
          if (arms.includes(b)) d = mix(one(3), d, ARMS);
          d = times(d, w);
          return flip ? [d[0], -d[1], -d[2], d[3]] : d;
        }),
        r = v(A.r, B.r),
        h = v(A.h, B.h);
      if (flip) {
        r[0] = -r[0];
        h[0] = -h[0];
      }
      return { q, r, head: h[0], over: x >= end };
    }
    return { start, at };
  }
  g.Esquives = Esquives;
})(typeof window !== 'undefined' ? window : globalThis);
