/* The robe of a boxer who walks in: open at the front, wide sleeves, hood on the head, his style written on
   the back. Cut around the body at rest (x: his left, -y: front, z: up) and bent by the same bones.
   Peignoir(asset, K, skeleton, V) -> { group, wear(text, cloth, trim) }. asset: body, K: its scale, V: its
   points at rest (scaled), colours: THREE.Color */
function Peignoir(asset, K, skeleton, V) {
  const T3 = THREE,
    { lerp, clamp, ease } = M3,
    m = asset.mesh,
    bytes = s => Uint8Array.from(atob(s), c => c.charCodeAt(0)),
    wi = bytes(m.wi),
    ww = bytes(m.ww),
    faces = new Uint16Array(bytes(m.f).buffer),
    J = asset.joint,
    BONE = Object.fromEntries(asset.bones.map((b, i) => [b, i]));
  /* the cloth of the trunk moves as the nearest point of the shirt or of the shorts */
  const near = [
    ...new Set(faces.slice(3 * m.groups[0], 3 * (m.groups[0] + m.groups[1] + m.groups[2]))),
  ].filter((_, i) => i % 3 === 0);
  const like = p => {
    let b = 0,
      d = 1e9;
    for (const i of near) {
      const x = V[3 * i] / K - p[0],
        y = V[3 * i + 1] / K - p[1],
        z = V[3 * i + 2] / K - p[2],
        q = x * x + y * y + z * z;
      if (q < d) {
        d = q;
        b = i;
      }
    }
    return [0, 1, 2, 3].map(k => [wi[4 * b + k], ww[4 * b + k] / 255]);
  };
  const mix = (A, B, w) => {
    const S = {};
    for (const [b, x] of A) S[b] = (S[b] || 0) + x * (1 - w);
    for (const [b, x] of B) S[b] = (S[b] || 0) + x * w;
    return Object.entries(S)
      .map(([b, x]) => [+b, x])
      .sort((a, b) => b[1] - a[1])
      .slice(0, 4);
  };
  /* a cloth is a grid of points: at(i, j) -> { p, w: [[bone, weight]], t: 1 on a hem } */
  const cloth = (n, k, at, loop) => {
    const P = [],
      I = [],
      W = [],
      U = [],
      T = [],
      F = [];
    for (let i = 0; i <= n; i++)
      for (let j = 0; j <= k; j++) {
        const q = at(i / n, j / k),
          s = q.w.reduce((a, x) => a + x[1], 0) || 1;
        P.push(...q.p.map(v => v * K));
        for (let c = 0; c < 4; c++) {
          I.push(q.w[c] ? q.w[c][0] : 0);
          W.push(q.w[c] ? q.w[c][1] / s : 0);
        }
        U.push(j / k, 1 - i / n);
        T.push(q.t || 0);
        if (i < n && j < k) {
          const a = i * (k + 1) + j,
            b = a + k + 1;
          F.push(a, b, a + 1, a + 1, b, b + 1);
        }
      }
    const g = new T3.BufferGeometry();
    g.setAttribute('position', new T3.Float32BufferAttribute(P, 3));
    g.setAttribute('uv', new T3.Float32BufferAttribute(U, 2));
    g.setAttribute('skinIndex', new T3.Uint16BufferAttribute(I, 4));
    g.setAttribute('skinWeight', new T3.Float32BufferAttribute(W, 4));
    g.setAttribute('color', new T3.Float32BufferAttribute(new Float32Array(3 * T.length), 3));
    g.setIndex(F);
    g.computeVertexNormals();
    if (loop) {
      /* no seam where the tube closes */
      const N = g.attributes.normal;
      for (let i = 0; i <= n; i++) {
        const a = i * (k + 1),
          b = a + k,
          v = new T3.Vector3(N.getX(a) + N.getX(b), N.getY(a) + N.getY(b), N.getZ(a) + N.getZ(b)).normalize();
        N.setXYZ(a, v.x, v.y, v.z);
        N.setXYZ(b, v.x, v.y, v.z);
      }
    }
    g.hem = T;
    return g;
  };
  /* trunk: height, half width, front, back, half opening at the front (rad) */
  const CUT = [
      [0.775, 0.1, -0.1, 0.085, 1],
      [0.73, 0.165, -0.12, 0.105, 0.75],
      [0.67, 0.222, -0.165, 0.125, 0.55],
      [0.56, 0.238, -0.19, 0.14, 0.34],
      [0.4, 0.222, -0.192, 0.148, 0.18],
      [0.27, 0.2, -0.178, 0.15, 0.07],
      [0.1, 0.228, -0.185, 0.17, 0.12],
      [-0.08, 0.255, -0.2, 0.185, 0.24],
      [-0.3, 0.285, -0.215, 0.205, 0.4],
    ],
    row = z => {
      let i = 0;
      while (i < CUT.length - 2 && z < CUT[i + 1][0]) i++;
      const k = clamp((CUT[i][0] - z) / (CUT[i][0] - CUT[i + 1][0]), 0, 1);
      return CUT[i].map((v, c) => v + (CUT[i + 1][c] - v) * k);
    };
  const ROOT = BONE.root,
    LEG = [BONE['upperleg01.L'], BONE['upperleg01.R']];
  /* a: 0 at the front, turning by his left */
  const trunk = (z, a, out = 0) => {
    const [, w, f, b] = row(z),
      low = clamp((0.2 - z) / 0.5, 0, 1),
      fold = 0.011 * low * Math.sin(11 * a) + 0.004 * Math.sin(7 * a + 9 * z),
      x = Math.sin(a) * (w + fold + out),
      y = Math.cos(a) > 0 ? Math.cos(a) * (f - fold - out) : -Math.cos(a) * (b + fold + out),
      p = [x, y, z],
      side = ease(clamp(x / 0.2 + 0.5, 0, 1)),
      leg = [
        [ROOT, 1 - 0.72 * low],
        [LEG[0], 0.72 * low * side],
        [LEG[1], 0.72 * low * (1 - side)],
      ];
    return { p, w: z > 0.24 ? like(p) : mix(like(p), leg, ease(clamp((0.24 - z) / 0.1, 0, 1))) };
  };
  const TOP = CUT[0][0],
    END = CUT[CUT.length - 1][0];
  const body = cloth(34, 44, (i, j) => {
    const z = TOP + (END - TOP) * i,
      gap = row(z)[4],
      q = trunk(z, gap + (2 * Math.PI - 2 * gap) * j);
    return { ...q, t: j < 0.05 || j > 0.95 || i > 0.96 };
  });
  const belt = cloth(2, 40, (i, j) => ({ ...trunk(0.295 - 0.05 * i, 2 * Math.PI * j, 0.008), t: 1 }), true);
  /* the name on the back */
  const back = cloth(8, 16, (i, j) => trunk(0.63 - 0.15 * i, Math.PI - 0.92 + 1.84 * j, 0.006));
  const sleeve = h => {
    const o = h ? 7 : 0,
      [A, E, H] = [8 + o, 9 + o, 10 + o].map(b => J[b]),
      a = lerp(A, [0, A[1], A[2]], 0.2);
    return cloth(
      16,
      18,
      (i, j) => {
        const s = 1.6 * i,
          low = s > 1,
          c = low ? lerp(E, H, s - 1) : lerp(a, E, s),
          d1 = M3.unit(M3.sub(E, a)),
          d2 = M3.unit(M3.sub(H, E)),
          d = M3.unit(lerp(d1, d2, ease(clamp((s - 0.75) / 0.5, 0, 1)))),
          u = M3.unit(M3.cross(d, [0, 1, 0.001])),
          v = M3.cross(d, u),
          r =
            0.088 + 0.006 * s + 0.01 * ease(clamp((s - 1) / 0.6, 0, 1)) + 0.004 * Math.sin(5 * s * 3 + 6 * j),
          t = 2 * Math.PI * j,
          p = M3.add(c, M3.add(M3.mul(u, r * Math.cos(t)), M3.mul(v, r * Math.sin(t)))),
          arm = mix([[8 + o, 1]], [[9 + o, 1]], ease(clamp((s - 0.85) / 0.3, 0, 1)));
        return { p, w: s < 0.35 ? mix(like(p), arm, s / 0.35) : arm, t: i > 0.94 };
      },
      true,
    );
  };
  /* the hood: a shell turned towards the face, open there, its lower part lying on the shoulders */
  const hood = cloth(
    16,
    28,
    (i, j) => {
      const f = 0.98 + (Math.PI - 0.98) * i,
        t = 2 * Math.PI * j,
        up = Math.cos(t),
        s = Math.sin(f),
        p = [
          0.122 * s * Math.sin(t),
          -0.052 - 0.158 * Math.cos(f),
          0.925 + (up > 0 ? 0.137 : 0.165) * s * up + 0.016 * Math.sin(Math.PI * i) * (up > 0 ? 1 : 0),
        ],
        low = clamp((0.87 - p[2]) / 0.12, 0, 1);
      p[0] *= 1 + 0.35 * low;
      return {
        p,
        w: mix([[6, 1]], [[4, 1]], 0.75 * low),
        t: i < 0.07,
      };
    },
    true,
  );
  const group = new T3.Group(),
    mat = new T3.MeshStandardMaterial({
      vertexColors: true,
      skinning: true,
      roughness: 0.58,
      metalness: 0.05,
      side: T3.DoubleSide,
    }),
    c = document.createElement('canvas'),
    map = new T3.CanvasTexture(c);
  c.width = 512;
  c.height = 160;
  map.encoding = T3.sRGBEncoding;
  const name = new T3.MeshStandardMaterial({
      map,
      skinning: true,
      transparent: true,
      roughness: 0.5,
      side: T3.DoubleSide,
    }),
    parts = [body, belt, hood, sleeve(0), sleeve(1)];
  for (const [g, x] of [...parts.map(g => [g, mat]), [back, name]]) {
    const o = new T3.SkinnedMesh(g, x);
    o.frustumCulled = false;
    o.castShadow = o.receiveShadow = x === mat;
    o.bindMode = 'detached';
    o.bind(skeleton, new T3.Matrix4());
    group.add(o);
  }
  group.visible = false;
  return {
    group,
    wear(text, colour, trim) {
      for (const g of parts) {
        g.hem.forEach((t, i) => {
          const k = t ? trim : colour;
          g.attributes.color.setXYZ(i, k.r, k.g, k.b);
        });
        g.attributes.color.needsUpdate = true;
      }
      const x = c.getContext('2d');
      x.clearRect(0, 0, c.width, c.height);
      x.textAlign = 'center';
      x.textBaseline = 'middle';
      x.fillStyle = '#' + trim.clone().convertLinearToSRGB().getHexString();
      let s = 120;
      do x.font = `${s}px Anton, Impact, sans-serif`;
      while (x.measureText(text).width > 480 && (s -= 6) > 30);
      x.fillText(text, 256, 84);
      map.needsUpdate = true;
    },
  };
}
