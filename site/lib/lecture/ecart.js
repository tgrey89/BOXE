/* The body and the target never share the same place. The camera reads well where a ball is on the picture,
   badly how far away it is: when it comes back through the head or the trunk, its distance is what is
   wrong, and only its distance is corrected.
   Ecart.parts(k) -> [{ a, b, r, arm }]: the body as rounded segments, without the fists (Boxing.contact)
   Ecart.gap(k, p, r, skip) -> m between the body and a ball of radius r at p; negative: inside
   Ecart.ball(kp, bag, hits, fps, fists) -> bag whose ball keeps clear of the body. bag.seen[T]: the ball is
   seen on the picture. kp and bag: world, y down, camera at 0 */
(function (g) {
  const M = g.M3,
    { add, sub, mul, dot, len, unit, clamp } = M;
  /* thickness of the body, m */
  const HEAD = 0.1,
    TRUNK = 0.115,
    SIDE = 0.075,
    SHOULDER = 0.065,
    ARM = 0.048,
    FOREARM = 0.038,
    FIST = 0.045;
  const FREE = 0.015, // air left between the two, m
    STEP = 0.01, // rad, search of the lean
    MOST = 0.6, // rad, lean that the correction may add
    CROSS = 0.12, // rad: the other side has to be shorter by this much, and the first one closed
    WIDE = 0.22, // s, the correction comes and goes over this time
    HIT = 0.17; // s around his punch, when the arm that strikes is allowed to touch

  const TURNS = 4;

  const mid = (a, b) => mul(add(a, b), 0.5);
  function parts(k, fists) {
    const head = mid(k[3], k[4]),
      neck = mid(k[5], k[6]);
    return [
      { a: head, b: head, r: HEAD },
      { a: neck, b: mid(k[11], k[12]), r: TRUNK },
      { a: k[5], b: k[11], r: SIDE },
      { a: k[6], b: k[12], r: SIDE },
      { a: k[5], b: k[6], r: SHOULDER },
      { a: k[5], b: k[7], r: ARM, arm: 0 },
      { a: k[6], b: k[8], r: ARM, arm: 1 },
      { a: k[7], b: k[9], r: FOREARM, arm: 0 },
      { a: k[8], b: k[10], r: FOREARM, arm: 1 },
      ...(fists || []).map((p, arm) => ({ a: k[9 + arm], b: p, r: FIST, arm })),
    ];
  }
  const away = (p, { a, b, r }) => {
    const d = sub(b, a),
      s = clamp(dot(sub(p, a), d) / (dot(d, d) || 1), 0, 1);
    return len(sub(p, add(a, mul(d, s)))) - r;
  };
  const gapOf = (L, p, r) => Math.min(...L.map(x => away(p, x))) - r;
  const gap = (k, p, r) => gapOf(parts(k), p, r);

  function once(kp, bag, hits, fps, fists) {
    const T = kp.length,
      wide = Math.max(2, Math.round(WIDE * fps)),
      body = kp.map((k, t) =>
        parts(k, fists && fists[t]).filter(
          x => !hits.some(h => 'LR'.indexOf(h.hand) === x.arm && Math.abs(h.frame - t) <= HIT * fps),
        ),
      ),
      /* leaning by d along the line of sight: the place on the picture hardly changes */
      sight = bag.at.map(p => unit([p[0], 0, p[2]])),
      lean = (t, d) => unit(add(bag.u[t], mul(sight[t], d))),
      place = (t, d) => add(bag.hook, mul(lean(t, d), bag.s0)),
      bad = (t, d) => gapOf(body[t], place(t, d), bag.r) < FREE;
    /* the smallest lean that frees the ball, on one side */
    const least = (t, side) => {
      for (let d = 0; d <= MOST; d += STEP) if (!bad(t, side * d)) return d;
      return MOST;
    };
    const near = (h, t) => (Math.abs(t - (h.at === undefined ? h.frame : h.at)) * 30) / fps / 4;
    const need = new Float64Array(T),
      hit = kp.map((_, t) => bad(t, 0));
    for (let t = 0; t < T; t++) {
      if (!hit[t]) continue;
      let e = t;
      /* one stay in the body: one side for all of it */
      while (e + 1 < T && hit.slice(e + 1, e + 1 + wide).some(Boolean)) e++;
      const I = Array.from({ length: e - t + 1 }, (_, i) => t + i),
        /* seen in front of the body: it is on the side of the camera. Not seen: behind him */
        front = I.filter(i => !bag.seen || bag.seen[i]).length > I.length / 2,
        way = (front ? [-1, 1] : [1, -1]).map(s => ({ s, L: I.map(i => least(i, s)) })),
        [A, B] = way.map(w => Math.max(...w.L)),
        w = B + CROSS < A && A >= MOST ? way[1] : way[0];
      I.forEach((i, n) => (need[i] = w.s * w.L[n]));
      t = e;
    }
    if (!hit.some(Boolean)) return null;
    /* never less than needed, and without a jolt: each need spreads before and after it */
    const add_ = kp.map((_, t) => {
      let m = 0;
      for (let q = Math.max(0, t - wide); q <= Math.min(T - 1, t + wide); q++) {
        const v = need[q] * Math.cos(((Math.PI / 2) * (q - t)) / (wide + 1)) ** 2;
        if (Math.abs(v) > Math.abs(m)) m = v;
      }
      return m;
    });
    const soft = M.smooth(
        add_.map(v => [v, 0, 0]),
        add_.map(() => 1),
        (1.5 * fps) / 30,
      ).map((v, t) => v[0] * (fists ? Math.min(1, ...hits.map(h => near(h, t))) : 1)),
      u = soft.map((d, t) => lean(t, d));
    return { ...bag, u, at: u.map(x => add(bag.hook, mul(x, bag.s0))) };
  }
  /* smoothing gives a little back: a few turns. fists: ends of the two fists at each image, once the
     punches are placed; the ball then stays where they touch it */
  function ball(kp, bag, hits, fps, fists) {
    for (let n = 0; n < TURNS; n++) {
      const b = once(kp, bag, hits, fps, fists);
      if (!b) break;
      bag = b;
    }
    return bag;
  }
  g.Ecart = { parts, gap, ball };
})(typeof window !== 'undefined' ? window : globalThis);
