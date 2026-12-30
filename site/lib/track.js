/* Person tracking with the 3D network. net(Float32Array 3x256x256) -> Promise<Float32Array 33x6>.
   crop(cx, cy, size) must return the 256x256 RGB crop (0..1, planar) of the current frame; W, H, f in
   pixels of the frame. */
(function (g) {
  const M = g.M3,
    N = 33,
    CLOSE = 2.2; // size of the close-up of the arms, in trunk lengths
  const boxOf = P => {
    let a = [1e9, 1e9],
      b = [-1e9, -1e9];
    for (const p of P)
      for (let i = 0; i < 2; i++) {
        a[i] = Math.min(a[i], p[i]);
        b[i] = Math.max(b[i], p[i]);
      }
    const s = Math.max(b[0] - a[0], b[1] - a[1]);
    return [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, s * 1.3];
  };
  /* feet: read the legs a second time on a close-up and mean the two readings (running) */
  /* near: read the arms again on a close-up of the upper body whenever one is badly seen (behind the
     trunk, blurred) */
  function Tracker(net, W, H, f, near = true, feet = false) {
    let box = null;
    async function look(crop, [x, y, s]) {
      const o = await net(crop(x, y, s)),
        d = M.unit([(x - W / 2) / f, (y - H / 2) / f, 1]),
        r = M.unit(M.cross([0, 1, 0], d)),
        R = [...r, ...M.cross(d, r), ...d],
        P = [],
        J = [],
        U = [];
      for (let i = 0; i < N; i++) {
        const q = 6 * i;
        P.push([((o[q] - 128) * s) / 256 + x, ((o[q + 1] - 128) * s) / 256 + y]);
        J.push(M.tapp(R, [o[q + 2], o[q + 3], o[q + 4]]));
        U.push(o[q + 5]);
      }
      /* a sure point close to the border of the crop, inside the picture: the crop cuts the athlete */
      let cut = false;
      for (let i = 0; i < N; i++) {
        const q = 6 * i,
          a = o[q],
          b = o[q + 1];
        if (
          (a < 24 && P[i][0] > 0.02 * W) ||
          (a > 232 && P[i][0] < 0.98 * W) ||
          (b < 24 && P[i][1] > 0.02 * H) ||
          (b > 232 && P[i][1] < 0.98 * H)
        )
          cut = true;
      }
      return { P, J, U, u: M.median(U), cut };
    }
    /* search the whole picture, from the full frame to 60 % of it */
    async function find(crop) {
      const L = Math.max(W, H),
        S = Math.min(W, H),
        c = [[W / 2, H / 2, L]];
      for (let i = 0; i < 3; i++)
        c.push(H > W ? [W / 2, S / 2 + ((H - S) * i) / 2, S] : [S / 2 + ((W - S) * i) / 2, H / 2, S]);
      for (const x of [0.25, 0.5, 0.75]) for (const y of [0.45, 0.65]) c.push([x * W, y * H, 0.6 * L]);
      let best = null;
      for (const b of c) {
        const r = await look(crop, b);
        if (!best || r.u < best.u) best = r;
        if (best.u < 0.02) break;
      }
      for (let i = 0; i < 2; i++) best = await look(crop, boxOf(best.P));
      return best.u < 0.06 ? best : null;
    }
    async function legs(crop, r) {
      const mid = (a, b) => M.mul(M.add(r.P[a], r.P[b]), 0.5),
        h = mid(1, 2),
        a = mid(7, 8),
        c = mid(16, 17),
        L = 1.7 * Math.hypot(h[0] - c[0], h[1] - c[1]),
        q = await look(crop, [h[0] + 0.55 * (a[0] - h[0]), h[1] + 0.55 * (a[1] - h[1]), 1.7 * L]);
      if (q.u > 0.06 || Math.hypot(q.P[1][0] - r.P[1][0], q.P[1][1] - r.P[1][1]) > 0.25 * L) return r;
      const P = r.P.slice(),
        J = r.J.slice(),
        U = r.U.slice(),
        o = i => M.mul(M.add(i[1], i[2]), 0.5),
        d = M.sub(o(r.J), o(q.J));
      for (const n of [4, 5, 7, 8, 10, 11, 27, 28, 29, 30, 31, 32]) {
        const w = 1 / (1 + (q.U[n] / r.U[n]) ** 2);
        P[n] = [0, 1].map(i => r.P[n][i] * (1 - w) + q.P[n][i] * w);
        J[n] = M.lerp(r.J[n], M.add(q.J[n], d), w);
        U[n] = Math.min(r.U[n], q.U[n]);
      }
      return { ...r, P, J, U };
    }
    async function arms(crop, r) {
      const med = M.median(r.U.slice(1, 9)),
        bad = [0, 1].filter(j => r.U[20 + j] > 2.4 * med);
      if (!bad.length || r.u > 0.06) return r;
      const c = M.mul(M.add(r.P[16], r.P[17]), 0.5),
        h = M.mul(M.add(r.P[1], r.P[2]), 0.5),
        L = Math.hypot(c[0] - h[0], c[1] - h[1]),
        fw = M.unit(M.cross(M.sub(M.add(r.J[1], r.J[2]), M.add(r.J[16], r.J[17])), M.sub(r.J[16], r.J[17]))),
        /* where the chest faces: the fists go there */
        q = await look(crop, [
          c[0] + 0.25 * (h[0] - c[0]) + 0.3 * L * fw[0],
          c[1] + 0.35 * (h[1] - c[1]),
          CLOSE * L,
        ]);
      if (
        Math.hypot(q.P[16][0] - r.P[16][0], q.P[16][1] - r.P[16][1]) +
          Math.hypot(q.P[17][0] - r.P[17][0], q.P[17][1] - r.P[17][1]) >
        0.5 * L
      )
        return r; // somebody else, or lost
      const P = r.P.slice(),
        J = r.J.slice(),
        U = r.U.slice();
      for (const j of bad) {
        if (q.U[20 + j] > 0.85 * r.U[20 + j]) continue;
        const d = M.sub(r.J[16 + j], q.J[16 + j]);
        for (const n of [18 + j, 20 + j, 22 + j]) {
          P[n] = q.P[n];
          J[n] = M.add(q.J[n], d);
          U[n] = q.U[n];
        }
      }
      return { ...r, P, J, U };
    }
    return async crop => {
      let r = box && (await look(crop, box));
      if (!r || r.u > 0.06) r = (await find(crop)) || r;
      if (r && r.cut) {
        const q = await look(crop, boxOf(r.P));
        if (q.u < 1.2 * r.u) r = q;
      }
      box = r ? boxOf(r.P) : null;
      if (r && near) r = await arms(crop, r);
      return r && feet ? legs(crop, r) : r;
    };
  }
  /* camera shake: small shift and roll of each frame relative to the first one, from patches of the
     background. Grey images {w,h,d} */
  function Shake(first, hide) {
    const { w, h, d } = first,
      B = 6,
      pts = [],
      cand = [];
    for (let y = 20; y < h - 20; y += 14)
      for (let x = 20; x < w - 20; x += 14) {
        if (hide(x, y)) continue;
        let xx = 0,
          yy = 0,
          xy = 0;
        for (let j = -B; j <= B; j += 2)
          for (let i = -B; i <= B; i += 2) {
            const k = (y + j) * w + x + i,
              a = d[k + 1] - d[k - 1],
              b = d[k + w] - d[k - w];
            xx += a * a;
            yy += b * b;
            xy += a * b;
          }
        cand.push([(xx + yy) / 2 - Math.sqrt((xx - yy) ** 2 / 4 + xy * xy), x, y]);
      }
    cand.sort((a, b) => b[0] - a[0]);
    for (const c of cand) {
      if (pts.length >= 60 || c[0] < 4000) break;
      if (pts.every(p => Math.hypot(p[0] - c[1], p[1] - c[2]) > 22)) pts.push([c[1], c[2]]);
    }
    let last = [0, 0, 0];
    return im => {
      if (pts.length < 8) return [0, 0, 0];
      const e = im.d,
        res = [];
      for (const [x, y] of pts) {
        const px = Math.round(last[0] - last[2] * (y - h / 2)),
          py = Math.round(last[1] + last[2] * (x - w / 2));
        let best = [1e9, 0, 0];
        const S = {},
          sad = (u, v) => {
            const key = u * 100 + v;
            if (S[key] !== undefined) return S[key];
            const X = x + px + u,
              Y = y + py + v;
            if (X < B + 1 || Y < B + 1 || X > w - B - 2 || Y > h - B - 2) return (S[key] = 1e9);
            let s = 0;
            for (let j = -B; j <= B; j++)
              for (let i = -B; i <= B; i++) {
                const q = e[(Y + j) * w + X + i] - d[(y + j) * w + x + i];
                s += q * q;
              }
            return (S[key] = s);
          };
        for (let v = -7; v <= 7; v++)
          for (let u = -7; u <= 7; u++) {
            const s = sad(u, v);
            if (s < best[0]) best = [s, u, v];
          }
        if (best[0] > 169 * 500 || Math.abs(best[1]) > 6 || Math.abs(best[2]) > 6) continue;
        const [s, u, v] = best,
          sb = (a, b) => {
            const k = a - 2 * s + b;
            return k > 1e-6 ? (0.5 * (a - b)) / k : 0;
          };
        res.push([
          x,
          y,
          px + u + sb(sad(u - 1, v), sad(u + 1, v)),
          py + v + sb(sad(u, v - 1), sad(u, v + 1)),
        ]);
      }
      if (res.length < 6) return last;
      let t = [M.median(res.map(r => r[2])), M.median(res.map(r => r[3])), last[2]];
      for (let it = 0; it < 4; it++) {
        const ok = res.filter(
          r =>
            Math.hypot(r[2] - (t[0] - t[2] * (r[1] - h / 2)), r[3] - (t[1] + t[2] * (r[0] - w / 2))) <
            (it ? 1.2 : 3),
        );
        if (ok.length < 5) break;
        let a = 0,
          b = 0;
        for (const r of ok) {
          const X = r[0] - w / 2,
            Y = r[1] - h / 2;
          a += -Y * (r[2] - t[0]) + X * (r[3] - t[1]);
          b += X * X + Y * Y;
        }
        const roll = a / b;
        t = [
          ok.reduce((s, r) => s + r[2] + roll * (r[1] - h / 2), 0) / ok.length,
          ok.reduce((s, r) => s + r[3] - roll * (r[0] - w / 2), 0) / ok.length,
          roll,
        ];
      }
      return (last = t);
    };
  }
  /* observations of a frame seen by the first camera. s = [dx, dy, roll] in pixels of the full frame */
  function steady(o, s, W, H, f) {
    const c = Math.cos(s[2]),
      k = Math.sin(s[2]),
      un = ([x, y]) => {
        const X = x - W / 2 - s[0],
          Y = y - H / 2 - s[1];
        return [c * X + k * Y + W / 2, -k * X + c * Y + H / 2];
      };
    const a = Math.atan(s[0] / f),
      b = Math.atan(s[1] / f),
      Q = M.mm(
        [c, k, 0, -k, c, 0, 0, 0, 1],
        M.mm(
          [1, 0, 0, 0, Math.cos(b), -Math.sin(b), 0, Math.sin(b), Math.cos(b)],
          [Math.cos(a), 0, -Math.sin(a), 0, 1, 0, Math.sin(a), 0, Math.cos(a)],
        ),
      );
    return { P: o.P.map(un), J: o.J.map(v => M.app(Q, v)), U: o.U };
  }
  g.Track = { Tracker, Shake, steady, boxOf };
})(typeof window !== 'undefined' ? window : globalThis);
