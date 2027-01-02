/* What a boxer wears to walk in: a satin ring cape with its hood up, no sleeves, open at the front, his
   style written on the back. Cut around the body at rest (x: his left, -y: front, z: up): each row is the
   outline of trunk or head, a little larger, and the cloth hangs from the chest. Bent by the same bones.
   It gives way to the arms: where one is, the cloth goes in, towards the back bone.
   Peignoir(asset, K, skeleton, V) -> { group, wear(text, cloth, trim) }. asset: body, K: its scale, V: its
   points at rest (scaled), colours: THREE.Color */
function Peignoir(asset, K, skeleton, V) {
  const T3 = THREE,
    { lerp, clamp, ease } = M3,
    PI = Math.PI,
    m = asset.mesh,
    bytes = s => Uint8Array.from(atob(s), c => c.charCodeAt(0)),
    wi = bytes(m.wi),
    ww = bytes(m.ww),
    faces = new Uint16Array(bytes(m.f).buffer),
    BONE = Object.fromEntries(asset.bones.map((b, i) => [b, i])),
    ARM = new Set(asset.bones.map((b, i) => (/arm|wrist/.test(b) ? i : -1)).filter(i => i >= 0));
  /* points of the trunk and of the head, without the arms */
  const first = m.groups.reduce((a, n) => [...a, a[a.length - 1] + n], [0]),
    set = (...g_) => [...new Set(g_.flatMap(i => [...faces.slice(3 * first[i], 3 * first[i + 1])]))],
    at = i => [V[3 * i] / K, V[3 * i + 1] / K, V[3 * i + 2] / K],
    arm = i => [0, 1, 2, 3].reduce((a, k) => a + (ARM.has(wi[4 * i + k]) ? ww[4 * i + k] : 0), 0) / 255,
    cut = first.length > 7 ? [0, 2, 4, 6] : [0, 1, 2, 4],
    solid = set(...cut).filter(i => arm(i) < 0.35),
    P0 = solid.map(at);
  const STEP = 48, // directions on half a turn, from the front to the back
    dir = Array.from({ length: STEP + 1 }, (_, i) => [Math.sin((PI * i) / STEP), -Math.cos((PI * i) / STEP)]);
  /* the cloth is stretched around the body: convex outline at the height z */
  function outline(z) {
    const L = P0.filter(p => Math.abs(p[2] - z) < 0.013),
      y = L.map(p => p[1]),
      cy = (Math.min(...y) + Math.max(...y)) / 2;
    const s = dir.map(d => L.reduce((a, p) => Math.max(a, Math.abs(p[0]) * d[0] + (p[1] - cy) * d[1]), 0));
    /* from the lines that touch it to its distance from the middle */
    const r = dir.map(d =>
      dir.reduce((a, e, j) => {
        const c = d[0] * e[0] + d[1] * e[1];
        return c > 0.15 ? Math.min(a, s[j] / c) : a;
      }, 1),
    );
    return { cy, r };
  }
  const HEM = -0.3,
    NECK = 0.735,
    EAR = 0.9,
    TOP = Math.max(...P0.map(p => p[2])),
    DOME = TOP - 0.085,
    N = 70,
    rows = [];
  for (let i = 0; i <= N; i++) {
    /* the last rows close over the head */
    const t = i / N,
      over = clamp((t - 0.86) / 0.14, 0, 1),
      z = t < 0.86 ? HEM + ((DOME - HEM) * t) / 0.86 : DOME,
      o = outline(clamp(z, 0.13, DOME));
    rows.push({ z: z + 0.105 * Math.sin((over * PI) / 2), over, k: Math.cos((over * PI) / 2), ...o });
  }
  const near = (z, f) => {
    let b = rows[0];
    for (const r of rows) if (Math.abs(r.z - z) < Math.abs(b.z - z)) b = r;
    return f(b);
  };
  /* between shoulders and head the cloth does not follow the neck */
  const low = near(NECK - 0.02, r => ({ cy: r.cy, r: [...r.r] })),
    high = near(EAR, r => ({ cy: r.cy, r: [...r.r] }));
  for (const r of rows) {
    if (r.z > NECK - 0.02 && r.z < EAR) {
      const t = (r.z - NECK + 0.02) / (EAR - NECK + 0.02),
        e = 1 - (1 - t) ** 2.2;
      r.cy = low.cy + (high.cy - low.cy) * ease(t);
      r.r = r.r.map((v, j) => Math.max(v, low.r[j] + (high.r[j] - low.r[j]) * e));
    }
  }
  /* it hangs from the chest and opens below the hips */
  const chest = near(0.56, r => [...r.r]);
  for (const r of rows) {
    const head = clamp((r.z - NECK) / 0.12, 0, 1),
      fall = clamp((0.56 - r.z) / 0.12, 0, 1),
      wide = clamp((0.2 - r.z) / 0.5, 0, 1);
    r.r = r.r.map((v, j) => {
      const side = Math.sin((PI * j) / STEP),
        front = Math.max(0, Math.cos((PI * j) / STEP));
      return (
        Math.max(v, fall * (0.9 - 0.1 * side) * chest[j]) +
        0.017 +
        0.006 * head +
        0.034 * front ** 3 * head + // the hood goes past the face
        wide * (0.075 + 0.045 * side)
      );
    });
  }
  /* even from one row to the next, as a cloth is */
  for (let n = 0; n < 5; n++) {
    const R = rows.map(r => r.r),
      C = rows.map(r => r.cy);
    rows.forEach((r, i) => {
      if (!i || i === N) return;
      r.r = r.r.map((v, j) => (R[i - 1][j] + 2 * v + R[i + 1][j]) / 4);
      r.cy = (C[i - 1] + 2 * C[i] + C[i + 1]) / 4;
    });
  }
  /* the opening, rad from the front, and the hole of the arm, rad on each side of his side */
  const FACE = { z: 0.885, up: TOP - 0.02 },
    gap = z => {
      const shirt = 0.34 + 0.2 * clamp((NECK - z) / 0.3, 0, 1) + 0.12 * clamp((0.2 - z) / 0.5, 0, 1);
      if (z < NECK) return shirt;
      const t = clamp((z - FACE.z) / (FACE.up - FACE.z), 0, 1),
        open = 0.98 * Math.sqrt(1 - t ** 2.4);
      return z < FACE.z ? shirt + (0.98 - shirt) * ease((z - NECK) / (FACE.z - NECK)) : open;
    },
    HOLE = [0.43, 0.742],
    hole = z => {
      const t = (z - HOLE[0]) / (HOLE[1] - HOLE[0]);
      return t <= 0 || t >= 1 ? 0 : 0.7 * Math.sin(PI * t ** 0.8) ** 0.7;
    };
  /* a place on the cloth: row i (not whole), angle a from the front, on his side s, lifted by out */
  const spot = (i, a, s, out = 0) => {
    const k = clamp(Math.floor(i), 0, N - 1),
      t = i - k,
      [A, B] = [rows[k], rows[k + 1]],
      j = clamp((a / PI) * STEP, 0, STEP),
      q = Math.min(STEP - 1, Math.floor(j)),
      ring = r => (r.r[q] + (r.r[q + 1] - r.r[q]) * (j - q)) * r.k,
      z = A.z + (B.z - A.z) * t,
      drop = clamp((0.34 - z) / 0.5, 0, 1),
      b = s * a,
      fold =
        drop * (0.014 * Math.cos(9 * b) + 0.007 * Math.cos(16 * b)) +
        0.004 * Math.cos(6 * b) * Math.sin(14 * z) * clamp((0.62 - z) / 0.1, 0, 1) +
        0.005 * Math.sin(38 * z + 2.5 * Math.cos(b)) * Math.exp(-(((z - 0.8) / 0.05) ** 2)),
      r = ring(A) + (ring(B) - ring(A)) * t + fold + out;
    return [s * Math.sin(a) * r, A.cy + (B.cy - A.cy) * t - Math.cos(a) * r, z];
  };
  /* the bones of the nearest points; the arms pull the cloth little */
  const body = solid.filter((_, i) => i % 6 === 0 && P0[i][2] > 0.1 && P0[i][2] < 0.8),
    BP = body.map(at),
    HIP = BONE.root,
    LEG = [BONE['upperleg01.L'], BONE['upperleg01.R']];
  const like = p => {
    const L = BP.map((q, n) => [(q[0] - p[0]) ** 2 + (q[1] - p[1]) ** 2 + (q[2] - p[2]) ** 2, body[n]]);
    const S = {};
    for (let n = 0; n < 6; n++) {
      let b = n;
      for (let j = n; j < L.length; j++) if (L[j][0] < L[b][0]) b = j;
      [L[n], L[b]] = [L[b], L[n]];
      const [d, i] = L[n];
      for (let k = 0; k < 4; k++) {
        const o = wi[4 * i + k];
        S[o] = (S[o] || 0) + (ww[4 * i + k] * (ARM.has(o) ? 0.4 : 1)) / (d + 1e-4);
      }
    }
    return S;
  };
  const sum = S => Object.values(S).reduce((a, b) => a + b, 0) || 1,
    blend = (A, B, w) => {
      const S = {},
        [a, b] = [sum(A), sum(B)];
      for (const o in A) S[o] = (A[o] / a) * (1 - w);
      for (const o in B) S[o] = (S[o] || 0) + (B[o] / b) * w;
      return S;
    };
  const bones = p => {
    const z = p[2];
    let S = z > EAR ? {} : like([p[0], p[1], Math.min(z, 0.76)]);
    if (z < 0.24) {
      const down = clamp((0.24 - z) / 0.45, 0, 1),
        left = ease(clamp(p[0] / 0.22 + 0.5, 0, 1)),
        leg = { [HIP]: 1 - 0.8 * down, [LEG[0]]: 0.8 * down * left, [LEG[1]]: 0.8 * down * (1 - left) };
      S = blend(S, leg, ease(clamp((0.24 - z) / 0.12, 0, 1)));
    }
    if (z > NECK) S = blend(S, { [BONE.head]: 1 }, ease(clamp((z - NECK) / (EAR - NECK), 0, 1)));
    const L = Object.entries(S)
        .sort((a, b) => b[1] - a[1])
        .slice(0, 4),
      s = L.reduce((a, x) => a + x[1], 0) || 1;
    return [0, 1, 2, 3].map(k => (L[k] ? [+L[k][0], L[k][1] / s] : [0, 0]));
  };
  /* grids: lists of rows of points -> one geometry, with uv when asked */
  const memory = new Map();
  function cloth(grids) {
    const P = [],
      I = [],
      W = [],
      U = [],
      F = [];
    for (const G of grids) {
      const o = P.length / 3,
        k = G[0].length;
      G.forEach((row, i) =>
        row.forEach((p, j) => {
          const id = p.map(v => Math.round(v * 250)).join();
          if (!memory.has(id)) memory.set(id, bones(p));
          P.push(...p.map(v => v * K));
          for (const [b, w] of memory.get(id)) {
            I.push(b);
            W.push(w);
          }
          U.push(j / (k - 1), 1 - i / (G.length - 1));
          if (i < G.length - 1 && j < k - 1) {
            const a = o + i * k + j;
            F.push(a, a + k, a + 1, a + 1, a + k, a + k + 1);
          }
        }),
      );
    }
    const g = new T3.BufferGeometry();
    g.setAttribute('position', new T3.Float32BufferAttribute(P, 3));
    g.setAttribute('uv', new T3.Float32BufferAttribute(U, 2));
    g.setAttribute('skinIndex', new T3.Uint16BufferAttribute(I, 4));
    g.setAttribute('skinWeight', new T3.Float32BufferAttribute(W, 4));
    g.setIndex(F);
    g.computeVertexNormals();
    /* no seam where two pieces meet */
    const M = new Map(),
      A = g.attributes.normal;
    for (let i = 0; i < A.count; i++) {
      const id = [0, 1, 2].map(c => Math.round(P[3 * i + c] * 2e4)).join();
      if (!M.has(id)) M.set(id, []);
      M.get(id).push(i);
    }
    for (const L of M.values()) {
      if (L.length < 2) continue;
      const n = new T3.Vector3(),
        q = new T3.Vector3();
      for (const i of L) n.add(q.fromBufferAttribute(A, i));
      n.normalize();
      for (const i of L) A.setXYZ(i, n.x, n.y, n.z);
    }
    return g;
  }
  const range = (n, f) => Array.from({ length: n + 1 }, (_, i) => f(i / n, i)),
    mix = (a, b, t) => a + (b - a) * t,
    /* side 1: his left. Front and back pieces, the hole of the arm between them */
    panel = (s, back) => {
      const G = range(N, (_, i) => {
        const z = rows[i].z,
          h = hole(z),
          [a, b] = back ? [PI / 2 + h, PI] : [gap(z), PI / 2 - h];
        return range(18, t => spot(i, mix(Math.min(a, b), b, t), s));
      });
      return s > 0 ? G : G.map(r => r.reverse());
    },
    WIDE = 0.021, // m, width of the trim
    /* a band along an edge: line(t) -> [row, angle], way: where the cloth is */
    band = (n, line, way, s, flip) => {
      const G = range(n, t => {
        const [i, a] = line(t),
          r = Math.max(0.05, Math.hypot(...spot(i, a, s).slice(0, 2)));
        return [
          [0, -0.002],
          [0, 0.0035],
          [0.5, 0.0045],
          [1, 0.0035],
          [1, 0],
        ].map(([w, out]) => spot(i + way[0] * w * WIDE * 62, a + (way[1] * w * WIDE) / r, s, out));
      });
      return flip === s > 0 ? G.map(r => r.reverse()) : G;
    },
    lastOpen = rows.findIndex(r => r.z > FACE.up - 0.002),
    holes = [0, 1].map(k => (k ? rows.findIndex(r => r.z > HOLE[1]) : rows.findIndex(r => r.z > HOLE[0]))),
    z_ = i => {
      const k = Math.min(N - 1, Math.floor(i));
      return mix(rows[k].z, rows[k + 1].z, i - k);
    };
  const cape = cloth([1, -1].flatMap(s => [panel(s, false), panel(s, true)])),
    trim = cloth(
      [1, -1].flatMap(s => [
        band(150, t => [t * lastOpen, gap(z_(t * lastOpen))], [0, 1], s, true),
        band(60, t => [0, mix(gap(HEM), PI, t)], [1, 0], s, false),
        ...[-1, 1].map(w =>
          band(
            44,
            t => {
              const i = mix(holes[0] - 1, holes[1], t);
              return [i, PI / 2 + w * hole(z_(i))];
            },
            [0, w],
            s,
            w > 0,
          ),
        ),
      ]),
    ),
    /* the name, between the shoulder blades */
    rowOf = z => rows.findIndex(r => r.z > z),
    back = cloth([
      range(10, i =>
        range(24, j => {
          const a = 0.84 * (1 - 2 * j);
          return spot(mix(rowOf(0.655), rowOf(0.49), i), PI - Math.abs(a), a < 0 ? -1 : 1, 0.005);
        }),
      ),
    ]);
  /* arms and back bone at this moment: ends of each bar, metres; the fourth number is its radius */
  const J = asset.joint,
    uB = { value: Array.from({ length: 12 }, () => new T3.Vector4()) },
    uK = { value: [new T3.Vector3(), new T3.Vector3()] },
    q = new T3.Vector3(),
    place = (bone, p) => q.set(...p.map(v => v * K)).applyMatrix4(skeleton.bones[bone].matrixWorld),
    arms = () => {
      ['L', 'R'].forEach((s, h) => {
        const [u, l] = [BONE['upperarm01.' + s], BONE['lowerarm01.' + s]],
          [A, E, H] = [J[u], J[l], J[BONE['wrist.' + s]]];
        [
          [u, lerp(A, E, 0.12), 0.074],
          [u, E, 0.058],
          [l, E, 0.056],
          [l, lerp(E, H, 0.75), 0.05],
          [l, lerp(E, H, 0.8), 0.056],
          [l, lerp(E, H, 1.5), 0.078],
        ].forEach(([b, p, r], i) => {
          place(b, p);
          uB.value[6 * h + i].set(q.x, q.y, q.z, r);
        });
      });
      uK.value[0].copy(place(BONE.root, [0, 0, 0]));
      uK.value[1].copy(place(BONE.neck01, J[BONE.neck01]));
    },
    AWAY = `
for (int i = 0; i < 6; i++) {
  vec4 a = uB[2*i], b = uB[2*i+1];
  vec3 ab = b.xyz-a.xyz, k = uK[1]-uK[0];
  float t = clamp(dot(transformed-a.xyz, ab)/dot(ab, ab), 0., 1.), R = mix(a.w, b.w, t);
  vec3 c = a.xyz+ab*t, n = uK[0]+k*clamp(dot(c-uK[0], k)/dot(k, k), 0., 1.)-c;
  float away = length(n);
  n /= away;
  vec3 v = transformed-c;
  float s = dot(v, n), e = length(v-s*n), deep = min(sqrt(max(0., R*R-e*e)), away-.07);
  if (e < R && s > -.13) transformed += n*max(0., deep-s);
}`,
    yields = mat => {
      mat.onBeforeCompile = s => {
        Object.assign(s.uniforms, { uB, uK });
        s.vertexShader =
          'uniform vec4 uB[12]; uniform vec3 uK[2];\n' +
          s.vertexShader.replace('#include <skinning_vertex>', '#include <skinning_vertex>' + AWAY);
      };
      mat.customProgramCacheKey = () => 'cape';
      return mat;
    };
  const group = new T3.Group(),
    satin = (r, o) =>
      yields(new T3.MeshStandardMaterial({ skinning: true, roughness: r, side: T3.DoubleSide, ...o })),
    c = document.createElement('canvas'),
    map = new T3.CanvasTexture(c),
    mats = [
      satin(0.36, { metalness: 0.12 }),
      satin(0.3, { metalness: 0.35 }),
      satin(0.45, { map, transparent: true }),
    ];
  c.width = 512;
  c.height = 200;
  map.encoding = T3.sRGBEncoding;
  [cape, trim, back].forEach((g, i) => {
    const o = new T3.SkinnedMesh(g, mats[i]);
    o.frustumCulled = false;
    o.castShadow = i === 0;
    o.receiveShadow = true;
    if (!i) o.onBeforeRender = arms;
    o.bindMode = 'detached';
    o.bind(skeleton, new T3.Matrix4());
    group.add(o);
  });
  group.visible = false;
  return {
    group,
    wear(text, colour, edge) {
      mats[0].color.copy(colour);
      mats[1].color.copy(edge);
      const x = c.getContext('2d');
      x.clearRect(0, 0, c.width, c.height);
      x.textAlign = 'center';
      x.textBaseline = 'middle';
      x.fillStyle = '#' + edge.clone().convertLinearToSRGB().getHexString();
      let s = 170;
      do x.font = `${s}px Anton, Impact, sans-serif`;
      while (x.measureText(text).width > 490 && (s -= 6) > 30);
      x.fillText(text, 256, 106);
      map.needsUpdate = true;
    },
  };
}
