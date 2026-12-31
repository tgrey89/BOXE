/* Low, leaning or farther away? On the picture all three make him smaller. The ankles tell them apart: on
   the floor, they only climb when he really steps back. No screen, no camera, no clock.
   Posture() -> push(t, { P px, long, R, size }) -> { k, high, hy, near, lean }
   long: length of the trunk, m, from the hips to the shoulders. size: [width, height] of the picture;
   without it, or with the feet far out of it, the length of the trunk alone gives the scale.
   k: pixels for 1 m, high: head above the ankles, m, hy: how much lower than standing, near: m towards the
   camera against his usual place, lean: rad, forward */
(function (g) {
  if (typeof require === 'function') ['../reglages/reglages.js', '../commun/m3.js'].forEach(f => require(f));
  const { USUAL, STAND, UPRIGHT, FEET, SOON, FAR, FLAT, LOW, MOST } = g.REGLAGES.posture,
    { median, clamp } = g.M3;
  const rank = (L, x) => L.slice().sort((a, b) => a - b)[Math.floor(x * (L.length - 1))];
  function Posture() {
    const base = [];
    return function push(t, { P, long, R, size }) {
      const mid = (a, b, c) => (P[a][c] + P[b][c]) / 2,
        feet = mid(7, 8, 1),
        trunk = Math.hypot(mid(16, 17, 0) - mid(1, 2, 0), mid(16, 17, 1) - mid(1, 2, 1)),
        /* height on the picture of what is as high as the camera */
        eye = size && size[1] / 2 + ((30 / 43.27) * Math.hypot(...size) * -R[7]) / R[8],
        floor = size && feet < FEET * size[1] && feet - eye > 0.2 * trunk ? feet - eye : null;
      base.push({ t, floor, trunk, k: trunk / long, tall: feet - (P[24][1] + P[25][1] + P[26][1]) / 3 });
      while (t - base[0].t > STAND) base.shift();
      const now = base.slice(-SOON),
        by = now.every(q => q.floor) ? 'floor' : 'k',
        L = base.filter(q => q[by]),
        unit = median(now.map(q => q[by])),
        /* standing: the tallest moments of the last seconds */
        tall = rank(
          L.map(q => q.tall / q[by]),
          UPRIGHT,
        ),
        up = L.filter(q => q.tall / q[by] > 0.96 * tall),
        /* pixels for 1 m, for one pixel of `by` */
        one = median(up.map(q => q.k / q[by])),
        k = one * unit,
        q = base[base.length - 1],
        high = q.tall / k,
        hy = clamp(tall / one - high, -0.05, MOST),
        usual = median(L.filter(q => t - q.t < USUAL).map(q => q[by])),
        short = q.trunk / unit / median(up.map(q => q.trunk / q[by]));
      return {
        k,
        high,
        hy,
        near: clamp(FAR * (1 - usual / unit), -0.6, 0.6),
        /* a trunk that looks shorter leans; only when he goes down, the camera cannot tell otherwise */
        lean: Math.acos(clamp(short + FLAT, 0.5, 1)) * clamp(hy / LOW, 0, 1),
      };
    };
  }
  g.Posture = Posture;
})(typeof window !== 'undefined' ? window : globalThis);
