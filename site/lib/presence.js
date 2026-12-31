/* Who is no longer in the picture is not guessed. A reading made on half an arm at the border is wrong, and
   when nobody is left the last reading is only repeated: shown as such, the mannequin jumps, then freezes.
   Presence.keep(obs, none, W, H, fps) -> { n, obs, out }
     obs [{ P, J, U }], none[t]: nobody was found on this image, W, H: size of the picture
     n: images to keep, the end without him is cut off; obs: the n readings, those made without him in the
     middle replaced by the way from the one before to the one after, with a great doubt; out[t]: replaced */
(function (g) {
  const M = g.M3;
  const BODY = [1, 2, 12, 15, 16, 17, 18, 19, 20, 21], // hips, neck, head, shoulders, elbows, wrists
    HALF = 0.5, // share of these points in the picture: under it he may be leaving
    SIZE = 1.6, // times his usual size, or as much smaller: it is something else, clothes on a hook
    DOUBT = 1.6, // times the usual doubt: a reading that is worth nothing, if he is leaving or changing too
    BLUR = 0.1, // s: a doubt that short is a quick punch, not somebody who leaves
    LONG = 0.7, // s without him: he has left, whoever comes next (often a hand that stops the camera)
    ENOUGH = 2, // s with him before that: under it the passage goes on
    UNSURE = 6; // times the usual doubt, given to what is filled in

  /* shoulders to hips on the picture, px */
  const trunk = ({ P }) => Math.hypot(...[0, 1].map(k => (P[16][k] + P[17][k] - P[1][k] - P[2][k]) / 2));

  function keep(obs, none, W, H, fps) {
    const u = obs.map(o => M.median(o.U)),
      usual = M.median(u.filter((_, t) => !none[t])) || 1,
      share = o =>
        BODY.filter(i => o.P[i][0] > 0 && o.P[i][0] < W && o.P[i][1] > 0 && o.P[i][1] < H).length /
        BODY.length,
      size = M.median(obs.filter((_, t) => !none[t]).map(trunk)) || 1,
      other = o => Math.abs(Math.log(Math.max(trunk(o), 1) / size)) > Math.log(SIZE),
      gone = obs.map((o, t) => !!none[t] || (u[t] > DOUBT * usual && (share(o) < HALF || other(o))));
    for (let t = 0, b; t < gone.length; t = b + 1) {
      for (b = t; gone[b];) b++;
      const short = b < gone.length && b - t <= BLUR * fps && !none.slice(t, b).some(Boolean);
      if (short) gone.fill(false, t, b);
    }
    let n = obs.length;
    for (let t = 0, a = 0; t < obs.length; t++) {
      if (!gone[t]) a = t + 1;
      else if (t + 1 - a >= LONG * fps && a >= ENOUGH * fps) {
        n = a;
        break;
      }
    }
    while (n && gone[n - 1]) n--;
    const L = obs.slice(0, n),
      out = gone.slice(0, n);
    for (let t = 0; t < n; t++) {
      if (!out[t]) continue;
      let b = t;
      while (out[b]) b++;
      const A = L[t ? t - 1 : b],
        B = L[b],
        a = t - 1;
      for (let i = t; i < b; i++) {
        const f = (i - a) / (b - a),
          way = k => A[k].map((p, j) => p.map((v, c) => v + (B[k][j][c] - v) * f));
        L[i] = { ...A, P: way('P'), J: way('J'), U: Array.from(A.U, v => Math.max(v, UNSURE * usual)) };
      }
      t = b;
    }
    return { n, obs: L, out };
  }
  g.Presence = { keep };
})(typeof window !== 'undefined' ? window : globalThis);
