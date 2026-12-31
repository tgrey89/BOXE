/* boxeur simulé : 33 points comme le réseau (axes de la caméra, y vers le bas), bruit calé sur
   shadow.json. Repère du boxeur : [dehors-gauche, haut, vers la cible] */
const M = globalThis.M3,
  { add, sub, mul, unit, len } = M,
  DEG = Math.PI / 180,
  sm = x => {
    x = Math.max(0, Math.min(1, x));
    return x * x * (3 - 2 * x);
  };
const UA = 0.262,
  FA = 0.262,
  TH = 0.436,
  SH = 0.47,
  TR = 0.545;
// clés : [instant (part du coup), haut du bras, avant-bras], vecteurs [dehors, haut, avant]
const GARDE = [
  [0.35, -0.72, -0.0 + 0.6],
  [-0.35, 0.85, 0.18],
];
const COUPS = {
  direct: { D: 0.36, p: 0.45, k: [[0.45, [0.05, -0.06, 1], [-0.1, 0.1, 1]]] },
  court: { D: 0.36, p: 0.45, k: [[0.45, [0.15, -0.5, 0.85], [-0.15, 0.55, 0.85]]] }, // direct pas allongé
  crochet: {
    D: 0.46,
    p: 0.5,
    k: [
      [0.27, [0.8, -0.12, 0.55], [-0.1, 0.35, 0.93]],
      [0.5, [0.42, -0.03, 0.9], [-0.95, 0.1, 0.25]],
      [0.64, [0.12, -0.05, 0.98], [-0.97, 0.12, -0.05]],
    ],
  },
  crochet_bas: {
    D: 0.46,
    p: 0.5,
    k: [
      [0.27, [0.6, -0.75, 0.45], [-0.05, 0.45, 0.9]],
      [0.5, [0.28, -0.72, 0.7], [-0.85, 0.35, 0.4]],
      [0.64, [0.05, -0.72, 0.7], [-0.92, 0.38, 0.05]],
    ],
  },
  crochet_tendu: {
    D: 0.5,
    p: 0.5,
    k: [
      [0.27, [0.9, -0.15, 0.42], [0.45, 0.1, 0.88]],
      [0.5, [0.4, -0.05, 0.92], [-0.05, 0.08, 1]],
      [0.64, [0.0, -0.1, 1], [-0.38, 0.08, 0.92]],
    ],
  },
  uppercut: {
    D: 0.48,
    p: 0.55,
    k: [
      [0.3, [0.22, -0.96, 0.1], [-0.1, -0.05, 0.99]],
      [0.55, [0.08, -0.6, 0.8], [-0.12, 0.88, 0.46]],
    ],
  },
  uppercut_plat: {
    D: 0.46,
    p: 0.52,
    k: [
      [0.28, [0.22, -0.94, 0.2], [-0.1, -0.02, 0.99]],
      [0.52, [0.08, -0.62, 0.78], [-0.12, 0.12, 0.99]],
    ],
  },
  main_basse: {
    D: 1.1,
    p: 0.5,
    k: [
      [0.3, [0.12, -0.98, 0.15], [-0.15, -0.5, 0.85]],
      [0.68, [0.12, -0.98, 0.15], [-0.15, -0.5, 0.85]],
    ],
  },
  main_basse_vite: {
    D: 0.6,
    p: 0.5,
    k: [
      [0.4, [0.12, -0.98, 0.15], [-0.15, -0.5, 0.85]],
      [0.55, [0.12, -0.98, 0.15], [-0.15, -0.5, 0.85]],
    ],
  },
  uppercut_tendu: {
    D: 0.5,
    p: 0.55,
    k: [
      [0.3, [0.22, -0.96, 0.1], [0.0, -0.55, 0.83]],
      [0.55, [0.08, -0.05, 1], [-0.1, 0.42, 0.9]],
    ],
  },
};
function Boxer(o) {
  // {seq:[{t (impact),hand,move,shift(cm),yaw}],size,view (deg),stance (largeur en
  // épaules),lead,load,rnd,tilt,noise,drop}
  const rnd = o.rnd,
    N = () => Math.sqrt(-2 * Math.log(1 - rnd())) * Math.cos(2 * Math.PI * rnd()),
    sg = o.lead === 'R' ? -1 : 1,
    size = o.size || 1,
    mk = q => {
      const c = COUPS[q.move],
        D = c.D * (q.slow || 1) * (1 + 0.1 * N()),
        jit = v => v.map(x => x + 0.07 * N());
      return {
        ...q,
        c,
        D,
        t0: q.t - c.p * D,
        K: c.k.map(k => {
          const a = jit(k[1]),
            f = jit(k[2]);
          if (q.move === 'direct' || q.move === 'court') {
            const m = q.pente ?? rnd() * 0.5;
            a[1] += m;
            f[1] += m;
          }
          return [k[0], a, f];
        }),
        amp: 1 + 0.12 * N(),
      };
    },
    seq = o.seq.map(mk);
  const g = [0, 1].map(() => GARDE.map(v => v.map(x => x + 0.06 * N()))),
    ph = [rnd() * 6, rnd() * 6, rnd() * 6],
    stance = (o.stance || 1.9) * 0.37 * size,
    guardYaw = (o.yaw || 34) + 5 * N();
  const arm = (j, t) => {
    let a = g[j][0],
      f = g[j][1];
    const q = seq.find(q => q.hand === 'LR'[j] && t >= q.t0 && t <= q.t0 + q.D);
    if (q) {
      const u = (t - q.t0) / q.D,
        K = [[0, g[j][0], g[j][1]], ...q.K, [1, g[j][0], g[j][1]]];
      let i = 0;
      while (i < K.length - 2 && u > K[i + 1][0]) i++;
      const A = K[i],
        B = K[i + 1],
        P = K[i - 1] || A,
        Q = K[i + 2] || B,
        h = B[0] - A[0],
        s = (u - A[0]) / h,
        tan = (p, a, b, n) => [0, 1, 2].map(c => [b[0] - p[0] ? (b[n][c] - p[n][c]) / (b[0] - p[0]) : 0][0]);
      const her = n => {
        const m0 = i === 0 ? [0, 0, 0] : tan(P, A, B, n),
          m1 = i === K.length - 2 ? [0, 0, 0] : tan(A, B, Q, n),
          s2 = s * s,
          s3 = s2 * s;
        return [0, 1, 2].map(
          c =>
            (2 * s3 - 3 * s2 + 1) * A[n][c] +
            (s3 - 2 * s2 + s) * h * m0[c] +
            (3 * s2 - 2 * s3) * B[n][c] +
            (s3 - s2) * h * m1[c],
        );
      };
      a = her(1);
      f = her(2);
    }
    return [unit(a), unit(f)];
  };

  function pose(t) {
    let yaw = guardYaw,
      hy = guardYaw * 0.9,
      cm = 0,
      low = [0, 0];
    for (const q of seq) {
      const u = t - q.t,
        b = u < 0 ? sm((u + 0.24) / 0.24) : sm(1 - (u - 0.1) / 0.32),
        front = q.hand === 'LR'[sg > 0 ? 0 : 1],
        kick =
          q.yaw !== undefined
            ? q.yaw
            : front
              ? /crochet/.test(q.move)
                ? 32
                : /upper/.test(q.move)
                  ? 18
                  : 14
              : -(/crochet/.test(q.move) ? 72 : /upper/.test(q.move) ? 52 : 58);
      yaw += kick * b;
      hy += 0.65 * kick * b;
      cm += (q.shift || 0) * b;
      if (q.drop) low['LR'.indexOf(q.hand) ^ 1] += q.drop * b;
    }
    // pieds : avant/arrière dans l'axe de la cible, un peu écartés de côté
    const across = 0.38,
      fA = Math.sqrt(1 - across * across) * stance,
      lat = across * stance,
      lead = [(sg * lat) / 2, 0, fA / 2],
      rear = [(-sg * lat) / 2, 0, -fA / 2],
      L = (o.load ?? 0.42) + 0.02 * Math.sin(1.1 * t + ph[0]),
      W = len(sub(lead, rear));
    let c = add(rear, mul(sub(lead, rear), L + cm / 100 / W));
    const sway = [0.012 * Math.sin(1.7 * t + ph[1]), 0, 0.012 * Math.sin(1.3 * t + ph[2])];
    c = add(c, sway);
    const tr = 0.6;
    const base = add(rear, mul(sub(lead, rear), L)),
      pel = add(base, mul(sub(c, base), 0.8)),
      che = add(base, mul(sub(c, base), 1.2)),
      hip = (0.84 + (o.stand || 0)) * size - 0.03,
      sho = hip + TR * size;
    const dir = a => [Math.cos(a * DEG) * 1, 0, sg * Math.sin(a * DEG) * 1]; // axe droite->gauche
    const dy = dir(yaw),
      dh = dir(hy),
      J = Array.from({ length: 33 }, () => [0, 0, 0]),
      S = [],
      set = (i, p) => {
        J[i] = p;
      };
    /* esquives : o.dodges [{t (tête la plus loin), side, kind: slip | roll, amp (m), dip (m), slow, lean (m :
       épaules en avant, buste penché vers la cible)}] */
    let gx = 0,
      gy = 0,
      gz = 0;
    for (const d of o.dodges || []) {
      const u = (t - d.t) / (d.slow || 1),
        s = d.side === 'L' ? 1 : -1,
        a = d.amp ?? 0.2;
      if (d.kind === 'roll') {
        gx +=
          s *
          a *
          (u < -0.2
            ? -0.5 * sm((u + 0.55) / 0.3)
            : u < 0.05
              ? -0.5 + 1.5 * sm((u + 0.25) / 0.3)
              : sm(1 - (u - 0.1) / 0.35)) *
          (u > -0.55 ? 1 : 0);
        gy += (d.dip ?? 0.2) * (u < -0.22 ? sm((u + 0.5) / 0.28) : sm(1 - (u + 0.22) / 0.4));
      } else {
        const b = u < 0 ? sm((u + 0.25) / 0.25) : sm(1 - (u - 0.08) / 0.32);
        gx += s * a * b;
        gy += (d.dip ?? 0.04) * b;
        gz += (d.lean || 0) * b;
      }
    }
    const mp = [pel[0] + 0.3 * gx, hip - 0.8 * gy, pel[2] - 0.3 * gy - 0.3 * gz],
      ms = [che[0] + 0.85 * gx, sho - gy - 0.3 * gz, che[2] + 0.05 * size + 0.3 * gy + 0.7 * gz];
    set(0, mp);
    set(1, add(mp, mul(dh, 0.06 * size)));
    set(2, add(mp, mul(dh, -0.06 * size)));
    set(3, M.lerp(mp, ms, 0.25));
    set(6, M.lerp(mp, ms, 0.5));
    set(9, M.lerp(mp, ms, 0.7));
    set(12, add(ms, [0, 0.07 * size, 0]));
    set(15, add(ms, [0, 0.13 * size, 0.05 * size]));
    set(24, add(ms, [0, 0.15 * size, 0.15 * size]));
    set(25, add(ms, [0.03, 0.18 * size, 0.13 * size]));
    set(26, add(ms, [-0.03, 0.18 * size, 0.13 * size]));
    for (const i of [24, 25, 26]) J[i][0] += 0.15 * gx;
    for (const j of [0, 1]) {
      const s = j ? -1 : 1,
        sh = add(ms, mul(dy, s * 0.184 * size));
      set(16 + j, sh);
      set(13 + j, M.lerp(ms, sh, 0.4));
      const [a, f] = arm(j, t),
        w = v => [s * v[0], v[1], v[2]];
      let e = add(sh, mul(w(a), UA * size)),
        h = add(e, mul(w(f), FA * size));
      if (low[j]) {
        e = add(e, [0, -low[j] / 300, 0]);
        h = add(h, [0, -low[j] / 100, 0]);
      }
      set(18 + j, e);
      set(20 + j, h);
      set(22 + j, add(h, mul(w(f), 0.087 * size)));
    }
    const an = sg > 0 ? [lead, rear] : [rear, lead];
    for (const j of [0, 1]) {
      const A = [an[j][0], 0.08, an[j][2]],
        H = J[1 + j],
        d = sub(A, H),
        D = len(d),
        l1 = TH * size,
        l2 = SH * size,
        x = Math.min(1, D / (l1 + l2 - 0.002)),
        q = Math.min(D, l1 + l2 - 0.002),
        a = (l1 * l1 - l2 * l2 + q * q) / (2 * q),
        h = Math.sqrt(Math.max(0, l1 * l1 - a * a)),
        u = unit(d),
        f = unit(sub([sg * (j ? -1 : 1) * 0.2, 0, 1], mul(u, M.dot([sg * (j ? -1 : 1) * 0.2, 0, 1], u))));
      set(4 + j, add(add(H, mul(u, a)), mul(f, h)));
      set(7 + j, A);
      set(10 + j, add(A, [0, -0.05, 0.12]));
      set(27 + 3 * j, add(A, [0.02, -0.06, 0.17]));
      set(28 + 3 * j, add(A, [-0.03, -0.06, 0.16]));
      set(29 + 3 * j, add(A, [0, -0.06, -0.05]));
    }
    return J;
  }
  // caméra : cible du boxeur tournée de view ; caméra à 3 m
  const v = (o.view || 0) * DEG,
    cv = Math.cos(v),
    sv = Math.sin(v),
    tilt = (o.tilt || 0) * DEG,
    ct = Math.cos(tilt),
    st = Math.sin(tilt),
    amp = o.noise ?? 1,
    BXY = [
      0, 0.4, 0.4, 0.4, 0.7, 0.7, 0.4, 1, 1, 0.4, 1.1, 1.1, 0.6, 0.6, 0.6, 0.6, 0.65, 0.65, 1, 0.9, 1.15, 1,
      1.4, 1.2, 0.7, 0.7, 0.7, 1.3, 1.3, 1.3, 1.3, 1.3, 1.3,
    ],
    slowE = Array.from({ length: 33 }, () => [N(), N(), N()]);
  let tl = null;
  function look(t) {
    const X = pose(t),
      X2 = pose(t - 0.02),
      dt = tl === null ? 1 : t - tl;
    tl = t;
    const rho = Math.exp(-dt / 0.18),
      J = [],
      P = [],
      U = [],
      cam = p => {
        const x = cv * p[0] - sv * p[2],
          z = -(sv * p[0] + cv * p[2]),
          y = 1.0 - p[1];
        return [x, ct * y - st * z, st * y + ct * z];
      };
    const C = X.map(cam),
      C2 = X2.map(cam),
      tr = M.lerp(C[16], C[17], 0.5),
      me = C[0];
    C.forEach((c, i) => {
      const sp = len(sub(c, C2[i])) / 0.02 / size,
        k = i >= 18 && i <= 23 ? i % 2 : -1;
      let hid = 1;
      if (k >= 0) {
        /* main derrière le tronc */
        const ax = M.lerp(me, tr, Math.max(0, Math.min(1, (me[1] - c[1]) / (me[1] - tr[1]))));
        if (Math.abs(c[0] - ax[0]) < 0.13 && c[2] > ax[2] + 0.03 && c[1] > tr[1] - 0.05) hid = 2.4;
      }
      const s = BXY[i] * (1 + 0.1 * sp) * hid * amp;
      for (let q = 0; q < 3; q++) slowE[i][q] = rho * slowE[i][q] + Math.sqrt(1 - rho * rho) * N();
      const e = [0, 1, 2].map(q => 0.01 * s * (q === 2 ? 1.7 : 1) * (1.15 * slowE[i][q] + 0.55 * N()));
      J.push(add(mul(sub(c, me), 1 / size), e));
      const ub = [0.6, 0.6, 0.6, 0.8, 1.3, 1.15, 0.8, 2.3, 1.5][i] || ([20, 21].includes(i) ? 1.75 : 1.35);
      U.push(0.0107 * ub * (1 + 0.05 * sp) * hid * Math.exp(0.15 * N()));
      const z = 3.1 + c[2];
      P.push([540 + (1500 * c[0]) / z, 960 + (1500 * c[1]) / z]);
    });
    return { P, J, U };
  }
  return {
    pose,
    look,
    seq,
    add: q => {
      seq.push(mk(q));
      if (seq.length > 8) seq.shift();
    },
    g,
    cam: o.view,
  };
}
module.exports = { Boxer, COUPS };
