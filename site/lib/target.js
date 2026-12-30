/* Finds the bag or the ball on one picture and where to put its points. Network: export_det.py (two names:
   punching bag, punching ball). */
(function (g) {
  const S = 640,
    NA = 8400,
    M = 160,
    SURE = 0.15;
  /* letterbox of a W x H picture in the 640 square */
  const box = (W, H) => {
    const k = S / Math.max(W, H);
    return { k, x: (S - W * k) / 2, y: (S - H * k) / 2 };
  };
  /* det [38 x 8400], proto [32 x 160 x 160] -> null | { kind: 'bag'|'ball', conf, points } in pixels of
     the picture */
  function read(det, proto, W, H) {
    const at = (r, i) => det[r * NA + i],
      best = [4, 5].map(r => {
        let b = 0;
        for (let i = 1; i < NA; i++) if (at(r, i) > at(r, b)) b = i;
        return [at(r, b), b];
      }),
      [bag, ball] = best;
    /* the whole stand of a ball also looks like a bag: the ball wins as soon as it is clearly there */
    const kind = ball[0] >= SURE && ball[0] >= 0.35 * bag[0] ? 'ball' : bag[0] >= SURE ? 'bag' : null;
    if (!kind) return null;
    const [conf, i] = kind === 'ball' ? ball : bag,
      L = box(W, H);
    const cx = at(0, i),
      cy = at(1, i),
      w = at(2, i),
      h = at(3, i),
      X0 = cx - w / 2,
      X1 = cx + w / 2,
      Y0 = cy - h / 2,
      Y1 = cy + h / 2,
      m = new Float32Array(M * M);
    for (let c = 0; c < 32; c++) {
      const q = at(6 + c, i);
      for (let p = 0; p < M * M; p++) m[p] += q * proto[c * M * M + p];
    }
    /* outline, row by row, with the edge placed between two cells */
    const rows = [];
    for (let y = Math.max(0, Math.floor(Y0 / 4)); y <= Math.min(M - 1, Math.floor(Y1 / 4)); y++) {
      const a = Math.max(1, Math.floor(X0 / 4) - 1),
        b = Math.min(M - 2, Math.ceil(X1 / 4) + 1);
      let l = null,
        r = null;
      for (let x = a; x <= b; x++) {
        const v = m[y * M + x];
        if (v <= 0) continue;
        if (l === null) {
          const u = m[y * M + x - 1];
          l = u < 0 && x > a ? x - v / (v - u) : x - 0.5;
        }
        const u = m[y * M + x + 1];
        r = u < 0 ? x + v / (v - u) : x + 0.5;
      }
      if (l !== null) rows.push([(y + 0.5) * 4, Math.max(X0, (l + 0.5) * 4), Math.min(X1, (r + 0.5) * 4)]);
    }
    const px = p => [(p[0] - L.x) / L.k, (p[1] - L.y) / L.k],
      med = a => a.slice().sort((x, y) => x - y)[a.length >> 1];
    if (kind === 'ball') {
      const inBall = rows.filter(r => r[0] < Y0 + 0.75 * h),
        W_ = inBall.length ? inBall.map(r => r[2] - r[1]) : [w],
        wide = Math.max(...W_),
        top = inBall.filter(r => r[2] - r[1] > 0.97 * wide),
        r = Math.min(wide, 1.05 * w) / 2,
        c = [
          top.length ? med(top.map(q => (q[1] + q[2]) / 2)) : cx,
          Math.max(Y0 + 0.9 * r, Math.min(Y0 + 1.15 * r, top.length ? med(top.map(q => q[0])) : Y0 + r)),
        ],
        C = px(c),
        R = r / L.k;
      /* lean of the pole: the axis of the pear, from the ball down to its narrow end */
      let lean = 0;
      const low = rows.filter(
        q => q[0] > c[1] && q[0] < Y0 + 0.96 * h && q[1] > L.x + 2 && q[2] < S - L.x - 2,
      );
      if (low.length > 6) {
        let a = 0,
          b = 0;
        for (const q of low) {
          const d = q[0] - c[1];
          a += d * ((q[1] + q[2]) / 2 - c[0]);
          b += d * d;
        }
        lean = Math.max(-0.7, Math.min(0.7, Math.atan(a / b)));
      }
      const clear = X0 > L.x + 3 && X1 < S - L.x - 3,
        d = Math.min(9 * R, (0.97 * H - C[1]) / Math.cos(lean));
      return {
        kind,
        conf,
        lean,
        clear,
        radius: R,
        points: {
          center: C,
          edge: [C[0] + R, C[1]],
          pole: [C[0] + Math.sin(lean) * d, C[1] + Math.cos(lean) * d],
        },
      };
    }
    const mid = rows.filter(r => r[0] > Y0 + 0.45 * h && r[0] < Y0 + 0.85 * h),
      wd = mid.length ? med(mid.map(r => r[2] - r[1])) : w,
      body = rows.filter(r => r[2] - r[1] > 0.8 * wd),
      T = body.length ? body[0][0] - 2 : Y0 + 0.2 * h,
      B = Math.max(Y1 - 2, body.length ? body[body.length - 1][0] + 2 : 0);
    let sx = 0,
      sy = 0,
      sxy = 0,
      syy = 0;
    for (const r of body) {
      const x = (r[1] + r[2]) / 2;
      sx += x;
      sy += r[0];
      sxy += x * r[0];
      syy += r[0] * r[0];
    }
    const n = body.length,
      sl = n > 4 ? (n * sxy - sx * sy) / (n * syy - sy * sy) : 0,
      x0 = n > 4 ? (sx - sl * sy) / n : cx,
      ax = y => [x0 + sl * y, y],
      hook = Math.min(Y0, T - 0.12 * (B - T)),
      e = ax(T + 0.45 * (B - T));
    return {
      kind,
      conf,
      points: { hook: px(ax(hook)), top: px(ax(T)), bottom: px(ax(B)), edge: px([e[0] + wd / 2, e[1]]) },
    };
  }
  /* picture (canvas or video) -> network input. canvas: function (w, h) -> canvas */
  function input(src, W, H, canvas) {
    const c = canvas(S, S),
      q = c.getContext('2d', { willReadFrequently: true }),
      L = box(W, H);
    q.fillStyle = 'rgb(114,114,114)';
    q.fillRect(0, 0, S, S);
    q.imageSmoothingQuality = 'high';
    q.drawImage(src, L.x, L.y, W * L.k, H * L.k);
    const d = q.getImageData(0, 0, S, S).data,
      o = new Float32Array(3 * S * S);
    for (let i = 0; i < S * S; i++) {
      o[i] = d[4 * i] / 255;
      o[S * S + i] = d[4 * i + 1] / 255;
      o[2 * S * S + i] = d[4 * i + 2] / 255;
    }
    return o;
  }
  /* several looks at the ball over a passage [{ t (image), ...read() }] -> where the foot is, the clearest
     look (model of the ball) and the places the tracking must go through. null when there are not enough */
  function settle(looks, Lr = 11) {
    const G = looks.filter(q => q && q.kind === 'ball' && q.conf >= 0.3),
      C = G.filter(q => q.clear);
    if (!C.length) return null;
    const med = a => a.slice().sort((x, y) => x - y)[a.length >> 1],
      R = C.map(q => q.radius).sort((a, b) => a - b),
      best = C.reduce((a, b) =>
        (b.conf * b.radius) / (1 + 8 * Math.abs(b.radius / R[R.length >> 1] - 1)) >
        (a.conf * a.radius) / (1 + 8 * Math.abs(a.radius / R[R.length >> 1] - 1))
          ? b
          : a,
      ),
      r = best.radius,
      L = Lr * r;
    const px = med(C.map(q => q.points.center[0] + Math.sin(q.lean) * L)),
      py = med(
        C.map(
          q => q.points.center[1] + Math.sqrt(Math.max(L * L * 0.5, L * L - (px - q.points.center[0]) ** 2)),
        ),
      ),
      c = best.points.center,
      d = Math.hypot(px - c[0], py - c[1]);
    return {
      model: best.t,
      center: c,
      radius: r,
      pole: [c[0] + ((px - c[0]) / d) * 7 * r, c[1] + ((py - c[1]) / d) * 7 * r],
      looks: G.map(q => ({
        t: q.t,
        center: q.points.center,
        conf: q.conf,
        radius: q.radius,
        lean: q.clear ? q.lean : undefined,
      })),
    };
  }
  g.Target = { read, settle, input, box, S };
})(typeof window !== 'undefined' ? window : globalThis);
