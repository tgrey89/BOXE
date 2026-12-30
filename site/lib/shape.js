/* Proportions of one athlete. measure(): ratios to the standard body, read on pictures where he stands
   facing the camera, arms apart.
   apply(asset, ratios): the standard body with these proportions, same height, still one skin.
   ratios: { reach, shoulder, legs } (or arm, fore, shoulder, thigh, shin), 1 = standard. The trunk takes
   what the legs leave */
(function (g) {
  const M = g.M3,
    { add, sub, mul, dot, len, unit, median } = M;
  const SEG = {
      arm: [
        [16, 18],
        [17, 19],
      ],
      fore: [
        [18, 20],
        [19, 21],
      ],
      shoulder: [[16, 17]],
      thigh: [
        [1, 4],
        [2, 5],
      ],
      shin: [
        [4, 7],
        [5, 8],
      ],
      trunk: [
        [16, 1],
        [17, 2],
      ],
    },
    NAMES = Object.keys(SEG);
  /* what the network reads on our own standard bodies (m, same pose, same height): calibrated with
     calibrate.js */
  const READ = {
    male: { arm: 0.2561, fore: 0.2867, shoulder: 0.4562, thigh: 0.4513, shin: 0.4257, trunk: 0.5573 },
    female: { arm: 0.2485, fore: 0.2754, shoulder: 0.3933, thigh: 0.4627, shin: 0.4241, trunk: 0.5463 },
  };
  /* the network pulls every body towards an average one: share of a real difference that it shows
     (calibrate.js). The elbow and the knee are placed too loosely to split a limb */
  const GAIN = { reach: 0.57, shoulder: 0.65, legs: 0.43 },
    MAX = 0.12,
    HAND = 0.15,
    CROTCH = 0.13;
  /* lengths seen: across the picture from the pixels, in depth from the network. obs: [{P, J, U}], f focal
     length in pixels */
  function lengths(obs) {
    const o = {},
      spread = {},
      scale = obs.map(q => {
        const L = [];
        for (const s of NAMES)
          for (const [a, b] of SEG[s]) {
            const p = Math.hypot(q.P[a][0] - q.P[b][0], q.P[a][1] - q.P[b][1]),
              j = Math.hypot(q.J[a][0] - q.J[b][0], q.J[a][1] - q.J[b][1]);
            if (j > 0.1) L.push(p / j);
          }
        return median(L);
      });
    for (const s of NAMES) {
      const V = obs.map((q, t) =>
        median(
          SEG[s].map(([a, b]) =>
            Math.hypot(
              (q.P[a][0] - q.P[b][0]) / scale[t],
              (q.P[a][1] - q.P[b][1]) / scale[t],
              q.J[a][2] - q.J[b][2],
            ),
          ),
        ),
      );
      V.sort((a, b) => a - b);
      o[s] = median(V);
      spread[s] = (V[(V.length * 0.84) | 0] - V[(V.length * 0.16) | 0]) / 2 / o[s];
    }
    return { o, spread };
  }
  /* is this picture good for measuring: facing the camera, standing, arms apart, all in the picture */
  function ready(q, W, H) {
    const inn = p => p[0] > 0 && p[0] < W && p[1] > 0 && p[1] < H,
      P = q.P,
      J = q.J;
    if (![15, 16, 17, 18, 19, 20, 21, 1, 2, 4, 5, 7, 8].every(i => inn(P[i]))) return 'cadre';
    const sh = sub(J[16], J[17]);
    if (sh[0] < 0.85 * len(sh) || J[24][2] > (J[25][2] + J[26][2]) / 2 - 0.03) return 'face';
    if (
      [
        [1, 7],
        [2, 8],
      ].some(([a, b]) => {
        const v = sub(J[b], J[a]),
          L = len(sub(J[a === 1 ? 4 : 5], J[a])) + len(sub(J[b], J[a === 1 ? 4 : 5]));
        return len(v) < 0.97 * L;
      })
    )
      return 'debout';
    return [
      [16, 18, 20, 1],
      [17, 19, 21, -1],
    ].every(([a, e, w, s]) => {
      const v = sub(J[w], J[a]),
        L = len(sub(J[e], J[a])) + len(sub(J[w], J[e]));
      return len(v) > 0.95 * L && s * v[0] > 0.45 * len(v);
    })
      ? null
      : 'bras';
  }
  /* the same limbs seen closer, on the same picture. run: network, crop(cx, cy, size), q: whole body */
  const PARTS = [
      [
        [16, 18, 20, 22],
        [16, 18, 20],
      ],
      [
        [17, 19, 21, 23],
        [17, 19, 21],
      ],
      [
        [1, 4, 7, 10],
        [4, 7],
      ],
      [
        [2, 5, 8, 11],
        [5, 8],
      ],
      [
        [1, 2, 16, 17],
        [1, 2],
      ],
    ],
    SHIFT = [
      [0, 0, 1],
      [0.05, 0.04, 1.08],
      [-0.05, 0.04, 0.95],
      [0.03, -0.05, 1.04],
    ],
    ZOOM = 2.1;
  async function closer(run, crop, q) {
    const P = q.P.map(a => a.slice());
    for (const [ids, want] of PARTS) {
      const A = ids.map(i => q.P[i]),
        xs = A.map(a => a[0]),
        ys = A.map(a => a[1]),
        x0 = Math.min(...xs),
        x1 = Math.max(...xs),
        y0 = Math.min(...ys),
        y1 = Math.max(...ys),
        sz = ZOOM * Math.max(x1 - x0, y1 - y0),
        acc = want.map(() => [0, 0, 0]);
      for (const [dx, dy, m] of SHIFT) {
        const x = (x0 + x1) / 2 + dx * sz,
          y = (y0 + y1) / 2 + dy * sz,
          z = sz * m,
          o = await run(crop(x, y, z));
        want.forEach((i, k) => {
          const w = 1 / (1e-4 + o[6 * i + 5] ** 2);
          acc[k][0] += w * (((o[6 * i] - 128) * z) / 256 + x);
          acc[k][1] += w * (((o[6 * i + 1] - 128) * z) / 256 + y);
          acc[k][2] += w;
        });
      }
      want.forEach((i, k) => {
        P[i] = [acc[k][0] / acc[k][2], acc[k][1] / acc[k][2]];
      });
    }
    return { ...q, P };
  }
  const bones = asset => {
    const J = asset.joint,
      id = n => asset.bones.indexOf(n),
      d = (a, b) => len(sub(J[id(a)], J[id(b)]));
    return {
      arm: d('upperarm01.L', 'lowerarm01.L'),
      fore: d('lowerarm01.L', 'wrist.L'),
      shoulder: 2 * J[id('upperarm01.L')][0],
      thigh: d('upperleg01.L', 'lowerleg01.L'),
      shin: d('lowerleg01.L', 'foot.L'),
      trunk: J[id('neck01')][2] - J[id('upperleg01.L')][2],
      hip: J[id('upperleg01.L')][2] - asset.sole,
    };
  };
  /* obs: pictures seen closer -> { reach, shoulder, legs }: ratios to the standard body of the same
     height; spread: share, from one picture to the other */
  function measure(obs, sex, asset) {
    const { o, spread } = lengths(obs),
      F = READ[sex],
      B = bones(asset),
      n = NAMES.reduce((a, s) => ({ ...a, [s]: o[s] / F[s] }), {}),
      c = (B.thigh + B.shin + B.trunk) / (n.thigh * B.thigh + n.shin * B.shin + n.trunk * B.trunk);
    const raw = {
        reach: (c * (o.arm + o.fore)) / (F.arm + F.fore),
        shoulder: c * n.shoulder,
        legs: (c * (o.thigh + o.shin)) / (F.thigh + F.shin),
      },
      ratios = {};
    for (const k in raw) ratios[k] = 1 + Math.max(-MAX, Math.min(MAX, (raw[k] - 1) / GAIN[k]));
    return { ratios, raw, spread };
  }
  /* tape measures (m) <-> ratios, for one height: span (fingertip to fingertip), shoulder (bone to bone),
     inseam */
  function tape(asset, height, r) {
    const B = bones(asset),
      k = height / asset.height;
    return {
      span: k * (B.shoulder * r.shoulder + 2 * ((B.arm + B.fore) * r.reach + HAND)),
      shoulder: k * B.shoulder * r.shoulder,
      inseam: k * (B.hip + (B.thigh + B.shin) * (r.legs - 1) - CROTCH),
    };
  }
  function untape(asset, height, t) {
    const B = bones(asset),
      k = height / asset.height,
      cl = v => 1 + Math.max(-0.16, Math.min(0.16, v - 1)),
      shoulder = cl(t.shoulder / k / B.shoulder);
    return {
      shoulder,
      reach: cl(((t.span / k - B.shoulder * shoulder) / 2 - HAND) / (B.arm + B.fore)),
      legs: cl(1 + (t.inseam / k + CROTCH - B.hip) / (B.thigh + B.shin)),
    };
  }
  const full = r =>
    'reach' in r ? { arm: r.reach, fore: r.reach, shoulder: r.shoulder, thigh: r.legs, shin: r.legs } : r;
  const b64 = {
    get(s, T) {
      const b = atob(s),
        o = new Uint8Array(b.length);
      for (let i = 0; i < b.length; i++) o[i] = b.charCodeAt(i);
      return new T(o.buffer);
    },
    put(a) {
      const u = new Uint8Array(a.buffer, a.byteOffset, a.byteLength);
      let s = '';
      for (let i = 0; i < u.length; i += 8192) s += String.fromCharCode(...u.subarray(i, i + 8192));
      return btoa(s);
    },
  };
  function apply(asset, r0) {
    const r = full(r0),
      id = n => asset.bones.indexOf(n),
      J = asset.joint,
      n = J.length,
      N = J.map(p => p.slice()),
      S = J.map(() => [1, 0, 0, 0, 1, 0, 0, 0, 1]),
      app = M.app,
      stretch = (u, k) => {
        const m = [1, 0, 0, 0, 1, 0, 0, 0, 1];
        for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) m[3 * i + j] += (k - 1) * u[i] * u[j];
        return m;
      };
    /* trunk: longer or shorter from the hips up, so that the height does not change */
    const hz = J[id('upperleg01.L')][2],
      top = J[id('neck01')][2],
      legs =
        (r.thigh - 1) * (J[id('upperleg01.L')][2] - J[id('lowerleg01.L')][2]) +
        (r.shin - 1) * (J[id('lowerleg01.L')][2] - J[id('foot.L')][2]),
      tr = 1 - legs / (top - hz),
      up = z => (z <= hz ? z : z >= top ? z - legs : hz + (z - hz) * tr);
    for (const b of [
      'root',
      'spine05',
      'spine03',
      'spine01',
      'neck01',
      'neck03',
      'head',
      'clavicle.L',
      'clavicle.R',
    ]) {
      const i = id(b);
      N[i][2] = up(J[i][2]);
      if (/spine|root/.test(b))
        S[i] = [
          b === 'spine01' ? 1 + 0.6 * (r.shoulder - 1) : b === 'spine03' ? 1 + 0.3 * (r.shoulder - 1) : 1,
          0,
          0,
          0,
          1,
          0,
          0,
          0,
          b === 'root' ? 1 : tr,
        ];
    }
    for (const s of ['.L', '.R']) {
      const c = id('clavicle' + s),
        a = id('upperarm01' + s),
        e = id('lowerarm01' + s),
        w = id('wrist' + s),
        h = id('upperleg01' + s),
        k = id('lowerleg01' + s),
        f = id('foot' + s),
        kx = (r.shoulder * J[a][0] - J[c][0]) / (J[a][0] - J[c][0]);
      S[c] = [kx, 0, 0, 0, 1, 0, 0, 0, 1];
      N[a] = [r.shoulder * J[a][0], J[a][1], N[c][2] + J[a][2] - J[c][2]];
      const u1 = sub(J[e], J[a]),
        u2 = sub(J[w], J[e]),
        v1 = sub(J[k], J[h]),
        v2 = sub(J[f], J[k]);
      N[e] = add(N[a], mul(u1, r.arm));
      N[w] = add(N[e], mul(u2, r.fore));
      S[a] = stretch(unit(u1), r.arm);
      S[e] = stretch(unit(u2), r.fore);
      N[k] = add(N[h], mul(v1, r.thigh));
      N[f] = add(N[k], mul(v2, r.shin));
      S[h] = stretch(unit(v1), r.thigh);
      S[k] = stretch(unit(v2), r.shin);
    }
    const T = (b, p) => add(N[b], app(S[b], sub(p, J[b]))),
      m = asset.mesh,
      v = b64.get(m.v, Int16Array),
      wi = b64.get(m.wi, Uint8Array),
      ww = b64.get(m.ww, Uint8Array),
      o = new Int16Array(v.length);
    for (let i = 0; i < m.nv; i++) {
      const p = [v[3 * i] / 8000, v[3 * i + 1] / 8000, v[3 * i + 2] / 8000];
      let q = [0, 0, 0],
        s = 0;
      for (let k = 0; k < 4; k++) {
        const w = ww[4 * i + k];
        if (!w) continue;
        q = add(q, mul(T(wi[4 * i + k], p), w));
        s += w;
      }
      for (let k = 0; k < 3; k++) o[3 * i + k] = Math.round((q[k] / s) * 8000);
    }
    /* points followed on the body: moved like the skin around them */
    const rest = asset.kp.map((l, i) => {
        let q = [0, 0, 0],
          s = 0;
        for (const [b, , , , w] of l) {
          q = add(q, mul(T(b, asset.rest[i]), w));
          s += w;
        }
        return mul(q, 1 / s);
      }),
      kp = asset.kp.map((l, i) =>
        l.map(([b, x, y, z, w]) => {
          const d = sub([x, y, z], mul(asset.rest[i], w));
          return [b, ...add(mul(rest[i], w), d), w];
        }),
      );
    const dz = N[id('foot.L')][2] - J[id('foot.L')][2];
    return {
      ...asset,
      joint: N,
      rest,
      kp,
      sole: asset.sole + dz,
      mesh: {
        ...m,
        v: b64.put(o),
        gl: m.gl.map(h => ({ ...h, p: T(h.b, h.p) })),
        feet: m.feet.map(h => {
          const a = h.v.slice();
          for (let i = 0; i < a.length; i += 3) {
            const p = T(h.b, [a[i], a[i + 1], a[i + 2]]);
            a[i] = p[0];
            a[i + 1] = p[1];
            a[i + 2] = p[2];
          }
          return { ...h, v: a };
        }),
      },
    };
  }
  g.Shape = { measure, closer, apply, ready, lengths, tape, untape, NAMES, READ };
})(typeof window !== 'undefined' ? window : globalThis);
