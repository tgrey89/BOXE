/* The skeleton of a boxer: where the bones are, and how to lead them. Squelette(asset, height) -> tools on a
   pose { q: rotation of each bone in the world [x, y, z, w], root: the hips }.
   place(q, root): origin of each bone. joint / fistOf / at: a point of the body. turn(q, b, d): the bone and
   all that hangs from it. bend(q, axis, angle, neck): the trunk. ik: two bones led to a point */
(function (g) {
  if (typeof require === 'function') ['../commun/m3.js', '../commun/quat.js'].forEach(f => require(f));
  const { add, sub, mul, dot, cross, len, unit, lerp, clamp } = g.M3,
    { mul: qm, turn: qv, about: qa, between } = g.Quat;
  /* bones of the arms and of the legs: left, right */
  const B = {
    arm: [
      [8, 9, 10],
      [15, 16, 17],
    ],
    leg: [
      [11, 12, 13],
      [18, 19, 20],
    ],
  };
  function Squelette(asset, height) {
    const nb = asset.bones.length,
      K = height / asset.height,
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
    const kids = Array.from({ length: nb }, (_, b) => {
        const o = [b];
        for (let i = b + 1; i < nb; i++) if (o.includes(par[i])) o.push(i);
        return o;
      }),
      turn = (q, b, d) => {
        for (const i of kids[b]) q[i] = qm(d, q[i]);
      };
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
    function bend(q, ax, a, neck) {
      for (const [b, k] of [
        [1, 0.3],
        [2, 0.35],
        [3, 0.35],
        [4, -neck],
      ])
        turn(q, b, qa(ax, a * k));
    }
    return { nb, K, Jn, HEAD, place, at, joint, fistOf, turn, bend, ik };
  }
  Squelette.B = B;
  g.Squelette = Squelette;
})(typeof window !== 'undefined' ? window : globalThis);
